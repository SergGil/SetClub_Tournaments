import { describe, expect, it } from "vitest";

import { analyticsUrl } from "@/lib/analytics-url";

const HOST = "www.setclub.love";
const clean = (path: string, host = HOST) => analyticsUrl(`https://${host}${path}`, HOST);

describe("analyticsUrl", () => {
  it("keeps the page's address, without query and hash", () => {
    expect(clean("/players/abc")).toBe("https://www.setclub.love/players/abc");
    expect(clean("/en/players?q=name#top")).toBe("https://www.setclub.love/en/players");
    expect(clean("/login?callbackUrl=/admin")).toBe("https://www.setclub.love/login");
  });

  it("doesn't count the admin panel", () => {
    expect(clean("/admin")).toBeNull();
    expect(clean("/admin/tournaments/1")).toBeNull();
    expect(clean("/en/admin")).toBeNull();
    expect(clean("/administration")).not.toBeNull();
  });

  it("doesn't count other hosts or broken addresses", () => {
    expect(clean("/", "set-club-abc123.vercel.app")).toBeNull();
    expect(analyticsUrl("not a url", HOST)).toBeNull();
  });
});
