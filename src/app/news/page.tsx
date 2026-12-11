import type { Metadata } from "next";

import { LoadMore } from "@/components/load-more";
import { NewsCard } from "@/components/news-card";
import { localizedNewsPost } from "@/lib/i18n/content";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { parseShowParam } from "@/lib/load-more";
import { countLabel, NEWS_FORMS } from "@/lib/pluralize";
import { getNewsPostsPage } from "@/lib/queries/news";
import { publicPhotoUrl } from "@/lib/r2";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return { title: t("Новини", "News"), alternates: localeAlternates("/news", locale) };
}

const PAGE_SIZE = 20;

export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const { show: showParam } = await searchParams;
  const shown = parseShowParam(showParam, PAGE_SIZE);
  const [{ posts, total }, { locale, t }] = await Promise.all([getNewsPostsPage(shown), getTranslator()]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
        {t("Новини клубу", "Club news")}
      </h1>

      {posts.length === 0 && <p className="text-foreground/80">{t("Новин ще немає.", "No news yet.")}</p>}

      <div className="flex flex-col gap-3">
        {posts.map((post) => (
          <NewsCard
            key={post.id}
            post={{ ...localizedNewsPost(post, locale), photoUrl: post.photoKey ? publicPhotoUrl(post.photoKey) : null }}
            authorLabel={post.author.player?.name ?? post.author.name}
          />
        ))}
      </div>
      <LoadMore
        shown={posts.length}
        total={total}
        href={`/news?show=${shown + PAGE_SIZE}`}
        label={t(
          `Показано ${posts.length} з ${countLabel(total, NEWS_FORMS)}`,
          `Showing ${posts.length} of ${countLabel(total, NEWS_FORMS, locale)}`,
        )}
      />
    </div>
  );
}
