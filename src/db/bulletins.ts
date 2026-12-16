import "dotenv/config";
import { eq, and, or, sql, desc, asc, gt, gte } from "drizzle-orm";
import { getQuoteProduct } from "../lib/quote-products";
import { createDb } from "./client";
import {
  bulletinSchedules,
  subscriptions,
  subscriptionPlans,
  subscriptionAlertSettings,
  subscriptionAlerts,
  userQuoteSubscriptions,
  users,
  products,
  cities,
  states,
  quotes,
  payments,
  newsArticles,
} from "./schema";
import {
  sendQuoteBulletinEmail,
  sendNewsBulletinEmail,
  sendSubscriptionExpiringEmail,
  sendSubscriptionExpiredEmail,
  sendPixPaymentEmail,
  sendBoletoPaymentEmail,
} from "../lib/email";
import { expireOverdueSubscriptions } from "../lib/subscription-expiry";
import { generateUnsubscribeToken } from "../lib/unsubscribe";

const db = createDb();

/**
 * Idade máxima de uma cotação diária no boletim. As fontes publicam com a data
 * do último pregão, que pode ser de dias atrás (fins de semana e feriados).
 */
const DAILY_QUOTE_MAX_AGE_DAYS = 7;

async function shouldSendBulletin(
  bulletinType: string,
): Promise<{ send: boolean; previousSentAt: string | null }> {
  // Sem agenda salva no painel, grava a padrão (dias úteis, 7h e 17h): sem o
  // registro não haveria onde guardar o último envio e o boletim se repetiria
  // a cada execução do timer.
  await db
    .insert(bulletinSchedules)
    .values({ bulletinType })
    .onConflictDoNothing();

  const [schedule] = await db
    .select()
    .from(bulletinSchedules)
    .where(eq(bulletinSchedules.bulletinType, bulletinType))
    .limit(1);

  if (!schedule) return { send: false, previousSentAt: null };

  const skip = { send: false, previousSentAt: schedule.lastSentAt };
  if (!schedule.enabled) return skip;

  const now = new Date();
  const currentDay = now.getDay(); // 0=Sun..6=Sat
  const currentHour = now.getHours();

  const days = JSON.parse(schedule.daysOfWeek) as number[];
  const times = JSON.parse(schedule.sendTimes) as number[];

  if (!days.includes(currentDay)) return skip;
  if (!times.includes(currentHour)) return skip;

  // Prevent double-send: skip if already sent within the last 50 minutes
  if (schedule.lastSentAt) {
    const lastSent = new Date(schedule.lastSentAt);
    const diffMs = now.getTime() - lastSent.getTime();
    if (diffMs < 50 * 60 * 1000) return skip;
  }

  // Mark as sent
  await db
    .update(bulletinSchedules)
    .set({ lastSentAt: now.toISOString() })
    .where(eq(bulletinSchedules.bulletinType, bulletinType));

  return { send: true, previousSentAt: schedule.lastSentAt };
}

/**
 * Início do período coberto pelo boletim: último envio ou últimas 24h,
 * no formato do datetime('now') do SQLite ("YYYY-MM-DD HH:MM:SS", UTC).
 */
function sqlDateSince(previousSentAt: string | null): string {
  const since = previousSentAt
    ? new Date(previousSentAt)
    : new Date(Date.now() - 86_400_000);
  return since.toISOString().slice(0, 19).replace("T", " ");
}

