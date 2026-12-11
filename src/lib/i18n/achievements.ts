import { RESIDENT_TOURNAMENTS_THRESHOLD } from "@/lib/achievements";
import type { Achievement, AchievementId, PlacementScope } from "@/lib/achievements";
import type { Locale } from "@/lib/i18n/locale";

/**
 * English badge text for the English version (docs/I18N.md). Keyed by id
 * rather than built inside buildPlayerAchievements: English has none of the
 * gender agreement the Ukrainian text needs ("Переміг"/"Перемогла"), so one
 * string per badge is enough, and the catalog itself stays untouched.
 */
const FIXED: Partial<Record<AchievementId, { label: string; description: string }>> = {
  debut: { label: "Debut", description: "Played a first match at the club" },
  "first-win": { label: "First win", description: "Won a first match" },
  "streak-3": { label: "Streak", description: "3 wins in a row" },
  "streak-5": { label: "Hot streak", description: "5 wins in a row" },
  resident: { label: "Club resident", description: `Played in ${RESIDENT_TOURNAMENTS_THRESHOLD}+ tournaments` },
  "giant-killer": {
    label: "Giant killer",
    description: "Won a match in which the rating model had the opponent as a strong favourite",
  },
  "ioganov-killer-singles": { label: "Blue Moon: solo", description: "Beat Denys Iohanov in a singles match" },
  "ioganov-killer-doubles": {
    label: "Blue Moon: duo",
    description: "Won a doubles match with Denys Iohanov on the other side",
  },
};

const SCOPE_EN: Record<PlacementScope, { label: string; tournament: string }> = {
  tennis: { label: "tennis", tournament: "tennis tournament" },
  padel: { label: "padel", tournament: "padel tournament" },
  "womens-tennis": { label: "women's tennis", tournament: "women's tennis tournament" },
  "womens-padel": { label: "women's padel", tournament: "women's padel tournament" },
};

const PLACEMENT_ID = /^(finalist|champion)-(tennis|padel|womens-tennis|womens-padel)-(singles|doubles)$/;

function englishText(id: AchievementId): { label: string; description: string } | null {
  const fixed = FIXED[id];
  if (fixed) return fixed;
  const match = PLACEMENT_ID.exec(id);
  if (!match) return null;
  const [, kind, scope, type] = match as unknown as [string, "finalist" | "champion", PlacementScope, string];
  const tournament = `a ${type} ${SCOPE_EN[scope].tournament}`;
  const where = `${SCOPE_EN[scope].label}, ${type}`;
  return kind === "finalist"
    ? { label: `Finalist: ${where}`, description: `Reached the final of ${tournament} or won it without a playoff` }
    : { label: `Champion: ${where}`, description: `Won ${tournament}` };
}

/** The badge with label/description in the page's language. */
export function localizeAchievement(achievement: Achievement, locale: Locale): Achievement {
  if (locale === "uk") return achievement;
  const text = englishText(achievement.id);
  return text ? { ...achievement, ...text } : achievement;
}
