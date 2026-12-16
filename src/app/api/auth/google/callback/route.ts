import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getSession, startUserSession } from "@/lib/auth";
import { linkGoogleAccount, resolveGoogleLogin } from "@/lib/google-account";
import type { GoogleNoticeCode } from "@/lib/google-messages";
import {
  consumeGoogleFlow,
  fetchGoogleProfile,
  type GoogleProfile,
  isGoogleAuthEnabled,
  setPendingGoogleLink,
} from "@/lib/google-oauth";
import { logAction } from "@/lib/moderation";
import { getRequestInfo } from "@/lib/request-info";

const loginNotice = (code: GoogleNoticeCode) => `/login?google=${code}`;
const settingsNotice = (code: GoogleNoticeCode) => `/ajustes?google=${code}`;

async function finishLink(
  userId: number,
  profile: GoogleProfile,
): Promise<string> {
  // A sessão pode ter mudado enquanto o usuário estava no Google
  const session = await getSession();
  if (session?.userId !== userId) return loginNotice("erro");
  if (session.isImpersonating) return settingsNotice("impersonando");

  const result = await linkGoogleAccount(userId, profile);
  if (result === "in_use") return settingsNotice("em-uso");
  if (result === "other_google") return settingsNotice("outra-conta");
  if (result === "linked") {
    await logAction("google_linked", {
      userId,
      details: JSON.stringify({ googleEmail: profile.email }),
      ...(await getRequestInfo()),
    });
  }
  return settingsNotice("vinculado");
}

async function finishLogin(profile: GoogleProfile): Promise<string> {
  const result = await resolveGoogleLogin(profile);

  switch (result.status) {
    case "email_unverified":
      return loginNotice("email-nao-verificado");
    case "inactive":
      return loginNotice("inativa");
    case "other_google":
      return loginNotice("outra-conta");
    case "password_required":
      await setPendingGoogleLink({
        linkToUserId: result.user.id,
        accountEmail: result.user.email,
        googleSub: profile.sub,
        googleEmail: profile.email,
      });
      return loginNotice("confirmar-senha");
  }

  const { user, event } = result;
  const requestInfo = await getRequestInfo();
  if (event === "registered") {
    await logAction("register", {
      userId: user.id,
      details: JSON.stringify({
        name: user.name,
        email: user.email,
        provider: "google",
      }),
      ...requestInfo,
    });
  } else if (event === "activated") {
    await logAction("google_linked", {
      userId: user.id,
      details: JSON.stringify({ googleEmail: profile.email, activated: true }),
      ...requestInfo,
    });
  }

  await startUserSession(user);
  await logAction("login_success", {
    userId: user.id,
    details: JSON.stringify({ provider: "google" }),
    ...requestInfo,
  });
  return "/";
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const flow = await consumeGoogleFlow();
  const linkUserId = flow?.linkUserId ?? null;
  const notice = linkUserId === null ? loginNotice : settingsNotice;

  let destination: string;
  if (!flow || !isGoogleAuthEnabled()) {
    destination = notice("erro");
  } else if (searchParams.get("error") === "access_denied") {
    destination = notice("cancelado");
  } else {
    try {
      const profile = await fetchGoogleProfile(searchParams, flow);
      destination =
        linkUserId === null
          ? await finishLogin(profile)
          : await finishLink(linkUserId, profile);
    } catch (error) {
      console.error("[google-auth] falha no retorno:", error);
      destination = notice("erro");
    }
  }
  redirect(destination);
}
