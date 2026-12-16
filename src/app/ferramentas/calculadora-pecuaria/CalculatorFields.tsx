"use client";

import { type ReactNode, useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";

/** Accepts "1500", "1.500", "1.500,75", "0,3" and "0.3". */
function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  const hasThousands =
    trimmed.includes(",") || /^[1-9]\d{0,2}(\.\d{3})+$/.test(trimmed);
  const normalized = hasThousands
    ? trimmed.replace(/\./g, "").replace(",", ".")
    : trimmed;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

const formatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

type NumberFieldProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  hint?: ReactNode;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
};

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  hint,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  integer = false,
}: NumberFieldProps) {
  // Keeps what is being typed, so "0," or an empty field is not rewritten.
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (next: number) => {
    const rounded = integer ? Math.round(next) : Number(next.toFixed(4));
    onChange(Math.min(max, Math.max(min, rounded)));
  };
  const stepBy = (direction: -1 | 1) => {
    setDraft(null);
    commit(value + step * direction);
  };
  const buttonClass =
    "flex w-9 shrink-0 items-center justify-center text-white/60 transition hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className="text-xs font-medium text-white/75">
          {label}
          {suffix && <span className="text-white/50"> ({suffix})</span>}
        </span>
        <span className="flex h-11 min-w-0 overflow-hidden rounded-xl border border-white/15 bg-black/25 transition focus-within:border-green-400/60 focus-within:ring-2 focus-within:ring-green-500/20">
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Diminuir ${label}`}
            disabled={value <= min}
            onClick={() => stepBy(-1)}
            className={buttonClass}
          >
            <Minus className="size-4" />
          </button>
          <input
            type="text"
            inputMode={integer ? "numeric" : "decimal"}
            autoComplete="off"
            aria-label={suffix ? `${label} (${suffix})` : label}
            value={draft ?? formatter.format(value)}
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              const text = event.target.value.replace(/[^\d.,]/g, "");
              setDraft(text);
              const parsed = parseNumber(text);
              if (parsed !== null) commit(parsed);
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              stepBy(event.key === "ArrowUp" ? 1 : -1);
            }}
            className="w-full min-w-0 flex-1 bg-transparent text-center text-sm font-medium tabular-nums outline-none"
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Aumentar ${label}`}
            disabled={value >= max}
            onClick={() => stepBy(1)}
            className={buttonClass}
          >
            <Plus className="size-4" />
          </button>
        </span>
      </label>
      {hint && <div className="text-xs text-white/60">{hint}</div>}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-white/75">{label}</span>
      <span className="relative min-w-0">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full min-w-0 appearance-none truncate rounded-xl border border-white/15 pl-3 pr-10 text-sm font-medium outline-none transition hover:border-white/25 focus:border-green-400/60 focus:ring-2 focus:ring-green-500/20"
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-white/50" />
      </span>
    </label>
  );
}

export function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && (
        <p className="mt-1 text-xs leading-relaxed text-white/60">
          {description}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}
