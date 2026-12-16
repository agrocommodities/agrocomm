import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, lt, lte, ne } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { aiTipJobs, aiTips, groqQueueState, groqRequests } from "../db/schema";
import {
  buildPrompt,
  loadSeries,
  parseTip,
  saveTip,
  TIP_SCHEMA,
} from "./ai-tips";
import {
  callGroq,
  estimateTokens,
  GROQ_LEDGER_WINDOW,
  GROQ_LIMITS,
  GROQ_MODEL,
  GROQ_TIMEOUT_MS,
  GroqUnavailableError,
  quotaWaitMs,
} from "./groq";
import { computeIndicators } from "./price-series";
import { brazilToday, TIP_COMMODITIES } from "./tip-commodities";

/**
 * Fila global das chamadas à Groq. O estado fica todo no banco, então vale para
 * qualquer processo (servidor, scraper, CLI) e sobrevive a reinícios:
 *
 * - lease: só um processo executa um passo por vez;
 * - livro-caixa (groq_requests): tokens são reservados antes da chamada, e a
 *   chamada só sai se couber em todos os limites do plano gratuito;
 * - atraso: 429 ou falha pausam a fila inteira e dobram o intervalo entre
 *   chamadas; cota diária esgotada adia os jobs até haver folga.
 */

type Db<T extends Record<string, unknown>> = LibSQLDatabase<T>;

const MINUTE = 60_000;
const BASE_INTERVAL_MS = 8_000;
const MAX_SLOW_LEVEL = 6;
const MAX_PAUSE_MS = 6 * 60 * MINUTE;
const MAX_ATTEMPTS = 3;
const LEASE_MS = GROQ_TIMEOUT_MS + MINUTE;
/** Acima deste uso da cota diária, a fila passa a poupar */
const ECONOMY_RATIO = 0.6;
const ECONOMY_INTERVAL_MS = 2 * MINUTE;

export type QueueStep =
  | { status: "idle" }
  | { status: "processed"; commodityId: string; result: string }
  | { status: "waiting"; waitMs: number; reason: string };

/** Enfileira todas as commodities. Jobs já na fila mantêm o atraso que tinham. */
export async function enqueueTips<T extends Record<string, unknown>>(
  db: Db<T>,
): Promise<void> {
  const now = Date.now();
  const doneToday = new Set(
    (
      await db
        .select({ id: aiTips.commodityId })
        .from(aiTips)
        .where(eq(aiTips.tipDate, brazilToday()))
    ).map((row) => row.id),
  );

  for (const commodity of TIP_COMMODITIES) {
    const job = {
      status: "queued",
      // Quem ainda não tem dica hoje passa na frente de quem só vai atualizar
      priority: doneToday.has(commodity.id) ? 1 : 0,
      attempts: 0,
      runAfter: now,
      lastError: null,
      updatedAt: now,
    };
    await db
      .insert(aiTipJobs)
      .values({ commodityId: commodity.id, ...job })
      .onConflictDoUpdate({
        target: aiTipJobs.commodityId,
        set: job,
        setWhere: ne(aiTipJobs.status, "queued"),
      });
  }
}

async function acquireLease<T extends Record<string, unknown>>(
  db: Db<T>,
  owner: string,
): Promise<boolean> {
  const now = Date.now();
  // UPDATE condicional: atômico no SQLite, mesmo entre processos
  const rows = await db
    .update(groqQueueState)
    .set({ leaseOwner: owner, leaseUntil: now + LEASE_MS })
    .where(and(eq(groqQueueState.id, 1), lt(groqQueueState.leaseUntil, now)))
    .returning({ id: groqQueueState.id });
  return rows.length > 0;
}

async function finishJob<T extends Record<string, unknown>>(
  db: Db<T>,
  commodityId: string,
  status: "done" | "failed",
  lastError: string | null,
): Promise<void> {
  await db
    .update(aiTipJobs)
    .set({ status, lastError, updatedAt: Date.now() })
    .where(eq(aiTipJobs.commodityId, commodityId));
}

