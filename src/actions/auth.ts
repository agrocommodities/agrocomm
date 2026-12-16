"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { validateTurnstileToken } from "next-turnstile";
import { db } from "@/db";
import { users, emailVerificationTokens } from "@/db/schema";
import {
  setSessionCookie,
  signSession,
  startUserSession,
  SUPER_ADMIN_EMAIL,
} from "@/lib/auth";
import { normalizeDocument, validateDocument } from "@/lib/document";
import { getLockedRoleName, getSelfAssignableRoles } from "@/lib/roles";
import { linkGoogleAccount } from "@/lib/google-account";
import {
  clearPendingGoogleLink,
  getPendingGoogleLink,
} from "@/lib/google-oauth";
import { hashPassword, hasPassword, verifyPassword } from "@/lib/password";
import { getRequestInfo } from "@/lib/request-info";
import { logAction } from "@/lib/moderation";
import { sendEmailVerificationEmail } from "@/lib/email";

type AuthState =
  | { error: string; fields?: Record<string, string> }
  | { success: true }
  | { pendingVerification: true; email: string }
  | null;
type ProfileState = { error?: string; success?: boolean } | null;

/** Conclui o vínculo iniciado pelo botão do Google, agora com a senha provada. */
async function completePendingGoogleLink(userId: number) {
  const pending = await getPendingGoogleLink();
  if (!pending) return;
  await clearPendingGoogleLink();
  if (pending.linkToUserId !== userId) return;

  const result = await linkGoogleAccount(userId, {
    sub: pending.googleSub,
    email: pending.googleEmail,
  });
  if (result === "linked") {
    await logAction("google_linked", {
      userId,
      details: JSON.stringify({ googleEmail: pending.googleEmail }),
      ...(await getRequestInfo()),
    });
  }
}

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fields = { email };

  if (!email || !password)
    return { error: "Preencha todos os campos.", fields };

  const { ipAddress, userAgent } = await getRequestInfo();

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    await logAction("login_failed", {
      details: JSON.stringify({ email }),
      ipAddress,
      userAgent,
    });
    return { error: "E-mail ou senha inválidos.", fields };
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    await logAction("login_failed", {
      userId: user.id,
      details: JSON.stringify({ email }),
      ipAddress,
      userAgent,
    });
    return { error: "E-mail ou senha inválidos.", fields };
  }

  if (!user.emailVerified) {
    return {
      error:
        "Sua conta ainda não foi ativada. Verifique seu e-mail para ativar a conta.",
      fields,
    };
  }

  await startUserSession(user);
  await logAction("login_success", { userId: user.id, ipAddress, userAgent });
  try {
    await completePendingGoogleLink(user.id);
  } catch (error) {
    // O login já valeu; o vínculo pode ser refeito em /ajustes
    console.error("[google-auth] falha ao vincular após o login:", error);
  }
  return { success: true };
}

export async function registerAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const fields = { name, email };

  if (!name || !email || !password)
    return { error: "Preencha todos os campos.", fields };

  if (process.env.NODE_ENV !== "development") {
    const turnstileToken = formData.get("cf-turnstile-response");
    if (!turnstileToken || typeof turnstileToken !== "string") {
      return {
        error: "Verificação de segurança ausente. Tente novamente.",
        fields,
      };
    }
    const turnstileResult = await validateTurnstileToken({
      token: turnstileToken,
      secretKey: process.env.TURNSTILE_SECRET_KEY!,
    });
    if (!turnstileResult.success) {
      return {
        error: "Falha na verificação de segurança. Tente novamente.",
        fields,
      };
    }
  }

  if (password.length < 8)
    return { error: "A senha deve ter no mínimo 8 caracteres.", fields };
  if (password !== confirm)
    return { error: "As senhas não coincidem.", fields };

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing) return { error: "Este e-mail já está cadastrado.", fields };

  const passwordHash = await hashPassword(password);
  const [newUser] = await db
    .insert(users)
    .values({ name, email, passwordHash })
    .returning({ id: users.id });

  // Generate email verification token (24h expiry)
  const verificationToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await db.insert(emailVerificationTokens).values({
    userId: newUser.id,
    token: verificationToken,
    expiresAt,
  });

  try {
    await sendEmailVerificationEmail(email, name, verificationToken);
  } catch {
    // Email sending failed but account was created
  }

  await logAction("register", {
    userId: newUser.id,
    details: JSON.stringify({ name, email }),
  });
  return { pendingVerification: true, email };
}

export async function logoutAction() {
  const { getSession } = await import("@/lib/auth");
  const session = await getSession();
  if (session) await logAction("logout", { userId: session.userId });
  const cookieStore = await cookies();
  cookieStore.delete("session");
}

