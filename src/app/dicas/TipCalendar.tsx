"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TipWindow } from "@/lib/tip-commodities";
import type { TipDay } from "@/lib/tips-data";
import { ACTION_STYLES, WEEKDAYS } from "./tip-styles";

const MONTH_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const DAY_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

function shiftMonth(month: string, delta: number): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}

interface TipCalendarProps {
  windows: TipWindow[];
  past: Record<string, TipDay>;
  today: string;
}

export default function TipCalendar({
  windows,
  past,
  today,
}: TipCalendarProps) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);

  const firstMonth = (Object.keys(past).sort()[0] ?? today).slice(0, 7);
  const lastMonth = (windows.at(-1)?.end ?? today).slice(0, 7);

  function dayInfo(date: string): TipDay | undefined {
    if (date < today) return past[date];
    return windows.find((w) => w.start <= date && date <= w.end);
  }

  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = first.getUTCDay();
  const length = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const days = Array.from(
    { length },
    (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
  );

  const info = dayInfo(selected);
  const navClass =
    "grid size-10 cursor-pointer place-items-center rounded-lg border border-white/10 bg-white/5 transition-colors hover:bg-white/10 disabled:cursor-default disabled:opacity-30";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Mês anterior"
          disabled={month <= firstMonth}
          onClick={() => setMonth(shiftMonth(month, -1))}
          className={navClass}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <h3 aria-live="polite" className="font-bold first-letter:uppercase">
          {MONTH_FORMAT.format(first)}
        </h3>
        <button
          type="button"
          aria-label="Próximo mês"
          disabled={month >= lastMonth}
          onClick={() => setMonth(shiftMonth(month, 1))}
          className={navClass}
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            className="pb-1 text-center text-[11px] text-white/50"
          >
            {day}
          </span>
        ))}
        {days.map((date, i) => {
          const day = dayInfo(date);
          const style = day && ACTION_STYLES[day.action];
          const Icon = style?.icon;
          return (
            <button
              key={date}
              type="button"
              disabled={!day}
              aria-pressed={date === selected}
              aria-current={date === today ? "date" : undefined}
              aria-label={`${DAY_FORMAT.format(new Date(date))}${style ? `: ${style.label}` : ""}`}
              onClick={() => setSelected(date)}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-sm font-semibold tabular-nums transition-colors sm:h-14 ${
                style ? `cursor-pointer ${style.cell}` : "text-white/30"
              } ${date < today && style ? "opacity-55" : ""} ${
                date === selected && style ? "ring-2 ring-white" : ""
              }`}
            >
              <span
                className={
                  date === today
                    ? "rounded-full bg-white px-1.5 text-[#141f16]"
                    : ""
                }
              >
                {Number(date.slice(8))}
              </span>
              {Icon && (
                <Icon aria-hidden="true" className="size-3 opacity-80" />
              )}
            </button>
          );
        })}
      </div>

      <div aria-live="polite" className="min-h-16 rounded-xl bg-black/20 p-4">
        <p className="text-sm">
          <span className="inline-block text-white/60 first-letter:uppercase">
            {DAY_FORMAT.format(new Date(selected))}
          </span>
          {info && (
            <strong className={`ml-2 ${ACTION_STYLES[info.action].text}`}>
              {ACTION_STYLES[info.action].label}
            </strong>
          )}
        </p>
        {info && (
          <p className="mt-1 text-sm leading-relaxed text-white/80">
            {info.reason}
          </p>
        )}
      </div>
    </div>
  );
}
