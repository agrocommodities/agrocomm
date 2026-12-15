import * as cheerio from "cheerio";

/**
 * Notícias de órgãos federais no portal gov.br (Mapa, Conab).
 * Conteúdo sob licença CC BY-ND 3.0: pode ser republicado na íntegra, sem
 * alterações e com crédito à fonte.
 */

export interface GovBrNewsItem {
  title: string;
  url: string;
  publishedAt: string; // YYYY-MM-DD
}

const GOVBR_HOST = "www.gov.br";

/** Ignora notícias antigas para não despejar o histórico na primeira coleta */
const MAX_AGE_DAYS = 15;

export function isGovBrUrl(url: string): boolean {
  return URL.canParse(url) && new URL(url).hostname === GOVBR_HOST;
}

/** Extrai as notícias da página de listagem; lança erro se não reconhecer nenhuma */
export function parseGovBrNews(
  html: string,
  listUrl: string,
  now = new Date(),
): GovBrNewsItem[] {
  const $ = cheerio.load(html);
  const listPath = new URL(listUrl).pathname.replace(/\/$/, "");
  const cutoff = new Date(now.getTime() - MAX_AGE_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const items: GovBrNewsItem[] = [];
  let recognized = 0;

  // Mapa: <li><h2 class="titulo"> + <span class="data">
  // Conab: <article class="tileItem"><h2 class="tileHeadline"> + <span class="documentByLine">
  $("h2.titulo a[href], h2.tileHeadline a[href]").each((_, el) => {
    const title = $(el).text().replace(/\s+/g, " ").trim();
    const url = new URL($(el).attr("href") ?? "", listUrl);
    const date = $(el)
      .closest("li, article")
      .find(".data, .documentByLine")
      .first()
      .text()
      .match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!title || !date) return;
    if (url.hostname !== GOVBR_HOST || !url.pathname.startsWith(`${listPath}/`))
      return;
    recognized++;

    // Convites à imprensa não são notícia
    if (/^aviso de pauta/i.test(title)) return;

    const publishedAt = `${date[3]}-${date[2]}-${date[1]}`;
    if (publishedAt < cutoff) return;
    items.push({ title, url: url.href, publishedAt });
  });

  if (recognized === 0)
    throw new Error(`nenhuma notícia reconhecida em ${listUrl}`);
  return items;
}
