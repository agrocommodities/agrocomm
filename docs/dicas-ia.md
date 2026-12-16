# Dicas com IA (`/dicas`)

Calendário com sugestões de **comprar**, **manter** ou **vender** para os próximos 30 dias, por commodity. Exclusivo para assinantes com qualquer plano ativo (Bronze em diante).

## Como funciona

```
scraper ──enfileira──▶ ai_tip_jobs ──▶ worker no servidor ──▶ Groq
                                             │
                                             ▼
                        /dicas ◀──só lê── ai_tips
```

1. Ao fim de cada coleta, o scraper enfileira as 18 commodities (7 do mercado físico e 11 de Chicago).
2. O worker, dentro de `src/server.ts`, processa um job por vez. Só há chamada à Groq se ainda não existe dica do dia ou se entrou cotação mais nova que a analisada.
3. A resposta é validada e gravada em `ai_tips`, uma linha por commodity por dia.
4. A página só lê o banco. **Nenhum acesso de cliente gera chamada à Groq**, seja um ou dez mil ao mesmo tempo.

## Fila global e plano gratuito

O estado fica no banco, então vale para todos os processos (servidor, scraper, CLI) e sobrevive a reinícios. Um *lease* garante uma única chamada por vez.

| Limite | Plano gratuito | Teto da fila (80%) |
|---|---|---|
| Requisições por minuto | 10 | 8 |
| Requisições por dia | 100 | 80 |
| Tokens por minuto | 8.000 | 6.400 |
| Tokens por dia | 200.000 | 160.000 |

Limites de `openai/gpt-oss-120b` consultados em dezembro de 2026 em <https://console.groq.com/docs/rate-limits>. Se mudarem, ajuste `GROQ_LIMITS` em `src/lib/groq.ts`.

Antes de cada chamada, a fila reserva em `groq_requests` uma estimativa alta de tokens; depois, troca pelo consumo real. Se a chamada não couber em algum limite, ela espera.

### Quando a fila atrasa

| Situação | O que acontece |
|---|---|
| Mais de 60% da cota diária usada | Intervalo mínimo entre chamadas sobe de 8 s para 2 min |
| 429, erro 5xx ou Groq fora do ar | A fila inteira pausa (respeitando `retry-after`) e o intervalo dobra a cada falha; volta ao normal aos poucos |
| Cota diária esgotada | Os jobs ficam adiados até a janela de 24 h abrir espaço |
| Chave recusada (401/403) | Pausa de 1 h entre tentativas |
| Outro sistema usando a mesma chave | Com 5 requisições restantes ou menos, pausa de 6 h |
| Resposta inválida da IA | Só aquele job espera (5 min, depois 20 min); falha após 3 tentativas |

Enquanto isso, a página mostra a última dica (até 7 dias), com a data em que foi feita.

O controle é por banco de dados. Use **uma chave da Groq só para a produção**: desenvolvimento e produção com a mesma chave não enxergam o consumo um do outro.

## Garantias sobre o conteúdo

- Preço e variação exibidos vêm do banco, nunca do texto da IA.
- Sem pelo menos 10 dias de cotação, ou sem preço recente, não há recomendação nem chamada à IA.
- Pouco histórico limita a confiança: menos de 30 dias, "baixa"; menos de 90, no máximo "média".
- No mercado físico, a série nacional compara cada praça com ela mesma. Assim, uma praça que entra ou sai da coleta não vira uma falsa alta ou queda.
- Só dados de mercado são enviados à Groq, nunca dados de usuários.
- O aviso de IA e de responsabilidade aparece no topo da página, em cada recomendação e nos Termos de Uso.

## Operação

Configure `GROQ_TOKEN` no `.env` (no servidor também). Sem ele, a seção abre normalmente, mas nada é gerado.

```bash
pnpm tips    # enfileira e processa agora, respeitando os limites

# Situação da fila e consumo das últimas 24 h
sqlite3 drizzle/agrocomm.db "SELECT commodity_id, status, attempts, last_error FROM ai_tip_jobs"
sqlite3 drizzle/agrocomm.db "SELECT paused_until, pause_reason, slow_level FROM groq_queue_state"
sqlite3 drizzle/agrocomm.db "SELECT count(*), sum(tokens) FROM groq_requests WHERE at > (unixepoch() - 86400) * 1000"
```

Os logs do worker saem no serviço `agrocomm` com o prefixo `[dicas]`.

## Arquivos

| Arquivo | Papel |
|---|---|
| `src/lib/tip-commodities.ts` | Lista de commodities e tipos |
| `src/lib/price-series.ts` | Série nacional e indicadores |
| `src/lib/ai-tips.ts` | Prompt, schema da resposta e validação |
| `src/lib/groq.ts` | Cliente e limites |
| `src/lib/tips-queue.ts` | Fila global |
| `src/lib/tips-data.ts` | Leitura para a página |
| `src/app/dicas/` | Página, calendário e tela de quem não assina |
