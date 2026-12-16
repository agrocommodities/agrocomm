"use server";

import { db } from "@/db";
import {
  users,
  quotes,
  products,
  cities,
  states,
  sources,
  scraperLogs,
  pageViews,
  quoteConflicts,
  newsArticles,
  newsSources,
  roles,
  permissions,
  rolePermissions,
  userPermissions,
} from "@/db/schema";
import { eq, desc, sql, and, gte, count } from "drizzle-orm";
import { getSession, getUserPermissions, SUPER_ADMIN_EMAIL } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import {
  BUCKET_FORMAT,
  DEFAULT_PERIOD,
  getPeriodBucket,
  getPeriodStart,
  listBucketKeys,
} from "@/lib/stats-period";
import { redirect } from "next/navigation";
import { rm, stat, readdir, rmdir } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// ── Auth guard ────────────────────────────────────────────────────────────────

async function requireAdmin() {
  const session = await getSession();
  if (!session) redirect("/");
  const perms = await getUserPermissions(session.userId);
  if (!perms.has("admin.access")) redirect("/");
  return session;
}

// ── Dashboard stats ───────────────────────────────────────────────────────────

export async function getAdminDashboard() {
  await requireAdmin();

  const today = new Date().toISOString().slice(0, 10);

  const [totalUsers] = await db.select({ count: count() }).from(users);
  const [totalQuotes] = await db.select({ count: count() }).from(quotes);
  const [todayQuotes] = await db
    .select({ count: count() })
    .from(quotes)
    .where(eq(quotes.quoteDate, today));
  const [totalViews] = await db.select({ count: count() }).from(pageViews);

  const recentLogs = await db
    .select({
      id: scraperLogs.id,
      status: scraperLogs.status,
      quotesInserted: scraperLogs.quotesInserted,
      errorMessage: scraperLogs.errorMessage,
      executedAt: scraperLogs.executedAt,
      sourceName: sources.name,
    })
    .from(scraperLogs)
    .leftJoin(sources, eq(scraperLogs.sourceId, sources.id))
    .orderBy(desc(scraperLogs.executedAt))
    .limit(10);

  return {
    totalUsers: totalUsers.count,
    totalQuotes: totalQuotes.count,
    todayQuotes: todayQuotes.count,
    totalViews: totalViews.count,
    recentLogs,
  };
}

// ── Quotes management ─────────────────────────────────────────────────────────

export async function getAdminQuotes(page = 1, productFilter?: string) {
  await requireAdmin();

  const limit = 50;
  const offset = (page - 1) * limit;

  const conditions = productFilter
    ? eq(products.slug, productFilter)
    : undefined;

  const rows = await db
    .select({
      id: quotes.id,
      productName: products.name,
      productSlug: products.slug,
      cityName: cities.name,
      state: states.code,
      sourceName: sources.name,
      price: quotes.price,
      variation: quotes.variation,
      quoteDate: quotes.quoteDate,
    })
    .from(quotes)
    .innerJoin(products, eq(quotes.productId, products.id))
    .innerJoin(cities, eq(quotes.cityId, cities.id))
    .innerJoin(states, eq(cities.stateId, states.id))
    .innerJoin(sources, eq(quotes.sourceId, sources.id))
    .where(conditions)
    .orderBy(desc(quotes.quoteDate), products.name, states.code)
    .limit(limit)
    .offset(offset);

  const [total] = await db
    .select({ count: count() })
    .from(quotes)
    .innerJoin(products, eq(quotes.productId, products.id))
    .where(conditions);

  const allProducts = await db
    .select({ slug: products.slug, name: products.name })
    .from(products)
    .orderBy(products.name);

  return { rows, total: total.count, page, limit, allProducts };
}

export async function deleteQuoteAction(id: number) {
  await requireAdmin();
  await db.delete(quotes).where(eq(quotes.id, id));
  return { success: true };
}

export async function pruneAllQuotesAction() {
  await requireAdmin();
  const result = await db.delete(quotes);
  return { success: true, deleted: result.rowsAffected ?? 0 };
}

export async function pruneQuotesAction(date: string) {
  await requireAdmin();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Data inválida." };
  }

  const result = await db.delete(quotes).where(eq(quotes.quoteDate, date));

  return { success: true, deleted: result.rowsAffected ?? 0 };
}

