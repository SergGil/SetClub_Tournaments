import type { Metadata } from "next";

import Link from "@/components/localized-link";

import { HorizontalScroller } from "@/components/horizontal-scroller";
import { PageHeroGlow } from "@/components/page-hero-glow";
import { PillFilterGroup, PillFilterLink } from "@/components/pill-filter";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from "@/components/ui/table";
import { buildHeadToHeadMatrix, headToHeadCell } from "@/lib/head-to-head";
import { type Locale, pick, translator } from "@/lib/i18n/locale";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";
import { getSession } from "@/lib/permissions";
import { displayName } from "@/lib/player-display";
import { getPlayerByUserId, getPlayers } from "@/lib/queries/players";
import { RANK_STYLE } from "@/lib/rank-style";
import { getAllPlayerStats, getHeadToHeadMatchRows, getMonthlyActivity, getResultYears } from "@/lib/stats";
import { monthLabel } from "@/lib/activity-trend";
import type { MonthlyCount } from "@/lib/activity-trend";

const HEAD_TO_HEAD_SIZE = 8;
const CHART_BAR_MAX_PX = 96;
const CHART_COLUMN_WIDTH_PX = 56;
// Same reasoning as tournament-standings.tsx's own HIDDEN_ON_MOBILE: the
// sticky "Гравець" column keeps the name on screen while the rest of this
// 8-column table scrolls horizontally - drop the least essential column
// below sm to shorten that swipe.
const HIDDEN_ON_MOBILE = "hidden sm:table-cell";

function firstName(name: string) {
  return name.split(" ")[0];
}

/**
 * Single-series monthly bar chart, hand-rolled in HTML/CSS (no chart
 * library). Months with no activity are skipped entirely rather than shown
 * as zero bars - a club that paused for months would otherwise spend most
 * of the chart's width on a flat empty stretch, squeezing the months that
 * actually happened. A horizontal carousel (see HorizontalScroller) covers
 * the case where the remaining active months still don't fit the container.
 */
