/**
 * Períodos da página /admin/estatisticas.
 * Formato do parâmetro: "tudo" ou quantidade + unidade (ex.: 24h, 30d, 6m, 1a).
 */
export type StatsUnit = "a" | "m" | "d" | "h";
export type StatsBucket = "year" | "month" | "day" | "hour";

export const DEFAULT_PERIOD = "30d";
export const PERIOD_PARAM = "periodo";

export const PERIOD_GROUPS: {
  unit: StatsUnit;
  label: string;
  singular: string;
  plural: string;
  amounts: number[];
  defaultAmount: number;
}[] = [
  {
    unit: "a",
    label: "Anos",
    singular: "ano",
    plural: "anos",
    amounts: [1, 2, 3, 5],
    defaultAmount: 1,
  },
  {
    unit: "m",
    label: "Meses",
    singular: "mês",
    plural: "meses",
    amounts: [1, 3, 6, 12],
    defaultAmount: 3,
  },
  {
    unit: "d",
    label: "Dias",
    singular: "dia",
    plural: "dias",
    amounts: [1, 7, 15, 30, 90],
    defaultAmount: 30,
  },
  {
    unit: "h",
    label: "Horas",
    singular: "hora",
    plural: "horas",
    amounts: [1, 6, 12, 24, 48],
    defaultAmount: 24,
  },
];

// Brasília é UTC-3 o ano todo (sem horário de verão desde 2019).
const OFFSET_MS = 3 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function splitPeriod(period: string) {
  const group = PERIOD_GROUPS.find((g) => period.endsWith(g.unit));
  const amount = group?.amounts.find((a) => `${a}${group.unit}` === period);
  return group && amount ? { group, amount } : null;
}

export function isValidPeriod(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (value === "tudo" || splitPeriod(value) !== null)
  );
}

export function getPeriodUnit(period: string): StatsUnit | null {
  return splitPeriod(period)?.group.unit ?? null;
}

export function getPeriodLabel(period: string): string {
  const parsed = splitPeriod(period);
  if (!parsed) return "Todo o período";
  const { group, amount } = parsed;
  if (amount === 1) {
    return group.unit === "h" ? "Última hora" : `Último ${group.singular}`;
  }
  return `${group.unit === "h" ? "Últimas" : "Últimos"} ${amount} ${group.plural}`;
}

/** Início do período em UTC, no formato do SQLite; null = sem limite. */
export function getPeriodStart(period: string, now = new Date()) {
  const parsed = splitPeriod(period);
  if (!parsed) return null;
  const { group, amount } = parsed;

  let start: number;
  if (group.unit === "h") {
    start = now.getTime() - amount * HOUR_MS;
  } else if (group.unit === "d" && amount === 1) {
    start = now.getTime() - DAY_MS;
  } else {
    // Meia-noite de Brasília; os campos UTC de `local` são a hora de Brasília.
    const local = new Date(now.getTime() - OFFSET_MS);
    const year = local.getUTCFullYear();
    const month = local.getUTCMonth();
    const day = local.getUTCDate();
    if (group.unit === "d") {
      start = Date.UTC(year, month, day - amount + 1) + OFFSET_MS;
    } else {
      const target = month - amount * (group.unit === "a" ? 12 : 1);
      // Evita transbordar (31/03 menos 1 mês = 28/02, não 03/03)
      const lastDay = new Date(Date.UTC(year, target + 1, 0)).getUTCDate();
      start = Date.UTC(year, target, Math.min(day, lastDay)) + OFFSET_MS;
    }
  }
  return new Date(start).toISOString().slice(0, 19).replace("T", " ");
}

/** Granularidade do gráfico. `start` é o início efetivo (UTC, SQLite). */
export function getPeriodBucket(
  period: string,
  start: string | null,
  now = new Date(),
): StatsBucket {
  const parsed = splitPeriod(period);
  if (parsed) {
    const { group, amount } = parsed;
    if (group.unit === "h" || (group.unit === "d" && amount === 1))
      return "hour";
    if (group.unit === "d" || (group.unit === "m" && amount <= 3)) return "day";
    return "month";
  }
  if (!start) return "day";
  const days = (now.getTime() - parseUtc(start)) / DAY_MS;
  if (days <= 92) return "day";
  return days <= 365 * 5 ? "month" : "year";
}

const BUCKET_KEY_LENGTH: Record<StatsBucket, number> = {
  year: 4,
  month: 7,
  day: 10,
  hour: 13,
};

/** strftime que produz as mesmas chaves de `listBucketKeys`. */
export const BUCKET_FORMAT: Record<StatsBucket, string> = {
  year: "%Y",
  month: "%Y-%m",
  day: "%Y-%m-%d",
  hour: "%Y-%m-%d %H",
};

function parseUtc(value: string) {
  return new Date(`${value.replace(" ", "T")}Z`).getTime();
}

/** Todas as chaves entre `start` e agora, para exibir zero onde não há visitas. */
export function listBucketKeys(
  start: string,
  bucket: StatsBucket,
  now = new Date(),
): string[] {
  const toKey = (time: number) =>
    new Date(time)
      .toISOString()
      .replace("T", " ")
      .slice(0, BUCKET_KEY_LENGTH[bucket]);

  const last = toKey(now.getTime() - OFFSET_MS);
  const cursor = new Date(parseUtc(start) - OFFSET_MS);
  cursor.setUTCMinutes(0, 0, 0);
  if (bucket !== "hour") cursor.setUTCHours(0);
  if (bucket === "month" || bucket === "year") cursor.setUTCDate(1);
  if (bucket === "year") cursor.setUTCMonth(0);

  const keys: string[] = [];
  for (let key = toKey(cursor.getTime()); key <= last; ) {
    keys.push(key);
    if (bucket === "hour") cursor.setUTCHours(cursor.getUTCHours() + 1);
    else if (bucket === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (bucket === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    key = toKey(cursor.getTime());
  }
  return keys;
}
