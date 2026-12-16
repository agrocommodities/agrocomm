import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  getProductQuotes,
  getStatesForProduct,
  getCitiesForProduct,
} from "@/actions/quotes";
import {
  getUserQuoteSubscriptions,
  getUserSubscription,
} from "@/actions/subscriptions";
import { getSession } from "@/lib/auth";
import { getQuoteProduct, quotePath, SITE_URL } from "@/lib/quote-products";
import ProductQuotesView from "@/components/ProductQuotesView";

export const revalidate = 300;

/**
 * Parse [...slug] into { produto, estado?, cidade? }
 *   /cotacoes/soja              → produto
 *   /cotacoes/ms/soja           → estado + produto
 *   /cotacoes/ms/dourados/soja  → estado + cidade + produto
 */
function parseSlug(slug: string[]): {
  produto: string;
  estado?: string;
  cidade?: string;
} | null {
  if (slug.length === 1) return { produto: slug[0] };
  if (slug.length === 2) {
    return { estado: slug[0].toUpperCase(), produto: slug[1] };
  }
  if (slug.length === 3) {
    return {
      estado: slug[0].toUpperCase(),
      cidade: slug[1],
      produto: slug[2],
    };
  }
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const parsed = parseSlug(slug);
  if (!parsed) return {};
  const meta = getQuoteProduct(parsed.produto);
  if (!meta) return {};

  const { estado, cidade, produto } = parsed;
  let place = "";
  if (estado) {
    const states = await getStatesForProduct(produto);
    const state = states.find((s) => s.code === estado);
    if (state) {
      place = state.name;
      if (cidade && !meta.stateAverage) {
        const cities = await getCitiesForProduct(produto, estado);
        const city = cities.find((c) => c.slug === cidade);
        if (city) place = `${city.name}/${estado}`;
      }
    }
  }

  const seoName = meta.seoName ?? meta.label.toLowerCase();
  const title = place
    ? `Cotação ${meta.label} em ${place}`
    : `Cotação ${meta.label} hoje`;
  const variation =
    meta.cadence === "semanal" ? "variação semanal" : "variação diária";
  const scope = meta.stateAverage ? "por estado" : "por estado e cidade";
  const description = place
    ? `Preço do ${seoName} hoje em ${place}: cotação atualizada, ${variation} e histórico de preços.`
    : `Preço do ${seoName} hoje ${scope}: cotações atualizadas, ${variation} e histórico de preços.`;
  const canonical = `${SITE_URL}${quotePath(
    produto,
    place ? estado : undefined,
    place && cidade && !meta.stateAverage ? cidade : undefined,
  )}`;

  return {
    title,
    description,
    openGraph: { title, description, url: canonical },
    alternates: { canonical },
  };
}

export default async function ProdutoPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const parsed = parseSlug(slug);
  if (!parsed) notFound();

  const { produto, estado, cidade } = parsed;
  const meta = getQuoteProduct(produto);
  if (!meta) notFound();

  const [{ today }, allStates, session] = await Promise.all([
    getProductQuotes(produto),
    getStatesForProduct(produto),
    getSession(),
  ]);

  // Unknown state for this product → fall back to the national view
  if (estado && !allStates.some((s) => s.code === estado)) {
    redirect(quotePath(produto));
  }

  let hasActivePlan = false;
  let hasEmailBulletinsPlan = false;
  let historyDays = 0;
  let subscribedQuotes: string[] = [];

  if (session) {
    const [sub, quoteSubscriptions] = await Promise.all([
      getUserSubscription(),
      getUserQuoteSubscriptions(),
    ]);

    if (sub?.status === "active" && sub.priceHistory) {
      hasActivePlan = true;
      historyDays = sub.historyDays;
    }

    hasEmailBulletinsPlan =
      sub?.status === "active" && Boolean(sub.emailBulletins);
    subscribedQuotes = quoteSubscriptions.map(
      (quoteSubscription) =>
        `${quoteSubscription.productId}-${quoteSubscription.cityId ?? 0}`,
    );
  }

  const citiesByState: Record<
    string,
    { id: number; name: string; slug: string }[]
  > = {};
  await Promise.all(
    allStates.map(async (s) => {
      citiesByState[s.code] = await getCitiesForProduct(produto, s.code);
    }),
  );

  // State averages have no city page: the state page already shows them
  if (estado && cidade && meta.stateAverage) {
    redirect(quotePath(produto, estado));
  }

  // Unknown city in a valid state → fall back to the state view
  if (
    estado &&
    cidade &&
    !(citiesByState[estado] ?? []).some((c) => c.slug === cidade)
  ) {
    redirect(quotePath(produto, estado));
  }

  return (
    <ProductQuotesView
      key={`${estado ?? ""}-${cidade ?? ""}`}
      product={meta}
      todayQuotes={today}
      allStates={allStates}
      citiesByState={citiesByState}
      initialState={estado}
      initialCitySlug={cidade}
      subscribedQuotes={subscribedQuotes}
      hasSession={!!session}
      hasEmailBulletinsPlan={hasEmailBulletinsPlan}
      hasHistoryPlan={hasActivePlan}
      historyDays={historyDays}
    />
  );
}
