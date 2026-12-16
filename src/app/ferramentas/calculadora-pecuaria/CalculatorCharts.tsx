"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "./CalculatorFields";
import { compactMoney, decimal, money } from "./calculator-format";
import {
  type buildProjection,
  getSystem,
  type Result,
  type SystemId,
} from "./calculator-model";

const TICK = { fill: "rgba(255,255,255,.65)", fontSize: 11 };
const GRID = "rgba(255,255,255,.08)";
const TOOLTIP = {
  contentStyle: {
    background: "#151a13",
    border: "1px solid rgba(255,255,255,.15)",
    borderRadius: 12,
    fontSize: 13,
  },
  labelStyle: { color: "#fff" },
  itemStyle: { color: "rgba(255,255,255,.85)" },
};
const PLOT_CLASS = "min-w-0 rounded-xl bg-[#1c2219] p-2 pt-4 sm:p-4";
const legendText = (value: string) => (
  <span className="text-xs text-white/75">{value}</span>
);

const METRICS = {
  profit: { label: "Lucro total", format: money.format, axis: compactMoney },
  monthlyProfit: {
    label: "Lucro mensal",
    format: money.format,
    axis: compactMoney,
  },
  margin: {
    label: "Margem",
    format: (value: number) => `${decimal.format(value)}%`,
    axis: (value: number) => `${decimal.format(value)}%`,
  },
};
type Metric = keyof typeof METRICS;
const METRIC_KEYS = Object.keys(METRICS) as Metric[];

export function ProjectionChart({
  data,
}: {
  data: ReturnType<typeof buildProjection>;
}) {
  return (
    <Card
      title="Gastos, ganhos e projeção do ciclo"
      description="Valores acumulados. A receita entra no último mês, na venda do lote."
    >
      <div className={PLOT_CLASS}>
        <div className="h-72 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis
                dataKey="month"
                interval="preserveStartEnd"
                minTickGap={24}
                tick={TICK}
                tickLine={false}
              />
              <YAxis
                tickFormatter={compactMoney}
                width={76}
                tick={TICK}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                {...TOOLTIP}
                formatter={(value) => money.format(Number(value))}
              />
              <Legend formatter={legendText} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,.3)" />
              <Line
                type="linear"
                dataKey="gastos"
                name="Gastos acumulados"
                stroke="#e66767"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="linear"
                dataKey="ganhos"
                name="Ganhos acumulados"
                stroke="#3987e5"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="linear"
                dataKey="resultado"
                name="Resultado projetado"
                stroke="#c98500"
                strokeWidth={2}
                strokeDasharray="5 5"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  );
}

export function SystemComparison({
  results,
  selectedId,
  onSelect,
}: {
  results: Result[];
  selectedId: SystemId;
  onSelect: (id: SystemId) => void;
}) {
  const [metric, setMetric] = useState<Metric>("profit");
  const { label, format, axis } = METRICS[metric];
  const data = results.map((result) => ({
    id: result.id,
    name: getSystem(result.id).shortLabel.replace(" ", "\u00a0"),
    value: result[metric],
  }));
  // Labels of negative bars sit on their left, next to the system names.
  const hasLoss = data.some((item) => item.value < 0);
  const withoutPurchase = results.some(
    (result) =>
      getSystem(result.id).group !== "Cria" && result.purchaseCosts === 0,
  );

  return (
    <Card
      title="Comparação entre modalidades"
      description="Cada modalidade usa a duração e os pesos definidos para ela. Clique no nome para abrir."
    >
      {withoutPurchase && (
        <p className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-100">
          Há modalidades de recria ou engorda sem custo de compra dos animais
          (marcadas com *). Informe esse custo para uma comparação justa com a
          cria.
        </p>
      )}

      <fieldset className="mb-3 flex flex-wrap gap-2">
        <legend className="sr-only">Indicador do gráfico</legend>
        {METRIC_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={metric === key}
            onClick={() => setMetric(key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${metric === key ? "border-green-400/50 bg-green-500/20 text-white" : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"}`}
          >
            {METRICS[key].label}
          </button>
        ))}
      </fieldset>

      <div className={PLOT_CLASS}>
        <div className="h-80 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 0, right: 64, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis
                type="number"
                padding={{ left: hasLoss ? 72 : 0 }}
                tickFormatter={axis}
                tick={TICK}
                tickLine={false}
                axisLine={false}
                minTickGap={16}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={104}
                interval={0}
                tick={TICK}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                {...TOOLTIP}
                cursor={{ fill: "rgba(255,255,255,.05)" }}
                formatter={(value) => format(Number(value))}
              />
              <ReferenceLine x={0} stroke="rgba(255,255,255,.3)" />
              <Bar
                dataKey="value"
                name={label}
                barSize={18}
                radius={[0, 4, 4, 0]}
              >
                {data.map((item) => (
                  <Cell
                    key={item.id}
                    fill={item.id === selectedId ? "#22a876" : "#6f7d69"}
                  />
                ))}
                <LabelList
                  dataKey="value"
                  position="right"
                  formatter={(value) => axis(Number(value))}
                  fill="rgba(255,255,255,.85)"
                  fontSize={11}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-right text-xs tabular-nums sm:text-sm">
          <thead className="text-white/60">
            <tr className="border-b border-white/10">
              <th className="py-2 pr-2 text-left font-medium">Modalidade</th>
              {METRIC_KEYS.map((key) => (
                <th key={key} className="py-2 pl-2 font-medium">
                  {METRICS[key].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((result) => {
              const system = getSystem(result.id);
              const selected = result.id === selectedId;
              return (
                <tr
                  key={result.id}
                  className={`border-b border-white/5 ${selected ? "bg-green-500/10" : ""}`}
                >
                  <th scope="row" className="py-2 pr-2 text-left font-medium">
                    <button
                      type="button"
                      title={system.label}
                      aria-pressed={selected}
                      onClick={() => onSelect(result.id)}
                      className="text-left underline decoration-white/25 underline-offset-4 hover:decoration-white"
                    >
                      {system.shortLabel}
                      {system.group !== "Cria" &&
                        result.purchaseCosts === 0 &&
                        " *"}
                    </button>
                  </th>
                  {METRIC_KEYS.map((key) => (
                    <td
                      key={key}
                      className={`whitespace-nowrap py-2 pl-2 ${result[key] < 0 ? "text-red-300" : ""}`}
                    >
                      {METRICS[key].format(result[key])}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
