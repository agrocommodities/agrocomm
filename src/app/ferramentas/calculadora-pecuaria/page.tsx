import type { Metadata } from "next";
import Breadcrumb from "@/components/Breadcrumb";
import { getQuotesByCategory } from "@/actions/quotes";
import { isPeriodicProduct } from "@/lib/quote-products";
import SistemasProdutivosCalculatorV3 from "./SistemasProdutivosCalculatorV3";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Calculadora de Lucro na Pecuária",
  description:
    "Compare sistemas de cria, recria e engorda, com vendas de gado vivo e para abate.",
  alternates: {
    canonical: "https://agrocomm.com.br/ferramentas/calculadora-pecuaria",
  },
};

export default async function CalculadoraPecuariaPage() {
  const livestockQuotes = await getQuotesByCategory("pecuaria");
  // A calculadora trabalha em R$/@; leilões (R$/kg vivo) e leite (R$/litro) ficam de fora
  const arrobaQuotes = livestockQuotes.filter(
    (quote) => !isPeriodicProduct(quote.productSlug),
  );
  const quotes = arrobaQuotes.map((quote) => ({
    label: quote.productName,
    productSlug: quote.productSlug,
    city: quote.city,
    state: quote.state,
    price: quote.price,
  }));

  return (
    <div className="mx-auto flex min-w-0 max-w-7xl flex-col gap-8">
      <header className="min-w-0">
        <Breadcrumb
          items={[
            { label: "Ferramentas", href: "/ferramentas" },
            { label: "Calculadora pecuária" },
          ]}
        />
        <div className="mt-2 flex min-w-0 flex-col gap-2">
          <h1 className="wrap-break-word text-3xl font-bold sm:text-4xl">
            🐂 Calculadora de lucro na pecuária
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-white/70 sm:text-base">
            Escolha um sistema produtivo específico e compare sua rentabilidade
            com as demais modalidades de cria, recria e engorda.
          </p>
        </div>
      </header>

      <SistemasProdutivosCalculatorV3 quotes={quotes} />
    </div>
  );
}
