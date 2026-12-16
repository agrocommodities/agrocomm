"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import type { QuoteRow } from "@/actions/quotes";
import { quotePath } from "@/lib/quote-products";

type SortKey = "state" | "city" | "price" | "variation";
type SortDir = "asc" | "desc";

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active)
    return <ChevronsUpDown className="w-3 h-3 inline ml-1 opacity-40" />;
  return dir === "asc" ? (
    <ChevronUp className="w-3 h-3 inline ml-1" />
  ) : (
    <ChevronDown className="w-3 h-3 inline ml-1" />
  );
}

interface Props {
  rows: QuoteRow[];
  productSlug: string;
  title?: string;
  subtitle?: string;
  /** Hides the state column (e.g. when the table is already scoped to one state) */
  hideState?: boolean;
  /** Shows each row's date under the city (products without daily quotes) */
  showDate?: boolean;
  /** Highlights the row of the currently selected city */
  selectedCityId?: number;
  /** When provided, clicking a row selects the city in place instead of navigating */
  onSelectRow?: (row: QuoteRow) => void;
  /** Extra content rendered on the right side of the header */
  headerAction?: React.ReactNode;
}

export default function ProductQuotesTable({
  rows,
  productSlug,
  title = "Cotações de hoje por praça",
  subtitle,
  hideState = false,
  showDate = false,
  selectedCityId,
  onSelectRow,
  headerAction,
}: Props) {
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "price" || key === "variation" ? "desc" : "asc");
    }
  }

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const arr = [...rows];
    arr.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "state":
          cmp = a.state.localeCompare(b.state);
          break;
        case "city":
          cmp = a.city.localeCompare(b.city);
          break;
        case "price":
          cmp = a.price - b.price;
          break;
        case "variation":
          cmp = (a.variation ?? -Infinity) - (b.variation ?? -Infinity);
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [rows, sortKey, sortDir]);

  const { maxPrice, minPrice } = useMemo(() => {
    if (rows.length < 2) return { maxPrice: null, minPrice: null };
    const prices = rows.map((r) => r.price);
    return { maxPrice: Math.max(...prices), minPrice: Math.min(...prices) };
  }, [rows]);

  const headers = (
    [
      ["state", "UF", "left"],
      ["city", "Cidade", "left"],
      ["price", "Preço", "right"],
      ["variation", "Variação", "right"],
    ] as const
  ).filter(([key]) => !(hideState && key === "state"));

  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-base">{title}</h2>
          {subtitle && (
            <p className="text-xs text-white/40 mt-0.5">{subtitle}</p>
          )}
        </div>
        {headerAction}
      </div>
      <div className="overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-white/40 text-xs uppercase tracking-wide">
              {headers.map(([key, label, align]) => (
                <th
                  key={key}
                  className={`${align === "left" ? "text-left" : "text-right"} px-3 sm:px-5 py-3 font-medium`}
                  aria-sort={
                    sortKey === key
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(key)}
                    className="inline-flex items-center uppercase tracking-wide cursor-pointer select-none hover:text-white/70 transition-colors"
                  >
                    {label}
                    <SortIcon active={sortKey === key} dir={sortDir} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={headers.length}
                  className="text-center py-10 text-white/30"
                >
                  {showDate
                    ? "Sem cotações recentes"
                    : "Sem cotações para hoje"}
                </td>
              </tr>
            ) : (
              sorted.map((row) => {
                const href = quotePath(productSlug, row.state, row.citySlug);
                const isSelected = selectedCityId === row.cityId;
                const isMax = maxPrice !== null && row.price === maxPrice;
                const isMin = minPrice !== null && row.price === minPrice;

                function handleClick(e: React.MouseEvent<HTMLAnchorElement>) {
                  if (!onSelectRow) return;
                  // Preserve open-in-new-tab behaviour
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)
                    return;
                  e.preventDefault();
                  onSelectRow?.(row);
                }

                const linkClass =
                  "block px-3 sm:px-5 py-3 transition-colors group-hover:text-green-300";

                return (
                  <tr
                    key={row.id}
                    className={`group border-t border-white/5 transition-colors ${
                      isSelected
                        ? "bg-green-500/10 shadow-[inset_3px_0_0_0_#4ade80]"
                        : "hover:bg-white/5"
                    }`}
                  >
                    {!hideState && (
                      <td className="text-white/50 whitespace-nowrap">
                        <Link
                          href={href}
                          onClick={handleClick}
                          className={linkClass}
                          tabIndex={-1}
                        >
                          {row.state}
                        </Link>
                      </td>
                    )}
                    <td className="whitespace-nowrap">
                      <Link
                        href={href}
                        onClick={handleClick}
                        className={`${linkClass} ${isSelected ? "text-green-300 font-medium" : "text-white/80"}`}
                      >
                        {row.city}
                        {showDate && (
                          <span className="block text-[11px] font-normal text-white/40">
                            {row.quoteDate.split("-").reverse().join("/")}
                          </span>
                        )}
                      </Link>
                    </td>
                    <td className="text-right font-semibold tabular-nums whitespace-nowrap">
                      <Link
                        href={href}
                        onClick={handleClick}
                        className={linkClass}
                        tabIndex={-1}
                      >
                        {isMax && (
                          <span className="mr-2 align-middle text-[10px] font-medium uppercase tracking-wide text-green-400/80">
                            maior
                          </span>
                        )}
                        {isMin && (
                          <span className="mr-2 align-middle text-[10px] font-medium uppercase tracking-wide text-amber-300/80">
                            menor
                          </span>
                        )}
                        R$ {row.price.toFixed(2)}
                      </Link>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <Link
                        href={href}
                        onClick={handleClick}
                        className={linkClass}
                        tabIndex={-1}
                      >
                        {row.variation !== null ? (
                          <span
                            className={`inline-flex items-center gap-0.5 text-xs font-semibold px-2 py-0.5 rounded-full ${
                              row.variation >= 0
                                ? "bg-green-500/20 text-green-400"
                                : "bg-red-500/20 text-red-400"
                            }`}
                          >
                            {row.variation >= 0 ? (
                              <TrendingUp className="w-3 h-3" />
                            ) : (
                              <TrendingDown className="w-3 h-3" />
                            )}
                            {row.variation >= 0 ? "+" : ""}
                            {row.variation.toFixed(2)}%
                          </span>
                        ) : (
                          <span className="text-white/30">—</span>
                        )}
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
