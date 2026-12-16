const STORAGE_KEY = "_return_page";
const FALLBACK_PAGE = "/ajustes";

/** Páginas do fluxo de assinatura/login: nunca são destino após o pagamento. */
const FLOW_PATHS = [
  "/planos",
  "/login",
  "/cadastro",
  "/esqueci-senha",
  "/redefinir-senha",
  "/ativar-conta",
];

/** Guarda a página atual como destino para quando o checkout terminar. */
export function rememberReturnPage(pathname: string) {
  const isFlowPath = FLOW_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  if (isFlowPath) return;
  sessionStorage.setItem(STORAGE_KEY, pathname + window.location.search);
}

/**
 * Sai do checkout para a última página visitada fora do fluxo de assinatura.
 * O carregamento completo é proposital: fecha os modais empilhados (planos e
 * checkout) e recarrega tudo que depende da assinatura.
 */
export function leaveCheckout() {
  window.location.replace(sessionStorage.getItem(STORAGE_KEY) ?? FALLBACK_PAGE);
}
