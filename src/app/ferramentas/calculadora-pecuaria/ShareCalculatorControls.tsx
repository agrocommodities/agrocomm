"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import {
  createSharedCalculation,
  type SharedCalculatorData,
} from "@/actions/shared-calculations";

type Props = { data: SharedCalculatorData };

export default function ShareCalculatorControls({ data }: Props) {
  const [isPending, startTransition] = useTransition();
  const [shared, setShared] = useState<{ url: string; key: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const dataKey = JSON.stringify(data);
  const isOutdated = shared !== null && shared.key !== dataKey;

  function handleCreateLink() {
    setError("");
    startTransition(async () => {
      try {
        const { uuid } = await createSharedCalculation(data);
        setShared({
          url: `${window.location.origin}/ferramentas/calculadora-pecuaria/${uuid}`,
          key: dataKey,
        });
      } catch {
        setError("Não foi possível criar o link. Tente novamente.");
      }
    });
  }

  async function handleCopy() {
    if (!shared) return;
    setError("");
    try {
      await navigator.clipboard.writeText(shared.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Não foi possível copiar. Selecione o link e copie.");
    }
  }

  return (
    <section className="rounded-2xl border border-green-500/20 bg-green-500/8 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold">
            <Link2 className="size-4 text-green-400" />
            Compartilhar simulação
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-white/60">
            Crie um link permanente com todos os dados e preços desta simulação.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateLink}
          disabled={isPending}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-green-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Link2 className="size-4" />
          )}
          Criar link
        </button>
      </div>

      {shared && !isOutdated && (
        <div className="mt-4 flex min-w-0 flex-col gap-2 sm:flex-row">
          <input
            readOnly
            aria-label="Link da simulação"
            value={shared.url}
            onFocus={(event) => event.target.select()}
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white/70 outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium transition hover:bg-white/10"
          >
            {copied ? (
              <Check className="size-4 text-green-400" />
            ) : (
              <Copy className="size-4" />
            )}
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
      )}

      {isOutdated && (
        <p className="mt-3 text-sm text-amber-100">
          Os dados mudaram depois do último link. Crie outro para compartilhar
          esta versão.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}