async function pauseQueue<T extends Record<string, unknown>>(
  db: Db<T>,
  ms: number,
  reason: string,
  slowLevel: number,
): Promise<void> {
  await db
    .update(groqQueueState)
    .set({
      pausedUntil: Date.now() + Math.min(ms, MAX_PAUSE_MS),
      pauseReason: reason,
      slowLevel: Math.min(slowLevel, MAX_SLOW_LEVEL),
    })
    .where(eq(groqQueueState.id, 1));
}

/** Executa no máximo um job e no máximo uma chamada à Groq. Nunca dorme. */
export async function runQueueStep<T extends Record<string, unknown>>(
  db: Db<T>,
): Promise<QueueStep> {
  if (!process.env.GROQ_TOKEN) return { status: "idle" };

  const [next] = await db
    .select({ runAfter: aiTipJobs.runAfter })
    .from(aiTipJobs)
    .where(eq(aiTipJobs.status, "queued"))
    .orderBy(asc(aiTipJobs.runAfter))
    .limit(1);
  if (!next) return { status: "idle" };
  if (next.runAfter > Date.now()) {
    return {
      status: "waiting",
      waitMs: next.runAfter - Date.now(),
      reason: "nova tentativa agendada",
    };
  }

  await db.insert(groqQueueState).values({ id: 1 }).onConflictDoNothing();
  const owner = randomUUID();
  if (!(await acquireLease(db, owner))) {
    return {
      status: "waiting",
      waitMs: 5_000,
      reason: "outro processo está usando a fila",
    };
  }
  try {
    return await runLeasedStep(db);
  } finally {
    await db
      .update(groqQueueState)
      .set({ leaseOwner: null, leaseUntil: 0 })
      .where(
        and(eq(groqQueueState.id, 1), eq(groqQueueState.leaseOwner, owner)),
      );
  }
}

