import Link from "next/link";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminScope, getSession } from "@/lib/permissions";

const SECTIONS = [
  {
    href: "/admin/home",
    title: "Головна",
    description:
      "Текст трьох панелей на головній сторінці (Кава / Теніс / Падел) та фото секції «Життя клубу».",
    requiresDomain: ["TENNIS", "COFFEE", "PADEL"],
  },
  {
    href: "/admin/players",
    title: "Гравці",
    description: "Додавання гравців, зв'язок з Google-акаунтом.",
    // Shared Player table (prisma/schema.prisma, "Padel domain models") - both Tennis and Padel admins
    // manage it, not just Tennis.
    requiresDomain: ["TENNIS", "PADEL"],
  },
  {
    href: "/admin/tournaments",
    title: "Турніри",
    description: "Створення турнірів, ростер, матчі та результати.",
    requiresDomain: ["TENNIS"],
  },
  {
    href: "/admin/pricing",
    title: "Ціни",
    description: "Ціни оренди корту, інвентаря, м'ячів і пушки та картинка-прайс.",
    requiresDomain: ["TENNIS"],
  },
  {
    href: "/admin/news",
    title: "Новини",
    description: "Публікація новин клубу на головній сторінці.",
  },
  {
    href: "/admin/padel/tournaments",
    title: "Турніри (Падел)",
    description: "Створення турнірів, ростер, матчі та результати (Падел).",
    requiresDomain: ["PADEL"],
  },
  {
    href: "/admin/menu",
    title: "Меню",
    description: "Секції та напої меню кав'ярні.",
    requiresDomain: ["COFFEE"],
  },
  {
    href: "/admin/users",
    title: "Користувачі",
    description: "Керування ролями та адмін-розділами користувачів.",
    superadminOnly: true,
  },
  {
    href: "/admin/audit",
    title: "Журнал",
    description: "Хто, що і коли змінив — журнал усіх адмін-дій.",
    superadminOnly: true,
  },
] as const;

export default async function AdminHomePage() {
  const { isSuperAdmin, domains } = getAdminScope(await getSession());
  const sections = SECTIONS.filter((section) => {
    if (isSuperAdmin) return true;
    if ("superadminOnly" in section && section.superadminOnly) return false;
    if ("requiresDomain" in section) return section.requiresDomain.some((d) => domains.includes(d));
    return true;
  });

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {sections.map((section) => (
        <Link key={section.href} href={section.href}>
          <Card className="h-full transition-colors hover:border-primary">
            <CardHeader>
              <CardTitle className="text-base">{section.title}</CardTitle>
              <CardDescription>{section.description}</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}
