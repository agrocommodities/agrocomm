"use server";

import { eq, desc, and, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  subscriptions,
  subscriptionPlans,
  subscriptionAlertSettings,
  users,
  payments,
} from "@/db/schema";
import { getSession, getUserPermissions, isSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/moderation";
import { expireOverdueSubscriptions } from "@/lib/subscription-expiry";

async function requireAdminSubscriptions() {
  const session = await getSession();
  if (!session) throw new Error("Não autenticado");
  const perms = await getUserPermissions(session.userId);
  // O super admin sempre tem todas as permissões
  if (!perms.has("admin.subscriptions")) {
    throw new Error("Sem permissão");
  }
  return session;
}

/** Conceder, trocar e retirar planos é exclusivo do super admin. */
async function getSuperAdminSession() {
  const session = await getSession();
  if (!session || !(await isSuperAdmin(session.userId))) return null;
  return session;
}

const SUPER_ADMIN_ONLY = {
  success: false,
  error: "Apenas o Super Admin pode conceder, alterar ou retirar planos",
};

// ── List all subscriptions ──────────────────────────────────────────────────

export interface AdminSubscriptionRow {
  id: number;
  userId: number;
  userName: string;
  userEmail: string;
  planName: string;
  planSlug: string;
  status: string;
  period: string;
  grantedByAdmin: number;
  grantedUntil: string | null;
  currentPeriodEnd: string | null;
  createdAt: string;
}

export async function getAdminSubscriptions(): Promise<AdminSubscriptionRow[]> {
  await requireAdminSubscriptions();
  await expireOverdueSubscriptions(db);

  return db
    .select({
      id: subscriptions.id,
      userId: subscriptions.userId,
      userName: users.name,
      userEmail: users.email,
      planName: subscriptionPlans.name,
      planSlug: subscriptionPlans.slug,
      status: subscriptions.status,
      period: subscriptions.period,
      grantedByAdmin: subscriptions.grantedByAdmin,
      grantedUntil: subscriptions.grantedUntil,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      createdAt: subscriptions.createdAt,
    })
    .from(subscriptions)
    .innerJoin(users, eq(subscriptions.userId, users.id))
    .innerJoin(
      subscriptionPlans,
      eq(subscriptions.planId, subscriptionPlans.id),
    )
    .orderBy(desc(subscriptions.createdAt));
}

// ── Conceder / alterar / retirar ────────────────────────────────────────────

type ActionResult = { success: boolean; error?: string };

/**
 * Converte "YYYY-MM-DD" no fim desse dia em Brasília, para o plano valer
 * durante todo o último dia. Retorna null se a data for inválida.
 */
function endOfDayIso(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const end = new Date(`${date}T23:59:59-03:00`);
  return Number.isNaN(end.getTime()) ? null : end.toISOString();
}

/**
 * Concede um plano a um usuário (inclusive a si mesmo) ou substitui o atual.
 * until: "YYYY-MM-DD" ou null para vitalício.
 */
export async function adminGrantPlan(
  userId: number,
  planSlug: string,
  until: string | null,
): Promise<ActionResult> {
  const session = await getSuperAdminSession();
  if (!session) return SUPER_ADMIN_ONLY;

  let grantedUntil: string | null = null;
  if (until !== null) {
    grantedUntil = endOfDayIso(until);
    if (!grantedUntil) return { success: false, error: "Data inválida" };
    if (new Date(grantedUntil) < new Date()) {
      return { success: false, error: "A data de vencimento já passou" };
    }
  }

  const [[user], [plan]] = await Promise.all([
    db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    db
      .select({ id: subscriptionPlans.id })
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.slug, planSlug))
      .limit(1),
  ]);

  if (!user) return { success: false, error: "Usuário não encontrado" };
  if (!plan) return { success: false, error: "Plano não encontrado" };

  // Mesma ordem de getUserSubscription: a mais recente é a que vale
  const [existing] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  const now = new Date().toISOString();
  const grant = {
    planId: plan.id,
    status: "active",
    grantedByAdmin: 1,
    grantedBy: session.userId,
    grantedUntil,
    currentPeriodStart: now,
    currentPeriodEnd: grantedUntil,
    cancelledAt: null,
    updatedAt: now,
  };

  if (existing) {
    await db
      .update(subscriptions)
      .set(grant)
      .where(eq(subscriptions.id, existing.id));
  } else {
    await db.insert(subscriptions).values({ userId, ...grant });
  }

  await logAction("subscription_granted", {
    userId: session.userId,
    target: `user:${userId}`,
    details: JSON.stringify({ plan: planSlug, until: until ?? "vitalício" }),
  });

  return { success: true };
}

