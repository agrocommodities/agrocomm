import { getPageViewStats, getNewsWithViews } from "@/actions/admin";
import NewsViewsTable from "./NewsViewsTable";
import OnlineUsersWidget from "@/components/admin/OnlineUsersWidget";
import StatsCharts from "./StatsChartsLoader";
import PeriodFilter from "./PeriodFilter";
import {
  DEFAULT_PERIOD,
  getPeriodLabel,
  isValidPeriod,
} from "@/lib/stats-period";

export const dynamic = "force-dynamic";
export const metadata = { title: "Estatísticas — Admin — AgroComm" };

export default async function AdminStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ newsPage?: string; periodo?: string }>;
}) {
  const { newsPage, periodo } = await searchParams;
  const fromUrl = isValidPeriod(periodo);
  const period = fromUrl ? periodo : DEFAULT_PERIOD;
  const currentPage = Math.max(1, Number(newsPage ?? 1) || 1);

  const [stats, newsStats] = await Promise.all([
    getPageViewStats(period),
    getNewsWithViews(currentPage, 20, period),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Estatísticas do Site</h1>
        <p className="text-sm text-white/50 mt-1">
          Monitoramento de visitas e engajamento —{" "}
          {getPeriodLabel(period).toLowerCase()}
        </p>
      </div>

      <PeriodFilter period={period} fromUrl={fromUrl} />

      <OnlineUsersWidget />

      <StatsCharts stats={stats} periodLabel={getPeriodLabel(period)} />

      <NewsViewsTable
        articles={newsStats.articles}
        total={newsStats.total}
        page={newsStats.page}
        limit={newsStats.limit}
        period={period}
      />
    </div>
  );
}
