import { headers } from "next/headers";

/** IP e navegador da requisição atual, para os logs de auditoria. */
export async function getRequestInfo() {
  const reqHeaders = await headers();
  return {
    ipAddress:
      reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      reqHeaders.get("x-real-ip") ??
      undefined,
    userAgent: reqHeaders.get("user-agent") ?? undefined,
  };
}
