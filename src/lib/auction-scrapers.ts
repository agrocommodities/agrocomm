import * as cheerio from "cheerio";

/**
 * Leilões de gado — coleta das médias publicadas pelas leiloeiras.
 *
 * Indicador: bezerro macho de corte até 12 meses, em R$/kg vivo. É a única
 * categoria publicada por todas as casas; uma média geral oscilaria conforme
 * a oferta do dia (ex.: a Correa da Costa vende machos na segunda e fêmeas na
 * terça), e não conforme o preço.
 *
 * Usado por src/lib/scraper.ts (admin) e src/db/scrape.ts (timer).
 */

export const AUCTION_PRODUCT_SLUG = "leiloes-gado";

/** Janela padrão: algumas casas só publicam as médias semanas após o leilão */
const DEFAULT_LOOKBACK_DAYS = 60;
const MAX_LIST_PAGES = 40;
const REQUEST_DELAY_MS = 300;

/** Faixas plausíveis de bezerro comercial; descartam genética e erros de digitação */
const MIN_WEIGHT_KG = 100;
const MAX_WEIGHT_KG = 350;
const MIN_PRICE_KG = 5;
const MAX_PRICE_KG = 35;

type FetchHtml = (url: string) => Promise<string>;

export interface AuctionQuote {
  productSlug: string;
  city: string;
  state: string;
  price: number;
  date: string;
}

interface CalfAverage {
  city: string;
  state: string;
  date: string;
  weight: number;
  value: number;
}

interface AuctionRef {
  url: string;
  title: string;
  date: string;
}

interface Place {
  city: string;
  state: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** "R$ 4.065,00" → 4065; "202,37 kg" → 202.37 */
function brNumber(text: string): number {
  const m = text.match(/\d[\d.]*(?:,\d+)?/);
  return m ? Number(m[0].replace(/\./g, "").replace(",", ".")) : Number.NaN;
}

const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

/** Monta "YYYY-MM-DD", rejeitando datas inexistentes */
function isoDate(year: number, month: number, day: number): string | undefined {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return undefined;
  return d.toISOString().slice(0, 10);
}

/** "14/12/2026", "14/dezembro/2026" ou "14 de dezembro de 2026" */
function parseDate(text: string): string | undefined {
  const m = norm(text).match(
    /(\d{1,2})(?:\/| de )(\d{1,2}|[a-z]{3,9})(?:\/| de )(\d{4})/,
  );
  if (!m) return undefined;
  const month = /^\d/.test(m[2])
    ? Number(m[2])
    : MONTHS.indexOf(m[2].slice(0, 3)) + 1;
  return isoDate(Number(m[3]), month, Number(m[1]));
}

function lookbackDays(): number {
  const days = Number(process.env.AUCTION_LOOKBACK_DAYS);
  return days > 0 ? days : DEFAULT_LOOKBACK_DAYS;
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

function inWindow(date: string): boolean {
  // Amanhã (UTC) como teto evita gravar leilões ainda por acontecer
  return date >= isoDaysAgo(lookbackDays()) && date <= isoDaysAgo(-1);
}

/** Idade máxima da faixa: "08 A 10 MESES" → 10, "08/10 MESES" → 10 */
function isCalfAge(text: string): boolean {
  const t = norm(text);
  if (!t.includes("mes")) return false;
  const ages = [...t.matchAll(/\d+/g)].map((m) => Number(m[0]));
  return ages.length > 0 && Math.max(...ages) <= 12;
}

function isMaleCalfClass(text: string): boolean {
  return /^(bezerros|terneiros)$/.test(norm(text));
}

/** Uma cotação por praça/data: valor total ÷ peso total das categorias */
function toQuotes(rows: CalfAverage[]): AuctionQuote[] {
  const groups = new Map<string, CalfAverage>();
  for (const row of rows) {
    const perKg = row.value / row.weight;
    const plausible =
      row.weight >= MIN_WEIGHT_KG &&
      row.weight <= MAX_WEIGHT_KG &&
      perKg >= MIN_PRICE_KG &&
      perKg <= MAX_PRICE_KG;
    if (!plausible || !inWindow(row.date)) continue;

    const key = `${row.state}|${norm(row.city)}|${row.date}`;
    const group = groups.get(key);
    if (group) {
      group.weight += row.weight;
      group.value += row.value;
    } else {
      groups.set(key, { ...row });
    }
  }
  // Ordem cronológica: a variação é calculada contra o leilão anterior já gravado
  return [...groups.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ city, state, date, weight, value }) => ({
      productSlug: AUCTION_PRODUCT_SLUG,
      city,
      state,
      date,
      price: Math.round((value / weight) * 100) / 100,
    }));
}

