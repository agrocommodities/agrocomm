import { asc, gte } from "drizzle-orm";
import { db } from "@/db";
import { aiTipJobs, aiTips } from "@/db/schema";
import {
  addDays,
  brazilToday,
  TIP_COMMODITIES,
  type TipAction,
  type TipCommodity,
  type TipConfidence,
  type TipWindow,
} from "@/lib/tip-commodities";

const PAST_DAYS = 60;
/** Dica mais velha que isso não é mais apresentada como atual */
const MAX_TIP_AGE_DAYS = 7;

export interface TipDetail {
  tipDate: string;
  lastQuoteDate: string;
  action: TipAction;
  confidence: TipConfidence;
  summary: string;
  rationale: string;
  risks: string[];
  price: number;
  change7d: number | null;
  change30d: number | null;
  observations: number;
}

export interface TipDay {
  action: TipAction;
  reason: string;
}

export type TipStatus = "none" | "queued" | "done" | "failed";

export interface TipView {
  commodity: TipCommodity;
  /** null: ver `status` para o motivo */
  tip: TipDetail | null;
  /** Janelas de hoje em diante */
  windows: TipWindow[];
  /** O que foi recomendado em cada dia que já passou */
  past: Record<string, TipDay>;
  /** Situação da geração; "none" se a commodity nunca entrou na fila */
  status: TipStatus;
}

/** Só lê o banco: nenhum acesso à página chega à Groq */
export async function getTipViews(): Promise<TipView[]> {
  const today = brazilToday();
  const [rows, jobs] = await Promise.all([
    db
      .select()
      .from(aiTips)
      .where(gte(aiTips.tipDate, addDays(today, -PAST_DAYS)))
      .orderBy(asc(aiTips.tipDate)),
    db
      .select({ id: aiTipJobs.commodityId, status: aiTipJobs.status })
      .from(aiTipJobs),
  ]);
  const statuses = new Map(
    jobs.map((job) => [job.id, job.status as TipStatus]),
  );

  return TIP_COMMODITIES.map((commodity) => {
    const history = rows.filter((row) => row.commodityId === commodity.id);
    const past: TipView["past"] = {};
    for (const row of history) {
      if (row.tipDate < today) {
        past[row.tipDate] = {
          action: row.action as TipAction,
          reason: row.summary,
        };
      }
    }

    const base = {
      commodity,
      past,
      status: statuses.get(commodity.id) ?? "none",
    };
    const latest = history.at(-1);
    if (!latest || latest.tipDate < addDays(today, -MAX_TIP_AGE_DAYS)) {
      return { ...base, tip: null, windows: [] };
    }

    const windows = (JSON.parse(latest.windows) as TipWindow[])
      .filter((w) => w.end >= today)
      .map((w) => (w.start < today ? { ...w, start: today } : w));
    return {
      ...base,
      windows,
      tip: {
        tipDate: latest.tipDate,
        lastQuoteDate: latest.lastQuoteDate,
        // Dica de dias atrás: vale o que o calendário dela diz para hoje
        action: windows[0]?.action ?? (latest.action as TipAction),
        confidence: latest.confidence as TipConfidence,
        summary: latest.summary,
        rationale: latest.rationale,
        risks: JSON.parse(latest.risks) as string[],
        price: latest.price,
        change7d: latest.change7d,
        change30d: latest.change30d,
        observations: latest.observations,
      },
    };
  });
}
