"use client";

import { useRoutePathname } from "@/lib/i18n/client";
import Link from "@/components/localized-link";

/**
 * The signed-in member's avatar/name in the header: links to their own profile - the Padel
 * profile while browsing the Padel hub (a padel-only member has no tennis profile content),
 * the Tennis one everywhere else. Plain, non-link markup when no Player is linked to the
 * account yet.
 */
export function IdentityLink({
  player,
  children,
}: {
  player: { id: string } | null;
  children: React.ReactNode;
}) {
  const pathname = useRoutePathname();
  if (!player) {
    return <div className="flex items-center gap-2">{children}</div>;
  }
  const inPadelHub = pathname === "/padel" || pathname.startsWith("/padel/");
  return (
    <Link href={inPadelHub ? `/padel/players/${player.id}` : `/players/${player.id}`} className="flex items-center gap-2">
      {children}
    </Link>
  );
}
