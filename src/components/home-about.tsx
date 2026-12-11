import Link from "@/components/localized-link";

import { homeIntro, homeTitle, isExternalHref } from "@/lib/home-about";
import type { HomeFaqItem } from "@/lib/home-about";
import type { Locale } from "@/lib/i18n/locale";

const LINK_CLASS = "mt-auto text-sm font-semibold text-home-accent hover:underline";

/**
 * The homepage's only real prose: an <h1>, an intro and short question/answer
 * pairs, all server-rendered (docs/SEO.md, "AI-готовність"). The rest of `/`
 * is photos and numbers, which left AI/search crawlers with ~125 words and no
 * heading to quote. Copy lives in lib/home-about.ts, shared with the Markdown
 * version at /index.md. Each <p> sits directly under its heading on purpose -
 * answer engines quote the paragraph that follows a question.
 *
 * No visible "Оновлено ..." date: it used to sit under the intro, but to a
 * visitor it was noise, and a quiet stretch made the site look abandoned.
 * The freshness signal crawlers read is the JSON-LD `dateModified` (page.tsx)
 * and the date line in /index.md, both of which stay.
 *
 * `faq` comes from buildHomeFaq(prices) in page.tsx - the same array its
 * FAQPage JSON-LD is built from.
 */
export function HomeAbout({ faq, locale = "uk" }: { faq: readonly HomeFaqItem[]; locale?: Locale }) {
  return (
    <section className="border-t border-white/10 bg-neutral-950 px-8 py-16 text-white sm:px-14">
      <div className="mx-auto max-w-6xl">
        <h1
          className="max-w-4xl text-3xl leading-tight font-extrabold sm:text-5xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {homeTitle(locale)}
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-white/70 sm:text-lg">{homeIntro(locale)}</p>

        <div className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {faq.map((item) => (
            // scroll-reveal: same progressive-enhancement fade as HomeStats -
            // the text is in the HTML either way, only the entrance animates.
            // Per card, not on the grid: its range is a share of the element's
            // own height, and the one-column grid on a phone is ~2500px tall, so
            // the first answers stayed half-faded while being read.
            <div key={item.question} className="scroll-reveal flex flex-col gap-2.5 border-t border-white/15 pt-5">
              <h2 className="text-lg leading-snug font-bold" style={{ fontFamily: "var(--font-display)" }}>
                {item.question}
              </h2>
              <p className="text-sm leading-relaxed text-white/65">{item.answer}</p>
              {item.link &&
                (isExternalHref(item.link.href) ? (
                  <a
                    href={item.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={LINK_CLASS}
                  >
                    {item.link.label} ↗
                  </a>
                ) : (
                  <Link href={item.link.href} className={LINK_CLASS}>
                    {item.link.label} →
                  </Link>
                ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
