"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Search, UserCheck, X } from "lucide-react";
import {
  adminChangePlan,
  adminGrantPlan,
  adminRevokeSubscription,
  type AdminSubscriptionRow,
} from "@/actions/admin-subscriptions";

interface UserOption {
  id: number;
  name: string;
  email: string;
}

interface Props {
  subscriptions: AdminSubscriptionRow[];
  plans: Array<{ slug: string; name: string }>;
  users: UserOption[];
  currentUserId: number | null;
  /** Só o super admin concede, altera e retira planos */
  canGrant: boolean;
}

type Filter = "all" | "active" | "granted" | "paid" | "inactive";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "Todas" },
  { id: "active", label: "Ativas" },
  { id: "granted", label: "Concedidas" },
  { id: "paid", label: "Pagas" },
  { id: "inactive", label: "Inativas" },
];

const DURATIONS = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
  { days: 365, label: "1 ano" },
];

const statusLabels: Record<string, { label: string; color: string }> = {
  active: { label: "Ativo", color: "text-green-400 bg-green-400/10" },
  cancelled: { label: "Cancelado", color: "text-red-400 bg-red-400/10" },
  expired: { label: "Expirado", color: "text-yellow-400 bg-yellow-400/10" },
  past_due: { label: "Pendente", color: "text-orange-400 bg-orange-400/10" },
  pending: { label: "Aguardando", color: "text-blue-400 bg-blue-400/10" },
};

const MAX_RESULTS = 8;
const TIME_ZONE = "America/Sao_Paulo";
const fieldClass =
  "bg-[#2a3925] border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-green-500";

/** "YYYY-MM-DD" em Brasília, com deslocamento opcional em dias. */
function dateInput(date: Date, addDays = 0): string {
  return new Date(date.getTime() + addDays * 86_400_000).toLocaleDateString(
    "en-CA",
    { timeZone: TIME_ZONE },
  );
}

