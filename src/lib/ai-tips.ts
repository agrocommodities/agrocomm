import { and, asc, eq, gte } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { aiTips, chicagoQuotes, products, quotes } from "../db/schema";
import {
  buildNationalSeries,
  monthlyAverages,
  type Indicators,
  type SeriesPoint,
} from "./price-series";
import {
  addDays,
  brazilToday,
  TIP_HORIZON_DAYS,
  type TipAction,
  type TipCommodity,
  type TipConfidence,
  type TipWindow,
} from "./tip-commodities";

/** Menos dias de cotação que isso não sustentam nenhuma recomendação */
export const MIN_OBSERVATIONS = 10;
const HISTORY_DAYS = 400;

const ACTIONS: TipAction[] = ["comprar", "manter", "vender"];
const CONFIDENCES: TipConfidence[] = ["baixa", "media", "alta"];

export interface GeneratedTip {
  action: TipAction;
  confidence: TipConfidence;
  summary: string;
  rationale: string;
  risks: string[];
  windows: TipWindow[];
}

/** Série de preços da commodity, ou null se não há dados recentes suficientes */
export async function loadSeries<T extends Record<string, unknown>>(
  db: LibSQLDatabase<T>,
  commodity: TipCommodity,
): Promise<SeriesPoint[] | null> {
  const today = brazilToday();
  const since = addDays(today, -HISTORY_DAYS);

  let series: SeriesPoint[];
  if (commodity.source === "chicago") {
    series = await db
      .select({ date: chicagoQuotes.quoteDate, price: chicagoQuotes.price })
      .from(chicagoQuotes)
      .where(
        and(
          eq(chicagoQuotes.key, commodity.key),
          gte(chicagoQuotes.quoteDate, since),
        ),
      )
      .orderBy(asc(chicagoQuotes.quoteDate));
  } else {
    const rows = await db
      .select({
        cityId: quotes.cityId,
        date: quotes.quoteDate,
        price: quotes.price,
      })
      .from(quotes)
      .innerJoin(products, eq(quotes.productId, products.id))
      .where(
        and(eq(products.slug, commodity.key), gte(quotes.quoteDate, since)),
      )
      .orderBy(asc(quotes.quoteDate), asc(quotes.id));
    series = buildNationalSeries(rows, commodity.staleDays);
  }

  const last = series.at(-1);
  if (
    !last ||
    series.length < MIN_OBSERVATIONS ||
    last.date < addDays(today, -commodity.staleDays)
  ) {
    return null;
  }
  return series;
}

// ── Prompt ───────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `Você é um analista de mercado agropecuário que escreve para produtores e compradores rurais brasileiros, em português simples e direto.

Com os dados de preço fornecidos, diga o que fazer hoje com a commodity e monte um calendário para os próximos ${TIP_HORIZON_DAYS} dias:
- "comprar": bom momento para quem precisa adquirir o produto.
- "vender": bom momento para quem tem o produto para negociar.
- "manter": melhor esperar antes de comprar ou vender.

