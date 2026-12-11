"use client";

import { InfoIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useLocale, useT } from "@/lib/i18n/client";
import type { FormatRulesKind } from "@/lib/tournament-standings";
import type { TournamentFormat } from "@/lib/validation/tournament";

function GroupsRulesEn({ isDoubles }: { isDoubles: boolean }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Tournament format: by group</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          {isDoubles ? "Pairs are" : "Players are"} split into groups — by an admin in the roster, or by the “By
          group” randomizer (which mixes in anyone not yet placed, randomly and evenly).
        </p>
        <p>
          Within a group{" "}
          {isDoubles ? "every pair plays every other pair of that group" : "every player plays every other player"}{" "}
          — a round robin.
        </p>
        <p>
          {isDoubles ? "Pairs" : "Players"} from different groups don&apos;t meet, and their results aren&apos;t
          compared directly — each group has its own table of matches and wins.
        </p>
        <p className="text-muted-foreground">
          If an admin later adds playoff matches between the winners of different groups (for example a Final or a
          3rd place match), the tournament gets “Final standings” with real places across the whole tournament —
          not just within each group.
        </p>
      </div>
    </>
  );
}

function GroupsRules({ format }: { format: TournamentFormat }) {
  const isDoubles = format === "DOUBLES";
  if (useLocale() === "en") return <GroupsRulesEn isDoubles={isDoubles} />;
  return (
    <>
      <DialogHeader>
        <DialogTitle>Формат турніру: За групами</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          {isDoubles ? "Пари" : "Учасників"} розподілено по групах — адміном вручну в ростері, або
          рандомайзером «За групами» (за наявності — випадково й порівну домішуючи ще не розподілених).
        </p>
        <p>
          Усередині своєї групи{" "}
          {isDoubles ? "кожна пара грає з кожною іншою парою тієї ж групи" : "кожен гравець грає з кожним іншим"}{" "}
          — кругова система.
        </p>
        <p>
          {isDoubles ? "Пари" : "Гравці"} різних груп між собою не зустрічаються, і їхні результати
          напряму не порівнюються — кожна група має власну таблицю «Матчів»/«Перемог».
        </p>
        <p className="text-muted-foreground">
          Якщо пізніше адмін додасть матчі плей-офф між переможцями різних груп (наприклад, Фінал,
          За 3 місце), у турнірі з&apos;явиться «Підсумкова таблиця» з реальними місцями по
          всьому турніру — а не лише в межах своєї групи.
        </p>
      </div>
    </>
  );
}

function SeededSplitRules() {
  if (useLocale() === "en") {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Tournament format: by seeding</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-sm">
          <p>Players are split into “seeded” and “unseeded” — an admin marks the seeds in the tournament roster.</p>
          <p>
            Seeded players play a round robin only among themselves (the <span className="font-medium">Gold</span>{" "}
            table), unseeded players only among themselves (the <span className="font-medium">Silver</span> table);
            seeded and unseeded players don&apos;t meet.
          </p>
          <p className="text-muted-foreground">
            Used when the players&apos; levels differ noticeably, so that matches within each subgroup are
            competitive rather than one-sided wins of the strong over the weak.
          </p>
        </div>
      </>
    );
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Формат турніру: За сіяністю</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          Гравців поділено на «сіяних» і «несіяних» — адмін позначає сіяність вручну в ростері
          турніру.
        </p>
        <p>
          Сіяні грають круговою системою лише між собою (таблиця <span className="font-medium">Gold</span>
          ), несіяні — лише між собою (таблиця <span className="font-medium">Silver</span>); сіяні й
          несіяні один з одним не зустрічаються.
        </p>
        <p className="text-muted-foreground">
          Використовується, коли рівень гравців у турнірі помітно різний, щоб забезпечити
          конкурентні матчі в межах кожної підгрупи, а не односторонні перемоги сильних над слабкими.
        </p>
      </div>
    </>
  );
}

