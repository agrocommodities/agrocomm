# AgroComm — Documentação do Projeto

## Visão Geral

Plataforma de cotações de commodities agropecuárias (grãos e pecuária) para o mercado brasileiro. Coleta dados via scraping de múltiplas fontes, exibe cotações internacionais da Bolsa de Chicago (CBOT) em tempo real via Socket.IO, e agrega notícias do agronegócio com sistema de tags e categorias.

- **Domínio:** agrocomm.com.br
- **Stack:** Next.js 16.1.6 (App Router + Custom Server + TypeScript), Socket.IO, Drizzle ORM, SQLite, pnpm
- **Node.js:** v24.14.0 (gerenciado via fnm)
- **Servidor:** VPS Rocky Linux 9, Nginx (proxy reverso), systemd

---

## Índice

- [Funcionalidades Principais](#funcionalidades-principais)
- [Estrutura de Pastas](#estrutura-de-pastas)
- [Banco de Dados — Schema](#banco-de-dados--schema)
- [Autenticação](#autenticação)
- [Scraping](#scraping)
- [Deploy](#deploy)
- [Backup e Restauração (Admin)](#backup-e-restauração-admin)
- [Criando um Branch Limpo (sem histórico)](#criando-um-branch-limpo-sem-histórico)
- [Configuração do WhatsApp Business API (Meta)](#configuração-do-whatsapp-business-api-meta)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Comandos Úteis](#comandos-úteis)
- [Guia para o Copilot](#guia-para-o-copilot)

---

## Funcionalidades Principais

### 🏠 Página Inicial
- Cotações do dia organizadas por categoria (Pecuária e Grãos)
- **Sidebar com cotações internacionais (CBOT)** — atualização em tempo real via Socket.IO
  - Dropdown para selecionar commodity: Soja, Milho, Boi Gordo
  - Gráfico de tendência com ponto piscante indicando valor atual
  - Dados vindos da Bolsa de Chicago (CME Group) via Yahoo Finance API
- **Destaques de notícias** — cards com as últimas notícias do agronegócio

### 📊 Cotações em Tempo Real (CBOT)
- Socket.IO integrado ao custom server (`src/server.ts`)
- Busca preços a cada 60 segundos da Yahoo Finance API (futures: ZS=F, ZC=F, LE=F)
- Broadcast automático para clientes subscritos
- Fallback via API REST (`/api/commodities`) para SSR
- Histórico de 5 dias com gráfico de tendência

### 📰 Sistema de Notícias
- **Conteúdo completo salvo no banco** — campo `content` (HTML) na tabela `news_articles`
- **Citação da fonte original** — sempre exibe nome da fonte e link para o artigo original
- **Sistema de tags/categorias** — tags auto-extraídas das páginas ou geradas a partir do título
- **Nuvem de tags** — sidebar responsiva na página de notícias para filtrar por tag
- **Scraping automático** — coleta notícias 2x/dia (configurável via systemd)
- **Deduplicação** — constraint única no `sourceUrl` previne duplicatas

### 🧠 Dicas com IA (assinantes)
- `/dicas` — calendário de 30 dias com sugestões de comprar, manter ou vender cada commodity
- Geradas pela Groq a partir dos preços coletados, por uma fila global que respeita o plano gratuito
- Detalhes, limites e operação em [docs/dicas-ia.md](docs/dicas-ia.md)

### ❓ Páginas Institucionais (Rotas Paralelas)
Implementadas usando o conceito de **Parallel Routes** do Next.js:
- **Ajuda** (`/ajuda`) — explica commodities, precificação (bushel, arroba), investimentos
- **Sobre** (`/sobre`) — descrição da plataforma e funcionalidades
- **Suporte** (`/suporte`) — formulário de contato com Nodemailer

Cada página funciona como:
- **Página completa** quando acessada diretamente (ex: `/ajuda`)
- **Modal** quando navegada a partir de outra página (rotas interceptadas via `@modal/(.)ajuda`)

### 💳 Sistema de Assinaturas (Mercado Pago)

Planos mensais e semanais com checkout transparente (o usuário nunca sai do site).

#### Planos

| Plano  | Mensal   | Semanal  | Anúncios | Histórico | Boletins |
|--------|----------|----------|----------|-----------|----------|
| Bronze | R$19,90  | R$6,90   | 3        | 30 dias   | Sim      |
| Prata  | R$39,90  | R$12,90  | 10       | 90 dias   | Sim      |
| Ouro   | R$79,90  | R$24,90  | Ilimitado| 365 dias  | Sim      |

Preços e benefícios são configuráveis pelo admin em `/admin/assinaturas`.

#### Métodos de pagamento
- **Pix** — QR code exibido na tela + código copia-e-cola
- **Cartão de crédito/débito** — processamento direto via Payment Brick
- **Boleto** — link gerado para pagamento

#### Checkout transparente
Usa o **Payment Brick** do Mercado Pago (SDK JS `@mercadopago/sdk-react`). O brick renderiza dentro da página de checkout e coleta os dados de pagamento sem redirecionamento externo.

#### Fluxo de pagamento
1. Usuário seleciona plano em `/planos` (ou modal)
2. Vai para `/planos/checkout/[slug]` — Payment Brick renderizado
3. Brick envia dados → `POST /api/payments/create` cria o pagamento via SDK
4. Webhook `POST /api/payments/webhook` recebe notificação do MP
5. Webhook atualiza status da assinatura e dispara emails

#### Benefícios por plano
- **Boletins por e-mail** — cotações selecionadas + notícias do agro (2x/dia, dias úteis)
- **Histórico de preços** — datepicker nas páginas de cotação para consultar preços anteriores
- **Limite de classificados** — controle por plano (Bronze: 3, Prata: 10, Ouro: ilimitado)
- **Dicas com IA** — calendário de comprar, manter ou vender em `/dicas` (todos os planos)
- **Notificação de cotações** — ícone de sino nas tabelas de cotação para acompanhar produtos

#### Admin
- `/admin/assinaturas` — 3 abas: Assinaturas, Planos, Alertas
- Conceder plano a usuário (temporário com data ou vitalício)
- Alterar/cancelar assinaturas
- Editar preços e benefícios de cada plano
- Configurar alertas de pagamento (cartão recusado, expiração, pix/boleto pendente)

#### Credenciais do Mercado Pago

Obtenha as credenciais no painel de desenvolvedor do Mercado Pago:

1. Acesse **[https://www.mercadopago.com.br/developers/panel/app](https://www.mercadopago.com.br/developers/panel/app)**
2. Crie uma nova aplicação (ou selecione uma existente) — tipo **Checkout Transparente**, **API de Pagamentos**
3. Em **Credenciais de produção**, copie:
   - **Access Token** → `MERCADOPAGO_ACCESS_TOKEN`
   - **Public Key** → `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY`
4. Em **Webhooks** (menu lateral):
   - Configure a URL: `https://seudominio.com.br/api/payments/webhook`
   - Selecione o evento: **Pagamentos**

Para testes, use as **Credenciais de teste** (sandbox) da mesma página. O Mercado Pago fornece cartões e usuários de teste para simular pagamentos.

> **Importante:** em desenvolvimento, use credenciais de teste. Em produção, troque para as credenciais de produção e configure o webhook com a URL real.

#### Boletins e alertas (systemd timer)

O script `src/db/bulletins.ts` roda via timer systemd (`agrocomm-bulletins.timer`), 2x/dia em dias úteis (07:00 e 17:00):

- **Boletim de cotações** — envia cotações acompanhadas pelo usuário
- **Boletim de notícias** — últimas notícias das últimas 24h
- **Alerta de expiração** — avisa N dias antes do vencimento
- **Alerta de expirado** — lembra quem deixou o plano vencer
- **Lembrete de Pix/boleto** — reenvia QR code ou link para pagamentos pendentes

```bash
# Status do timer
systemctl status agrocomm-bulletins.timer
journalctl -u agrocomm-bulletins.service -n 50

# Executar manualmente
pnpm tsx src/db/bulletins.ts
```

#### Cotações por WhatsApp (systemd timer)

O `agrocomm-whatsapp.timer` chama `POST /api/admin/whatsapp` às 18:30 em dias úteis, depois da última coleta. Cada usuário recebe apenas as cotações coletadas desde o último envio bem-sucedido; sem cotação nova, nada é enviado. Os assinantes manuais do painel `/admin/whatsapp` continuam sendo enviados pelo botão.

```bash
systemctl status agrocomm-whatsapp.timer
journalctl -u agrocomm-whatsapp.service -n 50
journalctl -u agrocomm.service | grep "WhatsApp cotações"
```

### 📬 Formulário de Contato
- Server Action salva mensagem na tabela `contact_messages`
- Envio de e-mail via **Nodemailer** (quando SMTP configurado)
- Template HTML inline no e-mail
- Validação server-side com limites de tamanho

---

## Estrutura de Pastas

```
agrocomm/
├── ansible/                   # Provisionamento da VPS
│   ├── inventory.ini
│   ├── playbook.yml
│   └── files/
│       ├── nginx/
│       │   └── agrocomm.conf
│       └── systemd/
│           ├── agrocomm.service
│           ├── agrocomm-scraper.service
│           ├── agrocomm-scraper.timer
│           ├── agrocomm-bulletins.service
│           ├── agrocomm-bulletins.timer
│           ├── agrocomm-whatsapp.service
│           ├── agrocomm-whatsapp.timer
│           ├── agrocomm-backup.service
│           ├── agrocomm-backup.timer
│           ├── agrocomm-backup-prune.service
│           └── agrocomm-backup-prune.timer
├── drizzle/                   # Migrações geradas pelo drizzle-kit
├── scripts/
│   ├── ansible.sh
│   └── deploy.sh
├── src/
│   ├── config.ts              # Links de navegação (navLinks, footerLinks)
│   ├── server.ts              # Custom server Next.js + Socket.IO
│   ├── actions/
│   │   ├── admin.ts           # Ações de admin (CRUD, stats, scraping)
│   │   ├── admin-subscriptions.ts  # Admin: gerenciar assinaturas/planos/alertas
│   │   ├── auth.ts            # Login, registro, logout
│   │   ├── classifieds.ts     # CRUD classificados (com gate por plano)
│   │   ├── contact.ts         # Submit formulário de contato + Nodemailer
│   │   ├── news.ts            # Queries de notícias + tags
│   │   ├── quotes.ts          # Queries de cotações + histórico por data
│   │   └── subscriptions.ts   # Ações de assinatura do usuário
│   ├── app/
│   │   ├── layout.tsx         # Layout raiz (parallel route @modal)
│   │   ├── page.tsx           # Página inicial (cotações + sidebar CBOT + news drops)
│   │   ├── globals.css
│   │   ├── @modal/            # Parallel route: modais interceptados
│   │   │   ├── default.tsx
│   │   │   ├── (.)ajuda/page.tsx
│   │   │   ├── (.)sobre/page.tsx
│   │   │   ├── (.)suporte/page.tsx
│   │   │   └── (.)planos/
│   │   │       ├── page.tsx              # Modal: seletor de planos
│   │   │       └── checkout/[slug]/page.tsx  # Modal: checkout
│   │   ├── ajuda/page.tsx     # Página completa: Central de Ajuda
│   │   ├── sobre/page.tsx     # Página completa: Sobre a AgroComm
│   │   ├── suporte/page.tsx   # Página completa: Formulário de contato
│   │   ├── planos/
│   │   │   ├── page.tsx               # Seletor de planos
│   │   │   ├── resultado/page.tsx     # Resultado do pagamento
│   │   │   └── checkout/[slug]/page.tsx  # Checkout com Payment Brick
│   │   ├── admin/             # Dashboard admin (protegido)
│   │   │   └── assinaturas/page.tsx   # Admin: assinaturas/planos/alertas
│   │   ├── api/
│   │   │   ├── commodities/route.ts   # REST API: preços CBOT (SSR fallback)
│   │   │   ├── health/route.ts
│   │   │   ├── track/route.ts
│   │   │   ├── payments/
│   │   │   │   ├── create/route.ts    # Criar pagamento via MP SDK
│   │   │   │   ├── webhook/route.ts   # Webhook do Mercado Pago
│   │   │   │   └── status/[id]/route.ts  # Consultar status (polling Pix)
│   │   │   └── admin/
│   │   │       ├── scrape/route.ts
│   │   │       └── scrape-news/route.ts
│   │   ├── cotacoes/          # Páginas de cotações por produto
│   │   └── noticias/          # Lista de notícias + detalhe ([slug])
│   ├── components/
│   │   ├── CheckoutClient.tsx       # Fluxo checkout (form → resultado)
│   │   ├── CommoditiesTableClient.tsx
│   │   ├── CommoditySidebar.tsx     # Sidebar CBOT com Socket.IO + gráfico
│   │   ├── ContactForm.tsx          # Formulário de contato (client)
│   │   ├── Footer.tsx               # Footer com links ajuda/sobre/suporte
│   │   ├── Header.tsx
│   │   ├── HistoryDatePicker.tsx    # Datepicker para histórico de preços
│   │   ├── HistoryQuotesClient.tsx  # Wrapper: datepicker + tabela histórico
│   │   ├── Modal.tsx                # Modal genérico para parallel routes
│   │   ├── PaymentBrick.tsx         # Wrapper do Payment Brick MP
│   │   ├── PlanSelector.tsx         # Cards de planos com toggle mensal/semanal
│   │   ├── QuoteChart.tsx
│   │   ├── QuoteNotificationButton.tsx  # Sino de notificação por cotação
│   │   ├── QuoteSubscriptionManager.tsx # Gerenciar cotações acompanhadas
│   │   ├── ShareButtons.tsx
│   │   ├── SubscriptionCard.tsx     # Card do plano atual (/ajustes)
│   │   └── admin/
│   │       └── SubscriptionsManager.tsx  # Admin: manager de assinaturas
│   ├── db/
│   │   ├── index.ts
│   │   ├── schema.ts          # Todas as tabelas (incluindo assinaturas/pagamentos)
│   │   ├── seed.ts            # Seed: planos, alertas, permissões
│   │   ├── scrape.ts
│   │   └── bulletins.ts       # Script de boletins e alertas (systemd timer)
│   ├── emails/                # Templates Pug para emails
│   │   ├── subscription-welcome/    # Bem-vindo ao plano
│   │   ├── payment-success/         # Pagamento confirmado
│   │   ├── payment-failed/          # Falha no pagamento
│   │   ├── subscription-expiring/   # Plano expirando
│   │   ├── subscription-expired/    # Plano expirou
│   │   ├── quote-bulletin/          # Boletim de cotações
│   │   ├── news-bulletin/           # Boletim de notícias
│   │   ├── pix-payment/             # QR code Pix
│   │   └── boleto-payment/          # Link do boleto
│   └── lib/
│       ├── auth.ts
│       ├── email.ts           # Funções de envio (9 templates de assinatura)
│       ├── mercadopago.ts     # SDK MP: criar pagamento, webhook, consulta
│       ├── password.ts
│       └── scraper.ts         # Scraper com full-content + tags extraction
├── drizzle.config.ts
├── next.config.ts
└── biome.json
```

---

## Banco de Dados — Schema

| Tabela              | Descrição                                                    |
|---------------------|--------------------------------------------------------------|
| `users`             | Usuários do sistema (auth)                                   |
| `oauth_accounts`    | Contas do Google vinculadas aos usuários                     |
| `refresh_tokens`    | Tokens de refresh JWT vinculados ao usuário                  |
| `products`          | Produtos cotados (soja, milho, boi gordo, etc.)              |
| `regions`           | Regiões de referência (MS, SP, PR...)                        |
| `sources`           | Fontes de scraping com prioridade e flag de ativo/inativo    |
| `quotes`            | Cotações coletadas (preço, variação, data, produto, região)  |
| `scraper_logs`      | Log de cada execução do scraper (status, qtd inserida, erro) |
| `news_articles`     | Notícias com conteúdo completo (`content` HTML)              |
| `tags`              | Tags/categorias (nome único + slug)                          |
| `news_article_tags` | Tabela de junção notícias ↔ tags                             |
| `contact_messages`  | Mensagens enviadas pelo formulário de contato                |
| `subscription_plans`| Planos de assinatura (Bronze, Prata, Ouro) com preços e benefícios |
| `subscriptions`     | Assinatura do usuário (status, período, MP IDs, admin-granted) |
| `payments`          | Histórico de pagamentos (MP ID, status, método, Pix/boleto)  |
| `subscription_alert_settings` | Configuração de alertas de pagamento (admin)         |
| `subscription_alerts` | Log de alertas enviados por assinatura                     |
| `user_quote_subscriptions` | Cotações acompanhadas pelo usuário (boletins)         |
| `ai_tips`           | Recomendações da IA, uma por commodity por dia               |
| `ai_tip_jobs`, `groq_requests`, `groq_queue_state` | Fila global e controle de cota da Groq |

---

## Autenticação

Há duas formas de entrar — **e-mail e senha** ou **Google** — e ambas terminam na mesma sessão: um JWT (HS256, 7 dias) no cookie `session` (`httpOnly`, `sameSite=lax`, `secure` em produção), criado por `startUserSession()` em `src/lib/auth.ts`. Cargos, permissões, assinaturas e logs funcionam igual nos dois casos.

### E-mail e senha

- Cadastro em `/cadastro` (Turnstile em produção) → e-mail com link de ativação válido por 24 h → login liberado.
- Senhas com `scrypt` e salt individual (`src/lib/password.ts`).
- Redefinição em `/esqueci-senha`, com link válido por 60 min.
- Os campos de senha do login e do cadastro usam `PasswordInput`, com ícone para mostrar/esconder.

### Google

OpenID Connect no servidor (Authorization Code + PKCE, `state` e `nonce`) com [`openid-client`](https://github.com/panva/openid-client), certificada pela OpenID Foundation e do mesmo autor da `jose`, já usada nas sessões. Nenhum script do Google é carregado no navegador, e os tokens do Google são descartados após a leitura do perfil.

| Arquivo | Papel |
|---------|-------|
| `src/app/api/auth/google/route.ts` | Inicia o fluxo (`?intent=link` para vincular em `/ajustes`) |
| `src/app/api/auth/google/callback/route.ts` | Recebe o retorno, abre a sessão e grava os logs |
| `src/lib/google-oauth.ts` | Protocolo OIDC e cookies temporários assinados (10 min) |
| `src/lib/google-account.ts` | Regras para encontrar, criar e vincular contas |
| `src/lib/google-messages.ts` | Mensagens exibidas a partir de `?google=<código>` |
| `src/actions/google.ts` | Desvincular em `/ajustes` |

O vínculo fica na tabela `oauth_accounts` e usa o identificador fixo do Google (`sub`), não o e-mail. Ao entrar com o Google:

| Situação | Resultado |
|----------|-----------|
| Google já vinculado | Entra direto |
| E-mail sem cadastro | Cria a conta já ativa, sem senha |
| E-mail de uma conta **ativa** | Pede a senha **uma vez** e vincula; depois entra direto |
| E-mail de um cadastro **não ativado** | Ativa a conta e descarta a senha antiga (só para `@gmail.com` e Google Workspace; nos demais, é preciso ativar pelo e-mail) |
| Conta vinculada, mas desativada no admin | Acesso negado, como no login por senha |

> A senha é exigida na conta ativa porque o e-mail pode ser trocado em `/ajustes` sem confirmação. Vincular automaticamente permitiria que alguém colocasse o e-mail de outra pessoa na própria conta e a esperasse entrar nela.

Em `/ajustes` o usuário pode vincular ou desvincular o Google. Quem se cadastrou pelo Google tem `password_hash` vazio e pode definir uma senha ali mesmo ou em `/esqueci-senha`; só é possível desvincular depois de ter uma senha. Administradores acessando como outro usuário não podem vincular nem desvincular.

Ações registradas em `/admin/logs`: `register` e `login_success` (com `provider: "google"` nos detalhes), `google_linked` e `google_unlinked`.

#### Como obter o `GOOGLE_CLIENT_ID` e o `GOOGLE_CLIENT_SECRET`

As credenciais são gratuitas e criadas no Google Cloud. Use uma conta do Google da empresa, não uma pessoal: quem perde o acesso a ela perde a administração do login. Os nomes do painel estão em português com o equivalente em inglês entre parênteses e podem variar um pouco.

**1. Criar o projeto**

1. Acesse [console.cloud.google.com](https://console.cloud.google.com/) e aceite os termos, se for o primeiro acesso.
2. No seletor de projetos, no topo da página, clique em **Novo projeto** (*New project*).
3. Dê o nome `AgroComm`, clique em **Criar** (*Create*) e confira se ele ficou selecionado no topo.

Não é preciso ativar nenhuma API na biblioteca.

**2. Configurar a tela de consentimento**

1. Abra o [Google Auth Platform](https://console.cloud.google.com/auth/overview) e clique em **Começar** (*Get started*).
2. Preencha:

   | Campo | Valor |
   |-------|-------|
   | Nome do app (*App name*) | `AgroComm` |
   | E-mail de suporte (*User support email*) | E-mail da conta ou de um Grupo do Google que você administra |
   | Público-alvo (*Audience*) | **Externo** (*External*). "Interno" só aceita contas da sua organização no Workspace |
   | Dados de contato (*Contact information*) | E-mail que receberá os avisos do Google sobre o projeto |

3. Aceite a política de dados do usuário e conclua em **Criar** (*Create*).
4. Em [**Branding**](https://console.cloud.google.com/auth/branding), preencha e salve:

   | Campo | Valor |
   |-------|-------|
   | Página inicial (*Home page*) | `https://agrocomm.com.br` |
   | Política de privacidade (*Privacy policy*) | `https://agrocomm.com.br/privacidade` |
   | Termos de serviço (*Terms of service*) | `https://agrocomm.com.br/termos` |
   | Domínios autorizados (*Authorized domains*) | `agrocomm.com.br` |

Em **Acesso a dados** (*Data access*), não adicione escopos além de `openid`, `email` e `profile`, os únicos que o app usa. Escopos sensíveis exigem uma verificação mais demorada do Google.

**3. Criar o cliente OAuth**

1. Abra [**Clientes**](https://console.cloud.google.com/auth/clients) (*Clients*) e clique em **Criar cliente** (*Create client*).
2. Em tipo de aplicativo, escolha **Aplicativo da Web** (*Web application*) e dê um nome, como `AgroComm Web`.
3. Deixe **Origens JavaScript autorizadas** (*Authorized JavaScript origins*) vazio: o fluxo acontece todo no servidor.
4. Em **URIs de redirecionamento autorizados** (*Authorized redirect URIs*), adicione as duas, exatamente assim, sem barra no final:
   - `https://agrocomm.com.br/api/auth/google/callback`
   - `http://localhost:3000/api/auth/google/callback`
5. Clique em **Criar** (*Create*).

**4. Copiar as credenciais**

A janela exibida após a criação mostra os dois valores:

| No painel do Google | Variável | Formato |
|---------------------|----------|---------|
| ID do cliente (*Client ID*) | `GOOGLE_CLIENT_ID` | `xxxxxxxx.apps.googleusercontent.com` |
| Chave secreta do cliente (*Client secret*) | `GOOGLE_CLIENT_SECRET` | `GOCSPX-xxxxxxxx` |

> **O segredo só aparece por inteiro nesse momento.** Copie-o ou baixe o JSON antes de fechar a janela e guarde em um gerenciador de senhas. Depois, o painel mostra apenas os quatro últimos caracteres. Nunca coloque o segredo no Git nem em uma variável `NEXT_PUBLIC_*`.

**5. Configurar o app**

1. Adicione as variáveis ao `.env`, sem espaços em volta do `=`:

   ```env
   GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxx
   ```

2. **Desenvolvimento:** rode `pnpm push` para criar a tabela `oauth_accounts` e reinicie o `pnpm dev`.
3. **Produção:** edite o `.env` em `/var/www/agrocomm`, replique as duas linhas no `.env.production` (é ele que o serviço carrega; o deploy o recria a partir do `.env`) e reinicie com `sudo systemctl restart agrocomm`. O deploy já cria a tabela.

Sem as duas variáveis, os botões do Google não aparecem e o restante funciona normalmente. Elas são lidas em tempo de execução, então não precisam entrar no secret `BUILD_ENV`.

**6. Publicar e verificar a marca**

1. Em [**Público-alvo**](https://console.cloud.google.com/auth/audience) (*Audience*), clique em **Publicar app** (*Publish app*) para mudar o status de "Em teste" para "Em produção".
2. Para exibir o nome e o logotipo do AgroComm na tela do Google, em vez de só o domínio, confirme a propriedade de `agrocomm.com.br` no [Search Console](https://search.google.com/search-console/about) com uma conta que seja proprietária ou editora do projeto.
3. Em **Branding**, clique em **Verificar marca** (*Verify branding*) e, quando aprovada, em **Publicar marca** (*Publish branding*).

**7. Testar**

1. Abra `http://localhost:3000/login` e clique no botão do Google.
2. Escolha uma conta. Se o e-mail não tiver cadastro, a conta é criada e a sessão é aberta.
3. Confira o registro em `/admin/logs` e repita o teste em produção.

#### Trocar o segredo (perda ou vazamento)

1. Em **Clientes**, abra o cliente e clique em **Adicionar chave secreta** (*Add secret*). São permitidas até duas ao mesmo tempo.
2. Atualize `GOOGLE_CLIENT_SECRET` como no passo 5, reinicie o app e teste o login.
3. Desative (*Disable*) a chave antiga e depois a exclua. Em caso de vazamento, desative-a imediatamente.

O `GOOGLE_CLIENT_ID` não muda, e os vínculos dos usuários são mantidos.

> O Google exclui clientes OAuth sem uso por seis meses, com aviso por e-mail 30 dias antes. Em geral, dá para restaurá-los em até 30 dias após a exclusão.

#### Problemas comuns

| Sintoma | Causa provável |
|---------|----------------|
| `redirect_uri_mismatch` na tela do Google | URI diferente da cadastrada. Em produção ela vem de `NEXT_PUBLIC_APP_URL`; em desenvolvimento é sempre `http://localhost:3000`. Alterações no painel levam de 5 minutos a algumas horas para valer |
| "Não foi possível concluir o acesso" | Fluxo com mais de 10 min, cookies bloqueados ou segredo incorreto. Detalhes em `journalctl -u agrocomm`, com o prefixo `[google-auth]` |
| "Não está disponível no momento" | Variáveis ausentes ou servidor sem acesso a `accounts.google.com` |

---

## Scraping

### Fontes de Cotações

| Prioridade | Slug                | URL Base                                                  | Dados            |
|------------|---------------------|-----------------------------------------------------------|------------------|
| 1          | `scotconsultoria`   | `https://www.scotconsultoria.com.br/cotacoes/`            | Pecuária         |
| 2          | `noticiasagricolas` | `https://www.noticiasagricolas.com.br/cotacoes/`          | Grãos            |
| 10         | `conab`             | `https://portaldeinformacoes.conab.gov.br/download-arquivos.html` | Leite ao produtor (média semanal por UF) |

> O scraper constrói URLs dinamicamente por produto/estado a partir da URL base. A tabela `sources` armazena a URL geral.

### Preços Internacionais (CBOT)

| Símbolo | Commodity  | Bolsa |
|---------|-----------|-------|
| ZS=F    | Soja      | CBOT  |
| ZC=F    | Milho     | CBOT  |
| LE=F    | Boi Gordo | CBOT  |

Dados obtidos via Yahoo Finance API (gratuita), atualizados a cada 60 segundos via Socket.IO.

### Notícias

- Scraping busca notícias, baixa o conteúdo completo e extrai tags (meta keywords, elements de tag)
- Se nenhuma tag é encontrada, gera automaticamente a partir do título
- Deduplicação por constraint `UNIQUE` em `sourceUrl`
- Agendamento: 2x/dia via `agrocomm-scraper.timer`

### Agendamento (systemd)

O scraper roda via `agrocomm-scraper.timer` + `agrocomm-scraper.service`:

```bash
systemctl status agrocomm-scraper.timer
journalctl -u agrocomm-scraper.service -n 50
```

Os boletins e alertas de assinatura rodam via `agrocomm-bulletins.timer` + `agrocomm-bulletins.service` (07:00 e 17:00, dias úteis):

```bash
systemctl status agrocomm-bulletins.timer
journalctl -u agrocomm-bulletins.service -n 50
```

O `agrocomm-backup.timer` copia o banco para `/var/backups/agrocomm` às 03:00, e o `agrocomm-backup-prune.timer` apaga os backups antigos às 03:30, mantendo só o mais recente (`KEEP` em `agrocomm-backup-prune.service`). Se o backup mais recente estiver corrompido, nada é apagado. Para rodar a limpeza da sua máquina:

```bash
./scripts/prune-backups.sh --dry-run   # só mostra o que seria apagado
./scripts/prune-backups.sh
```

---

## Deploy

### Pré-requisitos na VPS

1. Ansible instalado localmente
2. Editar `ansible/inventory.ini` com o IP da VPS
3. Chave SSH configurada

### Provisionar VPS (primeira vez)

```bash
./scripts/ansible.sh
# Modo dry-run (sem alterações):
./scripts/ansible.sh --check
```

### Deploy de nova versão

```bash
# Na VPS, dentro de /var/www/agrocomm:
./scripts/deploy.sh
```

O script:
1. Copia o projeto para `/tmp/agrocomm`
2. Instala dependências e faz o build
3. Para o serviço, substitui o diretório e reinicia

---

## Backup e Restauração (Admin)

- Download de backup completo no admin: arquivo `.zip` com banco SQLite + mídias (`avatars`, `classifieds`, `posts`)
- Restauração aceita: `.zip`, `.db/.sqlite` e `.sql`
- Antes de restaurar banco, o sistema sempre cria cópia de segurança em `drizzle/backups/`
- Em restore via `.sql`, o arquivo é preservado em `drizzle/backups/` para auditoria e para fluxos de migração para Postgres
- A extração de arquivos de mídia no `.zip` aplica validações de caminho para evitar path traversal
- O proxy Nginx do app aceita uploads de até `200m` para cobrir restores de backup grandes

---

## Criando um Branch Limpo (sem histórico)

Para iniciar uma reescrita completa da stack (ex: migração para outra linguagem/framework) sem herdar nenhum arquivo ou commit do `main`, use um **orphan branch**. O `main` permanece intocado.

```bash
# 1. Garanta que não há alterações pendentes
git status

# 2. Crie o branch órfão (sem histórico de commits)
git checkout --orphan nome-do-branch

# 3. Remova todos os arquivos do working tree (mantidos apenas no histórico do main)
git rm -rf .

# 4. Adicione os novos arquivos do projeto (ex: estrutura inicial em Go)
#    ... crie seus arquivos aqui ...
git add .

# 5. Primeiro commit do novo branch, sem relação com o histórico do main
git commit -m "feat: initial commit da nova stack"

# 6. Envie o branch ao remoto
git push -u origin nome-do-branch
```

Para voltar ao `main` a qualquer momento:

```bash
git checkout main
```

O `main` e o novo branch coexistem no mesmo repositório, sem interferência — apenas não dê `merge`/`rebase` entre eles se a intenção é mantê-los como históricos totalmente independentes.

---

## Configuração do WhatsApp Business API (Meta)

Este projeto usa a API oficial da Meta para:

- enviar mensagens WhatsApp para assinantes/admin;
- enviar código OTP de confirmação de telefone no fluxo de `/ajustes`.

### 1) Pré-requisitos

Antes de configurar no código, garanta que você possui:

1. Conta no **Meta Business Manager** com verificação concluída (recomendado para produção).
2. Uma **WhatsApp Business Account (WABA)** ativa.
3. Um número de telefone habilitado no WhatsApp Business Platform.
4. Permissão para criar app e usuários de sistema no Business Manager.

### 2) Criar app no painel da Meta

1. Acesse: **https://developers.facebook.com/apps/**
2. Clique em **Create App**.
3. Selecione o tipo de app adequado para integrações business (WhatsApp).
4. Dentro do app, adicione o produto **WhatsApp**.
5. Em **WhatsApp > API Setup**, anote:
   - **Phone Number ID** (usado em `WHATSAPP_PHONE_NUMBER_ID`)
   - **WhatsApp Business Account ID** (opcional no app hoje, mas útil para operação)

### 3) Gerar token estável para produção

Para ambiente de produção, não use token temporário do painel.

1. No Business Manager, crie um **System User**.
2. Vincule esse usuário de sistema ao app e à WABA.
3. Gere um **Permanent Access Token**.
4. Garanta escopos mínimos:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`

Use esse token em `WHATSAPP_TOKEN`.

### 4) Criar template de OTP (recomendado)

O projeto suporta envio OTP por template aprovado da Meta.

1. Em **WhatsApp Manager > Message Templates**, crie um template.
2. Categoria recomendada: **Authentication**.
3. Idioma: **Português (Brasil)** (`pt_BR`) ou outro suportado.
4. No corpo da mensagem, inclua variável para o código (ex.: `{{1}}`).
5. Publique e aguarde aprovação.

Depois configure:

- `WHATSAPP_OTP_TEMPLATE_NAME` com o nome exato aprovado.
- `WHATSAPP_OTP_TEMPLATE_LANGUAGE` com o locale do template (ex.: `pt_BR`).

Se `WHATSAPP_OTP_TEMPLATE_NAME` não estiver definido, o sistema usa fallback para mensagem de texto simples.

### 5) Configurar variáveis de ambiente

No servidor de produção, preencha as variáveis de WhatsApp (veja tabela na seção abaixo):

- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_TOKEN`
- `WHATSAPP_OTP_TEMPLATE_NAME` (recomendado)
- `WHATSAPP_OTP_TEMPLATE_LANGUAGE` (opcional, padrão `pt_BR`)

Depois reinicie o serviço para aplicar:

```bash
sudo systemctl restart agrocomm.service
sudo systemctl status agrocomm.service
```

### 6) Webhook da Meta (opcional neste fluxo, recomendado para operação)

Hoje o envio principal é de saída (outbound). Ainda assim, configurar webhook é recomendado para rastrear entregas e preparar fluxos futuros de entrada.

1. No app Meta, abra **WhatsApp > Configuration**.
2. Configure callback URL HTTPS pública (ex.: `https://seu-dominio.com.br/api/whatsapp/webhook`).
3. Defina verify token e salve no ambiente (`WHATSAPP_WEBHOOK_VERIFY_TOKEN`).
4. Assine eventos como `messages` e `message_template_status_update`.

> Observação: se você ainda não expôs a rota de webhook no app, mantenha as variáveis prontas e habilite quando publicar o endpoint.

### 7) Teste de ponta a ponta no AgroComm

1. Faça login com usuário válido.
2. Acesse `/ajustes`.
3. Preencha país/prefixo + código de área + número.
4. Aguarde o envio automático do OTP.
5. Digite o código recebido e confirme.
6. Verifique se o telefone foi salvo e marcado como verificado.

### 8) Checklist de produção

- Token permanente configurado (não temporário)
- Número em modo produção (não apenas número de teste)
- Template OTP aprovado no idioma correto
- Rate limit monitorado
- Logs de erro da API monitorados no servidor

### 8.1) Limites

- O AgroComm aplica uma fila serial para envios de WhatsApp: apenas um usuário recebe mensagem por vez e existe um intervalo mínimo de `2 minutos` entre um envio e outro.
- Isso vale tanto para OTP quanto para disparos administrativos/em massa.
- No nível do aplicativo da Meta, a limitação de volume define quantas chamadas de API podem ser feitas dentro de um período específico.
- Esses limites se aplicam às chamadas feitas com qualquer token de acesso que não seja token de acesso da Página e também às chamadas das APIs de anúncios.
- O total de chamadas que o aplicativo pode fazer por hora é `200 x número de usuários`.
- Esse limite não é por usuário: um usuário individual pode exceder 200 chamadas por hora, desde que o total agregado de todos os usuários permaneça abaixo do máximo permitido para o aplicativo.
- Os números exibidos pela Meta nessa página são aproximados e servem para ajudar a gerenciar o consumo do limite.

### 9) Troubleshooting rápido

- **Erro 401/403 na Meta API**: token inválido, expirado ou sem escopo.
- **Template não envia**: nome/idioma divergentes ou template sem aprovação.
- **Mensagem não chega**: número destino fora do padrão internacional (E.164) ou bloqueio do WhatsApp.
- **Funciona em dev e falha em produção**: variável ausente no ambiente do serviço systemd.

---

## Variáveis de Ambiente

| Variável                       | Descrição                          | Exemplo                  |
|--------------------------------|------------------------------------|--------------------------|
| `DB_FILE_NAME`                 | Caminho para o arquivo SQLite      | `./drizzle/agrocomm.db`  |
| `JWT_SECRET`                   | Segredo para assinar os JWTs       | string aleatória longa   |
| `GOOGLE_CLIENT_ID`             | ID do cliente OAuth do Google (opcional; [como obter](#como-obter-o-google_client_id-e-o-google_client_secret)) | `xxx.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET`         | Segredo do cliente OAuth do Google | `GOCSPX-...`             |
| `SMTP_HOST`                    | Servidor SMTP para emails          | `smtp.gmail.com`         |
| `SMTP_PORT`                    | Porta SMTP                         | `587`                    |
| `SMTP_USER`                    | Usuário de autenticação SMTP       | `user@gmail.com`         |
| `SMTP_PASS`                    | Senha de autenticação SMTP         | `app-password`           |
| `SMTP_SECURE`                  | Usar TLS                           | `true`                   |
| `CONTACT_EMAIL`                | Email destinatário do contato      | `contato@agrocomm.com`   |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`| Google Analytics Measurement ID    | `G-XXXXXXXXXX`           |
| `MERCADOPAGO_ACCESS_TOKEN`     | Access Token do Mercado Pago       | `APP_USR-...`            |
| `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY` | Public Key do MP (exposta no client) | `APP_USR-...`      |
| `GROQ_TOKEN`                    | Chave da API da Groq (dicas com IA) | `gsk_...`               |
| `WHATSAPP_PHONE_NUMBER_ID`      | ID do número no WhatsApp Cloud API | `123456789012345`        |
| `WHATSAPP_TOKEN`                | Token da API oficial da Meta       | `EAA...`                 |
| `WHATSAPP_OTP_TEMPLATE_NAME`    | Nome do template OTP aprovado      | `agrocomm_otp_code`      |
| `WHATSAPP_OTP_TEMPLATE_LANGUAGE`| Locale do template OTP             | `pt_BR`                  |
| `WHATSAPP_BUSINESS_ACCOUNT_ID`  | ID da conta WABA (operacional)     | `987654321098765`        |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Token de verificação do webhook    | string aleatória longa   |

Arquivo `.env` na raiz; em produção é copiado como `.env.production`.

---

## Comandos Úteis

```bash
# Desenvolvimento
pnpm dev

# Banco de dados
pnpm drizzle-kit push    # Aplica o schema no SQLite (NUNCA usar migrate)
pnpm db:seed             # Insere dados de exemplo
pnpm db:scrape           # Executa o scraper manualmente

# Deploy
pnpm build
pnpm start               # Porta 4000

# Linter/formatter
pnpm lint
pnpm format
```

---

## Guia para o Copilot

### Convenções do projeto

- **App Router** do Next.js 16 — use `app/` para rotas, `components/` para componentes reutilizáveis.
- Componentes de servidor por padrão; use `"use client"` apenas quando necessário (estado, eventos).
- **Drizzle ORM** com SQLite/libSQL — priorizar APIs nativas do Drizzle (`select/insert/update/delete`, relations, query builder).
- SQL raw apenas quando inevitável (ex: restauração/importação de backup `.sql` enviado por usuário).
- **Nunca usar `drizzle-kit migrate`** — sempre `pnpm drizzle-kit push`.
- Estilização com **Tailwind CSS v4** — sem CSS Modules; classes utilitárias diretas.
- **Biome** para lint e format — não usar ESLint/Prettier.
- **pnpm** como gerenciador de pacotes — nunca npm ou yarn.
- Arquivos TypeScript (`.ts`/`.tsx`) em todo o projeto.

### Padrões de código

- **Nunca usar o tipo `any`** — nem como anotação, asserção (`as any`) ou parâmetro genérico. Use tipos adequados, `unknown`, generics ou type narrowing.
- Biome impõe `noExplicitAny: "error"` — qualquer uso de `any` falhará no lint.
- Exports default em componentes/páginas; named exports em funções utilitárias.
- Tipagem explícita apenas quando o TypeScript não consegue inferir.
- Sem comentários óbvios; comentar apenas lógicas complexas.
- Tratar erros na borda do sistema (API routes, scraper) — componentes internos podem assumir dados válidos.

### Onde adicionar cada coisa

| O que                    | Onde                                         |
|--------------------------|----------------------------------------------|
| Nova rota/página         | `src/app/<rota>/page.tsx`                    |
| API endpoint             | `src/app/api/<rota>/route.ts`                |
| Componente reutilizável  | `src/components/`                            |
| Server action            | `src/actions/<domínio>.ts`                   |
| Lógica de banco          | `src/db/`                                    |
| Constantes globais       | `src/config.ts`                              |
| Rota paralela (modal)    | `src/app/@modal/(.)<rota>/page.tsx`          |
| Template de email        | `src/emails/<nome>/html.pug` + `text.pug`   |
| Funções de email         | `src/lib/email.ts`                           |
| Tipos globais            | `src/types.ts` (criar se precisar)           |

---

_Documentação gerada automaticamente — atualize conforme o projeto evolui._
