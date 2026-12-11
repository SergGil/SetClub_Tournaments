/** `nameEn`/`bioEn` are the English version's (docs/I18N.md); names transliterated the way the photo files already spell them. */
export type TennisCoach = { name: string; nameEn: string; photo: string; bio: string[]; bioEn: string[] };

// Lives here rather than inside /tennis/coaches/page.tsx because that page's
// search description (section-seo.ts) names the coaches too - one list, so a
// new or departing coach can't leave Google showing a stale name.
export const TENNIS_COACHES: TennisCoach[] = [
  {
    name: "Іоганов Денис",
    nameEn: "Denys Iohanov",
    photo: "/coaches/denys-iohanov.png",
    bio: [
      "Сімнадцятиразовий переможець турніру «Дружній» в Одесі",
      "Має 17-річний досвід гри",
      "Готовий допомогти покращити ваші навички та впевненість на корті",
      "Індивідуальний підхід та захоплюючі тренування для будь-якого рівня підготовки",
    ],
    bioEn: [
      "Seventeen-time winner of the Druzhnii tournament in Odesa",
      "17 years of playing experience",
      "Ready to help you improve your skills and your confidence on court",
      "A personal approach and engaging sessions for players of any level",
    ],
  },
  {
    name: "Кулєш Ірина",
    nameEn: "Iryna Kulesh",
    photo: "/coaches/iryna-kulesh.jpg",
    bio: [
      "Учасниця та фіналістка міських змагань в одиночному та парному розрядах",
      "Закохана у теніс вже 17 років",
      "Бажає передавати свої знання та досвід усім відданим цьому спорту",
    ],
    bioEn: [
      "Competitor and finalist of city championships in singles and doubles",
      "In love with tennis for 17 years",
      "Keen to pass on her knowledge and experience to everyone devoted to the sport",
    ],
  },
  {
    name: "Чаура Ліна",
    nameEn: "Lina Chaura",
    photo: "/coaches/lina-chaura.jpg",
    bio: [
      "Учасниця та переможниця міських змагань в одиночному, парному та змішаному розрядах",
      "Займається великим тенісом вже більше 20 років",
      "Прагне закохати всіх бажаючих у цю неймовірну гру",
    ],
    bioEn: [
      "Competitor and winner of city championships in singles, doubles and mixed doubles",
      "Has been playing tennis for more than 20 years",
      "Wants everyone who is curious to fall in love with this incredible game",
    ],
  },
];
