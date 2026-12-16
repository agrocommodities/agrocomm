"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { SharedCalculatorData } from "@/actions/shared-calculations";
import { ProjectionChart, SystemComparison } from "./CalculatorCharts";
import { Card, NumberField, SelectField } from "./CalculatorFields";
import { decimal, money } from "./calculator-format";
import {
  buildProjection,
  type CalculatorState,
  calculate,
  createDefaultState,
  deserializeState,
  getCityOptions,
  getPurchaseKind,
  getSystem,
  MATRIX_MONTHS,
  MAX_MONTHS,
  type NumericKey,
  PURCHASE_KEYS,
  type QuoteOption,
  resolveArroba,
  SYSTEMS,
  type SystemId,
  type SystemSettings,
  serializeState,
} from "./calculator-model";
import { CostBreakdown, PriceScenarios, ResultSummary } from "./ResultSummary";
import ShareCalculatorControls from "./ShareCalculatorControls";

type Props = {
  quotes: QuoteOption[];
  initialData?: SharedCalculatorData;
};

type FieldConfig = {
  key: NumericKey;
  label: string;
  suffix: string;
  step?: number;
  max?: number;
};

const SYSTEM_GROUPS = ["Cria", "Recria", "Engorda"] as const;
const PRICE_CHANGES = [-20, -10, 0, 10, 20];

const PURCHASE_FIELDS: FieldConfig[] = [
  {
    key: "purchaseMatrices",
    label: "Compra de matrizes",
    suffix: "R$/cabeça",
    step: 50,
  },
  {
    key: "purchaseCalves",
    label: "Compra de bezerros/bezerras",
    suffix: "R$/cabeça",
    step: 50,
  },
  {
    key: "purchaseYoung",
    label: "Compra de novilhos/novilhas",
    suffix: "R$/cabeça",
    step: 50,
  },
  {
    key: "purchaseLeanAdult",
    label: "Compra de gado magro",
    suffix: "R$/cabeça",
    step: 50,
  },
];

const COST_GROUPS: { title: string; fields: FieldConfig[] }[] = [
  {
    title: "Sal e suplementação",
    fields: [
      {
        key: "saltDailyKg",
        label: "Consumo por cabeça/dia",
        suffix: "kg",
        step: 0.01,
      },
      { key: "saltBagKg", label: "Peso da saca", suffix: "kg" },
      { key: "saltBagPrice", label: "Preço da saca", suffix: "R$" },
    ],
  },
  {
    title: "Custos mensais da operação",
    fields: [
      {
        key: "veterinarianMonthly",
        label: "Veterinário",
        suffix: "R$/mês",
        step: 100,
      },
      { key: "workerMonthly", label: "Peão", suffix: "R$/mês", step: 100 },
      {
        key: "otherMonthlyCosts",
        label: "Outros custos",
        suffix: "R$/mês",
        step: 100,
      },
    ],
  },
  {
    title: "Sanidade, por animal no ciclo",
    fields: [
      { key: "vaccineDosePrice", label: "Vacina", suffix: "R$/dose" },
      { key: "vaccineDoses", label: "Vacina", suffix: "doses" },
      { key: "dewormerDosePrice", label: "Vermífugo", suffix: "R$/dose" },
      { key: "dewormerDoses", label: "Vermífugo", suffix: "doses" },
    ],
  },
  {
    title: "Investimento único",
    fields: [
      {
        key: "fixedCosts",
        label: "Estruturas e manutenção",
        suffix: "R$ total",
        step: 100,
      },
    ],
  },
];

