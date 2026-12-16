import {
  getAdminSubscriptions,
  getAdminPlans,
  getAlertSettings,
  getSubscriptionStats,
  getAdminUsersForGrant,
} from "@/actions/admin-subscriptions";
import { getSession, isSuperAdmin } from "@/lib/auth";
import SubscriptionsManager from "@/components/admin/SubscriptionsManager";

export default async function AdminAssinaturasPage() {
  const [subs, plans, alerts, stats, usersForGrant, session] =
    await Promise.all([
      getAdminSubscriptions(),
      getAdminPlans(),
      getAlertSettings(),
      getSubscriptionStats(),
      getAdminUsersForGrant(),
      getSession(),
    ]);

  const canGrant = session ? await isSuperAdmin(session.userId) : false;

  return (
    <SubscriptionsManager
      subscriptions={subs}
      plans={plans}
      alertSettings={alerts}
      stats={stats}
      users={usersForGrant}
      canGrant={canGrant}
      currentUserId={session?.userId ?? null}
    />
  );
}