function formatDate(value: string): string {
  // Concessões antigas foram gravadas só com a data, sem horário
  if (value.length === 10) return value.split("-").reverse().join("/");
  return new Date(value).toLocaleDateString("pt-BR", { timeZone: TIME_ZONE });
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function describeValidity(sub: AdminSubscriptionRow): string {
  if (sub.grantedByAdmin) {
    return sub.grantedUntil ? formatDate(sub.grantedUntil) : "Vitalício";
  }
  return sub.currentPeriodEnd ? formatDate(sub.currentPeriodEnd) : "—";
}

export default function SubscriptionsTab({
  subscriptions,
  plans,
  users,
  currentUserId,
  canGrant,
}: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLDivElement>(null);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const [showForm, setShowForm] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userId, setUserId] = useState<number | null>(null);
  const [planSlug, setPlanSlug] = useState(plans[0]?.slug ?? "");
  const [lifetime, setLifetime] = useState(false);
  const [until, setUntil] = useState("");

  // A lista vem da mais recente para a mais antiga: a primeira é a que vale
  const currentByUser = useMemo(() => {
    const map = new Map<number, AdminSubscriptionRow>();
    for (const sub of subscriptions) {
      if (!map.has(sub.userId)) map.set(sub.userId, sub);
    }
    return map;
  }, [subscriptions]);

  const selectedUser = users.find((u) => u.id === userId) ?? null;
  const selectedSub = userId === null ? undefined : currentByUser.get(userId);
  const me = users.find((u) => u.id === currentUserId) ?? null;
  const mySub = me ? currentByUser.get(me.id) : undefined;

  const userTerm = normalize(userSearch.trim());
  const userMatches = userTerm
    ? users.filter((u) => normalize(`${u.name} ${u.email}`).includes(userTerm))
    : users;

  const term = normalize(search.trim());
  const visible = subscriptions.filter((sub) => {
    if (term && !normalize(`${sub.userName} ${sub.userEmail}`).includes(term))
      return false;
    const active = sub.status === "active";
    if (filter === "active") return active;
    if (filter === "inactive") return !active;
    if (filter === "granted") return active && sub.grantedByAdmin === 1;
    if (filter === "paid") return active && sub.grantedByAdmin === 0;
    return true;
  });

  function openForm(user: UserOption | null) {
    const sub = user ? currentByUser.get(user.id) : undefined;
    setUserId(user?.id ?? null);
    setUserSearch("");
    setPlanSlug(sub?.planSlug ?? plans[0]?.slug ?? "");
    setLifetime(
      sub?.status === "active" && sub.grantedByAdmin === 1 && !sub.grantedUntil,
    );
    setUntil(dateInput(new Date(), 30));
    setFeedback(null);
    setShowForm(true);
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  }

  function run(
    action: () => Promise<{ success: boolean; error?: string }>,
    successMessage: string,
    onSuccess?: () => void,
  ) {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.success) {
          setFeedback({ ok: true, message: successMessage });
          onSuccess?.();
        } else {
          setFeedback({
            ok: false,
            message: result.error ?? "Não foi possível concluir a operação.",
          });
        }
        router.refresh();
      } catch {
        setFeedback({
          ok: false,
          message: "Não foi possível concluir a operação. Tente novamente.",
        });
      }
    });
  }

  function handleGrant() {
    if (!selectedUser) return;
    if (
      selectedSub?.status === "active" &&
      !selectedSub.grantedByAdmin &&
      !confirm(
        `${selectedUser.name} tem uma assinatura paga até ${describeValidity(selectedSub)}. A concessão substitui o plano e o vencimento pagos. Continuar?`,
      )
    )
      return;
    run(
      () => adminGrantPlan(selectedUser.id, planSlug, lifetime ? null : until),
      `Plano concedido a ${selectedUser.name}.`,
      () => setShowForm(false),
    );
  }

  function handleRevoke(sub: AdminSubscriptionRow) {
    const paidNote = sub.grantedByAdmin
      ? ""
      : " Esta assinatura foi paga e o valor não é estornado automaticamente.";
    if (
      !confirm(
        `Retirar o plano ${sub.planName} de ${sub.userName}? O acesso termina imediatamente.${paidNote}`,
      )
    )
      return;
    run(
      () => adminRevokeSubscription(sub.userId),
      `Assinatura de ${sub.userName} retirada.`,
    );
  }

  return (
    <div className="space-y-4">
      {/* Minha assinatura */}
      {canGrant && me && (
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <UserCheck className="w-5 h-5 text-green-400 shrink-0" />
            <div>
              <p className="text-sm font-medium">Minha assinatura</p>
              <p className="text-xs text-white/50">
                {mySub?.status === "active"
                  ? `Plano ${mySub.planName} · Vencimento: ${describeValidity(mySub)}`
                  : "Sem plano ativo"}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => openForm(me)}
              disabled={isPending}
              className="px-3 py-2 rounded-lg text-sm font-medium bg-white/10 hover:bg-white/15 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {mySub?.status === "active" ? "Alterar" : "Conceder a mim"}
            </button>
            {mySub?.status === "active" && (
              <button
                type="button"
                onClick={() => handleRevoke(mySub)}
                disabled={isPending}
                className="px-3 py-2 rounded-lg text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Retirar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Barra de ações */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        {canGrant && (
          <button
            type="button"
            onClick={() => openForm(null)}
            className="flex items-center justify-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-500 transition-colors cursor-pointer"
          >
            <Gift className="w-4 h-4" />
            Conceder plano
          </button>
        )}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou e-mail"
            aria-label="Buscar assinaturas"
            className={`${fieldClass} w-full pl-9`}
          />
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
          aria-label="Filtrar assinaturas"
          className={fieldClass}
        >
          {FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <p
          role="status"
          className={`text-sm rounded-lg border px-3 py-2 ${
            feedback.ok
              ? "bg-green-500/10 border-green-500/20 text-green-300"
              : "bg-red-500/10 border-red-500/20 text-red-300"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {/* Formulário de concessão */}
      {canGrant && showForm && (
        <div
          ref={formRef}
          className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Conceder plano</h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Fechar"
              className="p-1 hover:bg-white/10 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedUser ? (
            <div className="flex items-center justify-between gap-3 bg-white/5 rounded-lg px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">
                  {selectedUser.name}
                  {selectedUser.id === currentUserId && " (você)"}
                </p>
                <p className="text-xs text-white/50 truncate">
                  {selectedUser.email} ·{" "}
                  {selectedSub?.status === "active"
                    ? `${selectedSub.planName} ${selectedSub.grantedByAdmin ? "concedido" : "pago"}, vencimento: ${describeValidity(selectedSub)}`
                    : "sem plano ativo"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUserId(null)}
                className="text-xs text-green-400 hover:text-green-300 shrink-0 cursor-pointer"
              >
                Trocar
              </button>
            </div>
          ) : (
            <div>
              <label className="text-xs text-white/50 block">
                Usuário
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Digite o nome ou e-mail"
                  className={`${fieldClass} w-full mt-1 text-white`}
                />
              </label>
              <ul className="mt-2 rounded-lg border border-white/10 divide-y divide-white/5">
                {userMatches.slice(0, MAX_RESULTS).map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => openForm(u)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-white/5 cursor-pointer"
                    >
                      {u.name}{" "}
                      <span className="text-white/40">({u.email})</span>
                    </button>
                  </li>
                ))}
                {userMatches.length === 0 && (
                  <li className="px-3 py-2 text-sm text-white/40">
                    Nenhum usuário encontrado.
                  </li>
                )}
              </ul>
              {userMatches.length > MAX_RESULTS && (
                <p className="text-xs text-white/40 mt-1">
                  Mostrando {MAX_RESULTS} de {userMatches.length}. Refine a
                  busca para ver os demais.
                </p>
              )}
            </div>
          )}

          <label className="text-xs text-white/50 block">
            Plano
            <select
              value={planSlug}
              onChange={(e) => setPlanSlug(e.target.value)}
              className={`${fieldClass} w-full mt-1 text-white`}
            >
              {plans.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm w-fit">
              <input
                type="checkbox"
                checked={lifetime}
                onChange={(e) => setLifetime(e.target.checked)}
                className="accent-green-500"
              />
              Vitalício
            </label>
            {!lifetime && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={until}
                  min={dateInput(new Date())}
                  onChange={(e) => setUntil(e.target.value)}
                  aria-label="Válido até"
                  className={fieldClass}
                />
                {DURATIONS.map((d) => (
                  <button
                    key={d.days}
                    type="button"
                    onClick={() => setUntil(dateInput(new Date(), d.days))}
                    className="px-3 py-2 rounded-lg text-xs bg-white/5 border border-white/10 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleGrant}
            disabled={
              isPending || !selectedUser || !planSlug || (!lifetime && !until)
            }
            className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-500 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isPending ? "Salvando…" : "Conceder"}
          </button>
        </div>
      )}

      {/* Tabela */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-white/50 text-left">
              <th className="pb-2 pr-4 font-medium">Usuário</th>
              <th className="pb-2 pr-4 font-medium">Plano</th>
              <th className="pb-2 pr-4 font-medium">Status</th>
              <th className="pb-2 pr-4 font-medium">Origem</th>
              <th className="pb-2 pr-4 font-medium">Vencimento</th>
              {canGrant && <th className="pb-2 font-medium">Ações</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((sub) => {
              const status = statusLabels[sub.status] ?? statusLabels.pending;
              return (
                <tr
                  key={sub.id}
                  className="border-b border-white/5 hover:bg-white/5"
                >
                  <td className="py-3 pr-4">
                    <div className="font-medium">
                      {sub.userName}
                      {sub.userId === currentUserId && (
                        <span className="text-white/40"> (você)</span>
                      )}
                    </div>
                    <div className="text-xs text-white/40">{sub.userEmail}</div>
                  </td>
                  <td className="py-3 pr-4">
                    {canGrant ? (
                      <select
                        value={sub.planSlug}
                        disabled={isPending}
                        aria-label={`Plano de ${sub.userName}`}
                        onChange={(e) => {
                          const slug = e.target.value;
                          run(
                            () => adminChangePlan(sub.id, slug),
                            `Plano de ${sub.userName} alterado.`,
                          );
                        }}
                        className="bg-[#2a3925] border border-white/10 rounded px-2 py-1 text-xs"
                      >
                        {plans.map((p) => (
                          <option key={p.slug} value={p.slug}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      sub.planName
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${status.color}`}
                    >
                      {status.label}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-white/60 text-xs">
                    {sub.grantedByAdmin
                      ? "Concedida"
                      : sub.period === "weekly"
                        ? "Paga (semanal)"
                        : "Paga (mensal)"}
                  </td>
                  <td className="py-3 pr-4 text-white/60 text-xs">
                    {describeValidity(sub)}
                  </td>
                  {canGrant && (
                    <td className="py-3">
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            openForm({
                              id: sub.userId,
                              name: sub.userName,
                              email: sub.userEmail,
                            })
                          }
                          disabled={isPending}
                          className="text-xs text-green-400 hover:text-green-300 disabled:opacity-50 cursor-pointer"
                        >
                          {sub.status === "active" ? "Alterar" : "Conceder"}
                        </button>
                        {sub.status === "active" && (
                          <button
                            type="button"
                            onClick={() => handleRevoke(sub)}
                            disabled={isPending}
                            className="text-xs text-red-400 hover:text-red-300 disabled:opacity-50 cursor-pointer"
                          >
                            Retirar
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td
                  colSpan={canGrant ? 6 : 5}
                  className="py-8 text-center text-white/40"
                >
                  Nenhuma assinatura encontrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
