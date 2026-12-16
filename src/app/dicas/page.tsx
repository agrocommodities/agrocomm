import type { Metadata } from "next";
import Breadcrumb from "@/components/Breadcrumb";
import { getUserSubscription } from "@/actions/subscriptions";
import { getSession } from "@/lib/auth";
import { brazilToday } from "@/lib/tip-commodities";
import { getTipViews } from "@/lib/tips-data";
import AiDisclaimer from "./AiDisclaimer";
import TipsClient from "./TipsClient";
import TipsLocked from "./TipsLocked";

const description =
  "Calendário com sugestões de quando comprar, manter ou vender soja, milho, boi gordo e outras commodities, geradas por IA a partir dos preços coletados.";

export const metadata: Metadata = {
  title: "Dicas de Mercado com IA",
  description,
  openGraph: { title: "Dicas de Mercado com IA", description },
  alternates: { canonical: "https://agrocomm.com.br/dicas" },
};

export default async function DicasPage() {
  const [session, subscription] = await Promise.all([
    getSession(),
    getUserSubscription(),
  ]);
  // Bronze é o plano de entrada: qualquer assinatura ativa dá acesso
  const views = subscription?.status === "active" ? await getTipViews() : null;

  return (
    <div className="mx-auto flex min-w-0 max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Breadcrumb items={[{ label: "Dicas com IA" }]} />
        <h1 className="text-xl font-bold md:text-3xl">
          Comprar, manter ou vender?
        </h1>
        <p className="max-w-3xl text-sm text-white/60">
          Um calendário para cada commodity, com sugestões para os próximos 30
          dias feitas por inteligência artificial sobre os preços que coletamos.
        </p>
      </header>

      <AiDisclaimer />

      {views ? (
        <TipsClient views={views} today={brazilToday()} />
      ) : (
        <TipsLocked loggedIn={session !== null} />
      )}
    </div>
  );
}
