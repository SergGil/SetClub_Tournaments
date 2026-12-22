import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";

import { Nav } from "@/components/nav";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { ScrollProgressButton } from "@/components/scroll-progress-button";
import { SectionRouteGuard } from "@/components/section-route-guard";
import { SiteAnalytics } from "@/components/site-analytics";
import { Toaster } from "@/components/ui/sonner";
import { I18nProvider } from "@/lib/i18n/client";
import { ogLocale } from "@/lib/i18n/locale";
import { getLocale } from "@/lib/i18n/server";
import { DEFAULT_SHARE_IMAGE } from "@/lib/section-seo";
import { getSiteUrl, SITE_NAME, siteDescription } from "@/lib/site";

import "./globals.css";

// Fonts are self-hosted (src/app/fonts/README.md) rather than fetched from Google at build time -
// the Google Fonts download intermittently failed the CI build. Files are already subset to
// Latin + Cyrillic, so there is no `subsets` option; `adjustFontFallback` keeps next/font's
// size-adjusted fallback (no layout shift while the file loads) that the google loader did for free.
const geistSans = localFont({
  src: "./fonts/geist-latin-cyrillic.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  adjustFontFallback: "Arial",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  adjustFontFallback: "Arial",
});

// Homepage-only display face (docs: "нова головна" redesign) - a bolder
// face for the triple-split hero's big Кава/Теніс/Падел titles and the
// header wordmark on `/`, layered on top of Geist rather than replacing it
// everywhere so the rest of the app (admin, tables, forms) stays untouched.
// Went through two picks before this one: Bricolage Grotesque turned out
// Latin-only (no Cyrillic glyphs at all); Unbounded covers Cyrillic but its
// very geometric, quirky letterforms read as too different from the rest of
// the site once the user saw it live on real Ukrainian words - almost all of
// this site's text is Cyrillic, so the display face has to read well there
// first. Wix Madefor Display, picked after comparing several Cyrillic-native
// options side by side, has a warmer, more confident character without
// Unbounded's quirkiness.
// Named uniquely on purpose: next/font/local derives the CSS font-family from this identifier, so
// two fonts called `display` (e.g. the coffee page's) would collide on the same family name.
const wixDisplay = localFont({
  src: "./fonts/wix-madefor-display-latin-cyrillic.woff2",
  variable: "--font-display",
  weight: "400 800",
  adjustFontFallback: "Arial",
});

// Required once any metadata below uses a relative URL (openGraph.images'
// `url: "/api/share/default"`) - Next resolves it against this to produce
// the absolute URL a crawler/messenger actually needs.
const siteUrl = getSiteUrl();

// generateMetadata rather than a constant: the description and og:locale
// follow the page's language (docs/I18N.md).
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const description = siteDescription(locale);
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: SITE_NAME,
      template: `%s · ${SITE_NAME}`,
    },
    description,
    // <meta name="author"> on every page - the club itself publishes everything
    // here (no per-person bylines), and AI/search engines look for an author
    // signal. Same name as the homepage JSON-LD Organization (structured-data.ts).
    authors: [{ name: SITE_NAME, url: `${siteUrl}/` }],
    appleWebApp: {
      title: SITE_NAME,
      statusBarStyle: "default",
    },
    // Site-wide default - a page can still set its own more specific
    // `openGraph` (e.g. a tournament's real standings card, a news post's own
    // cover photo) which REPLACES this whole object rather than merging into
    // it (Next's metadata merge is shallow per top-level key - see
    // node_modules/next/dist/docs/.../generate-metadata.md's "Merging"
    // section), so every such override re-states its own `images` too rather
    // than relying on this one falling through.
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: ogLocale(locale),
      title: SITE_NAME,
      description,
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_NAME,
      description,
      images: [DEFAULT_SHARE_IMAGE.url],
    },
  };
}

export const viewport: Viewport = {
  // A single static value left the status bar/PWA splash green regardless of
  // theme - #0a0a0a matches globals.css's dark `--background` (and what
  // global-error.tsx already hardcodes for the same reason), so a dark-OS
  // visitor's chrome no longer clashes with the near-black page underneath.
  // This tracks OS preference, not the in-page manual toggle (setclub:theme
  // in localStorage) - the browser evaluates this meta tag on its own before
  // any app JS runs, so it can't follow a stored, JS-only preference.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3f7a5c" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  // Needed for MobileBottomNav's `env(safe-area-inset-bottom)` to resolve to
  // anything but 0 - without viewport-fit=cover, iOS Safari never extends
  // the viewport under the home-indicator area in the first place.
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} ${wixDisplay.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="flex min-h-full flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0"
        suppressHydrationWarning
      >
        <Script id="bg-photo-init" strategy="beforeInteractive">
          {`try{if(localStorage.getItem('setclub:bg-photo')==='1')document.documentElement.classList.add('bg-photo')}catch(e){}`}
        </Script>
        <Script id="bg-photo-padel-init" strategy="beforeInteractive">
          {`try{if(localStorage.getItem('setclub:bg-photo-padel')==='1')document.documentElement.classList.add('bg-photo-padel')}catch(e){}`}
        </Script>
        <Script id="theme-init" strategy="beforeInteractive">
          {`try{if(localStorage.getItem('setclub:theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`}
        </Script>
        <I18nProvider locale={locale}>
          <PullToRefresh />
          <SectionRouteGuard />
          <Nav />
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t py-6 text-center text-sm text-foreground">
            {SITE_NAME} © {new Date().getFullYear()}
          </footer>
          <ScrollProgressButton />
        </I18nProvider>
        <Toaster />
        {process.env.VERCEL_ENV === "production" && <SiteAnalytics siteHost={new URL(siteUrl).host} />}
      </body>
    </html>
  );
}
