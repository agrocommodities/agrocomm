"use client";

import { useState, useTransition } from "react";
import {
  CreditCard,
  Users,
  DollarSign,
  TrendingUp,
  Settings,
  Bell,
} from "lucide-react";
import {
  updatePlanAction,
  updateAlertSettingAction,
  type AdminSubscriptionRow,
} from "@/actions/admin-subscriptions";
import SubscriptionsTab from "./SubscriptionsTab";

interface Props {
  subscriptions: AdminSubscriptionRow[];
  plans: Array<{
    id: number;
    slug: string;
    name: string;
    description: string | null;
    priceMonthly: number;
    priceWeekly: number;
    maxClassifieds: number;
    emailBulletins: number;
    priceHistory: number;
    historyDays: number;
    active: number;
    sortOrder: number;
  }>;
  alertSettings: Array<{
    id: number;
    alertType: string;
    enabled: number;
    emailTemplate: string | null;
    daysBefore: number | null;
    daysAfter: number | null;
    maxAttempts: number | null;
    intervalHours: number | null;
  }>;
  stats: {
    activeSubscriptions: number;
    grantedSubscriptions: number;
    totalRevenue: number;
    newThisMonth: number;
  };
  users: Array<{ id: number; name: string; email: string }>;
  currentUserId: number | null;
  canGrant: boolean;
}

const alertTypeLabels: Record<string, string> = {
  card_declined: "Cartão recusado",
  expiring: "Assinatura expirando",
  expired: "Assinatura expirada",
  pix_pending: "Pix pendente",
  boleto_pending: "Boleto pendente",
};