async function runLeasedStep<T extends Record<string, unknown>>(
  db: Db<T>,
): Promise<QueueStep> {
  const now = Date.now();
  const [state] = await db
    .select()
    .from(groqQueueState)
    .where(eq(groqQueueState.id, 1));
  if (state.pausedUntil > now) {
    return {
      status: "waiting",
      waitMs: state.pausedUntil - now,
      reason: state.pauseReason ?? "fila pausada",
    };
  }

  // Lido já com o lease: outro processo pode ter concluído o job
  const [job] = await db
    .select()
    .from(aiTipJobs)
    .where(and(eq(aiTipJobs.status, "queued"), lte(aiTipJobs.runAfter, now)))
    .orderBy(asc(aiTipJobs.priority), asc(aiTipJobs.updatedAt))
    .limit(1);
  if (!job) return { status: "idle" };
  const { commodityId } = job;
  const processed = (result: string): QueueStep => ({
    status: "processed",
    commodityId,
    result,
  });

  const commodity = TIP_COMMODITIES.find((c) => c.id === commodityId);
  if (!commodity) {
    await finishJob(db, commodityId, "failed", "Commodity desconhecida");
    return processed("commodity desconhecida");
  }
  const series = await loadSeries(db, commodity);
  if (!series) {
    await finishJob(db, commodityId, "done", null);
    return processed("dados insuficientes, sem chamada à IA");
  }

  const today = brazilToday();
  const indicators = computeIndicators(series);
  const [existing] = await db
    .select({ lastQuoteDate: aiTips.lastQuoteDate })
    .from(aiTips)
    .where(and(eq(aiTips.commodityId, commodityId), eq(aiTips.tipDate, today)))
    .limit(1);
  if (existing && existing.lastQuoteDate >= indicators.lastQuoteDate) {
    await finishJob(db, commodityId, "done", null);
    return processed("já atualizada, sem chamada à IA");
  }

  const prompt = buildPrompt(commodity, series, indicators, today);
  const tokens = estimateTokens(
    prompt.system + prompt.user + JSON.stringify(TIP_SCHEMA),
  );

  const ledger = await db
    .select({ at: groqRequests.at, tokens: groqRequests.tokens })
    .from(groqRequests)
    .where(gt(groqRequests.at, now - GROQ_LEDGER_WINDOW));
  const daily = GROQ_LIMITS[GROQ_LIMITS.length - 1];
  const used = ledger.reduce((sum, e) => sum + e.tokens, 0);
  const economy =
    used > daily.tokens * ECONOMY_RATIO ||
    ledger.length > daily.requests * ECONOMY_RATIO;
  const interval =
    (economy ? ECONOMY_INTERVAL_MS : BASE_INTERVAL_MS) * 2 ** state.slowLevel;
  const lastCall = Math.max(0, ...ledger.map((e) => e.at));
  const waitMs = Math.max(
    quotaWaitMs(ledger, tokens, now),
    lastCall + interval - now,
  );
  if (waitMs > 0) {
    return { status: "waiting", waitMs, reason: "limite do plano gratuito" };
  }

  // Reserva antes de chamar: se o processo cair no meio, a cota já foi contada
  const [reservation] = await db
    .insert(groqRequests)
    .values({ at: now, tokens })
    .returning({ id: groqRequests.id });
  const settle = (actual: number | null) =>
    db
      .update(groqRequests)
      .set({ at: Date.now(), tokens: actual ?? tokens })
      .where(eq(groqRequests.id, reservation.id));

  try {
    const result = await callGroq(prompt.system, prompt.user, TIP_SCHEMA);
    await settle(result.totalTokens);

    if (result.remainingRequests !== null && result.remainingRequests <= 5) {
      // Outro uso da mesma chave está consumindo a cota
      await pauseQueue(
        db,
        MAX_PAUSE_MS,
        "cota diária da chave quase esgotada",
        state.slowLevel,
      );
    } else if (state.slowLevel > 0) {
      await db
        .update(groqQueueState)
        .set({ slowLevel: state.slowLevel - 1 })
        .where(eq(groqQueueState.id, 1));
    }

    const tip = parseTip(result.content, today, indicators.observations);
    await saveTip(db, commodity, today, tip, indicators, GROQ_MODEL);
    await finishJob(db, commodityId, "done", null);
    return processed(`${tip.action} (confiança ${tip.confidence})`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    if (err instanceof GroqUnavailableError) {
      await settle(null);
      const backoff = MINUTE * 2 ** state.slowLevel;
      await pauseQueue(
        db,
        Math.max(err.retryAfterMs + 5_000, backoff),
        message,
        state.slowLevel + 1,
      );
      await db
        .update(aiTipJobs)
        .set({ lastError: message, updatedAt: Date.now() })
        .where(eq(aiTipJobs.commodityId, commodityId));
      return processed(`adiada: ${message}`);
    }

    // Resposta inválida: só este job espera, e cada nova tentativa espera mais
    const attempts = job.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await finishJob(db, commodityId, "failed", message);
      return processed(`falhou: ${message}`);
    }
    await db
      .update(aiTipJobs)
      .set({
        attempts,
        lastError: message,
        runAfter: Date.now() + 5 * MINUTE * 4 ** (attempts - 1),
        updatedAt: Date.now(),
      })
      .where(eq(aiTipJobs.commodityId, commodityId));
    return processed(`nova tentativa agendada: ${message}`);
  }
}

/** Remove do livro-caixa o que já saiu de todas as janelas */
async function pruneLedger<T extends Record<string, unknown>>(
  db: Db<T>,
): Promise<void> {
  await db
    .delete(groqRequests)
    .where(lt(groqRequests.at, Date.now() - 2 * GROQ_LEDGER_WINDOW));
}

/** Mantém a fila andando dentro do servidor, inclusive depois de um adiamento */
export function startTipsWorker<T extends Record<string, unknown>>(
  db: Db<T>,
): void {
  if (!process.env.GROQ_TOKEN) {
    console.warn("[dicas] GROQ_TOKEN ausente: dicas com IA desativadas.");
    return;
  }
  const tick = async () => {
    let delay = MINUTE;
    try {
      const step = await runQueueStep(db);
      if (step.status === "processed") {
        console.log(`[dicas] ${step.commodityId}: ${step.result}`);
        delay = 1_000;
      } else if (step.status === "waiting") {
        delay = Math.min(Math.max(step.waitMs, 1_000), MINUTE);
      } else {
        await pruneLedger(db);
      }
    } catch (err) {
      console.error("[dicas] Erro na fila:", err);
    }
    setTimeout(tick, delay);
  };
  setTimeout(tick, 10_000);
}
