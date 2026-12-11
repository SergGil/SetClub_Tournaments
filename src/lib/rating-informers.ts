import type { Locale } from "@/lib/i18n/locale";
import { PROVISIONAL_MATCH_THRESHOLD } from "@/lib/rating/ratings-data";

/**
 * The collapsible "how is this calculated" explainers under the /rating and
 * /padel/rating tables, in both languages. Both pages show the same text; the
 * padel page only leaves out the "Категорія" (women's pool) section
 * (`withPoolSection: false`).
 *
 * `id` is stable across languages - the page pre-opens "missing" for a
 * logged-in player who isn't in the table.
 */
export type InformerSection = { id: string; title: string; body: string };

type Options = { withPoolSection: boolean };

function genderSection(locale: Locale): InformerSection {
  return locale === "en"
    ? {
        id: "gender",
        title: "What the “Gender” switch means",
        body: "Under “All”, the “Gender” switch only narrows the list: each player's rating is still calculated from all of their matches, exactly as without the filter, while places and position-change arrows are recalculated among players of the selected gender. Players with no gender set are listed under “Men”.",
      }
    : {
        id: "gender",
        title: "Що означає перемикач «Стать»",
        body: "У категорії «Усі» перемикач «Стать» лише звужує список: рейтинг кожного гравця рахується за всіма його матчами, як і без фільтра, а місця й стрілки зміни позиції перераховуються серед гравців обраної статі. Гравці без вказаної статі потрапляють до «Чоловіки».",
      };
}