export default function SubscriptionsManager({
  subscriptions,
  plans: initialPlans,
  alertSettings: initialAlerts,
  stats,
  users,
  currentUserId,
  canGrant,
}: Props) {
  const [tab, setTab] = useState<"subs" | "plans" | "alerts">("subs");
  const [plans, setPlans] = useState(initialPlans);
  const [alerts, setAlerts] = useState(initialAlerts);
  const [, startTransition] = useTransition();

  function handleUpdatePlan(
    planId: number,
    field: string,
    value: number | string,
  ) {
    startTransition(async () => {
      await updatePlanAction(planId, { [field]: value });
      setPlans((prev) =>
        prev.map((p) => (p.id === planId ? { ...p, [field]: value } : p)),
      );
    });
  }

  function handleUpdateAlert(alertId: number, field: string, value: number) {
    startTransition(async () => {
      await updateAlertSettingAction(alertId, { [field]: value });
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, [field]: value } : a)),
      );
    });
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Assinaturas</h1>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex items-center gap-3">
          <Users className="w-8 h-8 text-green-400" />
          <div>
            <p className="text-2xl font-bold">{stats.activeSubscriptions}</p>
            <p className="text-xs text-white/50">
              Assinaturas ativas ({stats.grantedSubscriptions} concedidas)
            </p>
          </div>
        </div>
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex items-center gap-3">
          <DollarSign className="w-8 h-8 text-green-400" />
          <div>
            <p className="text-2xl font-bold">
              R$ {stats.totalRevenue.toFixed(2).replace(".", ",")}
            </p>
            <p className="text-xs text-white/50">Receita total</p>
          </div>
        </div>
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex items-center gap-3">
          <TrendingUp className="w-8 h-8 text-green-400" />
          <div>
            <p className="text-2xl font-bold">{stats.newThisMonth}</p>
            <p className="text-xs text-white/50">Novas este mês</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-white/5 rounded-xl p-1 border border-white/10">
        {[
          { id: "subs" as const, label: "Assinaturas", icon: CreditCard },
          { id: "plans" as const, label: "Planos", icon: Settings },
          { id: "alerts" as const, label: "Alertas", icon: Bell },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              tab === id
                ? "bg-green-600 text-white"
                : "text-white/60 hover:text-white"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content: Subscriptions */}
      {tab === "subs" && (
        <SubscriptionsTab
          subscriptions={subscriptions}
          plans={plans}
          users={users}
          currentUserId={currentUserId}
          canGrant={canGrant}
        />
      )}

      {/* Tab content: Plans */}
      {tab === "plans" && (
        <div className="space-y-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="bg-white/5 border border-white/10 rounded-xl p-4"
            >
              <h3 className="font-bold text-lg mb-3">{plan.name}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Preço mensal (R$)
                    <input
                      type="number"
                      step="0.01"
                      defaultValue={plan.priceMonthly}
                      onBlur={(e) =>
                        handleUpdatePlan(
                          plan.id,
                          "priceMonthly",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Preço semanal (R$)
                    <input
                      type="number"
                      step="0.01"
                      defaultValue={plan.priceWeekly}
                      onBlur={(e) =>
                        handleUpdatePlan(
                          plan.id,
                          "priceWeekly",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Max anúncios
                    <input
                      type="number"
                      defaultValue={plan.maxClassifieds}
                      onBlur={(e) =>
                        handleUpdatePlan(
                          plan.id,
                          "maxClassifieds",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Dias de histórico
                    <input
                      type="number"
                      defaultValue={plan.historyDays}
                      onBlur={(e) =>
                        handleUpdatePlan(
                          plan.id,
                          "historyDays",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
              </div>
              <div className="flex gap-4 mt-3">
                <label className="flex items-center gap-2 text-sm text-white/60">
                  <input
                    type="checkbox"
                    checked={plan.emailBulletins === 1}
                    onChange={(e) =>
                      handleUpdatePlan(
                        plan.id,
                        "emailBulletins",
                        e.target.checked ? 1 : 0,
                      )
                    }
                    className="accent-green-500"
                  />
                  Boletins e-mail
                </label>
                <label className="flex items-center gap-2 text-sm text-white/60">
                  <input
                    type="checkbox"
                    checked={plan.priceHistory === 1}
                    onChange={(e) =>
                      handleUpdatePlan(
                        plan.id,
                        "priceHistory",
                        e.target.checked ? 1 : 0,
                      )
                    }
                    className="accent-green-500"
                  />
                  Histórico de preços
                </label>
                <label className="flex items-center gap-2 text-sm text-white/60">
                  <input
                    type="checkbox"
                    checked={plan.active === 1}
                    onChange={(e) =>
                      handleUpdatePlan(
                        plan.id,
                        "active",
                        e.target.checked ? 1 : 0,
                      )
                    }
                    className="accent-green-500"
                  />
                  Ativo
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab content: Alerts */}
      {tab === "alerts" && (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="bg-white/5 border border-white/10 rounded-xl p-4"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-medium">
                  {alertTypeLabels[alert.alertType] ?? alert.alertType}
                </h3>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={alert.enabled === 1}
                    onChange={(e) =>
                      handleUpdateAlert(
                        alert.id,
                        "enabled",
                        e.target.checked ? 1 : 0,
                      )
                    }
                    className="accent-green-500"
                  />
                  Ativo
                </label>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Dias antes
                    <input
                      type="number"
                      defaultValue={alert.daysBefore ?? 0}
                      onBlur={(e) =>
                        handleUpdateAlert(
                          alert.id,
                          "daysBefore",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Dias depois
                    <input
                      type="number"
                      defaultValue={alert.daysAfter ?? 0}
                      onBlur={(e) =>
                        handleUpdateAlert(
                          alert.id,
                          "daysAfter",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Max tentativas
                    <input
                      type="number"
                      defaultValue={alert.maxAttempts ?? 3}
                      onBlur={(e) =>
                        handleUpdateAlert(
                          alert.id,
                          "maxAttempts",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">
                    Intervalo (horas)
                    <input
                      type="number"
                      defaultValue={alert.intervalHours ?? 24}
                      onBlur={(e) =>
                        handleUpdateAlert(
                          alert.id,
                          "intervalHours",
                          Number(e.target.value),
                        )
                      }
                      className="w-full bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
