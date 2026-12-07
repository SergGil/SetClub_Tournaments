/** One folder per card under src/app/api/share/ (`default` takes no id, so it isn't one). */
export type ShareCardKind = "match" | "padel-match" | "tournament" | "padel-tournament" | "season";

export type ShareCard = { kind: ShareCardKind; id: string };

/**
 * The share-card PNG's path, e.g. `/api/share/match/<id>`.
 *
 * ShareResultButton builds it in the browser from `{ kind, id }` rather than
 * taking the finished path as a prop: a client component's props are written
 * into the page's HTML (the RSC payload), and Googlebot picks up path-like
 * strings there. One prop per match card meant every match on a tournament
 * page handed Google an `/api/share/match/<id>` URL - which robots.txt
 * disallows, so Search Console listed ~400 of them under "Blocked by
 * robots.txt" (docs/SEO.md, "Search Console: індексування"). A bare kind and
 * id don't read as a URL.
 */
export function shareCardPath({ kind, id }: ShareCard): string {
  return `/api/share/${kind}/${encodeURIComponent(id)}`;
}
