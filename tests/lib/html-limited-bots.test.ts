import { describe, expect, it } from "vitest";

import { HTML_LIMITED_BOTS } from "@/lib/html-limited-bots";

import nextConfig from "../../next.config";

const GOOGLEBOT_SMARTPHONE =
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const GOOGLEBOT_DESKTOP = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("HTML_LIMITED_BOTS", () => {
  it("gives Googlebot (smartphone and desktop) its metadata in <head>", () => {
    expect(HTML_LIMITED_BOTS.test(GOOGLEBOT_SMARTPHONE)).toBe(true);
    expect(HTML_LIMITED_BOTS.test(GOOGLEBOT_DESKTOP)).toBe(true);
  });

  it("keeps Next's own list: Search Console's live test, Bing, link previews", () => {
    for (const ua of ["Google-InspectionTool/1.0", "bingbot/2.0", "facebookexternalhit/1.1", "TelegramBot (like TwitterBot)"]) {
      expect(HTML_LIMITED_BOTS.test(ua), ua).toBe(true);
    }
  });

  it("leaves browsers on streamed metadata, so they still get the loading skeleton at once", () => {
    expect(HTML_LIMITED_BOTS.test(CHROME)).toBe(false);
    expect(HTML_LIMITED_BOTS.test(IPHONE_SAFARI)).toBe(false);
  });

  it("is what next.config.ts passes to Next", () => {
    expect(nextConfig.htmlLimitedBots).toBe(HTML_LIMITED_BOTS);
  });
});