/** Glicko-2 / OpenSkill explainers. */
export function ratingInformerSections(locale: Locale, { withPoolSection }: Options): InformerSection[] {
  const en = locale === "en";
  const sections: InformerSection[] = [
    en
      ? {
          id: "what",
          title: "What the rating is",
          body: "The rating is a number that shows a player's approximate strength based on the results of all their matches, not just the number of wins. Beating a strong opponent raises the rating more than beating a weaker one; losing to a strong opponent lowers it less than losing to a weaker one.",
        }
      : {
          id: "what",
          title: "Що таке рейтинг",
          body: "Рейтинг — це число, яке показує приблизну силу гравця на основі результатів усіх його матчів, а не лише кількості перемог. Перемога над сильним суперником піднімає рейтинг більше, ніж перемога над слабшим; поразка від сильного суперника опускає його менше, ніж поразка від слабшого.",
        },
  ];
  if (withPoolSection) {
    sections.push(
      en
        ? {
            id: "pool",
            title: "What the “Category” switch means",
            body: "Tournaments an admin marked as “women's” don't count towards the club's general rating — a separate rating is calculated for them under the same rules (SET.club, Glicko-2, OpenSkill). The “All” / “Women's” switch shows one of these two independent ratings; a player who played in both regular and women's tournaments appears in both tables, with a separate result in each.",
          }
        : {
            id: "pool",
            title: "Що означає перемикач «Категорія»",
            body: "Турніри, позначені адміном як «жіночі», не враховуються в загальному рейтингу клубу — для них рахується окремий рейтинг за тими самими правилами (SET.club, Glicko-2, OpenSkill). Перемикач «Усі» / «Жіночий» показує один із цих двох незалежних рейтингів; гравець, який грав і в звичайних, і в жіночих турнірах, з'являється в обох таблицях зі своїм окремим результатом у кожній.",
          },
    );
  }
  sections.push(genderSection(locale));
  sections.push(
    ...(en
      ? [
          {
            id: "compare",
            title: "Why singles and doubles ratings can't be compared",
            body: "Singles and doubles ratings are calculated with two different mathematical methods and are shown in a similar range of numbers only for convenience — that doesn't make them comparable. Compare singles ratings only with singles, and doubles only with doubles.",
          },
          {
            id: "games",
            title: "How the game score counts",
            body: "Winning in two sets 6:0 each raises the rating more than a 7:6 win in a deciding set — the system takes into account not just the fact of winning, but how convincing the win was.",
          },
          {
            id: "stability",
            title: "Why the rating is less stable for new or infrequent players",
            body: "Next to the rating there is a '±...' mark — it shows how unsure the system still is about the player's real level. The more matches a player has played recently, the less a single result moves their rating.",
          },
          {
            id: "doubles-split",
            title: "How a rating change is split between doubles partners",
            body: "In a doubles match there's no direct way to tell which of the two partners deserves more 'credit' for the win — so the rating change is split between them. If an admin marked one of the partners as seeded beforehand (whether the pair was made by the randomizer or by an admin manually), the seeded player gets ~60% of the change for the match result and the unseeded one ~40%, both up for a win and down for a loss. If both partners are seeded or both unseeded, there's no such signal, and the change is split by how unsure the system still is about each of the two players (the same '±' mark — a newcomer in the pair 'moves' more with the match result than the experienced partner next to them).",
          },
          {
            id: "inactivity",
            title: "Why a break doesn't affect the doubles rating the way it affects singles",
            body: "The singles rating gradually becomes less precise (the '±' mark grows) if a player doesn't play tournaments for a long time. The doubles rating doesn't do that — it only changes when the player actually plays a match.",
          },
          {
            id: "missing",
            title: "Why I'm not in the table",
            body: "The rating counts only completed matches of the selected format — a player who hasn't played a single completed singles (or doubles) match yet simply doesn't appear in this table yet. They'll appear right after their first completed match of that format.",
          },
          {
            id: "provisional",
            title: "Why some players have no rank number",
            body: `Players who have played fewer than ${PROVISIONAL_MATCH_THRESHOLD} completed matches of this format don't have enough data yet for a reliable estimate of their strength — even one unexpected result could change their rating a lot. They're shown in a separate list below the main table, without a rank, and move into it automatically once they reach the required number of matches.`,
          },
        ]
      : [
          {
            id: "compare",
            title: "Чому одиночний і парний рейтинги не можна порівнювати",
            body: "Одиночний і парний рейтинг рахуються двома різними математичними методами і показані в схожому діапазоні чисел лише для зручності — це не означає, що вони порівнянні. Порівнювати можна тільки одиночний рейтинг з одиночним, і парний з парним.",
          },
          {
            id: "games",
            title: "Як враховується рахунок геймів",
            body: "Перемога в двох сетах з рахунком 6:0 кожен піднімає рейтинг сильніше, ніж перемога 7:6 у вирішальному сеті — система враховує не лише сам факт перемоги, а й те, наскільки впевненою вона була.",
          },
          {
            id: "stability",
            title: "Чому в нових або тих, хто рідко грає, рейтинг менш стабільний",
            body: "Поруч із рейтингом стоїть позначка '±...' — вона показує, наскільки система ще не впевнена в реальному рівні гравця. Що більше матчів гравець зіграв нещодавно, то менше коливається його рейтинг від одного результату.",
          },
          {
            id: "doubles-split",
            title: "Як зміна рейтингу ділиться між партнерами в парі",
            body: "У парному матчі неможливо напряму визначити, хто з двох партнерів заслуговує більше 'заслуги' за перемогу — тож зміна рейтингу ділиться між ними. Якщо адмін заздалегідь позначив одного з партнерів сіяним (незалежно від того, склав пару рандомайзер чи адмін вручну), сіяний отримує ~60% зміни за результат матчу, несіяний — ~40%, і в плюс за перемогу, і в мінус за поразку. Якщо в парі обидва сіяні або обидва несіяні — такого сигналу немає, і зміна ділиться за тим, наскільки система ще не впевнена в кожному з двох гравців (та сама позначка '±' — новачок у парі 'рухається' сильніше за результатом матчу, ніж досвідчений партнер поруч).",
          },
          {
            id: "inactivity",
            title: "Чому парний рейтинг не змінюється від перерви так, як одиночний",
            body: "Одиночний рейтинг поступово стає менш точним (позначка '±' зростає), якщо гравець довго не грає турніри. Парний рейтинг цього не робить — він змінюється лише тоді, коли гравець фактично зіграв матч.",
          },
          {
            id: "missing",
            title: "Чому мене немає в таблиці",
            body: "Рейтинг рахується лише за завершеними матчами обраного формату — гравець, який ще не зіграв жодного завершеного одиночного (чи парного) матчу, просто ще не з'являється в цій таблиці. Він з'явиться одразу після першого завершеного матчу цього формату.",
          },
          {
            id: "provisional",
            title: "Чому в деяких гравців немає номера в рейтингу",
            body: `Гравці, які зіграли менше ${PROVISIONAL_MATCH_THRESHOLD} завершених матчів цього формату, ще не мають достатньо даних для надійної оцінки сили — навіть один несподіваний результат може сильно змінити їхній рейтинг. Такі гравці показані окремим списком нижче основної таблиці, без номера місця, і автоматично переходять у неї, щойно наберуть потрібну кількість матчів.`,
          },
        ]),
  );
  return sections;
}