export async function updateProfileAction(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const { getSession } = await import("@/lib/auth");
  const session = await getSession();
  if (!session) return { error: "Não autenticado." };

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!name || !email) return { error: "Nome e e-mail são obrigatórios." };

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  if (!user) return { error: "Usuário não encontrado." };

  const avatarUrl = user.avatarUrl ?? null;

  if (email !== user.email) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing) return { error: "Este e-mail já está cadastrado." };
  }

  const updates: {
    name: string;
    email: string;
    passwordHash?: string;
    document?: string | null;
    countryId?: number | null;
    geoStateId?: number | null;
    geoCityId?: number | null;
  } = {
    name,
    email,
  };

  // Optional CPF/CNPJ; left untouched when the form doesn't send it
  const documentRaw = formData.get("document");
  if (documentRaw !== null) {
    const status = validateDocument(String(documentRaw));
    if (status.state === "incomplete" || status.state === "invalid") {
      return { error: `${status.type} inválido. Corrija ou deixe em branco.` };
    }
    updates.document = normalizeDocument(String(documentRaw)) || null;
  }

  // Address fields
  const countryIdRaw = formData.get("countryId");
  const geoStateIdRaw = formData.get("geoStateId");
  const geoCityIdRaw = formData.get("geoCityId");
  updates.countryId = countryIdRaw ? Number(countryIdRaw) : null;
  updates.geoStateId = geoStateIdRaw ? Number(geoStateIdRaw) : null;
  updates.geoCityId = geoCityIdRaw ? Number(geoCityIdRaw) : null;

  if (newPassword) {
    // Contas criadas pelo Google ainda não têm senha atual para conferir
    if (hasPassword(user.passwordHash)) {
      if (!currentPassword)
        return { error: "Informe a senha atual para alterá-la." };
      const valid = await verifyPassword(user.passwordHash, currentPassword);
      if (!valid) return { error: "Senha atual incorreta." };
    }
    if (newPassword.length < 8)
      return { error: "A nova senha deve ter no mínimo 8 caracteres." };
    if (newPassword !== confirmPassword)
      return { error: "As novas senhas não coincidem." };
    updates.passwordHash = await hashPassword(newPassword);
  }

  await db.update(users).set(updates).where(eq(users.id, session.userId));

  const token = await signSession({
    userId: session.userId,
    email,
    name,
    role: user.role,
    roleId: user.roleId,
    avatarUrl,
  });
  await setSessionCookie(token);
  if (updates.passwordHash) revalidatePath("/ajustes");

  return { success: true };
}

/** Lets users change their own role, except to or from privileged ones. */
export async function updateOwnRoleAction(
  roleId: number | null,
): Promise<{ error?: string; success?: boolean }> {
  const { getSession } = await import("@/lib/auth");
  const session = await getSession();
  if (!session) return { error: "Não autenticado." };

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  if (!user) return { error: "Usuário não encontrado." };

  if (
    user.email === SUPER_ADMIN_EMAIL ||
    (await getLockedRoleName(user.roleId))
  ) {
    return { error: "Seu cargo só pode ser alterado por um administrador." };
  }

  let roleSlug = "user";
  if (roleId !== null) {
    const assignable = await getSelfAssignableRoles();
    const role = assignable.find((r) => r.id === roleId);
    if (!role) return { error: "Este cargo não está disponível." };
    roleSlug = role.slug;
  }

  await db
    .update(users)
    .set({ roleId, role: roleSlug })
    .where(eq(users.id, user.id));

  const token = await signSession({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: roleSlug,
    roleId,
    avatarUrl: user.avatarUrl ?? null,
  });
  await setSessionCookie(token);

  await logAction("role_self_changed", {
    userId: user.id,
    details: JSON.stringify({ from: user.role, to: roleSlug }),
  });

  return { success: true };
}

export type AvatarState = {
  error?: string;
  success?: boolean;
  avatarUrl?: string | null;
} | null;

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 2 * 1024 * 1024; // 2 MB

export async function uploadAvatarAction(
  _prev: AvatarState,
  formData: FormData,
): Promise<AvatarState> {
  const { getSession } = await import("@/lib/auth");
  const session = await getSession();
  if (!session) return { error: "Não autenticado." };

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0)
    return { error: "Selecione uma imagem." };

  if (!ALLOWED_TYPES.includes(file.type))
    return { error: "Formato inválido. Use JPG, PNG ou WebP." };

  if (file.size > MAX_SIZE)
    return { error: "Imagem muito grande. Máximo 2 MB." };

  const ext = file.name.split(".").pop() ?? "jpg";
  const filename = `${randomUUID()}.${ext}`;
  const dir = join(
    process.cwd(),
    "public",
    "images",
    "avatars",
    String(session.userId),
  );

  try {
    await mkdir(dir, { recursive: true });
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(join(dir, filename), buffer);
  } catch {
    return { error: "Erro ao salvar imagem. Tente novamente." };
  }

  const avatarUrl = `/images/avatars/${session.userId}/${filename}`;

  // Remove old avatar file if exists
  if (session.avatarUrl) {
    const oldPath = join(process.cwd(), "public", session.avatarUrl);
    await rm(oldPath, { force: true }).catch(() => {});
  }

  await db.update(users).set({ avatarUrl }).where(eq(users.id, session.userId));

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  if (!user) return { error: "Usuário não encontrado." };

  const token = await signSession({
    userId: session.userId,
    email: user.email,
    name: user.name,
    role: user.role,
    roleId: user.roleId,
    avatarUrl,
  });
  await setSessionCookie(token);

  return { success: true, avatarUrl };
}

export async function resetAvatarAction(): Promise<AvatarState> {
  const { getSession } = await import("@/lib/auth");
  const session = await getSession();
  if (!session) return { error: "Não autenticado." };

  // Remove avatar directory
  if (session.avatarUrl) {
    const dir = join(
      process.cwd(),
      "public",
      "images",
      "avatars",
      String(session.userId),
    );
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }

  await db
    .update(users)
    .set({ avatarUrl: null })
    .where(eq(users.id, session.userId));

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  if (!user) return { error: "Usuário não encontrado." };

  const token = await signSession({
    userId: session.userId,
    email: user.email,
    name: user.name,
    role: user.role,
    roleId: user.roleId,
    avatarUrl: null,
  });
  await setSessionCookie(token);

  return { success: true, avatarUrl: null };
}
