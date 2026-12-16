export interface GoogleNotice {
  type: "error" | "info" | "success";
  text: string;
}

/** Mensagens exibidas a partir do parâmetro `?google=` após o redirecionamento. */
const NOTICES = {
  erro: {
    type: "error",
    text: "Não foi possível concluir o acesso com o Google. Tente novamente.",
  },
  cancelado: { type: "info", text: "Acesso com o Google cancelado." },
  indisponivel: {
    type: "error",
    text: "O acesso com o Google não está disponível no momento.",
  },
  "confirmar-senha": {
    type: "info",
    text: "Já existe uma conta com este e-mail. Entre com sua senha para vincular o Google; nas próximas vezes, basta usar o botão do Google.",
  },
  "email-nao-verificado": {
    type: "error",
    text: "O e-mail desta conta do Google ainda não foi verificado pelo Google.",
  },
  inativa: {
    type: "error",
    text: "Sua conta ainda não foi ativada. Verifique seu e-mail para ativar a conta.",
  },
  "outra-conta": {
    type: "error",
    text: "Já existe outra conta do Google vinculada a este usuário.",
  },
  "em-uso": {
    type: "error",
    text: "Esta conta do Google já está vinculada a outro usuário.",
  },
  impersonando: {
    type: "error",
    text: "Não é possível vincular o Google enquanto você acessa como outro usuário.",
  },
  vinculado: {
    type: "success",
    text: "Conta do Google vinculada com sucesso!",
  },
} satisfies Record<string, GoogleNotice>;

export type GoogleNoticeCode = keyof typeof NOTICES;

export function getGoogleNotice(
  code: string | string[] | undefined,
): GoogleNotice | null {
  if (typeof code !== "string" || !Object.hasOwn(NOTICES, code)) return null;
  return NOTICES[code as GoogleNoticeCode];
}
