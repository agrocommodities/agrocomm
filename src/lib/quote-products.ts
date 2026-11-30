export type QuoteCategorySlug = "pecuaria" | "graos";

export interface QuoteProductMeta {
  slug: string;
  label: string;
  emoji: string;
  category: QuoteCategorySlug;
  categoryLabel: string;
}

export const QUOTE_PRODUCTS: QuoteProductMeta[] = [
  {
    slug: "boi-gordo",
    label: "Boi Gordo",
    emoji: "🐂",
    category: "pecuaria",
    categoryLabel: "Pecuária",
  },
  {
    slug: "vaca-gorda",
    label: "Vaca Gorda",
    emoji: "🐄",
    category: "pecuaria",
    categoryLabel: "Pecuária",
  },
  {
    slug: "soja",
    label: "Soja",
    emoji: "🟡",
    category: "graos",
    categoryLabel: "Grãos",
  },
  {
    slug: "milho",
    label: "Milho",
    emoji: "🌽",
    category: "graos",
    categoryLabel: "Grãos",
  },
  {
    slug: "feijao",
    label: "Feijão",
    emoji: "🫘",
    category: "graos",
    categoryLabel: "Grãos",
  },
];

export function getQuoteProduct(slug: string): QuoteProductMeta | undefined {
  return QUOTE_PRODUCTS.find((p) => p.slug === slug);
}

export function getQuoteProductsByCategory(
  category: QuoteCategorySlug,
): QuoteProductMeta[] {
  return QUOTE_PRODUCTS.filter((p) => p.category === category);
}

export const SITE_URL = "https://agrocomm.com.br";

/** Builds the canonical path for a product page, optionally scoped to a state/city. */
export function quotePath(
  productSlug: string,
  stateCode?: string,
  citySlug?: string,
): string {
  if (stateCode && citySlug) {
    return `/cotacoes/${stateCode.toLowerCase()}/${citySlug}/${productSlug}`;
  }
  if (stateCode) {
    return `/cotacoes/${stateCode.toLowerCase()}/${productSlug}`;
  }
  return `/cotacoes/${productSlug}`;
}
