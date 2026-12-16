/**
 * Cliente mínimo da Groq. Não chame diretamente: toda chamada passa pela fila
 * global (src/lib/tips-queue.ts), que garante os limites do plano gratuito.
 */

// O modelo é fixo porque os limites abaixo são os dele
export const GROQ_MODEL = "openai/gpt-oss-120b";
export const GROQ_MAX_COMPLETION_TOKENS = 3000;
export const GROQ_TIMEOUT_MS = 60_000;

const MINUTE_WINDOW = 65_000;
const DAY_WINDOW = 24 * 60 * 60_000 + 5 * 60_000;

/**
 * 80% do plano gratuito (10 req/min, 100 req/dia, 8 mil tokens/min, 200 mil
 * tokens/dia — https://console.groq.com/docs/rate-limits), em janelas móveis
 * um pouco maiores que as oficiais.
 */
export const GROQ_LIMITS = [
  { window: MINUTE_WINDOW, requests: 8, tokens: 6_400 },
  { window: DAY_WINDOW, requests: 80, tokens: 160_000 },
];
export const GROQ_LEDGER_WINDOW = DAY_WINDOW;

export interface LedgerEntry {
  at: number;
  tokens: number;
}

/** Quanto esperar até que uma chamada de `tokens` caiba em todos os limites */
export function quotaWaitMs(
  ledger: LedgerEntry[],
  tokens: number,
  now: number,
): number {
  let wait = 0;
  for (const limit of GROQ_LIMITS) {
    if (tokens > limit.tokens) {
      throw new Error(`Pedido de ${tokens} tokens não cabe no plano gratuito`);
    }
    const active = ledger
      .filter((e) => e.at > now - limit.window)
      .sort((a, b) => a.at - b.at);
    let count = active.length;
    let used = active.reduce((sum, e) => sum + e.tokens, 0);
    for (const entry of active) {
      if (count + 1 <= limit.requests && used + tokens <= limit.tokens) break;
      count--;
      used -= entry.tokens;
      wait = Math.max(wait, entry.at + limit.window - now);
    }
  }
  return wait;
}

/** Superestima de propósito: 2 caracteres por token */
export function estimateTokens(prompt: string): number {
  return Math.ceil(prompt.length / 2) + GROQ_MAX_COMPLETION_TOKENS;
}

/** A Groq está indisponível para qualquer pedido: a fila inteira deve parar */
export class GroqUnavailableError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number,
  ) {
    super(message);
  }
}

export interface GroqResult {
  content: string;
  totalTokens: number | null;
  /** Cota diária restante segundo a Groq (inclui outros usos da mesma chave) */
  remainingRequests: number | null;
}

interface GroqResponse {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  usage?: { total_tokens?: number };
}

export async function callGroq(
  system: string,
  user: string,
  schema: { name: string; schema: object },
): Promise<GroqResult> {
  let res: Response;
  try {
    res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.3,
        reasoning_effort: "medium",
        include_reasoning: false,
        max_completion_tokens: GROQ_MAX_COMPLETION_TOKENS,
        response_format: {
          type: "json_schema",
          json_schema: { ...schema, strict: true },
        },
      }),
      signal: AbortSignal.timeout(GROQ_TIMEOUT_MS),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new GroqUnavailableError(`Groq inacessível: ${message}`, 0);
  }

  if (!res.ok) {
    const message = `Groq HTTP ${res.status}`;
    if (res.status === 429) {
      const seconds = Number(res.headers.get("retry-after"));
      throw new GroqUnavailableError(
        message,
        Number.isFinite(seconds) ? seconds * 1000 : 0,
      );
    }
    if (res.status >= 500) throw new GroqUnavailableError(message, 0);
    if ([401, 402, 403, 404].includes(res.status)) {
      // Chave ou conta com problema: não adianta insistir
      throw new GroqUnavailableError(message, 60 * 60_000);
    }
    throw new Error(`${message}: ${(await res.text()).slice(0, 300)}`);
  }

  const data = (await res.json()) as GroqResponse;
  const remaining = res.headers.get("x-ratelimit-remaining-requests");
  return {
    content: data.choices?.[0]?.message?.content ?? "",
    totalTokens: data.usage?.total_tokens ?? null,
    remainingRequests: remaining === null ? null : Number(remaining),
  };
}