/** Percorre uma listagem paginada (mais recente primeiro) até sair da janela */
async function collectPages<T extends { date: string }>(
  label: string,
  loadPage: (page: number) => Promise<T[]>,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= MAX_LIST_PAGES; page++) {
    const found = await loadPage(page);
    if (found.length === 0) {
      if (page === 1) {
        throw new Error(`${label}: nenhum leilão encontrado (layout mudou?)`);
      }
      break;
    }
    items.push(...found.filter((item) => inWindow(item.date)));
    if (found.every((item) => item.date < isoDaysAgo(lookbackDays()))) break;
    await pause();
  }
  return items;
}

function pause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, REQUEST_DELAY_MS));
}

/** Abre cada leilão; falhas isoladas são toleradas, falha geral vira erro */
async function scrapeAuctions(
  label: string,
  auctions: AuctionRef[],
  fetchHtml: FetchHtml,
  parse: (html: string, auction: AuctionRef) => CalfAverage[],
): Promise<AuctionQuote[]> {
  const rows: CalfAverage[] = [];
  const failures: string[] = [];
  for (const auction of auctions) {
    try {
      rows.push(...parse(await fetchHtml(auction.url), auction));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      failures.push(message);
      console.warn(`[${label}] Falha ao buscar leilão: ${message}`);
    }
    await pause();
  }
  if (auctions.length > 0 && failures.length === auctions.length) {
    throw new Error(
      `${label}: todos os ${auctions.length} leilões falharam. Primeiro erro: ${failures[0]}`,
    );
  }
  return toQuotes(rows);
}

// ── Correa da Costa (Campo Grande/MS) ─────────────────────────────────────────

const CORREA_BASE = "https://correadacosta.com.br";

export async function scrapeCorreaDaCosta(
  fetchHtml: FetchHtml,
): Promise<AuctionQuote[]> {
  const auctions = await collectPages("correadacosta", async (page) => {
    const $ = cheerio.load(
      await fetchHtml(`${CORREA_BASE}/resultados?page=${page}`),
    );
    return $("a.card-leilao")
      .toArray()
      .flatMap((el): AuctionRef[] => {
        const date = parseDate($(el).find(".card-leilao-text").text());
        const href = $(el).attr("href");
        if (!date || !href) return [];
        return [
          {
            url: new URL(href, CORREA_BASE).href,
            title: $(el).find(".card-leilao-title").text().trim(),
            date,
          },
        ];
      });
  });

  // As médias de machos só saem nos leilões exclusivos de machos (segundas)
  const males = auctions.filter((a) => {
    const title = norm(a.title);
    return title.includes("machos") && !title.includes("femeas");
  });

  return scrapeAuctions("correadacosta", males, fetchHtml, (html, auction) => {
    const $ = cheerio.load(html);
    return $("h3")
      .filter((_, el) => norm($(el).text()) === "machos")
      .parent()
      .find("tbody tr")
      .toArray()
      .flatMap((tr) => {
        const cells = $(tr).find("td");
        if (!isCalfAge(cells.eq(1).text())) return [];
        return [
          {
            city: "Campo Grande",
            state: "MS",
            date: auction.date,
            weight: brNumber(cells.eq(2).text()),
            value: brNumber(cells.eq(3).text()),
          },
        ];
      });
  });
}

// ── Leiloboi (recintos do interior de MS) ─────────────────────────────────────

const LEILOBOI_BASE = "https://leiloboi.com.br";

