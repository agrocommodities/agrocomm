import { and, eq, isNull, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { payments, subscriptionPlans, subscriptions } from "@/db/schema";

/**
 * Aplica à assinatura o plano de um pagamento aprovado. É o único ponto que
 * troca um plano ativo: até a aprovação, o assinante mantém o plano atual.
 * Só age na primeira vez que o pagamento aparece como aprovado; consultar de
 * novo um pagamento antigo não reativa nem prorroga a assinatura.
 */
export async function activateApprovedPayment({
  mpPaymentId,
  userId,
  planSlug,
  period,
  mpPayerId,
}: {
  mpPaymentId: string;
  userId: number;
  planSlug: string;
  period: "monthly" | "weekly";
  mpPayerId: string | null;
}): Promise<void> {
  const [plan] = await db
    .select({ id: subscriptionPlans.id })
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.slug, planSlug))
    .limit(1);
  if (!plan) return;

  const now = new Date();
  const periodEnd = new Date(now);
  if (period === "weekly") {
    periodEnd.setDate(periodEnd.getDate() + 7);
  } else {
    periodEnd.setMonth(periodEnd.getMonth() + 1);
  }

  await db.transaction(async (tx) => {
    const claimed = await tx
      .update(payments)
      .set({ mpStatus: "approved", paidAt: now.toISOString() })
      .where(
        and(
          eq(payments.mpPaymentId, mpPaymentId),
          eq(payments.userId, userId),
          or(isNull(payments.mpStatus), ne(payments.mpStatus, "approved")),
        ),
      )
      .returning({ id: payments.id });
    if (claimed.length === 0) return;

    await tx
      .update(subscriptions)
      .set({
        status: "active",
        planId: plan.id,
        period,
        mpPayerId,
        grantedByAdmin: 0,
        grantedBy: null,
        grantedUntil: null,
        cancelledAt: null,
        currentPeriodStart: now.toISOString(),
        currentPeriodEnd: periodEnd.toISOString(),
        updatedAt: now.toISOString(),
      })
      .where(eq(subscriptions.userId, userId));
  });
}
