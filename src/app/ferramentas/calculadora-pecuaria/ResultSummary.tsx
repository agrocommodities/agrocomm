"use client";

import { Card } from "./CalculatorFields";
import { decimal, money, moneyCents } from "./calculator-format";
import type { Result, SystemDefinition } from "./calculator-model";

export function ResultSummary({
  system,
  result,
}: {
  system: SystemDefinition;
  result: Result;
}) {
  const positive = result.profit >= 0;
  const unit = system.liveSale ? "/kg" : "/@";
  const stats = [
    { label: "Receita", value: money.format(result.revenue) },
    { label: "Custos", value: money.format(result.totalCosts) },
    { label: "Margem", value: `${decimal.format(result.margin)}%` },
    {
      label: "Retorno sobre custos",
      value: `${decimal.format(result.returnOnCost)}%`,
    },
    {
      label: "Lucro mensal médio",
      value: money.format(result.monthlyProfit),
    },
    {
      label: "Lucro por cabeça vendida",
      value: money.format(result.profitPerHead),
    },
    {
      label: "Custo por cabeça vendida",
      value: money.format(result.costPerHead),
    },
    { label: "Animais vendidos", value: decimal.format(result.sold) },
  ];

  return (
    <section
      className={`min-w-0 rounded-2xl border p-4 sm:p-6 ${positive ? "border-green-400/30 bg-green-500/10" : "border-red-400/30 bg-red-500/10"}`}
    >
      <p className="text-xs uppercase tracking-wider text-white/60">
        Resultado do sistema selecionado
      </p>
      <h2 className="mt-1 text-lg font-semibold">{system.label}</h2>
      <p
        className={`mt-3 text-4xl font-extrabold ${positive ? "text-green-300" : "text-red-300"}`}
      >
        {money.format(result.profit)}
      </p>
      <p className="mt-1 text-sm text-white/70">
        {positive ? "Lucro projetado no ciclo" : "Prejuízo projetado no ciclo"}
      </p>

      <dl className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4 text-sm sm:grid-cols-4 xl:grid-cols-2">
        {stats.map((stat) => (
          <div key={stat.label} className="min-w-0">
            <dt className="text-xs text-white/60">{stat.label}</dt>
            <dd className="font-semibold tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>

      {result.breakEvenPrice !== null && (
        <p className="mt-5 rounded-xl bg-black/20 p-3 text-sm leading-relaxed text-white/80">
          Para não ter prejuízo, venda por no mínimo{" "}
          <strong className="text-white">
            {moneyCents.format(result.breakEvenPrice)}
            {unit}
          </strong>{" "}
          na média do lote. O preço médio da simulação é{" "}
          {moneyCents.format(result.averagePrice)}
          {unit}.
        </p>
      )}
    </section>
  );
}

export function CostBreakdown({ result }: { result: Result }) {
  return (
    <Card title="Para onde vai o dinheiro">
      {result.costItems.length === 0 ? (
        <p className="text-sm text-white/60">Nenhum custo informado.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {result.costItems.map((item) => {
            const share = (item.value / result.totalCosts) * 100;
            return (
              <li key={item.label}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-white/80">{item.label}</span>
                  <span className="shrink-0 tabular-nums">
                    {money.format(item.value)}{" "}
                    <span className="text-white/60">
                      ({decimal.format(share)}%)
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/30">
                  <div
                    className="h-full rounded-full bg-[#e66767]"
                    style={{ width: `${share}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export type PriceScenario = { change: number; result: Result };

export function PriceScenarios({
  scenarios,
  unit,
}: {
  scenarios: PriceScenario[];
  unit: string;
}) {
  return (
    <Card
      title="E se o preço mudar?"
      description="Efeito da variação do preço de venda, mantendo os demais dados."
    >
      <table className="w-full text-right text-sm tabular-nums">
        <thead className="text-xs text-white/60">
          <tr className="border-b border-white/10">
            <th className="py-2 text-left font-medium">Preço</th>
            <th className="py-2 pl-2 font-medium">Média ({unit})</th>
            <th className="py-2 pl-2 font-medium">Lucro</th>
            <th className="py-2 pl-2 font-medium">Margem</th>
          </tr>
        </thead>
        <tbody>
          {scenarios.map(({ change, result }) => (
            <tr
              key={change}
              className={`border-b border-white/5 ${change === 0 ? "bg-white/5 font-semibold" : ""}`}
            >
              <th scope="row" className="py-2 text-left font-medium">
                {change === 0 ? "Atual" : `${change > 0 ? "+" : ""}${change}%`}
              </th>
              <td className="py-2 pl-2">
                {moneyCents.format(result.averagePrice)}
              </td>
              <td
                className={`py-2 pl-2 ${result.profit < 0 ? "text-red-300" : "text-green-300"}`}
              >
                {money.format(result.profit)}
              </td>
              <td className="py-2 pl-2">{decimal.format(result.margin)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