export async function createQuoteAction(formData: FormData) {
  await requireAdmin();

  const productId = Number(formData.get("productId"));
  const cityId = Number(formData.get("cityId"));
  const sourceId = Number(formData.get("sourceId"));
  const price = Number(formData.get("price"));
  const variation = formData.get("variation")
    ? Number(formData.get("variation"))
    : null;
  const quoteDate = String(formData.get("quoteDate") ?? "");

  if (!productId || !cityId || !sourceId || !price || !quoteDate) {
    return { error: "Preencha todos os campos obrigatórios." };
  }

  await db.insert(quotes).values({
    productId,
    cityId,
    sourceId,
    price,
    variation,
    quoteDate,
  });

  return { success: true };
}

export async function getQuoteFormData() {
  await requireAdmin();

  const allProducts = await db
    .select({ id: products.id, name: products.name, slug: products.slug })
    .from(products)
    .orderBy(products.name);
  const allCities = await db
    .select({
      id: cities.id,
      name: cities.name,
      state: states.code,
    })
    .from(cities)
    .innerJoin(states, eq(cities.stateId, states.id))
    .orderBy(states.code, cities.name);
  const allSources = await db
    .select({ id: sources.id, name: sources.name })
    .from(sources)
    .orderBy(sources.name);

  return { allProducts, allCities, allSources };
}

// ── Users management ──────────────────────────────────────────────────────────

export async function getAdminUsers() {
  await requireAdmin();

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      emailVerified: users.emailVerified,
      role: users.role,
      roleId: users.roleId,
      roleName: roles.name,
      createdAt: users.createdAt,
    })
    .from(users)
    .leftJoin(roles, eq(users.roleId, roles.id))
    .orderBy(desc(users.createdAt));

  return rows;
}

export async function updateUserRoleAction(
  userId: number,
  roleId: number | null,
) {
  const session = await requireAdmin();
  if (userId === session.userId) {
    return { error: "Você não pode alterar seu próprio cargo." };
  }
  const [target] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (target?.email === SUPER_ADMIN_EMAIL) {
    return { error: "O Super Admin não pode ter seu cargo alterado." };
  }

  if (roleId !== null) {
    const [role] = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1);
    if (!role) return { error: "Cargo não encontrado." };
    await db
      .update(users)
      .set({ roleId, role: role.slug })
      .where(eq(users.id, userId));
  } else {
    await db
      .update(users)
      .set({ roleId: null, role: "user" })
      .where(eq(users.id, userId));
  }
  return { success: true };
}

export async function deleteUserAction(userId: number) {
  const session = await requireAdmin();
  if (userId === session.userId) {
    return { error: "Você não pode excluir sua própria conta." };
  }
  const [target] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (target?.email === SUPER_ADMIN_EMAIL) {
    return { error: "O Super Admin não pode ser excluído." };
  }
  await db.delete(users).where(eq(users.id, userId));
  return { success: true };
}

export async function createUserAction(formData: FormData) {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const roleIdStr = formData.get("roleId");
  const roleId = roleIdStr ? Number(roleIdStr) : null;

  if (!name || !email || !password) {
    return { error: "Preencha todos os campos." };
  }
  if (password.length < 8) {
    return { error: "A senha deve ter no mínimo 8 caracteres." };
  }

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing) return { error: "Este e-mail já está cadastrado." };

  let roleSlug = "user";
  if (roleId) {
    const [role] = await db
      .select({ slug: roles.slug })
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1);
    if (role) roleSlug = role.slug;
  }

  const passwordHash = await hashPassword(password);
  await db
    .insert(users)
    .values({ name, email, passwordHash, role: roleSlug, roleId });
  return { success: true };
}

export async function updateUserAction(userId: number, formData: FormData) {
  const session = await requireAdmin();

  const [target] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) return { error: "Usuário não encontrado." };
  if (
    target.email === SUPER_ADMIN_EMAIL &&
    session.email !== SUPER_ADMIN_EMAIL
  ) {
    return { error: "Apenas o Super Admin pode editar sua própria conta." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const emailVerified = formData.get("emailVerified") === "1" ? 1 : 0;

  if (!name || !email) {
    return { error: "Nome e e-mail são obrigatórios." };
  }

  if (email !== target.email) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing) return { error: "Este e-mail já está cadastrado." };
  }

  const updates: Record<string, unknown> = { name, email, emailVerified };

  if (password) {
    if (password.length < 8) {
      return { error: "A senha deve ter no mínimo 8 caracteres." };
    }
    updates.passwordHash = await hashPassword(password);
  }

  await db.update(users).set(updates).where(eq(users.id, userId));
  return { success: true };
}

