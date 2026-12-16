"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getGoogleAccount, unlinkGoogleAccount } from "@/lib/google-account";
import { logAction } from "@/lib/moderation";
import { hasPassword } from "@/lib/password";
import { getRequestInfo } from "@/lib/request-info";

export async function unlinkGoogleAction(): Promise<{ error?: string }> {
  const session = await getSession();
  if (!session) return { error: "Não autenticado." };
  if (session.isImpersonating) {
    return {
      error: "Não é possível desvincular enquanto acessa como outro usuário.",
    };
  }

  const [user] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  if (!user) return { error: "Usuário não encontrado." };
  if (!hasPassword(user.passwordHash)) {
    return {
      error: "Defina uma senha antes de desvincular, para não perder o acesso.",
    };
  }

  const account = await getGoogleAccount(session.userId);
  if (account) {
    await unlinkGoogleAccount(session.userId);
    await logAction("google_unlinked", {
      userId: session.userId,
      details: JSON.stringify({ googleEmail: account.email }),
      ...(await getRequestInfo()),
    });
  }
  revalidatePath("/ajustes");
  return {};
}
