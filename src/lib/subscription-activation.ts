import { and, eq, isNull, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { payments, subscriptionPlans, subscriptions } from "@/db/schema";

/**
 * Ativa a assinatura de um pagamento aprovado sem esperar o webhook.
 * Só age na primeira vez que o pagamento aparece como aprovado; consultar de
 * novo um pagamento antigo não reativa nem prorroga a assinatura.
 */
export async function activateApprovedPayment({
  mpPaymentId,
  userId,
  planSlug,
  period,
}: {
  mpPaymentId: string;
  userId: number;
  planSlug: string;
  period: "monthly" | "weekly";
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
        currentPeriodStart: now.toISOString(),
        currentPeriodEnd: periodEnd.toISOString(),
        updatedAt: now.toISOString(),
      })
      .where(eq(subscriptions.userId, userId));
  });
}