function MonthlyBarChart({ title, data, locale }: { title: string; data: MonthlyCount[]; locale: Locale }) {
  const t = translator(locale);
  const active = data.filter((d) => d.count > 0);
  const max = Math.max(1, ...active.map((d) => d.count));
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <p className="text-sm font-medium text-muted-foreground">{title}</p>
      {active.length === 0 ? (
        <p className="text-sm text-foreground/80">{t("Ще немає активності.", "No activity yet.")}</p>
      ) : (
        <HorizontalScroller scrollStepPx={CHART_COLUMN_WIDTH_PX * 4} initialScroll="end">
          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-2" style={{ height: CHART_BAR_MAX_PX + 24 }}>
              {active.map((d) => (
                <div
                  key={d.key}
                  className="flex w-14 shrink-0 flex-col items-center gap-1.5"
                  title={`${monthLabel(d.key, locale)}: ${d.count}`}
                >
                  <span className="text-xs font-medium tabular-nums">{d.count}</span>
                  <div
                    className="w-full rounded-t-md bg-primary"
                    style={{ height: Math.max(4, (d.count / max) * CHART_BAR_MAX_PX) }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              {active.map((d) => (
                <span
                  key={d.key}
                  className="w-14 shrink-0 text-center text-xs whitespace-nowrap text-muted-foreground"
                >
                  {monthLabel(d.key, locale)}
                </span>
              ))}
            </div>
          </div>
        </HorizontalScroller>
      )}
    </div>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return { title: t("Статистика", "Stats"), alternates: localeAlternates("/leaderboard", locale) };
}

const TYPE_FILTERS = [
  { value: undefined, label: { uk: "Усі матчі", en: "All matches" } },
  { value: "SINGLES", label: { uk: "Одиночні (1×1)", en: "Singles (1×1)" } },
  { value: "DOUBLES", label: { uk: "Парні (2×2)", en: "Doubles (2×2)" } },
] as const;

const GENDER_FILTERS = [
  { value: undefined, label: { uk: "Усі", en: "All" } },
  { value: "MALE", label: { uk: "Чоловіки", en: "Men" } },
  { value: "FEMALE", label: { uk: "Жінки", en: "Women" } },
] as const;

function exactWinRatio(row: { wins: number; matchesPlayed: number }) {
  return row.matchesPlayed > 0 ? row.wins / row.matchesPlayed : 0;
}

function buildHref(type: string | undefined, year: number | undefined, gender: string | undefined) {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (year) params.set("year", String(year));
  if (gender) params.set("gender", gender);
  const qs = params.toString();
  return qs ? `?${qs}` : "?";
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; year?: string; gender?: string }>;
}) {
  const { type, year, gender } = await searchParams;
  const { locale, t } = await getTranslator();
  const activeType = type === "SINGLES" || type === "DOUBLES" ? type : undefined;
  const activeGender = gender === "MALE" || gender === "FEMALE" ? gender : undefined;

  const [allPlayers, resultYears, session, monthlyActivity] = await Promise.all([
    getPlayers(),
    getResultYears(),
    getSession(),
    getMonthlyActivity(),
  ]);
  const players = activeGender ? allPlayers.filter((p) => p.gender === activeGender) : allPlayers;
  const parsedYear = year ? Number(year) : undefined;
  const activeYear = parsedYear && resultYears.includes(parsedYear) ? parsedYear : undefined;
  const [stats, headToHeadRows] = await Promise.all([
    getAllPlayerStats(activeType, activeYear),
    getHeadToHeadMatchRows(activeType, activeYear),
  ]);
  const viewerPlayer = session?.user ? await getPlayerByUserId(session.user.id) : null;
  const hasFilter = Boolean(activeType) || Boolean(activeYear) || Boolean(activeGender);

  const rows = players
    .map((player) => {
      const s = stats.get(player.id);
      return {
        id: player.id,
        name: displayName(player),
        image: player.user?.image ?? null,
        matchesPlayed: s?.matchesPlayed ?? 0,
        wins: s?.wins ?? 0,
        losses: s?.losses ?? 0,
        winPct: s?.winPct ?? 0,
        gamesWon: s?.gamesWon ?? 0,
        gamesLost: s?.gamesLost ?? 0,
        tournamentsPlayed: s?.tournamentsPlayed ?? 0,
      };
    })
    .filter((row) => row.matchesPlayed > 0)
    .sort(
      (a, b) =>
        b.wins - a.wins ||
        // Compare the exact ratio, not the rounded winPct - otherwise players
        // with different match counts can round to the same percentage
        // (2/15 = 13.3% and 2/16 = 12.5% both round to 13%) and get wrongly
        // treated as tied.
        exactWinRatio(b) - exactWinRatio(a) ||
        b.gamesWon - b.gamesLost - (a.gamesWon - a.gamesLost) ||
        a.name.localeCompare(b.name),
    );

  const topPlayers = rows.filter((row) => row.matchesPlayed > 0).slice(0, HEAD_TO_HEAD_SIZE);
  const headToHeadMatrix = buildHeadToHeadMatrix(
    headToHeadRows,
    topPlayers.map((p) => p.id),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeroGlow />

      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {t("Загальна статистика", "Overall stats")}
        </h1>
        <p className="text-sm text-foreground/80">
          {activeYear
            ? t(`Результати за ${activeYear} рік.`, `Results for ${activeYear}.`)
            : t("Результати за всю історію клубу.", "Results for the club's whole history.")}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("Формат:", "Format:")}</span>
          <PillFilterGroup>
            {TYPE_FILTERS.map((filter) => (
              <PillFilterLink
                key={filter.value ?? "all"}
                href={buildHref(filter.value, activeYear, activeGender)}
                active={filter.value === activeType}
              >
                {pick(filter.label, locale)}
              </PillFilterLink>
            ))}
          </PillFilterGroup>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("Стать:", "Gender:")}</span>
          <PillFilterGroup>
            {GENDER_FILTERS.map((filter) => (
              <PillFilterLink
                key={filter.value ?? "all"}
                href={buildHref(activeType, activeYear, filter.value)}
                active={filter.value === activeGender}
              >
                {pick(filter.label, locale)}
              </PillFilterLink>
            ))}
          </PillFilterGroup>
        </div>

        {resultYears.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{t("Рік:", "Year:")}</span>
            <PillFilterGroup>
              <PillFilterLink href={buildHref(activeType, undefined, activeGender)} active={!activeYear}>
                {t("Усі роки", "All years")}
              </PillFilterLink>
              {resultYears.map((y) => (
                <PillFilterLink
                  key={y}
                  href={buildHref(activeType, y, activeGender)}
                  active={activeYear === y}
                  className="tabular-nums"
                >
                  {y}
                </PillFilterLink>
              ))}
            </PillFilterGroup>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead className="sticky left-0 z-10 bg-card">{t("Гравець", "Player")}</TableHead>
              <TableHead className="text-right">{t("Турнірів", "Tournaments")}</TableHead>
              <TableHead className="text-right">{t("Матчів", "Matches")}</TableHead>
              <TableHead className="text-right">{t("Перемог", "Wins")}</TableHead>
              <TableHead className="text-right">{t("Поразок", "Losses")}</TableHead>
              <TableHead className={cn("text-right", HIDDEN_ON_MOBILE)}>{t("Геймів", "Games")}</TableHead>
              <TableHead className="w-40">{t("% перемог", "Win %")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow
                key={row.id}
                className={cn("group", row.id === viewerPlayer?.id && "bg-accent/50")}
              >
                <TableCell>
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      RANK_STYLE[index] ?? "text-muted-foreground",
                    )}
                  >
                    {index + 1}
                  </span>
                </TableCell>
                <TableRowHeader
                  className={cn(
                    "sticky left-0 z-10 font-medium whitespace-nowrap group-hover:bg-muted/50",
                    row.id === viewerPlayer?.id
                      ? "bg-[color-mix(in_oklch,var(--accent)_50%,var(--card))]"
                      : "bg-card",
                  )}
                >
                  <Link href={`/players/${row.id}`} className="flex items-center gap-2 hover:underline">
                    <Avatar className="size-6">
                      <AvatarImage src={row.image ?? undefined} alt={row.name} />
                      <AvatarFallback className="text-[10px]">
                        {row.name.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    {row.name}
                  </Link>
                </TableRowHeader>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {row.tournamentsPlayed}
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.matchesPlayed}</TableCell>
                <TableCell className="text-right tabular-nums">{row.wins}</TableCell>
                <TableCell className="text-right tabular-nums">{row.losses}</TableCell>
                <TableCell className={cn("text-right tabular-nums text-muted-foreground", HIDDEN_ON_MOBILE)}>
                  {row.gamesWon}:{row.gamesLost}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${row.winPct}%` }}
                      />
                    </div>
                    <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                      {row.winPct}%
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                  {hasFilter
                    ? t("Немає гравців за цим фільтром.", "No players match this filter.")
                    : t("Ще ніхто не зіграв жодного матчу.", "No one has played a match yet.")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {topPlayers.length >= 2 && (
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t("Хто кого обігравав", "Who beat whom")}</h2>
            <p className="text-sm text-foreground/80">
              {t(
                `Особисті зустрічі топ-${topPlayers.length} за перемогами${activeYear ? ` у ${activeYear} році` : ""}. У клітинці — рахунок гравця в рядку проти гравця в стовпці.`,
                `Head-to-head record of the top ${topPlayers.length} by wins${activeYear ? ` in ${activeYear}` : ""}. Each cell is the row player's score against the column player.`,
              )}
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-10 bg-card p-2 text-left" />
                  {topPlayers.map((colPlayer) => (
                    <th
                      key={colPlayer.id}
                      scope="col"
                      className="p-2 text-center font-medium whitespace-nowrap text-muted-foreground"
                      title={colPlayer.name}
                    >
                      <Link href={`/players/${colPlayer.id}`} className="hover:underline">
                        {firstName(colPlayer.name)}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {topPlayers.map((rowPlayer) => (
                  <tr key={rowPlayer.id}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-card p-2 text-left font-medium whitespace-nowrap"
                    >
                      <Link href={`/players/${rowPlayer.id}`} className="hover:underline">
                        {rowPlayer.name}
                      </Link>
                    </th>
                    {topPlayers.map((colPlayer) => {
                      if (colPlayer.id === rowPlayer.id) {
                        return (
                          <td key={colPlayer.id} className="p-2 text-center text-muted-foreground">
                            —
                          </td>
                        );
                      }
                      const cell = headToHeadCell(headToHeadMatrix, rowPlayer.id, colPlayer.id);
                      if (!cell) {
                        return (
                          <td key={colPlayer.id} className="p-2 text-center text-muted-foreground/50">
                            –
                          </td>
                        );
                      }
                      const winRate = cell.wins / (cell.wins + cell.losses);
                      const intensity = Math.abs(winRate - 0.5) * 2;
                      const tintPct = Math.round(10 + intensity * 25);
                      const tintColor = winRate > 0.5 ? "var(--primary)" : "var(--destructive)";
                      return (
                        <td
                          key={colPlayer.id}
                          className="p-2 text-center tabular-nums"
                          style={
                            winRate !== 0.5
                              ? { backgroundColor: `color-mix(in oklch, ${tintColor} ${tintPct}%, transparent)` }
                              : undefined
                          }
                        >
                          {cell.wins}–{cell.losses}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-full" style={{ backgroundColor: "var(--primary)" }} />
              {t("частіше вигравав", "won more often")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-full" style={{ backgroundColor: "var(--destructive)" }} />
              {t("частіше програвав", "lost more often")}
            </span>
          </p>
        </div>
      )}

      {(monthlyActivity.matches.length > 0 || monthlyActivity.tournaments.length > 0) && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t("Активність клубу", "Club activity")}</h2>
          {/* scroll-reveal (globals.css, same pattern as home-stats.tsx) - progressive
              enhancement via `animation-timeline: view()`, no JS fallback needed. */}
          <div className="scroll-reveal grid grid-cols-1 gap-3 sm:grid-cols-2">
            <MonthlyBarChart title={t("Матчів по місяцях", "Matches per month")} data={monthlyActivity.matches} locale={locale} />
            <MonthlyBarChart
              title={t("Турнірів по місяцях", "Tournaments per month")}
              data={monthlyActivity.tournaments}
              locale={locale}
            />
          </div>
        </div>
      )}
    </div>
  );
}
