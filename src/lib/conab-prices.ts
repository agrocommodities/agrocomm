import { STATE_AVERAGE_CITY } from "./quote-products";

/**
 * Preços agropecuários da Conab — arquivo aberto com a média semanal por UF
 * (https://portaldeinformacoes.conab.gov.br/download-arquivos.html).
 *
 * O arquivo traz cerca de 12 meses e é lido inteiro a cada coleta: assim o
 * histórico se completa sozinho e as revisões da Conab são absorvidas. O
 * recorte por município existe, mas sem leite ao produtor atualizado.
 *
 * Usado por src/lib/scraper.ts (admin) e src/db/scrape.ts (timer).
 */

const CONAB_WEEKLY_URL =
  "https://portaldeinformacoes.conab.gov.br/downloads/arquivos/PrecosSemanalUF.txt";
/** São ~17 MB: precisa de mais tempo que uma página comum */
const TIMEOUT_MS = 180_000;

interface ConabProduct {
  productSlug: string;
  /** Faixa plausível; descarta erros de digitação na fonte */
  minPrice: number;
  maxPrice: number;
}

/** id_produto da Conab → produto do site */
const CONAB_PRODUCTS: Record<string, ConabProduct> = {
  // Leite de vaca in natura, R$/litro
  "6542": { productSlug: "leite", minPrice: 0.5, maxPrice: 15 },
};

const REQUIRED_COLUMNS = [
  "id_produto",
  "uf",
  "data_inicial_final_semana",
  "dsc_nivel_comercializacao",
  "valor_produto_kg",
] as const;

type Column = (typeof REQUIRED_COLUMNS)[number];

export interface ConabQuote {
  productSlug: string;
  city: string;
  state: string;
  price: number;
  /** Último dia da semana pesquisada */
  date: string;
}

function parseHeader(line: string): Record<Column, number> {
  const names = line.split(";").map((name) => name.trim());
  const index = {} as Record<Column, number>;
  for (const column of REQUIRED_COLUMNS) {
    index[column] = names.indexOf(column);
    if (index[column] < 0) {
      throw new Error(`conab: coluna "${column}" ausente no arquivo`);
    }
  }
  return index;
}

/** "30-11-2026 - 04-12-2026" → "2026-12-04" */
function parseWeekEnd(text: string): string | undefined {
  const m = text.match(/(\d{2})-(\d{2})-(\d{4})\s*$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
}

function parseRow(
  line: string,
  index: Record<Column, number>,
): ConabQuote | undefined {
  const cells = line.split(";");
  const cell = (column: Column) => (cells[index[column]] ?? "").trim();

  const product = CONAB_PRODUCTS[cell("id_produto")];
  // O mesmo produto pode ter preço de atacado e varejo
  if (!product || !cell("dsc_nivel_comercializacao").includes("RECEBIDO")) {
    return undefined;
  }
  const date = parseWeekEnd(cell("data_inicial_final_semana"));
  const price = Number(cell("valor_produto_kg").replace(",", "."));
  if (!date || !(price >= product.minPrice && price <= product.maxPrice)) {
    return undefined;
  }
  return {
    productSlug: product.productSlug,
    city: STATE_AVERAGE_CITY.name,
    state: cell("uf"),
    price,
    date,
  };
}

export async function scrapeConab(): Promise<ConabQuote[]> {
  const res = await fetch(CONAB_WEEKLY_URL, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} ao buscar ${CONAB_WEEKLY_URL}`);
  }

  // Lê em partes para não manter o arquivo inteiro na memória da VPS
  const results: ConabQuote[] = [];
  const decoder = new TextDecoder();
  let index: Record<Column, number> | undefined;
  let pending = "";
  const readLine = (line: string) => {
    if (!index) {
      index = parseHeader(line);
      return;
    }
    const quote = parseRow(line, index);
    if (quote) results.push(quote);
  };
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (pending + decoder.decode(value, { stream: true })).split(
      "\n",
    );
    pending = lines.pop() ?? "";
    for (const line of lines) readLine(line);
  }
  if (pending.trim()) readLine(pending);

  if (results.length === 0) {
    throw new Error("conab: nenhuma cotação encontrada; o arquivo mudou?");
  }
  // Em ordem de data: a variação é calculada contra a semana anterior já gravada
  return results.sort((a, b) => a.date.localeCompare(b.date));
}
