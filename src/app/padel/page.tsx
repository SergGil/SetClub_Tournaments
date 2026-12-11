import type { Metadata } from "next";
import { HardHat, ListOrdered, Swords, TableProperties, Trophy, Users } from "lucide-react";
import Link from "@/components/localized-link";

import { PageHeroGlow } from "@/components/page-hero-glow";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pick } from "@/lib/i18n/locale";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { isDomainAdmin } from "@/lib/permissions";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return { title: t("Падел", "Padel"), alternates: localeAlternates("/padel", locale) };
}

// The real padel courts aren't open yet (site copy below), so PADEL_NAV_LINKS
// stays gated to superadmin/PADEL-domain admins (see nav.tsx) - a regular
// visitor who lands here directly still sees the same "under construction"
// placeholder as before. An authorized viewer instead gets a light hub
// linking to the four sections that now exist (mirrors /tennis's role as a
// landing page for its own nav links).
const SECTIONS = [
  {
    href: "/padel/tournaments",
    title: { uk: "Турніри", en: "Tournaments" },
    description: { uk: "Список турнірів і результати.", en: "Tournaments and their results." },
    icon: Trophy,
  },
  {
    href: "/padel/matches",
    title: { uk: "Матчі", en: "Matches" },
    description: { uk: "Стрічка всіх матчів клубу.", en: "A feed of every club match." },
    icon: Swords,
  },
  {
    href: "/padel/leaderboard",
    title: { uk: "Статистика", en: "Stats" },
    description: { uk: "Загальна таблиця й активність клубу.", en: "The overall table and club activity." },
    icon: TableProperties,
  },
  {
    href: "/padel/rating",
    title: { uk: "Рейтинг", en: "Rating" },
    description: { uk: "Glicko-2/OpenSkill та бали SET.club.", en: "Glicko-2/OpenSkill and SET.club points." },
    icon: ListOrdered,
  },
  {
    href: "/padel/players",
    title: { uk: "Гравці", en: "Players" },
    description: { uk: "Учасники клубу, які грають у падел.", en: "Club members who play padel." },
    icon: Users,
  },
] as const;

export default async function PadelPage() {
  const [authorized, { locale, t }] = await Promise.all([isDomainAdmin("PADEL"), getTranslator()]);

  if (!authorized) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <HardHat className="size-10 text-muted-foreground" aria-hidden />
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {t("Падел", "Padel")}
        </h1>
        <p className="max-w-md text-foreground/80">
          {t(
            "Секція клубу для падел-тенісу вже готується — корти, тренери й розклад з'являться тут після відкриття.",
            "The club's padel section is on its way — courts, coaches and the schedule will appear here once it opens.",
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeroGlow variant="padel" />

      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {t("Падел", "Padel")}
        </h1>
        <p className="text-sm text-foreground/80">
          {t(
            "Секція ще не відкрита публічно — цей розділ бачать лише суперадмін і Адмін Падела.",
            "Not open to the public yet — only the superadmin and Padel admins can see this section.",
          )}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} href={href}>
            <Card className="h-full transition-colors hover:border-primary">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {pick(title, locale)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{pick(description, locale)}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
