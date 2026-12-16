export const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export const moneyCents = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export const decimal = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

/** Non-breaking spaces keep chart ticks on a single line. */
export function compactMoney(value: number): string {
  const absolute = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (absolute >= 1_000_000) {
    return `${sign}R$\u00a0${decimal.format(absolute / 1_000_000)}\u00a0mi`;
  }
  if (absolute >= 1_000) {
    return `${sign}R$\u00a0${decimal.format(absolute / 1_000)}\u00a0mil`;
  }
  return `${sign}R$\u00a0${decimal.format(absolute)}`;
}