function Groups12PlayoffRules() {
  if (useLocale() === "en") {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Tournament format: 4 groups of 3 + playoff</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-sm">
          <p>
            <span className="font-medium">Group stage.</span> 4 groups (A–D) of 3 players. Seeded and unseeded
            players are spread across the groups randomly but evenly: with 4 seeds — 1 seed per group, with 8 seeded
            and 4 unseeded — 2 seeded and 1 unseeded per group. Within a group everyone plays everyone.
          </p>
          <p>
            <span className="font-medium">Playoff for places 1–4.</span> Quarterfinals: winner of group A vs
            runner-up of group C, winner of group C vs runner-up of group A, winner of group B vs runner-up of group
            D, winner of group D vs runner-up of group B. Quarterfinal winners play the semifinals, semifinal winners
            play the final, and the semifinal losers play for 3rd place.
          </p>
          <p>
            <span className="font-medium">Matches for places 5–8.</span> Quarterfinal losers play each other (the
            consolation semifinal); the winners of those matches play for 5th place, the losers for 7th.
          </p>
          <p>
            <span className="font-medium">Places 9–12.</span> The players who finished 3rd in their groups play a
            mini round robin among themselves, which decides places 9–12.
          </p>
          <p className="text-muted-foreground">
            All bracket matches are created right after the group stage and filled with players automatically as
            soon as the matches/groups that feed them are finished.
          </p>
        </div>
      </>
    );
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Формат турніру: 4 групи по 3 + плей-офф</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          <span className="font-medium">Груповий етап.</span> 4 групи (A-D) по 3 гравці. Сіяні й
          несіяні розподіляються по групах випадково, але порівну: при 4 сіяних — по 1 сіяному в
          кожній групі, при 8 сіяних і 4 несіяних — по 2 сіяних і 1 несіяному. Усередині групи
          кожен грає з кожним.
        </p>
        <p>
          <span className="font-medium">Плей-офф за 1-4 місце.</span> Чвертьфінали: 1-ше місце
          групи A проти 2-го місця групи C, 1-ше місце групи C проти 2-го місця групи A, 1-ше
          місце групи B проти 2-го місця групи D, 1-ше місце групи D проти 2-го місця групи B.
          Переможці чвертьфіналів грають у півфіналі, переможці півфіналів — у фіналі, програвші
          півфіналів — у матчі за 3-тє місце.
        </p>
        <p>
          <span className="font-medium">Матчі за 5-8 місце.</span> Програвші чвертьфіналів
          грають між собою (втішний півфінал); переможці цих матчів зустрічаються за 5-те місце,
          програвші — за 7-ме.
        </p>
        <p>
          <span className="font-medium">Місця 9-12.</span> Гравці, що посіли 3-тє місце у своїх
          групах, грають міні-турнір між собою (кожен з кожним) — за його підсумками визначаються
          місця 9-12.
        </p>
        <p className="text-muted-foreground">
          Усі матчі сітки створюються одразу після групового етапу і заповнюються учасниками
          автоматично, щойно відповідні матчі/групи завершені.
        </p>
      </div>
    </>
  );
}

/**
 * Explains, in plain language, which randomizer-shaped format actually
 * produced this tournament's structure - not just for admins, since a
 * player/spectator often can't tell "who plays whom" from the standings
 * tables alone (e.g. why don't the top two groups' leaders ever meet?).
 * Content is picked by `kind` (see FormatRulesKind's own doc comment for
 * how it's detected) rather than being hardcoded to one format the way this
 * component originally only covered GROUPS_12_PLAYOFF.
 */
export function FormatRulesButton({ kind, format }: { kind: FormatRulesKind; format: TournamentFormat }) {
  const t = useT();
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <InfoIcon /> {t("Правила формату", "Format rules")}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        {kind === "GROUPS_12_PLAYOFF" && <Groups12PlayoffRules />}
        {kind === "CUSTOM_GROUPS" && <GroupsRules format={format} />}
        {kind === "SEEDED_SPLIT" && <SeededSplitRules />}
      </DialogContent>
    </Dialog>
  );
}
