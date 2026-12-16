"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import {
  getPeriodUnit,
  isValidPeriod,
  PERIOD_GROUPS,
  PERIOD_PARAM,
} from "@/lib/stats-period";

const LS_KEY = "agrocomm_admin_stats_period";

function buttonClass(active: boolean) {
  return `text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors ${
    active
      ? "border-green-500/40 bg-green-500/10 text-green-300"
      : "border-white/10 text-white/60 hover:border-green-500/40 hover:text-green-300"
  }`;
}

interface Props {
  period: string;
  /** Se o período veio da URL (tem prioridade sobre o localStorage). */
  fromUrl: boolean;
}

export default function PeriodFilter({ period, fromUrl }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    try {
      if (fromUrl) {
        localStorage.setItem(LS_KEY, period);
        return;
      }
      const saved = localStorage.getItem(LS_KEY);
      if (isValidPeriod(saved) && saved !== period) {
        startTransition(() => {
          router.replace(`?${PERIOD_PARAM}=${saved}`, { scroll: false });
        });
      }
    } catch {
      // localStorage unavailable
    }
  }, [period, fromUrl, router]);

  function select(value: string) {
    startTransition(() => {
      router.replace(`?${PERIOD_PARAM}=${value}`, { scroll: false });
    });
  }

  const unit = getPeriodUnit(period);
  const group = PERIOD_GROUPS.find((g) => g.unit === unit);

  return (
    <div className="flex flex-col gap-3" aria-busy={isPending}>
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          aria-pressed={period === "tudo"}
          onClick={() => select("tudo")}
          className={buttonClass(period === "tudo")}
        >
          Tudo
        </button>
        {PERIOD_GROUPS.map((g) => (
          <button
            key={g.unit}
            type="button"
            aria-pressed={g.unit === unit}
            onClick={() => {
              if (g.unit !== unit) select(`${g.defaultAmount}${g.unit}`);
            }}
            className={buttonClass(g.unit === unit)}
          >
            {g.label}
          </button>
        ))}
        {isPending && (
          <Loader2 className="w-4 h-4 animate-spin text-white/40" />
        )}
      </div>
      {group && (
        <div className="flex items-center gap-2 flex-wrap">
          {group.amounts.map((amount) => {
            const value = `${amount}${group.unit}`;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={value === period}
                onClick={() => select(value)}
                className={buttonClass(value === period)}
              >
                {amount} {amount === 1 ? group.singular : group.plural}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
