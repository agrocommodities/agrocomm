"use client";

import { useState, useEffect, useMemo, useRef, useTransition } from "react";
import Link from "next/link";
import {
  MapPin,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  CalendarDays,
  Link2,
  Check,
  X,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import Breadcrumb, { type BreadcrumbItem } from "@/components/Breadcrumb";
import QuoteChart from "@/components/QuoteChart";
import QuoteNotificationButton from "@/components/QuoteNotificationButton";
import ProductQuotesTable from "@/components/ProductQuotesTable";
import HistoryQuotesClient from "@/components/HistoryQuotesClient";
import DateRangeCompare from "@/components/DateRangeCompare";
import ShareSidebar from "@/components/ShareSidebar";
import { getCityHistoryByRange } from "@/actions/quotes";
import type {
  QuoteRow,
  HistoryPoint,
  StateOption,
  CityOption,
} from "@/actions/quotes";
import {
  getQuoteProductsByCategory,
  isPeriodicProduct,
  quotePath,
  SITE_URL,
  type QuoteProductMeta,
} from "@/lib/quote-products";

interface Props {
  product: QuoteProductMeta;
  todayQuotes: QuoteRow[];
  allStates: StateOption[];
  citiesByState: Record<string, CityOption[]>;
  initialState?: string;
  initialCitySlug?: string;
  subscribedQuotes?: string[];
  hasSession?: boolean;
  /** Plan allows e-mail bulletins (quote notifications) */
  hasEmailBulletinsPlan?: boolean;
  /** Plan allows price history queries */
  hasHistoryPlan?: boolean;
  historyDays?: number;
}

const LS_STATE_KEY = "agrocomm_state";
const LS_CITY_KEY = "agrocomm_city";

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // localStorage unavailable
  }
}

function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // localStorage unavailable
  }
}

function formatQuoteDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatPrice(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const selectClass =
  "w-full bg-[#2a3925] border border-white/15 rounded-xl px-4 py-2.5 text-sm " +
  "focus:outline-none focus:ring-2 focus:ring-green-400/50 transition appearance-none " +
  "text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-40";

export default function ProductQuotesView({
  product,
  todayQuotes,
  allStates,
  citiesByState,
  initialState,
  initialCitySlug,
  subscribedQuotes = [],
  hasSession = false,
  hasEmailBulletinsPlan = false,
  hasHistoryPlan = false,
  historyDays = 0,
}: Props) {
  const productSlug = product.slug;
  const isAuction = product.cadence === "leilao";
  const isWeekly = product.cadence === "semanal";
  const isPeriodic = isPeriodicProduct(productSlug);
  const stateAverage = product.stateAverage ?? false;
  // Leilões e leite não são diários: 30 dias renderiam poucos pontos
  const chartRange = isPeriodic ? 180 : 30;
  const [isPending, startTransition] = useTransition();
  const [subscriptionStates, setSubscriptionStates] = useState<
    Record<string, boolean>
  >(() =>
    Object.fromEntries(subscribedQuotes.map((quoteKey) => [quoteKey, true])),
  );
  const [origin, setOrigin] = useState(SITE_URL);
  const [copied, setCopied] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);

  function findCityBySlug(stateCode: string, slug: string) {
    return (citiesByState[stateCode] ?? []).find((c) => c.slug === slug);
  }

  function findCityById(stateCode: string, cityId: number) {
    return (citiesByState[stateCode] ?? []).find((c) => c.id === cityId);
  }

  /** Na média estadual, escolher o estado já escolhe sua única cotação */
  function stateAverageId(stateCode: string): number {
    return stateAverage ? (citiesByState[stateCode]?.[0]?.id ?? 0) : 0;
  }

  const [selectedState, setSelectedState] = useState<string>(
    initialState ?? "",
  );
  const [selectedCityId, setSelectedCityId] = useState<number>(
    initialState && initialCitySlug
      ? (findCityBySlug(initialState, initialCitySlug)?.id ?? 0)
      : stateAverageId(initialState ?? ""),
  );
  const [cityHistory, setCityHistory] = useState<HistoryPoint[]>([]);

  function loadHistory(cityId: number) {
    startTransition(async () => {
      const h = await getCityHistoryByRange(productSlug, cityId, chartRange);
      setCityHistory(h);
    });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: restore from URL/localStorage only on mount
  useEffect(() => {
    setOrigin(window.location.origin);

    if (initialState) {
      safeSetItem(LS_STATE_KEY, initialState);
      if (stateAverage) {
        const id = stateAverageId(initialState);
        if (id) loadHistory(id);
      } else if (initialCitySlug) {
        safeSetItem(LS_CITY_KEY, initialCitySlug);
        const city = findCityBySlug(initialState, initialCitySlug);
        if (city) loadHistory(city.id);
      } else {
        safeRemoveItem(LS_CITY_KEY);
      }
      return;
    }

    const savedState = safeGetItem(LS_STATE_KEY) ?? "";
    const savedCitySlug = safeGetItem(LS_CITY_KEY) ?? "";

    if (savedState && allStates.some((s) => s.code === savedState)) {
      if (stateAverage) {
        selectState(savedState);
        return;
      }
      setSelectedState(savedState);
      const city = savedCitySlug
        ? findCityBySlug(savedState, savedCitySlug)
        : undefined;
      if (city) {
        setSelectedCityId(city.id);
        loadHistory(city.id);
      }
      updateUrl(savedState, city?.slug ?? "");
    }
  }, []);

  function updateUrl(stateCode: string, citySlug: string) {
    window.history.replaceState(
      null,
      "",
      quotePath(productSlug, stateCode || undefined, citySlug || undefined),
    );
  }

  function selectState(code: string) {
    const averageId = stateAverageId(code);
    setSelectedState(code);
    setSelectedCityId(averageId);
    setCityHistory([]);
    if (averageId) loadHistory(averageId);
    if (code) {
      safeSetItem(LS_STATE_KEY, code);
    } else {
      safeRemoveItem(LS_STATE_KEY);
    }
    if (!stateAverage) safeRemoveItem(LS_CITY_KEY);
    updateUrl(code, "");
  }

  function selectCity(stateCode: string, id: number) {
    const city = findCityById(stateCode, id);
    if (stateCode !== selectedState) {
      setSelectedState(stateCode);
      safeSetItem(LS_STATE_KEY, stateCode);
    }
    setSelectedCityId(id);
    if (city) {
      safeSetItem(LS_CITY_KEY, city.slug);
    } else {
      safeRemoveItem(LS_CITY_KEY);
    }
    updateUrl(stateCode, city?.slug ?? "");

    if (id > 0) {
      loadHistory(id);
    } else {
      setCityHistory([]);
    }
  }

  function handleRowSelect(row: QuoteRow) {
    if (stateAverage) selectState(row.state);
    else selectCity(row.state, row.cityId);
    requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // ── Derived data ────────────────────────────────────────────────────────────

  const stateInfo = allStates.find((s) => s.code === selectedState);
  const availableCities = selectedState
    ? (citiesByState[selectedState] ?? [])
    : [];
  const selectedCity =
    selectedCityId && !stateAverage
      ? findCityById(selectedState, selectedCityId)
      : undefined;

  const scopedRows = useMemo(
    () =>
      selectedState
        ? todayQuotes.filter((q) => q.state === selectedState)
        : todayQuotes,
    [todayQuotes, selectedState],
  );

  const stateCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of todayQuotes) counts[q.state] = (counts[q.state] ?? 0) + 1;
    return counts;
  }, [todayQuotes]);

  const summary = useMemo(() => {
    if (scopedRows.length === 0) return null;
    let max = scopedRows[0];
    let min = scopedRows[0];
    let total = 0;
    let varTotal = 0;
    let varCount = 0;
    for (const r of scopedRows) {
      total += r.price;
      if (r.price > max.price) max = r;
      if (r.price < min.price) min = r;
      if (r.variation !== null) {
        varTotal += r.variation;
        varCount++;
      }
    }
    return {
      avg: total / scopedRows.length,
      avgVariation: varCount ? varTotal / varCount : null,
      max,
      min,
      count: scopedRows.length,
    };
  }, [scopedRows]);

  const unit = todayQuotes[0]?.unit ?? "";
  const todayRow = selectedCityId
    ? todayQuotes.find((q) => q.cityId === selectedCityId)
    : undefined;
  // Sem cotação diária cada praça tem sua data; nos demais todas são iguais
  const quoteDate =
    todayRow?.quoteDate ??
    scopedRows.reduce(
      (latest, q) => (q.quoteDate > latest ? q.quoteDate : latest),
      "",
    );
  const formattedQuoteDate = quoteDate ? formatQuoteDate(quoteDate) : null;
  // Uses the product's id so cities without a quote today can be followed too
  const productId = todayQuotes[0]?.productId;
  const currentSubscriptionKey =
    productId && selectedCityId ? `${productId}-${selectedCityId}` : null;
  const isSubscribed = currentSubscriptionKey
    ? (subscriptionStates[currentSubscriptionKey] ?? false)
    : false;
  const notificationControl =
    productId && currentSubscriptionKey ? (
      <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
        <QuoteNotificationButton
          productId={productId}
          cityId={selectedCityId}
          isSubscribed={isSubscribed}
          hasSession={hasSession}
          hasActivePlan={hasEmailBulletinsPlan}
          className="p-0"
          iconClassName="w-4 h-4"
          onToggle={(subscribed) => {
            setSubscriptionStates((current) => ({
              ...current,
              [currentSubscriptionKey]: subscribed,
            }));
          }}
        />
        <span className="text-[11px] text-white/55">
          {isSubscribed ? "Notificando" : "Ativar notificações"}
        </span>
      </div>
    ) : null;

  const placeLabel = selectedCity
    ? `${selectedCity.name}/${selectedState}`
    : (stateInfo?.name ?? "");
  const currentPath = quotePath(
    productSlug,
    selectedState || undefined,
    selectedCity?.slug,
  );
  const shareUrl = `${origin}${currentPath}`;
  const shareTitle = placeLabel
    ? `Cotação ${product.label} em ${placeLabel} — AgroComm`
    : `Cotação ${product.label} hoje — AgroComm`;

  function rowLabel(row: QuoteRow): string {
    return stateAverage ? row.stateName : `${row.city}/${row.state}`;
  }

  function countLabel(count: number): string {
    if (stateAverage) return `${count} ${count === 1 ? "estado" : "estados"}`;
    return `${count} ${count === 1 ? "praça" : "praças"}`;
  }

  const siblingProducts = getQuoteProductsByCategory(product.category);

  const breadcrumb: BreadcrumbItem[] = [
    { label: product.categoryLabel, href: `/cotacoes/${product.category}` },
    {
      label: product.label,
      href: selectedState ? quotePath(productSlug) : undefined,
    },
  ];
  if (stateInfo) {
    breadcrumb.push({
      label: stateInfo.name,
      href: selectedCity ? quotePath(productSlug, selectedState) : undefined,
    });
  }
  if (selectedCity) breadcrumb.push({ label: selectedCity.name });

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <main className="max-w-7xl mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col gap-4">
        <div>
          <Breadcrumb items={breadcrumb} />
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-3xl font-bold leading-tight">
                {product.emoji} {product.label}
                {placeLabel && (
                  <span className="text-white/50 font-semibold">
                    {" "}
                    · {placeLabel}
                  </span>
                )}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {unit && <span className="text-white/50">{unit}</span>}
                {formattedQuoteDate && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-100">
                    <CalendarDays className="w-3.5 h-3.5" />
                    {isAuction
                      ? "Último leilão em"
                      : isWeekly
                        ? "Semana encerrada em"
                        : "Cotação de"}{" "}
                    {formattedQuoteDate}
                  </span>
                )}
              </div>
              {product.note && (
                <p className="mt-2 text-xs text-white/50">{product.note}</p>
              )}
            </div>

            {siblingProducts.length > 1 && (
              <nav
                aria-label="Outros produtos"
                className="flex flex-wrap gap-1 rounded-xl bg-white/5 border border-white/10 p-1 self-start lg:self-auto"
              >
                {siblingProducts.map((p) => {
                  const active = p.slug === productSlug;
                  return (
                    <Link
                      key={p.slug}
                      href={quotePath(p.slug, selectedState || undefined)}
                      aria-current={active ? "page" : undefined}
                      className={`text-sm font-medium px-3 py-1.5 rounded-lg transition-colors ${
                        active
                          ? "bg-green-600 text-white shadow"
                          : "text-white/60 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      {p.emoji} {p.label}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
        </div>
      </header>

      {/* Location filter */}
      <section className="bg-linear-to-br from-green-900/30 to-emerald-900/20 border border-green-500/20 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <MapPin className="w-5 h-5 text-green-400 shrink-0" />
          <div>
            <h2 className="font-semibold text-base">Filtrar por região</h2>
            <p className="text-xs text-white/50">
              {stateAverage
                ? "Escolha um estado para ver o preço médio e o gráfico detalhado"
                : "Escolha um estado para ver apenas as suas praças, ou uma cidade para ver o gráfico detalhado"}
            </p>
          </div>
        </div>

        {/* State chips */}
        <fieldset className="flex flex-wrap gap-2 border-0 p-0 m-0 min-w-0">
          <legend className="sr-only">Estado</legend>
          <StateChip
            active={!selectedState}
            onClick={() => selectState("")}
            label="Todos"
            count={todayQuotes.length}
            title="Todos os estados"
          />
          {allStates.map((s) => (
            <StateChip
              key={s.code}
              active={selectedState === s.code}
              onClick={() => selectState(s.code)}
              label={s.code}
              count={stateCounts[s.code] ?? 0}
              title={s.name}
            />
          ))}
        </fieldset>

        {/* City select + link */}
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {!stateAverage && (
            <div className="relative md:w-72">
              <select
                value={selectedCityId || ""}
                onChange={(e) =>
                  selectCity(selectedState, Number(e.target.value))
                }
                disabled={!selectedState || availableCities.length === 0}
                className={selectClass}
                aria-label="Selecionar cidade"
              >
                <option value="">
                  {selectedState
                    ? `Todas as cidades de ${selectedState}`
                    : "Selecione um estado primeiro"}
                </option>
                {availableCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
            </div>
          )}

          <div className="flex flex-1 items-center gap-2 min-w-0 rounded-xl border border-white/10 bg-black/20 pl-3 pr-1 py-1">
            <Link2 className="w-4 h-4 text-white/30 shrink-0" />
            <span
              className="flex-1 truncate text-xs text-white/50 font-mono"
              title={shareUrl}
            >
              {shareUrl.replace(/^https?:\/\//, "")}
            </span>
            <button
              type="button"
              onClick={copyLink}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-medium transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-green-400" /> Copiado
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" /> Copiar link
                </>
              )}
            </button>
          </div>

          {selectedState && (
            <button
              type="button"
              onClick={() => selectState("")}
              className="shrink-0 inline-flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {/* Summary cards (scoped to the selected state) */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <SummaryCard
            label={
              selectedState
                ? `Média em ${selectedState}`
                : stateAverage
                  ? "Média simples dos estados"
                  : "Média geral"
            }
            value={`R$ ${formatPrice(summary.avg)}`}
            hint={countLabel(summary.count)}
          />
          <SummaryCard
            label="Variação média"
            value={
              summary.avgVariation === null
                ? "—"
                : `${summary.avgVariation >= 0 ? "+" : ""}${summary.avgVariation.toFixed(2)}%`
            }
            tone={
              summary.avgVariation === null
                ? undefined
                : summary.avgVariation >= 0
                  ? "up"
                  : "down"
            }
          />
          <SummaryCard
            label="Maior preço"
            value={`R$ ${formatPrice(summary.max.price)}`}
            hint={rowLabel(summary.max)}
            icon={<ArrowUpRight className="w-4 h-4 text-green-400" />}
            onClick={() => handleRowSelect(summary.max)}
          />
          <SummaryCard
            label="Menor preço"
            value={`R$ ${formatPrice(summary.min.price)}`}
            hint={rowLabel(summary.min)}
            icon={<ArrowDownRight className="w-4 h-4 text-amber-300" />}
            onClick={() => handleRowSelect(summary.min)}
          />
        </div>
      )}

      {/* City detail: hero price + chart */}
      <div ref={detailRef} className="scroll-mt-24 flex flex-col gap-5">
        {selectedCityId > 0 && (
          <>
            {todayRow ? (
              <section className="bg-linear-to-br from-[#1a2a16] to-[#162012] border border-green-500/15 rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <p className="text-xs text-white/40">
                        Preço atual em{" "}
                        <span className="text-green-400 font-medium">
                          {stateAverage
                            ? placeLabel
                            : `${todayRow.city}, ${todayRow.state}`}
                        </span>
                      </p>
                      {notificationControl}
                    </div>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-xs text-white/30">R$</span>
                      <span className="text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums leading-none">
                        {formatPrice(todayRow.price)}
                      </span>
                    </div>
                    <p className="text-xs text-white/30">{unit}</p>
                  </div>

                  <div className="flex flex-col items-start sm:items-end gap-2">
                    {todayRow.variation !== null && (
                      <div
                        className={`inline-flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl ${
                          todayRow.variation >= 0
                            ? "bg-green-500/15 text-green-400 border border-green-500/20"
                            : "bg-red-500/15 text-red-400 border border-red-500/20"
                        }`}
                      >
                        {todayRow.variation >= 0 ? (
                          <TrendingUp className="w-4 h-4" />
                        ) : (
                          <TrendingDown className="w-4 h-4" />
                        )}
                        {todayRow.variation >= 0 ? "+" : ""}
                        {todayRow.variation.toFixed(2)}%
                        <span className="text-[10px] opacity-60 ml-1">
                          {isAuction
                            ? "vs. leilão anterior"
                            : isWeekly
                              ? "vs. semana anterior"
                              : "hoje"}
                        </span>
                      </div>
                    )}
                    {summary && selectedState && summary.count > 1 && (
                      <p className="text-xs text-white/40">
                        {todayRow.price >= summary.avg ? "Acima" : "Abaixo"} da
                        média de {selectedState} em{" "}
                        <span className="text-white/70 font-medium tabular-nums">
                          R${" "}
                          {formatPrice(Math.abs(todayRow.price - summary.avg))}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </section>
            ) : (
              <div className="bg-white/5 border border-white/10 rounded-2xl px-5 py-6 flex flex-col items-center gap-3 text-center text-sm text-white/40">
                <p>
                  {isAuction
                    ? "Sem leilão recente com médias publicadas nesta cidade."
                    : isWeekly
                      ? "Sem cotação recente neste estado."
                      : "Sem cotação disponível hoje para esta cidade."}
                </p>
                {notificationControl}
              </div>
            )}

            <section className="bg-white/3 border border-white/10 rounded-2xl p-4 sm:p-5">
              <h2 className="font-semibold text-sm text-white/60 mb-4">
                Histórico de preços — {placeLabel}
              </h2>
              {isPending && cityHistory.length === 0 ? (
                <div className="flex items-center justify-center h-48 text-white/30 text-sm">
                  Carregando...
                </div>
              ) : (
                <QuoteChart
                  data={cityHistory}
                  unit={unit}
                  color="#4ade80"
                  productSlug={productSlug}
                  cityId={selectedCityId}
                  showRangeSelector
                  initialRange={chartRange}
                />
              )}
            </section>
          </>
        )}
      </div>

      {/* Today's table — only cities of the selected state */}
      <ProductQuotesTable
        rows={scopedRows}
        productSlug={productSlug}
        hideState={!!selectedState}
        showDate={isPeriodic}
        selectedCityId={selectedCityId}
        onSelectRow={handleRowSelect}
        title={
          isAuction
            ? `Últimos leilões${stateInfo ? ` — ${stateInfo.name}` : " por praça"}`
            : isWeekly
              ? `Última semana${stateInfo ? ` — ${stateInfo.name}` : " por estado"}`
              : stateInfo
                ? `Cotações de hoje — ${stateInfo.name}`
                : "Cotações de hoje por praça"
        }
        subtitle={`${countLabel(scopedRows.length)} · clique em ${stateAverage ? "um estado" : "uma cidade"} para ver o gráfico`}
        headerAction={
          selectedState ? (
            <button
              type="button"
              onClick={() => selectState("")}
              className="text-xs font-medium text-green-400 hover:text-green-300 transition-colors"
            >
              Ver todos os estados
            </button>
          ) : undefined
        }
      />

      {/* Historical query */}
      <HistoryQuotesClient
        productSlug={productSlug}
        hasActivePlan={hasHistoryPlan}
        historyDays={historyDays}
        stateFilter={selectedState || undefined}
      />

      {/* Date range comparison */}
      <DateRangeCompare
        productSlug={productSlug}
        hasActivePlan={hasHistoryPlan}
        historyDays={historyDays}
        stateFilter={selectedState || undefined}
      />

      <ShareSidebar url={shareUrl} title={shareTitle} />
    </main>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function StateChip({
  active,
  onClick,
  label,
  count,
  title,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  title: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "border-green-400/60 bg-green-600 text-white shadow shadow-green-900/40"
          : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
      }`}
    >
      {label}
      <span
        className={`rounded-md px-1.5 text-[10px] tabular-nums ${
          active ? "bg-white/20" : "bg-white/10 text-white/50"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

function SummaryCard({
  label,
  value,
  hint,
  tone,
  icon,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "up" | "down";
  icon?: React.ReactNode;
  onClick?: () => void;
}) {
  const valueColor =
    tone === "up" ? "text-green-400" : tone === "down" ? "text-red-400" : "";
  const content = (
    <>
      <p className="text-xs text-white/40 mb-1 flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p
        className={`text-xl sm:text-2xl font-bold tabular-nums flex items-center gap-1 ${valueColor}`}
      >
        {tone === "up" && <TrendingUp className="w-5 h-5" />}
        {tone === "down" && <TrendingDown className="w-5 h-5" />}
        {value}
      </p>
      {hint && <p className="text-xs text-white/40 mt-1 truncate">{hint}</p>}
    </>
  );
  const base =
    "bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-5 py-4 text-left min-w-0";
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${base} hover:bg-white/10 hover:border-green-500/30 transition-colors cursor-pointer`}
      >
        {content}
      </button>
    );
  }
  return <div className={base}>{content}</div>;
}
