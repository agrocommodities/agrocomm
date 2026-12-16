import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import type { TipAction } from "@/lib/tip-commodities";
import { ACTION_ORDER, ACTION_STYLES, WEEKDAYS } from "./tip-styles";

// Desenho fixo: nenhuma recomendação real sai do servidor para quem não assina
const SAMPLE: [TipAction, number][] = [
  ["manter", 9],
  ["comprar", 8],
  ["manter", 6],
  ["vender", 5],
];
const SAMPLE_DAYS = SAMPLE.flatMap(([action, days]) =>
  Array.from({ length: days }, () => action),
).map((action, i) => ({ action, day: i + 1 }));

export default function TipsLocked({ loggedIn }: { loggedIn: boolean }) {
  return (
    <section className="grid overflow-hidden rounded-2xl border border-green-400/20 bg-[#141f16] md:grid-cols-2">
      <div className="flex flex-col justify-center gap-5 p-5 sm:p-8">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-green-300">
            <Lock aria-hidden="true" className="size-4" />
            Para assinantes, a partir do Bronze
          </p>
          <h2 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">
            Veja os próximos 30 dias de cada commodity
          </h2>
        </div>
        <ul className="flex flex-col gap-3">
          {ACTION_ORDER.map((action) => {
            const { icon: Icon, ...style } = ACTION_STYLES[action];
            return (
              <li key={action} className="flex items-center gap-3 text-sm">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-lg border ${style.badge}`}
                >
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <span>
                  <strong className="block">{style.label}</strong>
                  <span className="text-white/60">{style.meaning}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-white/60">
          São 17 mercados entre pecuária, grãos e Bolsa de Chicago, com o motivo
          e os riscos de cada sugestão.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link
            href="/planos"
            className="inline-flex items-center gap-2 rounded-lg bg-green-400 px-4 py-2.5 text-sm font-extrabold text-green-950 transition-colors hover:bg-green-300"
          >
            Ver planos
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          {!loggedIn && (
            <Link
              href="/login"
              className="text-sm font-medium text-green-300 hover:text-green-200"
            >
              Já assino, quero entrar
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-col justify-center gap-3 border-t border-white/10 bg-black/20 p-5 sm:p-8 md:border-t-0 md:border-l">
        <div aria-hidden="true" className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {WEEKDAYS.map((day) => (
            <span
              key={day}
              className="pb-1 text-center text-[11px] text-white/50"
            >
              {day}
            </span>
          ))}
          {SAMPLE_DAYS.map(({ action, day }) => {
            const { icon: Icon, cell } = ACTION_STYLES[action];
            return (
              <span
                key={day}
                className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg text-sm font-semibold ${cell}`}
              >
                {day}
                <Icon className="size-3 opacity-70" />
              </span>
            );
          })}
        </div>
        <p className="text-center text-xs text-white/50">
          Exemplo ilustrativo, não é uma recomendação.
        </p>
      </div>
    </section>
  );
}
