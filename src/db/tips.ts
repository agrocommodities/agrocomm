import "dotenv/config";
import { drizzle } from "drizzle-orm/libsql";
import { enqueueTips, runQueueStep } from "../lib/tips-queue";

// Espera maior que esta fica para o servidor, que retoma a fila sozinho
const MAX_WAIT_MS = 3 * 60_000;

async function main() {
  if (!process.env.GROQ_TOKEN) {
    console.error("[dicas] Configure GROQ_TOKEN no .env.");
    process.exitCode = 1;
    return;
  }
  const db = drizzle(process.env.DB_FILE_NAME!);
  await enqueueTips(db);

  while (true) {
    const step = await runQueueStep(db);
    if (step.status === "idle") break;
    if (step.status === "processed") {
      console.log(`[dicas] ${step.commodityId}: ${step.result}`);
      continue;
    }
    const seconds = Math.ceil(step.waitMs / 1000);
    if (step.waitMs > MAX_WAIT_MS) {
      console.log(
        `[dicas] Fila adiada por ${seconds}s (${step.reason}). O servidor retoma sozinho.`,
      );
      break;
    }
    console.log(`[dicas] Aguardando ${seconds}s (${step.reason})…`);
    await new Promise((resolve) => setTimeout(resolve, step.waitMs));
  }
}

main();
