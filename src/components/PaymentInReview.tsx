"use client";

import { Clock, X } from "lucide-react";
import { useModalCloseHandler } from "@/components/Modal";
import { leaveCheckout } from "@/lib/return-page";

/** Cartão em análise no Mercado Pago: ainda não foi aprovado nem recusado. */
export default function PaymentInReview({ planName }: { planName: string }) {
  // Voltar aos planos convidaria a pagar de novo
  useModalCloseHandler(leaveCheckout);

  return (
    <div className="text-center py-8">
      <Clock className="w-16 h-16 mx-auto text-yellow-400 mb-4" />
      <h2 className="text-2xl font-bold mb-2">Pagamento em análise</h2>
      <p className="text-white/60 mb-2">
        O Mercado Pago está analisando seu pagamento do plano {planName}. Você
        receberá um e-mail com o resultado.
      </p>
      <p className="text-sm font-semibold text-yellow-400 mb-6">
        Não é preciso pagar novamente.
      </p>
      <button
        type="button"
        onClick={leaveCheckout}
        className="inline-flex items-center justify-center gap-2 bg-green-600 text-white px-8 py-3 rounded-xl text-sm font-semibold hover:bg-green-500 transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" aria-hidden="true" />
        Fechar
      </button>
    </div>
  );
}
