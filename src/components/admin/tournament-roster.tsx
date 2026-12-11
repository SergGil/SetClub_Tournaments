"use client";

import { XIcon } from "lucide-react";
import { useActionState, useEffect, useOptimistic, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  addParticipantAction,
  removeParticipantAction,
  setParticipantGroupAction,
  toggleParticipantSeedAction,
  withdrawParticipantAction,
} from "@/lib/actions/tournaments";
import type { WithdrawActionState } from "@/lib/actions/tournaments";
import { fullDisplayName } from "@/lib/player-display";
import { MATCH_FORMS, pluralizeUk } from "@/lib/pluralize";
import { groupRoundLabel, MAX_TOURNAMENT_GROUPS } from "@/lib/randomize-pairs";
import type { TournamentFormat } from "@/lib/validation/tournament";

type Participant = {
  playerId: string;
  seed: number | null;
  group: number | null;
  withdrawnAt: Date | null;
  player: { id: string; name: string; nickname: string | null };
};

export function TournamentRoster({
  tournamentId,
  format,
  participants,
  availablePlayers,
  isWomensOnly = false,
  scheduledMatchCountByPlayerId = {},
}: {
  tournamentId: string;
  format: TournamentFormat;
  participants: Participant[];
  availablePlayers: { id: string; name: string; nickname: string | null; gender?: "MALE" | "FEMALE" | null }[];
  /** Narrows the "add participant" picker to women by default (see docs/RATING.md's women's-pool section) - a women-only tournament does sometimes register the odd male beginner, so this is a default, not a hard block; "Показати всіх" lifts it. */
  isWomensOnly?: boolean;
  /** How many SCHEDULED matches each participant still has - shown in the withdraw confirmation so the admin knows how many will become walkovers. */
  scheduledMatchCountByPlayerId?: Record<string, number>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [showAllGenders, setShowAllGenders] = useState(false);

  // Shows newly-added players in the roster list the instant "Додати" is
  // clicked instead of waiting on the mutation + revalidation round-trip
  // (a few seconds against the remote DB) - reconciles automatically once
  // the real `participants` prop catches up.
  const [optimisticParticipants, addOptimisticParticipants] = useOptimistic(
    participants,
    (state, added: Participant[]) => [
      ...state,
      ...added.filter((a) => !state.some((s) => s.playerId === a.playerId)),
    ],
  );

  const optimisticRosterIds = new Set(optimisticParticipants.map((p) => p.playerId));
  const pickableAll = availablePlayers.filter((player) => !optimisticRosterIds.has(player.id));
  // Gender-narrowed by default for a women-only tournament (see isWomensOnly
  // above) - gating the whole picker's visibility on pickableAll (not this)
  // matters: if the club currently has zero unrostered women, the picker
  // (and its "Показати всіх" toggle) must still render so the admin can
  // reach the men, instead of the whole "add participant" block vanishing.
  // Unset gender (Player.gender is nullable) is treated as "not a man"
  // here, not "not a woman" - unlike getFemalePlayerIds()'s strict
  // opposite convention for actual rating-pool membership (docs/RATING.md),
  // this filter only narrows a search box, so a player whose gender was
  // never recorded should stay visible by default rather than silently
  // vanish from the picker until someone thinks to check "Показати всіх".
  const filterToWomen = isWomensOnly && !showAllGenders;
  const pickable = filterToWomen ? pickableAll.filter((player) => player.gender !== "MALE") : pickableAll;
  const selectedPlayers = pickable.filter((player) => selected.includes(player.id));

  // Keeps `selected` (the Select's own controlled value) a subset of what's
  // currently pickable - without this, unchecking "Показати всіх" after
  // picking a man leaves his id stranded in `selected` (dropped only from
  // the derived `selectedPlayers` above), so the trigger/button still count
  // him via `selected.length` while handleAdd's `playersToAdd` silently
  // ends up empty. "Adjust state during render" (react.dev), same pattern
  // SeedToggle/GroupSelect below use to resync against a changing prop -
  // here the render-input flipping is `pickable`, not a prop, but the fix
  // is the same shape.
  const pickableIds = new Set(pickable.map((player) => player.id));
  const prunedSelected = selected.filter((id) => pickableIds.has(id));
  if (prunedSelected.length !== selected.length) {
    setSelected(prunedSelected);
  }
  const normalizedSearch = search.trim().toLowerCase();
  const filteredPickable = normalizedSearch
    ? pickable.filter(
        (player) =>
          player.name.toLowerCase().includes(normalizedSearch) ||
          player.nickname?.toLowerCase().includes(normalizedSearch),
      )
    : pickable;

  function handleAdd() {
    const playersToAdd = selectedPlayers;
    if (playersToAdd.length === 0) return;
    const ids = playersToAdd.map((p) => p.id);
    startTransition(async () => {
      addOptimisticParticipants(
        playersToAdd.map((player) => ({
          playerId: player.id,
          seed: null,
          group: null,
          withdrawnAt: null,
          player,
        })),
      );
      const result = await addParticipantAction(tournamentId, ids);
      if (result?.error) {
        setError(result.error);
      } else {
        setError(null);
        setSelected([]);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {pickableAll.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3">
          {isWomensOnly && (
            <label className="flex w-fit items-center gap-1.5 text-xs text-muted-foreground">
              <Checkbox
                checked={showAllGenders}
                onCheckedChange={(checked) => setShowAllGenders(checked === true)}
              />
              Показати всіх (за замовчуванням лише жінки — жіночий турнір)
            </label>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Select
              multiple
              value={selected}
              onValueChange={(value) => setSelected(value ?? [])}
              onOpenChange={(open) => {
                if (!open) setSearch("");
              }}
            >
              <SelectTrigger className="w-full sm:w-56" aria-label="Обрати гравців">
                <SelectValue placeholder="Обрати гравців">
                  {(value: string[]) =>
                    value.length > 0 ? `Обрано гравців: ${value.length}` : "Обрати гравців"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent
                searchSlot={
                  <Input
                    autoFocus
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Пошук…"
                    className="h-7"
                  />
                }
              >
                {filteredPickable.map((player) => (
                  <SelectItem key={player.id} value={player.id}>
                    {fullDisplayName(player)}
                  </SelectItem>
                ))}
                {filteredPickable.length === 0 && (
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">Нічого не знайдено</p>
                )}
              </SelectContent>
            </Select>
            <Button type="button" onClick={handleAdd} disabled={isPending || selected.length === 0}>
              {isPending
                ? "Додавання…"
                : selected.length > 1
                  ? `Додати всіх (${selected.length})`
                  : "Додати"}
            </Button>
          </div>

          {selectedPlayers.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {selectedPlayers.map((player) => (
                <Badge key={player.id} variant="secondary" className="gap-1">
                  {fullDisplayName(player)}
                  <button
                    type="button"
                    onClick={() => setSelected((prev) => prev.filter((id) => id !== player.id))}
                    className="ml-0.5"
                  >
                    <XIcon className="size-3" />
                    <span className="sr-only">Прибрати з вибору</span>
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      <ul className="flex flex-col gap-1">
        {optimisticParticipants.map((entry) => (
          <li
            key={entry.playerId}
            className="flex flex-col gap-2 rounded-md border bg-card px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex items-center gap-1.5 break-words">
              {fullDisplayName(entry.player)}
              {entry.withdrawnAt != null && <Badge variant="warning">Знявся</Badge>}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {entry.withdrawnAt == null && (format === "SINGLES" || format === "DOUBLES") && (
                <GroupSelect
                  tournamentId={tournamentId}
                  playerId={entry.playerId}
                  group={entry.group}
                />
              )}
              {entry.withdrawnAt == null && (
                <SeedToggle
                  tournamentId={tournamentId}
                  playerId={entry.playerId}
                  seeded={entry.seed !== null}
                />
              )}
              {entry.withdrawnAt == null && format !== "DOUBLES" && (
                <WithdrawParticipantButton
                  tournamentId={tournamentId}
                  playerId={entry.playerId}
                  playerName={fullDisplayName(entry.player)}
                  scheduledMatchCount={scheduledMatchCountByPlayerId[entry.playerId] ?? 0}
                />
              )}
              <RemoveParticipantButton
                tournamentId={tournamentId}
                playerId={entry.playerId}
                playerName={fullDisplayName(entry.player)}
              />
            </div>
          </li>
        ))}
        {optimisticParticipants.length === 0 && (
          <p className="text-sm text-foreground/80">Ще немає жодного учасника.</p>
        )}
      </ul>
    </div>
  );
}

function RemoveParticipantButton({
  tournamentId,
  playerId,
  playerName,
}: {
  tournamentId: string;
  playerId: string;
  playerName: string;
}) {
  const [pending, startTransition] = useTransition();

  function confirmRemove() {
    startTransition(async () => {
      try {
        const result = await removeParticipantAction(tournamentId, playerId);
        if (result?.error) toast.error(result.error);
      } catch {
        toast.error("Не вдалося прибрати учасника");
      }
    });
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button type="button" variant="ghost" size="icon-sm" disabled={pending} />}>
        <XIcon />
        <span className="sr-only">Прибрати</span>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Прибрати учасника?</AlertDialogTitle>
          <AlertDialogDescription>
            «{playerName}» буде знято зі складу турніру.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Скасувати</AlertDialogCancel>
          <AlertDialogAction onClick={confirmRemove} disabled={pending}>
            {pending ? "Прибираємо…" : "Прибрати"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const WITHDRAW_INITIAL_STATE: WithdrawActionState = {};

// Same confirm word/reasoning as score-dialog.tsx's cascade-reset gate -
// closing a withdrawn player's SCHEDULED matches as walkovers can, in a
// GROUPS_12_PLAYOFF bracket, cascade into resetting an already-COMPLETED
// match further down the bracket - too easy to click through without seeing.
const CASCADE_CONFIRM_WORD = "СКИНУТИ";

function WithdrawSubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="destructive" disabled={disabled || pending}>
      {pending ? "Знімаємо…" : "Зняти з турніру"}
    </Button>
  );
}

function WithdrawParticipantButton({
  tournamentId,
  playerId,
  playerName,
  scheduledMatchCount,
}: {
  tournamentId: string;
  playerId: string;
  playerName: string;
  scheduledMatchCount: number;
}) {
  const [state, formAction] = useActionState(withdrawParticipantAction, WITHDRAW_INITIAL_STATE);
  const [open, setOpen] = useState(false);
  const [cascadeConfirmText, setCascadeConfirmText] = useState("");
  const cascadeResets = state.cascadeResets ?? [];
  const cascadeConfirmed = cascadeConfirmText.trim().toUpperCase() === CASCADE_CONFIRM_WORD;

  // Unlike removeParticipantAction (a plain useTransition call), this is a
  // useActionState form so the cascade-reset confirmation can round-trip
  // through `state` - which means, unlike a redirect-driven dialog, nothing
  // else closes it once withdrawal succeeds. Closing is adjusted
  // synchronously during render (react.dev's "adjust state during render"
  // pattern, same as SeedToggle's optimistic-value resync above) rather
  // than in a useEffect, since a setState call inside an effect body just
  // to react to another state value is exactly what that pattern replaces.
  const [prevState, setPrevState] = useState(state);
  if (state !== prevState) {
    setPrevState(state);
    if (state.success) setOpen(false);
  }
  // The toast itself IS a legitimate effect (an imperative call into an
  // external system, not a setState) - stays in useEffect so it fires once
  // per action result rather than once per render.
  useEffect(() => {
    if (state.success) toast.success("Гравця знято з турніру");
  }, [state]);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setCascadeConfirmText("");
      }}
    >
      <AlertDialogTrigger render={<Button type="button" variant="outline" size="sm" />}>
        Зняти з турніру
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form action={formAction}>
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <input type="hidden" name="playerId" value={playerId} />
          <input
            type="hidden"
            name="acknowledgedCascadeReset"
            value={cascadeConfirmed ? "true" : "false"}
          />
          <AlertDialogHeader>
            <AlertDialogTitle>Зняти «{playerName}» з турніру?</AlertDialogTitle>
            <AlertDialogDescription>
              {scheduledMatchCount > 0
                ? `${scheduledMatchCount} ${pluralizeUk(scheduledMatchCount, ["запланований", "заплановані", "запланованих"])} ${pluralizeUk(scheduledMatchCount, MATCH_FORMS.uk)} автоматично ${pluralizeUk(scheduledMatchCount, ["закриється", "закриються", "закриються"])} технічною поразкою на користь суперників. `
                : ""}
              Учасник лишиться в турнірі (з позначкою «Знявся»), його вже зіграні матчі та
              рейтинг не зміняться.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {cascadeResets.length > 0 && (
            <div className="mt-3 flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
              <p className="font-medium text-destructive">Це зніме рахунок наступних матчів:</p>
              <ul className="list-inside list-disc text-muted-foreground">
                {cascadeResets.map((r) => (
                  <li key={r.matchId}>
                    {r.round ? `${r.round}: ` : ""}
                    {r.sideALabel} – {r.sideBLabel}
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${playerId}-withdraw-cascade-confirm`}>
                  Введіть <span className="font-semibold">{CASCADE_CONFIRM_WORD}</span>, щоб
                  підтвердити
                </Label>
                <Input
                  id={`${playerId}-withdraw-cascade-confirm`}
                  value={cascadeConfirmText}
                  onChange={(e) => setCascadeConfirmText(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
          )}
          {state.error && <p className="mt-2 text-sm text-destructive">{state.error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel>Скасувати</AlertDialogCancel>
            <WithdrawSubmitButton disabled={cascadeResets.length > 0 && !cascadeConfirmed} />
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SeedToggle({
  tournamentId,
  playerId,
  seeded,
}: {
  tournamentId: string;
  playerId: string;
  seeded: boolean;
}) {
  const [, startTransition] = useTransition();
  const id = `seed-${tournamentId}-${playerId}`;

  // Optimistic local value so the checkbox flips instantly instead of
  // waiting on the server action + revalidation round-trip. Resynced from
  // the server-derived `seeded` prop whenever it actually changes.
  const [prevSeeded, setPrevSeeded] = useState(seeded);
  const [optimisticSeeded, setOptimisticSeeded] = useState(seeded);
  if (seeded !== prevSeeded) {
    setPrevSeeded(seeded);
    setOptimisticSeeded(seeded);
  }

  return (
    <div className="flex items-center gap-1.5">
      <Checkbox
        id={id}
        checked={optimisticSeeded}
        onCheckedChange={(checked) => {
          setOptimisticSeeded(checked);
          startTransition(async () => {
            try {
              await toggleParticipantSeedAction(tournamentId, playerId, checked);
            } catch {
              setOptimisticSeeded(seeded);
              toast.error("Не вдалося змінити позначку сіяного гравця");
            }
          });
        }}
      />
      <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
        Сіяний
      </Label>
    </div>
  );
}

const GROUP_NONE = "none";
// Prefixed rather than plain "1".."6" - Base UI's Select label lookup
// (items[value]) breaks for a plain-integer-string key mixed with a
// non-numeric one, since JS object property order forces integer-like keys
// to the front regardless of insertion order, which confuses its internal
// value/index resolution and renders the trigger's label as "undefined".
const GROUP_VALUE_PREFIX = "group-";

/** Built-in 1-6 (A-F) groups only - custom groups (see createTournamentGroupAction) are a many-to-many overlay managed from the "Таблиця" tab's "Додати групу" dialog, not from this per-participant picker. */
const GROUP_SELECT_ITEMS: Record<string, string> = {
  [GROUP_NONE]: "Без групи",
  ...Object.fromEntries(
    Array.from({ length: MAX_TOURNAMENT_GROUPS }, (_, i) => [
      `${GROUP_VALUE_PREFIX}${i + 1}`,
      groupRoundLabel(i + 1),
    ]),
  ),
};

function GroupSelect({
  tournamentId,
  playerId,
  group,
}: {
  tournamentId: string;
  playerId: string;
  group: number | null;
}) {
  const [, startTransition] = useTransition();

  // Same optimistic-local-state pattern as SeedToggle above.
  const [prevGroup, setPrevGroup] = useState(group);
  const [optimisticGroup, setOptimisticGroup] = useState(group);
  if (group !== prevGroup) {
    setPrevGroup(group);
    setOptimisticGroup(group);
  }

  return (
    <Select
      items={GROUP_SELECT_ITEMS}
      value={optimisticGroup === null ? GROUP_NONE : `${GROUP_VALUE_PREFIX}${optimisticGroup}`}
      onValueChange={(value) => {
        if (!value) return;
        const next = value === GROUP_NONE ? null : Number(value.slice(GROUP_VALUE_PREFIX.length));
        setOptimisticGroup(next);
        startTransition(async () => {
          try {
            const result = await setParticipantGroupAction(tournamentId, playerId, next);
            if (result?.error) {
              setOptimisticGroup(group);
              toast.error(result.error);
            }
          } catch {
            setOptimisticGroup(group);
            toast.error("Не вдалося змінити групу гравця");
          }
        });
      }}
    >
      <SelectTrigger className="h-7 w-28 text-xs" aria-label="Група">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(GROUP_SELECT_ITEMS).map(([value, label]) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
