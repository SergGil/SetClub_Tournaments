"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useCallback } from "react";

import { analyticsUrl } from "@/lib/analytics-url";

/**
 * Vercel Web Analytics (visits) and Speed Insights (how fast pages are for
 * visitors). Both load from and report to this site's own /_vercel/ paths, so the
 * CSP needs no opening. Rendered by the root layout on the production deployment
 * only: elsewhere those paths don't exist, and `next dev` would load a debug
 * script from another host, which the CSP blocks.
 */
export function SiteAnalytics({ siteHost }: { siteHost: string }) {
  const beforeSend = useCallback(
    <E extends { url: string }>(event: E): E | null => {
      const url = analyticsUrl(event.url, siteHost);
      return url ? { ...event, url } : null;
    },
    [siteHost],
  );

  return (
    <>
      <Analytics beforeSend={beforeSend} />
      <SpeedInsights beforeSend={beforeSend} />
    </>
  );
}
