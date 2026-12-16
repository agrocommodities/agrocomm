import { QUOTE_PRODUCTS, quotePath } from "./quote-products";

export type TipAction = "comprar" | "manter" | "vender";
export type TipConfidence = "baixa" | "media" | "alta";
export type TipMarket = "pecuaria" | "graos" | "chicago";

export interface TipWindow {
  start: string; // "YYYY-MM-DD"
  end: string; // inclusivo
  action: TipAction;
  reason: string;
}

export interface TipCommodity {
  id: string;
  /** Slug do produto (mercado físico) ou chave do contrato (Chicago) */
  key: string;
  source: "fisico" | "chicago";
  market: TipMarket;
  label: string;
  emoji: string;
  unit: string;
  href: string;
  note?: string;
  /** Sem cotação nova dentro deste prazo, não há recomendação */
  staleDays: number;
}

const PHYSICAL_UNITS: Record<string, string> = {
  "boi-gordo": "R$/@",
  "vaca-gorda": "R$/@",
  "leiloes-gado": "R$/kg vivo",
  leite: "R$/litro",
};

const CHICAGO: [key: string, label: string, emoji: string, unit: string][] = [
  ["soja", "Soja", "🟡", "US$/bushel"],
  ["milho", "Milho", "🌽", "US$/bushel"],
  ["trigo", "Trigo", "🌾", "US$/bushel"],
  ["farelo-soja", "Farelo de Soja", "🥣", "US$/ton"],
  ["oleo-soja", "Óleo de Soja", "🫙", "US$/lb"],
  ["boi", "Boi Gordo", "🐂", "US$/lb"],
  ["porco", "Suíno Magro", "🐖", "US$/lb"],
  ["boi-alimentacao", "Boi de Engorda", "🐃", "US$/lb"],
  ["cafe", "Café Arábica", "☕", "US$/lb"],
  ["acucar", "Açúcar", "🍬", "US$/lb"],
  ["algodao", "Algodão", "☁️", "US$/lb"],
];

export const TIP_COMMODITIES: TipCommodity[] = [
  ...QUOTE_PRODUCTS.map(
    (p): TipCommodity => ({
      id: `fisico:${p.slug}`,
      key: p.slug,
      source: "fisico",
      market: p.category,
      label: p.label,
      emoji: p.emoji,
      unit: PHYSICAL_UNITS[p.slug] ?? "R$/saca 60kg",
      href: quotePath(p.slug),
      note: p.note,
      staleDays: p.latestPerCityDays ?? 15,
    }),
  ),
  ...CHICAGO.map(
    ([key, label, emoji, unit]): TipCommodity => ({
      id: `chicago:${key}`,
      key,
      source: "chicago",
      market: "chicago",
      label,
      emoji,
      unit,
      href: `/cotacoes/chicago?commodity=${key}`,
      staleDays: 15,
    }),
  ),
];

export const MARKET_LABELS: Record<TipMarket, string> = {
  pecuaria: "Pecuária",
  graos: "Grãos",
  chicago: "Chicago",
};

/** Dias cobertos pelo calendário de cada recomendação, a partir de hoje */
export const TIP_HORIZON_DAYS = 30;

export function brazilToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
