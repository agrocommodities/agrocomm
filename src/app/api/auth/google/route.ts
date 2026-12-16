import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { isGoogleAuthEnabled, startGoogleFlow } from "@/lib/google-oauth";

export async function GET(request: NextRequest) {
  const linking = request.nextUrl.searchParams.get("intent") === "link";
  const session = await getSession();

  if (linking && !session) redirect("/login");
  if (!linking && session) redirect("/");

  const returnPath = linking ? "/ajustes" : "/login";
  if (!isGoogleAuthEnabled()) redirect(`${returnPath}?google=indisponivel`);
  if (linking && session?.isImpersonating) {
    redirect("/ajustes?google=impersonando");
  }

  let url: string;
  try {
    url = await startGoogleFlow(linking && session ? session.userId : null);
  } catch (error) {
    console.error("[google-auth] falha ao iniciar:", error);
    url = `${returnPath}?google=indisponivel`;
  }
  redirect(url);
}