export default function SistemasProdutivosCalculatorV3({
  quotes,
  initialData,
}: Props) {
  const [state, setState] = useState<CalculatorState>(() =>
    initialData ? deserializeState(initialData) : createDefaultState(),
  );
  const update = (patch: Partial<CalculatorState>) =>
    setState((previous) => ({ ...previous, ...patch }));
  const selectSystem = (systemId: SystemId) => update({ systemId });
  const updateSettings = (patch: Partial<SystemSettings>) =>
    setState((previous) => ({
      ...previous,
      systems: {
        ...previous.systems,
        [previous.systemId]: {
          ...previous.systems[previous.systemId],
          ...patch,
        },
      },
    }));

  const selected = getSystem(state.systemId);
  const settings = state.systems[selected.id];
  const cityOptions = useMemo(() => getCityOptions(quotes), [quotes]);
  const arroba = useMemo(() => resolveArroba(state, quotes), [state, quotes]);

  const { results, current, projection, scenarios } = useMemo(() => {
    const system = getSystem(state.systemId);
    const currentResult = calculate(state, system, arroba);
    return {
      current: currentResult,
      results: SYSTEMS.map((item) => calculate(state, item, arroba)),
      projection: buildProjection(
        currentResult,
        state.systems[system.id].months,
      ),
      scenarios: PRICE_CHANGES.map((change) => ({
        change,
        result: calculate(state, system, arroba, 1 + change / 100),
      })),
    };
  }, [state, arroba]);

  const isCria = selected.group === "Cria";
  const isAuction = state.saleChannel === "leilao";
  const purchaseKey =
    PURCHASE_KEYS[getPurchaseKind(selected, state.leanCategory)];
  const malePercent = 100 - state.femalePercent;

  const field = ({ key, ...config }: FieldConfig) => (
    <NumberField
      key={key}
      {...config}
      value={state[key]}
      onChange={(value) => update({ [key]: value })}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section className="rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <SelectField
              label="Sistema produtivo"
              value={state.systemId}
              onChange={(value) => selectSystem(value as SystemId)}
            >
              {SYSTEM_GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {SYSTEMS.filter((system) => system.group === group).map(
                    (system) => (
                      <option key={system.id} value={system.id}>
                        {system.label}
                      </option>
                    ),
                  )}
                </optgroup>
              ))}
            </SelectField>
          </div>
          <button
            type="button"
            onClick={() =>
              setState({ ...createDefaultState(), systemId: state.systemId })
            }
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-medium transition hover:bg-white/10"
          >
            <RotateCcw className="size-4" />
            Restaurar padrões
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-white/70">
          {selected.description}
        </p>
      </section>

      {/* Mobile: result, form, charts. Desktop: form on the left, rest on the right. */}
      <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2 xl:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-6 xl:col-start-2 xl:row-start-1">
          <ResultSummary system={selected} result={current} />
        </div>

        <div className="flex min-w-0 flex-col gap-6 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <Card title="Animais, sexo e ciclo">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                label={isCria ? "Matrizes expostas" : "Animais no lote"}
                value={state.quantity}
                onChange={(quantity) => update({ quantity })}
                suffix="cabeças"
                integer
              />
              {isCria &&
                field({
                  key: "birthRate",
                  label: "Taxa de natalidade",
                  suffix: "%",
                  max: 100,
                })}
              {field({
                key: "mortality",
                label: "Mortalidade no ciclo",
                suffix: "%",
                max: 100,
                step: 0.5,
              })}
              <NumberField
                label="Duração total"
                value={settings.months}
                onChange={(months) => updateSettings({ months })}
                suffix="meses"
                min={1}
                max={MAX_MONTHS}
                integer
              />
              <NumberField
                label="Peso de venda — machos"
                value={settings.maleExitWeight}
                onChange={(maleExitWeight) =>
                  updateSettings({ maleExitWeight })
                }
                suffix="kg vivo"
                step={5}
              />
              <NumberField
                label="Peso de venda — fêmeas"
                value={settings.femaleExitWeight}
                onChange={(femaleExitWeight) =>
                  updateSettings({ femaleExitWeight })
                }
                suffix="kg vivo"
                step={5}
              />
            </div>
            <label className="mt-5 flex flex-col gap-2">
              <span className="text-xs font-medium text-white/75">
                Distribuição do lote: {malePercent}% machos e{" "}
                {state.femalePercent}% fêmeas
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={state.femalePercent}
                onChange={(event) =>
                  update({ femalePercent: Number(event.target.value) })
                }
                className="w-full accent-green-500"
              />
              <span className="flex justify-between text-xs text-white/60">
                <span>Só machos</span>
                <span>Só fêmeas</span>
              </span>
            </label>
            <dl className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-black/15 p-3">
                <dt className="text-xs text-white/60">Machos projetados</dt>
                <dd className="font-semibold">
                  {decimal.format(current.males)}
                </dd>
              </div>
              <div className="rounded-xl bg-black/15 p-3">
                <dt className="text-xs text-white/60">Fêmeas projetadas</dt>
                <dd className="font-semibold">
                  {decimal.format(current.females)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card
            title="Preços e comercialização"
            description={
              selected.liveSale
                ? "Venda por quilo de peso vivo."
                : "Venda por arroba de carcaça, com a cotação da cidade escolhida."
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {selected.liveSale ? (
                <>
                  {field({
                    key: "livePriceMale",
                    label: "Preço do kg vivo — macho",
                    suffix: "R$/kg",
                    step: 0.1,
                  })}
                  {field({
                    key: "livePriceFemale",
                    label: "Preço do kg vivo — fêmea",
                    suffix: "R$/kg",
                    step: 0.1,
                  })}
                  <SelectField
                    label="Canal de venda"
                    value={state.saleChannel}
                    onChange={(value) =>
                      update({
                        saleChannel:
                          value === "pecuarista" ? "pecuarista" : "leilao",
                      })
                    }
                  >
                    <option value="leilao">Leilão</option>
                    <option value="pecuarista">Outro pecuarista</option>
                  </SelectField>
                </>
              ) : (
                <>
                  {cityOptions.length > 0 && (
                    <div className="sm:col-span-2">
                      <SelectField
                        label="Cidade da cotação"
                        value={arroba.cityKey}
                        onChange={(cityKey) =>
                          update({
                            cityKey,
                            manualMaleArroba: null,
                            manualFemaleArroba: null,
                          })
                        }
                      >
                        {cityOptions.map((city) => (
                          <option key={city.key} value={city.key}>
                            {city.city}/{city.state}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  )}
                  <NumberField
                    label="Arroba do boi"
                    value={arroba.male}
                    onChange={(manualMaleArroba) =>
                      update({ manualMaleArroba })
                    }
                    suffix="R$/@"
                    hint={
                      <ArrobaHint
                        isManual={state.manualMaleArroba !== null}
                        automatic={
                          arroba.hasMaleQuote
                            ? "Cotação da cidade"
                            : "Sem cotação: valor de referência"
                        }
                        onReset={() => update({ manualMaleArroba: null })}
                      />
                    }
                  />
                  <NumberField
                    label="Arroba da vaca"
                    value={arroba.female}
                    onChange={(manualFemaleArroba) =>
                      update({ manualFemaleArroba })
                    }
                    suffix="R$/@"
                    hint={
                      <ArrobaHint
                        isManual={state.manualFemaleArroba !== null}
                        automatic={
                          arroba.hasFemaleQuote
                            ? "Cotação da cidade"
                            : "Sem cotação: 90% da arroba do boi"
                        }
                        onReset={() => update({ manualFemaleArroba: null })}
                      />
                    }
                  />
                  {field({
                    key: "maleYield",
                    label: "Rendimento de carcaça — machos",
                    suffix: "%",
                    step: 0.5,
                    max: 100,
                  })}
                  {field({
                    key: "femaleYield",
                    label: "Rendimento de carcaça — fêmeas",
                    suffix: "%",
                    step: 0.5,
                    max: 100,
                  })}
                </>
              )}
              {field({
                key: "invoiceTax",
                label: "Nota fiscal",
                suffix: "% da receita",
                step: 0.1,
                max: 100,
              })}
              {selected.liveSale && isAuction && (
                <>
                  <NumberField
                    label="Frete por caminhão"
                    value={state.freightPerTruck}
                    onChange={(freightPerTruck) => update({ freightPerTruck })}
                    suffix="R$"
                    step={50}
                    hint={`${current.freightTrips} ${current.freightTrips === 1 ? "viagem" : "viagens"}, até ${selected.freightCapacity} cabeças por caminhão`}
                  />
                  {field({
                    key: "auctionCommission",
                    label: "Comissão do leilão",
                    suffix: "% da receita",
                    step: 0.1,
                    max: 100,
                  })}
                </>
              )}
              {selected.liveSale &&
                !isAuction &&
                field({
                  key: "brokerCommission",
                  label: "Comissão do corretor",
                  suffix: "% da receita",
                  step: 0.1,
                  max: 100,
                })}
            </div>
          </Card>

          <Card
            title="Custos opcionais de aquisição"
            description="Deixe em zero quando os animais já pertencem à propriedade. Os demais valores entram na comparação entre modalidades."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <SelectField
                  label="Animal comprado para a engorda"
                  value={state.leanCategory}
                  onChange={(value) =>
                    update({
                      leanCategory:
                        value === "novilhos" ? "novilhos" : "magros",
                    })
                  }
                >
                  <option value="magros">Gado magro — vaca/novilho</option>
                  <option value="novilhos">Novilhos/novilhas</option>
                </SelectField>
              </div>
              {PURCHASE_FIELDS.map((config) => (
                <NumberField
                  key={config.key}
                  label={config.label}
                  suffix={config.suffix}
                  step={config.step}
                  value={state[config.key]}
                  onChange={(value) => update({ [config.key]: value })}
                  hint={
                    config.key === purchaseKey ? (
                      <span className="text-green-300">
                        Usado neste sistema
                      </span>
                    ) : undefined
                  }
                />
              ))}
            </div>
            <p className="mt-4 text-sm text-white/70">
              Custo aplicado neste sistema:{" "}
              <strong className="text-white">
                {money.format(current.purchaseCosts)}
              </strong>
            </p>
          </Card>

          <Card title="Custos base">
            <div className="flex flex-col gap-6">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-black/15 p-3">
                <input
                  type="checkbox"
                  checked={state.includeMatrixCosts}
                  onChange={(event) =>
                    update({ includeMatrixCosts: event.target.checked })
                  }
                  className="mt-0.5 size-5 shrink-0 accent-green-500"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">
                    Incluir sal e sanidade das matrizes
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-white/60">
                    Vale para os sistemas de cria. Soma o sal das matrizes por
                    até {MATRIX_MONTHS} meses (gestação e desmama) e uma rodada
                    de vacinas e vermífugos por matriz.
                  </span>
                </span>
              </label>
              {COST_GROUPS.map((group) => (
                <fieldset key={group.title} className="min-w-0">
                  <legend className="mb-3 text-sm font-semibold text-white/85">
                    {group.title}
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {group.fields.map(field)}
                  </div>
                </fieldset>
              ))}
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6 xl:col-start-2 xl:row-start-2">
          <PriceScenarios
            scenarios={scenarios}
            unit={selected.liveSale ? "R$/kg" : "R$/@"}
          />
          <CostBreakdown result={current} />
          <ProjectionChart data={projection} />
          <SystemComparison
            results={results}
            selectedId={state.systemId}
            onSelect={selectSystem}
          />
        </div>
      </div>

      <ShareCalculatorControls data={serializeState(state, arroba)} />

      <p className="text-center text-xs leading-relaxed text-white/60">
        Simulação estimativa. Pesos, rendimento, mortalidade e preços variam
        conforme manejo, genética, região e modalidade de venda.
      </p>

      <div className="sticky bottom-2 z-20 flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#1c2219] px-4 py-3 shadow-lg xl:hidden">
        <span className="text-xs text-white/70">
          {current.profit >= 0 ? "Lucro" : "Prejuízo"} · margem{" "}
          {decimal.format(current.margin)}%
        </span>
        <span
          className={`text-lg font-bold tabular-nums ${current.profit >= 0 ? "text-green-300" : "text-red-300"}`}
        >
          {money.format(current.profit)}
        </span>
      </div>
    </div>
  );
}

function ArrobaHint({
  isManual,
  automatic,
  onReset,
}: {
  isManual: boolean;
  automatic: string;
  onReset: () => void;
}) {
  if (!isManual) return automatic;
  return (
    <>
      Valor fixado.{" "}
      <button
        type="button"
        onClick={onReset}
        className="text-green-300 underline underline-offset-2"
      >
        Usar cotação atual
      </button>
    </>
  );
}
