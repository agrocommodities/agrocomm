import { eq } from "drizzle-orm";
import { db } from "@/db";
import { geoCities, geoCountries, geoStates, users } from "@/db/schema";
import { detectDocumentType, type DocumentType } from "@/lib/document";

/** Profile data used to prefill the Mercado Pago Payment Brick. */
export interface CheckoutPayer {
  email: string;
  firstName?: string;
  lastName?: string;
  identification?: { type: DocumentType; number: string };
  address?: { federalUnit?: string; city?: string };
}

export async function getCheckoutPayer(
  userId: number,
): Promise<CheckoutPayer | null> {
  const [user] = await db
    .select({
      name: users.name,
      email: users.email,
      document: users.document,
      countryIso2: geoCountries.iso2,
      stateIso2: geoStates.iso2,
      cityName: geoCities.name,
    })
    .from(users)
    .leftJoin(geoCountries, eq(users.countryId, geoCountries.id))
    .leftJoin(geoStates, eq(users.geoStateId, geoStates.id))
    .leftJoin(geoCities, eq(users.geoCityId, geoCities.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) return null;

  const [firstName, ...rest] = user.name.trim().split(/\s+/);
  const payer: CheckoutPayer = {
    email: user.email,
    firstName: firstName || undefined,
    lastName: rest.join(" ") || undefined,
  };

  if (user.document) {
    payer.identification = {
      type: detectDocumentType(user.document),
      // The Brick rejects prefilled alphanumeric CNPJs ("Formato inválido"),
      // though it accepts them typed: preselect the type only.
      number: /[A-Z]/.test(user.document) ? "" : user.document,
    };
  }

  // Boleto addresses are Brazilian only
  if (user.countryIso2 === "BR" && user.stateIso2) {
    payer.address = {
      federalUnit: user.stateIso2,
      city: user.cityName ?? undefined,
    };
  }

  return payer;
}