// ── Roles & Permissions management ────────────────────────────────────────────

export async function getAdminRoles() {
  await requireAdmin();

  const allRoles = await db.select().from(roles).orderBy(roles.name);

  const allRolePerms = await db
    .select({
      roleId: rolePermissions.roleId,
      permissionId: rolePermissions.permissionId,
    })
    .from(rolePermissions);

  return allRoles.map((role) => ({
    ...role,
    permissionIds: allRolePerms
      .filter((rp) => rp.roleId === role.id)
      .map((rp) => rp.permissionId),
  }));
}

export async function getAdminPermissions() {
  await requireAdmin();
  return db
    .select()
    .from(permissions)
    .orderBy(permissions.category, permissions.name);
}

export async function getAllUserPermissionOverrides() {
  await requireAdmin();
  return db.select().from(userPermissions);
}

export async function createRoleAction(formData: FormData) {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const icon = String(formData.get("icon") ?? "Shield").trim() || "Shield";

  if (!name) return { error: "Nome é obrigatório." };

  const slug = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");

  const [existing] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.slug, slug))
    .limit(1);
  if (existing) return { error: "Já existe um cargo com este nome." };

  await db.insert(roles).values({ name, slug, description, icon });
  return { success: true };
}

export async function updateRoleIconAction(roleId: number, icon: string) {
  await requireAdmin();

  const [role] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);
  if (!role) return { error: "Cargo não encontrado." };

  await db.update(roles).set({ icon }).where(eq(roles.id, roleId));
  return { success: true };
}

export async function deleteRoleAction(roleId: number) {
  await requireAdmin();

  const [role] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);
  if (!role) return { error: "Cargo não encontrado." };
  if (role.isSystem) {
    return { error: "Não é possível excluir cargos do sistema." };
  }

  await db
    .update(users)
    .set({ roleId: null, role: "user" })
    .where(eq(users.roleId, roleId));
  await db.delete(roles).where(eq(roles.id, roleId));
  return { success: true };
}

export async function updateRolePermissionsAction(
  roleId: number,
  permissionIds: number[],
) {
  await requireAdmin();

  const [role] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);
  if (!role) return { error: "Cargo não encontrado." };

  await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));

  if (permissionIds.length > 0) {
    await db
      .insert(rolePermissions)
      .values(permissionIds.map((pid) => ({ roleId, permissionId: pid })));
  }
  return { success: true };
}

export async function updateUserPermissionsAction(
  userId: number,
  overrides: { permissionId: number; granted: number }[],
) {
  await requireAdmin();
  const [target] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (target?.email === SUPER_ADMIN_EMAIL) {
    return { error: "As permissões do Super Admin não podem ser alteradas." };
  }

  await db.delete(userPermissions).where(eq(userPermissions.userId, userId));

  if (overrides.length > 0) {
    await db.insert(userPermissions).values(
      overrides.map((o) => ({
        userId,
        permissionId: o.permissionId,
        granted: o.granted,
      })),
    );
  }
  return { success: true };
}

// ── Scraper ───────────────────────────────────────────────────────────────────

export async function getScraperInfo() {
  await requireAdmin();

  const allSources = await db
    .select({
      id: sources.id,
      name: sources.name,
      slug: sources.slug,
      url: sources.url,
      priority: sources.priority,
      active: sources.active,
    })
    .from(sources)
    .orderBy(sources.priority);

  const logs = await db
    .select({
      id: scraperLogs.id,
      status: scraperLogs.status,
      quotesInserted: scraperLogs.quotesInserted,
      errorMessage: scraperLogs.errorMessage,
      executedAt: scraperLogs.executedAt,
      sourceName: sources.name,
    })
    .from(scraperLogs)
    .leftJoin(sources, eq(scraperLogs.sourceId, sources.id))
    .orderBy(desc(scraperLogs.executedAt))
    .limit(30);

  return { allSources, logs };
}

export async function toggleSourceAction(sourceId: number, active: boolean) {
  await requireAdmin();
  await db
    .update(sources)
    .set({ active: active ? 1 : 0 })
    .where(eq(sources.id, sourceId));
  return { success: true };
}

