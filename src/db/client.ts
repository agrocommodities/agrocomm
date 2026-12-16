import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

/**
 * Servidor, scraper, boletins e CLIs gravam no mesmo arquivo. Sem esta espera,
 * quem encontra o banco ocupado falha na hora com SQLITE_BUSY.
 */
const BUSY_TIMEOUT_MS = 10_000;

/** Toda conexão com o banco da aplicação deve sair daqui */
export function createDb() {
  const client = createClient({ url: process.env.DB_FILE_NAME! });
  const setBusyTimeout = () =>
    client.execute(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);

  // O cliente de arquivo executa de forma síncrona: já vale na próxima query
  void setBusyTimeout();

  // transaction() entrega a conexão atual à transação e abre outra para o
  // restante, que nasce sem a configuração
  const transaction = client.transaction.bind(client);
  client.transaction = async (mode?: "write" | "read" | "deferred") => {
    const tx = await transaction(mode ?? "write");
    await setBusyTimeout();
    return tx;
  };

  return drizzle(client);
}
