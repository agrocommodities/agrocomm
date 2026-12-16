import { and, eq, or, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { subscriptions } from "../db/schema";

/**
 * Marca como expiradas as assinaturas ativas já vencidas: as concedidas pela
 * equipe vencem em grantedUntil (null = vitalícia) e as pagas em
 * currentPeriodEnd.
 */
export async function expireOverdueSubscriptions<
  T extends Record<string, unknown>,
>(database: LibSQLDatabase<T>): Promise<void> {
  await database
    .update(subscriptions)
    .set({ status: "expired", updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(subscriptions.status, "active"),
        or(
          and(
            eq(subscriptions.grantedByAdmin, 1),
            sql`datetime(${subscriptions.grantedUntil}) < datetime('now')`,
          ),
          and(
            eq(subscriptions.grantedByAdmin, 0),
            sql`datetime(${subscriptions.currentPeriodEnd}) < datetime('now')`,
          ),
        ),
      ),
    );
}
