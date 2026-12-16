export type QuoteCategorySlug = "pecuaria" | "graos";

export interface QuoteProductMeta {
  slug: string;
  label: string;
  emoji: string;
  category: QuoteCategorySlug;
  categoryLabel: string;
  /** Frequência da cotação; padrão: diária */
  cadence?: "leilao" | "semanal";
  /**
   * Produtos sem cotação diária (leilões, leite): cada praça exibe sua cotação mais
   * recente dentro desta janela de dias, em vez de só as da última data.
   */
  latestPerCityDays?: number;
  /** A fonte só publica a média do estado, gravada em STATE_AVERAGE_CITY */
  stateAverage?: boolean;
  /** Unidade curta exibida junto ao preço em tabelas com vários produtos */
  priceUnit?: string;
  /** O que o preço representa, quando o nome do produto não deixa claro */
  note?: string;
  /** Nome usado em frases de SEO ("Preço do ..."); padrão: label */
  seoName?: string;
}

/**
 * Toda cotação pertence a uma cidade; médias estaduais usam esta cidade
 * fictícia, criada pelo scraper em cada UF. Não a ofereça em seletores de
 * cidade (classificados, vagas).
 */
export const STATE_AVERAGE_CITY = {
  name: "Média estadual",
  slug: "media-estadual",
};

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
    slug: "leiloes-gado",
    label: "Leilões de Gado",
    emoji: "🔨",
    category: "pecuaria",
    categoryLabel: "Pecuária",
    cadence: "leilao",
    latestPerCityDays: 60,
    priceUnit: "por kg vivo",
    note: "Preço médio do bezerro macho de corte até 12 meses, por kg vivo, no último leilão de cada praça",
    seoName: "bezerro em leilões de gado",
  },
  {
    slug: "leite",
    label: "Leite",
    emoji: "🥛",
    category: "pecuaria",
    categoryLabel: "Pecuária",
    cadence: "semanal",
    latestPerCityDays: 45,
    stateAverage: true,
    priceUnit: "por litro",
    note: "Preço médio semanal do leite cru pago ao produtor, por litro, em cada estado. Fonte: Conab",
    seoName: "leite ao produtor",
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

/** Sem cotação diária: leilões e pesquisas semanais */
export function isPeriodicProduct(slug: string): boolean {
  return getQuoteProduct(slug)?.latestPerCityDays !== undefined;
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