async function sendQuoteBulletins() {
  console.log("Sending quote bulletins...");
  const { send, previousSentAt } = await shouldSendBulletin("quotes");
  if (!send) {
    console.log("  Skipped (outside scheduled window).");
    return;
  }
  const sinceSql = sqlDateSince(previousSentAt);

  // Get all active subscribers with emailBulletins enabled and no opt-out
  const activeSubs = await db
    .select({
      userId: subscriptions.userId,
      userName: users.name,
      userEmail: users.email,
      emailBulletins: subscriptionPlans.emailBulletins,
    })
    .from(subscriptions)
    .innerJoin(users, eq(subscriptions.userId, users.id))
    .innerJoin(
      subscriptionPlans,
      eq(subscriptions.planId, subscriptionPlans.id),
    )
    .where(
      and(
        eq(subscriptions.status, "active"),
        eq(subscriptionPlans.emailBulletins, 1),
        eq(users.bulletinOptOut, 0),
      ),
    );

  for (const sub of activeSubs) {
    // Get user's followed quotes
    const followed = await db
      .select({
        productId: userQuoteSubscriptions.productId,
        productSlug: products.slug,
        productName: products.name,
        cityId: userQuoteSubscriptions.cityId,
        cityName: cities.name,
        stateName: states.name,
      })
      .from(userQuoteSubscriptions)
      .innerJoin(products, eq(userQuoteSubscriptions.productId, products.id))
      .leftJoin(cities, eq(userQuoteSubscriptions.cityId, cities.id))
      .leftJoin(states, eq(cities.stateId, states.id))
      .where(
        and(
          eq(userQuoteSubscriptions.userId, sub.userId),
          eq(userQuoteSubscriptions.notifyEmail, 1),
        ),
      );

    if (followed.length === 0) {
      console.log(`  User ${sub.userId} skipped: no quotes followed by email.`);
      continue;
    }

    // Get latest quotes for followed products/cities
    const today = new Date().toISOString().slice(0, 10);
    const quotesData: Array<{
      productName: string;
      cityName: string;
      stateName: string;
      price: number;
      variation: number | null;
    }> = [];

    for (const f of followed) {
      // quoteDate é a data publicada pela fonte, quase nunca a de hoje (pregão
      // anterior, leilões de dias atrás): o que define a novidade é a coleta.
      const auctionDays = getQuoteProduct(f.productSlug)?.latestPerCityDays;
      const maxAgeDays = auctionDays ?? DAILY_QUOTE_MAX_AGE_DAYS;
      const minDate = new Date(Date.now() - maxAgeDays * 86_400_000);
      const collectedSince = gt(quotes.createdAt, sinceSql);
      const conditions = [
        eq(quotes.productId, f.productId),
        gte(quotes.quoteDate, minDate.toISOString().slice(0, 10)),
        // O preço do dia pode ser atualizado sem mudar createdAt
        auctionDays
          ? collectedSince
          : or(collectedSince, eq(quotes.quoteDate, today)),
      ];
      if (f.cityId) {
        conditions.push(eq(quotes.cityId, f.cityId));
      }

      const [latestQuote] = await db
        .select({
          price: quotes.price,
          variation: quotes.variation,
          quoteDate: quotes.quoteDate,
        })
        .from(quotes)
        .where(and(...conditions))
        .orderBy(desc(quotes.quoteDate), desc(quotes.createdAt))
        .limit(1);

      if (latestQuote) {
        quotesData.push({
          productName:
            auctionDays || latestQuote.quoteDate !== today
              ? `${f.productName} (${latestQuote.quoteDate.split("-").reverse().join("/")})`
              : f.productName,
          cityName: f.cityName ?? "Todas",
          stateName: f.stateName ?? "",
          price: latestQuote.price,
          variation: latestQuote.variation,
        });
      }
    }

    if (quotesData.length === 0) {
      console.log(`  User ${sub.userId} skipped: no new quotes.`);
    } else {
      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL ?? "https://agrocomm.com.br";
      const token = generateUnsubscribeToken(sub.userId, sub.userEmail);
      const unsubscribeUrl = `${appUrl}/descadastrar?token=${token}`;
      try {
        await sendQuoteBulletinEmail(
          sub.userEmail,
          sub.userName,
          quotesData,
          unsubscribeUrl,
        );
        console.log(`  Quote bulletin sent to ${sub.userEmail}`);
      } catch (err) {
        console.error(
          `  Failed to send quote bulletin to ${sub.userEmail}:`,
          err,
        );
      }
    }
  }
}

