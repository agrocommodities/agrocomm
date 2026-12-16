import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import * as oidc from "openid-client";

const ISSUER = new URL("https://accounts.google.com");
const CALLBACK_PATH = "/api/auth/google/callback";
const FLOW_COOKIE = "google_flow";
const PENDING_LINK_COOKIE = "google_pending_link";
const COOKIE_TTL_SECONDS = 60 * 10;

// Chave diferente da sessão: estes tokens nunca podem valer como cookie "session"
const SECRET = new TextEncoder().encode(
  `google-oauth:${process.env.JWT_SECRET ?? "dev-secret-change-in-production"}`,
);

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  /**
   * O Google só garante quem é o dono atual do e-mail em contas @gmail.com e
   * Workspace; nos demais, o endereço foi verificado apenas no cadastro.
   */
  emailAuthoritative: boolean;
  name: string;
}

type GoogleFlow = {
  state: string;
  nonce: string;
  codeVerifier: string;
  /** Preenchido quando o fluxo vincula o Google a uma conta já logada */
  linkUserId: number | null;
};

export type PendingGoogleLink = {
  linkToUserId: number;
  accountEmail: string;
  googleSub: string;
  googleEmail: string;
};

export function isGoogleAuthEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}

/** Precisa ser idêntica à URI cadastrada no Google Cloud Console. */
function getRedirectUri(): URL {
  // Em dev o .env costuma ter a URL de produção em NEXT_PUBLIC_APP_URL
  const base =
    process.env.NODE_ENV === "development"
      ? "http://localhost:3000"
      : (process.env.NEXT_PUBLIC_APP_URL ?? "https://agrocomm.com.br");
  return new URL(CALLBACK_PATH, base);
}

let configPromise: Promise<oidc.Configuration> | null = null;

function getConfig(): Promise<oidc.Configuration> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET não configurados");
  }
  configPromise ??= oidc
    .discovery(ISSUER, clientId, clientSecret, undefined, { timeout: 10 })
    .catch((error: unknown) => {
      configPromise = null; // permite nova tentativa na próxima requisição
      throw error;
    });
  return configPromise;
}

async function setSignedCookie(
  name: string,
  payload: GoogleFlow | PendingGoogleLink,
) {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(name)
    .setIssuedAt()
    .setExpirationTime(`${COOKIE_TTL_SECONDS}s`)
    .sign(SECRET);
  (await cookies()).set(name, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // o retorno do Google é uma navegação vinda de outro site
    path: "/",
    maxAge: COOKIE_TTL_SECONDS,
  });
}

async function readSignedCookie<T>(name: string): Promise<T | null> {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET, { audience: name });
    return payload as unknown as T;
  } catch {
    return null;
  }
}

/** Inicia o fluxo e devolve a URL de consentimento do Google. */
export async function startGoogleFlow(
  linkUserId: number | null,
): Promise<string> {
  const config = await getConfig();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();

  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: getRedirectUri().href,
    scope: "openid email profile",
    code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
    nonce,
    prompt: "select_account",
  });

  await setSignedCookie(FLOW_COOKIE, {
    state,
    nonce,
    codeVerifier,
    linkUserId,
  });
  return url.href;
}

/** Lê e descarta o fluxo em andamento: cada um só pode ser usado uma vez. */
export async function consumeGoogleFlow(): Promise<GoogleFlow | null> {
  const flow = await readSignedCookie<GoogleFlow>(FLOW_COOKIE);
  (await cookies()).delete(FLOW_COOKIE);
  return flow;
}

/** Troca o código por tokens, validando state, nonce, PKCE e o ID token. */
export async function fetchGoogleProfile(
  searchParams: URLSearchParams,
  flow: GoogleFlow,
): Promise<GoogleProfile> {
  const config = await getConfig();
  // Atrás do Nginx a URL da requisição é interna; o Google exige a pública
  const callbackUrl = getRedirectUri();
  callbackUrl.search = searchParams.toString();

  const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
    pkceCodeVerifier: flow.codeVerifier,
    expectedState: flow.state,
    expectedNonce: flow.nonce,
    idTokenExpected: true,
  });

  const claims = tokens.claims();
  if (!claims || typeof claims.email !== "string") {
    throw new Error("O Google não informou o e-mail da conta");
  }

  const email = claims.email.trim().toLowerCase();
  const emailVerified = claims.email_verified === true;
  return {
    sub: claims.sub,
    email,
    emailVerified,
    emailAuthoritative:
      emailVerified &&
      (email.endsWith("@gmail.com") || typeof claims.hd === "string"),
    name:
      (typeof claims.name === "string" && claims.name.trim()) ||
      email.split("@")[0],
  };
}

export async function setPendingGoogleLink(link: PendingGoogleLink) {
  await setSignedCookie(PENDING_LINK_COOKIE, link);
}

export async function getPendingGoogleLink(): Promise<PendingGoogleLink | null> {
  return readSignedCookie<PendingGoogleLink>(PENDING_LINK_COOKIE);
}

export async function clearPendingGoogleLink() {
  (await cookies()).delete(PENDING_LINK_COOKIE);
}
