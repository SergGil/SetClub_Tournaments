import type { Metadata } from "next";
import Image from "next/image";

import { HERO_GLOW_GRADIENT } from "@/components/page-hero-glow";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { sectionPageMetadata, sectionSeo } from "@/lib/section-seo";
import { SITE_PHONE, SITE_PHONE_TEL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return sectionPageMetadata(sectionSeo("school", locale), locale);
}

const GROUPS = [
  { name: "MIMI", age: "4-5", photo: "/school/mimi.jpg" },
  { name: "MINI", age: "6-7", photo: "/school/mini.jpg" },
  { name: "KIDS", age: "8-9", photo: "/school/kids.jpg" },
  { name: "TEENS", age: "12-14", photo: "/school/teens.jpg" },
];

export default async function TennisSchoolPage() {
  const { t } = await getTranslator();
  return (
    <div
      className="relative left-1/2 right-1/2 -mx-[50vw] -my-8 w-screen bg-background px-6 py-16 text-foreground"
      style={{ backgroundImage: HERO_GLOW_GRADIENT.tennis, backgroundAttachment: "fixed" }}
    >
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">{t("Теніс", "Tennis")}</p>
        <h1
          className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {t("Набір у школу тенісу", "Tennis school enrollment")}
        </h1>
        <p className="mt-3 max-w-xl text-foreground/70">
          {t(
            "Приймаємо дітей від 4 років. Групи формуються за віком, аби кожній дитині було цікаво та комфортно навчатись.",
            "We take children from 4 years old. Groups are formed by age, so every child enjoys learning and feels at ease.",
          )}
        </p>

        <div className="relative mx-auto mt-10 aspect-[3/4] w-full max-w-sm overflow-hidden rounded-2xl border border-border sm:max-w-md">
          <Image
            src="/school/school.jpg"
            alt={t("Набір у школу тенісу SET.club", "SET.club tennis school enrollment")}
            fill
            sizes="(max-width: 640px) 100vw, 448px"
            className="object-cover"
            priority
          />
        </div>

        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {GROUPS.map((group) => (
            <div key={group.name} className="flex flex-col gap-2">
              <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-muted">
                <Image
                  src={group.photo}
                  alt={t(`Група "${group.name}", ${group.age} років`, `Group "${group.name}", ages ${group.age}`)}
                  fill
                  sizes="(max-width: 640px) 50vw, 25vw"
                  className="object-cover"
                />
              </div>
              <div className="text-sm font-semibold">
                {t("Група", "Group")} &quot;{group.name}&quot;
              </div>
              <div className="text-xs text-muted-foreground">
                {t(`діти ${group.age} років`, `children aged ${group.age}`)}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-14">
          <h2 className="text-lg font-semibold">{t("Відео зі школи", "Video from the school")}</h2>
          <video
            className="mx-auto mt-4 max-h-[75vh] w-auto max-w-full rounded-2xl border border-border"
            src="/school/school-enrollment.mp4"
            poster="/school/school.jpg"
            controls
            playsInline
          />
        </div>

        <div className="mt-14 rounded-2xl border border-border px-8 py-10 text-center">
          <p className="text-lg font-medium text-foreground/90">
            {t("Запис у школу тенісу здійснюється за телефоном клубу:", "Sign up for the tennis school by phone with the club:")}
          </p>
          <a
            href={SITE_PHONE_TEL}
            className="mt-2 inline-block text-2xl font-bold tracking-tight text-foreground underline underline-offset-4 hover:text-primary"
          >
            {SITE_PHONE}
          </a>
        </div>
      </div>
    </div>
  );
}
