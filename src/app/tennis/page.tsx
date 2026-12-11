import type { Metadata } from "next";

import Link from "@/components/localized-link";
import { Logo } from "@/components/logo";
import { NewsCard } from "@/components/news-card";
import { PageHeroGlow } from "@/components/page-hero-glow";
import { ResultsCarousel } from "@/components/results-carousel";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { localizedNewsPost } from "@/lib/i18n/content";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { getRecentCompletedMatches } from "@/lib/queries/matches";
import { getNewsPosts } from "@/lib/queries/news";
import { publicPhotoUrl } from "@/lib/r2";
import { sectionPageMetadata, sectionSeo } from "@/lib/section-seo";
import { SITE_NAME } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return sectionPageMetadata(sectionSeo("tennis", locale), locale);
}

export default async function TennisPage() {
  const [news, recentMatches, { locale, t }] = await Promise.all([
    getNewsPosts(3),
    getRecentCompletedMatches(10),
    getTranslator(),
  ]);

  return (
    <div className="flex flex-col gap-12">
      <PageHeroGlow />

      <section className="flex flex-col items-start gap-4 py-8">
        <div className="flex items-center gap-3">
          <Logo size={56} />
          <h1 className="text-4xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
            {SITE_NAME}
          </h1>
        </div>
        <p className="max-w-xl text-lg text-foreground/80">
          {t(
            "Місцевий тенісний клуб у м. Південне, Одеська обл. Ґрунтові корти, турніри 1×1, 2×2 та змішаного формату, загальна статистика учасників і повна історія результатів — усе в одному місці.",
            "A local tennis club in Pivdenne, Odesa region. Clay courts, 1×1, 2×2 and mixed tournaments, player statistics and the full history of results — all in one place.",
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button render={<Link href="/tournaments" />}>{t("Дивитись турніри", "View tournaments")}</Button>
          <Button render={<Link href="/rating" />} variant="outline">
            {t("Рейтинг клубу", "Club rating")}
          </Button>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Link href="/tournaments">
          <Card className="h-full transition-colors hover:border-primary">
            <CardHeader>
              <CardTitle className="text-base">{t("Турніри", "Tournaments")}</CardTitle>
              <CardDescription>
                {t(
                  "Одиночні, парні та змішані формати з датами проведення та результатами по ходу турніру.",
                  "Singles, doubles and mixed formats with dates and results as each tournament unfolds.",
                )}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/leaderboard">
          <Card className="h-full transition-colors hover:border-primary">
            <CardHeader>
              <CardTitle className="text-base">{t("Статистика клубу", "Club stats")}</CardTitle>
              <CardDescription>
                {t(
                  "Перемоги, поразки та відсоток перемог кожного учасника за всю історію клубу.",
                  "Wins, losses and win rate of every player across the club's whole history.",
                )}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/players">
          <Card className="h-full transition-colors hover:border-primary">
            <CardHeader>
              <CardTitle className="text-base">{t("Гравці", "Players")}</CardTitle>
              <CardDescription>
                {t(
                  "Профіль і повна історія матчів кожного учасника — увійдіть через Google, щоб пов'язати акаунт із власним профілем.",
                  "Every player's profile and full match history — sign in with Google to link your account to your own profile.",
                )}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link href="/tennis/coaches">
          <Card className="h-full transition-colors hover:border-primary">
            <CardHeader>
              <CardTitle className="text-base">{t("Наші тренери", "Our coaches")}</CardTitle>
              <CardDescription>
                {t(
                  "Досвідчена команда тренерів клубу — досвід, спеціалізація та контакт для запису.",
                  "The club's experienced coaching team — their background, specialities and how to book.",
                )}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/tennis/school">
          <Card className="h-full transition-colors hover:border-primary">
            <CardHeader>
              <CardTitle className="text-base">{t("Школа тенісу", "Tennis school")}</CardTitle>
              <CardDescription>
                {t(
                  "Набір дітей від 4 років — групи за віком, фото та відео зі школи.",
                  "Enrolling children from 4 years old — age groups, photos and video from the school.",
                )}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </section>

      {recentMatches.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">{t("Останні результати", "Latest results")}</h2>
            <Link href="/matches" className="text-sm text-foreground/80 hover:text-foreground">
              {t("Усі матчі →", "All matches →")}
            </Link>
          </div>
          <ResultsCarousel matches={recentMatches} />
        </section>
      )}

      {news.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">{t("Новини клубу", "Club news")}</h2>
            <Link href="/news" className="text-sm text-foreground/80 hover:text-foreground">
              {t("Усі новини →", "All news →")}
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            {news.map((post) => (
              <NewsCard
                key={post.id}
                post={{
                  ...localizedNewsPost(post, locale),
                  photoUrl: post.photoKey ? publicPhotoUrl(post.photoKey) : null,
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
