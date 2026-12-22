import { describe, expect, it } from "vitest";

import { GET } from "@/app/robots.txt/route";

/**
 * robots.txt's groups, by user agent: each group's lines after its User-Agent
 * lines. Consecutive User-Agent lines share one group (RFC 9309), so every
 * agent of such a run maps to the same lines.
 */
async function groups(): Promise<Map<string, string[]>> {
  const text = await GET().text();
  const byAgent = new Map<string, string[]>();
  let current: string[] | null = null;
  let previousWasAgent = false;
  for (const line of text.split("\n")) {
    const agent = /^User-Agent:\s*(.+)$/i.exec(line)?.[1];
    if (agent) {
      current = previousWasAgent && current ? current : [];
      byAgent.set(agent, current);
    } else if (line === "" || line.startsWith("Sitemap:")) {
      current = null;
    } else {
      current?.push(line);
    }
    previousWasAgent = agent !== undefined;
  }
  return byAgent;
}

describe("robots.txt", () => {
  it("keeps the player pages from every crawler but Googlebot", async () => {
    const byAgent = await groups();
    expect(byAgent.get("*")).toEqual(expect.arrayContaining(["Disallow: /players", "Disallow: /en/players"]));
    expect(byAgent.get("Googlebot")?.some((line) => line.includes("players"))).toBe(false);
  });

  it("gives Googlebot and everyone else the same Content-Signal, /admin and /api", async () => {
    const byAgent = await groups();
    for (const agent of ["Googlebot", "*"]) {
      expect(byAgent.get(agent)).toEqual(
        expect.arrayContaining([
          "Content-Signal: search=yes, ai-input=yes, ai-train=yes",
          "Allow: /",
          "Disallow: /admin",
          "Disallow: /api",
        ]),
      );
    }
  });

  it("keeps SEO-tool crawlers out of the whole site", async () => {
    const byAgent = await groups();
    for (const agent of ["SemrushBot", "AhrefsBot", "MJ12bot"]) {
      expect(byAgent.get(agent)).toEqual(["Disallow: /"]);
    }
  });

  it("leaves no other crawler a group of its own", async () => {
    expect([...(await groups()).keys()].sort()).toEqual(["*", "AhrefsBot", "Googlebot", "MJ12bot", "SemrushBot"]);
  });

  it("names the sitemap", async () => {
    expect(await GET().text()).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m);
  });
});
