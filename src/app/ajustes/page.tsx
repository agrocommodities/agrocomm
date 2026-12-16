import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { isWhatsAppBulletinsEnabled } from "@/lib/app-settings";
import { getSession, SUPER_ADMIN_EMAIL } from "@/lib/auth";
import { getGoogleAccount } from "@/lib/google-account";
import { getGoogleNotice } from "@/lib/google-messages";
import { isGoogleAuthEnabled } from "@/lib/google-oauth";
import { hasPassword } from "@/lib/password";
import { getLockedRoleName, getSelfAssignableRoles } from "@/lib/roles";
import { db } from "@/db";
import { users } from "@/db/schema";
import SettingsForm from "@/components/auth/SettingsForm";
import GoogleAccountCard from "@/components/auth/GoogleAccountCard";
import RoleSelector from "@/components/auth/RoleSelector";
import AvatarUpload from "@/components/auth/AvatarUpload";
import SubscriptionCard from "@/components/SubscriptionCard";
import QuoteSubscriptionManager from "@/components/QuoteSubscriptionManager";
import Breadcrumb from "@/components/Breadcrumb";
import {
  getUserSubscription,
  getUserQuoteSubscriptions,
} from "@/actions/subscriptions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Ajustes — AgroComm" };

export default async function AjustesPage({
  searchParams,
}: {
  searchParams: Promise<{ google?: string | string[] }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const [user] = await db
    .select({
      email: users.email,
      passwordHash: users.passwordHash,
      roleId: users.roleId,
      avatarUrl: users.avatarUrl,
      phoneCountryCode: users.phoneCountryCode,
      phoneNationalNumber: users.phoneNationalNumber,
      phoneE164: users.phoneE164,
      phoneVerifiedAt: users.phoneVerifiedAt,
      document: users.document,
      countryId: users.countryId,
      geoStateId: users.geoStateId,
      geoCityId: users.geoCityId,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  const roleId = user?.roleId ?? null;

  const [
    subscription,
    quoteSubscriptions,
    assignableRoles,
    lockedRole,
    whatsappEnabled,
    googleAccount,
    { google },
  ] = await Promise.all([
    getUserSubscription(),
    getUserQuoteSubscriptions(),
    getSelfAssignableRoles(),
    getLockedRoleName(roleId),
    isWhatsAppBulletinsEnabled(),
    getGoogleAccount(session.userId),
    searchParams,
  ]);

  const lockedRoleName =
    lockedRole ?? (user?.email === SUPER_ADMIN_EMAIL ? "Super Admin" : null);
  const userHasPassword = hasPassword(user?.passwordHash ?? "");
  const hasActivePlan = subscription?.status === "active";

  return (
    <div className="max-w-5xl mx-auto">
      <Breadcrumb items={[{ label: "Ajustes" }]} />
      <h1 className="text-2xl font-bold mb-6">Ajustes</h1>

      <div className="grid gap-6 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start">
        <aside className="flex flex-col gap-6">
          <section className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-6">
            <AvatarUpload
              currentAvatarUrl={user?.avatarUrl ?? null}
              userName={session.name}
              userEmail={session.email}
            />
          </section>
          <SubscriptionCard subscription={subscription} />
          <QuoteSubscriptionManager
            subscriptions={quoteSubscriptions}
            hasActivePlan={hasActivePlan}
            whatsappEnabled={whatsappEnabled}
          />
        </aside>

        <div className="flex min-w-0 flex-col gap-6">
          <RoleSelector
            roles={assignableRoles}
            currentRoleId={roleId}
            lockedRoleName={lockedRoleName}
          />
          <SettingsForm
            defaultName={session.name}
            defaultEmail={session.email}
            defaultPhoneCountryCode={user?.phoneCountryCode ?? null}
            defaultPhoneNationalNumber={user?.phoneNationalNumber ?? null}
            defaultPhoneE164={user?.phoneE164 ?? null}
            defaultPhoneVerifiedAt={user?.phoneVerifiedAt ?? null}
            defaultDocument={user?.document ?? null}
            defaultCountryId={user?.countryId ?? null}
            defaultGeoStateId={user?.geoStateId ?? null}
            defaultGeoCityId={user?.geoCityId ?? null}
            hasPassword={userHasPassword}
          />
          {(isGoogleAuthEnabled() || googleAccount) && (
            <GoogleAccountCard
              googleEmail={googleAccount?.email ?? null}
              hasPassword={userHasPassword}
              notice={getGoogleNotice(google)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