Regras:
- Baseie-se na tendência, na posição do preço dentro da faixa do período e na sazonalidade conhecida da commodity no Brasil (safra, entressafra, demanda). Para contratos de Chicago, considere também a safra dos EUA.
- Não cite notícias, eventos, previsões de terceiros nem números que não estejam nos dados.
- Nunca prometa lucro nem trate o futuro como certo. Use "tende a", "pode". Não chame nenhuma negociação de segura, garantida ou sem risco.
- Os dados cobrem só o período informado: escreva "mínima do período" e "máxima do período", nunca "histórica".
- Preço baixo que continua caindo não basta para "comprar", nem preço alto que continua subindo basta para "vender": aponte também um sinal de virada ou a sazonalidade. Sem isso, use "manter".
- Escreva para quem vive do campo: nada de jargão financeiro como "entrada", "posição" ou "pressão vendedora".
- Sinais fracos ou contraditórios pedem "manter" e confiança "baixa". Não force compra ou venda.
- janelas: de 1 a 4 períodos contíguos, em ordem, cobrindo da data inicial à final sem buracos nem sobreposição. Só abra um novo período quando a ação mudar. A ação da primeira janela deve ser igual ao campo acao.
- resumo: uma frase de até 160 caracteres. justificativa: de 2 a 4 frases. riscos: de 2 a 3 frases curtas sobre o que pode contrariar a recomendação. motivo: uma frase de até 120 caracteres.`;

const action = { type: "string", enum: ACTIONS };
const text = { type: "string" };

export const TIP_SCHEMA = {
  name: "recomendacao",
  schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "acao",
      "confianca",
      "resumo",
      "justificativa",
      "riscos",
      "janelas",
    ],
    properties: {
      acao: action,
      confianca: { type: "string", enum: CONFIDENCES },
      resumo: text,
      justificativa: text,
      riscos: { type: "array", items: text },
      janelas: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["inicio", "fim", "acao", "motivo"],
          properties: {
            inicio: { type: "string", description: "AAAA-MM-DD" },
            fim: { type: "string", description: "AAAA-MM-DD, inclusivo" },
            acao: action,
            motivo: text,
          },
        },
      },
    },
  },
};

const round = (n: number) => Number(n.toPrecision(5));
const percent = (n: number | null) =>
  n === null ? "sem dados" : `${n.toFixed(1)}%`;

export function buildPrompt(
  commodity: TipCommodity,
  series: SeriesPoint[],
  indicators: Indicators,
  today: string,
): { system: string; user: string } {
  const points = (list: SeriesPoint[]) =>
    list.map((p) => `${p.date}: ${round(p.price)}`).join("; ");
  const market =
    commodity.source === "chicago"
      ? "contrato futuro na Bolsa de Chicago"
      : "mercado físico brasileiro, média das praças";

  const user = `Commodity: ${commodity.label} (${market})
Unidade: ${commodity.unit}${commodity.note ? `\nO preço representa: ${commodity.note}` : ""}
Data inicial do calendário (hoje): ${today}
Data final do calendário: ${addDays(today, TIP_HORIZON_DAYS - 1)}

Última cotação: ${round(indicators.price)} em ${indicators.lastQuoteDate}
Variação em 7 dias: ${percent(indicators.change7d)}
Variação em 30 dias: ${percent(indicators.change30d)}
Variação em 90 dias: ${percent(indicators.change90d)}
Variação em 1 ano: ${percent(indicators.change365d)}
Média das últimas 20 cotações: ${indicators.average20 === null ? "sem dados" : round(indicators.average20)}
Média das últimas 60 cotações: ${indicators.average60 === null ? "sem dados" : round(indicators.average60)}
Mínima e máxima do período: ${round(indicators.min)} e ${round(indicators.max)}
Posição na faixa do período (0 = mínima, 100 = máxima): ${indicators.rangePosition.toFixed(0)}
Volatilidade entre cotações: ${indicators.volatility.toFixed(2)}%
Dias com cotação analisados: ${indicators.observations}

Médias mensais: ${points(monthlyAverages(series))}
Últimas cotações: ${points(series.slice(-12))}`;

  return { system: SYSTEM_PROMPT, user };
}

// ── Validação ────────────────────────────────────────────────────────────────

/** Com pouco histórico, a confiança da IA é limitada pelos dados */
function capConfidence(
  confidence: TipConfidence,
  observations: number,
): TipConfidence {
  const cap = observations < 30 ? 0 : observations < 90 ? 1 : 2;
  return CONFIDENCES[Math.min(CONFIDENCES.indexOf(confidence), cap)];
}

function asText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Resposta da IA sem "${field}"`);
  }
  const trimmed = value.trim();
  return trimmed.length > max
    ? `${trimmed.slice(0, max - 1).trimEnd()}…`
    : trimmed;
}

