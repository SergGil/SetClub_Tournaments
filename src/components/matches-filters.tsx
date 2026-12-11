"use client";

import { XIcon } from "lucide-react";

import { useState } from "react";

import { useLocalizedRouter, useRoutePathname, useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { MatchStatusFilterValue } from "@/lib/queries/matches";

const ALL = "ALL";

/** "ALL" ("Усі статуси") is also the page's default when no status filter is chosen. */
export type StatusFilterSelection = MatchStatusFilterValue | "ALL";

export function MatchesFilters({
  players,
  selectedPlayerId,
  selectedDate,
  selectedStatus,
}: {
  players: { id: string; name: string }[];
  selectedPlayerId?: string;
  selectedDate?: string;
  selectedStatus: StatusFilterSelection;
}) {
  const router = useLocalizedRouter();
  const pathname = useRoutePathname();
  const t = useT();
  const statusLabel: Record<string, string> = {
    [ALL]: t("Усі статуси", "All statuses"),
    SCHEDULED: t("Заплановані", "Scheduled"),
    COMPLETED: t("Завершені", "Completed"),
  };
  const [playerSearch, setPlayerSearch] = useState("");
  const items = {
    [ALL]: t("Усі гравці", "All players"),
    ...Object.fromEntries(players.map((p) => [p.id, p.name])),
  };
  const normalizedPlayerSearch = playerSearch.trim().toLowerCase();
  const filteredPlayers = normalizedPlayerSearch
    ? players.filter((p) => p.name.toLowerCase().includes(normalizedPlayerSearch))
    : players;

  function pushFilters(next: { playerId?: string; date?: string; status: StatusFilterSelection }) {
    const params = new URLSearchParams();
    if (next.playerId) params.set("player", next.playerId);
    if (next.date) params.set("date", next.date);
    params.set("status", next.status);
    router.push(`${pathname}?${params.toString()}`);
  }

  const hasFilter = Boolean(selectedPlayerId || selectedDate || selectedStatus !== "ALL");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        items={items}
        value={selectedPlayerId ?? ALL}
        onValueChange={(value) =>
          pushFilters({
            playerId: value && value !== ALL ? value : undefined,
            date: selectedDate,
            status: selectedStatus,
          })
        }
        onOpenChange={(open) => {
          if (!open) setPlayerSearch("");
        }}
      >
        <SelectTrigger size="lg" className="w-full sm:w-56" aria-label={t("Фільтр за гравцем", "Filter by player")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          searchSlot={
            <Input
              autoFocus
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder={t("Пошук…", "Search…")}
              className="h-7"
            />
          }
        >
          <SelectItem value={ALL}>{t("Усі гравці", "All players")}</SelectItem>
          {filteredPlayers.map((player) => (
            <SelectItem key={player.id} value={player.id}>
              {player.name}
            </SelectItem>
          ))}
          {filteredPlayers.length === 0 && (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">{t("Нічого не знайдено", "Nothing found")}</p>
          )}
        </SelectContent>
      </Select>

      <Select
        items={statusLabel}
        value={selectedStatus}
        onValueChange={(value) =>
          pushFilters({
            playerId: selectedPlayerId,
            date: selectedDate,
            status: (value as StatusFilterSelection) ?? "ALL",
          })
        }
      >
        <SelectTrigger size="lg" className="w-full sm:w-44" aria-label={t("Фільтр за статусом", "Filter by status")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{statusLabel[ALL]}</SelectItem>
          <SelectItem value="SCHEDULED">{statusLabel.SCHEDULED}</SelectItem>
          <SelectItem value="COMPLETED">{statusLabel.COMPLETED}</SelectItem>
        </SelectContent>
      </Select>

      <div className="flex w-full items-center gap-2 sm:w-auto">
        <Label htmlFor="matches-date-filter" className="text-sm text-muted-foreground">
          {t("Дата:", "Date:")}
        </Label>
        <Input
          id="matches-date-filter"
          type="date"
          value={selectedDate ?? ""}
          onChange={(event) =>
            pushFilters({
              playerId: selectedPlayerId,
              date: event.target.value || undefined,
              status: selectedStatus,
            })
          }
          className="w-full sm:w-44"
        />
      </div>

      {hasFilter && (
        <Button type="button" variant="ghost" size="sm" onClick={() => router.push(pathname)}>
          <XIcon /> {t("Скинути фільтри", "Clear filters")}
        </Button>
      )}
    </div>
  );
}
