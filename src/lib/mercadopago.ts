import { MercadoPagoConfig, Payment, Preference } from "mercadopago";

const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;

function getClient() {
  if (!accessToken) {
    throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado");
  }
  return new MercadoPagoConfig({ accessToken });
}

function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    `http://localhost:${process.env.PORT ?? 3000}`
  );
}

interface CreatePaymentPreferenceParams {
  planName: string;
  planSlug: string;
  amount: number;
  period: "monthly" | "weekly";
  userId: number;
  userEmail: string;
  userName: string;
}

export async function createPaymentPreference(
  params: CreatePaymentPreferenceParams,
) {
  const client = getClient();
  const preference = new Preference(client);
  const appUrl = getAppUrl();

  const result = await preference.create({
    body: {
      items: [
        {
          id: `plan-${params.planSlug}-${params.period}`,
          title: `AgroComm ${params.planName} — ${params.period === "monthly" ? "Mensal" : "Semanal"}`,
          quantity: 1,
          unit_price: params.amount,
          currency_id: "BRL",
        },
      ],
      payer: {
        email: params.userEmail,
        name: params.userName,
      },
      metadata: {
        user_id: params.userId,
        plan_slug: params.planSlug,
        period: params.period,
      },
      back_urls: {
        success: `${appUrl}/planos/resultado?status=success`,
        failure: `${appUrl}/planos/resultado?status=failure`,
        pending: `${appUrl}/planos/resultado?status=pending`,
      },
      auto_return: "approved",
      notification_url: `${appUrl}/api/payments/webhook`,
      statement_descriptor: "AGROCOMM",
      payment_methods: {
        excluded_payment_types: [],
        installments: 1,
      },
    },
  });

  return result;
}

export interface PaymentPayer {
  email?: string;
  first_name?: string;
  last_name?: string;
  identification?: { type?: string; number?: string };
  address?: {
    zip_code?: string;
    federal_unit?: string;
    city?: string;
    neighborhood?: string;
    street_name?: string;
    street_number?: string;
  };
}

function pickStrings<K extends string>(
  source: unknown,
  keys: readonly K[],
): Partial<Record<K, string>> | undefined {
  if (typeof source !== "object" || source === null) return undefined;
  const values = source as Record<string, unknown>;
  const picked: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = values[key];
    if (typeof value === "string" && value.trim()) {
      picked[key] = value.trim().slice(0, 256);
    }
  }
  return Object.keys(picked).length > 0 ? picked : undefined;
}

/** Keeps only the known payer fields from the Payment Brick's form data. */
export function parsePayer(input: unknown): PaymentPayer {
  const payer: PaymentPayer = {
    ...pickStrings(input, ["email", "first_name", "last_name"]),
  };
  if (typeof input !== "object" || input === null) return payer;

  const { identification, address } = input as Record<string, unknown>;
  const parsedIdentification = pickStrings(identification, ["type", "number"]);
  if (parsedIdentification) payer.identification = parsedIdentification;

  const parsedAddress = pickStrings(address, [
    "zip_code",
    "federal_unit",
    "city",
    "neighborhood",
    "street_name",
    "street_number",
  ]);
  if (parsedAddress) payer.address = parsedAddress;

  return payer;
}

interface CreatePaymentParams {
  amount: number;
  description: string;
  paymentMethodId: string;
  token?: string;
  installments?: number;
  issuerId?: string;
  payer: PaymentPayer;
  userEmail: string;
  userId: number;
  planSlug: string;
  period: "monthly" | "weekly";
}

export async function createPayment(params: CreatePaymentParams) {
  const client = getClient();
  const payment = new Payment(client);
  const appUrl = getAppUrl();

  const body: Record<string, unknown> = {
    transaction_amount: params.amount,
    description: params.description,
    payment_method_id: params.paymentMethodId,
    payer: {
      ...params.payer,
      email: params.payer.email ?? params.userEmail,
    },
    metadata: {
      user_id: params.userId,
      plan_slug: params.planSlug,
      period: params.period,
    },
    notification_url: `${appUrl}/api/payments/webhook`,
    statement_descriptor: "AGROCOMM",
  };

  if (params.token) {
    body.token = params.token;
  }
  if (params.installments) {
    body.installments = params.installments;
  }
  if (params.issuerId) {
    body.issuer_id = params.issuerId;
  }

  const result = await payment.create({
    body: body as Parameters<typeof payment.create>[0]["body"],
  });

  return result;
}

export async function getPaymentById(paymentId: string | number) {
  const client = getClient();
  const payment = new Payment(client);
  return payment.get({ id: Number(paymentId) });
}
