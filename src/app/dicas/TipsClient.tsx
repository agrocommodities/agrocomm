"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, Sprout } from "lucide-react";
import {
  MARKET_LABELS,
  type TipAction,
  type TipMarket,
  type TipWindow,
} from "@/lib/tip-commodities";
import type { TipStatus, TipView } from "@/lib/tips-data";
import TipCalendar from "./TipCalendar";
import { ACTION_ORDER, ACTION_STYLES, CONFIDENCE } from "./tip-styles";

const MARKETS: (TipMarket | null)[] = [null, "pecuaria", "graos", "chicago"];

function shortDate(date: string): string {
  const [, month, day] = date.split("-");
  return `${day}/${month}`;
}

function windowDays(w: TipWindow): number {
  return (Date.parse(w.end) - Date.parse(w.start)) / 86_400_000 + 1;
}

function formatPrice(price: number, unit: string): string {
  const [currency, per] = unit.split("/");
  const value = price.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${value}/${per}`;
}

/** O horizonte inteiro em uma linha: cada trecho é proporcional à sua duração */
function Timeline({ windows }: { windows: TipWindow[] }) {
  return (
    <span aria-hidden="true" className="flex h-1.5 gap-0.5">
      {windows.map((w) => (
        <span
          key={w.start}
          style={{ flexGrow: windowDays(w) }}
          className={`basis-0 rounded-full ${ACTION_STYLES[w.action].bar}`}
        />
      ))}
    </span>
  );
}

interface TipsClientProps {
  views: TipView[];
  today: string;
}

export default function TipsClient({ views, today }: TipsClientProps) {
  const [market, setMarket] = useState<TipMarket | null>(null);
  const [action, setAction] = useState<TipAction | null>(null);
  const [selectedId, setSelectedId] = useState(
    (views.find((v) => v.tip) ?? views[0]).commodity.id,
  );

  const inMarket = views.filter(
    (v) => market === null || v.commodity.market === market,
  );
  const visible = inMarket.filter(
    (v) => action === null || v.tip?.action === action,
  );
  // Um filtro que esconde a seleção passa para a primeira da lista
  const selected =
    visible.find((v) => v.commodity.id === selectedId) ?? visible[0];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {ACTION_ORDER.map((key) => {
          const { icon: Icon, ...style } = ACTION_STYLES[key];
          const count = inMarket.filter((v) => v.tip?.action === key).length;
          const active = action === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setAction(active ? null : key)}
              className={`cursor-pointer rounded-xl border p-3 text-left transition-colors sm:p-4 ${
                active
                  ? style.badge
                  : "border-white/10 bg-white/3 hover:bg-white/5"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className={`text-2xl font-extrabold ${style.text}`}>
                  {count}
                </span>
                <Icon aria-hidden="true" className={`size-5 ${style.text}`} />
              </span>
              <span className="mt-1 block text-sm font-bold">
                {style.label}
              </span>
              <span className="hidden text-xs text-white/60 sm:block">
                {style.meaning}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        {MARKETS.map((key) => (
          <button
            key={key ?? "todas"}
            type="button"
            aria-pressed={market === key}
            onClick={() => setMarket(key)}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
              market === key
                ? "border-green-500/30 bg-green-500/20 text-green-300"
                : "border-white/10 bg-white/5 hover:bg-white/10"
            }`}
          >
            {key ? MARKET_LABELS[key] : "Todas"}
          </button>
        ))}
      </div>

      {selected ? (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <ul className="-mx-2 flex min-w-0 snap-x gap-2 overflow-x-auto px-2 pb-2 [scrollbar-width:thin] md:-mx-4 md:px-4 lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0">
            {visible.map((view) => (
              <li
                key={view.commodity.id}
                className="w-52 shrink-0 snap-start scroll-ml-2 lg:w-auto"
              >
                <CommodityOption
                  view={view}
                  active={view === selected}
                  onSelect={() => setSelectedId(view.commodity.id)}
                />
              </li>
            ))}
          </ul>
          <TipPanel key={selected.commodity.id} view={selected} today={today} />
        </div>
      ) : (
        <p className="rounded-xl border border-white/10 bg-white/3 px-4 py-12 text-center text-sm text-white/60">
          Nenhuma commodity com essa recomendação hoje.
        </p>
      )}
    </div>
  );
}

function CommodityOption({
  view,
  active,
  onSelect,
}: {
  view: TipView;
  active: boolean;
  onSelect: () => void;
}) {
  const { commodity, tip, windows } = view;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={`flex w-full cursor-pointer flex-col gap-2.5 rounded-xl border p-3 text-left transition-colors ${
        active
          ? "border-green-400/50 bg-[#141f16]"
          : "border-white/10 bg-white/3 hover:bg-white/5"
      }`}
    >
      <span className="flex w-full items-center gap-2.5">
        <span aria-hidden="true" className="text-xl">
          {commodity.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">
            {commodity.label}
          </span>
          <span className="block text-xs text-white/50">
            {MARKET_LABELS[commodity.market]}
          </span>
        </span>
        {tip && (
          <span
            className={`text-xs font-bold ${ACTION_STYLES[tip.action].text}`}
          >
            {ACTION_STYLES[tip.action].label}
          </span>
        )}
      </span>
      {tip ? (
        <Timeline windows={windows} />
      ) : (
        <span className="h-1.5 rounded-full bg-white/10" />
      )}
    </button>
  );
}

function Change({ label, value }: { label: string; value: number | null }) {
  if (value === null) return null;
  const color =
    value > 0 ? "text-green-300" : value < 0 ? "text-red-300" : "text-white/70";
  return (
    <span className="text-white/60">
      {label}{" "}
      <strong className={`tabular-nums ${color}`}>
        {value > 0 ? "+" : ""}
        {value.toLocaleString("pt-BR", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })}
        %
      </strong>
    </span>
  );
}

const EMPTY_MESSAGES: Record<TipStatus, string> = {
  none: "Esta recomendação ainda não foi gerada. Ela aparece aqui depois da próxima coleta de preços.",
  queued:
    "Esta recomendação está na fila e aparece aqui assim que ficar pronta.",
  failed:
    "Não foi possível gerar esta recomendação agora. Uma nova tentativa será feita após a próxima coleta de preços.",
  done: "Ainda não há preços recentes suficientes para uma recomendação. Ela aparece aqui quando o histórico permitir.",
};

function TipPanel({ view, today }: { view: TipView; today: string }) {
  const { commodity, tip, windows, past, status } = view;

  if (!tip) {
    return (
      <section className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/3 px-5 py-16 text-center">
        <Sprout aria-hidden="true" className="size-8 text-green-300/60" />
        <h2 className="text-lg font-bold">{commodity.label}</h2>
        <p className="max-w-md text-sm leading-relaxed text-white/60">
          {EMPTY_MESSAGES[status]}
        </p>
        <Link
          href={commodity.href}
          className="inline-flex items-center gap-1 text-sm font-medium text-green-300 hover:text-green-200"
        >
          Ver cotações
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </section>
    );
  }

  const { icon: Icon, ...style } = ACTION_STYLES[tip.action];
  const confidence = CONFIDENCE[tip.confidence];

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#141f16] lg:sticky lg:top-28 lg:self-start xl:top-20">
      <div className="flex flex-col gap-4 border-b border-white/10 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl font-extrabold">
              <span aria-hidden="true">{commodity.emoji}</span>{" "}
              {commodity.label}
            </h2>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <strong className="tabular-nums">
                {formatPrice(tip.price, commodity.unit)}
              </strong>
              <Change label="7 dias" value={tip.change7d} />
              <Change label="30 dias" value={tip.change30d} />
            </p>
            <p className="mt-1 max-w-prose text-xs text-white/50">
              {commodity.source === "chicago"
                ? "Contrato futuro na Bolsa de Chicago"
                : (commodity.note ?? "Média das praças que acompanhamos")}
              . Preços até {shortDate(tip.lastQuoteDate)}.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <span
              className={`inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-lg font-extrabold ${style.badge}`}
            >
              <Icon aria-hidden="true" className="size-5" />
              {style.label}
            </span>
            <span className="flex items-center gap-2 text-xs text-white/60">
              Confiança: {confidence.label.toLowerCase()}
              <span aria-hidden="true" className="flex gap-0.5">
                {[1, 2, 3].map((level) => (
                  <span
                    key={level}
                    className={`h-1.5 w-4 rounded-full ${
                      level <= confidence.level ? "bg-white/80" : "bg-white/15"
                    }`}
                  />
                ))}
              </span>
            </span>
          </div>
        </div>

        <p className="text-lg leading-snug font-semibold text-balance">
          {tip.summary}
        </p>

        {tip.tipDate < today && (
          <p className="flex items-start gap-2 text-xs text-amber-200">
            <Clock aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            {`Recomendação feita em ${shortDate(tip.tipDate)}.`}
            {status === "queued" && " A atualização está na fila."}
          </p>
        )}
      </div>

      <div className="grid min-w-0 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="min-w-0 p-3 sm:p-6">
          <TipCalendar windows={windows} past={past} today={today} />
        </div>

        <div className="flex min-w-0 flex-col gap-6 border-t border-white/10 p-4 sm:p-6 xl:border-t-0 xl:border-l">
          <div>
            <h3 className="mb-3 font-bold">Próximos períodos</h3>
            <ol className="flex flex-col gap-3">
              {windows.map((w) => (
                <li key={w.start} className="flex gap-3 text-sm">
                  <span
                    aria-hidden="true"
                    className={`w-1 shrink-0 rounded-full ${ACTION_STYLES[w.action].bar}`}
                  />
                  <span>
                    <span className="flex flex-wrap gap-x-2">
                      <strong className={ACTION_STYLES[w.action].text}>
                        {ACTION_STYLES[w.action].label}
                      </strong>
                      <span className="tabular-nums text-white/60">
                        {w.start === w.end
                          ? shortDate(w.start)
                          : `${shortDate(w.start)} a ${shortDate(w.end)}`}
                      </span>
                    </span>
                    <span className="leading-relaxed text-white/80">
                      {w.reason}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h3 className="mb-2 font-bold">Por que esta sugestão</h3>
            <p className="text-sm leading-relaxed text-white/80">
              {tip.rationale}
            </p>
          </div>

          {tip.risks.length > 0 && (
            <div>
              <h3 className="mb-2 font-bold">O que pode dar errado</h3>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-white/80 marker:text-amber-300">
                {tip.risks.map((risk) => (
                  <li key={risk}>{risk}</li>
                ))}
              </ul>
            </div>
          )}

          <Link
            href={commodity.href}
            className="inline-flex items-center gap-1 text-sm font-medium text-green-300 hover:text-green-200"
          >
            Ver cotações e histórico
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>

      <p className="border-t border-white/10 px-4 py-3 text-xs leading-relaxed text-white/60 sm:px-6">
        Gerado por IA com base em {tip.observations} dias de cotação. Não é
        garantia de resultado, e a AgroComm não responde por perdas.
      </p>
    </section>
  );
}
