import { addDays } from "./tip-commodities";

export interface SeriesPoint {
  date: string;
  price: number;
}

export interface CityQuote {
  cityId: number;
  date: string;
  price: number;
}

/**
 * Série nacional a partir das cotações por praça (em ordem de data). As praças
 * cotadas mudam de um dia para o outro, e a média simples mudaria de nível só
 * por isso; aqui se encadeia a variação média de cada praça contra ela mesma e
 * se ancora o resultado na média atual das praças ativas.
 */
export function buildNationalSeries(
  rows: CityQuote[],
  staleDays: number,
): SeriesPoint[] {
  const byDate = new Map<string, CityQuote[]>();
  for (const row of rows) {
    if (!(row.price > 0)) continue;
    const list = byDate.get(row.date);
    if (list) list.push(row);
    else byDate.set(row.date, [row]);
  }

  const last = new Map<number, CityQuote>();
  const index: { date: string; log: number }[] = [];
  let log = 0;
  for (const [date, quotes] of byDate) {
    const since = addDays(date, -staleDays);
    let change = 0;
    for (const quote of quotes) {
      const previous = last.get(quote.cityId);
      if (previous && previous.date >= since) {
        change += Math.log(quote.price / previous.price);
      }
      last.set(quote.cityId, quote);
    }
    for (const [cityId, quote] of last) {
      if (quote.date < since) last.delete(cityId);
    }
    log += change / last.size;
    index.push({ date, log });
  }
  if (index.length === 0) return [];

  let sum = 0;
  for (const quote of last.values()) sum += quote.price;
  const level = sum / last.size;
  return index.map((p) => ({
    date: p.date,
    price: level * Math.exp(p.log - log),
  }));
}

export interface Indicators {
  price: number;
  lastQuoteDate: string;
  observations: number;
  change7d: number | null;
  change30d: number | null;
  change90d: number | null;
  change365d: number | null;
  average20: number | null;
  average60: number | null;
  min: number;
  max: number;
  /** 0 = mínima do período, 100 = máxima */
  rangePosition: number;
  /** Desvio padrão das variações entre cotações, em % */
  volatility: number;
}

/** Variação % desde `days` dias antes da última cotação; null se a série não chega lá */
function changeSince(series: SeriesPoint[], days: number): number | null {
  const last = series[series.length - 1];
  const target = addDays(last.date, -days);
  const base = series.findLast((p) => p.date <= target);
  // Referência muito mais antiga que o alvo falaria de outro período
  if (!base || base.date < addDays(target, -Math.max(7, days / 4))) return null;
  return (last.price / base.price - 1) * 100;
}

function average(series: SeriesPoint[], size: number): number | null {
  if (series.length < size) return null;
  return series.slice(-size).reduce((sum, p) => sum + p.price, 0) / size;
}

export function computeIndicators(series: SeriesPoint[]): Indicators {
  const last = series[series.length - 1];
  const prices = series.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const moves = prices.slice(1).map((p, i) => (p / prices[i] - 1) * 100);
  const mean = moves.reduce((a, b) => a + b, 0) / (moves.length || 1);
  const variance =
    moves.reduce((a, b) => a + (b - mean) ** 2, 0) / (moves.length || 1);

  return {
    price: last.price,
    lastQuoteDate: last.date,
    observations: series.length,
    change7d: changeSince(series, 7),
    change30d: changeSince(series, 30),
    change90d: changeSince(series, 90),
    change365d: changeSince(series, 365),
    average20: average(series, 20),
    average60: average(series, 60),
    min,
    max,
    rangePosition: max > min ? ((last.price - min) / (max - min)) * 100 : 50,
    volatility: Math.sqrt(variance),
  };
}

export function monthlyAverages(series: SeriesPoint[]): SeriesPoint[] {
  const months = new Map<string, number[]>();
  for (const p of series) {
    const month = p.date.slice(0, 7);
    const list = months.get(month);
    if (list) list.push(p.price);
    else months.set(month, [p.price]);
  }
  return [...months].map(([date, prices]) => ({
    date,
    price: prices.reduce((a, b) => a + b, 0) / prices.length,
  }));
}