export async function scrapeLeiloboi(
  fetchHtml: FetchHtml,
): Promise<AuctionQuote[]> {
  // A listagem só mostra dia e mês, do mais recente ao mais antigo:
  // o ano recua sempre que o mês "aumenta" de um item para o outro.
  const now = new Date();
  let year = now.getFullYear();
  let previousMonth = now.getMonth() + 1;

  const auctions = await collectPages("leiloboi", async (page) => {
    const $ = cheerio.load(
      await fetchHtml(`${LEILOBOI_BASE}/resultados?page=${page}`),
    );
    return $("a:has(.data-leilao)")
      .toArray()
      .flatMap((el): AuctionRef[] => {
        const href = $(el).attr("href");
        const m = norm($(el).find(".data-leilao").text()).match(
          /(\d{1,2}) ([a-z]{3})/,
        );
        const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
        if (!href || !m || month === 0) return [];
        if (month > previousMonth) year--;
        previousMonth = month;
        const date = isoDate(year, month, Number(m[1]));
        if (!date) return [];
        return [
          {
            url: new URL(href, LEILOBOI_BASE).href,
            title: $(el).find("h5").text().trim(),
            date,
          },
        ];
      });
  });

  // Virtuais reúnem gado de várias regiões e cairiam todos em Campo Grande,
  // misturando-se à série da Correa da Costa.
  const local = auctions.filter((a) => !norm(a.title).includes("virtual"));

  return scrapeAuctions("leiloboi", local, fetchHtml, (html, auction) => {
    const $ = cheerio.load(html);
    const venue = $("strong")
      .filter((_, el) => norm($(el).text()) === "local:")
      .parent()
      .text();
    const place = venue.match(/([\p{L}' ]+?)\s*(?:\/|-)\s*MS\s*$/u);
    const city = place?.[1].replace(/^.*\bDE\s+(?=\p{L})/u, "").trim();
    if (!city || norm(city).startsWith("campo gra")) return [];

    return $("tr")
      .toArray()
      .flatMap((tr) => {
        const cells = $(tr).children("td, th");
        if (cells.length !== 6 || norm(cells.eq(0).text()) !== "m") return [];
        if (!isCalfAge(cells.eq(2).text())) return [];
        return [
          {
            city: titleCase(city),
            state: "MS",
            date: auction.date,
            weight: brNumber(cells.eq(3).text()),
            value: brNumber(cells.eq(4).text()),
          },
        ];
      });
  });
}

function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(" ")
    .map((w) =>
      /^(d[aeo]s?|e)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(" ");
}

// ── Leilosul (Presidente Venceslau/SP e Bataguassu/MS) ────────────────────────

const LEILOSUL_BASE = "https://leilosul.com.br";

/** Leilões na web/fazendas não informam praça no título e são ignorados */
const LEILOSUL_PLACES: [RegExp, Place][] = [
  [/venceslau/, { city: "Presidente Venceslau", state: "SP" }],
  [/pres\.? prudente/, { city: "Presidente Prudente", state: "SP" }],
  [/bataguassu/, { city: "Bataguassu", state: "MS" }],
  [/bonito/, { city: "Bonito", state: "MS" }],
];

function findPlace(
  places: [RegExp, Place][],
  title: string,
): Place | undefined {
  const t = norm(title);
  return places.find(([pattern]) => pattern.test(t))?.[1];
}

export async function scrapeLeilosul(
  fetchHtml: FetchHtml,
): Promise<AuctionQuote[]> {
  const $list = cheerio.load(
    await fetchHtml(`${LEILOSUL_BASE}/resultados-leilosul`),
  );
  const all = $list('a[href^="/resultados/"]')
    .toArray()
    .flatMap((el): AuctionRef[] => {
      const date = parseDate($list(el).find(".data").text());
      const title = $list(el).find("h3").text().trim();
      const href = $list(el).attr("href");
      if (!date || !title || !href) return [];
      return [{ url: new URL(href, LEILOSUL_BASE).href, title, date }];
    });
  if (all.length === 0) {
    throw new Error("leilosul: nenhum leilão encontrado (layout mudou?)");
  }

  const auctions = all.filter(
    (a) => inWindow(a.date) && findPlace(LEILOSUL_PLACES, a.title),
  );

  return scrapeAuctions("leilosul", auctions, fetchHtml, (html, auction) => {
    const place = findPlace(LEILOSUL_PLACES, auction.title);
    if (!place) return [];
    const $ = cheerio.load(html);
    return $("#tabela2 tbody tr")
      .toArray()
      .flatMap((tr) => {
        const cells = $(tr).find("td");
        if (norm(cells.eq(1).text()) !== "macho") return [];
        if (!isCalfAge(cells.eq(3).text())) return [];
        return [
          {
            ...place,
            date: auction.date,
            weight: brNumber(cells.eq(4).text()),
            value: brNumber(cells.eq(5).text()),
          },
        ];
      });
  });
}

// ── LN Leilões Rurais (Aquidauana/MS) ─────────────────────────────────────────

const LN_URL = "https://lnleiloes.com.br/resultados";

/**
 * Só o último leilão vem renderizado na tabela; todos estão no payload do
 * Nuxt: um array plano em que cada propriedade aponta para o índice do valor.
 */
export async function scrapeLnLeiloes(
  fetchHtml: FetchHtml,
): Promise<AuctionQuote[]> {
  const $ = cheerio.load(await fetchHtml(LN_URL));
  const payload: unknown = JSON.parse($("#__NUXT_DATA__").text() || "[]");
  if (!Array.isArray(payload)) {
    throw new Error("lnleiloes: payload inesperado (layout mudou?)");
  }

  const record = (value: unknown): Record<string, unknown> | null =>
    value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  const deref = (obj: Record<string, unknown>, key: string): unknown => {
    const index = obj[key];
    return typeof index === "number" ? payload[index] : undefined;
  };

  const results = payload.flatMap((entry) => {
    const obj = record(entry);
    return obj && "result_pivots" in obj ? [obj] : [];
  });
  if (results.length === 0) {
    throw new Error("lnleiloes: nenhum resultado encontrado (layout mudou?)");
  }

  const rows: CalfAverage[] = [];
  for (const result of results) {
    const date = deref(result, "date");
    const pivots = deref(result, "result_pivots");
    if (typeof date !== "string" || !Array.isArray(pivots)) continue;
    for (const index of pivots) {
      const pivot = record(payload[index]);
      const category = pivot && record(deref(pivot, "animal_category"));
      if (!pivot || !category) continue;
      if (!isMaleCalfClass(String(deref(category, "name")))) continue;
      if (!isCalfAge(String(deref(pivot, "age_months")))) continue;
      rows.push({
        city: "Aquidauana",
        state: "MS",
        date: date.slice(0, 10),
        weight: Number(deref(pivot, "average_weight")),
        value: Number(deref(pivot, "average_value")),
      });
    }
  }
  return toQuotes(rows);
}

// ── Pampa Remates (interior do PR e SC) ───────────────────────────────────────

const PAMPA_URL = "https://pamparemates.com.br/resultados";

export async function scrapePampaRemates(
  fetchHtml: FetchHtml,
): Promise<AuctionQuote[]> {
  // As médias vêm na própria listagem; leilões recentes podem estar sem tabela
  const auctions = await collectPages("pamparemates", async (page) => {
    const $ = cheerio.load(await fetchHtml(`${PAMPA_URL}?page=${page}`));
    return $(".resultados")
      .toArray()
      .flatMap((el) => {
        const date = parseDate($(el).find("h5").first().text());
        const place = $(el)
          .find("h4")
          .first()
          .text()
          .trim()
          .match(/^(.+?)\s*-\s*([A-Z]{2})$/);
        if (!date) return [];
        const calves = $(el)
          .find("tbody tr")
          .toArray()
          .flatMap((tr): CalfAverage[] => {
            const cells = $(tr).find("td");
            if (!place || !isMaleCalfClass(cells.eq(0).text())) return [];
            return [
              {
                city: place[1],
                state: place[2],
                date,
                value: brNumber(cells.eq(1).text()),
                weight: brNumber(cells.eq(2).text()),
              },
            ];
          });
        return [{ date, calves }];
      });
  });
  return toQuotes(auctions.flatMap((a) => a.calves));
}

// ── Gralha Azul Leilões (centro-sul do PR) ────────────────────────────────────

const GRALHA_URL = "https://gralhaazulleiloes.com.br/results";

/** A praça só aparece no título ("LEILAO GADO GERAL CANDOI-PR (08122026)") */
const GRALHA_PLACES: [RegExp, Place][] = [
  "Candói",
  "Guarapuava",
  "Turvo",
  "Pitanga",
  "Bituruna",
  "Ponta Grossa",
  "Pinhão",
  "Prudentópolis",
  "Laranjeiras do Sul",
  "União da Vitória",
  "Irati",
].map((city) => [new RegExp(`\\b${norm(city)}\\b`), { city, state: "PR" }]);

export async function scrapeGralhaAzul(
  fetchHtml: FetchHtml,
): Promise<AuctionQuote[]> {
  const $ = cheerio.load(await fetchHtml(GRALHA_URL));
  const auctions = $("app-results h2")
    .toArray()
    .flatMap((h2) => {
      // (DDMMAAAA) ou (DDMMAA)
      const m = $(h2)
        .text()
        .match(/\((\d{2})(\d{2})(\d{4}|\d{2})\)/);
      if (!m) return [];
      const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      const date = isoDate(year, Number(m[2]), Number(m[1]));
      return date ? [{ h2, date }] : [];
    });
  if (auctions.length === 0) {
    throw new Error("gralhaazul: nenhum leilão encontrado (layout mudou?)");
  }

  const rows = auctions.flatMap(({ h2, date }): CalfAverage[] => {
    const place = findPlace(GRALHA_PLACES, $(h2).text());
    if (!place) return [];
    return $(h2)
      .parent()
      .next()
      .children()
      .toArray()
      .flatMap((card): CalfAverage[] => {
        const texts = $(card)
          .find("p")
          .toArray()
          .map((p) => $(p).text());
        // [categoria, média, peso, média/kg]
        if (texts.length < 3 || !isMaleCalfClass(texts[0])) return [];
        return [
          {
            ...place,
            date,
            value: brNumber(texts[1]),
            weight: brNumber(texts[2]),
          },
        ];
      });
  });
  return toQuotes(rows);
}

// ── Registro ──────────────────────────────────────────────────────────────────

/** Chave = slug da fonte na tabela `sources` */
export const AUCTION_SCRAPERS: Record<
  string,
  (fetchHtml: FetchHtml) => Promise<AuctionQuote[]>
> = {
  correadacosta: scrapeCorreaDaCosta,
  lnleiloes: scrapeLnLeiloes,
  leiloboi: scrapeLeiloboi,
  leilosul: scrapeLeilosul,
  pamparemates: scrapePampaRemates,
  gralhaazul: scrapeGralhaAzul,
};