/** Troca o plano mantendo status e vencimento. */
export async function adminChangePlan(
  subscriptionId: number,
  newPlanSlug: string,
): Promise<ActionResult> {
  const session = await getSuperAdminSession();
  if (!session) return SUPER_ADMIN_ONLY;

  const [plan] = await db
    .select({ id: subscriptionPlans.id })
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.slug, newPlanSlug))
    .limit(1);

  if (!plan) return { success: false, error: "Plano não encontrado" };

  const [updated] = await db
    .update(subscriptions)
    .set({ planId: plan.id, updatedAt: new Date().toISOString() })
    .where(eq(subscriptions.id, subscriptionId))
    .returning({ userId: subscriptions.userId });

  if (!updated) return { success: false, error: "Assinatura não encontrada" };

  await logAction("subscription_plan_changed", {
    userId: session.userId,
    target: `user:${updated.userId}`,
    details: JSON.stringify({ plan: newPlanSlug }),
  });

  return { success: true };
}

/** Retira o acesso de um usuário (inclusive o próprio) imediatamente. */
export async function adminRevokeSubscription(
  userId: number,
): Promise<ActionResult> {
  const session = await getSuperAdminSession();
  if (!session) return SUPER_ADMIN_ONLY;

  const now = new Date().toISOString();
  const revoked = await db
    .update(subscriptions)
    .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
    .where(
      and(eq(subscriptions.userId, userId), eq(subscriptions.status, "active")),
    )
    .returning({ id: subscriptions.id });

  if (revoked.length === 0) {
    return { success: false, error: "O usuário não tem assinatura ativa" };
  }

  await logAction("subscription_revoked", {
    userId: session.userId,
    target: `user:${userId}`,
  });

  return { success: true };
}

// ── Plan management ─────────────────────────────────────────────────────────

export async function getAdminPlans() {
  await requireAdminSubscriptions();

  return db
    .select()
    .from(subscriptionPlans)
    .orderBy(subscriptionPlans.sortOrder);
}

export async function updatePlanAction(
  planId: number,
  data: {
    name?: string;
    description?: string;
    priceMonthly?: number;
    priceWeekly?: number;
    maxClassifieds?: number;
    emailBulletins?: number;
    priceHistory?: number;
    historyDays?: number;
    active?: number;
  },
): Promise<{ success: boolean }> {
  await requireAdminSubscriptions();

  await db
    .update(subscriptionPlans)
    .set({ ...data, updatedAt: new Date().toISOString() })
    .where(eq(subscriptionPlans.id, planId));

  return { success: true };
}

// ── Alert settings ──────────────────────────────────────────────────────────

export async function getAlertSettings() {
  await requireAdminSubscriptions();
  return db.select().from(subscriptionAlertSettings);
}

export async function updateAlertSettingAction(
  alertId: number,
  data: {
    enabled?: number;
    daysBefore?: number;
    daysAfter?: number;
    maxAttempts?: number;
    intervalHours?: number;
  },
): Promise<{ success: boolean }> {
  await requireAdminSubscriptions();

  await db
    .update(subscriptionAlertSettings)
    .set({ ...data, updatedAt: new Date().toISOString() })
    .where(eq(subscriptionAlertSettings.id, alertId));

  return { success: true };
}

// ── Dashboard stats ─────────────────────────────────────────────────────────

export async function getSubscriptionStats() {
  await requireAdminSubscriptions();
  await expireOverdueSubscriptions(db);

  const [totalActive] = await db
    .select({ count: sql<number>`count(*)` })
    .from(subscriptions)
    .where(eq(subscriptions.status, "active"));

  const [granted] = await db
    .select({ count: sql<number>`count(*)` })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, "active"),
        eq(subscriptions.grantedByAdmin, 1),
      ),
    );

  const [totalRevenue] = await db
    .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)` })
    .from(payments)
    .where(eq(payments.mpStatus, "approved"));

  const [thisMonth] = await db
    .select({ count: sql<number>`count(*)` })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, "active"),
        sql`${subscriptions.createdAt} >= datetime('now', 'start of month')`,
      ),
    );

  return {
    activeSubscriptions: totalActive?.count ?? 0,
    grantedSubscriptions: granted?.count ?? 0,
    totalRevenue: totalRevenue?.total ?? 0,
    newThisMonth: thisMonth?.count ?? 0,
  };
}

// ── Get all users for admin grant ───────────────────────────────────────────

export async function getAdminUsersForGrant() {
  if (!(await getSuperAdminSession())) return [];

  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
    })
    .from(users)
    .orderBy(users.name);
}
