"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, X } from "lucide-react";
import { useModalCloseHandler } from "@/components/Modal";
import { leaveCheckout } from "@/lib/return-page";

const AUTO_CLOSE_SECONDS = 5;

export default function SubscriptionThankYou({
  planName,
}: {
  planName: string;
}) {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState(AUTO_CLOSE_SECONDS);

  // O X, o Esc e o clique fora do modal também saem do checkout
  useModalCloseHandler(leaveCheckout);

  // Atualiza o cabeçalho e a página atrás do modal assim que o plano é ativado
  useEffect(() => {
    router.refresh();
  }, [router]);

  useEffect(() => {
    const deadline = Date.now() + AUTO_CLOSE_SECONDS * 1000;
    const timer = setInterval(() => {
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      setSecondsLeft(Math.max(remaining, 0));
      if (remaining <= 0) {
        clearInterval(timer);
        leaveCheckout();
      }
    }, 200);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="text-center py-8">
      <CheckCircle className="w-16 h-16 mx-auto text-green-400 mb-4" />
      <h2 className="text-2xl font-bold mb-2">Obrigado pela assinatura!</h2>
      <p className="text-white/60 mb-6">
        Pagamento aprovado. Seu plano {planName} já está ativo.
      </p>
      <button
        type="button"
        onClick={leaveCheckout}
        className="relative overflow-hidden inline-flex items-center justify-center gap-2 bg-green-600 text-white px-8 py-3 rounded-xl text-sm font-semibold hover:bg-green-500 transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" aria-hidden="true" />
        Fechar
        <span
          aria-hidden="true"
          className="animate-countdown absolute inset-x-0 bottom-0 h-1 origin-left bg-white/70"
          style={{ animationDuration: `${AUTO_CLOSE_SECONDS}s` }}
        />
      </button>
      <p className="text-xs text-white/40 mt-3">
        Fecha automaticamente em {secondsLeft}s
      </p>
    </div>
  );
}
