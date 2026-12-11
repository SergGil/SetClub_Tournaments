import type { Metadata } from "next";

import { HomeAbout } from "@/components/home-about";
import { HomeFooter } from "@/components/home-footer";
import { HomeGallery } from "@/components/home-gallery";
import { HomeMarquee } from "@/components/home-marquee";
import { HOME_NEWS_COUNT, HomeNews } from "@/components/home-news";
import { HomeStats } from "@/components/home-stats";
import { TripleSplit } from "@/components/triple-split";
import { auth } from "@/lib/auth";
import { buildHomeFaq, homeDescription, homeTitle } from "@/lib/home-about";
import { localizedNewsPost, localizedOptionalText } from "@/lib/i18n/content";
import { localeAlternates } from "@/lib/i18n/seo";
import { getLocale } from "@/lib/i18n/server";
import { getAdminScope } from "@/lib/permissions";
import { getHomeGalleryPhotos } from "@/lib/queries/home-gallery";
import { getHomePanelSettings } from "@/lib/queries/home-panels";
import { getContentLastUpdatedAt, getHomeStats } from "@/lib/queries/home-stats";
import { getNewsPosts } from "@/lib/queries/news";
import { getTennisPrices } from "@/lib/queries/tennis-pricing";
import { getTournamentsWithPhotosAcrossSports } from "@/lib/queries/photos";
import { publicPhotoUrl } from "@/lib/r2";
import { getSiteUrl } from "@/lib/site";
import { buildHomeJsonLd, jsonLdScriptContent } from "@/lib/structured-data";

const GALLERY_TEASER_SIZE = 6;

// Homepage-only on purpose: a canonical in the root layout would point every
// page that doesn't set its own at "/" (docs/SEO.md, "AI-готовність").
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const alternates = localeAlternates("/", locale);
  return {
    // `absolute` skips the layout's "%s · SET.club" template - this title already starts with the brand.
    title: { absolute: homeTitle(locale) },
    description: homeDescription(locale),
    // The Markdown homepage (/index.md) is Ukrainian only, so only the Ukrainian page points at it.
    alternates: locale === "uk" ? { ...alternates, types: { "text/markdown": "/index.md" } } : alternates,
  };
}

export default async function HomePage() {
  const [session, panelText, stats, news, gallery, curatedPhotos, updatedAt, prices, locale] = await Promise.all([
    auth(),
    getHomePanelSettings(),
    getHomeStats(),
    getNewsPosts(HOME_NEWS_COUNT),
    getTournamentsWithPhotosAcrossSports(GALLERY_TEASER_SIZE),
    getHomeGalleryPhotos(),
    getContentLastUpdatedAt(),
    getTennisPrices(),
    getLocale(),
  ]);
  const { isSuperAdmin, domains } = getAdminScope(session);
  const padelAuthorized = isSuperAdmin || domains.includes("PADEL");
  // One array for both the visible answers and their FAQPage markup, which must match.
  const faq = buildHomeFaq(prices, locale);
  const jsonLd = buildHomeJsonLd({ siteUrl: getSiteUrl(), dateModified: updatedAt, faq, locale });

  return (
    <div className="relative -mx-[50vw] -my-8 left-1/2 right-1/2 w-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(jsonLd) }} />
      <TripleSplit padelAuthorized={padelAuthorized} panelText={panelText} locale={locale} />
      <HomeMarquee locale={locale} />
      <HomeStats stats={stats} locale={locale} />
      <HomeNews
        posts={news.map((found) => {
          const post = localizedNewsPost(found, locale);
          return {
            id: post.id,
            title: post.title,
            body: post.body,
            createdAt: post.createdAt,
            photoUrl: post.photoKey ? publicPhotoUrl(post.photoKey) : null,
          };
        })}
        locale={locale}
      />
      <HomeGallery
        curatedPhotos={curatedPhotos.map(({ captionEn, ...photo }) => ({
          ...photo,
          caption: localizedOptionalText(photo.caption, captionEn, locale),
        }))}
        tournaments={gallery.tournaments}
        locale={locale}
      />
      <HomeAbout faq={faq} locale={locale} />
      <HomeFooter locale={locale} />
    </div>
  );
}
