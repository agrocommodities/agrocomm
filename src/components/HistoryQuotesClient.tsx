"use client";

import { useState, useTransition } from "react";
import HistoryDatePicker from "./HistoryDatePicker";
import ProductQuotesTable from "./ProductQuotesTable";
import { getQuotesByDate } from "@/actions/quotes";
import type { QuoteRow } from "@/actions/quotes";

interface Props {
  productSlug: string;
  hasActivePlan: boolean;
  historyDays: number;
  /** When set, only rows from this state code are shown */
  stateFilter?: string;
}

export default function HistoryQuotesClient({
  productSlug,
  hasActivePlan,
  historyDays,
  stateFilter,
}: Props) {
  const [historicalQuotes, setHistoricalQuotes] = useState<QuoteRow[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const visibleQuotes = stateFilter
    ? historicalQuotes.filter((q) => q.state === stateFilter)
    : historicalQuotes;

  function handleDateSelect(date: string) {
    setSelectedDate(date);
    startTransition(async () => {
      const data = await getQuotesByDate(productSlug, date);
      setHistoricalQuotes(data);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <HistoryDatePicker
        hasActivePlan={hasActivePlan}
        historyDays={historyDays}
        productSlug={productSlug}
        onDateSelect={handleDateSelect}
      />

      {selectedDate && hasActivePlan && (
        <div>
          {isPending ? (
            <div className="text-center py-6 text-white/30 text-sm">
              Carregando...
            </div>
          ) : visibleQuotes.length === 0 ? (
            <div className="text-center py-6 text-white/30 text-sm">
              Sem cotações nesta data.
            </div>
          ) : (
            <ProductQuotesTable
              rows={visibleQuotes}
              productSlug={productSlug}
              hideState={!!stateFilter}
              title={`Cotações de ${new Date(
                `${selectedDate}T12:00:00`,
              ).toLocaleDateString(
                "pt-BR",
              )}${stateFilter ? ` — ${stateFilter}` : ""}`}
            />
          )}
        </div>
      )}
    </div>
  );
}