/** SET.club points explainers. */
export function setClubInformerSections(
  format: "singles" | "doubles",
  locale: Locale,
  { withPoolSection }: Options,
): InformerSection[] {
  const en = locale === "en";
  const placeFormula: InformerSection = en
    ? {
        id: "place-points",
        title: "How points for a place are awarded",
        body:
          format === "doubles"
            ? "If N pairs play in a tournament, the pair that finishes in place k gets 2 × (N − k + 1) points. For example, in a 6-pair tournament the winner gets 12 points, second place 10, third 8, and so on down to 2 points for last place. The bigger the tournament, the more points a win in it is worth."
            : "If N players are registered for a tournament, the player who finishes in place k gets 2 × (N − k + 1) points. For example, in a 12-player tournament the winner gets 24 points, second place 22, third 20, and so on down to 2 points for last place. The bigger the tournament, the more points a win in it is worth.",
      }
    : {
        id: "place-points",
        title: "Як нараховуються бали за місце",
        body:
          format === "doubles"
            ? "Якщо в турнірі грає N пар, пара, що посіла місце k, отримує 2 × (N − k + 1) балів. Наприклад, у турнірі з 6 пар переможець отримує 12 балів, друге місце — 10, третє — 8, і так далі до 2 балів за останнє місце. Що більший турнір, то більше балів дає перемога в ньому."
            : "Якщо в турнірі зареєстровано N учасників, гравець, що посів місце k, отримує 2 × (N − k + 1) балів. Наприклад, у турнірі на 12 учасників переможець отримує 24 бали, друге місце — 22, третє — 20, і так далі до 2 балів за останнє місце. Що більший турнір, то більше балів дає перемога в ньому.",
      };
  const sections: InformerSection[] = [
    en
      ? {
          id: "setclub",
          title: "What SET.club is",
          body: 'SET.club is an alternative way to calculate the rating, simpler than Glicko-2/OpenSkill: instead of estimating a player\'s "true strength", it simply awards points for the place a player (or pair) finished in a tournament. It\'s more of a club standings table for the season than a statistical estimate of playing level.',
        }
      : {
          id: "setclub",
          title: "Що таке SET.club",
          body: "SET.club — альтернативний спосіб рахувати рейтинг, простіший за Glicko-2/OpenSkill: замість оцінки \"справжньої сили\" гравця він просто нараховує бали за місце, яке гравець (чи пара) посів у турнірі. Це радше турнірна таблиця клубу за сезон, ніж статистична оцінка рівня гри.",
        },
  ];
  if (withPoolSection) {
    sections.push(
      en
        ? {
            id: "pool",
            title: "What the “Category” switch means",
            body: "Tournaments an admin marked as “women's” don't count towards the club's general rating — a separate rating is calculated for them under the same rules. The “All” / “Women's” switch shows one of these two independent ratings.",
          }
        : {
            id: "pool",
            title: "Що означає перемикач «Категорія»",
            body: "Турніри, позначені адміном як «жіночі», не враховуються в загальному рейтингу клубу — для них рахується окремий рейтинг за тими самими правилами. Перемикач «Усі» / «Жіночий» показує один із цих двох незалежних рейтингів.",
          },
    );
  }
  sections.push(genderSection(locale), placeFormula);
  if (format === "doubles") {
    sections.push(
      en
        ? {
            id: "seeded-points",
            title: "Why the seeded partner gets more points",
            body: "A pair's points are split equally between the partners, except in one case: if one player in the pair is seeded and the other isn't, the seeded player (the one the admin considers stronger) gets the pair's points in full and the unseeded one gets half. If both partners are seeded or both unseeded, there's no signal of who is stronger, and both partners get the full points.",
          }
        : {
            id: "seeded-points",
            title: "Чому сіяний партнер отримує більше балів",
            body: "Бали пари діляться між партнерами нарівно, окрім одного випадку: якщо в парі один гравець сіяний, а інший — ні, сіяний (той, кого адмін вважає сильнішим) отримує бали пари повністю, несіяний — половину. Якщо в парі обидва сіяні або обидва несіяні — сигналу, хто сильніший, немає, і бали отримують обидва партнери повністю.",
          },
    );
  }
  sections.push(
    en
      ? {
          id: "place",
          title: "How the place in a tournament is determined",
          body: `First by the playoff results (the Final, matches for 3rd/5th/7th/9th/11th place), if there is a playoff — the winner of the Final always takes 1st place, and so on. Those whose place the playoff didn't decide (for example, a tournament with no playoff at all, or someone who went out without a match for a specific place) are ranked by the group-stage table${format === "singles" ? " (in the “4 groups of 3 + playoff” format, places 9-12 are decided by a separate mini-group, not by the whole tournament)" : ""}.`,
        }
      : {
          id: "place",
          title: "Як визначається місце в турнірі",
          body: `Насамперед за результатами плей-офф (Фінал, матчі за 3/5/7/9/11 місце), якщо він є — переможець Фіналу завжди займає 1 місце, і так далі. Ті, чиє місце плей-офф не визначив (наприклад, турнір узагалі без плей-офф, або хтось вибув без матчу за конкретне місце), ранжуються за таблицею групового етапу${format === "singles" ? " (для формату «4 групи по 3 + плейофф» місця 9-12 визначаються за окремою міні-групою, а не всім турніром)" : ""}.`,
        },
    en
      ? {
          id: "rolling",
          title: "What “Overall” means",
          body: "By default the table shows points for the last 52 weeks — just like the official ATP ranking: the points for each tournament count for exactly 52 weeks from that tournament's date and then “expire” on their own, with no sudden reset on 1 January. The switch next to it also lets you see the points for a single calendar year.",
        }
      : {
          id: "rolling",
          title: "Що означає «Загальний»",
          body: "За замовчуванням таблиця показує бали за останні 52 тижні — так само, як офіційний рейтинг ATP: бали за кожен турнір діють рівно 52 тижні від дати цього турніру, а тоді автоматично «згорають» самі, без різкого обнулення 1 січня. Перемикач поруч додатково дозволяє подивитись бали за окремий календарний рік.",
        },
  );
  return sections;
}
