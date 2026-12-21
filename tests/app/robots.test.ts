import { describe, expect, it } from "vitest";

import { GET } from "@/app/robots.txt/route";

/** robots.txt's groups, by user agent: each group's lines after its User-Agent line. */
async function groups(): Promise<Map<string, string[]>> {
  const text = await GET().text();
  const byAgent = new Map<string, string[]>();
  let current: string[] | null = null;
  for (const line of text.split("\n")) {
    const agent = /^User-Agent:\s*(.+)$/i.exec(line)?.[1];
    if (agent) {
      current = [];
      byAgent.set(agent, current);
    } else if (line === "" || line.startsWith("Sitemap:")) {
      current = null;
    } else {
      current?.push(line);
    }
  }
  return byAgent;
}

describe("robots.txt", () => {
  it("keeps the player pages from every crawler but Googlebot", async () => {
    const byAgent = await groups();
    expect(byAgent.get("*")).toEqual(expect.arrayContaining(["Disallow: /players", "Disallow: /en/players"]));
    expect(byAgent.get("Googlebot")?.some((line) => line.includes("players"))).toBe(false);
  });

  it("gives both groups the same Content-Signal, /admin and /api", async () => {
    for (const lines of (await groups()).values()) {
      expect(lines).toEqual(
        expect.arrayContaining([
          "Content-Signal: search=yes, ai-input=yes, ai-train=yes",
          "Allow: /",
          "Disallow: /admin",
          "Disallow: /api",
        ]),
      );
    }
  });

  it("names the sitemap", async () => {
    expect(await GET().text()).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m);
  });
});
