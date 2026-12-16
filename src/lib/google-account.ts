import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { oauthAccounts, users } from "@/db/schema";
import type { GoogleProfile } from "@/lib/google-oauth";
import { NO_PASSWORD } from "@/lib/password";

const PROVIDER = "google";

type User = typeof users.$inferSelect;

type GoogleLoginResult =
  | { status: "ok"; user: User; event: "login" | "registered" | "activated" }
  /** Já existe conta com este e-mail: exige a senha antes de vincular */
  | { status: "password_required"; user: User }
  | { status: "email_unverified" | "inactive" | "other_google" };

export async function getGoogleAccount(userId: number) {
  const [account] = await db
    .select({
      sub: oauthAccounts.providerAccountId,
      email: oauthAccounts.email,
    })
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.userId, userId),
        eq(oauthAccounts.provider, PROVIDER),
      ),
    )
    .limit(1);
  return account ?? null;
}

async function findUserByGoogleSub(sub: string): Promise<User | null> {
  const [row] = await db
    .select({ user: users })
    .from(oauthAccounts)
    .innerJoin(users, eq(oauthAccounts.userId, users.id))
    .where(
      and(
        eq(oauthAccounts.provider, PROVIDER),
        eq(oauthAccounts.providerAccountId, sub),
      ),
    )
    .limit(1);
  return row?.user ?? null;
}

/** Encontra, ativa ou cria a conta correspondente ao perfil do Google. */
export async function resolveGoogleLogin(
  profile: GoogleProfile,
): Promise<GoogleLoginResult> {
  // O vínculo é pelo `sub`, que nunca muda; o e-mail pode mudar dos dois lados
  const linked = await findUserByGoogleSub(profile.sub);
  if (linked) {
    if (!linked.emailVerified) return { status: "inactive" };
    return { status: "ok", user: linked, event: "login" };
  }

  if (!profile.emailVerified) return { status: "email_unverified" };

  const link = {
    provider: PROVIDER,
    providerAccountId: profile.sub,
    email: profile.email,
  };

  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.email, profile.email))
    .limit(1);

  if (!existing) {
    const user = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          name: profile.name,
          email: profile.email,
          passwordHash: NO_PASSWORD,
          emailVerified: 1,
        })
        .returning();
      await tx.insert(oauthAccounts).values({ ...link, userId: created.id });
      return created;
    });
    return { status: "ok", user, event: "registered" };
  }

  if (await getGoogleAccount(existing.id)) return { status: "other_google" };

  // Não vincula sozinho: o e-mail de uma conta ativa pode ter sido trocado em
  // /ajustes sem confirmação, e o dono do Google cairia na conta de outra pessoa
  if (existing.emailVerified) {
    return { status: "password_required", user: existing };
  }

  if (!profile.emailAuthoritative) return { status: "inactive" };

  // Cadastro nunca confirmado: quem o criou pode não ser o dono do e-mail,
  // então a senha escolhida lá é descartada
  const user = await db.transaction(async (tx) => {
    const [activated] = await tx
      .update(users)
      .set({ emailVerified: 1, passwordHash: NO_PASSWORD })
      .where(eq(users.id, existing.id))
      .returning();
    await tx.insert(oauthAccounts).values({ ...link, userId: existing.id });
    return activated;
  });
  return { status: "ok", user, event: "activated" };
}

/** Vincula o Google a uma conta cujo dono já está autenticado. */
export async function linkGoogleAccount(
  userId: number,
  google: { sub: string; email: string },
): Promise<"linked" | "already_linked" | "in_use" | "other_google"> {
  const owner = await findUserByGoogleSub(google.sub);
  if (owner) return owner.id === userId ? "already_linked" : "in_use";
  if (await getGoogleAccount(userId)) return "other_google";

  await db.insert(oauthAccounts).values({
    userId,
    provider: PROVIDER,
    providerAccountId: google.sub,
    email: google.email,
  });
  return "linked";
}

export async function unlinkGoogleAccount(userId: number) {
  await db
    .delete(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.userId, userId),
        eq(oauthAccounts.provider, PROVIDER),
      ),
    );
}
