import Link from "next/link";
import type { Metadata } from "next";
import { getQuotesByCategory } from "@/actions/quotes";
import {
  getUserQuoteSubscriptions,
  getUserSubscription,
} from "@/actions/subscriptions";
import { getSession } from "@/lib/auth";
import CommoditiesTableClient from "@/components/CommoditiesTableClient";
import Breadcrumb from "@/components/Breadcrumb";
import { ArrowRight } from "lucide-react";
import { getQuoteProductsByCategory } from "@/lib/quote-products";

export const revalidate = 300;
export const metadata: Metadata = {
  title:
    "Cotações de Pecuária — Boi Gordo, Vaca Gorda, Leite e Leilões de Gado",
  description:
    "Cotações atualizadas de pecuária: preço do boi gordo e vaca gorda em R$/arroba, do leite ao produtor e do bezerro em leilões de gado, por estado e cidade. Acompanhe a variação diária do mercado pecuário brasileiro.",
  openGraph: {
    title:
      "Cotações de Pecuária — Boi Gordo, Vaca Gorda, Leite e Leilões de Gado",
    description:
      "Preços atualizados de boi gordo e vaca gorda em R$/arroba, do leite ao produtor e do bezerro em leilões de gado por estado e cidade.",
  },
  alternates: {
    canonical: "https://agrocomm.com.br/cotacoes/pecuaria",
  },
};

const PRODUCTS = getQuoteProductsByCategory("pecuaria");

export default async function PecuariaPage() {
  const [quotes, session] = await Promise.all([
    getQuotesByCategory("pecuaria"),
    getSession(),
  ]);

  let subscribedQuotes = new Set<string>();
  let hasActivePlan = false;

  if (session) {
    const [subs, sub] = await Promise.all([
      getUserQuoteSubscriptions(),
      getUserSubscription(),
    ]);
    subscribedQuotes = new Set(
      subs.map((s) => `${s.productId}-${s.cityId ?? 0}`),
    );
    hasActivePlan = sub?.status === "active";
  }

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: "Pecuária" }]} />
          <h1 className="text-3xl font-bold mt-1">🐄 Pecuária</h1>
          <p className="text-white/50 mt-1 text-sm">
            Boi e vaca em arroba (R$/@) · leilões de gado em R$/kg vivo
            (bezerro) · leite ao produtor em R$/litro
          </p>
        </div>
        <div className="flex gap-3">
          {PRODUCTS.map((p) => (
            <Link
              key={p.slug}
              href={`/cotacoes/${p.slug}`}
              className="text-sm font-medium px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 transition-colors"
            >
              {p.emoji} {p.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Product shortcuts */}
      <nav
        aria-label="Produtos"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
      >
        {PRODUCTS.map((p) => {
          const rows = quotes.filter((q) => q.productSlug === p.slug);
          const avg = rows.length
            ? rows.reduce((sum, r) => sum + r.price, 0) / rows.length
            : null;
          const states = new Set(rows.map((r) => r.state)).size;
          return (
            <Link
              key={p.slug}
              href={`/cotacoes/${p.slug}`}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 transition-colors hover:border-green-500/30 hover:bg-white/10"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {p.emoji} {p.label}
                </p>
                <p className="text-xs text-white/40 mt-0.5">
                  {avg !== null
                    ? `Média R$ ${avg.toFixed(2)} · ${p.stateAverage ? "" : `${rows.length} praças em `}${states} ${states === 1 ? "estado" : "estados"}`
                    : "Ver cotações por estado e cidade"}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-white/30 transition-transform group-hover:translate-x-0.5 group-hover:text-green-400" />
            </Link>
          );
        })}
      </nav>

      <CommoditiesTableClient
        quotes={quotes}
        title="Cotações de Hoje — Pecuária"
        subscribedQuotes={subscribedQuotes}
        hasSession={!!session}
        hasActivePlan={hasActivePlan}
      />

      <p className="text-center text-xs text-white/25">
        Clique em qualquer linha para ver o gráfico de evolução dos últimos 30
        dias, ou abra a página do produto para filtrar por estado e compartilhar
        o link.
      </p>
    </div>
  );
}
