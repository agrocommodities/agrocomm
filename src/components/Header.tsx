import Link from "next/link";
import Image from "next/image";
import { getSession, getUserPermissions } from "@/lib/auth";
import { getUserSubscription } from "@/actions/subscriptions";
import { getTotalUnread } from "@/actions/messages";
import { navLinks } from "@/config";
import UserMenu from "@/components/UserMenu";
import MegaMenu from "@/components/MegaMenu";
import MessageIcon from "@/components/MessageIcon";
import { Crown } from "lucide-react";

export default async function Header() {
  const session = await getSession();
  const [hasAdminAccess, subscription, unreadMessages] = await Promise.all([
    session
      ? getUserPermissions(session.userId).then((p) => p.has("admin.access"))
      : Promise.resolve(false),
    getUserSubscription(),
    session ? getTotalUnread() : Promise.resolve(0),
  ]);

  const planSlug =
    subscription?.status === "active" ? subscription.planSlug : undefined;
  const showSubscribeLink = planSlug !== "ouro";
  const subscribeLinkLabel =
    planSlug === "bronze" || planSlug === "prata" ? "Upgrade" : "Assine";

  return (
    <header className="sticky z-50 top-0 bg-alt-background">
      {/* Top row: logo + user actions */}
      <div className="flex items-center justify-between gap-1 min-[360px]:gap-2 md:gap-6 px-2 md:px-0 py-3 max-w-7xl mx-auto">
        <Link
          href="/"
          className="flex items-center gap-1.5 min-[400px]:gap-2 text-lg min-[400px]:text-2xl font-bold shrink-0"
        >
          <Image
            src="/images/logo.svg"
            alt="AgroComm"
            width={36}
            height={36}
            className="w-7 h-7 min-[400px]:w-9 min-[400px]:h-9"
          />
          AgroComm
        </Link>

        {/* Desktop: nav links inline */}
        <nav className="hidden xl:flex items-center gap-6 flex-1">
          {navLinks.map((l) =>
            l.megaMenu ? (
              <MegaMenu key={l.href} label={l.name} />
            ) : (
              <Link
                key={l.href}
                href={l.href}
                className="text-sm font-medium hover:text-green-300 transition-colors"
              >
                {l.name}
              </Link>
            ),
          )}
          {showSubscribeLink && (
            <Link
              href="/planos"
              className="text-sm font-semibold text-green-400 hover:text-green-300 transition-colors flex items-center gap-1"
            >
              <Crown className="w-3.5 h-3.5" />
              {subscribeLinkLabel}
            </Link>
          )}
        </nav>

        {/* User actions */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Mobile: the crown is hidden below 360px so the row never wraps */}
          {showSubscribeLink && (
            <Link
              href="/planos"
              className="xl:hidden inline-flex items-center gap-1 py-2 min-[360px]:px-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap text-green-400 hover:text-green-300 transition-colors"
            >
              <Crown className="hidden min-[360px]:block w-3.5 h-3.5 shrink-0" />
              {subscribeLinkLabel}
            </Link>
          )}
          {session && (
            <MessageIcon
              userId={session.userId}
              initialUnread={unreadMessages}
            />
          )}
          <UserMenu session={session} hasAdminAccess={hasAdminAccess} />
        </div>
      </div>

      {/* Mobile: horizontal scrollable nav (hidden scrollbar) */}
      <nav className="xl:hidden overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex items-center justify-between gap-4 px-4 pb-3 min-w-full w-max">
          {navLinks.map((l) =>
            l.megaMenu ? (
              <MegaMenu key={l.href} label={l.name} />
            ) : (
              <Link
                key={l.href}
                href={l.href}
                className="text-sm font-medium whitespace-nowrap hover:text-green-300 transition-colors"
              >
                {l.name}
              </Link>
            ),
          )}
        </div>
      </nav>
    </header>
  );
}