// ── Statistics ────────────────────────────────────────────────────────────────

/** Domínio da referência, sem "www.", para mesclar URLs da mesma origem. */
function getReferrerOrigin(referrer: string): string {
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    if (host) return host;
  } catch {
    // não é uma URL válida
  }
  return referrer.trim().slice(0, 40);
}

export async function getPageViewStats(period: string = DEFAULT_PERIOD) {
  await requireAdmin();

  const now = new Date();
  const since = getPeriodStart(period, now);
  const inPeriod = since ? gte(pageViews.createdAt, since) : undefined;

  const [allTime] = await db
    .select({
      views: count(),
      firstView: sql<string | null>`min(${pageViews.createdAt})`,
    })
    .from(pageViews);

  const [periodTotals] = await db
    .select({
      views: count(),
      uniqueSessions: sql<number>`count(distinct ${pageViews.sessionId})`,
    })
    .from(pageViews)
    .where(inPeriod);

  // Antes da primeira visita registrada não há o que exibir
  const firstEver = allTime.firstView;
  const start = since && firstEver && since > firstEver ? since : firstEver;

  const bucket = getPeriodBucket(period, start, now);
  const bucketKey = sql<string>`strftime(${sql.raw(`'${BUCKET_FORMAT[bucket]}'`)}, ${pageViews.createdAt}, '-3 hours')`;

  const bucketRows = await db
    .select({
      date: bucketKey.as("date"),
      views: count().as("views"),
      uniqueVisitors: sql<number>`count(distinct ${pageViews.sessionId})`.as(
        "unique_visitors",
      ),
    })
    .from(pageViews)
    .where(inPeriod)
    .groupBy(bucketKey);

  const rowsByKey = new Map(bucketRows.map((row) => [row.date, row]));
  const series =
    start && periodTotals.views > 0
      ? listBucketKeys(start, bucket, now).map(
          (date) =>
            rowsByKey.get(date) ?? { date, views: 0, uniqueVisitors: 0 },
        )
      : [];

  // Top pages
  const topPages = await db
    .select({
      path: pageViews.path,
      views: count().as("views"),
    })
    .from(pageViews)
    .where(inPeriod)
    .groupBy(pageViews.path)
    .orderBy(desc(count()))
    .limit(15);

  // Top referrers: mescla por domínio antes de limitar, para a soma ser correta
  const referrerRows = await db
    .select({
      referrer: pageViews.referrer,
      views: count().as("views"),
    })
    .from(pageViews)
    .where(
      and(
        inPeriod,
        sql`${pageViews.referrer} is not null and ${pageViews.referrer} != ''`,
      ),
    )
    .groupBy(pageViews.referrer);

  const viewsByOrigin = new Map<string, number>();
  for (const { referrer, views } of referrerRows) {
    if (!referrer) continue;
    const origin = getReferrerOrigin(referrer);
    viewsByOrigin.set(origin, (viewsByOrigin.get(origin) ?? 0) + views);
  }
  const topReferrers = [...viewsByOrigin]
    .map(([origin, views]) => ({ origin, views }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);

  return {
    totalViews: allTime.views,
    periodViews: periodTotals.views,
    uniqueSessions: periodTotals.uniqueSessions,
    bucket,
    series,
    topPages,
    topReferrers,
  };
}

export async function getNewsWithViews(
  page = 1,
  limit = 20,
  period: string = DEFAULT_PERIOD,
) {
  await requireAdmin();

  const since = getPeriodStart(period);
  const viewsJoin = and(
    sql`${pageViews.path} = '/noticias/' || ${newsArticles.slug}`,
    since ? gte(pageViews.createdAt, since) : undefined,
  );

  const offset = (page - 1) * limit;

  const articles = await db
    .select({
      id: newsArticles.id,
      title: newsArticles.title,
      slug: newsArticles.slug,
      category: newsArticles.category,
      publishedAt: newsArticles.publishedAt,
      views: count(pageViews.id).as("views"),
      uniqueVisitors: sql<number>`count(distinct ${pageViews.sessionId})`.as(
        "unique_visitors",
      ),
    })
    .from(newsArticles)
    .innerJoin(pageViews, viewsJoin)
    .groupBy(newsArticles.id)
    .orderBy(desc(count(pageViews.id)))
    .limit(limit)
    .offset(offset);

  const [totalResult] = await db
    .select({ total: sql<number>`count(distinct ${newsArticles.id})` })
    .from(newsArticles)
    .innerJoin(pageViews, viewsJoin);

  return {
    articles,
    total: totalResult?.total ?? 0,
    page,
    limit,
  };
}

// ── Conflicts ─────────────────────────────────────────────────────────────────

export async function getConflicts() {
  await requireAdmin();

  const rows = await db
    .select({
      id: quoteConflicts.id,
      quoteId: quoteConflicts.quoteId,
      productName: products.name,
      cityName: cities.name,
      stateCode: states.code,
      quoteDate: quoteConflicts.quoteDate,
      keptSourceName: sql<string>`ks.name`.as("kept_source_name"),
      keptPrice: quoteConflicts.keptPrice,
      rejectedSourceName: sql<string>`rs.name`.as("rejected_source_name"),
      rejectedPrice: quoteConflicts.rejectedPrice,
      status: quoteConflicts.status,
      createdAt: quoteConflicts.createdAt,
    })
    .from(quoteConflicts)
    .innerJoin(products, eq(quoteConflicts.productId, products.id))
    .innerJoin(cities, eq(quoteConflicts.cityId, cities.id))
    .innerJoin(states, eq(cities.stateId, states.id))
    .innerJoin(
      sql`${sources} as ks`,
      sql`ks.id = ${quoteConflicts.keptSourceId}`,
    )
    .innerJoin(
      sql`${sources} as rs`,
      sql`rs.id = ${quoteConflicts.rejectedSourceId}`,
    )
    .orderBy(desc(quoteConflicts.createdAt));

  return rows;
}

export async function acceptConflictAction(conflictId: number) {
  await requireAdmin();

  const [conflict] = await db
    .select()
    .from(quoteConflicts)
    .where(eq(quoteConflicts.id, conflictId))
    .limit(1);

  if (!conflict) return { error: "Conflito não encontrado." };
  if (conflict.status !== "pending") return { error: "Conflito já resolvido." };

  // Switch to the rejected source's price
  await db
    .update(quotes)
    .set({
      price: conflict.rejectedPrice,
      sourceId: conflict.rejectedSourceId,
    })
    .where(eq(quotes.id, conflict.quoteId));

  await db
    .update(quoteConflicts)
    .set({
      status: "accepted",
      resolvedAt: new Date().toISOString(),
    })
    .where(eq(quoteConflicts.id, conflictId));

  return { success: true };
}

export async function dismissConflictAction(conflictId: number) {
  await requireAdmin();

  const [conflict] = await db
    .select()
    .from(quoteConflicts)
    .where(eq(quoteConflicts.id, conflictId))
    .limit(1);

  if (!conflict) return { error: "Conflito não encontrado." };
  if (conflict.status !== "pending") return { error: "Conflito já resolvido." };

  await db
    .update(quoteConflicts)
    .set({
      status: "dismissed",
      resolvedAt: new Date().toISOString(),
    })
    .where(eq(quoteConflicts.id, conflictId));

  return { success: true };
}

// ── News management ──────────────────────────────────────────────────────────

export async function getAdminNews(page = 1, categoryFilter?: string) {
  await requireAdmin();

  const limit = 30;
  const offset = (page - 1) * limit;

  const conditions = categoryFilter
    ? eq(newsArticles.category, categoryFilter)
    : undefined;

  const rows = await db
    .select({
      id: newsArticles.id,
      title: newsArticles.title,
      slug: newsArticles.slug,
      excerpt: newsArticles.excerpt,
      imageUrl: newsArticles.imageUrl,
      sourceUrl: newsArticles.sourceUrl,
      sourceName: newsArticles.sourceName,
      category: newsArticles.category,
      publishedAt: newsArticles.publishedAt,
      createdAt: newsArticles.createdAt,
    })
    .from(newsArticles)
    .where(conditions)
    .orderBy(desc(newsArticles.publishedAt), desc(newsArticles.createdAt))
    .limit(limit)
    .offset(offset);

  const [total] = await db
    .select({ count: count() })
    .from(newsArticles)
    .where(conditions);

  return { rows, total: total.count, page, limit };
}

export async function deleteNewsAction(id: number) {
  await requireAdmin();
  await db.delete(newsArticles).where(eq(newsArticles.id, id));
  const imageDir = path.join(
    process.cwd(),
    "public",
    "images",
    "posts",
    String(id),
  );
  await rm(imageDir, { recursive: true, force: true });
  return { success: true };
}

export async function pruneAllNewsAction() {
  await requireAdmin();
  const articles = await db.select({ id: newsArticles.id }).from(newsArticles);
  const result = await db.delete(newsArticles);
  await Promise.all(
    articles.map(({ id }) =>
      rm(path.join(process.cwd(), "public", "images", "posts", String(id)), {
        recursive: true,
        force: true,
      }),
    ),
  );
  return { success: true, deleted: result.rowsAffected ?? 0 };
}

export async function getNewsSources() {
  await requireAdmin();
  return db
    .select({
      id: newsSources.id,
      slug: newsSources.slug,
      name: newsSources.name,
      url: newsSources.url,
      category: newsSources.category,
      active: newsSources.active,
    })
    .from(newsSources)
    .orderBy(newsSources.name);
}

export async function toggleNewsSourceAction(id: number, active: boolean) {
  await requireAdmin();
  await db
    .update(newsSources)
    .set({ active: active ? 1 : 0 })
    .where(eq(newsSources.id, id));
  return { success: true };
}

// ── Armazenamento ─────────────────────────────────────────────────────────────

interface DiskUsage {
  total: number;
  used: number;
  available: number;
}

async function getDiskUsage(): Promise<DiskUsage> {
  const { stdout } = await execFileAsync("df", [
    "-B1",
    "--output=size,used,avail",
    "/",
  ]);
  const lines = stdout.trim().split("\n");
  const parts = lines[1].trim().split(/\s+/);
  return {
    total: Number(parts[0]),
    used: Number(parts[1]),
    available: Number(parts[2]),
  };
}

export interface PostStorageInfo {
  articleId: number;
  title: string;
  slug: string;
  publishedAt: string;
  imageUrl: string | null;
  mediaSize: number;
  mediaCount: number;
}

export interface StorageData {
  disk: DiskUsage;
  posts: PostStorageInfo[];
}

export async function getStorageInfo(): Promise<StorageData> {
  await requireAdmin();

  const disk = await getDiskUsage();

  const articles = await db
    .select({
      id: newsArticles.id,
      title: newsArticles.title,
      slug: newsArticles.slug,
      publishedAt: newsArticles.publishedAt,
      imageUrl: newsArticles.imageUrl,
    })
    .from(newsArticles)
    .orderBy(desc(newsArticles.publishedAt));

  // Collect media sizes for each article
  const posts: PostStorageInfo[] = [];

  for (const article of articles) {
    let mediaSize = 0;
    let mediaCount = 0;

    if (article.imageUrl) {
      // imageUrl is relative, e.g. /posts/2026/03/uuid.jpg or /images/posts/123/image.jpg
      const filePath = path.join(process.cwd(), "public", article.imageUrl);
      try {
        const s = await stat(filePath);
        mediaSize = s.size;
        mediaCount = 1;
      } catch {
        // file missing
      }
    }

    posts.push({
      articleId: article.id,
      title: article.title,
      slug: article.slug,
      publishedAt: article.publishedAt,
      imageUrl: article.imageUrl,
      mediaSize,
      mediaCount,
    });
  }

  return { disk, posts };
}

export async function deleteEmptyImageDirs(): Promise<{ deleted: number }> {
  await requireAdmin();
  const baseDir = path.join(process.cwd(), "public", "images", "posts");
  let deleted = 0;

  try {
    const entries = await readdir(baseDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dirPath = path.join(baseDir, entry.name);
      const contents = await readdir(dirPath);
      if (contents.length === 0) {
        await rmdir(dirPath);
        deleted++;
      }
    }
  } catch {
    // base dir may not exist
  }

  return { deleted };
}

export interface OrphanMedia {
  filePath: string;
  relativePath: string;
  size: number;
}

async function collectFiles(
  dir: string,
  base: string,
): Promise<{ relativePath: string; fullPath: string; size: number }[]> {
  const result: { relativePath: string; fullPath: string; size: number }[] = [];
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        result.push(...(await collectFiles(full, base)));
      } else if (entry.isFile() && entry.name !== ".gitkeep") {
        const s = await stat(full);
        const rel = `/${path.relative(base, full).replaceAll("\\", "/")}`;
        result.push({ relativePath: rel, fullPath: full, size: s.size });
      }
    }
  } catch {
    // dir may not exist
  }
  return result;
}

