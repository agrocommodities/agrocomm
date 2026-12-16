import type { MetadataRoute } from "next";
import { db } from "@/db";
import { newsArticles, classifieds } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { getProductStatePairs } from "@/actions/quotes";
import { QUOTE_PRODUCTS, quotePath } from "@/lib/quote-products";

function safeDate(value: unknown): Date {
  if (value) {
    const asString = String(value);
    const withTime = /^\d{4}-\d{2}-\d{2}$/.test(asString)
      ? `${asString}T12:00:00`
      : asString;
    const parsed = new Date(withTime);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

// Gerado a cada requisição: o build roda no CI sem acesso ao banco de produção.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://agrocomm.com.br";

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/cotacoes/graos`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/cotacoes/pecuaria`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/cotacoes/chicago`,
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/dicas`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/noticias`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/classificados`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/sobre`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/ajuda`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/suporte`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/termos`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${baseUrl}/privacidade`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];

  const articles = await db
    .select({
      slug: newsArticles.slug,
      publishedAt: newsArticles.publishedAt,
    })
    .from(newsArticles)
    .orderBy(desc(newsArticles.publishedAt))
    .limit(500);

  const newsPages: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${baseUrl}/noticias/${article.slug}`,
    lastModified: safeDate(article.publishedAt),
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));

  const ads = await db
    .select({
      slug: classifieds.slug,
      updatedAt: classifieds.updatedAt,
    })
    .from(classifieds)
    .where(eq(classifieds.status, "active"))
    .orderBy(desc(classifieds.createdAt))
    .limit(500);

  const classifiedPages: MetadataRoute.Sitemap = ads.map((ad) => ({
    url: `${baseUrl}/classificados/${ad.slug}`,
    lastModified: safeDate(ad.updatedAt),
    changeFrequency: "weekly" as const,
    priority: 0.5,
  }));

  const productPages: MetadataRoute.Sitemap = QUOTE_PRODUCTS.map((p) => ({
    url: `${baseUrl}${quotePath(p.slug)}`,
    lastModified: new Date(),
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));

  const pairs = await getProductStatePairs();
  const productStatePages: MetadataRoute.Sitemap = pairs.map((pair) => ({
    url: `${baseUrl}${quotePath(pair.productSlug, pair.stateCode)}`,
    lastModified: new Date(),
    changeFrequency: "daily" as const,
    priority: 0.7,
  }));

  return [
    ...staticPages,
    ...productPages,
    ...productStatePages,
    ...newsPages,
    ...classifiedPages,
  ];
}