async function sendNewsBulletins() {
  console.log("Sending news bulletins...");
  const { send, previousSentAt } = await shouldSendBulletin("news");
  if (!send) {
    console.log("  Skipped (outside scheduled window).");
    return;
  }

  // Get all active subscribers with no opt-out
  const activeSubs = await db
    .select({
      userId: subscriptions.userId,
      userName: users.name,
      userEmail: users.email,
    })
    .from(subscriptions)
    .innerJoin(users, eq(subscriptions.userId, users.id))
    .innerJoin(
      subscriptionPlans,
      eq(subscriptions.planId, subscriptionPlans.id),
    )
    .where(
      and(
        eq(subscriptions.status, "active"),
        eq(subscriptionPlans.emailBulletins, 1),
        eq(users.bulletinOptOut, 0),
      ),
    );

  if (activeSubs.length === 0) return;

  // Only news scraped since the previous bulletin (fallback: last 24 hours).
  // publishedAt is date-only, so filter by createdAt to avoid resending.
  const sinceSql = sqlDateSince(previousSentAt);

  const articles = await db
    .select({
      title: newsArticles.title,
      excerpt: newsArticles.excerpt,
      slug: newsArticles.slug,
      imageUrl: newsArticles.imageUrl,
    })
    .from(newsArticles)
    .where(gt(newsArticles.createdAt, sinceSql))
    // Same-day ties: scraper inserts newest first, so lower id = newer
    .orderBy(desc(newsArticles.publishedAt), asc(newsArticles.id))
    .limit(5);

  if (articles.length === 0) return;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://agrocomm.com.br";

  const formattedArticles = articles.map((a) => ({
    title: a.title,
    excerpt: a.excerpt,
    url: `${appUrl}/noticias/${a.slug}`,
    imageUrl: a.imageUrl,
  }));

  for (const sub of activeSubs) {
    const token = generateUnsubscribeToken(sub.userId, sub.userEmail);
    const unsubscribeUrl = `${appUrl}/descadastrar?token=${token}`;
    try {
      await sendNewsBulletinEmail(
        sub.userEmail,
        sub.userName,
        formattedArticles,
        unsubscribeUrl,
      );
      console.log(`  News bulletin sent to ${sub.userEmail}`);
    } catch (err) {
      console.error(`  Failed to send news bulletin to ${sub.userEmail}:`, err);
    }
  }
}

async function processExpiringSubscriptions() {
  console.log("Processing expiring subscriptions...");

  const [expiringAlert] = await db
    .select()
    .from(subscriptionAlertSettings)
    .where(
      and(
        eq(subscriptionAlertSettings.alertType, "expiring"),
        eq(subscriptionAlertSettings.enabled, 1),
      ),
    )
    .limit(1);

  if (!expiringAlert) return;

  const daysBefore = expiringAlert.daysBefore ?? 3;
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + daysBefore);
  const targetDateStr = targetDate.toISOString().slice(0, 10);

  // Find subscriptions expiring on the target date
  const expiring = await db
    .select({
      subId: subscriptions.id,
      userId: subscriptions.userId,
      userName: users.name,
      userEmail: users.email,
      planName: subscriptionPlans.name,
    })
    .from(subscriptions)
    .innerJoin(users, eq(subscriptions.userId, users.id))
    .innerJoin(
      subscriptionPlans,
      eq(subscriptions.planId, subscriptionPlans.id),
    )
    .where(
      and(
        eq(subscriptions.status, "active"),
        eq(subscriptions.grantedByAdmin, 0),
        sql`date(${subscriptions.currentPeriodEnd}) = ${targetDateStr}`,
      ),
    );

  for (const sub of expiring) {
    // Check if alert already sent
    const [existing] = await db
      .select({ id: subscriptionAlerts.id })
      .from(subscriptionAlerts)
      .where(
        and(
          eq(subscriptionAlerts.subscriptionId, sub.subId),
          eq(subscriptionAlerts.alertType, "expiring"),
          sql`date(${subscriptionAlerts.sentAt}) = date('now')`,
        ),
      )
      .limit(1);

    if (existing) continue;

    try {
      await sendSubscriptionExpiringEmail(
        sub.userEmail,
        sub.userName,
        sub.planName,
        daysBefore,
      );
      await db.insert(subscriptionAlerts).values({
        subscriptionId: sub.subId,
        userId: sub.userId,
        alertType: "expiring",
        status: "sent",
      });
      console.log(`  Expiring alert sent to ${sub.userEmail}`);
    } catch {
      await db.insert(subscriptionAlerts).values({
        subscriptionId: sub.subId,
        userId: sub.userId,
        alertType: "expiring",
        status: "failed",
      });
    }
  }
}