export async function detectOrphanMedia(): Promise<OrphanMedia[]> {
  await requireAdmin();
  const publicDir = path.join(process.cwd(), "public");

  // Collect all files from both media directories
  const allFiles = [
    ...(await collectFiles(path.join(publicDir, "images", "posts"), publicDir)),
    ...(await collectFiles(path.join(publicDir, "posts"), publicDir)),
  ];

  // Get all imageUrls from DB
  const articles = await db
    .select({ imageUrl: newsArticles.imageUrl })
    .from(newsArticles);
  const usedPaths = new Set(
    articles.map((a) => a.imageUrl).filter(Boolean) as string[],
  );

  return allFiles
    .filter((f) => !usedPaths.has(f.relativePath))
    .map((f) => ({
      filePath: f.fullPath,
      relativePath: f.relativePath,
      size: f.size,
    }));
}

export async function deleteOrphanMedia(
  paths: string[],
): Promise<{ deleted: number }> {
  await requireAdmin();
  let deleted = 0;
  const publicDir = path.join(process.cwd(), "public");

  for (const relativePath of paths) {
    // Validate the path is within public/images/posts or public/posts
    const fullPath = path.join(publicDir, relativePath);
    const resolved = path.resolve(fullPath);
    const allowedPrefixes = [
      path.resolve(path.join(publicDir, "images", "posts")),
      path.resolve(path.join(publicDir, "posts")),
    ];
    if (!allowedPrefixes.some((prefix) => resolved.startsWith(`${prefix}/`))) {
      continue;
    }
    try {
      await rm(resolved);
      deleted++;
    } catch {
      // file already gone
    }
  }

  return { deleted };
}

