import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

const WHATSAPP_BULLETINS_KEY = "whatsapp_bulletins_enabled";

/**
 * Chave geral dos boletins e cotações por WhatsApp. Sem registro = ligado.
 * Não afeta o código de verificação de telefone (OTP).
 */
export async function isWhatsAppBulletinsEnabled(): Promise<boolean> {
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, WHATSAPP_BULLETINS_KEY))
    .limit(1);
  return row?.value !== "0";
}

export async function setWhatsAppBulletinsEnabled(
  enabled: boolean,
): Promise<void> {
  const value = enabled ? "1" : "0";
  const updatedAt = new Date().toISOString();
  await db
    .insert(appSettings)
    .values({ key: WHATSAPP_BULLETINS_KEY, value, updatedAt })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value, updatedAt },
    });
}