function asAction(value: unknown): TipAction {
  const found = ACTIONS.find((a) => a === value);
  if (!found) throw new Error("Ação inválida na resposta da IA");
  return found;
}

/** Ajusta as janelas para cobrir o horizonte inteiro, sem buraco nem sobreposição */
function normalizeWindows(raw: unknown, today: string): TipWindow[] {
  if (!Array.isArray(raw)) throw new Error("Resposta da IA sem janelas");
  const end = addDays(today, TIP_HORIZON_DAYS - 1);
  const isDate = (v: unknown): v is string =>
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(v));

  const sorted = (raw as Record<string, unknown>[])
    .filter((w) => isDate(w?.inicio) && isDate(w?.fim))
    .map((w) => ({
      start: w.inicio as string,
      end: w.fim as string,
      action: asAction(w.acao),
      reason: asText(w.motivo, "motivo", 200),
    }))
    .sort((a, b) => a.start.localeCompare(b.start));

  const windows: TipWindow[] = [];
  let cursor = today;
  const fillUntil = (date: string) => {
    if (cursor > date) return;
    windows.push({
      start: cursor,
      end: date,
      action: "manter",
      reason: "Sem sinal definido para este período.",
    });
    cursor = addDays(date, 1);
  };
  for (const w of sorted) {
    const start = w.start < cursor ? cursor : w.start;
    const stop = w.end > end ? end : w.end;
    if (start > stop) continue;
    fillUntil(addDays(start, -1));
    windows.push({ ...w, start, end: stop });
    cursor = addDays(stop, 1);
  }
  if (windows.length === 0) throw new Error("Nenhuma janela válida da IA");
  fillUntil(end);

  // Vizinhas com a mesma ação são um período só
  const merged: TipWindow[] = [];
  for (const w of windows) {
    const previous = merged.at(-1);
    if (previous?.action === w.action) previous.end = w.end;
    else merged.push(w);
  }
  return merged;
}

export function parseTip(
  content: string,
  today: string,
  observations: number,
): GeneratedTip {
  const data = JSON.parse(content) as Record<string, unknown>;
  const windows = normalizeWindows(data.janelas, today);
  const tipAction = asAction(data.acao);
  if (windows[0].action !== tipAction) {
    throw new Error("A recomendação de hoje contradiz o calendário");
  }
  const confidence = CONFIDENCES.find((c) => c === data.confianca);
  if (!confidence) throw new Error("Confiança inválida na resposta da IA");
  const risks = Array.isArray(data.riscos) ? data.riscos : [];
  return {
    action: tipAction,
    confidence: capConfidence(confidence, observations),
    summary: asText(data.resumo, "resumo", 240),
    rationale: asText(data.justificativa, "justificativa", 1200),
    risks: risks.slice(0, 4).map((r) => asText(r, "riscos", 240)),
    windows,
  };
}

export async function saveTip<T extends Record<string, unknown>>(
  db: LibSQLDatabase<T>,
  commodity: TipCommodity,
  tipDate: string,
  tip: GeneratedTip,
  indicators: Indicators,
  model: string,
): Promise<void> {
  const values = {
    lastQuoteDate: indicators.lastQuoteDate,
    action: tip.action,
    confidence: tip.confidence,
    summary: tip.summary,
    rationale: tip.rationale,
    risks: JSON.stringify(tip.risks),
    windows: JSON.stringify(tip.windows),
    price: indicators.price,
    change7d: indicators.change7d,
    change30d: indicators.change30d,
    observations: indicators.observations,
    model,
    updatedAt: new Date().toISOString(),
  };
  await db
    .insert(aiTips)
    .values({ commodityId: commodity.id, tipDate, ...values })
    .onConflictDoUpdate({
      target: [aiTips.commodityId, aiTips.tipDate],
      set: values,
    });
}