// ── Impersonation ─────────────────────────────────────────────────────────────

export async function impersonateUserAction(userId: number) {
  const session = await requireAdmin();
  const cookieStore = await (await import("next/headers")).cookies();

  // Prevent nested impersonation
  if (cookieStore.get("impersonating_from")?.value) {
    return { error: "Você já está impersonificando alguém." };
  }

  const [target] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) return { error: "Usuário não encontrado." };
  if (target.email === SUPER_ADMIN_EMAIL) {
    return { error: "Não é possível entrar como o Super Admin." };
  }

  // Save the current admin token so we can restore it later
  const currentToken = cookieStore.get("session")?.value;
  if (!currentToken) return { error: "Sessão inválida." };

  const cookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 2, // 2h max impersonation
  };

  cookieStore.set("impersonating_from", currentToken, cookieOpts);

  // Sign a new session as the target user
  const { signSession } = await import("@/lib/auth");
  const token = await signSession({
    userId: target.id,
    email: target.email,
    name: target.name,
    role: target.role,
    roleId: target.roleId,
    avatarUrl: target.avatarUrl ?? null,
  });

  cookieStore.set("session", token, {
    ...cookieOpts,
    maxAge: 60 * 60 * 24 * 7,
  });

  await (await import("@/lib/moderation")).logAction("impersonate_start", {
    userId: session.userId,
    details: JSON.stringify({
      targetUserId: target.id,
      targetEmail: target.email,
    }),
  });

  redirect("/");
}

export async function impersonateVisitorAction() {
  const session = await requireAdmin();
  const cookieStore = await (await import("next/headers")).cookies();

  if (cookieStore.get("impersonating_from")?.value) {
    return { error: "Você já está impersonificando alguém." };
  }

  const currentToken = cookieStore.get("session")?.value;
  if (!currentToken) return { error: "Sessão inválida." };

  const cookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 2,
  };

  cookieStore.set("impersonating_from", currentToken, cookieOpts);

  // Remove session → user sees the site as a visitor
  cookieStore.delete("session");

  await (await import("@/lib/moderation")).logAction("impersonate_visitor", {
    userId: session.userId,
  });

  redirect("/");
}

export async function stopImpersonatingAction() {
  const cookieStore = await (await import("next/headers")).cookies();
  const originalToken = cookieStore.get("impersonating_from")?.value;
  if (!originalToken) return { error: "Você não está impersonificando." };

  const cookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  };

  // Restore the original admin session
  cookieStore.set("session", originalToken, cookieOpts);
  cookieStore.delete("impersonating_from");

  redirect("/admin/usuarios");
}