async function processExpiredSubscriptions() {
  console.log("Processing expired subscriptions...");

  const [expiredAlert] = await db
    .select()
    .from(subscriptionAlertSettings)
    .where(
      and(
        eq(subscriptionAlertSettings.alertType, "expired"),
        eq(subscriptionAlertSettings.enabled, 1),
      ),
    )
    .limit(1);

  if (!expiredAlert) return;

  const maxAttempts = expiredAlert.maxAttempts ?? 3;

  // Find expired subscriptions
  const expired = await db
    .select({
      subId: subscriptions.id,
      userId: subscriptions.userId,
      userName: users.name,
      userEmail: users.email,
      planName: subscriptionPlans.name,
    })
    .from(subscriptions)
    .innerJoin(users, eq(subscriptions.userId, users.id))
    .innerJoin(
      subscriptionPlans,
      eq(subscriptions.planId, subscriptionPlans.id),
    )
    .where(
      and(
        eq(subscriptions.status, "expired"),
        eq(subscriptions.grantedByAdmin, 0),
      ),
    );

  for (const sub of expired) {
    // Count how many alerts already sent
    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(subscriptionAlerts)
      .where(
        and(
          eq(subscriptionAlerts.subscriptionId, sub.subId),
          eq(subscriptionAlerts.alertType, "expired"),
        ),
      );

    if ((countResult?.count ?? 0) >= maxAttempts) continue;

    try {
      await sendSubscriptionExpiredEmail(
        sub.userEmail,
        sub.userName,
        sub.planName,
      );
      await db.insert(subscriptionAlerts).values({
        subscriptionId: sub.subId,
        userId: sub.userId,
        alertType: "expired",
        status: "sent",
      });
      console.log(`  Expired alert sent to ${sub.userEmail}`);
    } catch {
      await db.insert(subscriptionAlerts).values({
        subscriptionId: sub.subId,
        userId: sub.userId,
        alertType: "expired",
        status: "failed",
      });
    }
  }
}

async function processFailedPayments() {
  console.log("Processing failed payments...");

  // Find pending pix/boleto payments from the last 7 days
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const pendingPayments = await db
    .select({
      paymentId: payments.id,
      userId: payments.userId,
      userName: users.name,
      userEmail: users.email,
      amount: payments.amount,
      paymentMethod: payments.paymentMethod,
      pixQrCode: payments.pixQrCode,
      pixQrCodeBase64: payments.pixQrCodeBase64,
      boletoUrl: payments.boletoUrl,
    })
    .from(payments)
    .innerJoin(users, eq(payments.userId, users.id))
    .where(
      and(
        eq(payments.mpStatus, "pending"),
        gte(payments.createdAt, sevenDaysAgo.toISOString()),
      ),
    );

  for (const payment of pendingPayments) {
    if (payment.paymentMethod === "pix" && payment.pixQrCode) {
      try {
        await sendPixPaymentEmail(
          payment.userEmail,
          payment.userName,
          payment.amount,
          payment.pixQrCodeBase64 ?? "",
          payment.pixQrCode,
        );
        console.log(`  Pix reminder sent to ${payment.userEmail}`);
      } catch (err) {
        console.error(
          `  Failed to send pix reminder to ${payment.userEmail}:`,
          err,
        );
      }
    } else if (payment.paymentMethod === "boleto" && payment.boletoUrl) {
      try {
        await sendBoletoPaymentEmail(
          payment.userEmail,
          payment.userName,
          payment.amount,
          payment.boletoUrl,
        );
        console.log(`  Boleto reminder sent to ${payment.userEmail}`);
      } catch (err) {
        console.error(
          `  Failed to send boleto reminder to ${payment.userEmail}:`,
          err,
        );
      }
    }
  }
}

async function main() {
  console.log("=== AgroComm Bulletins & Alerts ===");
  console.log(`Started at ${new Date().toISOString()}`);

  try {
    // Antes dos envios: quem venceu não recebe mais boletins
    await expireOverdueSubscriptions(db);
    await sendQuoteBulletins();
    await sendNewsBulletins();
    await processExpiringSubscriptions();
    await processExpiredSubscriptions();
    await processFailedPayments();
  } catch (err) {
    console.error("Fatal error:", err);
    process.exit(1);
  }

  console.log("=== Done ===");
}

main().catch(console.error);
