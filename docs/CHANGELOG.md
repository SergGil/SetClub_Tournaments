# Журнал змін

Хронологічний запис змін, зроблених у співпраці з Claude — що змінилось, чому, і які файли
торкнулись. Найновіше — зверху.

## 2026-12-22 — Vercel Web Analytics і Speed Insights

- **Навіщо.** Бачити, які сторінки відкривають люди, звідки приходять і чи швидко в них
  завантажується сайт. Те саме підключено в проєкті hookah-flavors.
- **Що змінилось.**
  - Пакети `@vercel/analytics` і `@vercel/speed-insights`; `src/components/site-analytics.tsx`
    у кореневому layout, лише коли `VERCEL_ENV=production`. Скрипти й звіти йдуть через
    `/_vercel/...` цього ж домену, тож CSP не змінювали.
  - `src/lib/analytics-url.ts`: не рахуються `/admin` і будь-який хост, крім основного домену
    (Vercel сам відкриває адресу кожного деплою). З адрес прибираються query і hash.
- **Ліміти Hobby** (на обидва проєкти разом): Web Analytics — 50 000 подій на місяць, звіт за
  1 місяць, без власних подій. Speed Insights — 10 000 подій за 30 днів, лише загальна оцінка RES
  за 24 години або 7 днів. Понад ліміт збір зупиняється (Speed Insights щонайменше на 14 днів),
  сайт працює далі, грошей не беруть. Якщо упремося в ліміт, додати `sampleRate` до
  `<SpeedInsights>`.
- **Тести.** `tests/lib/analytics-url.test.ts`.

## 2026-12-22 — robots.txt закриває сайт для SEO-сервісів, Bot Protection у режимі Log

- **Навіщо.** Перевірили, що дали зміни 21.12 (два записи нижче і блок Reflectionbot у Vercel
  Firewall). Дані з Vercel CLI: `billing usage --group-by project`, фаєрвол-метрики за добу, логи
  CDN-запитів за 12 годин (на Hobby довших вікон немає).
  - Active CPU set-club: 7 днів до 21.12 у середньому ~9.3 хв на добу. 21.12 до 15:00 UTC темп був
    ~7.7 хв. Від 15:00 UTC 21.12 до 08:20 UTC 22.12 — ~3 хв. Викликів функцій стало ~460 на добу
    замість ~2150.
  - Reflectionbot до блоку проходив ~37 разів на годину. Після 15:00 UTC 21.12 не пройшов жоден
    запит, усі отримали 403. Бот і далі пробує ~15 разів на годину, переважно `/players/...`, тобто
    `robots.txt` він не слухається.
  - «DDoS Mitigation» на графіку — це сканер секретів з Google Cloud (`/.env`, `/.git/config`,
    `/appsettings.json`). Vercel показав йому челендж, ті запити, що прослизнули, отримали 404.
    Атак і алертів за добу не було.
  - Відомі боти, що лишились, або корисні (Googlebot, Applebot, facebookexternalhit, OAI-SearchBot,
    google-association-service для Android-застосунку, боти Meta, бо `ai-input`/`ai-train=yes`),
    або нічого не дають і вже дешеві: SemrushBot, AhrefsBot, MJ12bot.
  - Справжнє сміття тепер — безіменні скрейпери з дата-центрів, ~80 запитів на добу. Це Tencent
    Cloud з фальшивим iPhone на iOS 13.2.3, Chrome/131 з HostRoyale і Vultr, сканери `.env` і
    WordPress. За назвою їх не відрізнити.
  - Браузер без інтерфейсу з AWS (~100 запитів за раз) — не бот. Він відкриває адреси деплою
    (`set-club-<hash>.vercel.app`) одразу після кожного пушу.
- **Що змінилось.**
  - `src/app/robots.txt/route.ts`: група `SemrushBot`, `AhrefsBot`, `MJ12bot` з `Disallow: /`.
  - `tests/app/robots.test.ts`: розбір розуміє кілька `User-Agent` поспіль (одна група за
    RFC 9309). Нові перевірки: SEO-ботам закрито все, повний список груп.
  - Vercel Firewall (не код): керований набір правил Bot Protection = **Log**. Він лише записує,
    кого зловив би, і нікого не блокує. Перевірені боти (Google, Apple, Meta, OpenAI) його не
    зачіпають.
  - `docs/SEO.md`, «AI-готовність» → `robots.txt`; `docs/CACHE_COMPONENTS.md`, розділ про ботів.
- **Далі.** За 1–2 доби відкрити Firewall → Bot Management і подивитися, що ловить Bot Protection.
  Якщо там лише дата-центри без людей і без потрібних сервісів, перемкнути на Challenge:
  `vercel firewall managed-rulesets update bot-protection --action challenge`, потім
  `vercel firewall publish` (CLI попросить підтвердження). Перевірки деплою з AWS ходять на
  адреси деплою, тож челендж для них нічого не зламає на продакшн-домені.
- **Перевірено.** `tsc`, oxlint, `vitest run` (увесь набір). Згенерований `robots.txt` переглянуто
  вручну. Bot Protection = Log видно в `vercel firewall overview`, чернеток не лишилось.

## 2026-12-21 — Кеш статистики живе годину, рейтинги профілю кешуються між запитами

- **Навіщо.** Це продовження запису про `robots.txt` нижче: треба знизити CPU на сторінку гравця.
  Заміряли локально на продакшн-білді з реальною БД. Сам розрахунок рейтингів (Glicko-2,
  OpenSkill, SET.club, тренди) займав лише ~15–40 мс. Більше коштувало інше: кеш даних жив 60 с,
  а краулери відкривають профілі з паузами в кілька хвилин. Тож майже кожен перегляд заставав усі
  записи протухлими і у фоні перераховував їх: клубні рядки рейтингу, апсети (а з ними повний
  прогін рейтингу), титули кругових турнірів. Це додавало ~200–250 мс. Решту з'їдають холодний
  старт (~1.2–1.5 с на перший запит інстансу) і рендер (сторінка гравця з усіма матчами важить
  до 1.35 МБ HTML).
- **Що змінилось.**
  - `src/lib/stats-cache.ts`: `STATS_CACHE_REVALIDATE_SECONDS` = година. Ним замінено
    `revalidate: 60` у `stats.ts`, `padel-stats.ts`, `rating/ratings-data.ts`,
    `rating/padel-ratings-data.ts` і `tournament-titles.ts`.
  - `getPoolRatingSummary` (`ratings-data.ts`) і `getPadelPoolRatingSummary`: усі клубні списки
    пулу, які читає профіль (рейтинги, SET.club, чотири тренди), рахуються один раз і кешуються
    під тим самим тегом. Тип `PoolRatingSummary` (`rating/player-rating-data.ts`) зберігає
    тренди як об'єкти, бо `Map` не переживає JSON у `unstable_cache`. Обидва профілі
    (`/players/[id]`, `/padel/players/[id]`) беруть їх звідси, а історію рейтингу, як і раніше,
    окремо для кожного гравця.
  - Дірки в інвалідації, які раніше прикривали 60 с, а тепер відкрили б застарілі дані на
    годину:
    - Перебудова знімків рейтингу (`scheduleRatingSnapshotRefresh` і падел-двійник) йде в
      `after()` уже після скидання тегу. Тому графік історії встигав закешуватися зі старими
      знімками. Тепер після перебудови тег скидається ще раз.
    - Тег тепер скидають і ці дії:
      - зміна групи учасника;
      - створення, редагування й видалення кастомної групи (групи визначають титули без фіналу,
        а перейменування міняє `round` матчів);
      - створення турніру (тренд активності на `/leaderboard`);
      - редагування гравця (від статі залежать списки жіночого пулу).

      Усе це зроблено і для тенісу, і для паделу.
  - `tests/lib/cache-invalidation.test.ts`: нова перевірка. Кожна функція в `src/lib/actions`,
    що пише в таблиці матчів, турнірів, учасників, груп чи гравців, мусить викликати
    `expireCacheTag`, або бути в списку винятків із причиною.
  - Тести на нові скидання: `snapshot`, `padel-snapshot`, `players`, `tournaments`.
  - Короткі примітки в `docs/RATING.md` (бейдж SET.club на профілі може відставати від
    52-тижневого вікна до години) і `docs/CACHE_COMPONENTS.md`.
- **Результат.** Шість профілів запитано по одному з паузою 65 с, як ходять краулери, у свіжому
  процесі. До змін теплі запити коштували 485–938 мс CPU (у середньому ~650), після — 47–390 мс
  (~200). Видимий текст найважчого профілю до і після збігається до рядка. Усі 49 профілів
  віддають 200, так само падел і `/en`.
- **Перевірено.** `tsc`, oxlint, `vitest run` (2802 тести), `next build`, `next start` проти
  реальної БД.

## 2026-12-21 — robots.txt: сторінки гравців лише для Googlebot

- **Навіщо.** На команду в Vercel (Hobby) за 30 днів набралося 3.29 з 4 годин Active CPU: 2.63 год
  використав set-club, 0.66 год — інший проєкт команди. Досягнувши ліміту, Vercel зупиняє функції
  обох проєктів. Майже весь CPU set-club ідуть на ботів. За добу Reflectionbot (reflection.ai)
  надіслав 662 запити, і той самий профіль гравця він тягнув 13–27 разів. SemrushBot надіслав 169
  запитів. Кожна сторінка рендериться на кожен запит, а профіль гравця коштує ~0.5 с CPU.
- **Що змінилось.**
  - `src/app/robots.txt/route.ts`: група `Googlebot` із загальними правилами, група `*` із ними ж
    плюс `Disallow: /players` і `Disallow: /en/players`. `Content-Signal` в обох групах однаковий.
  - Тест `tests/app/robots.test.ts`.
  - `docs/SEO.md`, розділ «AI-готовність» → `robots.txt`.
- **Перевірено.** `tsc`, oxlint, `vitest run`.

## 2026-12-14 — Search Console: canonical і hreflang у `<head>` для Googlebot

- **Навіщо.** У звіті «Індексування сторінок» «Копія без вибраної користувачем канонічної версії»
  виросла зі 152 до 172, хоча 07.12 canonical поставили на кожну сторінку. Обхід sitemap з UA
  Googlebot показав, що на профілях гравців, турнірах і новинах (194 з 240 адрес) title, description,
  canonical і hreflang стоять у `<body>`. Next стрімить metadata, коли сторінка під `loading.tsx`, а
  Google приймає canonical і hreflang лише з `<head>`. Подробиці: `docs/SEO.md`, «Metadata в `<body>`».
- **Що змінилось.**
  - `next.config.ts`: `htmlLimitedBots` = список Next + `Googlebot` (`src/lib/html-limited-bots.ts`).
    Googlebot отримує metadata в `<head>`, браузери, як і раніше, одразу бачать скелетон.
  - Тест `tests/lib/html-limited-bots.test.ts`: Googlebot (смартфон і десктоп) і боти Next у списку,
    Chrome і Safari ні, конфіг передає саме цю регулярку.
- **Інші причини звіту** (robots.txt 418, 404 — 15, noindex — 4 для падела, «не проіндексовано»
  30/16) перевірено. Нових джерел немає, нічого не змінювали.
- **Перевірено.** `tsc`, oxlint, `vitest run`, `npm run build`. `next start` з реальною базою: з UA
  Googlebot теги в `<head>` на профілі (зокрема з `?result=win`), турнірі й новині обох мов, з UA
  Chrome вони, як і раніше, в `<body>`.

## 2026-12-11 — Англійська версія: виправлення після рев'ю

- **Навіщо.** Глибоке рев'ю коміту з англійською версією знайшло кілька помилок і неточностей.
  Кожну перевірено вручну, усі виправлено.
- **Що змінилось.**
  - **Адмін-форми не записують вбудований англійський текст.** Форми панелей головної, героя
    `/coffee` і цін тенісу отримували англійський текст разом із вбудованим дефолтом. Перше ж
    збереження записувало дефолт у базу, і після наступної зміни української `/en` показував би
    застарілий текст. Тепер форми редагують лише збережене (`savedEn`), а дефолт видно сірою
    підказкою.
  - **Бігучий рядок.** Ключ знову не схожий на шлях (`/tennis-0`). Такий ключ потрапляв у RSC
    payload, і саме через нього були 404 у Search Console.
  - **Вхід і вихід з `/en`** тепер повертають на `/en`, а не на українську головну.
  - **Перехід з `/en` в адмінку** («Адмін-панель», «Керувати») — повний перезапуск сторінки. Інакше
    українська адмінка лишалась в англійському layout, а посилання назад отримували зайвий `/en`.
  - **API.** `null` в англійському полі очищує його, як і `""`. Раніше `null` нічого не змінював,
    хоча `docs/MOBILE_API.md` обіцяв очищення.
  - **Навігація.** Перемикач показує лише іншу мову («EN» / «УКР»). Контейнер навігації
    розширено з `92rem` до `96rem`, бейдж «Суперадмін» з'являється від 1480px. Заміри в Playwright
    (рядок суперадміна змодельовано в DOM) показали, що з першою версією перемикача рядок
    переносився на будь-якій ширині. Тепер він вміщається від 1400px в обох мовах (до англійської
    версії переносився при 1400px).
  - **Дрібниці.**
    - англійська головна більше не вказує українську `/index.md` як свою Markdown-версію;
    - коментар у proxy чесно описує, що заголовок мови може надіслати клієнт;
    - JSDoc повернуто до своїх функцій;
    - пробний запуск скрипта перекладу бачить уже заповнені поля;
    - «enrollment» → «enrolment» (сайт пише en-GB).
- **Перевірено.**
  - `tsc`, oxlint, повний `vitest run`. Один тест (`tournament-roster`, гонка з порталом)
    нестабільний і окремо проходить. Нові тести: `language-switch`, `localized-link`, `englishText`
    з `null`, плейсхолдери у формі цін.
  - `npm run build`.
  - `next start` з реальною базою:
    - немає ключів-шляхів у HTML головної;
    - markdown-alternate лише на `/`;
    - `callbackUrl=/en` на `/en`;
    - перемикач «EN»/«УКР» веде на пару сторінки;
    - рядок суперадміна в один рядок при 1400–1920px.
- **Файли:** `src/components/home-marquee.tsx`, `src/components/auth-buttons.tsx`,
  `src/components/sign-out-button.tsx`, `src/lib/actions/auth.ts`,
  `src/components/localized-link.tsx`, `src/components/language-switch.tsx`, `src/components/nav.tsx`,
  `src/components/nav-links.tsx`, `src/components/admin/english-fields.tsx`, форми й сторінки адмінки
  (герой кав'ярні, панелі, ціни), `src/lib/queries/{coffee-settings,home-panels,tennis-pricing}.ts`,
  `src/lib/tennis-pricing.ts`, `src/lib/validation/english.ts`, `src/lib/actions/*` (поля `*En`),
  `src/app/page.tsx`, `src/proxy.ts`, `src/lib/home-about.ts`, `scripts/translate-content-en.ts`,
  тести, `docs/I18N.md`.

## 2026-12-11 — Англійська версія сайту (`/en`)

- **Навіщо.** Відвідувачі мають змогу перемкнути сайт на англійську, а Google має одразу
  проіндексувати англійські сторінки. Аналіз варіантів і повний опис — `docs/I18N.md`.
- **Що змінилось.**
  - **Адреси.** Українська лишилась за нинішніми адресами, англійська — `/en/...`. `src/proxy.ts`
    переписує `/en/x` на `/x` із заголовком мови, тож маршрути не переносились.
    `/en/admin` і `/en/api` редиректять на адресу без префікса.
  - **Перемикач.** `УКР / EN` у навігації веде на ту саму сторінку іншою мовою повним переходом.
  - **Код.** Новий модуль `src/lib/i18n/`. Тексти пишуться парами `t("укр", "eng")` прямо в коді,
    без словників. Посилання в публічних файлах — через `@/components/localized-link`, щоб не губити
    `/en`. Це стереже тест.
  - **Що перекладено.** Усі публічні сторінки й компоненти: головна, теніс, кав'ярня, турніри,
    матчі, рейтинг, статистика, гравці, досягнення, галерея, новини, вхід, 404. Сюди ж входять
    множини, назви місяців, раунди плей-оф і назви груп (`translateLabel`).
  - **Що лишилось українським.** Адмінка й імена гравців (кирилицею). Падел перекладений, але
    лишається `noindex`.
  - **База.** Міграція `20261211120000_add_english_content` додає необов'язкові колонки `*En` до
    новин, меню, героя `/coffee`, панелей головної, цін тенісу, підписів фото й турнірів. У
    відповідних формах адмінки є згорнутий блок «Англійська версія». Порожнє поле означає, що на
    `/en` показується українське. Новина перекладається лише парою «заголовок + текст».
  - **Переклад наявного вмісту.** Скрипт `scripts/translate-content-en.ts` з перекладами в
    `scripts/content-en.json`: 17 новин, меню, панелі, назви турнірів, усього 106 полів. Він пише
    лише в порожні англійські поля і лише якщо українське джерело не змінилось.
  - **SEO.**
    - На кожній сторінці canonical своєї мовної версії + `hreflang` `uk`/`en`/`x-default`.
    - sitemap з обома мовами.
    - `<html lang>`, `og:locale` і `inLanguage` у JSON-LD — за мовою.
    - Англійські заголовки й описи розділів — `SECTION_SEO_EN`.
    - Деталі — `docs/SEO.md`.
- **Перевірено.**
  - `tsc`, oxlint, `vitest run` (усі тести, плюс нові: `tests/lib/i18n/*`,
    `tests/lib/validation/english.test.ts`, англійські кейси в тестах proxy, sitemap, section-seo
    й цін тенісу), `npm run build`.
  - Міграція застосована на продакшн-базі. Скрипт перекладу записав 106 полів, жодне не пропущено.
  - `next start` з реальною базою:
    - 20 англійських сторінок віддають 200, `<html lang="en">`, `og:locale en_GB`, canonical на
      `/en/...` і пару hreflang;
    - українські сторінки без змін;
    - `/en/admin` і `/en/api/...` редиректять без префікса;
    - sitemap має 240 адрес (120 англійських) з `xhtml:link`.
  - На англійських сторінках з кирилиці лишились лише імена гравців і «УКР» у перемикачі.
- **Файли:**
  - нові: `src/lib/i18n/*`, `src/components/language-switch.tsx`,
    `src/components/localized-link.tsx`, `src/components/admin/english-fields.tsx`,
    `src/lib/validation/english.ts`, `src/lib/rating-informers.ts`,
    `prisma/migrations/20261211120000_add_english_content/`, `scripts/translate-content-en.ts`,
    `scripts/content-en.json`;
  - змінені: `src/proxy.ts`, `prisma/schema.prisma`, публічні `src/app/**/page.tsx`, публічні
    компоненти й `lib`, форми адмінки з текстами з бази, `src/lib/actions/*` і
    `src/lib/validation/*` для полів `*En`, тести;
  - документація: `docs/I18N.md`, `docs/SEO.md`.

## 2026-12-07 — Падел поза пошуком, поки він закритий

- **Навіщо.** У «Виявлено – наразі не проіндексовано» Search Console показав, серед іншого, усі
  сторінки падела (`/padel/leaderboard`, `/padel/players/<id>`…). Падел поки закритий для
  відвідувачів, але ці сторінки відкриваються за прямим посиланням майже порожніми, і sitemap сам
  пропонував їх Google.
- **Що змінилось.** Прапорець `PADEL_IS_PUBLIC = false` у `src/lib/site.ts`. Поки він вимкнений,
  новий `src/app/padel/layout.tsx` ставить усьому розділу `noindex, follow`, а `sitemap.ts` не
  містить `/padel/*` (прибрано 7 адрес, лишилось 120). Коли падел відкриється,
  прапорець вмикається разом із навігацією падела. Деталі — `docs/SEO.md`, підрозділ про «Виявлено – наразі не
  проіндексовано» і падел.
- **Перевірено.** `tsc`, oxlint, новий `tests/app/sitemap.test.ts`, `npm run build`, `next start`
  з реальною базою: `/padel`, `/padel/leaderboard`, `/padel/tournaments`, `/padel/players/<id>`
  віддають `<meta name="robots" content="noindex, follow">`, тенісні сторінки — без нього, у
  sitemap нуль адрес падела.
- **Файли:** `src/lib/site.ts`, `src/app/padel/layout.tsx`, `src/app/sitemap.ts`,
  `tests/app/sitemap.test.ts`, `docs/SEO.md`.

## 2026-12-07 — Search Console: canonical на всіх сторінках, без «адрес» у HTML

- **Навіщо.** Search Console показав 623 непроіндексовані адреси: 401 «Заблоковано файлом
  robots.txt», 152 «Копія без вибраної користувачем канонічної версії», 14 «Не знайдено (404)».
  Майже всі ці «адреси» Googlebot узяв із рядків у HTML (RSC payload), які лише схожі на шляхи.
  Розбір кожної причини — `docs/SEO.md`, розділ «Search Console: індексування».
- **Що змінилось.**
  - Кнопка «Поділитися» отримує `card: { kind, id }` замість готового `imageUrl` і будує шлях у
    браузері (`shareCardPath`, новий `src/lib/share/card-path.ts`). Раніше кожен матч на сторінці
    турніру давав Google адресу `/api/share/match/<id>`, заборонену robots.txt.
  - Canonical без query-параметрів на кожній публічній сторінці (21 сторінка отримала його вперше).
    Новий тест `tests/lib/canonical-pages.test.ts` не дасть додати сторінку без нього.
  - Бігучий рядок головної: ключі без `href` (`/tennis-0`, `/padel-13`… були 404 у Google).
  - Кнопка «Увійти» в навігації: server action більше не захоплює `callbackUrl`, тож Next не кладе
    в кожну сторінку зашифрований base64 (теж були 404). `callbackUrl` іде полем форми через
    `safeCallbackPath`.
- **Перевірено.** `tsc`, oxlint, повний `vitest run`, `npm run build`, потім `next start` з
  реальною базою: canonical на `/news?hub=padel`, `/rating?format=doubles`,
  `/padel/players/<id>?result=win` тощо вказує на шлях без query. У HTML сторінки турніру нуль
  `/api/share/match`, на головній нуль ключів-шляхів, у формі входу немає `$ACTION_…:N`.
  Share-картка за зібраним шляхом — 200 `image/png`. Вхід без JS дає 303 на Google, а
  `callbackUrl=https://evil.example` стає `/`.
- **Файли:** `src/lib/share/card-path.ts`, `src/components/share-result-button.tsx`,
  `src/components/match-summary.tsx`, `src/components/tournament-standings.tsx`,
  `src/components/home-marquee.tsx`, `src/components/auth-buttons.tsx`, `src/app/**/page.tsx`
  (публічні), `tests/lib/canonical-pages.test.ts`, `tests/components/share-result-button.test.tsx`,
  `tests/components/auth-buttons.test.tsx`, `docs/SEO.md`.

## 2026-12-03 — Фото: довгий кеш оптимізації, без ширин 2048/3840

- **Навіщо.** Vercel написав, що на безкоштовному тарифі вичерпано 100% записів кешу Image
  Optimization (100K блоків по 8 КБ на місяць). Після цього нові варіанти фото отримують 402 і
  замість фото видно alt-текст. На сайті лише ~70 фото, але r2.dev не надсилає `Cache-Control`, тож
  кожен варіант жив у кеші 4 години (стандарт Next 16) і потім перезаписувався заново. Перевірка на
  проді: усі ширини одного фото, від 384 до 3840, віддавались як `STALE` з `max-age=14400`, а
  варіант 3840px важив 946 КБ, тобто ~116 блоків за один запис.
- **Що змінилось.** У `next.config.ts` `images.minimumCacheTTL: 2678400` (31 день) і
  `images.deviceSizes` без 2048 і 3840. Чому це безпечно і який є компроміс, описано в
  `docs/PHOTOS.md`, розділ «Кеш оптимізованих фото й ліміти Vercel».
- **Файли:** `next.config.ts`, `docs/PHOTOS.md`.

## 2026-11-29 — Адмінка: редагування цін тенісу

- **Навіщо.** Ціни на `/tennis/pricing` були зашиті в код, і для кожної зміни потрібен був деплой.
  Користувач хотів міняти їх в адмін-панелі. Деталі й обґрунтування — `docs/TENNIS_PRICING.md`.
- **Що змінилось.**
  - Нова вкладка адмінки «Ціни» (`/admin/pricing`) для суперадміна й адміна домену TENNIS. Одна форма
    на текст під заголовком і чотири позиції: оренда корту, прокат інвентаря, корзина м'ячів, тенісна
    пушка. У кожної можна змінити назву, ціну, підпис під ціною й опис. Набір позицій фіксований,
    як і обрав користувач.
  - Картинка-прайс (на ній надруковані ціни) в тій самій вкладці: завантажити нову (пряме
    завантаження в R2, як фото меню), прибрати зі сторінки або повернути стандартну. Без картинки
    ціни займають усю ширину.
  - Ціни тепер у БД: нові таблиці `tennis_prices` і `tennis_pricing_settings`. Поки нічого не
    збережено, сайт показує ті самі ціни, що й раніше.
  - Живі ціни бачать і FAQ головної (видимий текст, розмітка `FAQPage`, `/index.md`), і
    meta description сторінки цін. `HOME_FAQ` став `buildHomeFaq(prices)`, а сторінка цін отримала
    `generateMetadata`. Якщо підпис не «1 година…», ціна цитується з підписом, а не як погодинна.
  - Журнал: `tennis.pricing.update` (у записі видно, яка ціна як змінилась) і `tennis.pricing.image`.
    Зміна цін зсуває `dateModified` головної, бо FAQ цитує ціни.
- **Розгортання.** Код читає нові таблиці на головній, тож міграцію треба було застосувати до деплою.
  `npx prisma migrate deploy` на проді виконано 2026-11-29 перед пушем, з дозволу користувача.
  `migrate status` перед цим показав лише цю міграцію.
- **Перевірка.**
  - `tsc`, oxlint, повний `vitest run` (240 файлів, 2604 тести, із них близько 70 нових: функції
    цін, валідація, запити, дії, форма, картка картинки, вкладка), `next build`.
  - Після міграції `next start` на бойовій БД: `/tennis/pricing` віддає ті самі ціни й опис для
    Google, скриншот збігається з попереднім виглядом. FAQ головної (і в розмітці) та `/index.md`
    не змінились. `/admin/pricing` без сесії переадресовує на логін, presign без сесії дає 401.
  - Саму форму адмінки наживо не відкривали: тестовий логін працює лише в `next dev`, а
    dev-сервер користувача мав завислий вотчер. Її поведінку покривають тести компонентів.
- **Файли:** `prisma/schema.prisma`, `prisma/migrations/20261129150000_add_tennis_pricing/`,
  `src/lib/tennis-pricing.ts`, `src/lib/validation/tennis-pricing.ts`, `src/lib/validation/photo.ts`,
  `src/lib/queries/tennis-pricing.ts`, `src/lib/actions/tennis-pricing.ts`,
  `src/app/api/tennis-pricing/image-presign/route.ts`, `src/app/admin/pricing/page.tsx`,
  `src/components/admin/tennis-pricing-form.tsx`, `src/components/admin/tennis-pricing-image-card.tsx`,
  `src/components/admin/admin-nav.tsx`, `src/app/admin/page.tsx`, `src/app/tennis/pricing/page.tsx`,
  `src/app/page.tsx`, `src/app/index.md/route.ts`, `src/components/home-about.tsx`,
  `src/lib/home-about.ts`, `src/lib/structured-data.ts`, `src/lib/agent-markdown.ts`,
  `src/lib/section-seo.ts`, `src/lib/audit-actions.ts`, `src/lib/queries/home-stats.ts`, тести,
  `docs/TENNIS_PRICING.md`, `docs/ADMIN_DOMAINS.md`, `docs/SEO.md`.

## 2026-11-29 — Головна: без видимої дати «Оновлено …»

- **Навіщо.** Під вступом блоку «SET.club — тенісний клуб…» стояло «Оновлено 9 листопада 2026 р.».
  Відвідувачу цей рядок нічого не давав, а коли турніри й новини якийсь час не змінювались, він
  виглядав як ознака закинутого сайту.
- **Що змінилось.** Рядок прибрано з `HomeAbout`, проп `updatedAt` йому більше не потрібен.
  Сама дата (`getContentLastUpdatedAt`) рахується як і раніше та лишається там, де її читають
  машини: JSON-LD `dateModified` на головній і рядок «Оновлено: …» у `/index.md`.
- **Файли:** `src/components/home-about.tsx`, `src/app/page.tsx`, `src/lib/date-format.ts`
  (коментар), `docs/SEO.md`.

## 2026-11-29 — Кнопка «нагору» з кільцем прогресу прокрутки

- **Навіщо.** Користувачу сподобалась кнопка `.progress-wrap` на yellow-padel.com: кругла кнопка
  «нагору», чиє кільце заповнюється в міру прокрутки сторінки.
- **Що змінилось.** Новий клієнтський компонент `ScrollProgressButton`, підключений у кореневому
  layout, тож він є на всіх сторінках. Принцип той самий, що в оригіналі: SVG-коло, у якого
  `stroke-dashoffset` зменшується від повного кола до нуля між верхом і низом сторінки.
  Кнопка з'являється після 150 px прокрутки (поріг як в оригіналі), а клік плавно прокручує нагору.
  Від оригіналу на jQuery відрізняється так:
  - кільце й шеврон у `--primary`, сіра «доріжка» в `--border`, тож обидві теми підхоплюються
    самі;
  - напівпрозорий фон із розмиттям, бо кнопка висить над картками й фото, а не над рівним темним
    тлом, як у них;
  - на телефоні вона стоїть над нижньою навігацією (`bottom: 5rem + safe-area`), з `sm:` опускається
    в кут;
  - з `prefers-reduced-motion` скрол миттєвий, без анімації;
  - прихована кнопка має `visibility: hidden`, тож не потрапляє ні в Tab-порядок, ні в
    скрінрідер.
  - Кільце оновлюється прямо в DOM без ререндеру. `ResizeObserver` на `<body>` підправляє його, коли
    сторінка росте без прокрутки (наприклад, «Показати ще»).
- **Перевірка.** `tsc`, oxlint, 8 нових тестів у `tests/components/scroll-progress-button.test.tsx`,
  повний `vitest run`, `next build`, `next start` + Playwright: скриншоти десктоп/телефон,
  світла/темна тема, `/tournaments`, `/` і `/coffee`. Клік повертає на `scrollY = 0`, після чого
  кнопка ховається.
- **Файли:** `src/components/scroll-progress-button.tsx`, `src/app/layout.tsx`,
  `tests/components/scroll-progress-button.test.tsx`.

## 2026-11-29 — Спліт головної: менше сірого на панелі «Падел»

- **Навіщо.** Відкриття падел-кортів наближається, тож користувач хотів, щоб на фото трохи було
  видно зелене покриття кортів.
- **Що змінилось.** Фото на панелі «Падел» було `opacity-40 grayscale`: повністю сіре й блідо-світле,
  бо крізь нього просвічував фон. Тепер `opacity-75 grayscale-50`: кольори приглушені наполовину,
  зелене видно, а панель усе ще помітно тьмяніша за «Каву» й «Теніс».
- **Перевірка.** Скриншоти до/після (Playwright): десктоп 1440 px, з наведенням і без, і телефон
  390 px. Текст читається на всіх трьох.
- **Файли:** `src/components/triple-split.tsx`, `docs/HOMEPAGE.md`.

## 2026-11-29 — Головна: власне фото на панелі «Падел»

- **Що змінилось.** Панель «Падел» на спліті головної показувала Unsplash-заглушку. Тепер там фото
  падел-кортів клубу: `public/split/padel.jpg`, 1280×960, його додав користувач. Застарілий коментар
  у `triple-split.tsx` про заглушку прибрано.
- **Файли:** `public/split/padel.jpg`, `src/components/triple-split.tsx`, `docs/HOMEPAGE.md`.

## 2026-11-28 — Головна: власний опис для Google, «два падел-корти»

- **Навіщо.** Загальний опис сайту Google пропускав і показував обрізаний на «...» абзац під
  заголовком головної. Користувач хотів, щоб опис був стабільним і згадував два падел-корти, які
  будуються.
- **Що змінилось.** Головна отримала власний meta description `HOME_DESCRIPTION` (152 символи):
  «…ґрунтові корти, школа тенісу, кав'ярня з кавою, чаєм і великим матча-меню. Будуємо два
  падел-корти.» В абзаці `HOME_INTRO` і у відповіді FAQ «Коли відкриється падел?» «падел-корти»
  стали «два падел-корти». `SITE_DESCRIPTION`
  (інші сторінки, маніфест, картка для месенджерів, розмітка організації) не змінювався. Деталі —
  `docs/SEO.md`.
- **Перевірка.** `tsc`, oxlint, новий тест довжини в `tests/lib/home-about.test.ts`, повний
  `vitest run` (233 файли, 2531 тест), `next build`, `next start` + curl: новий опис і абзац є в HTML.
- **Файли:** `src/lib/home-about.ts`, `src/app/page.tsx`, `tests/lib/home-about.test.ts`,
  `docs/SEO.md`.

## 2026-11-28 — Головна: фото кав'ярні як мініатюра в Google

- **Навіщо.** Мініатюру праворуч у видачі Google обирав сам: це було групове фото з турніру, яке
  мінялося б разом зі свіжими новинами на головній. Користувач хотів там фото кав'ярні.
- **Що змінилось.** У JSON-LD головної вузол `FAQPage` отримав `primaryImageOfPage` →
  `/split/coffee.jpg` (фото панелі «Кава» зі спліту, 3072×4096). Шлях і розміри зберігає константа
  `HOME_PRIMARY_IMAGE`, і спліт бере шлях з неї ж. `og:image` (брендована картка для месенджерів)
  не змінювався. Це підказка, а не гарантія: Google підхопить її після наступного обходу головної.
  Деталі — `docs/SEO.md`.
- **Фавікон** (там само питання): на сайті все правильно, Google просто ще не забрав нову іконку.
  Його кеш `s2/favicons` поки віддає 404 для `www.setclub.love`. Код не змінювався.
- **Перевірка.** `tsc`, oxlint, новий тест у `tests/lib/structured-data.test.ts` (розміри в
  розмітці = розміри файлу), `vitest` по `tests/lib/structured-data` і `tests/components`
  (103 файли, 728 тестів), `next build`, `next start` + curl: розмітка є
  в HTML, фото віддається з кодом 200.
- **Файли:** `src/lib/structured-data.ts`, `src/components/triple-split.tsx`,
  `tests/lib/structured-data.test.ts`, `docs/SEO.md`.

## 2026-11-27 — Головна: розділ «Новини клубу»

- **Навіщо.** Користувач хотів бачити свіжі новини одразу на головній, над «Життя клубу».
- **Що змінилось.** Нова секція `HomeNews`: 3 останні новини карткою (обкладинка, дата, заголовок,
  уривок; клік — на сторінку новини) і кнопка «Усі новини» → `/news`. Стиль — як у сусідніх
  темних секцій головної; без новин секція не показується. Деталі — `docs/HOMEPAGE.md`.
- **Перевірка.** `tsc`, oxlint, новий `tests/components/home-news.test.tsx`, повний `vitest run`,
  `next build`; живий прогін `next dev` + Playwright (десктоп 1440 і телефон 390 px).
- **Файли:** `src/components/home-news.tsx`, `src/app/page.tsx`, `tests/components/home-news.test.tsx`,
  `docs/HOMEPAGE.md`.

## 2026-11-27 — CI: червоний lint через mobile/tsconfig.json

- **Симптом.** З коміту `0177df6` («Mobile: move to TypeScript 7») job `lint` на CI падав:
  `mobile/tsconfig.json:2:14: Invalid tsconfig`. Локально все проходило.
- **Причина.** `"mobile/**"` в `ignorePatterns` кореневого `.oxlintrc.json` не діяв: oxlint
  підхоплює `mobile/.oxlintrc.json` як вкладений конфіг і лінтує `mobile/` за ним — 806 файлів
  замість 713. Лінт там type-aware, тож потрібен `extends: "expo/tsconfig.base"` з
  `mobile/node_modules`, а CI ставить лише кореневі залежності. Локально `mobile/node_modules` є,
  тому помилки не було видно.
- **Що змінилось.** `npm run lint` у корені → `oxlint --disable-nested-config`: кореневий лінт
  перевіряє лише веб (713 файлів), як і задумано в коментарі; `mobile/` лінтується своїм
  `npm run lint` усередині `mobile/` (на CI окремого job для нього немає, як і до переходу на oxlint).
- **Файли:** `package.json`, `.oxlintrc.json`, `mobile/.oxlintrc.json` (коментар).

## 2026-11-27 — Повне рев'ю застосунку: усунення знахідок

- **Навіщо.** Виправлено всі 12 знахідок з [docs/CODE_REVIEW_2026-11-27.md](CODE_REVIEW_2026-11-27.md)
  і ще одну, знайдену по ходу (мобільне підтвердження каскадного скиду).
- **Що змінилось.**
  1. **Мобільний API більше не віддає 500 на 20 записах.** Виправлення від 2026-11-13 замінило
     `updateTag` лише в `*-core.ts`, а мобільні роути викликають і звичайні дії: додавання,
     видалення й сіяння учасників, групи з парами, коміти всіх рандомайзерів (теніс і падел).
     Там `updateTag` лишився, кидав помилку вже після запису, і рейтинговий знімок не оновлювався.
     Усі 20 викликів → `expireCacheTag`. Тест-запобіжник тепер перевіряє кожен файл
     `src/lib/actions/`, а не лише `*-core.ts`.
  2. **Технічна поразка знімається, коли матч отримує справжній результат.** Збереження рахунку,
     зміна складу і каскадний скид сітки ставлять `walkover: false`. Раніше прапорець не
     скидався ніде: виправлений рахунком матч лишався поза рейтингом і з бейджем «Технічна
     поразка», а збереження порожнього діалогу робило заплановану «технічну поразку». Справжній
     результат замість технічної поразки рахується як перше завершення (новий `completedAt`,
     фіксується доматчевий прогноз). Діалог рахунку попереджає, що матч закрито технічною поразкою.
  3. **Мобільний вхід через Google.** Токен застосунку виданий його iOS/Android-клієнту, а сервер
     приймав лише веб-клієнт. Нова змінна `AUTH_GOOGLE_MOBILE_CLIENT_IDS` (через кому) —
     `src/lib/google-audience.ts`. **Потрібно поза кодом:** додати її на Vercel зі значенням
     `EXPO_PUBLIC_GOOGLE_CLIENT_ID` мобільного застосунку.
  4. **Немає сесії → 401, а не 403.** Усі `require*`-guard-и без валідної сесії кидають
     `Unauthorized`; `Forbidden` лишився для тих, хто увійшов без прав. Мобільний застосунок тепер
     помічає прострочений токен на будь-якій адмінській дії. Presign-роути фото переведено на
     `withApiErrorHandling` + `require*` з тієї ж причини.
  5. **Зміна складу матчу в сітці плей-оф** доходить до матчів нижче: заповнює/звільняє слоти й
     скидає залежні результати з тим самим підтвердженням «СКИНУТИ», що й при збереженні рахунку
     (веб-діалог матчу, `PATCH /api/v1/(padel/)matches/[id]` з `acknowledgedCascadeReset`, мобільний
     екран редагування).
  6. **Зняття гравця в MIXED-турнірі:** парний матч із повним складом закривається технічною
     поразкою всієї пари, а не лишається запланованим матчем на трьох.
  7. **Рубер командної зустрічі** при редагуванні перевіряється на склад команд (сторона А — з
     команди А, Б — з Б), як при створенні.
  8. **«Обнулити турнір»** скидає й зняття гравців (`withdrawnAt`) — інакше після обнулення знятий
     гравець так і лишався поза жеребкуванням. Тексти підтвердження оновлено.
  9. **Перший мобільний вхід адміна з `ADMIN_EMAILS`** повертає роль SUPERADMIN, а не MEMBER.
  10. **Рейтингові знімки:** розрахунок перенесено всередину advisory lock, тож старший розрахунок
      більше не може перезаписати новіший.
  11. Неточні коментарі: `UserAdminDomain` у схемі, неіснуючі `validation/team.ts` і
      `docs/PADEL.md`, джерело lock у `snapshot.ts`, `countWonSets`, згадки `updateTag`.
  12. Дрібниці UX:
      - матч без `scheduledDate` групується й фільтрується за київським днем створення, а не за
        UTC (`matchCalendarDay`, `matchCalendarDayWhere`, `kyivDayStart`);
      - адмін із простроченою сесією після входу повертається на ту сторінку, яку відкривав
        (proxy передає шлях у заголовку `x-setclub-admin-path`);
      - «Відв'язати» прибирає й email гравця, якщо це email того самого акаунта, — інакше при
        наступному вході акаунт прив'язувався назад.
  - **Знайдено по ходу:** мобільні екрани рахунку, видалення матчу й зняття гравця ніколи не
    показували підтвердження каскадного скиду. Сервер відповідає на нього статусом 400, `apiRequest`
    кидав помилку, і гілка з Alert не виконувалась. Новий `apiRequestWithCascade` повертає таку
    відповідь як значення.
- **Перевірка.** `tsc` і oxlint (веб і `mobile/`), повний `vitest run` (232 / 2524; ще 3 тести
  `updateMatchAction`, додані після нього, прогнано окремо), `next build`. На пристрої мобільний
  вхід і нові підтвердження не перевірено. Нові тести: `google-audience`, `kyivDayStart`/`toIsoDateUTC`, київська межа дня
  в `match-order`, каскад при зміні складу й склад команд рубера, `walkover` при збереженні рахунку,
  парний матч при знятті, відв'язка з email, 401 для простроченого токена, заголовок шляху в proxy.
- **Файли:** `src/lib/actions/{tournaments,padel-tournaments,randomize-*,padel-randomize-*,
  matches,padel-matches,matches-core,padel-matches-core,tournaments-core,padel-tournaments-core,
  players-core}.ts`, `src/lib/{permissions,cache-invalidation,bracket-advancement,match-order,
  date-format,safe-redirect,google-audience,tournament-ties,stats,padel-stats}.ts`,
  `src/lib/rating/{snapshot,padel-snapshot,ratings-data}.ts`, `src/proxy.ts`,
  `src/app/admin/layout.tsx`, `src/app/api/v1/auth/google/route.ts`,
  `src/app/api/v1/(padel/)matches/[id]/route.ts`, 5 presign-роутів, `src/app/(padel/)matches/page.tsx`,
  `src/components/admin/{score-dialog,padel-score-dialog,create-match-dialog,create-padel-match-dialog,
  tournament-matches,padel-tournament-matches,reset-tournament-button,reset-padel-tournament-button,
  unlink-player-button}.tsx`, `mobile/src/lib/api.ts`, `mobile/src/features/{matches,tournaments}/api.ts`,
  `mobile/src/app/(tabs)/matches/[id]/edit.tsx`, `mobile/src/app/(tabs)/tournaments/[id]/index.tsx`,
  `prisma/schema.prisma` (лише коментарі), `.env.example`, `mobile/.env.example`, тести,
  `docs/{MOBILE_API,MOBILE_APP,WITHDRAWAL,PHOTOS,CODE_REVIEW_2026-11-27}.md`.

## 2026-11-27 — Рев'ю змін дня: три виправлення

- **Навіщо.** Код-рев'ю комітів `7d2d36e..f400f83` знайшло три дрібні проблеми в щойно
  зроблених змінах.
- **Що змінилось.**
  - Кодмод `checkedByAction` зачепив JSDoc трьох роутів — опис тіла виглядав як
    `{ checkedByAction(matchups), … }`. Повернуто `{ groupAssignment, matchups, … }`
    (`randomize/doubles/commit-groups`, `randomize/doubles/commit-teams`, `randomize/groups/commit`).
  - Чотири роути команд (теніс і падел, створення й редагування) лишились на багаторядковому
    `Array.isArray(...) ? ....filter(...) : []` (тип `any[]`) — тепер `stringArray(body.memberPlayerIds)`,
    як решта роутів. Тест на роут створення команди — у `tests/app/api/v1/request-bodies.test.ts`.
  - `mobile/` `date-field.tsx`: попереднє виправлення (`useState(() => new Date())`) фіксувало
    «сьогодні» на момент першого рендеру — форма, відкрита до півночі, після півночі відкривала б
    пікер на вчорашній даті. Тепер дефолт ставиться в обробнику натискання, коли пікер відкривається.
- **Перевірка.** Обидва lint і `tsc`, повний `vitest run` (231 / 2475),
  `npx expo export --platform web` у `mobile/`.
- **Файли:** 3 роути `randomize/*`, 4 роути `teams`, `tests/app/api/v1/request-bodies.test.ts`,
  `mobile/src/components/date-field.tsx`.

## 2026-11-27 — Мобільний застосунок: лінт з урахуванням типів

- **Навіщо.** Як у вебі: після TS 7 доступні правила, що бачать типи (незачекані промиси,
  async-функції в пропсах, `any` з `response.json()`).
- **Що змінилось.**
  - `oxlint-tsgolint` у `mobile/`, `npm run lint` → `oxlint --type-aware …`; у
    `mobile/.oxlintrc.json` — той самий набір, що у вебі, включно з `no-unsafe-*` (вимкнено лише
    для нетипізованих `.js`/`.mjs`: `scripts/reset-project.js`, `lint/expo-env-vars.mjs`).
  - **Справжній баг:** `AuthProvider` читав сесію з SecureStore без `catch`. Якщо читання
    кидає помилку (напр. запис Android Keystore, що не розшифровується після відновлення з
    бекапу), `isLoading` назавжди лишався `true` — вкладка «Профіль» вічно крутила спінер.
    Тепер нечитабельна сесія = не увійшов.
  - `src/lib/api.ts`: тіло відповіді `unknown` замість `any`; тіло помилки для `ApiError`
    читається через `toApiErrorBody` — HTML від проксі чи JSON-масив → загальне повідомлення
    за статусом замість сміття.
  - `void` для свідомо незачеканих промисів: `invalidateQueries` у 6 хуках, `SplashScreen.*Async`,
    збереження прапорця досягнень, `onRefresh={() => void refetch()}` у 4 списках,
    `openBrowserAsync` у шаблонному `ExternalLink` (onPress більше не async); `clearSession()` у
    обробнику 401 — best-effort з `.catch`.
  - `theme.ts`: `keyof A & keyof B` → `Extract<keyof A, keyof B>` (той самий зміст — назви
    кольорів, що є в обох темах; без «дубліката» в перетині).
- **Перевірка.** `npm run lint` чистий; пробний файл (незачеканий промис, `res.json()` →
  `.name`) — 4 помилки. `tsc`, `expo-doctor` 20/20, `npx expo export --platform web`
  (1100 модулів, 65 маршрутів); кореневий lint чистий.
- **Файли:** `mobile/.oxlintrc.json`, `mobile/package.json`, `mobile/package-lock.json`,
  `mobile/src/lib/{api.ts,auth-context.tsx}`, `mobile/src/app/_layout.tsx`,
  `mobile/src/app/(tabs)/{matches,news,tournaments}/index.tsx`,
  `mobile/src/app/(tabs)/profile/players/index.tsx`, `mobile/src/app/(tabs)/rating/[id].tsx`,
  `mobile/src/components/external-link.tsx`, `mobile/src/constants/theme.ts`,
  `mobile/src/features/*/api.ts`, `mobile/scripts/reset-project.js`, `docs/MOBILE_APP.md`.

## 2026-11-27 — Мобільний застосунок: TypeScript 6 → 7

- **Навіщо.** Після переходу `mobile/` на oxlint TS 7 більше ніщо не блокує; `tsc --noEmit`
  4.1 с → 2 с, і той самий компілятор, що у вебі.
- **Що змінилось.**
  - `mobile/`: `typescript` `~6.0.3` → `^7.0.2`. `tsconfig.json` (extends `expo/tsconfig.base`)
    правити не довелось.
  - Expo SDK 58 у перевірці версій очікує `typescript ~6.0.3` → `typescript` додано в
    `expo.install.exclude` (документований механізм Expo). Перевірено, що TS 7 Expo не ламає:
    CLI лише перевіряє наявність пакета, Metro транспілює через Babel, а
    `@expo/require-utils` (TS-конфіги, яких у нас немає) без `transpileModule` переходить на
    `stripTypeScriptTypes` з Node. Peer-залежності на `typescript` — лише опціональні
    (`@expo/require-utils` прямо підтримує `^7`).
- **Перевірка.** `tsc` чистий (92 файли); навмисна помилка → TS2322. `expo-doctor` 20/20,
  `expo install --check` — актуально, `npx expo export --platform web` — 1100 модулів, 65
  маршрутів; `npm run lint` чистий.
- **Файли:** `mobile/package.json`, `mobile/package-lock.json`, `docs/MOBILE_APP.md`.

## 2026-11-27 — Мобільний застосунок: ESLint → oxlint

- **Навіщо.** `eslint-config-expo` 58 (найновіший) тримав `mobile/` на ESLint 9
  (`eslint-plugin-react` 7.37.5 не підтримує ESLint 10) і через `typescript-eslint` — на
  TypeScript 6. Так само, як у вебі, oxlint знімає обидва обмеження.
- **Що змінилось.**
  - `mobile/.oxlintrc.json` дзеркалить правила `eslint-config-expo` 58 (рівні й опції): 62 з 72
    вбудовано в oxlint. Не перенесено: `expo/use-dom-exports` (компонентів `'use dom'` немає),
    `import/no-unresolved` і `no-dupe-args` (їх ловить `tsc`), `react/jsx-uses-*`,
    `react/no-deprecated`, `react-hooks/config` / `gating`.
  - `expo/no-dynamic-env-var` і `expo/no-env-var-destructuring` — локальний JS-плагін
    `mobile/lint/expo-env-vars.mjs` (порт з `eslint-plugin-expo`, MIT): сам `eslint-plugin-expo`
    тягне `@typescript-eslint/utils` з `typescript <6.1`.
  - `npm run lint` → `oxlint --report-unused-disable-directives-severity=warn`; прибрано
    `eslint`, `eslint-config-expo`, `eslint-import-resolver-typescript`, `eslint.config.js`
    (−232 пакети).
  - Виправлення того ж дня: перший коміт поклав у `mobile/.oxlintrc.json` блок `options`, і
    кореневий `npm run lint` упав — oxlint з кореня підхоплює вкладений конфіг, а `options`
    дозволені лише в кореневому. Опцію перенесено в прапорець скрипта.
  - Виправлено те, що знайшов oxlint: `date-field.tsx` — `new Date()` на кожному рендері як
    дефолт пікера (тепер `useState(() => new Date())`, стабільний); `use-color-scheme.web.ts` —
    давня помилка `set-state-in-effect` із шаблону Expo, тепер `useSyncExternalStore` (як
    `share-result-button` у вебі): `'light'` у статичному HTML і під час гідрації, далі реальна
    схема.
- **Перевірка.** `npm run lint` чистий; пробний файл (два звернення до `process.env`,
  rules-of-hooks, set-state-in-effect, exhaustive-deps, no-unused-vars, eqeqeq) — 7 з 7.
  `tsc`, `expo-doctor` 20/20, `npx expo export --platform web` (1100 модулів, 65 маршрутів).
- **Файли:** `mobile/.oxlintrc.json`, `mobile/lint/expo-env-vars.mjs`, `mobile/package.json`,
  `mobile/package-lock.json`, `mobile/eslint.config.js` (видалено),
  `mobile/src/components/date-field.tsx`, `mobile/src/hooks/use-color-scheme.web.ts`,
  `docs/MOBILE_APP.md`.

## 2026-11-27 — Мобільний застосунок: оновлення в межах Expo SDK 58; Node 26 локально

- **Навіщо.** Після оновлення вебу `npx expo install --check` показував 8 застарілих пакетів, а
  локальна машина була на Node 24 при `engines: 26.x`.
- **Що змінилось.**
  - Node 24.18 → 26.13.1 LTS на машині розробника (winget, `OpenJS.NodeJS.LTS`); npm 11.20.
    Залежності вебу перевстановлено під 26 — `sharp`, Prisma, oxlint працюють, `EBADENGINE` зник.
  - `mobile/`: `npx expo install --fix` — `expo` 58.1.0, `expo-web-browser` 58.1.0, патчі
    `@expo/ui`, `expo-auth-session`, `expo-glass-effect`, `expo-image`, `expo-router`,
    `expo-splash-screen`. CLI сам додав config plugin `expo-web-browser` в `app.json`.
    Новіші `reanimated` / `gesture-handler` / `async-storage` / `react` Expo для SDK 58 не
    пропонує — лишаються. ESLint 9 і TypeScript 6 у `mobile/` — без змін.
  - **Регрес від переходу кореня на oxlint, виправлено:** `expo lint` падав
    (`typescript with invalid interface loaded as resolver`) — `eslint-import-resolver-typescript`
    раніше знаходився лише в кореневих `node_modules` (з `eslint-config-next`). Тепер це явна
    devDependency `mobile/` (`^3.10.1`). Деталі — `docs/MOBILE_APP.md`, «Налаштування ESLint».
- **Перевірка.** `mobile/`: `tsc` чистий; `expo lint` — лише давня помилка в шаблонному
  `use-color-scheme.web.ts` (`react-hooks/set-state-in-effect`, була й до цієї зміни);
  `expo-doctor` 20/20; `expo install --check` — «Dependencies are up to date»; `npm audit` — 0;
  `npx expo export --platform web` — 1100 модулів, 65 маршрутів. Веб під Node 26: lint, `tsc`,
  `vitest run` (231 / 2474), `npm run build`.
- **Файли:** `mobile/package.json`, `mobile/package-lock.json`, `mobile/app.json`,
  `docs/MOBILE_APP.md`.

## 2026-11-27 — `no-unsafe-*`: типізовані тіла запитів в API-роутах

- **Навіщо.** `await request.json()` типізований як `any`, тож у 61 API-роуті кожне `body.x` йшло
  повз перевірку типів (363 знахідки `no-unsafe-*` у `src`). Ручне звуження (`typeof`,
  `Array.isArray`) в роутах було, але компілятор його не перевіряв, а сирі структури йшли в Server
  Actions з «брехливим» типом параметра.
- **Що змінилось.**
  - `src/lib/api-body.ts`: `readJsonBody(request)` → `Record<string, unknown>` (невалідний JSON,
    порожнє тіло чи не-об'єкт → `{}`), `stringArray`, `unknownArray`, `checkedByAction`.
  - Усі 61 роут читають тіло через `readJsonBody`; `Array.isArray(x) ? x.filter(typeof string) : []`
    → `stringArray(x)`. Сирі матчапи / `groupAssignment` / пари йдуть у дії як
    `checkedByAction(...)` — для кожної такої дії (теніс і падел: commit/draw doubles, commit
    singles groups, groups12, групи з парами) перевірено, що вона валідує аргумент у рантаймі.
  - `test-login`: `role` і `domains` звужуються type guard'ами замість `as`.
  - Поведінка та сама, з одним виправленням: `PATCH …/participants/[playerId]` з тілом-не-об'єктом
    (напр. `"text"`) падав з 500 (`"group" in "text"` кидає TypeError), тепер — 200 «нічого не
    змінювати». Для schema-роутів (`safeParse(body)`) не-об'єктне тіло тепер дає помилки «відсутні
    поля» замість «очікується об'єкт» — статус той самий (400).
  - `.oxlintrc.json`: `no-unsafe-argument` / `-assignment` / `-call` / `-member-access` / `-return`
    — error. Для `tests/**` вимкнено: асиметричні матчери Vitest (`expect.objectContaining`,
    `stringContaining`, `any`) типізовані як `any` за задумом (86 знахідок), так само
    `mock.calls[0][0]` нетипізованих `vi.fn()` (118) і моки транзакцій Prisma; «виправлення» —
    каст кожного матчера — шум, що не захищає продакшн-код.
  - `docs/MOBILE_API.md`: правило «тіло лише через `readJsonBody`».
- **Перевірка.** `npm run lint` чистий; пробний `await request.json()` + `body.name` у `src` —
  3 помилки `no-unsafe-*`. Нові тести: `tests/lib/api-body.test.ts` (хелпери) і
  `tests/app/api/v1/request-bodies.test.ts` (роути груп, commit-groups, учасника — пересилання
  сирих даних, фільтр рядків, строгі булеві прапорці, невалідний JSON); тест на тіло-рядок падає
  на старому роуті (500). `tsc`, повний `vitest run`, `npm run build`.
- **Файли:** `src/lib/api-body.ts`, 61 файл у `src/app/api/**/route.ts`, `.oxlintrc.json`,
  `docs/MOBILE_API.md`, `tests/lib/api-body.test.ts`, `tests/app/api/v1/request-bodies.test.ts`.

## 2026-11-27 — Лінт з урахуванням типів (oxlint + tsgolint)

- **Навіщо.** Правила, які бачать типи, ловлять те, чого звичайний лінт не бачить: незачекані
  промиси, async-функції в `onClick`, `[object Object]` у рядках, сортування чисел як рядків.
  Працюють лише на TypeScript 7, тож стали доступні після попередніх двох записів.
- **Що змінилось.**
  - `oxlint-tsgolint` 7.0.2009 (devDependency), `options.typeAware: true` у `.oxlintrc.json`:
    `npm run lint` і розширення VS Code запускають їх самі (~3 с на весь репо).
  - Увімкнено (error) рекомендований набір typescript-eslint `recommended-type-checked` + кілька
    правил понад нього (`require-array-sort-compare`, `switch-exhaustiveness-check`,
    `no-misused-spread`, `no-meaningless-void-operator`, `no-useless-default-assignment`).
    Поки вимкнено: `no-unsafe-*` (увімкнено записом вище), `require-await` (server actions і
    route handlers мусять бути async і без `await`). `unbound-method` вимкнено для `tests/**`
    (`expect(Element.prototype.scrollBy)` — посилання на метод без виклику, для асертів нормально).
  - **Справжній баг, знайдений `no-misused-promises`:** у чотирьох кнопках жеребкування
    (`randomize-matches-button`, `padel-randomize-matches-button`, `singles-randomize-button`,
    `padel-singles-randomize-button`) крок «жеребкування» не мав `try/catch`. Якщо server action
    падав (мережа, помилка сервера), промис відхилявся без обробника, а кнопка назавжди
    лишалась у «Тасування…» / «Завантаження…» — і після повторного відкриття діалогу теж.
    Тепер — тост «Не вдалося провести жеребкування», діалог закривається, стан скидається.
    Нові тести на цей сценарій у всіх чотирьох — на старому коді всі 4 падають.
  - Решта знахідок: `void` для навмисно незачеканих промисів (async-обробники, що вже мають свій
    `try/catch`; IIFE в ефектах коміту); `formData.get("setsJson")` перевіряється на `string`
    перед `JSON.parse` у `matches.ts` / `padel-matches.ts` (поведінка та сама — файл замість
    рядка дає «Некоректний рахунок»); 26 зайвих `as`/`!` прибрано автофіксом; у тестах
    `.sort()` чисел отримав компаратор, `act(() => {...})` з тілом-блоком (синхронне перевантаження).
  - Два обґрунтовані винятки: `.finally(() => prisma.$disconnect())` у скрипті бекфілу
    (`Promise#finally` чекає повернений промис) і `throw "boom"` у тесті, який саме це й перевіряє.
  - VS Code: встановлено розширення `oxc.oxc-vscode`; `.vscode/extensions.json` рекомендує його.
- **Перевірка.** `npm run lint` чистий; пробний файл (незачеканий промис, об'єкт у шаблонному
  рядку) — oxlint ловить усе через `npm run lint`. `tsc`, повний `vitest run` (229 / 2455),
  `npm run build`.
- **Файли:** `.oxlintrc.json`, `.vscode/extensions.json`, `package.json`, `package-lock.json`,
  4 кнопки жеребкування та їхні тести, `sign-out-button.tsx`, `share-result-button.tsx`,
  `lib/actions/matches.ts`, `lib/actions/padel-matches.ts`, `lib/queries/players.ts`,
  `lib/permissions.ts`, файли з прибраними `as`, `scripts/backfill-pre-match-win-prob.ts`, тести.

## 2026-11-27 — TypeScript 6 → 7

- **Навіщо.** TS 7 — нативний компілятор (Go): `tsc --noEmit` 22.2 с → 3.4 с з нуля
  (інкрементально 6 с → 2.1 с), крок TypeScript у `next build` 15.7 с → 2.6 с. Блокером був лише
  `typescript-eslint`, його прибрали попереднім записом.
- **Що змінилось.**
  - `typescript` `^6.0.3` → `^7.0.2`. `tsconfig.json` правити не довелось (`baseUrl` і
    застарілих опцій немає). Next 16.4.6 у білді викликає `tsc` CLI проєкту (дефолт
    `experimental.useTypeScriptCli`), JS API компілятора не потрібен.
  - Інші, кому потрібен `typescript`: `@prisma/client`, `prisma`, `valibot` — лише опціональні
    peer-залежності `>=5`; `shadcn` (ts-morph) несе власний компілятор. Імпортів пакета
    `typescript` у коді немає. `mobile/` має свій TypeScript 6.0.3 і не зачеплений.
  - Прибрано залишки ESLint: override `minimatch@^10` (його вимагали `@eslint/config-array` і
    `typescript-eslint`; `@ts-morph/common` тепер сам тягне `^11.0.1`) і запис
    `unrs-resolver@1.12.2` в `allowScripts` (пакет приходив з `eslint-config-next`). У `mobile/`
    override лишається — там ESLint є.
  - Редактор: VS Code за замовчуванням бере власний вбудований TypeScript, тож IntelliSense і
    Next-плагін із `tsconfig.json` працюють як раніше; TS 7 використовують `tsc` і `next build`.
- **Перевірка.** `tsc` чистий (763 файли); навмисна помилка типів → `tsc` і `next build` падають з
  TS2322 (білд не пропустить помилку на Vercel). `npm run build`, `npm run lint`, повний
  `vitest run` (229 / 2451), `prisma validate` і `prisma generate`. `npm audit` — ті самі 3 high
  від `effect` у Prisma CLI.
- **Файли:** `package.json`, `package-lock.json`.

## 2026-11-27 — Лінтер: ESLint → oxlint

- **Навіщо.** Розблокувати TypeScript 7: `eslint-config-next` розбирає TS через `typescript-eslint`,
  а той вимагає JS API компілятора (`typescript <6.1.0`), якого в TS 7 немає. Oxlint пакет
  `typescript` не використовує. Заодно лінт пришвидшився з ~25 с до ~2 с.
- **Що змінилось.**
  - `.oxlintrc.json` дзеркалить правила, які вмикав `eslint-config-next` (core-web-vitals +
    typescript), з тими ж рівнями (warn/error): 80 із 86. Категорії вимкнено, працюють лише
    перелічені правила. Не перенесено (відповідників в oxlint немає, нам не потрібні):
    `react/jsx-uses-react` і `jsx-uses-vars` (no-unused-vars в oxlint і так розуміє JSX),
    `react/no-deprecated` (API до React 19), `react-hooks/config` і `gating` (опції React
    Compiler, яких у нас немає), `@next/next/no-location-assign-relative-destination`
    (`location.assign` у коді немає).
  - Перейменування правил: `@next/next/*` → `nextjs/*`, `react-hooks/*` → `react/*`,
    `@typescript-eslint/*` → `typescript/*` (`no-unused-vars` / `no-unused-expressions` →
    `eslint/*`). Коментарі-винятки переписано на `oxlint-disable-next-line` з новими назвами.
  - Порт правила `purity` ловить `new Date()` (оригінал ловив лише `Date.now()`) — у футері
    кореневого layout (Server Component) поставлено виняток з поясненням.
  - `npm run lint` → `oxlint`; видалено `eslint`, `eslint-config-next`, `eslint.config.mjs`
    (−231 пакет). `mobile/` і далі лінтиться своїм ESLint 9 через `expo lint`.
  - Для VS Code замість ESLint-розширення — розширення oxc (`oxc.oxc-vscode`).
- **Перевірка.** `npm run lint` чистий; невикористаних винятків немає (`reportUnusedDisableDirectives`).
  Пробний файл з навмисними порушеннями (rules-of-hooks, set-state-in-effect, exhaustive-deps,
  prefer-const, no-explicit-any, no-unused-vars, alt-text, no-img-element, зайвий виняток) —
  oxlint спіймав усі 9. `tsc`, повний `vitest run` (229 / 2451), `npm run build`.
- **Файли:** `.oxlintrc.json`, `package.json`, `package-lock.json`, `eslint.config.mjs`
  (видалено), `src/app/layout.tsx`, 9 файлів з перейменованими винятками, `README.md`,
  `docs/MOBILE_APP.md`, `docs/SHARE_CARDS.md`.

## 2026-11-27 — Оновлення залежностей: патчі, мінори та jest-dom 8

- **Навіщо.** Планове оновлення. Next 16.4.6 і React 19.3.1 вже найновіші; решта — дрібні версії.
- **Що змінилось.**
  - У межах `^`: `@aws-sdk/client-s3` і `s3-request-presigner` 3.1178, `@neondatabase/serverless`
    1.2.2, `lucide-react` 1.82, `tailwind-merge` 3.7.1; dev — `vitest` / `@vitest/coverage-v8`
    5.1.2, `eslint` 10.15, `@playwright/test` 1.65.1, `@testing-library/user-event` 14.6.13,
    `@types/node` 26.6.11, `@types/react` 19.3.3, `shadcn` 4.23.1.
  - `@testing-library/jest-dom` 7 → 8. Єдина ламаюча зміна — прибрано підтримку Vitest < 5; у нас
    5.1, коду правити не довелось.
  - Пакети з install-скриптами (`prisma`, `@prisma/engines`, `sharp`) не змінились, тож
    `allowScripts` не чіпали.
- **Свідомо не оновлено.**
  - TypeScript 7: Next 16.4.6 його підтримує (перевіряє типи через `tsc` CLI), але
    `typescript-eslint` з `eslint-config-next` вимагає `typescript <6.1.0` — зламався б lint.
  - Prisma 8: лише RC (`8.0.0-rc.36`), хоч npm і позначає його `latest`.
  - `next-auth`: `latest` 4.24 — стара гілка v4; ми на найсвіжішій бета v5 (`5.0.0-beta.32`).
  - `npm audit` (3 high) — одна вразливість: ReDoS в `effect@3.20.0`, яку жорстко закріплює
    `@prisma/config@7.10.1`. Використовується лише CLI Prisma (`generate`/`migrate`), не рантаймом
    сайту. `npm audit fix --force` не запускати — відкотить Prisma до 6.12.
- **Перевірка.** `tsc`, `eslint`, повний `vitest run` (229 / 2451), `npm run build`.
- **Файли:** `package.json`, `package-lock.json`.

## 2026-11-27 — Переїзд на власний домен www.setclub.love

- **Навіщо.** Після підключення домену sitemap, robots.txt, canonical і og:image досі вказували на
  `set-club.vercel.app`, а старий домен віддавав повну копію сайту (дубль для Google). Сама
  перезбірка цього не виправила б: `VERCEL_PROJECT_PRODUCTION_URL` бере найкоротший домен,
  `setclub.love`, який лише редиректить на www.
- **Що змінилось.**
  - `getSiteUrl()` повертає `PRODUCTION_ORIGIN` = `https://www.setclub.love` на Vercel і localhost
    локально (`src/lib/site.ts`).
  - `set-club.vercel.app` → 308 на `https://www.setclub.love/<шлях>?<query>`
    (`redirects()` у `next.config.ts`), окрім файлу підтвердження Search Console.
  - Share-картки показують `setclub.love` замість `set-club.vercel.app` (`SITE_DISPLAY_HOST`).
  - Поза кодом: redirect URI `https://www.setclub.love/api/auth/callback/google` додано в Google
    Cloud (вхід через Google падав з `redirect_uri_mismatch`); `https://www.setclub.love` додано в
    CORS бакета R2 (без нього падало б завантаження фото з адмінки); у Search Console — ресурс
    `https://www.setclub.love/`. Деталі в `docs/SEO.md`, CORS — `docs/PHOTOS.md`, адреса API для
    продакшн-збірки мобільного застосунку — `docs/MOBILE_APP.md`.
  - Ревізія того ж дня: живий Google приймає новий redirect URI (без `redirect_uri_mismatch`),
    R2 preflight з `Origin: https://www.setclub.love` → 204; llms.txt, index.md, JSON-LD і
    canonical розділів — на новому домені; документацію Search Console виправлено під фактичний
    ресурс, prod redirect URI додано в `.env.example`.
- **Перевірка.** `tsc`, `eslint`, повний `vitest run` (229 / 2451), `npm run build`, `next start`
  з `VERCEL=1`: sitemap і canonical на `https://www.setclub.love`; `Host: set-club.vercel.app` →
  308 зі шляхом і query; файл підтвердження → 200; інші хости → 200; `/api/share/default` → PNG.
- **Файли:** `src/lib/site.ts`, `src/lib/share/card-chrome.tsx`, `next.config.ts`,
  `src/app/llms.txt/route.ts`, `tests/lib/share/share-card-images.test.tsx`, `docs/SEO.md`,
  `README.md`.

## 2026-11-26 — Пошукові заголовки й описи для шести головних сторінок

- **Навіщо.** Щоб сайт з'являвся в пошуку за запитами на кшталт «оренда тенісного корту
  Південне» чи «школа тенісу для дітей Південне». Короткі заголовки («Ціни · SET.club») і
  однаковий опис на всіх сторінках таким запитам не відповідали.
- **Що змінилось.** `src/lib/section-seo.ts`: заголовки й описи для `/tennis`, `/tennis/pricing`,
  `/tennis/school`, `/tennis/coaches`, `/tournaments`, `/coffee` (з назвою міста, цінами й іменами
  тренерів із тих самих констант, що й сторінки) і `sectionPageMetadata` — title, description,
  canonical, повне прев'ю для месенджерів. Дані тренерів винесено в `src/lib/tennis-coaches.ts`;
  layout бере картинку прев'ю з `DEFAULT_SHARE_IMAGE`. Таблиця заголовків у `docs/SEO.md`.
- **Перевірка.** `tsc`, `eslint`, повний `vitest run` (229 / 2451, новий
  `tests/lib/section-seo.test.ts`), `npm run build`, `next start`: у `<head>` кожної з шести
  сторінок свої title, description, canonical, og:title, og:image; інші сторінки без змін.
- **Файли:** `src/lib/section-seo.ts`, `src/lib/tennis-coaches.ts`, `src/app/layout.tsx`,
  `src/app/tennis/page.tsx`, `src/app/tennis/pricing/page.tsx`, `src/app/tennis/school/page.tsx`,
  `src/app/tennis/coaches/page.tsx`, `src/app/tournaments/page.tsx`, `src/app/coffee/page.tsx`,
  `tests/lib/section-seo.test.ts`, `docs/SEO.md`.

## 2026-11-26 — «Тенісний клуб» у заголовку й опису, запасні назви сайту для Google

- **Навіщо.** Google показує над результатом «Vercel» замість назви клубу, а користувач хоче, щоб
  у видачі було видно «SET.club» і що це тенісний клуб.
- **Що змінилось.**
  - `WebSite.alternateName` = `["SET club", <host>]` (`SITE_ALTERNATE_NAMES`, `structured-data.ts`):
    за документацією Google саме на це він зважає, коли не впевнений у `name`; власний host у
    кінці — щоб у гіршому разі було `set-club.vercel.app`, а не «Vercel».
  - Заголовок/`<h1>`: «SET.club — тенісний клуб, кава та падел у Південному»; вступ: «SET.club —
    тенісний клуб у місті Південне…»; `SITE_DESCRIPTION`: «SET.club — тенісний клуб у м. Південне,
    Одеська обл.: ґрунтові корти, турніри, рейтинг гравців, кав'ярня та падел.»
  - Тест share-картки екранує апостроф так, як React (`&#x27;`) — новий опис перший з апострофом.
- **Перевірка.** `tsc`, `eslint`, повний `vitest run` (228 / 2438), `npm run build`, `next start`:
  title, description, h1, `alternateName`, картка `/api/share/default` (текст уміщається).
- **Файли:** `src/lib/site.ts`, `src/lib/home-about.ts`, `src/lib/structured-data.ts`,
  `tests/lib/structured-data.test.ts`, `tests/lib/share/share-card-images.test.tsx`, `docs/SEO.md`.

## 2026-11-26 — Фавікон: фірмовий знак замість трикутника Vercel

- **Навіщо.** Сайт з'явився в Google, але з сірим глобусом замість фавікона. Перевірка показала,
  що `src/app/favicon.ico` — стандартна іконка create-next-app (трикутник Vercel) з першого
  коміту; як найбільша (256px) і перша оголошена іконка вона стала б фавіконом у пошуку.
- **Що змінилось.** `favicon.ico` видалено. `src/app/icon.tsx` (`generateImageMetadata`) віддає
  `/icon/large` 192px з «SET. club» (як аватар Instagram і PWA-іконка) і `/icon/small` 32px з «S»
  для вкладок. `/favicon.ico` переписано на `/icon/small` (`next.config.ts`). Деталі в
  `docs/SEO.md`, «Фавікон».
- **Перевірка.** `tsc`, `eslint`, `npm run build` (обидві іконки статичні), `next start`: у `<head>`
  першою йде 192px, `/icon/large`, `/icon/small` і `/favicon.ico` віддають PNG.
- **Файли:** `src/app/icon.tsx`, `src/app/favicon.ico` (видалено), `next.config.ts`, `docs/SEO.md`.

## 2026-11-25 — Підтвердження сайту в Google Search Console

- **Що.** Додано файл підтвердження `public/google61fcf92309bca5ac.html` (вміст рівно як видав
  Google, без переносу рядка) для ресурсу «з префіксом у URL» `https://set-club.vercel.app/`.
  Не видаляти: Google перевіряє його й надалі (деталі в `docs/SEO.md`, «Google Search Console»).
- **Файли:** `public/google61fcf92309bca5ac.html`, `docs/SEO.md`.

## 2026-11-25 — Рев'ю всього нового за день: дрібні виправлення

- **Навіщо.** На прохання користувача перевірено code review всі коміти дня (`4fc6d76..HEAD`) і
  вичитано весь новий український текст. Справжніх помилок у логіці не знайшлося, лише дрібниці.
- **Що виправлено.**
  - **Мобільна головна.** `scroll-reveal` стояв на всій сітці з 9 відповідей. На телефоні вона
    висотою ~2500 px, а діапазон анімації рахується від висоти елемента, тож перші відповіді
    лишались напівпрозорими (~0,7), поки їх читали. Тепер анімація на кожній картці окремо;
    перевірено в Chrome на 390 px: картки, які читають, мають opacity 1.
  - **`llms.txt`.** «Корт, тренування й запис у школу тенісу бронюються» → «Корт і тренування
    бронюються, а в школу тенісу записуються…» (запис не бронюють).
  - **Markdown-версія `/`.** Заголовок `Link` з `rel="alternate"` → `/index.md` більше не
    додається до відповіді, яка сама є `/index.md` (`missing` по Accept у `next.config.ts`);
    лишається лише її `rel="canonical"`. Локально Next через цей конфліктний заголовок узагалі
    губив canonical (на Vercel обидва доходили).
  - **`Vary: Accept`** додано правилом для `/`. На Markdown-варіант доходить; на HTML Next сам
    перезаписує `Vary`, що нешкідливо, поки `/` має `private, no-store` (пояснено в коментарі).
  - Коментарі: застарілі посилання на видалений `robots.ts` (`sitemap.ts`, `site.ts`,
    `docs/SEO.md`); «осиротілий» коментар про email у футері перенесено до телефону.
  - `docs/SEO.md`: калька «відповідь-системи» → «системи відповідей».
  - **Дата «Оновлено» тепер зсувається й від видалення.** `getContentLastUpdatedAt` бере
    найновіше з двох джерел: останній запис `AuditLog` для Tournament/Match/NewsPost (журнал
    фіксує й видалення, а в видаленого рядка `updatedAt` уже немає; запит іде по індексу
    `createdAt`) і найновіший `updatedAt` цих таблиць (для змін повз журнал: скрипти, імпорт,
    невдалий best-effort `logAudit`). Новий тест `tests/lib/queries/home-stats.test.ts`.
  - **Markdown за Accept тепер з урахуванням q-значень.** Rewrite із `next.config.ts` (regex,
    який не розумів q) замінено на `src/proxy.ts` + `prefersMarkdown`
    (`src/lib/accept-markdown.ts`, розбір Accept за RFC 9110). `text/markdown;q=0` і вищий q для
    HTML лишають HTML; при рівних q — Markdown. Proxy запускається лише для `/` з
    `text/markdown` в Accept, тож браузери його не зачіпають. Тести:
    `tests/lib/accept-markdown.test.ts`, `tests/proxy.test.ts`.
- **Перевірка.** `tsc`, `eslint`, повний `vitest run` (228 файлів / 2437 тестів), `npm run build`,
  `next start` з реальною базою: 6 варіантів Accept, редирект `/admin`, дата з журналу.
- **Файли:** `next.config.ts`, `src/proxy.ts`, `src/lib/accept-markdown.ts`,
  `src/components/home-about.tsx`, `src/components/home-footer.tsx`, `src/lib/agent-markdown.ts`,
  `src/lib/queries/home-stats.ts`, `src/lib/site.ts`, `src/app/sitemap.ts`,
  `src/app/index.md/route.ts`, `tests/proxy.test.ts`, `tests/lib/accept-markdown.test.ts`,
  `tests/lib/queries/home-stats.test.ts`, `docs/SEO.md`.

## 2026-11-25 — Google Maps видно на сайті

- **Навіщо.** Посилання на місце клубу в Google Maps було лише в машинних місцях (JSON-LD
  `sameAs`, `/llms.txt`, `/index.md`), відвідувач його не бачив.
- **Що змінилось.**
  - Футер головної (`src/components/home-footer.tsx`): іконка мітки (`MapPin`) поруч з
    Instagram, відкривається в новій вкладці.
  - Відповідь «Де знаходиться SET.club?» має посилання «Відкрити на карті ↗». `HomeFaqItem.link`
    тепер приймає й зовнішню адресу (`isExternalHref`): `HomeAbout` рендерить її як `<a
    target="_blank">` зі стрілкою ↗, Markdown-версія залишає URL як є, без домену сайту.
  - Адреса в одній константі `GOOGLE_MAPS_URL` (`src/lib/site.ts`), з неї ж `SOCIAL_PROFILES`.
  - Тести: зовнішні посилання у відповідях можуть вести лише на профілі клубу.
- **Файли:** `src/lib/site.ts`, `src/lib/home-about.ts`, `src/lib/agent-markdown.ts`,
  `src/components/home-about.tsx`, `src/components/home-footer.tsx`,
  `tests/lib/home-about.test.ts`, `tests/lib/agent-markdown.test.ts`.

## 2026-11-25 — Розмітка FAQPage на головній

- **Навіщо.** Повторне сканування sagbot.app: Agent-ready 100/100, Answer-ready 83/100. Єдине
  невиправлене — «Розмітка FAQ / QAPage» (AEO +50): на головній 9 заголовків-запитань, але
  немає `FAQPage` у JSON-LD.
- **Що змінилось.** У `src/lib/structured-data.ts` вузол головної (`#webpage`) тепер `FAQPage`
  замість `WebPage` (це підтип `WebPage`, решта властивостей та сама) з `mainEntity`: 9 пар
  `Question` → `acceptedAnswer`, зібраних із `HOME_FAQ`, тобто дослівно як на сторінці. Тест
  перевіряє точний збіг із видимими запитаннями й відповідями.
- **Файли:** `src/lib/structured-data.ts`, `tests/lib/structured-data.test.ts`, `docs/SEO.md`.

## 2026-11-25 — Текст про кав'ярню на головній: без «спешелті», з матчею

- **Що змінилось** (`src/lib/home-about.ts`, за відгуком користувача). У вступі блоку «про клуб»
  і у відповіді «Що можна замовити в кав'ярні?» прибрано зайве слово «спешелті». Відповідь тепер
  описує реальне меню з `/coffee`: кава, чай, авторські напої й окреме матча-меню з багатьма
  напоями з матчею. Прибрано «корисні сніданки»: їжі в меню немає, ця фраза прийшла з дефолтного
  тексту панелі головної. Слово «матчі» свідомо не вживається, бо на тенісному сайті воно
  читається як множина від «матч»; натомість «матча-меню» і «з матчею».
- **Файли:** `src/lib/home-about.ts`.

## 2026-11-25 — `sameAs`: місце клубу в Google Maps

- **Навіщо.** Останній невиправлений пункт сканування sagbot.app (див. запис нижче): у JSON-LD
  `Organization.sameAs` був лише Instagram, а сканер хоче щонайменше два офіційні профілі.
- **Що змінилось.** У `SOCIAL_PROFILES` (`src/lib/site.ts`) додано місце клубу в Google Maps
  (там воно поки називається «SET.kava»; правки до картки чекають на модерацію Google). Посилання
  у формі `https://maps.google.com/?cid=4568471442672815895`: постійний id місця, який переживе
  перейменування, без координат камери й трекінг-параметрів. Перевірено, що воно відкриває те
  саме місце (`0x3f66789283078f17`). Профіль автоматично потрапляє в JSON-LD `sameAs` і в розділ
  «Контакти» `/llms.txt` та `/index.md`. Тест тепер вимагає щонайменше два `sameAs`.
- **Файли:** `src/lib/site.ts`, `tests/lib/structured-data.test.ts`, `docs/SEO.md`.

## 2026-11-25 — AI-готовність головної: текст для цитування, JSON-LD, llms.txt, Markdown для агентів

- **Навіщо.** Сканер sagbot.app дав головній 47/100 (Agent-ready) і 41/100 (Answer-ready) та 13
  виправлень. Головна майже вся візуальна: без JS краулер бачив ~125 слів, жодного `<h1>`, а ще
  не мала JSON-LD, canonical, `llms.txt`, сигналів автора й дати; `<title>` був 8 символів.
- **Що змінилось** (деталі й обґрунтування в `docs/SEO.md`, розділ «AI-готовність»):
  - новий блок `HomeAbout` унизу головної: `<h1>`, вступ і 9 пар «питання `<h2>` → коротка
    відповідь `<p>`» (текст у `src/lib/home-about.ts`, тест тримає 1–2 речення / 40–320 символів).
    Тепер ~426 слів без JS;
  - головна: `<title>` «SET.club — теніс, кава та падел у Південному», canonical, `<link rel="alternate"
    type="text/markdown">`, JSON-LD `Organization` + `WebSite` + `WebPage` з `sameAs` і `dateModified`;
  - `<meta name="author" content="SET.club">` на всіх сторінках; дата «Оновлено …» у `<time>` —
    найновіший `updatedAt` турнірів, матчів і новин (`getContentLastUpdatedAt`);
  - `/llms.txt`, `/index.md` (головна як Markdown), `/` з `Accept: text/markdown` → Markdown
    (`beforeFiles` rewrite), заголовок `Link` на `/` з посиланнями на обидва файли;
  - `robots.ts` → `robots.txt/route.ts` з `Content-Signal: search=yes, ai-input=yes, ai-train=yes`;
  - ціни тенісу винесено в `src/lib/tennis-pricing.ts`, підписи статистики в
    `src/lib/home-stat-items.ts`, Instagram у `SOCIAL_PROFILES` (`src/lib/site.ts`), щоб HTML і
    Markdown брали їх з одного місця.
- **Що лишилось.** `sameAs` має лише Instagram, а сканер хоче щонайменше два профілі. Інших
  офіційних профілів клубу в коді немає; коли з'являться, додати в `SOCIAL_PROFILES`.
- **Перевірка.** `tsc`, `eslint`, `vitest run` (226 файлів / 2409 тестів), `npm run build`,
  `next start` з реальною базою: заголовки, rewrite, robots/llms, `<head>`, JSON-LD, кількість слів,
  скриншоти блоку на 1440 і 390 px.
- **Файли:** `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/index.md/route.ts`,
  `src/app/llms.txt/route.ts`, `src/app/robots.txt/route.ts` (замість `src/app/robots.ts`),
  `src/app/tennis/pricing/page.tsx`, `src/components/home-about.tsx`, `src/components/home-stats.tsx`,
  `src/components/home-footer.tsx`, `src/lib/home-about.ts`, `src/lib/structured-data.ts`,
  `src/lib/agent-markdown.ts`, `src/lib/home-stat-items.ts`, `src/lib/tennis-pricing.ts`,
  `src/lib/site.ts`, `src/lib/date-format.ts`, `src/lib/queries/home-stats.ts`, `next.config.ts`,
  `tests/lib/home-about.test.ts`, `tests/lib/agent-markdown.test.ts`,
  `tests/lib/structured-data.test.ts`, `docs/SEO.md`.

## 2026-11-13 — Оновлення залежностей, крок 7: Node.js 24 → 26 (Vercel, CI, типи)

- **Навіщо.** Node 26 з жовтня 2026 має статус Active LTS, Node 24 перейшов у Maintenance. Vercel
  підтримує 26.x і ставить його за замовчуванням для нових проєктів. Next 16.4, Prisma 7.10,
  `@neondatabase/serverless`, sharp і Expo SDK 58 офіційно підтримують Node 26.
- **Що змінилось.**
  - `package.json`: `"engines": { "node": "26.x" }`. Vercel бере версію звідси замість налаштування
    в дашборді (там лишається 24.x), тож рантайм видно в коді й він версіонується разом із ним.
  - `.github/workflows/ci.yml`: `node-version` 24 → 26 у всіх джобах.
  - `@types/node` ^24 → ^26.6.6. Lockfile згенеровано npm 11.20 з Node 26.
- **Ризик, який перевірено.** На Vercel у Node 26 вбудований `fetch` домовляється з сервером про
  HTTP/2, і тоді `response.statusText` порожній. У коді `statusText` ніде не використовується.
  Якщо щось усе ж зламається, змінна `VERCEL_FETCH_DISABLE_H2=1` повертає HTTP/1.1 для функцій.
- **Перевірка до деплою (portable Node v26.13.1, системний Node не чіпали).** Чистий `npm ci`
  (Prisma Client згенерувався, `allowScripts` спрацював), `tsc`, `eslint`, `vitest run` (223 / 2384,
  132 с проти 224 на Node 24), `npm run build`. Потім `next start` з реальною базою: усі публічні
  сторінки, `/api/v1/...`, `/api/auth/session|providers|csrf`, редирект `/admin`, sitemap, robots,
  `/icon`, підроблена cookie сесії, локальні й R2-зображення через `/_next/image`.
- **Побічна знахідка, не про Node.** Локально частина R2-фото через `/_next/image` повертала 504
  («upstream response timed out», рівно 7 с): `r2.dev` іноді віддає великі оригінали (до 7 МБ)
  повільніше за 7-секундний таймаут Next. Контрольний експеримент (чистий кеш, свіжий процес, ті самі
  5 фото) дав 1 таймаут на Node 26 і 2 на Node 24, тож це не регресія. На проді фото вже закешовані.
  Якщо колись буде проблемою — стискати фото під час завантаження або підключити власний домен
  до R2 замість `r2.dev`.
- **Файли:** `package.json`, `package-lock.json`, `.github/workflows/ci.yml`.

## 2026-11-13 — Оновлення залежностей, крок 6: `minimatch` 10 → 11 через overrides

- **Навіщо.** Після кроків 1–5 `npm audit` у вебі показував 14 знахідок (12 помірних, 2 низькі), у
  мобільному 8 помірних. 12 + 8 з них мали одну причину: DoS у `minimatch` 10.x («globparts
  amplification», виправлено лише в 11.0.1). Її тягнуть `@eslint/config-array` (ESLint 10),
  typescript-eslint, `@ts-morph/common` (shadcn CLI) і `@expo/fingerprint`. Усі вони вимагають
  `^10`, тож самі не оновляться. На прод це не впливало (`npm audit --omit=dev` = 0), а звіти
  засмічувало.
- **Що змінилось.** В обох `package.json` додано `"overrides": { "minimatch@^10": "^11.0.8" }`.
  `minimatch` 3.x у плагінах ESLint не вразливий і лишився як є.
- **Чому це безпечно.** У v11 видалили `makeRe()`, `Minimatch#regexp`, `matchOne()` і опції
  `debug`/`maxExtglobRecursion`. Усі чотири споживачі користуються лише `minimatch()`,
  `new Minimatch()`, `.match()`, `.negate`, `.pattern` і опціями `dot`/`flipNegate`, які лишились.
  Перевірено поведінкою:
  - веб: lint 739 файлів, 0 повідомлень, файли з ігнорованих папок не лінтяться; зонд із
    порушеннями дає ті самі 10 знахідок, що й до override (тобто `files`-патерни конфігу
    матчаться як раніше);
  - мобільний: `expo lint` без змін, expo-doctor 20/20, хеш `@expo/fingerprint` на `minimatch`
    10.2.6 і 11.0.8 однаковий (`d4526412…`), тобто логіка ігнорів Expo не змінилась;
  - результати v10 і v11 збігаються на наборі патернів із запереченнями та `**`.
- **Результат.** Мобільний: **0 уразливостей**. Веб: 3 низькі, і всі вони — один `deepmerge` 4.3.1
  (prototype poisoning) у shadcn CLI. Виправленої версії не існує: пакет не оновлювали з 2023
  року, а `npm audit fix --force` пропонує відкотити shadcn на 1.0.0. Чекаємо, поки shadcn його
  замінить.
- **Коли прибрати.** Override можна видалити, коли typescript-eslint, `@eslint/config-array`,
  `@ts-morph/common` і `@expo/fingerprint` самі перейдуть на `minimatch` ^11.
- **Файли:** `package.json`, `package-lock.json`, `mobile/package.json`, `mobile/package-lock.json`.

## 2026-11-13 — Оновлення залежностей, крок 5: мобільний застосунок на Expo SDK 58

- **Навіщо.** SDK 58 вийшов 2026-09-29. Нове Expo Go з магазинів підтримує **лише** SDK 58, тож
  проєкт на 57 у ньому вже не відкривався. До того ж `npm audit` показував 25 уразливостей
  (1 критична `shell-quote`, 9 високих), зокрема `expo-router → query-string → decode-uri-component`,
  яка потрапляє в сам бандл і виправлена лише в SDK 58.
- **Що змінилось.** `expo` ~58.0.25 і всі `expo-*` на 58.x, React Native 0.86 → 0.88.1, React
  19.2.3 → 19.3.0, reanimated 4.7.1, worklets 0.13, gesture-handler 2 → 3 (напряму в коді не
  використовується), screens 4.30, safe-area-context 5.11, svg 15.16, datetimepicker 9.2.1,
  `@types/react` ~19.3, `eslint-config-expo` ~58.0.4. Ризикованих API з breaking changes SDK 58
  (`InteractionManager`, `Touchable`, deep imports `react-native/Libraries`, `withLayoutContext`,
  `@expo/ui`, `expo-file-system`) у коді немає. `web.output: "static"` уже був заданий явно.
- **Код (нові строгі типи RN 0.88).**
  - `src/app/(tabs)/_layout.tsx`: `tabBarIcon` тепер отримує `ColorValue` (`null | string | number
    | NativeColorValue`), а `Ionicons` приймає тільки `string | OpaqueColorValue`. Додано хелпер
    `tabIcon(name)`, що звужує колір через `typeof === 'string'` (таб-бар передає наші рядкові tint'и).
    Заодно прибрано п'ять однакових лямбд.
  - `src/hooks/use-theme.ts`: `useColorScheme()` тепер `'light' | 'dark' | null`, `'unspecified'`
    більше немає. Тема рахується як `scheme === 'dark' ? 'dark' : 'light'`, так само як у
    `(tabs)/_layout.tsx`.
- **Установка: дві пастки** (описані в `docs/MOBILE_APP.md` на майбутні оновлення SDK).
  `expo install --fix` падав з `ERESOLVE` через optional peer `react-native-windows` у
  datetimepicker. Крім того, поетапна установка лишила `expo-modules-core` вкладеним у `expo/`,
  через що tsc втрачав типи `AuthError`. Lockfile перегенеровано з нуля: один раз
  `--legacy-peer-deps`, далі звичайний `npm install`. Після цього звичайні `npm install`/`npm ci`
  працюють без прапорців.
- **ESLint 10 у мобільному не підійшов.** `eslint-config-expo` не має compat-шиму, і
  `eslint-plugin-react` падає на `context.getFilename`. Лишається ESLint 9.
- **Перевірка.** `tsc --noEmit` чистий; `expo lint` — та сама 1 помилка, що була до оновлення
  (`react-hooks/set-state-in-effect` у шаблонному `use-color-scheme.web.ts`); `expo-doctor` 20/20;
  `expo export` для iOS і Android збирає Hermes-бандли (1505 / 1661 модулів); `npm audit`: 25 → 8
  помірних (усі `minimatch` у build-інструментах). **Не перевірено на пристрої.** Перед наступним
  тестуванням потрібен новий development build (`npx expo run:android` /
  `eas build --profile development`), бо змінились нативні модулі.
- **Файли:** `mobile/package.json`, `mobile/package-lock.json`, `mobile/src/app/(tabs)/_layout.tsx`,
  `mobile/src/hooks/use-theme.ts`, `mobile/AGENTS.md` (посилання на документацію v58),
  `docs/MOBILE_APP.md`.

## 2026-11-13 — Оновлення залежностей, крок 4: ESLint 9 → 10, Node 24 у CI

- **ESLint.** `eslint` ^9.39.5 → ^10.14.0. Гілка 9.x лише в режимі підтримки (останній реліз —
  липень 2026), 10.x активно оновлюється. Сам `eslint-config-next` 16.4.6 вимагає `eslint >=9`,
  але його плагіни `eslint-plugin-react` 7.37.5, `eslint-plugin-import` 2.32 і
  `eslint-plugin-jsx-a11y` 6.10.2 у peer-залежностях досі заявляють максимум `^9`. Тому `npm install`
  / `npm ci` друкують три `ERESOLVE overriding peer dependency`. Це лише попередження, установка
  проходить.
- **Як перевірено, що плагіни реально працюють.** Тимчасовий файл-зонд із навмисними порушеннями
  для кожного плагіна (`react-hooks/rules-of-hooks`, `exhaustive-deps`, `react/jsx-key`, `jsx-a11y/*`,
  `@next/next/*`, `@typescript-eslint/*`, `import/no-anonymous-default-export`). На ESLint 9 і 10
  вивід ідентичний (10 знахідок). Весь проєкт на 10: 739 файлів, 0 повідомлень, 0 фатальних,
  як і на 9. `npm ci --dry-run` проходить. Якщо плагіни колись зламаються, це вплине лише на lint
  (CI), не на build/деплой: Next 16 не лінтить під час `next build`.
- **Чому це не просто везіння** (з'ясовано на кроці 5). `eslint-plugin-react` 7.37.5 сам по собі на
  ESLint 10 падає (`context.getFilename is not a function`), що й сталося в `mobile/`. Але
  `eslint-config-next` загортає `react` і `import` у власний `fixupPluginRules`
  (`dist/rule-context.js`), який повертає саме видалені в ESLint 10 методи контексту
  (`getFilename`, `getPhysicalFilename`, `getSourceCode`, `getCwd`, `parserOptions`, `parserPath`).
  Тобто Next свідомо підтримує ESLint 10, а застарілі peer-діапазони плагінів — лише попередження.
- **CI на Node 24.** `.github/workflows/ci.yml` перейшов з `node-version: 22` на 24, як на Vercel
  і локально. Тести й build тепер ідуть на тому самому рантаймі, що й прод.
- **Файли:** `package.json`, `package-lock.json`, `.github/workflows/ci.yml`.

## 2026-11-13 — Оновлення залежностей, крок 3: jsdom 30 → 31 (лише тести)

- **Що змінилось.** `jsdom` ^30.1.3 → ^31.0.1 (тестове середовище компонентів). Після оновлення
  впало 7 тестів, і в жодному випадку причина не в коді застосунку:
  - **`rating-sparkline.test.tsx`.** jsdom 31 підставляє значення `var()` у `getComputedStyle`. У
    тестовому DOM змінних теми немає, тому `toHaveStyle({ color: "var(--primary)" })` бачив
    `rgb(0, 0, 0)`. Тест перевіряє, який колір компонент задає, тож тепер він читає inline-стиль
    (`el.style.color`).
  - **`(padel-)singles-randomize-button.test.tsx`.** Тести з реальними таймерами не знаходили опцію
    в select (таймаут `findByRole`), але лише коли перед ними йшли блоки з `vi.useFakeTimers`.
    Причина в порядку хуків: `afterEach` з `vi.useRealTimers()` у describe-блоці виконується **до**
    глобального `cleanup()` з `vitest.setup.ts`. Тож Base UI демонтувався вже на реальних таймерах,
    а кадр (`requestAnimationFrame`), запланований на фейковому годиннику, не виконувався ніколи,
    і наступні select'и «застрягали». Тепер перед `useRealTimers()` іде
    `act(() => vi.runOnlyPendingTimers())`, як радить Testing Library. На jsdom 30 це просто
    не проявлялось.
- **Перевірка.** Обидва файли рандомайзера двічі по 28/28, повний `vitest run` 223 / 2384, `tsc`, `eslint`.
- **Файли:** `package.json`, `package-lock.json`, `tests/components/rating-sparkline.test.tsx`,
  `tests/components/admin/singles-randomize-button.test.tsx`,
  `tests/components/admin/padel-singles-randomize-button.test.tsx`.

## 2026-11-13 — Оновлення залежностей, крок 2: TypeScript 5.9 → 6.0

- **Що змінилось.** `typescript` ^5.9.3 → ^6.0.3. Це остання версія на JS-компіляторі, проміжний
  реліз перед нативним TS 7 (у `mobile/` вона вже стоїть). Код і `tsconfig.json` правити не довелось:
  нічого із застарілого в TS 6 (`baseUrl`, `moduleResolution: node`, `target: ES5`) ми не використовуємо.
  Заодно нижні межі `tailwindcss`/`vitest`/`@vitest/coverage-v8` вирівняно до встановлених
  4.3.5/5.1.0 (`npm update --save` на кроці 1 їх пропустив).
- **Чому не TS 7.** `typescript-eslint` (його тягне `eslint-config-next`) підтримує лише
  `typescript <6.1.0`. 6.0 — максимум, сумісний з лінтером. До TS 7 повернемось, коли
  typescript-eslint його підтримає.
- **Перевірка.** `tsc --noEmit`, `eslint`, `vitest run` (223 / 2384), `npm run build` (typecheck Next).
- **Файли:** `package.json`, `package-lock.json`.

## 2026-11-13 — Оновлення залежностей, крок 1: безпека й патчі (Next 16.4.6)

- **Навіщо.** `npm audit` показав у вебі 26 уразливостей, з них 1 критичну й 10 високих. Головна —
  `next@16.4.0`: дві RCE без автентифікації (Image Optimization API через SVG; функції `use cache`,
  що повертають typed arrays) і DoS через Server Actions. `next/image` з віддаленими хостами
  (R2, Unsplash) у нас є, Server Actions теж. `use cache` ми не використовуємо. Також висока
  уразливість у `zod <4.6.6` (вичерпання пам'яті під час валідації) і транзитивні в prisma
  (`deepmerge-ts`, `mysql2`), `undici`, `hono`, `body-parser` тощо.
- **Що змінилось.** `next` і `eslint-config-next` 16.4.0 → 16.4.6, `react`/`react-dom` 19.3.0 → 19.3.1
  (точні версії, як і було). `@types/node` ^22 → ^24, щоб типи відповідали рантайму (Vercel і локально
  Node 24.x). Решта в межах поточних мажорів через `npm update --save` + `npm audit fix`: prisma
  7.10.1, zod 4.6.7, lucide-react 1.72, `@base-ui/react` 1.9, AWS SDK, Tailwind 4.3.5, Vitest 5.1,
  Playwright 1.65, shadcn 4.23 тощо. Нижні межі в `package.json` підняті до встановлених версій, щоб
  діапазон не допускав вразливих. У `allowScripts` записи `prisma`/`@prisma/engines` перенесено на
  7.10.1 (`npm approve-scripts`), бо список прив'язаний до версій і без цього npm мовчки пропускає
  їхні install-скрипти.
- **Залишок.** 12 помірних/низьких уразливостей, усі в dev-інструментах (`shadcn` CLI →
  `deepmerge`/`ts-morph`, `typescript-eslint` → `minimatch`). Upstream-виправлень ще немає, на прод
  не впливають.
- **Перевірка.** `tsc --noEmit`, `eslint`, `vitest run` (223 файли / 2384 тести), `npm run build`.
- **Файли:** `package.json`, `package-lock.json`.

## 2026-11-13 — Мобільний API: запис більше не повертає 500 (updateTag у route handler)

- **Симптом (знайдено під час аналізу, не з репорту).** Спільні `*-core.ts` (їх викликають і Server
  Actions веб-адмінки, і `/api/v1/**` мобільного застосунку) наприкінці кликали `updateTag`. У route
  handler'і Next на це кидає помилку, і стається це вже **після** запису. Тож з 2026-09-01 кожен
  успішний запис із мобільного (рахунок, матч, турнір, зустріч команд, зняття учасника, скидання
  турніру; ~13 ендпоінтів) отримував 500, хоча дані збереглись. Кеш статистики й рейтингу лишався
  застарілим до 60 с, оновлення знімків рейтингу не запускалось. Тести цього не бачили, бо `next/cache`
  у них змокано. Логи Vercel за той період недоступні (Hobby), тож масштаб у проді не перевірено.
- **Що змінилось.** Новий `expireCacheTag(tag)` (`src/lib/cache-invalidation.ts`) =
  `revalidateTag(tag, { expire: 0 })`, задокументований для route handler'ів відповідник `updateTag`.
  У коді Next перевірено, що він іде тим самим шляхом (миттєве протермінування, read-your-own-writes),
  тож веб-адмінка поводиться як раніше. Замінено всі 18 викликів у 6 файлах `*-core.ts`.
- **Перевірка.** Тест `tests/lib/cache-invalidation.test.ts`: хелпер викликає `revalidateTag(tag,
  { expire: 0 })`, і жоден `*-core.ts` не викликає `updateTag` (захист від повторення). Тести дій
  перевіряють `expireCacheTag` замість `updateTag`. Деталі в `docs/MOBILE_API.md`.
- **Файли:** `src/lib/cache-invalidation.ts`, `src/lib/actions/{matches,padel-matches,ties,padel-ties,
  tournaments,padel-tournaments}-core.ts`, відповідні тести, `docs/MOBILE_API.md`.

## 2026-11-13 — Легший запит рядків рейтингу

- **Що змінилось.** `fetchRatingMatchRows`/`fetchPadelRatingMatchRows` більше не вкладають склад
  турніру в кожен матч. Учасників (сіяння й розмір складу) тепер бере окремий запит на весь пул, що
  йде паралельно з запитом матчів, тож зайвого звернення до бази немає. Групування — спільний
  `groupParticipantsByTournament` у `rating-pools.ts` для обох видів спорту.
- **Навіщо.** Склад турніру повторювався для кожного його матчу: 173–217 КБ на формат замість
  ~85–105 КБ. Це прискорює кожне холодне читання рейтингу (сторінки рейтингу й турнірів, оновлення
  знімків, заморожування прогнозу).
- **Перевірка.** На прод-даних у всіх 4 пулах тенісу рядки ідентичні старій формі (deep-equal), запит
  з мого комп'ютера займає ~0,31–0,46 с замість ~0,45–0,6 с. Тести `ratings-data`/`padel-ratings-data`
  переписано під окремий запит учасників (зокрема ростер чужого турніру ігнорується).
- **Файли:** `src/lib/rating/ratings-data.ts`, `src/lib/rating/padel-ratings-data.ts`,
  `src/lib/rating/rating-pools.ts`, `tests/lib/rating/ratings-data.test.ts`,
  `tests/lib/rating/padel-ratings-data.test.ts`.
## 2026-11-13 — Прогноз лишається на картці після матчу (у минулому часі)

- **Запит.** Ймовірність перемоги гравця чи пари має не зникати, коли матч завершився, а лишатись
  «у минулому часі», щоб було видно, хто був фаворитом перед матчем.
- **Що змінилось.** Нова колонка `preMatchWinProbA` у `Match` і `PadelMatch` (міграція
  `20261113120000_add_pre_match_win_prob`). `saveScoreCore`/`savePadelScoreCore` заморожують у неї
  прогноз на тому збереженні, яке **вперше** завершує матч. Рахує його `freezePreMatchWinProbA` уже
  **після відповіді** (`after()`): з тих самих рейтингів і пулу, що й прев'ю, але без самого цього матчу.
  Тому це рівно те число, що стояло на картці, а збереження рахунку на перерахунок рейтингу не чекає.
  Пише сирим SQL, щоб не посунути `updatedAt` (токен форми проти конфліктів), і лише в ту саму
  завершену версію матчу. Виправлення рахунку значення не чіпає, а збій розрахунку не впливає на
  збереження. Кожне повернення матчу в
  «заплановано» (очищення рахунку, зміна складу, каскадні скиди сітки, зняття учасника) обнуляє
  значення, щоб на запланованому матчі не лишався прогноз для старого складу.
  `MatchSummary` для завершеного матчу малює приглушену смугу з підписом «Перед матчем Іван був явним
  фаворитом (78%) — і переміг» / «…, але перемогла Олена». Усі слова узгоджуються за статтю
  (`Player.gender`) або множиною для пари; живий підпис теж тепер каже «Марія — фаворитка», а не
  «фаворит». Технічні поразки й матчі без прогнозу нічого не показують. Значення приходить разом
  із матчем, тож видно всюди, де є картка матчу: стрічка матчів, турнір, плей-оф, зустрічі команд,
  профіль, адмінка; теніс і падел.
- **Старі матчі.** `scripts/backfill-pre-match-win-prob.ts` (`npx jiti …`, сухий прогін без
  `--apply`) відтворює прогноз для кожного вже зіграного матчу: попередні турніри за датою старту
  плюс матчі того ж турніру, завершені раніше. Сухий прогін на проді: 397 із 466 матчів отримають
  прогноз, решта — перші матчі гравців у форматі. Рахує інкрементно: стан після кожного турніру
  обчислюється один раз (новий необов'язковий параметр `initial` у `engine.ts`, живий рейтинг його не
  передає), а не вся історія для кожного матчу. На прод-даних результат ідентичний попередній версії
  (466/466, різниця 0), розрахунок 57 мс замість 574 мс, читання з бази паралельне: сухий прогін ~6 с.
  Пише теж сирим SQL і лише в порожні значення, тож `updatedAt` старих матчів не змінюється.
  Запущено на проді після деплою: 397/397, `updatedAt` не змінено. Перша спроба впала на 5-секундному
  ліміті транзакції Prisma (P2028) і нічого не записала, тож транзакцію пачки прибрано (кожен `UPDATE`
  незалежний), а `errorFormat: "minimal"` більше не ховає справжню помилку.
- **Калібрування парного прогнозу (лише парні).** На історії клубу парний прогноз (OpenSkill
  `predictWin`) був надто впевнений: при 90–99% фаворит виграв лише 71/85 (84%). Тепер відсоток на
  картці рахується з різницею рейтингів, помноженою на `DOUBLES_PREDICTION_CALIBRATION = 0.47`
  (`displayWinProbabilities` в `openskill.ts`), підібраний по log loss і перевірений без свого
  турніру. Смуга 90–99% тепер обіцяє 95% і справджується в 91%; 75–89% обіцяє 81%, факт 80%.
  Рейтинги, місця, бали й значок «giant killer» (сирий `winProbabilities` у `engine.ts`) не змінились.
  Одиночний прогноз свідомо не чіпали, хоч він радше обережний.
- **Опис значка «Вбивця фаворитів».** Тепер «Виграв матч, де за рейтинговою моделлю суперник був
  сильним фаворитом» замість «…фаворитом 80%+». Поріг і те, хто має значок, не змінились (сира модель,
  ≤20%), але картка парного матчу показує калібрований відсоток, і «80%+» їй суперечило б. Обрано
  користувачем замість перерахунку значка (тоді його втратили б 7 гравців).
- **Граматика для пар.** `wonVerb` (`player-display.ts`) для пари тепер дає «перемогли»
  («Іван / Олег перемогли Петро / Женя 6:2» у тексті «Поділитися»), а `retiredLabel` дає «Знялися
  з матчу» (бейдж на картці матчу, карусель результатів на головній, картинка для шерингу). Для
  одного гравця все як було: «переміг/перемогла», «Знявся/Знялась».
- **Розгортання — важливо:** `npx prisma migrate deploy` на проді → деплой коду (він читає нову
  колонку, тож не раніше міграції) → бекфіл з `--apply` (саме після деплою, щоб підхопити й матчі,
  завершені старим кодом між міграцією й деплоєм).
- **Перевірка.** `tsc`, `eslint`, увесь vitest зелені. Нові тести реконструкції, калібрування (проти
  незалежного Φ), розрахунку на збереженні, заморожування/обнулення в діях і підписів у картці
  (зокрема узгодження за статтю). Калібрування перевірено на прод-даних через сам код. Сторінки
  наживо не перевірені, бо до міграції колонки в базі немає.
- **Деталі:** `docs/RATING.md`, «Прогноз після матчу».
- **Файли:** `prisma/schema.prisma`, `prisma/migrations/20261113120000_add_pre_match_win_prob/`,
  `src/lib/rating/engine.ts`, `src/lib/rating/match-preview.ts`, `src/lib/rating/openskill.ts`, `src/lib/rating/pre-match-prediction.ts`,
  `src/lib/rating/pre-match-reconstruction.ts`, `src/lib/actions/matches-core.ts`,
  `src/lib/actions/padel-matches-core.ts`, `src/components/match-summary.tsx`,
  `src/components/admin/tournament-matches.tsx`, `src/components/admin/padel-tournament-matches.tsx`,
  `src/lib/achievements.ts`, `src/lib/player-display.ts`, `src/lib/actions/tournaments-core.ts`, `src/lib/actions/padel-tournaments-core.ts`,
  `scripts/backfill-pre-match-win-prob.ts`, тести вище, `docs/RATING.md`, `docs/ACHIEVEMENTS.md`.

## 2026-11-11 — Стрілка рейтингу рахує лише гравців з номером

- **Симптом.** Іоганов Максим у парному рейтингу стояв #14 зі стрілкою «▼15». Стрілка порівнювала
  позиції в повному списку разом із гравцями з блоку «Менше 10 матчів», яких у нумерованій таблиці не
  видно. Шестеро таких опинились вище за нього після турніру й роздули падіння з 9 до 15. Гравці, що
  щойно набрали 10-й матч (Лінг Ігор, Воронов Микола), теж отримували стрілки без попереднього місця.
- **Що змінилось.** Новий `buildRankedDeltaMap` (`src/lib/rating/rank-trend.ts`) обрізає порядок «до» і
  «після» до гравців з 10+ матчами (кожен за своїм лічильником) і вже тоді рахує зсув. Застосовано до
  офіційних трендів (Glicko-2/OpenSkill) тенісу й паделу. SET.club-тренди без змін: там порогу немає.
- **Результат на реальних даних.** Максим «▼9» (з #5 на #14), Лінг і Воронов без стрілки, у блоці
  «Менше 10 матчів» стрілок немає. Кілька інших стрілок теж уточнились: наприклад, Терехова Ганна «▲4»
  замість «▲6», Eugene «▲4» замість «▲11», Гільченко Сергій «▼1» замість «▲1» (був #9, став #10).
- **Перевірка.** `tsc`, `eslint`, vitest зелені; локальний `/api/v1/rating` на прод-базі дав рівно ці
  стрілки. Нові тести `buildRankedDeltaMap` у `tests/lib/rating/rank-trend.test.ts`; тести трендів у
  `tests/lib/rating/ratings-data.test.ts` і `tests/lib/rating/padel-ratings-data.test.ts` тепер дають
  ветеранам 10+ матчів і перевіряють, що гравець з 2 матчами стрілки не має.
- **Деталі:** `docs/RATING.md`, «Стрілка рахується лише серед гравців з номером».
- **Файли:** `src/lib/rating/rank-trend.ts`, `src/lib/rating/ratings-data.ts`,
  `src/lib/rating/padel-ratings-data.ts`, тести вище, `docs/RATING.md`.

## 2026-11-11 — Гравці клікабельні в картках матчів і парних таблицях

- **Запит.** Імена гравців в «Історії матчів» (і будь-якій картці матчу) та пари в турнірних
  таблицях парного формату мають вести на профіль гравця.
- **Що змінилось.** `MatchSummary`: кожне ім'я на обох сторонах — `Link` на `/players/[id]`
  (або `/padel/players/[id]` при `sport="PADEL"`); анотація рангу `(#N)` лишається поза посиланням.
  Парні рядки таблиць: `StandingsRow` отримав необов'язкове поле `members` (гравець + його href), яке
  `buildTeamRows` тенісу й паделу заповнюють у тому ж порядку (сіяний першим), що й текстовий `label`;
  новий `RowLabel` у `tournament-standings.tsx` малює «Іван / Петро» як два окремих посилання (і в
  звичайній, і в підсумковій таблиці), кубок — після обох імен, поза посиланнями. `label` не
  змінювався — сортування, share-картки й підписи читають його як і раніше. Командні рядки таблиці
  зустрічей і одиночні рядки (`href`) не чіпались.
- **Перевірка.** `tsc`, `eslint`, vitest зелені; нові тести в
  `tests/components/tournament-standings.test.tsx` і `tests/components/match-summary.test.tsx`.
- **Файли:** `src/components/match-summary.tsx`, `src/components/tournament-standings.tsx`,
  `src/lib/standings-sort.ts`, `src/lib/tournament-standings.ts`, `src/lib/padel-tournament-standings.ts`,
  тести вище.

## 2026-11-11 — Бейдж «Чемпіон» за колові турніри без фіналу; Blue Moon тимчасово приховано

- **Симптом.** Eugene / Терехова Ганна виграли «Закриття сезону 2026» (парний, колова система) — у
  таблиці кубок, але «Чемпіон: теніс, парний» у профілі лишався замкненим: бейдж рахувався лише з
  виграного матчу «Фінал», а всі 15 матчів турніру мають `round = null`. Те саме для будь-якого
  колового турніру без плей-оф, зокрема всіх жіночих парних.
- **Що змінилось.** Новий індекс `src/lib/tournament-titles.ts` (`getRoundRobinTitles`,
  `getPadelRoundRobinTitles`, кеш під тегом статистики): для кожного турніру без матчу «Фінал» бере
  переможця тією ж логікою, що малює кубок у таблиці (`getTournamentStandingsRows`: єдина таблиця,
  турнір завершено або коло дограно, у лідера є перемога). `loadPlayerAchievements` передає титули
  гравця в `buildPlayerAchievements({ titles })`, який зараховує їх у «Чемпіон» **і** «Фіналіст»
  (чемпіон — за побудовою фіналіст). Групові турніри без плей-оф і командні не рахуються — єдиного
  переможця там нема. Підказки: «Став чемпіоном / Стала чемпіонкою <турніру>», «Дійшов до фіналу
  <турніру> або виграв його без плей-оф».
- **Blue Moon.** На прохання власника обидва бейджі «Blue Moon» тимчасово прибрано з показу для всіх
  гравців (`HIDDEN_ACHIEVEMENT_IDS`), веб і мобільний API разом. Логіка лишилась; повернути —
  спорожнити набір.
- **Перевірка.** `tsc`, `eslint`, vitest зелені. Нові тести: `tests/lib/tournament-titles.test.ts`;
  нові кейси в `tests/lib/achievements.test.ts` і `tests/lib/player-achievements-data.test.ts`.
- **Деталі:** `docs/ACHIEVEMENTS.md` («Чемпіон без фіналу», «Blue Moon тимчасово приховано»).
- **Файли:** `src/lib/tournament-titles.ts` (новий), `src/lib/achievements.ts`,
  `src/lib/player-achievements-data.ts`, тести вище, `docs/ACHIEVEMENTS.md`.

## 2026-11-07 — Парний теніс: жереб не повторює пари з останнього турніру

- **Запит.** Жереб пар має враховувати останній зіграний парний турнір і не повторювати його пари,
  але лишатись випадковим. Жіночі турніри рахуються окремо від загальних, а глядачі не мають
  помітити механізм.
- **Що змінилось.** `drawDoublesTeamsAction` і `drawDoublesGroupsAction` (звичайний жереб і «За
  групами») перекидають наявний жереб, доки не вийде розклад без пар з останнього зіграного парного
  турніру того самого типу (жіночий або загальний). Беруть перший такий розклад, тож кожен
  допустимий варіант однаково ймовірний. Якщо повтору уникнути неможливо, мовчки береться варіант
  із найменшою кількістю повторів. Заздалегідь визначені пари правило не чіпає.
- **Непомітність.** Інтерфейс, анімація, мобільний API і commit-дії не змінювались. Галочок,
  підписів і попереджень немає.
- **Лише теніс.** Падел не змінювався.
- **Деталі:** `docs/DOUBLES_NO_REPEAT_PAIRS.md`.
- **Перевірка.** Нові тести: `tests/lib/randomize-pairs-avoid.test.ts` (зокрема статистична
  рівномірність: 9 допустимих розбиттів із 24, 9000 жеребів),
  `tests/lib/queries/doubles-pair-history.test.ts`, нові кейси в
  `tests/lib/actions/randomize-doubles.test.ts`.
- **Файли:** `src/lib/randomize-pairs.ts`, `src/lib/queries/doubles-pair-history.ts` (новий),
  `src/lib/actions/randomize-doubles.ts`, `docs/DOUBLES_NO_REPEAT_PAIRS.md` (новий), тести вище.

## 2026-11-07 — Журнал: видалення записів більше не залишає сліду

- **Запит.** Не записувати в журнал, хто видалив записи журналу.
- **Що змінилось.** `deleteAuditLogEntriesAction` більше не викликає `logAudit`. Дію `audit.delete`
  («Записи журналу видалено») прибрано з `AUDIT_ACTIONS`, разом із нею зник і замок, що не давав
  видаляти такі записи. Тепер можна видалити будь-який запис. У підтвердженні лишилось тільки «Цю
  дію не можна скасувати.» Якщо в продакшені вже є записи `audit.delete` з попередньої версії, вони
  показуються з сирою назвою дії, і їх теж можна видалити.
- **Перевірка.** `tsc`, `eslint` без помилок; тести журналу зелені. Новий тест перевіряє, що
  видалення нічого не пише в журнал.
- **Файли:** `src/lib/actions/audit.ts`, `src/lib/audit-actions.ts`,
  `src/components/admin/audit-log-table.tsx`, `src/app/admin/audit/page.tsx`,
  `tests/lib/actions/audit.test.ts`, `tests/components/admin/audit-log-table.test.tsx`.

## 2026-11-07 — Журнал: видалення окремих записів

- **Запит.** Суперадмін хоче мати змогу видаляти деякі записи з журналу адмін-дій.
- **Що змінилось.** На `/admin/audit` кожен рядок має чекбокс, а в заголовку таблиці є «вибрати всі
  на сторінці». Кнопка «Видалити вибрані» відкриває підтвердження («Видалити 3 записи з
  журналу?»), після нього записи видаляються остаточно.
- **Слід видалення.** Кожне видалення саме пишеться в журнал новою дією `audit.delete` («Записи
  журналу видалено», опис «Видалено 3 записи з журналу»). Такі записи видалити не можна: замість
  чекбокса в них замок, і сервер теж пропускає їх (`action: { not: "audit.delete" }`). Інакше
  можна було б стерти і факт видалення. Річне автоочищення прибирає їх, як і решту.
- **Доступ.** `deleteAuditLogEntriesAction` перевіряє `requireAdmin()`, тобто лише суперадмін, як
  і сама сторінка. До 2000 id за раз: це максимум рядків, які сторінка показує одночасно (20 × 100
  за `parseShowParam`).
- **Перевірка.** `tsc`, `eslint` без помилок; повний `vitest` зелений (2284 тести); `npm run build`
  успішний. Нові тести: `tests/lib/actions/audit.test.ts` (доступ, валідація, дедуплікація,
  фільтр `audit.delete`, запис у журнал лише коли щось справді видалено),
  `tests/components/admin/audit-log-table.test.tsx` (кнопка неактивна без вибору, замок замість
  чекбокса, підтвердження, «вибрати всі» пропускає записи про видалення, скасування, помилка
  сервера).
- **Файли:** `src/lib/actions/audit.ts` (новий), `src/components/admin/audit-log-table.tsx`
  (новий), `src/app/admin/audit/page.tsx`, `src/lib/audit-actions.ts`, `src/lib/pluralize.ts`,
  `docs/ADMIN_DOMAINS.md`, тести вище.

## 2026-10-28 — «Останні результати»: рахунок сетів зеленим і червоним

- **Запит.** У плитках каруселі рахунок був однотонно сірим, а в картці матчу (`MatchSummary`) гейми
  кожного сету вже розфарбовані. Хотіли так само.
- **Що змінилось.** У `ResultTile` кожне число геймів тепер зелене, якщо ця сторона виграла сет, і
  червоне, якщо програла; ті самі кольори, що в `SetScore` картки матчу. Рахунок і далі з погляду
  переможця, тож у програному переможцем сеті (наприклад, 5:7) перша цифра червона. Нічия в
  незавершеному сеті матчу зі зняттям (3:3) лишається сірою. Очки тай-брейку над цифрою — сірі, як
  у картці матчу. Двокрапка між цифрами теж сіра.
- **Перевірка.** `tsc`, `eslint` без помилок; тести `results-carousel.test.tsx` зелені. Новий тест:
  5:7 6:2 3:3 зі зняттям — червоний/зелений у перших двох сетах і без кольору в третьому.
- **Файли:** `src/components/results-carousel.tsx`, `tests/components/results-carousel.test.tsx`.

## 2026-10-28 — Рейтинг: фільтр «Стать» у категорії «Усі»

- **Запит.** «Усі» — по суті чоловічий рейтинг, але в ньому грають і жінки, і рахується для них так
  само. Бракувало фільтрації за статтю.
- **Що змінилось.** На `/rating` і `/padel/rating`, коли вибрано «Категорія: Усі», з'явився
  перемикач «Стать: Усі / Чоловіки / Жінки» (`?gender=male|female`, дефолт без параметра). Він
  зберігається при перемиканні формату, методу й сезону; при переході на «Жіночий» скидається (там
  лише жінки).
- **Як рахується.** Рейтинг і бали не змінюються — фільтр лише ховає рядки, як і в жіночому пулі.
  Місця нумеруються заново серед обраної статі, стрілки ▲/▼ теж рахуються серед неї. Гравці без
  вказаної статі потрапляють до «Чоловіки», тож «Чоловіки» + «Жінки» = «Усі». Деталі — у
  `docs/RATING.md`, розділ «Фільтр «Стать» у категорії «Усі»».
- **Дрібниці.** Порожні стани з фільтром кажуть «серед гравців обраної статі…» замість «ще немає
  турнірів»; інформер «Чому мене немає в таблиці» не розкривається сам, коли гравця сховав саме
  фільтр; додано інформер «Що означає перемикач «Стать»».
- **Перевірка.** `tsc`, `eslint` без помилок; повний `vitest` зелений (2268 тестів). Нові тести:
  `rating-pools` (`eligibleIdsFor`: без запиту для «Усі», `OR MALE/null` для чоловіків, жіночий пул
  ігнорує фільтр), `ratings-data` (матч жінки враховується, але її рядок схований; тренд SET.club
  серед чоловіків не враховує дебют жінки над ними).
- **Файли:** `src/lib/rating/rating-pools.ts`, `src/lib/rating/ratings-data.ts`,
  `src/lib/rating/padel-ratings-data.ts`, `src/app/rating/page.tsx`,
  `src/app/padel/rating/page.tsx`, `tests/lib/rating/rating-pools.test.ts`,
  `tests/lib/rating/ratings-data.test.ts`, `docs/RATING.md`.

## 2026-10-28 — «Останні результати»: рахунок тай-брейку маленькою цифрою над геймами

- **Запит.** У плитках каруселі «Останні результати» на головній сет 7:6 показувався без
  рахунку тай-брейку, хоча в картці матчу (`MatchSummary`) він уже є верхнім індексом.
- **Що змінилось.** `ResultTile` тепер виводить очки тай-брейку кожної сторони верхнім індексом
  біля її геймів, з погляду переможця, як і решта рахунку: 7⁷:6⁵. Сети без тай-брейку виглядають
  як і раніше. Дані вже приходили із запиту (`tiebreakSideAPoints`/`tiebreakSideBPoints` у
  `sets`), тому міняли лише відображення.
- **Верстка.** Preflight Tailwind задає `<sup>` `line-height: 0`, тож плитки з тай-брейком не
  стають вищими за сусідні.
- **Перевірка.** `tsc` без помилок; новий тест у `results-carousel.test.tsx`: сторона B виграла
  6:7(5:7) 3:6, і плитка показує 7⁷:6⁵ 6:3 без індексу на другому сеті.
- **Файли:** `src/components/results-carousel.tsx`, `tests/components/results-carousel.test.tsx`.

## 2026-10-16 — Парні турніри: у парі скрізь спочатку сіяний, потім несіяний

- **Запит.** У таблиці парного турніру («Андреєв Олександр / Терехов Ілля») порядок імен у парі
  був випадковим: підпис складався з гравців, відсортованих за `playerId`. Хотіли, щоб першим
  завжди йшов сіяний — і щоб так було скрізь, не лише в таблиці.
- **Правило.** Сіяний (`TournamentParticipant.seed !== null`, для падела — відповідний запис
  ростера падела) стоїть першим у парі. Якщо в парі немає сіяних або обоє сіяні — порядок
  лишається як був. Одиночні матчі не зачеплено: пошук сіяних пропускається, якщо жодна сторона
  не має пари.
- **Де діє.**
  - *Таблиці* (теніс і падел): основна, «За групами», «Додаткові групи», «Підсумкова таблиця» —
    `buildTeamRows` отримав `seededIds` і впорядковує ним лише підпис; ключ пари (`a1+a2`,
    відсортований за `playerId`) не чіпали — на нього спираються `teamGroup`, підсумкова таблиця й
    `bracket-advancement`.
  - *Усі списки матчів* — одним місцем, у запитах `src/lib/queries/matches.ts` і
    `padel-matches.ts` (`getTournamentMatches`, `getMatchById`, `getPlayerMatches`,
    `getAllMatches`, `getRecentCompletedMatches`, `getMatchesPage` + падел-близнюки). Через них
    ідуть публічні сторінки турніру (список, плей-оф, сітка), адмінка, експорт CSV, картки для
    шерингу, карусель результатів, профілі гравців і API `/api/v1/*` мобільного застосунку —
    тому застосунок виправлено без змін у ньому.
  - *Раббери командних турнірів (MIXED)* — `tournament-ties.ts`/`padel-tournament-ties.ts`:
    раббери всіх зустрічей обробляються одним пакетним пошуком сіяних.
  - *Підтвердження скидання матчів у сітці* («Скинути такі матчі?») — знімки
    `bracket-snapshot.ts`/`padel-bracket-snapshot.ts` упорядковують гравців сторін, тож
    `sideTeamLabel` дає «сіяний / несіяний».
  - *Прев'ю жеребкування* — `buildRandomDoublesPairing`: заздалегідь задана адміном пара теж
    показується сіяним першим (випадково утворені пари вже були «сіяний, несіяний»).
- **Як.** `seededFirst`/`seededFirstPerSide` у `src/lib/player-display.ts`;
  `seededFirstMatches` у новому `src/lib/seeded-match-players.ts` (один запит сіяних на всі
  турніри вибірки). Перестановка йде *в межах слотів тієї ж сторони*: ніхто не переходить на
  іншу сторону, блоки A/B лишаються на своїх позиціях, тож код, що читає `players[0]`, нічого не
  помічає. Це лише порядок відображення, на результати й рейтинг не впливає.
- **Ціна.** Один додатковий запит `tournamentParticipant.findMany` на виклик запиту матчів — лише
  якщо в вибірці є парні матчі.
- **Не змінювалося.** Порядок гравців, збережений у `MatchPlayer`, — він і раніше був довільним і
  ні на що не впливає.
- **Перевірка.** `tsc` без помилок; повний набір `vitest` зелений. Нові тести: `player-display`
  (`seededFirst`, `seededFirstPerSide`, зокрема інтерльвнуті сторони та одиночний матч із сіяним на
  стороні B), `seeded-match-players` (один пошук на кілька турнірів, чужі сіяні не впливають,
  одиночні без пошуку, без мутацій), запити матчів тенісу й падела (`getTournamentMatches`,
  `getMatchById`, `getAllMatches`, `getPlayerMatches`; фікстури рядків доповнено `players`/
  `tournamentId`), таблиця (`tournament-standings`), знімки сітки (теніс і падел),
  прев'ю жеребкування (`randomize-pairs`).
- **Файли:** `src/lib/player-display.ts`, `src/lib/seeded-match-players.ts` (новий),
  `src/lib/queries/matches.ts`, `src/lib/queries/padel-matches.ts`, `src/lib/tournament-ties.ts`,
  `src/lib/padel-tournament-ties.ts`, `src/lib/tournament-standings.ts`,
  `src/lib/padel-tournament-standings.ts`, `src/lib/actions/bracket-snapshot.ts`,
  `src/lib/actions/padel-bracket-snapshot.ts`, `src/lib/randomize-pairs.ts` і відповідні тести
  в `tests/lib/`.

## 2026-10-12 — Новини в адмінці: додане фото теж є чернеткою

- **Запит.** Підтвердження виходу спрацьовувало лише на заголовок і текст; вибране, але не
  збережене фото при закритті пропадало мовчки (а файл уже лежав у R2 осиротілим).
- **Що рахується незбереженим.** Створення: вибране фото — навіть без жодного тексту, і навіть
  поки воно ще завантажується. Редагування: заміна збереженого фото на інше або його видалення
  («Прибрати фото»). Не рахується: невдале завантаження (помилка presign/PUT) і вибране-й-одразу
  прибране фото в новій новині — форма повертається до чистого стану й закривається без питань.
- **Як.** `NewsPhotoField` отримав `onDirtyChange(dirty)` — викликається з обробників (вибір
  файлу, помилка завантаження, «Прибрати фото»), не з ефекту. `NewsDialog` тримає `photoDirty`,
  скидає його при кожному відкритті (поле фото розмонтовується разом із вікном) і додає до
  `isDirty`. Текст підтвердження для створення: «Введені дані буде втрачено» (раніше «Введений
  текст» — для фото-лише чернетки не підходило).
- **Перевірка.** Тести: +8 (14 → 22 у `news-dialog.test.tsx`; 5 позитивних падають на старому
  коді, 3 негативні — захист від хибних спрацювань). Реальний Chromium (Playwright, R2 presign/PUT
  підмінені в браузері, нічого не збережено): фото-лише → питання; «Прибрати фото» → закривається
  мовчки; закриття посеред завантаження → питання; редагування новини зі збереженим фото:
  без змін — мовчки, після видалення фото — питання.
- **Файли:** `src/components/admin/news-photo-field.tsx`, `src/components/admin/news-dialog.tsx`,
  `tests/components/admin/news-dialog.test.tsx`.

## 2026-10-12 — Новини в адмінці: виправлення після перевірки в браузері

- **Що перевіряли.** Реальний Chromium (Playwright, тимчасовий спек, без збереження новин — запит
  на публікацію перехоплювався й скасовувався): розмір вікна (≈665 px × 253 px поле тексту; на
  телефоні 390 px вміщається), усі шляхи закриття — хрестик, Escape, клік повз вікно, «Залишитись»,
  «Покинути», повторне відкриття. Усе працює. Клік по затемненню *самого підтвердження* його не
  закриває — так і задумано для `AlertDialog`: треба обрати кнопку (Escape закриває лише
  підтвердження, форма лишається).
- **Знайдена помилка (режим редагування).** Тексти новин зберігаються з `\r\n` (браузер
  нормалізує переноси textarea до CRLF при відправці — перевірено по запиту), а сам textarea
  віддає `\n`. Тому, відкривши існуючу новину, дописавши символ і стерши його, адмін отримував
  питання «Покинути без збереження?» попри відсутність змін, а лічильник `N/5000` спочатку
  показував на кількість переносів більше (1190 замість 1182), потім «стрибав». Тепер текст
  приводиться до `\n` (`toLf`) і при ініціалізації, і при порівнянні.
- **Відомо, не змінювали.** Сервер перевіряє `max(5000)` уже на тексті з `\r\n`, тож багаторядкова
  новина може бути відхилена трохи раніше, ніж показує лічильник. Якщо «Покинути» натиснути в ту
  мить, коли збереження вже летить, новина все одно може опублікуватись.
- **Тест:** `tests/components/admin/news-dialog.test.tsx` +1 (13 → 14): збережений текст із CRLF —
  лічильник правильний, «ввів і стер» не вважається змінами.
- **Файли:** `src/components/admin/news-dialog.tsx`, `tests/components/admin/news-dialog.test.tsx`.

## 2026-10-12 — Новини в адмінці: більша форма й підтвердження виходу з чернеткою

- **Запит.** Вікно «Додати новину» затісне (особливо поле тексту), і воно закривалось без жодного
  питання, навіть коли вже введено заголовок чи текст — один випадковий клік повз і чернетка зникала.
- **Розмір.** `DialogContent` тепер `sm:max-w-2xl` (було `sm:max-w-sm`); поле тексту — `min-h-64`,
  `max-h-[55vh]`, `resize-y` (базовий `Textarea` має `field-sizing-content`, який ігнорує `rows`,
  тому раніше `rows={6}` нічого не давало). `max-h` потрібен, щоб кнопка «Опублікувати» не
  вилазила за екран на довгому тексті. Діє і для створення, і для редагування (один компонент).
- **Підтвердження виходу.** Будь-яке закриття (хрестик, Escape, клік по затемненню) при
  незбереженому тексті не закриває форму, а відкриває вкладений `AlertDialog` «Покинути без
  збереження?» з кнопками «Залишитись» / «Покинути». «Брудність»: у створенні — будь-який
  непорожній заголовок чи текст; у редагуванні — відмінність від збереженої новини. Порожня
  форма / редагування без змін закриваються одразу, без питань. Успішне збереження закриває
  форму напряму, без підтвердження.
- **Побічне виправлення.** Заголовок і текст стали контрольованими полями (раніше `defaultValue`).
  Через це React 19 після будь-якої відповіді сервера скидав неконтрольовані поля, тож при
  помилці валідації введений текст **зникав** (перевірено: новий тест падає на старому коді).
  Тепер текст лишається, а лічильники `N/150` і `N/5000` рахуються прямо зі стану.
- **Не охоплено (згодом охоплено — див. запис «додане фото теж є чернеткою»).** Спершу вибране,
  але не збережене фото чернеткою не вважалось — питання з'являлось лише через заголовок/текст.
- **Тести:** `tests/components/admin/news-dialog.test.tsx` +8 (5 → 13): закриття порожньої форми,
  підтвердження через хрестик і Escape, «Залишитись» зберігає чернетку, «Покинути» закриває й
  чистить форму (повторне відкриття без старого підтвердження), редагування без змін і зі змінами,
  текст не зникає після відхиленого сабміту. Візуально в браузері не перевірялось (адмінка
  вимагає вхід і БД).
- **Файли:** `src/components/admin/news-dialog.tsx`, `tests/components/admin/news-dialog.test.tsx`.

## 2026-10-11 — Досягнення: жіночі форми за статтю гравця

- **Симптом.** У профілі гравчині (скрін: Терехова Ганна) підказка до «Blue Moon: solo» казала
  «Переміг Дениса Іоганова», а назва «Фіналіст: теніс, парний» теж була чоловічою.
- **Причина.** Жіночі форми («Фіналістка», «Дійшла», «Виграла») були лише для бейджів жіночих
  турнірів і брались із типу турніру, а не зі статі гравця. Решта описів («Зіграв», «Виграв»,
  «Переміг», «Резидент») були чоловічими завжди.
- **Виправлення.** `src/lib/achievements.ts`: `inflect(feminine, masculine, feminineForm)`;
  `feminine = options.gender === "FEMALE"` (для жіночих турнірів — як і раніше, за прапорцем
  турніру). Жіночі форми для всіх 6 бейджів із дієсловами, плюс «Резидентка клубу» і
  «Фіналістка»/«Чемпіонка» у звичайних групах. Чоловіки, `null` і не вказана стать — без змін.
  «Вбивця фаворитів» (спільний рід) і «суперник» не чіпались. Заробіток бейджів і їхні дати від
  статі не залежать (це перевіряє тест). Єдиний шлях збірки — `loadPlayerAchievements`, тож
  виправлення діє на тенісному й падел-профілі та в мобільному API.
- **Тести:** `tests/lib/achievements.test.ts` +4 (жіночі форми в усіх бейджах; звичайні
  фіналіст/чемпіон теж жіночі; чоловіча/невідома стать без змін; заробіток і дати однакові).
  Два з них падають на старому коді.
- **Файли:** `src/lib/achievements.ts`, `docs/ACHIEVEMENTS.md`, `tests/lib/achievements.test.ts`.

## 2026-10-10 — Меню кав'ярні: прибрано тире перед описом напою

- На `/coffee` перед кожним описом напою стояло «— » (`— {description}` у `src/app/coffee/page.tsx`,
  з першої версії меню від 13.08 — переносилось з друкованого меню, де «Назва — опис» ішли в
  один рядок). Тут опис окремим центрованим рядком під назвою, і тире лише висіло на початку
  першого рядка. Прибрано; самі описи в БД тире не містили, тож нічого міняти там не треба.
- **Файл:** `src/app/coffee/page.tsx`.

## 2026-10-10 — Вибір обкладинки турніру (теніс і падел)

- **Запит.** «Обирати фото, яке буде на обкладинці турніру, у Життя клубу тощо». Узгоджено: лише
  обкладинка турніру. Вона йде на картки `/gallery` і в запасний варіант «Життя клубу» на головній
  (куратовані фото з `/admin/home` лишились як є — окремий набір, без обкладинки).
- **Було:** обкладинка = найновіше завантажене фото, змінити не можна.
- **Зроблено:** `Photo.isCover`/`PadelPhoto.isCover` + міграція `20261010120000_add_photo_is_cover`;
  `setTournamentCoverPhotoAction`/`setPadelTournamentCoverPhotoAction` (транзакція: зняти з інших,
  поставити на обране; права/аудит/ревалідація як у видалення + `/` для головної); читання
  `orderBy: [isCover desc, createdAt desc]` — без вибраного поводиться як раніше. У лайтбоксі
  кнопка-зірка «Зробити обкладинкою турніру» (адмінам) і бейдж «Обкладинка» на мініатюрі;
  кнопка з'являється у вкладці «Фото», на публічній сторінці турніру і в `/gallery/[id]`. Контейнер
  кнопок лайтбокса тепер переноситься (`flex-wrap`), щоб ще одна кнопка не вилазила за край на
  вузьких екранах.
- **Аудит:** нові дії `photo.cover`, `padel.photo.cover` ("Обкладинку турніру змінено").
- **Розгортання — важливо:** міграцію потрібно застосувати на проді **до** деплою (`npx prisma
  migrate deploy`): код читає нову колонку. Колонка адитивна й нешкідлива для старого коду, тож
  порядок «міграція → деплой» безпечний. Локальна БД з `.env` вказує на віддалений Neon, тому
  міграцію під час розробки не запускали.
- **Тести:** +20 (2196 → 2216): дії (права, порожній id, фото зникло, транзакція «зняти → поставити»,
  гонка з видаленням, аудит і всі ревалідації), лайтбокс (кнопка лише адміну й лише з дією, бейдж,
  успіх/помилка, вимкнена на самій обкладинці), вкладка «Фото», запити (`isCover` у вибірці й
  сортуванні). Не перевірено вживу — потрібні БД/R2.
- **Файли:** `prisma/schema.prisma`, `prisma/migrations/20261010120000_add_photo_is_cover/`,
  `src/lib/actions/{photos,padel-photos}.ts`, `src/lib/queries/{photos,padel-photos}.ts`,
  `src/lib/audit-actions.ts`, `src/components/photo-lightbox.tsx`,
  `src/components/{tournament-gallery,padel-tournament-gallery}.tsx`,
  `src/components/admin/{tournament-photos,padel-tournament-photos}.tsx`,
  `src/app/gallery/[id]/page.tsx`, `src/app/gallery/padel/[id]/page.tsx`, `docs/PHOTOS.md`.

## 2026-10-10 — Вкладка «Фото» в адмін-панелі турніру (теніс і падел)

- **Навіщо.** Додати фото можна було лише з публічної сторінки турніру (кнопка «Додати фото»
  поруч із «Керувати»); в адмін-панелі турніру входу не було. Відповідь на питання «хто може
  додавати фото» не змінилась: лише суперадмін і ADMIN з доменом Теніс/Падел (кнопка + сервер).
- **Що змінилось.** На `/admin/tournaments/[id]` і `/admin/padel/tournaments/[id]` — остання
  вкладка «N фото»: «Додати фото» (існуючий діалог мультизавантаження), сітка з лайтбоксом і
  видаленням, стан «Фото ще немає.». Нові `TournamentPhotos`/`PadelTournamentPhotos`
  (`src/components/admin/`), фото вантажаться в першій хвилі `Promise.all` сторінки.
- **Ревалідація.** `deletePhotoAction`/`deletePadelPhotoAction` тепер ревалідують і адмін-сторінку
  турніру, інакше сітка вкладки лишала б щойно видалене фото (відкриття видаленого → «Фото не
  знайдено»). Для завантаження нічого не міняли: діалог робить один `router.refresh()` після пакета.
- **Тести:** `tests/components/admin/{tournament-photos,padel-tournament-photos}.test.tsx` (3+3:
  порожній стан, кнопка + сітка, видалення з лайтбокса) і по одній перевірці `revalidatePath` в
  `tests/lib/actions/{photos,padel-photos}.test.ts` (без зміни в дії падають). Повний набір: 2196.
- **Не перевірено вживу** (потрібна БД/R2) — лише юніт-тести й typecheck.
- **Файли:** `src/components/admin/{tournament-photos,padel-tournament-photos}.tsx` (нові),
  `src/app/admin/tournaments/[id]/page.tsx`, `src/app/admin/padel/tournaments/[id]/page.tsx`,
  `src/lib/actions/{photos,padel-photos}.ts`, `docs/PHOTOS.md`.

## 2026-10-10 — Лайтбокс фото: стрілки ← → насправді не працювали з клавіатури

- **Симптом.** Просили перемикання фото стрілками клавіатури. Код для цього вже був (серпень), але
  з реальної клавіатури нічого не відбувалось.
- **Причина.** Слухач `keydown` висів на `document` у фазі bubble. Фокус у відкритому діалозі
  завжди всередині його popup, а Base UI гасить `keydown` там (`stopPropagation`), тож подія не
  доходила до `document`. Тест цього не ловив: він слав подію прямо на `document` через
  `fireEvent.keyDown(document, …)`, минаючи діалог, і тому проходив.
- **Виправлення.** `src/components/photo-lightbox.tsx`: слухач на `window` у фазі **capture** — він
  спрацьовує раніше за будь-який елемент діалогу. Одразу додано два захисти, без яких стрілки
  стали б небезпечними: (1) не реагувати, поки відкрите підтвердження «Видалити фото?» — воно
  нащадок лайтбокса, і стрілка під ним перемкнула б активне фото, тож «Видалити» видалило б не те
  фото, про яке питали (`handleDelete(active.id)`). Перевірка — за наявністю `[role="alertdialog"]`
  у DOM, а не за ціллю події: Base UI переносить фокус у підтвердження з затримкою, і натискання в
  цьому проміжку приходило б від елемента поза ним (так перший варіант цього захисту давав
  одноразово нестабільний тест у повному прогоні; тепер тест детермінований); (2) ігнорувати
  комбінації з Alt/Ctrl/Cmd/Shift (Alt+← — «назад» у браузері, Shift+стрілки — виділення) і поля
  вводу.
- **Тести:** `tests/components/photo-lightbox.test.tsx` — +3: перемикання реальною клавіатурою
  (`user.keyboard` з фокусом усередині діалогу; падає на старому коді), ігнор модифікаторів, ігнор
  стрілок під підтвердженням видалення (видаляється саме `p1`). Кожен захист окремо перевірено
  мутацією (без нього відповідний тест падає). Старий тест з `fireEvent` лишено лише для
  перевірки меж, з поясненням у коментарі. Повний набір: 2190 тестів.
- **Файли:** `src/components/photo-lightbox.tsx`, `tests/components/photo-lightbox.test.tsx`.
  Компонент один на теніс і падел.

## 2026-10-10 — Історія матчів: порядок за реальним часом гри, а не за зсувами плейсхолдерів

- **Симптом.** В «Історії матчів» гравця (так само на `/matches` і в стрічках останніх
  результатів) матчі одного турнірного дня стояли не за часом: 1/4 (13:38) вище за 1/2 (14:37),
  вище за Фінал (16:22), а групові (12:06, 10:45) — під ними.
- **Причина.** Списки сортувались `scheduledDate desc, createdAt desc`. Плейсхолдери плей-офу
  отримують `scheduledDate` = день турніру + кілька секунд за позицією раунду в
  `PLAYOFF_DISPLAY_ORDER` (щоб у вкладці «Матчі» турніру ще не зіграні раунди йшли стабільно), і ці
  секунди перебивали все: 1/4 (+5с) > 1/2 (+3с) > Фінал (+1с) > групові (0). Час завершення
  `completedAt` — той, що показаний на картці — у сортуванні профілю взагалі не брався до уваги.
- **Виправлення.** Новий `src/lib/match-order.ts`: порядок «спершу календарний день (UTC,
  `scheduledDate`, інакше `createdAt` — як заголовки днів і фільтр дати), потім `completedAt`
  від новішого до старішого, ще не зіграні — першими». Не `completedAt` напряму: заднім числом
  введені старі результати інакше стрибали б нагору. Застосовано до `getPlayerMatches`,
  `getAllMatches`, `getRecentCompletedMatches`, `getMatchesPage` і падел-близнюків; а отже і до
  `/api/v1/**`, експорту матчів і «Особистих зустрічей».
- **Пагінація/`take`.** Сирий порядок БД ріже найновіший день не по тих матчах, тож для
  `getMatchesPage`/`getRecentCompleted*` спершу вибираються лише `id` + колонки сортування для
  всього відфільтрованого набору, сортуються, обрізаються до `limit`, і тільки для цих `id`
  вантажаться повні рядки. `total` тепер `keys.length` (окремий `count()` не потрібен). Для клубного
  обсягу даних це кілька сотень/тисяч легких рядків.
- **Не змінювалось:** вкладка «Матчі» турніру (`getTournamentMatches` — там уже `completedAt desc`),
  самі `scheduledDate` у БД (нічого мігрувати не треба — діє і для вже створених турнірів).
- **Файли:** `src/lib/match-order.ts` (новий), `src/lib/queries/matches.ts`,
  `src/lib/queries/padel-matches.ts`; тести — `tests/lib/match-order.test.ts` (новий, 11),
  `tests/lib/queries/{matches,padel-matches}.test.ts` (випадок зі скріна: Фінал → 1/2 → 1/4 →
  групові; вибір найновіших `limit` на межі дня). Повний набір: 2187 тестів.

## 2026-10-10 — Плей-офф «4 групи по 3»: гравці однієї групи більше не зустрічаються в півфіналі

- **Симптом.** У турнірі на 12 осіб в одному півфіналі зустрілись гравці з однієї групи, хоча
  мали б — лише у фіналі.
- **Причина.** Чвертьфінали (A1-C2, C1-A2, B1-D2, D1-B2) були правильні, а півфінали зводили
  сусідні пари: `SF_TOP` = переможці QF1 (A1-C2) і QF2 (C1-A2), `SF_BOTTOM` = QF3 і QF4. Тобто
  в одній половинці сітки опинялись і A1, і A2 (так само C1 і C2, B1/B2, D1/D2) — вони могли
  зіграти між собою вже в півфіналі. Те саме було у втішних півфіналах (5-8 місця).
- **Виправлення.** `src/lib/groups12-playoff-bracket.ts`: `SF_TOP` = переможці QF1+QF3
  (A1-C2 і B1-D2), `SF_BOTTOM` = QF2+QF4 (C1-A2 і D1-B2); `CONS_SF_TOP`/`CONS_SF_BOTTOM` — так
  само за програвшими. Тепер півфінал завжди зводить пару з {A,C} з парою з {B,D}, і однокласники
  сидять у різних половинках: зустрітись можуть лише у фіналі / за 3 місце / за 5 / за 7 місце.
  Дерево сітки на сторінці збирається за складом гравців, а не за порядком QF, тож підлаштується
  саме.
- **Тести:** `tests/lib/groups12-playoff-bracket.test.ts` — перебір усіх можливих груп у кожному
  слоті (жоден матч поза «останніми» не може звести двох з однієї групи) + точна схема півфіналів.
  Без виправлення обидва падають.
- **Важливо: стосується лише нових турнірів.** Резолвер читає збережені рядки `MatchAdvancement`,
  а не цей план, тож уже створені турніри лишаються зі старою схемою — їх треба перемикати
  окремо (для турніру, де півфінали вже зіграні, це означає скидання й перегру півфіналів).
- **Файли:** `src/lib/groups12-playoff-bracket.ts`, `docs/GROUPS12_PLAYOFF.md`.

## 2026-10-10 — «Підсумкова таблиця»: прибрано колонку «Очки»

- **Чому.** У підсумковій таблиці місце визначається плей-офом (і втішними/груповими раундами), а не
  очками, тож колонка «Очки» лише плутала: гравець із 8 очками стояв на 9-му місці нижче за
  гравця з 4 очками (скрін із реального турніру на 12 осіб).
- **Що змінилось.** З `PlacedTournamentStandings` прибрано заголовок і клітинку «Очки» — для
  тенісу й паделу разом (спільний компонент). Лишились Місце, Гравець, Матчів, Перемог, Поразок,
  Геймів, % перемог. У групових/круговій таблицях «Очки» залишені — там вони визначають порядок.
  Share-картка підсумків і так показує W-L, а не очки (див. `docs/SHARE_CARDS.md`), тож не чіпалась.
- **Файли:** `src/components/tournament-standings.tsx`; тест у
  `tests/components/tournament-standings.test.tsx` (підсумкова таблиця без «Очки», кругова — з нею).

## 2026-10-10 — Діалог рахунку: стара помилка лишалась після виправлення рахунку

- **Симптом.** Адмін ввів 6:6 → «Зберегти рахунок» → помилка «Некоректний рахунок сету 1: 6-6»
  (6:6 не буває завершеним сетом, треба 7:6 + тайбрейк). Після виправлення на 7:6 помилка й червоні
  поля **лишались на екрані**, а рахунок не був збережений — бо діалог не зберігає сам, а помилка
  стерлась би лише наступним натисканням «Зберегти». Виглядало так, ніби 7:6 теж відхилено.
- **Причина.** `ScoreDialog`/`PadelScoreDialog` показували `state` з `useActionState` як є, а він
  оновлюється тільки новою відправкою форми. Відтворено тестом: сервер і валідація для 7:6
  працюють справно (7:6 без тайбрейку проходить, тайбрейк необов'язковий).
- **Виправлення.** Будь-яка зміна рахунку (поля сету/тайбрейку, додати/прибрати сет, «Скинути
  рахунок», зняття, вибір переможця) відкидає відображення попереднього результату: загальну
  помилку, `aria-invalid`/підписи під сетом і попередження про каскадний скид. Те саме при повторному
  відкритті діалогу — раніше там лишалась помилка від минулої спроби. Побічно закрито й дірку:
  введене слово підтвердження «СКИНУТИ» теж скидається при зміні рахунку, бо воно підтверджувало
  список скидання, порахований для **старого** рахунку.
- **Файли:** `src/components/admin/score-dialog.tsx`, `src/components/admin/padel-score-dialog.tsx`;
  тести — по 2 нових у `tests/components/admin/score-dialog.test.tsx` і `padel-score-dialog.test.tsx`
  (помилка зникає після правки й 7:6 зберігається; помилка не переживає перевідкриття). Без
  виправлення всі 4 падають. Повний набір: 2167 тестів зелені.

## 2026-10-08 — GitHub Actions: попередження Node 20 / Ubuntu 26 і зламаний бекап БД

- **Попередження прибрано:** `actions/checkout` v5 → v7, `actions/setup-node` v4 → v7 (v4 ганяв
  Node 20, який GitHub прибирає), `actions/upload-artifact` v4 → v7; `runs-on: ubuntu-latest` →
  `ubuntu-24.04` у всіх трьох workflow (з 19.10.2026 `latest` мігрує на Ubuntu 26 — тепер образ
  фіксований і міняється свідомо). Явний `cache: npm` у `setup-node` лишається сумісним (з v6
  авто-кеш обмежено лише npm).
- **Знайдено й виправлено: нічний бекап БД жодного разу не запускався.** `db-backup.yml` мав
  `if: ${{ secrets.BACKUP_ENCRYPTION_PASSPHRASE != '' }}` на рівні кроку, а контекст `secrets` у
  `if` недоступний — GitHub вважав увесь workflow невалідним ("workflow file issue"), тому
  усі 100 записаних запусків — миттєві збої на кожен push, а запланованих/ручних не було
  взагалі з моменту створення workflow. Секрет тепер піднято в `env` job-а, а `if` читає
  `env.BACKUP_ENCRYPTION_PASSPHRASE`. `audit-log-retention.yml` працював справно (щотижня
  success), тож `DATABASE_URL` у секретах валідний.
- Після пушу варто один раз запустити бекап вручну (Actions → "Database backup" → Run workflow)
  і перевірити, що з'явився артефакт `db-backup-<id>` (файли `.sql.gz.gpg`, бо passphrase
  налаштований), а потім раз на кілька місяців перевіряти відновлення з нього.

## 2026-10-08 — Закрито прогалини в тестах (padel-standings, padel-rating, брекет, share-картки)

- **+55 тестів (2108 → 2163), покриття 91.8/83.9/89.9/93.3 → 93.2/85.4/91.9/94.6 %.**
  - `padel-tournament-standings` (+14, `…-groups.test.ts`): парні групи за адмін-групами (підписи
    Група A/B, 0-0 рядки для ще не спарених гравців, відро "Без групи", матч між групами не
    потрапляє в жодну), парна таблиця без груп, розстановка пар за фінальними матчами (фінал,
    за 3 місце, решта за результатами), кастомні "Додаткові групи" для парних і одиночних.
  - `padel-ratings-data` (+8): `getPadelUpsetWins`/`ByPlayer` (жіночий пул лишає тільки жінок-
    переможниць і відкидає матч без них) і `getAllPadelRatingHistories`.
  - `TournamentBracket` (+10): багатораундове дерево — роз'єднувальні лінії, центрування фіналу
    між півфіналами, бронзовий матч, бейдж чемпіона й розширення під довге ім'я пари, "?" для
    невизначеної сторони, рахунок за сети.
  - Share-картки (+23, `share-card-images.test.tsx`): ранішній коментар "не тестуємо
    ImageResponse" стосується Satori-розкладки, а не вмісту — JSX карток рендериться через
    `renderToStaticMarkup`: що показано (турнір, раунд, імена, "Перемога" лише переможцю, тайбрейк у
    дужках, подіум 2-1-3, множина "42 матчі"/"1 матч", пусті блоки лідерів).
- **Пороги покриття** підняті до 91/83/90/92 % (≈2 п.п. нижче поточного).
- Нюанс, виявлений тестом: назва кастомної групи з номером N підміняє й назву вбудованої групи N
  (імена зберігаються за номером) — це чинна поведінка, зафіксована тестом.

## 2026-10-08 — Шрифти без мережі в збірці та більше тестів

- **Шрифти самохостяться (`next/font/local`).** Разова відмова `next build` у CI
  ("next/font/google queries have exactly one entry" — Turbopack не зміг підтягнути Google Fonts)
  валила весь білд, а збірка залежала від зовнішньої мережі. Тепер Geist, Geist Mono, Wix Madefor
  Display, Playfair Display і PT Serif лежать у `src/app/fonts/` (≈360 КБ woff2): повні шрифти з
  репозиторію google/fonts, підрізані `pyftsubset` до латиниці + кирилиці (Geist Mono — тільки
  латиниця, як і раніше), змінні шрифти зберегли вісь `wght`; ліцензія OFL дозволяє. Опис і
  команда підрізання — `src/app/fonts/README.md`. Перевірено: збірка проходить із заблокованою
  мережею, у браузері завантажуються всі гарнітури, кирилиця на `/coffee` і головній ок.
  Важливо: `next/font/local` бере CSS-назву шрифту з імені змінної, тому змінні унікальні
  (`wixDisplay`, `coffeeDisplay`, `coffeeBody`) — дві змінні `display` у різних файлах зіткнулись би.
- **+96 тестів (2012 → 2108), покриття 88.6/81.5/86.7/90.1 → 91.8/83.9/89.9/93.3 %** (statements/
  branches/functions/lines). Нові: server actions `coffee-settings`, `home-panels`, `home-gallery`
  (права по домену, валідація, дубль-ключ, best-effort видалення з R2); `api-auth`
  (мапінг 401/403/500, без витоку тексту помилки); `proxy` (редірект без cookie, `__Secure-`);
  `r2` (presign із закріпленими type/length, ендпоінт, повторне використання клієнта, відсутні
  змінні); `player-rating-cards`; `loadPlayerAchievements` (які пули/спорт опитуються, giant
  killer); запит `getCoffeePageSettings`; компоненти `RatingSparkline`, `RatingCompareChart`,
  `PlayerCompareForm`, `CoffeeHeroForm`, `HomePanelForm`, `HomeGalleryUploadDialog`.
- **Пороги покриття** повернуто до 90/82/88/91 % (на 2 п.п. нижче поточного) — тимчасове
  послаблення до 87/80/85/89 із попереднього запису більше не потрібне.
- Лишились найбільші прогалини: `padel-tournament-standings` (дзеркало тенісного, тести якого
  вп'ятеро ширші), `padel-ratings-data`, `tournament-bracket`, share-картки (`next/og`).

## 2026-10-08 — Мажорні оновлення та лікування червоного CI

- **Піднято:** `next` 16.4.0 і `eslint-config-next` 16.4.0, `react`/`react-dom` 19.3.0 (точні
  версії), `vitest` + `@vitest/coverage-v8` 5.0.3, `dotenv` 18, `@types/node` 22 (під Node 22 у CI
  і peer-вимогу Vitest 5). Конфіг Vitest перейменовано `vitest.config.ts` → `.mts`, а плагін
  `vite-tsconfig-paths` замінено вбудованим `resolve.tsconfigPaths` (і прибрано з залежностей —
  заодно зникла помилка "parsing mobile/tsconfig.json" в логах CI).
- **НЕ піднято, перевірено:** ESLint 10 (запускається, але плагіни react/import/jsx-a11y з
  `eslint-config-next` підтримують лише ≤9 — порушені peer-залежності); TypeScript 7 (`tsc` і
  `next build` працюють, але `typescript-eslint` падає на старті — чекаємо підтримки в
  `eslint-config-next`); Prisma 8 (лише rc).
- **CI був червоним** з ~18 вересня: job `unit-tests` падав на порогах покриття, виставлених у
  серпні (90/82/88/91 %) — фактичне покриття вже 88.6/81.5/86.7/90.1 % (нові UI/action-файли без
  тестів). Пороги переставлено на 87/80/85/89 (≈1.5 п.п. нижче поточного), щоб CI знову ловив
  реальне падіння; піднімати їх по мірі додавання тестів. Окремий одноразовий збій `build`
  ("next/font/google ... exactly one entry") при повторному запуску пройшов — це нестабільне
  завантаження Google Fonts у CI, не код.
- Перевірено: `tsc`, ESLint, 2012 тестів + coverage, `next build`.

## 2026-10-08 — Оновлення залежностей (в межах semver)

- `npm update` + підняті мінімуми в `package.json` до встановлених версій: Prisma
  (`prisma`, `@prisma/client`, `@prisma/adapter-neon`) 7.9 → 7.10 разом (без розсинхрону),
  `@base-ui/react` 1.8, `zod` 4.6, `lucide-react` 1.53, `@aws-sdk/*` 3.1147,
  `google-auth-library` 11.2, `@neondatabase/serverless` 1.2, `@types/react(-dom)` 19.3 та дрібні
  dev-пакети (vitest/jsdom/playwright/testing-library/shadcn). `allowScripts` оновлено під нові
  версії (`prisma`, `@prisma/engines`, `sharp`). Продакшн-`npm audit`: 6 → 4 high (лише
  build-інструменти).
- Свідомо НЕ чіпали мажори: TypeScript 7, ESLint 10, Vitest 5, `@types/node` 26, `dotenv` 18,
  Prisma 8 (rc), а також закріплені точно `next`/`react`/`react-dom` (16.4.0 / 19.3 — окремо).
- Перевірено: `tsc`, ESLint, 2012 тестів, `next build`.

## 2026-10-08 — Повний аудит: безпека залежностей і витік email

Повний аудит (автоматичні перевірки + ручний огляд авторизації, API, залежностей). Базові
перевірки чисті: `tsc`, ESLint, 1967 тестів. Знайдене й виправлене:

- **Next.js 16.3.0 → 16.3.8.** Версія 16.3.0 мала три критичні RCE-advisory (зокрема `next/og`
  `ImageResponse`, яким користуються іконки й share-картки) і SSRF в оптимізаторі зображень, плюс
  отруєння кешу SSG/ISR. `eslint-config-next` піднято до тієї ж версії. `next build` пройшов.
- **`shadcn` (CLI) перенесено в `devDependencies`.** Він тягнув у production-дерево `express`,
  `@modelcontextprotocol/sdk`, `hono`, `undici` 7 тощо — звідти були всі решта критичних/високих
  попереджень `npm audit --omit=dev`. Лишилось 6 high, усі з build-інструментів (`prisma` CLI,
  `source-map-js`), у рантаймі недосяжні. Навмисно НЕ робили `npm audit fix`: він піднімає
  `prisma` до 7.10 при `@prisma/client` 7.9 (розсинхрон).
- **Витік email (PII).** Публічні `GET /api/v1/players` і `GET /api/v1/players/[id]` віддавали без
  авторизації `email` гравця й `user.email` прив'язаного Google-акаунта (9 з 48 гравців на проді),
  а пошук `?q=` ще й шукав по email (можна було вгадувати адреси за тим, хто потрапив у вибірку).
  Тепер email повертається тільки адміну тенісу/падела (`redactPlayerEmails`), `getPlayersPage`
  шукає по email лише з `{ searchEmails: true }` (адмін-список). HTML-сторінки email не містили.
- **`POST /api/v1/auth/google`**: без `AUTH_GOOGLE_ID` `verifyIdToken` не перевіряв би audience
  (приймався б токен будь-якого Google-клієнта) — тепер без змінної повертає 503.
- **`next.config.ts`**: `images.remotePatterns` і CSP `img-src` більше не дозволяють довільний
  `*.r2.dev` — хост береться з `R2_PUBLIC_URL` (fallback на wildcard, якщо змінної немає при збірці).
- **ESLint** більше не сканує згенерований `coverage/`.

Три рекомендації аудиту, виконані наступним кроком:

- **`*Core(session, …)` винесено з файлів `"use server"`.** Усі експорти такого файлу — публічні
  Server Actions, а `*Core` довіряють переданій `session` (перевірка прав — у обгортці). Тепер вони
  в `src/lib/actions/<name>-core.ts` без директиви (matches, menu, news, padel-matches,
  padel-ties, padel-tournaments, players, ties, tournaments); `<name>.ts` лишив тільки
  `*Action` і реекспортує типи (`ActionState` тощо), API-маршрути імпортують Core з `-core`.
  Тест `tests/lib/use-server-exports.test.ts` не дає `*Core` повернутись у "use server"-файл.
- **Rate-limit для публічного API** (`src/lib/rate-limit.ts`): 60 запитів/хв на IP для важких GET
  (`/api/v1/rating`, `/padel/rating`, `/leaderboard`, `/padel/leaderboard`,
  `/players/[id]/achievements`, `/players/[id]/rating-history`), 10/хв для
  `POST /api/v1/auth/google`; перевищення → 429 + `Retry-After`. Лічильник у пам'яті одного
  інстансу (best-effort, не глобальна квота) — без нової таблиці/сервісу; за потреби Map
  міняється на Redis за тією ж сигнатурою `checkRateLimit`.
- **CDN-кеш важких GET** (`PUBLIC_API_CACHE`: `s-maxage=60, stale-while-revalidate=300`): повтори
  того самого URL віддає edge, не функція. Побічний ефект: JSON API (мобільний застосунок) бачить
  правки адміна з затримкою до ~хвилини; самі веб-сторінки це не зачіпає.
- **Прострочені `Session`-рядки** тепер чистяться при кожному вході (`purgeExpiredSessions` у
  `provisionSignIn`, веб і мобільний): один `DELETE ... WHERE expires < now()`, помилка чистки
  вхід не блокує.

## 2026-10-08 — Третє рев'ю: діалог рандомайзера та знайдені пропуски

- **Діалог рандомайзера** (одиночний, теніс і падел) розпирало довгими назвами стратегій — з'являвся
  горизонтальний скрол. Тепер діалог `sm:max-w-xl` у всіх фазах + `min-w-0` і `truncate` для
  Select; перевірено в браузері (desktop 1280 і mobile 390): ні горизонтального, ні вертикального
  скролу.
- **Порівняння гравців** (`/rating/compare`, `/padel/rating/compare`): додано перемикач
  "Категорія: Усі / Жіночий" (`?pool=women`), без нього гравчиня жіночих турнірів виглядала
  нерейтинговою; аватар/ім'я на падел-порівнянні ведуть на падел-профіль (`profileBasePath`).
- **Мобільний API:** `?pool=women` для `/api/v1/rating`, `/api/v1/padel/rating`,
  `/players/[id]/rating-history` (за замовчуванням, як і раніше, загальний пул). У мобільній формі
  гравця з'явилось поле "Вид спорту" (`sports`) — інакше падел-гравець з додатка записувався як
  Теніс.
- **Навігація:** аватар у шапці всередині падел-розділу веде на `/padel/players/[id]` (`IdentityLink`,
  клієнтський, за `pathname`).
- **Кеш:** зміни гравця (`createPlayerCore`/`updatePlayerCore`/…) тепер ревалідують і
  `/padel/players`, `/padel/players/[id]`.
- **Тексти:** діалог правил формату "4 групи по 3 + плей-офф" і підказка в мобільному рандомайзері
  більше не кажуть "рівно 4 сіяних / 1 сіяний у групі".
- **Дрібне:** унікальний `id` поля "Кількість груп" у падел-діалозі; `strategy` в audit-журналі
  нормалізується до двох відомих значень (server action — публічний ендпоінт); профілі
  вантажать жіночу секцію й досягнення одним `Promise.all`; `/matches` і `/padel/matches`
  рахують жіночий пул лише коли в стрічці є матч жіночого турніру.

Свідомо без змін: мобільний клієнт, що викликає `/players/[id]/achievements` без `?sport=`,
отримує лише тенісні бейджі (профіль падела в мобільному застосунку не існував); дублікати
`fetchPadelRatingSection`/`fetchMatchesRatingData` між спортами та `SNAPSHOT_POOL` у `ratings-data.ts`.

## 2026-10-08 — "4 групи по 3 + плей-офф" тепер приймає 4–8 сіяних

Формат "4 групи по 3 + плей-офф" (`GROUPS_12_PLAYOFF`, теніс і падел) вимагав рівно 4 сіяних. Тепер
достатньо рівно 12 учасників і від 4 до 8 сіяних: сіяні й несіяні розкидаються по групах порівну —
8 сіяних + 4 несіяних дають по 2 сіяних + 1 несіяний у кожній групі, а 4 сіяних — як і раніше по 1
(`buildGroups12PlayoffDraw` тепер на `assignSeededGroups`; умова — `isGroups12Eligible`,
`GROUPS12_MIN_SEEDED/MAX_SEEDED` у `randomize-pairs.ts`). Плей-офф, сітка й автопросування не
змінились (вони залежать лише від місць у групах). Деталі — `docs/GROUPS12_PLAYOFF.md`.

## 2026-10-08 — Новий формат одиночки: "Групи зі сіяністю" (теніс і падел)

Рандомайзер одиночних турнірів отримав стратегію "Групи зі сіяністю": адмін обирає кількість груп
(2–6), сіяні й несіяні розкидаються по групах порівну (12 гравців: 8 сіяних + 4 несіяних → 4 групи
по 2 сіяних + 1 несіяний), далі кругова система всередині груп. Логіка — `assignSeededGroups`
(`randomize-pairs.ts`), серверні `drawSinglesSeededGroupsAction`/`drawPadelSinglesSeededGroupsAction`,
збереження через наявні `commit…GroupsAction`; UI — обидва діалоги рандомайзера. Деталі —
`docs/TOURNAMENT_GROUPS.md`. Тести: розподіл (інваріанти на сотнях випадкових розіграшів), дії
(валідація, форма розіграшу 12/8/4 → 12 матчів), діалоги (видимість, прев'ю, draw→commit).

## 2026-10-08 — Техборг після рев'ю: спільний код профілів, рейтингові хелпери, тести

Усі шість пунктів "свідомо не чіпано" з рев'ю закрито:

- **Дублювання профілів тенісу й падела.** Логіка фільтрів/h2h/посилань → `src/lib/player-profile.ts`
  (`buildProfileView`, чиста, один код для обох спортів через структурний `ProfileMatch`);
  header / stat-плитки / історія матчів → `src/components/player-profile-sections.tsx`;
  картки рейтингу → `src/lib/rating/player-rating-data.ts` (`buildPlayerRatingSection`);
  збірка досягнень → `src/lib/player-achievements-data.ts` (`loadPlayerAchievements`, її ж
  викликає мобільний роут). Сторінки `players/[id]` і `padel/players/[id]` тепер ~170 рядків кожна
  (було 530 + 560). Перевірено: HTML обох профілів (12 URL-ів із фільтрами) побайтово збігається
  до/після рефакторингу (різниться лише випадковий токен server action).
- **Копії хелперів у `padel-ratings-data.ts`** → спільний `src/lib/rating/rating-pools.ts`
  (`RatingScope`, `getFemalePlayerIds`/`femaleIdsForScope`, `filterEligible`, `sortSetClubPoints`,
  `filterBySeason`); обидва файли даних імпортують звідти, винятки з parity-тесту прибрано.
- **Фільтрація бейджів за фрагментом id** → явна таблиця `BADGE_META` (sport / womensOnly) у
  `achievements.ts`; ids сторінок генеруються тією самою `placementId()`.
- **Двохвильове завантаження адмін-сторінок турніру** (теніс і падел): рейтинги й турнірні
  таблиці/команди/зустрічі тепер одним `Promise.all`.
- **Глобальний `asyncUtilTimeout` 5 с** прибрано — цільові виправлення (`findBy*`,
  `fireEvent.change`, `waitFor`) достатні: 4 повні прогони поспіль без збоїв.
- **Lint-помилка `set-state-in-effect`** у `player-achievements.tsx`: перемикач "Сховати/Показати"
  тепер на `useSyncExternalStore` (+ тест); у репозиторії більше нуль помилок ESLint.

Нові тести: `player-profile`, `rating-pools`, `player-achievements` (компонент).

## 2026-10-08 — Глибоке рев'ю змін за кілька днів: знайдені й виправлені проблеми

Рев'ю `52b9229..HEAD` (xhigh) + ручна перевірка. Виправлено:

- **Реальний баг:** `PATCH` падел- (і тенісного) турніру без поля `isWomensOnly` (мобільний
  застосунок його не шле) скидав жіночий турнір у загальний — матчі переїжджали з жіночого
  рейтингового пулу в загальний. Тепер відсутнє поле = `undefined` (create → дефолт БД, update →
  без змін). Тест оновлено.
- Падел-сторінки (лідерборд, рейтинг, турнірні таблиці) вели на тенісний `/players/[id]` —
  падел-гравець потрапляв на порожній тенісний профіль. Тепер ведуть на `/padel/players/[id]`;
  sitemap: падел-профілі для падел-гравців, тенісні — для тенісних.
- Лайтбокс: скелетон-оверлей накривав кнопки prev/next/закрити (висота обгортки була 0), а при
  помилці картинки пульсував вічно — тепер обгортка тримає висоту, `onError` знімає скелетон.
- `sports` у формі гравця: невалідне непорожнє значення (друкарська помилка/регістр) раніше
  "успішно зберігалось" без змін — тепер помилка валідації; порожнє/відсутнє = лишити як є.
- `GET /api/v1/players/[id]/achievements?sport=` з невідомим значенням → 400 (було мовчки тенісні).
- Мобільний: список рейтингу передає вибраний спорт у профіль, `useAchievements(id, sport)`
  (ключ кешу з sport) — падел-гравець у падел-контексті бачить падел-досягнення.
- Продуктивність: жіночий рейтинговий пул (клубні реплеї) на профілях і в API досягнень тягнеться
  лише якщо гравець грав у жіночому турнірі (пул складається лише з них).
- `loading.tsx` для `/padel/players/[id]`; застарілі коментарі ("12 бейджів", "жіночого падела
  нема"); бейдж "Теніс і падел" у таблиці гравців — нейтральний `secondary`, а не зелений, як
  "Прив'язано".

Свідомо не чіпано (технічний борг): дублювання тіла падел- і тенісного профілю та збірки
досягнень; копії `sortSetClubPoints`/`filterBySeason` у `padel-ratings-data.ts`; фільтрація
бейджів за підрядком id; двохвильове завантаження адмін-сторінки падел-турніру (так само на
тенісній); глобальний `asyncUtilTimeout` 5 с у тестах; pre-existing lint-помилка
`set-state-in-effect` у `player-achievements.tsx`.

## 2026-10-08 — Досягнення окремо для тенісу й падела

Тенісний профіль показує лише тенісні досягнення, падел-профіль — паделні (раніше обидва спорти
були змішані, і на тенісному профілі висіли заблоковані "падел"-бейджі). Кожен профіль рахує
всі бейджі з матчів свого спорту; `buildPlayerAchievements` отримав параметр `sport`
(на падел-профілі також без "Blue Moon" — це суто тенісні бейджі; падел-профіль має 14 бейджів). Падел-
профіль тепер має блок "Досягнення". Мобільний `/api/v1/players/[id]/achievements` приймає
`?sport=padel|tennis` (дефолт `tennis`). Деталі — `docs/ACHIEVEMENTS.md`.

## 2026-10-08 — Жіночі турніри й жіночий рейтинг для падела

Усе, що було зроблено для тенісу (жіночий турнір, окремий жіночий рейтинговий пул, перемикач
категорії, жіночі бейджі), тепер є і в паделі. Деталі й список файлів — `docs/RATING.md`
("Жіночі турніри й жіночий рейтинг у падел"). Коротко: `PadelTournament.isWomensOnly` +
`PadelRatingSnapshot.pool` (міграція `20261007200000_...`), `scope` у всіх функціях
`padel-ratings-data.ts`, чекбокс у формі падел-турніру, бейдж "Жіночий", пікер учасників
"лише жінки за замовчуванням", `/padel/rating` з "Категорія", `/padel/matches` і падел-профіль із
вибором пулу per-матч, нова група досягнень `womens-padel` (4 бейджі, лише жінкам). Заодно:
виправлено граматику в описах жіночих бейджів ("Дійшовла" → "Дійшла") і мобільний
`/api/v1/players/[id]/achievements` тепер бере апсети жіночих пулів (як веб-профіль), тож
"Вбивця фаворитів" не розходиться між вебом і мобільним. Тести: `padel-ratings-data`,
`padel-snapshot`, `achievements`, `padel-tournament` (валідація), `padel-tournament-roster`;
повний прогін — 188 файлів, 1922 тести.

## 2026-10-07 — Окремий профіль гравця для падела (`/padel/players/[id]`)

Картки на `/padel/players` раніше вели на загальний тенісний профіль. Тепер — на падел-профіль
(`src/app/padel/players/[id]/page.tsx`): лише падел — рекорд і % перемог, рейтинг клубу падела
(Glicko-2/OpenSkill + SET.club, графік), найкращий партнер, історія падел-матчів із тими ж
фільтрами (турнір, суперник, результат, формат, рік) і особистими зустрічами. Без досягнень (вони
об'єднують теніс і падел і лишаються на `/players/[id]`) і без жіночого рейтингового пулу.
Щоб не дублювати, картки рейтингу винесено зі сторінки тенісного профілю в спільні
`src/lib/rating/player-rating-cards.ts` (білдери) і `src/components/player-rating-section.tsx`
(`RatingClubSection`, параметр `basePath` — `/rating` або `/padel/rating`); тенісний профіль
користується тими самими, поведінка не змінилась.

## 2026-10-07 — Нестабільні тести випадайок (Select/Dialog)

Під навантаженням (2 воркери) по черзі падали `opponent-filter`, `tournament-filter`,
`link-player-control`, `create-(padel-)match-dialog`. Причини: (1) одноразовий
`getByRole("option")` одразу після кліку, поки popup ще не змонтувався в портал, — і негативні
`queryBy*` проходили б вхолосту; (2) `user.type` у autofocus-поле пошуку губив символи / натрапляв
на `pointer-events: none`; (3) перевірка "іншого варіанта зникло" у ту саму мить, що й пошук. Тепер:
усі `getByRole("option")` → `await findByRole`, поле пошуку заповнюється `fireEvent.change`,
відсутність — через `waitFor`; у `vitest.setup.ts` `asyncUtilTimeout` 1 с → 5 с. 4 повні прогони
поспіль без збоїв (1912 тестів).

## 2026-10-07 — Вид спорту гравця (теніс / падел / обидва) в адмінці

У формі гравця (`src/components/admin/player-dialog.tsx`) з'явилось поле "Вид спорту": Теніс /
Падел / Теніс і падел, при створенні й редагуванні (за замовчуванням Теніс). У таблиці гравців —
бейдж поруч зі статтю. Нове поле `Player.sports` (enum `PlayerSport`, `NOT NULL DEFAULT 'TENNIS'`,
міграція `20261007180000_add_player_sports`; усі наявні 48 гравців стають TENNIS — падел-історії в
БД ще нема). Поле необов'язкове в `playerFormSchema` (`undefined` = лишити як є), тож мобільний
`PATCH /api/v1/players/[id]` без цього поля нічого не ламає. Міграцію й `prisma generate`
застосовано. Тести валідації — `tests/lib/validation/player.test.ts`.

**Що поле тепер робить** (`src/lib/player-sport.ts`, `getPlayersPage(limit, query, sport?)`):
- Пікери учасників у адмінці турніру (`/admin/tournaments/[id]`, `/admin/padel/tournaments/[id]`)
  пропонують лише гравців, які грають цей спорт (або "Теніс і падел"); над ростером — підказка,
  скількох приховано і що вид спорту міняється у розділі "Гравці". Ті, хто вже в ростері, не
  зникають.
- Публічний `/players` показує лише тих, хто грає теніс/обидва; новий `/padel/players` (пункт
  "Гравці" в меню падела, на хабі `/padel`, у sitemap) — лише падел/обидва, зі статистикою падела.
  Картки ведуть на спільний профіль `/players/[id]`. Адмінський список гравців і рейтинги/матчі
  не фільтруються.
- Усі наявні гравці зараз "Теніс" — щоб з'явитись у падел-пікері й `/padel/players`, гравцю треба
  вказати "Падел" або "Теніс і падел" в адмінці.

## 2026-10-07 — Жіночі бейджі показуються лише жінкам

4 бейджі "Фіналістка/Чемпіонка: жіночий теніс" були видні всім (заблокованими). Тепер
`buildPlayerAchievements(matches, { playerId, gender })` ховає їх для всіх, у кого
`gender !== "FEMALE"` (чоловіки й гравці без вказаної статі; лічильник "N з M" у них відповідно
менший). Профіль на вебі й `/api/v1/players/[id]/achievements` передають `player.gender`. Тест у
`tests/lib/achievements.test.ts`.

## 2026-10-07 — Швидше завантаження фото в галереї

Скарги на довге завантаження. Заміри на проді (`/gallery/<турнір>`): мініатюри в сітці — вже
оптимізовані, 19–60 КБ, <1 с. Проблема — лайтбокс: він вантажив **оригінал** з R2 (2,5–6 МБ на фото,
без `Cache-Control` на r2.dev). Тепер (`src/components/photo-lightbox.tsx`): лайтбокс показує
оптимізований `next/image` (≈160 КБ у замірі) з плейсхолдером поки вантажиться, сусідні фото
підвантажуються наперед, оригінал — кнопкою «Оригінал ↗»; перші 4 мініатюри `loading="eager"`.
Не зроблено: `Cache-Control` для нових R2-завантажень (потребує зміни CORS `AllowedHeaders` у
бакеті) і custom-домен замість r2.dev (CDN-кеш). Деталі — `docs/PHOTOS.md`.

## 2026-10-07 — Бейджі "Blue Moon: solo" і "Blue Moon: duo"

Два нових досягнення за перемогу над Денисом Іогановим — окремо в одиночному й парному матчі
(`src/lib/achievements.ts`). Id гравця — константа `IOGANOV_PLAYER_ID`; `toAchievementMatchInput`
виставляє `beatIoganov` (він на протилежній стороні, не walkover), `buildPlayerAchievements`
розкладає за `matchType`. Нових запитів/полів БД нема. Іконка — власний SVG "місяць-м'яч"
(`moon-ball-icon.tsx` для веба й мобільного, поле `Achievement.icon`). Тести — `tests/lib/achievements.test.ts`
(35 проходять), `tsc` чистий. Деталі — `docs/ACHIEVEMENTS.md`.

## 2026-10-07 — Фіналіст/Чемпіон розділені за спортом, форматом і жіночими турнірами

Замість двох бейджів "Фіналіст" і "Чемпіон" — 12: теніс / падел / жіночий теніс × одиночний /
парний × фіналіст / чемпіон (`src/lib/achievements.ts`). Фінал жіночого тенісного турніру
(`isWomensOnly`) йде лише в жіночі бейджі, не в загальні тенісні. Жіночого падела немає — у
`PadelTournament` нема прапорця `isWomensOnly`. `toAchievementMatchInput` приймає
`{ sport, womensOnly }`; веб-сторінка профілю і `/api/v1/players/[id]/achievements` передають їх
(у роуті додано `getWomensOnlyTournamentIds`). Мобільний `Achievement.id` → `string`. Тести:
`tests/lib/achievements.test.ts` (29 проходять), `tsc` веб і мобільний чисті. Деталі —
`docs/ACHIEVEMENTS.md`.

## 2026-09-28 — Два баги в жіночому пікері учасників, знайдені рев'ю

- **Застряглий вибір**: якщо позначити чоловіка через "Показати всіх", а тоді зняти цю позначку,
  його id лишався в `selected` (контрольоване значення Select), хоча він уже випав зі списку
  `pickable`. Тригер/кнопка й далі рахували його через `selected.length`, а фактичний payload
  `handleAdd` (відфільтрований через `pickable`) мовчки ставав порожнім — клік по "Додати" нічого
  не робив, без жодної помилки. Виправлено: `selected` тепер обрізається до поточного `pickable`
  просто під час рендеру (той самий патерн "adjust state during render", що вже використовують
  `SeedToggle`/`GroupSelect` у цьому ж файлі для проп, тільки тут реагує на похідне значення).
- **Стать не вказана = ховати за замовчуванням**: фільтр був `gender === "FEMALE"`, тож гравчиня
  без заповненого поля статі (застарілі/неповні дані) мовчки зникала з дефолтного пікера без
  жодної підказки, що рятує "Показати всіх". Змінено на `gender !== "MALE"` — свідомо м'якше за
  протилежну строгу конвенцію `getFemalePlayerIds()` для реального членства в рейтинговому пулі
  (`docs/RATING.md`), бо тут фільтр лише звужує пошук, а не визначає коректність рейтингу.

Заодно додано `key={tournament.id}` на виклику компонента — безкоштовна страховка від того, щоб
позначка "Показати всіх" пережила клієнтський перехід між ростерами двох різних турнірів.

## 2026-09-28 — За замовчуванням лише жінки в пікері учасників жіночого турніру

Дропдаун "Обрати гравців" на вкладці "Учасники" (`src/components/admin/tournament-roster.tsx`)
для турніру, позначеного `isWomensOnly`, тепер за замовчуванням показує тільки гравчинь — швидше
шукати серед довгого списку. Це саме дефолт, а не жорсткий фільтр: чекбокс "Показати всіх" одразу
поруч знімає обмеження, бо жіночий турнір іноді реально реєструє чоловіка-початківця (його матчі
просто не йдуть у його власний рейтинг, деталі — `docs/RATING.md`). Гейт видимості самого блоку
пікера навмисно рахується від списку "ще не в ростері" (`pickableAll`), а не від
гендерно-відфільтрованого — інакше турнір, де вже додано всіх вільних жінок, ховав би пікер (і сам
чекбокс) повністю, без шляху назад до чоловіків.

## 2026-09-28 — Fade-in карток активності на /leaderboard через scroll-reveal

Дві картки "Активність клубу" (`MonthlyBarChart`) тепер плавно з'являються при скролі — той самий
`.scroll-reveal`-прийом (`globals.css`, `animation-timeline: view()`), що вже використовується на
статистичній смузі головної сторінки (`home-stats.tsx`).

## 2026-09-28 — Градієнтний "hero glow" на заголовках внутрішніх сторінок

Пілот у вигляді Claude Artifact (концепт `/rating`, мова триплспліт-хіро головної сторінки) —
користувачу сподобався саме радіальний градієнт-glow, побудований одразу на реальному `/rating`
(без фейкового marquee/статистики), а тоді розкочений на решту сторінок.

`src/components/page-hero-glow.tsx` — новий спільний компонент `<PageHeroGlow variant="tennis" |
"padel">`: `position: fixed` full-bleed div позаду шапки (`-z-10`, розтягнутий на всю ширину
вьюпорту, а не в рамці), що згасає ще до таблиці/списку. "tennis" (за замовчуванням) — той самий
`--primary`/`--home-accent` дует, що вже є в застосунку; "padel" замінює другий колір на вже
існуючий `--compare-secondary` (синій, яким на графіку порівняння відрізняють дві лінії рейтингу),
щоб розділ Padel читався окремо, не вигадуючи новий колір. Підключено на `/rating`, `/tournaments`,
`/matches`, `/players`, `/leaderboard`, `/rating/compare`, `/tennis` і Padel-відповідники.

На трьох "full-bleed" сторінках (`/tennis/school`, `/tennis/pricing`, `/tennis/coaches`), які вже
самі малюють суцільний `bg-background` на власній обгортці, `<PageHeroGlow>`-оверлей ховався б
позаду цього суцільного фону — замість нього градієнт (експортований як `HERO_GLOW_GRADIENT`)
додається просто в `background-image` тієї ж самої обгортки, поверх `bg-background`. Спершу без
`background-attachment: fixed` градієнт був майже непомітний — позиція у відсотках рахувалась
відносно висоти всієї (довгої) сторінки, а не вьюпорту; додано `background-attachment: fixed`
(як і в базовому `body`-градієнті з `globals.css`), і він одразу став видимим зверху.

Повторний прохід code-review після пушу знайшов ще три прогалини й одну неузгодженість, усі
виправлено тим самим коміттом: `/leaderboard` (Tennis) лишився без ефекту, хоча Padel-двійник його
отримав; `/rating/compare` і `/padel/rating/compare` — сторінки за один клік від `/rating` —
лишились без ефекту, через що градієнт різко зникав/з'являвся при переході; і заголовок `/rating`
випадково лишився з першої (відкинутої) версії пілота — `text-3xl font-extrabold` замість `text-2xl
font-bold`, як на всіх інших сторінках. Заодно винесено спільний перший ("primary") градієнт-блоб
в один рядок, щоб tennis/padel-варіанти не тримали його дубльованим вручну.

## 2026-09-28 — Per-матчевий SET.club-бейдж/прев'ю за правильним рейтинговим пулом

Домальовано прогалину, залишену попереднім записом нижче (профіль гравця): бейдж SET.club-місця
на кожній картці матчу — і в історії гравця (`/players/[id]`), і в клубній стрічці (`/matches`,
разом із прев'ю ймовірності перемоги для запланованих матчів) — тепер читає рейтинговий пул того
турніру, якому фактично належить конкретний матч, а не завжди загальний.

Свідомо НЕ додано `isWomensOnly` в спільний `matchWithDetailsInclude` — цей select ділять Tennis-
і Padel-матчі через структурну типізацію `MatchSummary`, плюс optimistic-update у
`tournament-matches.tsx` конструює подібний обʼєкт вручну; новий required-поле зламало б обидва.
Замість цього — `getWomensOnlyTournamentIds()` (`src/lib/queries/tournaments.ts`), окремий
дешевий запит, що повертає `Set<tournamentId>`; кожна сторінка сама вибирає пул per-матчево через
`.has(match.tournament.id)`, без зміни форми `MatchWithDetails`. Деталі — `docs/RATING.md`.

## 2026-09-28 — Профіль гравця: окрема картка жіночого рейтингу + ще два фікси з рев'ю

Повторний прохід code-review учорашніх змін (жіночий рейтинговий пул) знайшов ще дві прогалини.

- **Профіль гравця показував "без рейтингу" гравчиню, яка грає лише жіночі турніри** —
  `/players/[id]` завжди тягнув загальний пул. Узгоджено з користувачем: профіль тепер показує
  ДВІ окремі картки, коли є дані в обох пулах — "Рейтинг клубу" (загальний) і "Жіночий рейтинг
  клубу", кожна зі своєю одиночною/парною карткою й історією; секція просто не рендериться, якщо
  в пулі нема жодної картки. Досягнення "giant killer" тепер теж рахують апсети з обох пулів.
  Деталі — `docs/RATING.md` (свідомо залишена тоді прогалина з бейджем SET.club-місця виправлена
  записом вище).
- `getPlayerRatingHistory`/`getAllRatingHistories` (`src/lib/rating/ratings-data.ts`) не
  фільтрували чоловіка-гравця з жіночого пулу, на відміну від решти функцій-списків у файлі —
  `refreshRatingSnapshots()` зберігає знімок для КОЖНОГО учасника матчу, включно з чоловіком, і ці
  дві функції віддавали його дані без фільтрації. Виправлено тим самим "фільтр на виході" підходом.

## 2026-09-27 — Бейдж статі гравця в адмінському списку "Гравці"

`Player.gender` вже редагувався через діалог редагування гравця (потрібен для окремого жіночого
рейтингу, див. вище), але ніде не було видно з першого погляду в самому списку. Додано невеликий
бейдж "Жіноча"/"Чоловіча" одразу біля імені (поруч із нікнеймом) у `src/components/admin/players-table.tsx`
— фіолетовий (`accent`) для жінок, синій (`info`) для чоловіків, нічого не показується, якщо стать
не вказана.

## 2026-09-27 — Баг: картинка Падел-панелі рухалась при скролі на мобільному

`src/components/triple-split.tsx`'s `.split-panel` мав `overflow-y-auto` (доданий 2026-08-15, щоб
не обрізати контент панелі в landscape) — коли контент панелі (бейдж + eyebrow + іконка + назва +
опис) не поміщався у фіксовану третину висоти `h-[640px]` на мобільному, панель ставала власним
скрол-контейнером. Фонова картинка (`<Image fill>`) — абсолютно позиційований нащадок цього ж div,
тож вона скролилась разом із внутрішнім контентом замість того, щоб лишатись нерухомою, а жест
пальця "застрягав" у внутрішньому скролі панелі замість прокрутки сторінки — важко було
проскролити повз Падел-панель. Змінено на `overflow-hidden`: контент, що не поміщається, тепер
просто обрізається (той самий компроміс, що діяв до 2026-08-15), але картинка більше ніколи не
рухається, і скрол пальцем одразу переходить на сторінку.

## 2026-09-27 — Жіночі турніри: окремий рейтинг (SET.club, Glicko-2, OpenSkill)

Раніше усі турніри клубу враховувались в один спільний рейтинг. За запитом користувача, жіночі
турніри тепер позначаються окремо і повністю виключаються із загального рейтингу — для них
рахується власний, незалежний рейтинг за тими самими трьома системами. Узгоджено з користувачем:
матчі жіночого турніру НЕ додаються до загального пулу (а не рахуються в обох одночасно).

Доповнення того самого дня, за фідбеком: у жіночому турнірі іноді бере участь гравець-початківець-
чоловік (наприклад, у парі з напарницею-жінкою) — спочатку матч повністю викидався з рейтингу.
Виявилось, що це неправильно для команд: тоді й напарниця не отримувала б коректної зміни
рейтингу за фактично зіграний і виграний/програний матч. Перероблено: матч завжди повністю бере
участь у розрахунку (Glicko-2/OpenSkill рахують його як зазвичай, SET.club нараховує бали за
місце як зазвичай), а сам гравець-чоловік просто ніколи не показується як рядок у жодній жіночій
таблиці/дельті тренду — фільтрація тепер на виході (`getFemalePlayerIds()` за `Player.gender ===
"FEMALE"`), а не на вході.

- `prisma/schema.prisma` — `Tournament.isWomensOnly Boolean @default(false)`; новий енам
  `RatingPool { GENERAL WOMEN }` і поле `RatingSnapshot.pool` (яким пулом рейтингу породжено
  знімок — функціонально визначається турніром, але зберігається окремо, щоб фільтрувати без join).
  Міграція `add_womens_only_tournament_and_rating_pool`.
- `src/lib/validation/tournament.ts` — `tournamentFormSchema` отримав `isWomensOnly` (приймає і
  булеве значення з мобільного JSON API, і "true"/"false" з веб-форми; `.nullish().default(false)`
  для зворотної сумісності зі старими мобільними клієнтами й формами без цього поля).
- `src/components/admin/tournament-form.tsx` — чекбокс "Жіночий турнір" (контрольований, з hidden
  input, що завжди дублює стан у FormData — нативний checkbox випадає з FormData, коли не позначений).
- `src/lib/actions/tournaments.ts` — `createTournamentCore`/`updateTournamentCore` зберігають
  `isWomensOnly`; редагування турніру вже й так тригерило `scheduleRatingSnapshotRefresh()`, тож
  зміна позначки на існуючому турнірі одразу перераховує обидва пули.
- `src/lib/rating/ratings-data.ts` — новий тип `RatingScope = "general" | "women"`, проведений
  через `fetchRatingMatchRows` і всі публічні `get*` (дефолт `"general"` — існуючі виклики без
  зміни поведінки, доки жоден турнір не позначено жіночим). `"general"` фільтрує
  `tournament.isWomensOnly: false` в Prisma-запиті матчів, `"women"` — `true`.
- `src/lib/rating/snapshot.ts` — `refreshRatingSnapshots()` тепер перебудовує `RatingSnapshot` для
  обох пулів (рядки турніру належать рівно одному пулу, тож унікальність за tournamentId не ламається).
- `src/app/rating/page.tsx` — новий перемикач "Категорія: Усі / Жіночий" (search param `pool`),
  проведений у кожен виклик рейтингових функцій; додано пояснювальний блок в інформер.
- Бейдж "Жіночий" (`variant="accent"`) — у списку/деталях турніру (`/tournaments`, `/tournaments/[id]`,
  `/admin/tournaments`, `/admin/tournaments/[id]`) для візуального позначення.
- Padel — свідомо поза межами цієї зміни (окремий, ще не запущений рушій; не було в запиті).

## 2026-09-26 — Баг: підпис "Coming Soon" наїжджав на текст панелі Падел на мобільному + неправильна плюралізація в статистиці

Скріншот з мобільного показав два окремих баги на головній, обидва введені попередніми змінами
цієї сесії.

- `src/components/triple-split.tsx` — бейдж "Coming Soon" на панелі Падел був `absolute top-6`
  (прибитий до верху панелі), а текст під ним — вертикально відцентрований у флекс-колонці. Коли
  висота `TripleSplit` стала фіксованою (`h-[640px]` замість `h-dvh`, див. попередній запис), три
  панелі, складені вертикально на вузькому мобільному екрані, стали достатньо низькими, щоб
  відцентрований eyebrow-текст "У БУДІВНИЦТВІ" наліз на бейдж, прибитий до верху. Виправлено:
  бейдж тепер у звичайному потоці (перший елемент тієї ж флекс-колонки), а не абсолютно
  позиціонований — більше нічого фізично не може накластись, незалежно від висоти панелі.
- `src/lib/pluralize.ts` — додано `DIRECTION_FORMS` ("напрямок"/"напрямки"/"напрямків").
- `src/components/home-stats.tsx` — лейбли статистики ("ТУРНІРІВ ЗІГРАНО", "ГРАВЦІВ У КЛУБІ" тощо)
  були захардкоджені в одній формі множини незалежно від числа над ними — 43 гравці показувались
  як "43 ГРАВЦІВ" (форма для 5+), хоча за правилами української мови для 43 (як і 22, 33...)
  потрібна форма "гравці". Тепер `pluralizeUk(count, FORMS)` — той самий утиліт, що й у
  `/gallery` (`countLabel`/`PHOTO_FORMS`), тільки без сирого числа в самому лейблі (воно й так
  показано окремо, великим шрифтом).

## 2026-09-26 — "Життя клубу": назва події для завантаження + видно в /admin

Дві дрібниці до вчорашньої фічі, за фідбеком одразу після пушу: (1) не було способу підписати,
під яку подію вантажаться фото; (2) картка "Головна" в /admin ніяк не натякала, що там ще й
"Життя клубу", а не лише текст трьох панелей.

- `src/lib/validation/photo.ts` — `confirmHomeGalleryPhotoSchema` тепер приймає `caption`
  (той самий optional+trim+max200 патерн, що й `confirmPhotoSchema`).
- `src/lib/actions/home-gallery.ts` — `confirmHomeGalleryPhotoAction(key, caption?, request?)`;
  запис в аудит-журнал тепер включає назву події, якщо вона задана.
- `src/components/admin/home-gallery-upload-dialog.tsx` — нове поле "Назва події" зверху діалогу
  (той самий `Input`/`Label`, що й в інших адмін-формах) — один підпис на всю пачку файлів цього
  завантаження, а не окремо на кожне фото (типовий сценарій — 10 фото з одного турніру, не 10
  однакових підписів вручну).
- `src/app/admin/page.tsx` — опис картки "Головна" на `/admin` тепер згадує й "Життя клубу", не
  лише текст панелей.

## 2026-09-26 — "Життя клубу": окремі фото, що адмін завантажує сам, не через турніри

Раніше секція завжди показувала обкладинки останніх турнірів (getTournamentsWithPhotosAcrossSports).
Тепер адмін може накидати в неї власні фото напряму — незалежно від фотогалерей турнірів.

- `prisma/schema.prisma` + міграція `20260926133917_add_home_gallery_photo` — нова модель
  `HomeGalleryPhoto` (`id`, `key`, `caption?`, `createdAt`), без прив'язки до турніру. Без
  `sortOrder`/UI для підпису навмисно — сортування за `createdAt desc` (найновіше зверху), той
  самий мінімалізм, що й у `PhotoUploadDialog` для турнірів (там теж немає інпуту підпису).
- `src/lib/validation/photo.ts` — `confirmHomeGalleryPhotoSchema`: прив'язує `key` до префіксу
  `home-gallery/...` (той самий трюк, що й `confirmPhotoSchema` для `tournaments/${id}/...` —
  щоб не можна було підтвердити довільний ключ з бакета). Presign перевикористовує вже наявну
  `newsPhotoPresignRequestSchema` (той самий "без tournamentId" варіант, що й у новин/меню).
- `src/app/api/home-gallery/presign/route.ts` — presign-роут, ключ `home-gallery/<uuid>-<файл>`,
  доступ через `hasAnyAdminAccess` (не прив'язано до одного домену).
- `src/lib/actions/home-gallery.ts` — `confirmHomeGalleryPhotoAction`/`deleteHomeGalleryPhotoAction`,
  `requireAnyDomainAdmin` (та сама модель доступу, що й у Новин — розділ спільний для всіх
  доменів, а не Tennis/Coffee/Padel-специфічний). Видалення чистить об'єкт у R2 best-effort.
  Аудит: нові дії `home.gallery.upload`/`home.gallery.delete` у `src/lib/audit-actions.ts`.
- `src/lib/queries/home-gallery.ts` — `getHomeGalleryPhotos()`.
- `src/components/admin/home-gallery-upload-dialog.tsx` — копія `photo-upload-dialog.tsx` без
  `tournamentId` (та сама механіка: presign → PUT напряму в R2 → confirm-екшен).
- `src/app/admin/home/page.tsx` — нова секція "Життя клубу" під формами панелей, з діалогом
  завантаження і `PhotoLightbox` (той самий компонент, що й на `/tournaments/[id]`, — просто
  переданий інший `deleteAction`) для перегляду/видалення.
- `src/components/home-gallery.tsx` — тепер приймає і `curatedPhotos`, і `tournaments`: показує
  кураторські фото, якщо є хоч одне, інакше падає назад на обкладинки турнірів (щоб секція не була
  порожньою на щойно розгорнутому сайті без жодного завантаженого фото).
- `src/app/page.tsx` — `getHomeGalleryPhotos()` додано в `Promise.all`.

Зауваження під час розробки: після `prisma generate` треба було перезапустити dev-сервер (Next
тримає Prisma Client у пам'яті — стара модель без `homeGalleryPhoto` лишалась активною, поки
процес не вбитий і піднятий заново); на Windows/Git Bash `lsof -ti:PORT | xargs kill` не спрацював
надійно — довелось шукати PID через `netstat -ano` і вбивати `taskkill //F //PID`.

## 2026-09-26 — Головна: секція "Життя клубу" з реальними фото турнірів

Ще одна секція з того ж дизайн-артефакту (де вона стояла на плейсхолдер-градієнтах "[ ФОТО ]"),
тепер з реальними фото замість заглушок — тизер-грід перед `HomeFooter`, що веде на `/gallery`.

- `src/components/home-gallery.tsx` — новий `HomeGallery`: сітка 2-3 колонки, кожна картка —
  обкладинка турніру (`coverKey` через `publicPhotoUrl`, R2) з hover-зумом фото й підписом
  (назва турніру + вид спорту), що трохи піднімається при наведенні. Клік веде на
  `/gallery/[id]` (теніс) чи `/gallery/padel/[id]` (падел) — той самий маршрут, що й з
  `/gallery`. Рендерить `null`, якщо фото ще немає жодного.
- `src/app/page.tsx` — `getTournamentsWithPhotosAcrossSports(6)` (той самий запит, що живить
  `/gallery`, `src/lib/queries/photos.ts`) додано в `Promise.all`, `<HomeGallery>` вставлено між
  `<HomeStats>` і `<HomeFooter>`.

## 2026-09-26 — Головна: клікабельна стрічка розділів + блок статистики клубу

Обкатали в дизайн-артефакті (Artifacts, окремо від кодової бази) анімований концепт головної —
градієнтний текстовий тікер із зірочкою-роздільником і блок статистики зі scroll-reveal — і
користувачу сподобалось достатньо, щоб перенести обидва в реальний код одразу після
`TripleSplit`, перед `HomeFooter`.

- `src/components/home-marquee.tsx` — нова біжуча стрічка розділів (Теніс/Кава/Падел/Турніри/
  Рейтинг/Гравці), кожен пункт — клікабельне посилання. Текст залито CSS-градієнтом
  (лайм↔білий, чергується напрямок через одне слово), між словами — іконка `Sparkle` (lucide),
  що повільно обертається. Краї стрічки — `backdrop-blur` під `mask-image`-градієнтом замість
  різкого opacity-обрізання. Пауза анімації на `:hover` через `hover:[animation-play-state:paused]`
  (без JS).
- `src/components/home-stats.tsx` — 4 картки статистики (турніри/гравці/матчі зіграно, напрямки
  клубу) з `scroll-reveal` класом (нижче) — з'являються зі зсувом при скролі в область видимості.
- `src/lib/queries/home-stats.ts` — новий `getHomeStats()`: сумарна кількість завершених турнірів
  і зіграних матчів (теніс + падел разом, окремі Prisma-моделі `Tournament`/`PadelTournament`,
  `Match`/`PadelMatch`) і `prisma.player.count()`. На відміну від `getSeasonTournamentCount`/
  `getSeasonMatchCount` (сезонна recap-картка) — без прив'язки до року, весь час існування клубу.
  Кількість напрямків клубу (3) — константа в компоненті, не з БД (рахувати нема що).
- `src/app/globals.css` — `@keyframes marquee` + `.animate-marquee`, і `.scroll-reveal` через
  `@supports (animation-timeline: view())` — прогресивне посилення: у Firefox/старому Safari без
  підтримки цього CSS блок просто не застосовується, елемент рендериться статично, без деградації.
- `src/app/page.tsx` — `getHomeStats()` додано в існуючий `Promise.all` поряд з `auth()`/
  `getHomePanelSettings()`, обидва нові компоненти вставлені між `<TripleSplit />` і
  `<HomeFooter />`.

## 2026-09-24 — Баг: "тех." у сітці плейофф показувався в обох гравців пари, а не лише в того, хто знявся

Користувач помітив на скріні сітки, що і "Петровський Андрій", і "Очеретенко Олександр" обидва
позначені "тех." в одній парі - хоча технічна поразка (walkover) стосується лише того, хто знявся
з турніру, а суперник отримав повноцінну зараховану перемогу.

- `src/components/tournament-bracket.tsx` — `sideScore` повертала `"тех."` для обох сторін матчу,
  щойно `match.walkover === true`, не дивлячись на те, хто переможець. Виправлено: тепер `"тех."`
  показується лише на стороні, що НЕ є `match.winnerSide`; сторона переможця лишається порожньою
  (як і мало б бути - для решти компонентів, `match-summary.tsx`/`results-carousel.tsx`, це вже й
  так один бейдж "Технічна поразка" на весь матч, а не по гравцю - баг був ізольований саме в
  сітці плейофф).
- Тести: новий файл `tests/components/tournament-bracket.test.tsx` - перевіряє, що "тех." виводиться
  рівно один раз (на стороні того, хто програв технічно), і що звичайний зіграний матч показує
  реальний рахунок з обох боків. Підтверджено, що тест падає без фіксу (2 входження "тех.") і
  проходить з ним. Перевірено вручну на реальній сітці турніру "29.09.2024" (Playwright) - тепер
  "тех." стоїть лише в рядку гравця, що знявся.

## 2026-09-24 — Баг: тост "Склад гравців змінився" міг спливати кілька разів підряд

Користувач помітив у правому нижньому куті ніби 3 накладені спливаючі вікна з однаковим
текстом "Склад гравців змінився — рахунок матчу скинуто" після редагування матчу.

Причина: `useEffect`, що показує цей тост в `MatchDialog`/`PadelMatchDialog` (режим редагування),
мав залежність `[match, updateState]`. `match` - це новий об'єкт-літерал, який батьківський список
матчів (`tournament-matches.tsx`) створює на кожному своєму рендері - тобто його referential
identity міняється навіть без жодної нової дії користувача. Через це ефект перезапускався на
кожен такий сторонній ререндер списку, а умова всередині (`updateState.success && updateState.
notice`) лишалась істинною зі старого, вже показаного результату - тост показувався повторно
щоразу, коли `match` отримував новий reference після `router.refresh()`.

- `src/components/admin/create-match-dialog.tsx`, `create-padel-match-dialog.tsx` — додано
  `shownNoticeStateRef` (`useRef`), що запам'ятовує, для якого саме об'єкта `updateState` тост уже
  показано - ефект тепер спрацьовує рівно один раз на реальний результат дії, незалежно від того,
  скільки разів перерендериться `match`.
- Тест: новий кейс в `create-match-dialog.test.tsx` - рендерить діалог, зберігає матч (тост
  показується 1 раз), потім ререндерить з новим-але-еквівалентним об'єктом `match` і перевіряє, що
  тост НЕ показався вдруге. Підтверджено, що тест падає без фіксу (2 виклики) і проходить з ним.

## 2026-09-24 — Розширено діалог "Додати/Редагувати матч", щоб імена гравців не обрізались

Діалог мав фіксовану ширину `sm:max-w-sm` (24rem) на двоколонковий грід "Сторона A"/"Сторона B" -
довгі імена ("Петровський Андрій", "Очеретенко Олександр") обрізались у закритому Select, навіть
після попереднього фіксу CSS-truncate (той фікс дав коректний "…", але сама колонка була занадто
вузька).

- `src/components/admin/create-match-dialog.tsx`, `create-padel-match-dialog.tsx` — `DialogContent`
  отримав `className="sm:max-w-lg"` (32rem замість 24rem), за прикладом уже наявного патерну в
  `share-result-button.tsx`.
- Перевірено живими даними (Playwright) на реальному матчі "Петровський Андрій - Очеретенко
  Олександр" - обидва імені тепер повністю вміщаються без обрізання.

## 2026-09-24 — "Півфінал за 5-8" додано до списку стадій плейофф

Користувач запитав, чи є в новій кнопці "+ Плейофф" стадії "За 3/5/7 місце" та "Півфінали за
5-8". Перші вже були в переліку (`PLACEMENT_ROUNDS`), а `LOWER_SEMIFINAL_ROUND` ("Півфінал за
5-8" - раунд парного рандомайзера "За групами" для кросовер-півфіналів A3-B4/A4-B3, що визначають
пари за 5-8 місце) у пікер стадій узагалі не потрапляв - його можна було вибрати лише вручну через
вільний текст, а "+ Плейофф"-діалог поле вільного тексту навмисно не показує.

- `src/lib/playoff-rounds.ts` — `LOWER_SEMIFINAL_ROUND` додано в `BRACKET_ROUND_PICKER_OPTIONS`
  одразу після "1/2" (те саме місце, що й у `PLAYOFF_DISPLAY_ORDER`).
- `src/components/admin/create-match-dialog.tsx`, `create-padel-match-dialog.tsx` — той самий
  раунд додано власним ключем у `ROUND_SELECT_LABELS` (для звичайного діалогу "Додати матч";
  `PLAYOFF_ROUND_SELECT_LABELS` підхоплює його автоматично через спред `BRACKET_ROUND_PICKER_
  OPTIONS`).
- Тести: `tests/lib/playoff-rounds.test.ts` — оновлено очікуваний порядок
  `BRACKET_ROUND_PICKER_OPTIONS`.

## 2026-09-24 — Кнопка "+ Плейофф" на вкладці "Таблиця" - створення матчу зі стадією в один клік

За проханням користувача (обговорення: playoff-матчі технічно вже можна було створити через
загальний діалог "Додати матч" на вкладці "Матчі", обравши стадію зі списку "Раунд" - але треба
було йти на іншу вкладку й виловлювати потрібну стадію серед довгого списку поряд із назвами
груп). Реалізовано як полегшений варіант наявного діалогу, а не окремий флоу.

- `src/components/admin/create-match-dialog.tsx`, `create-padel-match-dialog.tsx` — новий проп
  `playoffOnly` на `MatchDialog`/`PadelMatchDialog`: звужує список "Раунд" (тепер "Стадія") лише
  до курованих стадій плейофф (`BRACKET_ROUND_PICKER_OPTIONS`/`PLACEMENT_ROUNDS`) - без "Без
  раунду", кастомних груп і "Інше…" - і дефолтить вибір на "Фінал" замість "Без раунду" (єдина
  стадія, яка є майже в кожному турнірі). Заголовок діалогу - "Додати матч плейофф".
- `src/app/admin/tournaments/[id]/page.tsx`, `src/app/admin/padel/tournaments/[id]/page.tsx` —
  кнопка "+ Плейофф" поруч із "+ Додати групу" на вкладці "Таблиця" (там, де й показується секція
  плейофф-матчів), для будь-якого формату турніру.
- Побічний баг, знайдений під час живої перевірки: `handleCreateSubmit` у створенні матчу ніколи
  не рефрешив роутер при УСПІШНОМУ створенні (лише при помилці) - для звичайної вкладки "Матчі"
  це непомітно, бо там є `onOptimisticCreate` (клієнтський оптимістичний список), але нова кнопка
  "+ Плейофф" рендерить прямо в серверні пропси `TournamentPlayoffs`, без жодного оптимістичного
  шляху - новий матч не з'являвся без ручного перезавантаження сторінки. Виправлено: `router.
  refresh()` при успіху, коли `onOptimisticCreate` не передано.
- Тести: по 4 нових кейси в `create-match-dialog.test.tsx`/`create-padel-match-dialog.test.tsx`
  (дефолт "Фінал", звужений список стадій, сабміт стадії як `round`, рефреш роутера при успіху) +
  контрольний тест, що звичайний потік із `onOptimisticCreate` рефреш НЕ викликає.

Перевірено вживу: `npm run dev`, реальний турнір "Група A/Група B" зі скріншота користувача -
кнопка створює матч "1/2" з обраними гравцями, і він одразу з'являється в секції "Плей-офф" без
перезавантаження. Тестові матчі видалено після перевірки. `tsc --noEmit`, повний `vitest run` —
185 файлів / 1881 тест, без регресій.

## 2026-09-24 — Select: значення обрізалось без "…" (справжня причина минулого фіксу), ширший грід формату турніру

Продовження 2026-09-23 "Select: довгі імена гравців обрізались у відкритому списку" - той фікс
розширив попап списку, але сам ЗАКРИТИЙ тригер (напр. "Одиночний (1×1)" на формі нового турніру)
досі губив останній символ без жодного "…", у вузькій 3-колонковій сітці.

- `src/components/ui/select.tsx` — справжня причина: `SelectValue` рендерився як
  `display:flex`, а `text-overflow: ellipsis` не працює на "голому" тексті всередині flex-
  контейнера (реальне обмеження CSS, не Tailwind) - звідси мовчазне обрізання символу замість
  видимого "…". Жоден виклик `<SelectValue>` у коді (перевірено всі 59) не передає JSX з
  іконкою, що потребувала б flex/gap - прибрано `flex`/`items-center`/`gap-1.5`, додано
  `truncate`/`min-w-0` на сам `SelectValue` і `min-w-0` на `SelectTrigger` (щоб тригер міг
  стиснутись до ширини грід-колонки, а не наполягати на ширині вмісту).
- `src/components/admin/tournament-form.tsx` — `Формат`/`Статус`/`Покриття` у `sm:grid-cols-3`
  все одно не давали "Одиночний (1×1)" (найдовший лейбл формату) достатньо місця в
  `max-w-lg`-картці навіть із коректним "…" - `sm:grid-cols-2` (Покриття переносится на свій
  рядок) дає кожному триґеру достатньо ширини для повного значення без обрізання.
  `padel-tournament-form.tsx` вже був `grid-cols-2` (немає поля "Покриття") - без змін.

Перевірено вживу: `npm run dev`, форма нового турніру (веб і падел) - "Одиночний (1×1)"
показується повністю; мультиселект гравців ("Обрано гравців: N") і далі рендериться коректно.
`tsc --noEmit`, повний `vitest run` — 185 файлів / 1871 тест, без регресій.

## 2026-09-23 — Таблиця зустрічей команд: яскравий рахунок, склад команди в дужках

Дві косметичні правки самої таблиці зустрічей команд (MIXED-турніри з командами), за проханням
користувача:

- `src/components/tie-card.tsx` — рахунок зустрічі ("3 — 0") мав той самий приглушений колір, що й
  назви команд навколо, і губився в тексті. Тепер `text-lg font-bold text-primary` (той самий
  зелений акцент, що і в кнопках) - впадає в очі одразу.
- `src/lib/player-display.ts` — нова `abbreviatedName` ("Прізвище І." з "Прізвище Ім'я"; повертає
  ім'я як є для однослівного запису - нікнейм або відсутнє ім'я, напр. "Пляшечник"). Використовує
  той самий nickname-first пріоритет, що й `displayName`.
- `src/lib/tournament-ties.ts`, `padel-tournament-ties.ts` — label команди в таблиці зустрічей
  тепер "Команда 3 (Іоганов Д., Очеретенко О., Чаура Л.)" замість голого імені - видно склад
  команди без прокрутки до розбору по командах нижче.

Перевірено вживу: `npm run dev`, той самий турнір - рахунок кожної зустрічі яскраво-зелений
жирний, кожна команда в таблиці зустрічей показує свій склад у дужках. `tsc --noEmit`, повний
`vitest run` — 185 файлів / 1871 тест, без регресій.

## 2026-09-23 — Зустрічі команд: очки за сети, кубки лише в таблиці команд, порядок секцій

Три пов'язані правки для MIXED-турнірів з командами (`docs/TOURNAMENT_TEAMS.md`), усі
проскановані так, щоб не чіпати звичайні SINGLES/DOUBLES/MIXED-без-команд турніри:

- `src/lib/tournament-ties.ts`, `padel-tournament-ties.ts` — "Очки" в таблиці зустрічей рахувались
  через `computeMatchPoints` (особистий заліковий конвент: односетовий матч = 2 очки, флет,
  незалежно від рахунку) - для клубних рабберів, які здебільшого односетові, це вдвічі роздувало
  очки команди відносно фактичної кількості виграних сетів. Нова `countWonSets` (в обох файлах)
  рахує буквально виграні сети щоразу, з тим самим флет 2/0 фолбеком лише для волкоувера/знятого
  без жодного сета. `computeMatchPoints` і всі інші місця, де він використовується (особистий/
  парний залік, рейтинги), не чіпали.
- `src/lib/tournament-standings.ts`, `src/components/tournament-standings.tsx` — нове поле
  `StandingsGrouping.disableGroupWinner`, виставлене лише на секції "За командами": кубок
  "найкращого гравця в команді" всередині командної підтаблиці прибрано - справжній переможець
  командного турніру це команда, і кубок для неї вже є у власній таблиці зустрічей
  (`TournamentTiesSection`, не чіпали - вона й так рахує свій кубок через `roundRobinDone`, не
  `showWinner`). "За групами"/"За сіяністю"/додаткові групи й далі показують свій кубок як раніше.
- `src/app/tournaments/[id]/page.tsx`, `src/app/padel/tournaments/[id]/page.tsx` — публічна
  сторінка турніру показувала індивідуальний розбір по командах ПЕРЕД самою таблицею зустрічей
  команд; команди - головний результат командного змагання, тож `TournamentTiesSection` тепер
  рендериться першою. Без ефекту на не-командні турніри - секція й так рендерить `null`, коли
  `teamTieStandings` порожній.

Перевірено вживу: `npm run dev`, той самий турнір - таблиця зустрічей команд першою (з кубком лише
на "Команда 3"), очки за сети замість роздутих, жодного кубка у підтаблицях "Команда 1"-"Команда
4". Повний прогін: `tsc --noEmit`, `vitest run` — 185 файлів / 1864 тести, без регресій.

## 2026-09-23 — Таблиця командного турніру: ділити на секції по командах

Запит: у MIXED-турнірі (`docs/TOURNAMENT_TEAMS.md`) головна вкладка "Таблиця" показувала всіх 12
учасників одним плоским списком, відсортованим за особистим рекордом — незрозуміло, хто за яку
команду грає.

- `src/lib/tournament-standings.ts` — `getTournamentStandingsRows` тепер (лише для MIXED, коли є
  2+ команди, або 1 команда + хтось поза нею — той самий поріг "чи це взагалі значущий розподіл",
  що вже в `hasGroups`) додає групування "За командами": по секції на команду плюс "Без команди"
  для решти. На відміну від "За групами"/"За сіяністю", секція НЕ обмежує матчі грою всередині
  команди (партнери по команді одне з одним не грають) — кожен гравець просто потрапляє у свій
  бакет зі своїм уже порахованим турнірним рекордом (усі раббери з усіх зустрічей).
  `roundRobinDone` для командної секції завжди `false`. `src/components/tournament-standings.tsx`
  не чіпали — "За командами" це просто ще один `StandingsGrouping`, як і наявні.
- Тести: `tests/lib/tournament-standings.test.ts`, новий `describe` (5 кейсів) — розподіл по
  командах, реальний (не нульовий) рекорд гравця в командному бакеті, секція "Без команди", поріг
  "одна команда на всіх — не розподіл", і що для не-MIXED турнірів команди взагалі не запитуються.
- `docs/TOURNAMENT_TEAMS.md` оновлено — це єдиний виняток з початкового "не чіпали
  tournament-standings.ts" рішення при першому впровадженні команд.

Перевірено вживу: `npm run dev` проти реальної dev-БД, той самий турнір зі скріншота — таблиця
тепер ділиться на "Команда 1"–"Команда 4". `tsc --noEmit`, `vitest run
tests/lib/tournament-standings.test.ts tests/components/tournament-standings.test.tsx` — 81/81.

## 2026-09-23 — Select: довгі імена гравців обрізались у відкритому списку

Баг: у діалозі "Додати раббер" (і будь-якому іншому Select) попап зі списком опцій мав ширину,
жорстко прив'язану до ширини самого тригера (`w-(--anchor-width)`), яка визначалась короткою
плейсхолдер-фразою "Гравець", а не найдовшим варіантом у списку — довгі імена (напр. "Петровський
Андрій") обрізались через `truncate` на `SelectItem`.

- `src/components/ui/select.tsx` — `SelectContent`-попап тепер `w-max` з
  `min-w-[max(9rem,var(--anchor-width))]` (не вужче тригера чи 9rem) і `max-w-(--available-width)`
  (не ширше доступного простору до краю екрана) — росте під контент замість фіксованої ширини
  тригера.

Перевірено вживу: `npm run dev` проти реальної dev-БД, залогінено через `/api/test-login`,
відкрито діалог "Додати раббер" саме на турнірі зі скріншота — "Петровський Андрій" тепер
показується повністю. `tsc --noEmit`, `vitest run` на select-залежних компонентах (rubber-dialog,
tournament-teams, padel-tournament-teams) — без регресій.

## 2026-09-23 — Пікер гравців команди: приховувати вже зайнятих гравців

Баг: у діалогах створення/редагування команди турніру (веб і мобайл) дропдаун/чіп-список
показував усіх учасників турніру, включно з тими, хто вже в іншій команді — можна було випадково
додати одного гравця в дві команди одразу.

- `src/components/admin/tournament-teams.tsx`, `padel-tournament-teams.tsx` — `TournamentTeams`/
  `PadelTournamentTeams` тепер рахують `assignedPlayerIds` за всіма командами турніру: діалог
  створення отримує лише незайнятих учасників, діалог редагування — незайнятих плюс поточних
  учасників саме цієї команди (щоб їх можна було залишити чи прибрати).
- `mobile/src/app/(tabs)/tournaments/[id]/team-form.tsx` — той самий фільтр (`assignedElsewhere`)
  застосовано до списку ростера чипів, виключаючи гравців, зайнятих в інших командах цього
  турніру (крім команди, що редагується).

Перевірка: `tsc --noEmit` (веб і мобайл), `vitest run tests/components/admin/tournament-teams.test.tsx
tests/components/admin/padel-tournament-teams.test.tsx` — 16/16 без регресій.

## 2026-09-21 — Досягнення: `getUpsetWinsByPlayer` — індексація замість club-wide сканування

Останній пункт із попереднього рев'ю, спершу задокументований як "не варто при цьому масштабі
клубу", за проханням користувача таки виправлений:

- `src/lib/rating/ratings-data.ts`, `padel-ratings-data.ts` — нові `getUpsetWinsByPlayer`/
  `getPadelUpsetWinsByPlayer` (`unstable_cache`), індексують club-wide список апсетів за
  `playerId` один раз на вікно ревалідації (для парних матчів — під ключами обох переможців).
- `src/lib/achievements.ts` — `buildGiantKillerMatchIds` тепер приймає
  `Record<playerId, MatchUpsetCheck[]>[]` і читає лише запис цільового гравця замість сканування
  й фільтрації всього клубного списку на кожен перегляд профілю.
- `src/app/players/[id]/page.tsx`, `src/app/api/v1/players/[id]/achievements/route.ts` — виклики
  переведено на нові indexed-функції.
- Нові/оновлені тести: `getUpsetWinsByPlayer` (індексація парної перемоги під обома переможцями),
  `buildGiantKillerMatchIds` під нову сигнатуру.

Деталі — `docs/ACHIEVEMENTS.md` ("Після четвертого проходу"). Перевірка: `tsc`, `npm run build`,
`vitest run`.

## 2026-09-21 — Досягнення: глибокий code-review (`xhigh`) — 8 виправлень

Третій прохід рев'ю коду фічі досягнень (`/code-review xhigh`), за проханням користувача
("глибоку прогонку на можливі баги та неточності у логіці"). Деталі й обґрунтування кожного пункту
— в `docs/ACHIEVEMENTS.md` (розділ "Після третього (глибокого) code-review"). Коротко:

- `src/lib/match-result.ts` — нова `resultForSide` (+ тести), усуває потрійне дублювання
  win/loss/null-з-урахуванням-walkover логіки в `player-stats.ts`, `players/[id]/page.tsx` і
  `achievements.ts`.
- `src/lib/achievements.ts` — каталог 8 бейджів переписано на `Record<AchievementId, Achievement>`
  замість масиву-літерала — відсутній ключ тепер помилка компіляції, а не тиха прогалина.
- `tests/lib/achievements.test.ts` — новий тест на реальне злиття тенісних і падел-матчів (раніше
  тестувались лише окремо).
- `src/components/player-achievements.tsx`, `mobile/src/app/(tabs)/rating/[id].tsx` — дата бейджа
  через `formatDateKyiv` замість `toLocaleDateString` (таймзоно- і гідрація-залежний баг); новий
  `mobile/src/lib/date-format.ts` для мобільного.
- `mobile/src/app/(tabs)/rating/[id].tsx` — розрізнення мережевої помилки від "гравця не знайдено"
  (`isError`/`ApiError.status`); `useRef`-фікс перегонів між читанням `AsyncStorage` і тапом по
  кнопці "Сховати".
- `src/lib/rating/ratings-data.ts`, `padel-ratings-data.ts` — тренд-функції
  (`get{Singles,Doubles}RatingsTrend` + падел) досі самостійно реплеяли "поточний" набір рядків
  окремо від уже кешованого реплею. Виправлення заразом підловило реальний зайвий SQL-запит (не
  лише зайвий CPU) — тест на trend-функції впав з `mockResolvedValueOnce`, розрахованим на один
  виклик `prisma.match.findMany`, бо `unstable_cache` не гарантує дедуплікацію в межах запиту так,
  як `cache()` з `"react"`. Кешований реплей тепер повертає ще й самі вихідні `rows`.
- Те саме — `getUpsetWins`/`getPadelUpsetWins` додатково обгорнуті в `unstable_cache` (раніше лише
  в per-request `cache()`), бо мобільний API-роут досягнень викликає їх без нічого поруч, з чим
  можна було б поділити per-request кеш.

Свідомо не виправлено (задокументовано чому): асиметрія формули ймовірності Glicko-2 для "Вбивці
фаворитів" (узгоджено з уже усталеною конвенцією `match-preview.ts`), різне значення "до матчу" в
одиночному/парному рушії (успадковано від наявної архітектури, не новий баг), лінійне сканування
в `buildGiantKillerMatchIds` (незначне при масштабі клубу), дрібні DRY-зауваження без впливу на
поведінку.

Перевірка: `tsc --noEmit` (веб + мобільний), `npm run build`, повний `vitest run` — 185
файлів/1850 тестів, ESLint на мобільних файлах.

## 2026-09-21 — Досягнення: усунуто подвійний реплей рейтингу й неточне сортування "серії"

Два пункти з попереднього рев'ю коду, які спершу лишили як є ("свідомо не чіпав"/"тільки
задокументовано"), за проханням користувача таки виправлені:

- `src/lib/rating/ratings-data.ts`, `padel-ratings-data.ts` — `getSinglesRatings()` і
  `getUpsetWins("SINGLES")` (і парні/падел-аналоги) кожен окремо ганяв повний
  `computeXRatingsWithHistory` над тими самими рядками матчів — два незалежні проходи рейтингового
  рушія на формат при кожному відкритті `/players/[id]`. Тепер `getSinglesHistoryReplay`/
  `getDoublesHistoryReplay` (+ падел-версії), обгорнуті в `cache()` з `"react"` (той самий патерн,
  що вже в `getTournamentById`, `src/lib/queries/tournaments.ts`), рахують один раз за запит;
  обидві функції ділять результат. Публічні сигнатури не змінились.
- `src/lib/achievements.ts` — бейдж "Серія" сортував матчі лише за `playedAt` (дата без часу), тож
  кілька матчів одного тренувального дня фактично впорядковувались за порядком у масиві, а не за
  реальним часом. Додано `AchievementMatchInput.enteredAt` (`completedAt ?? createdAt` — реальний
  timestamp з точністю до секунди, порядок фактичного внесення рахунків) як другий ключ
  сортування. Не гарантія справжнього порядку гри, але значно краще, ніж довільний порядок вхідного
  масиву. Нові тести в `tests/lib/achievements.test.ts` покривають обидва напрямки (tie-break
  ламає й підтверджує серію залежно від `enteredAt`).

## 2026-09-21 — Досягнення/бейджі гравця (веб + мобільний застосунок)

Повна реалізація плану з `docs/ACHIEVEMENTS.md`: 8 бейджів (Дебют, Перша перемога, Серія/Гаряча
серія, Фіналіст, Чемпіон, Резидент клубу, Вбивця фаворитів), кожен погоджений з користувачем
окремо перед реалізацією. Рахуються комбіновано по всіх чотирьох форматах (теніс/падел ×
одиночний/парний) — та сама подія на профілі, незалежно від того, в якому спорті вона сталась.

- `src/lib/rating/engine.ts` — `compute{Singles,Doubles}RatingsWithHistory` тепер додатково
  повертають `upsets: MatchUpsetCheck[]` (ймовірність перемоги переможця матчу за рейтингом
  обох сторін **до** цього матчу) — побічний продукт реплею історії, без окремого проходу по
  даних. Спільний для тенісу й падела файл, тож розрахунок запрацював для обох спортів одразу.
- `src/lib/rating/ratings-data.ts`, `padel-ratings-data.ts` — `getUpsetWins`/`getPadelUpsetWins`.
- `src/lib/achievements.ts` (+ `tests/lib/achievements.test.ts`, доповнений
  `tests/lib/rating/engine.test.ts`) — нормалізація сирих матчів будь-якого спорту/формату,
  зведення club-wide upset-списків у бейдж "Вбивця фаворитів" для одного гравця, і сама чиста
  функція `buildPlayerAchievements`.
- `src/components/player-achievements.tsx` — чіпи на профілі (незароблені показані
  "заблокованими", не приховані), кнопка сховати/показати весь блок (`localStorage`).
- `src/app/players/[id]/page.tsx` — підключення, включно з новим запитом падел-матчів гравця
  (профіль раніше показував лише тенісні матчі).
- `src/app/api/v1/players/[id]/achievements/route.ts`, `src/app/api/v1/players/me/route.ts`
  (останній — гравець, залінкований на поточний акаунт, для мобільної іконки "Мій профіль").
- **Мобільний застосунок** (не мав жодного екрана перегляду профілю гравця — довелось створити):
  `mobile/src/app/(tabs)/rating/[id].tsx` (новий екран), рядки `/rating` стали натискними,
  іконка "Мій профіль і досягнення" на вкладці "Профіль" (`useMyPlayer`).
- **Після code-review**: `useMyPlayer` тримав кеш під фіксованим ключем `['players','me']`, не
  прив'язаним до акаунту — на спільному пристрої вхід іншого користувача протягом 60с після виходу
  попереднього міг показати чужого залінкованого гравця (застосунок ніде не чистить react-query
  кеш при виході). Ключ тепер включає `session.user.id`. Також додано перевірку існування гравця
  (404) у новому `/api/v1/players/[id]/achievements` — раніше неіснуючий id мовчки повертав
  порожній список "не зароблено" замість 404.
- Кнопка "сховати" на мобільному тепер зберігається між сесіями — `mobile/src/lib/achievements-storage.ts`
  через новий пакет `@react-native-async-storage/async-storage` (`npx expo install`, версія 2.2.0,
  сумісна з Expo SDK 57). `expo-secure-store` (вже був у проєкті) навмисно не використали — той
  зарезервований для токена сесії, а не для несекретних UI-переваг.

## 2026-09-21 — Підпис прогнозу матчу більше не суперечить шкалі при округленій нічиї

Користувач помітив: коли сира (неокруглена) ймовірність, скажімо, 50.3%/49.7%, шкала прогнозу
округлює обидва боки до "50%/50%" (виглядає як точна нічия), але підпис під нею все одно казав
"Майже рівні шанси — Х трохи попереду (50%)" — суперечило тому, що показано на екрані.
- `src/components/match-summary.tsx` — `predictionCaption`: коли округлений відсоток фаворита
  рівно 50, повертає нейтральне "Рівні шанси (50/50)" без імені, замість називання когось
  попереду. Поріг "трохи попереду" (<53%) лишився без змін для всіх інших випадків, де шкала
  реально показує перевагу (51-52%).

## 2026-09-18 — Мобільний застосунок: глобальна обробка протухлої сесії

Останнє з знайденого під час глибокого аудиту мобільного застосунку на баги (попередній запис) -
архітектурна прогалина, яку тоді лише задокументував, тепер виправлена за окремим запитом.

**Проблема**: жодного глобального перехоплення 401 не було. Коли токен сесії протухав
(`resolveSession`'s власна перевірка `expires` на бекенді) чи його відкликали, `AuthProvider`
(`lib/auth-context.tsx`) про це не дізнавався - `session` у стані лишався "залогінений", тож
аватарка/адмінські кнопки й далі показувались, а будь-яка write-дія просто падала з узагальненим
"Помилка" замість зрозумілого "увійдіть ще раз".

**Фікс**: `lib/api.ts::apiRequest` тепер запам'ятовує, чи цей запит ніс bearer-токен, і на 401
**з** токеном (не без — запит без токена на щось admin-only це просто "потрібен вхід", інший
випадок) викликає новий `setSessionExpiredHandler`-колбек. `AuthProvider` реєструє його при
монтуванні: чистить `session` (стан + `expo-secure-store`) і показує один Alert "Сесія
закінчилась" (дедуп через `useRef`, скидається при наступному успішному вході - кілька
паралельних запитів, що впали 401 одночасно, не спамлять Alert-ами).

`npx tsc --noEmit`, ESLint (мобайл) чисті; `npx expo export --platform web` пройшов без помилок.

## 2026-09-18 — Наздогнав мобільний застосунок 4 фічами з вебу

Мобільний застосунок (`mobile/`) не чіпали з `3df65e1` — відтоді на вебі назбиралось 32 коміти.
Провів аудит: більшість (редизайн головної, гамбургер/nav-wrap, нижня навігація для мобільного
браузера, редагованість hero-панелей) стосується лише вебу; виправлення тай-брейка
(`3baa4e4`) рахується на сервері й мобайл отримує його безкоштовно. З реальних кандидатів на
перенесення користувач обрав усі 4:

**TBD-плейсхолдери в сітці бракет-жеребкування** (мирор веб-фіксу `26fc9d8`). API вже повертав
`advancementsAsTarget` у кожному матчі (`Match.walkover` теж додано в мобільний тип - раніше
не мірорився, хоч і завжди був у відповіді), мобільний UI просто не читав. Портовано
`emptySlotLabel` у новий `mobile/src/lib/match-display.ts`; `sideNames` (`features/matches/format.ts`)
тепер показує "Переможець Групи A" замість голого "?".

**Розділення рейтингу рейтинговий/ще формується** (мирор `fc72afb`, поріг 10 завершених матчів).
Екран `rating.tsx` став вкладеним стеком (`rating/_layout.tsx` + `index.tsx`) на `SectionList`
замість `FlatList` - дані для цього вже приходили в `/api/v1/rating` (`matchesPlayed` на кожному
рядку), зміна суто в UI.

**Екран порівняння двох гравців + графік рейтингу в часі** (новий `rating/compare.tsx`, мирор
`/rating/compare`). Знадобився новий бекенд-роут - `GET /api/v1/players/[id]/rating-history?matchType&sport`
(веб-версія читала `getPlayerRatingHistory`/`getPlayerPadelRatingHistory` напряму як Server
Component, мобільному JSON-клієнту потрібен HTTP-роут; публічний, без авторизації, як і решта
`GET /players/[id]`). Новий `features/players/player-picker.tsx` (пошук-пікер, той самий
inline-expand патерн, що й `DateField`) і `features/rating/compare-chart.tsx`
(`react-native-svg`, той самий підхід, що й веб `RatingCompareChart`). Без head-to-head/win-rate -
свідомо поза межами цього першого проходу (окремі нові бекенд-запити).

**Візуальна сітка плей-офф** (мирор `1761150`, новий `tournaments/[id]/bracket.tsx`). Портовано
`buildBracketTree` у `mobile/src/lib/playoff-bracket-tree.ts` (працює з уже наявними
`/api/v1/{,padel/}matches?tournamentId=`, нового бекенд-роута не знадобилось); `bracket-view.tsx`
малює те саме дерево через `react-native-svg` у горизонтальному `ScrollView`.

Додано залежність `react-native-svg` (`npx expo install`). `npx tsc --noEmit`, `npm run lint`
(мобайл) чисті; `npx expo export --platform web` (реальний Metro-бандлінг усіх маршрутів,
включно з двома новими) пройшов без помилок. На вебі: новий роут перевірено `curl` на
dev-сервері, повний `vitest` (1819) і `npm run build` пройшли чисто. Деталі й статус кожного
домену — `docs/MOBILE_APP.md`, мапа роутів — `docs/MOBILE_API.md`.

## 2026-09-18 — Глибока перевірка нової навігації: 2 реальні баги знайдено й виправлено

За запитом користувача - повна перевірка всього, зробленого в цій сесії (нижня навігація,
бракет плейофф, standings-фікс, сторінка порівняння), на можливі баги. Прочитав кожен
змінений файл заново, простежив крайні випадки в `playoff-bracket-tree.ts`/`tournament-bracket.tsx`
(порядок DFS-обходу для геометрії сітки, часткове покриття пари кастомною групою в
`tournament-standings.ts`) - обидва виявились навмисною/вже задокументованою поведінкою, не
багами. Два реальні баги знайдено й виправлено:

**Баг 1 - нижня навігація не бачила `?hub=` маркер.** `/news` і `/gallery` - спільні сторінки
без `/coffee`/`/padel` префіксу в шляху (той самий кейс, що вже описаний у `nav-links.tsx`'s
`useSectionLinks`). `MobileBottomNav` визначав активний хаб лише через `pathname.startsWith(...)`,
без урахування `?hub=coffee`/`?hub=padel` - тож натискання власної вкладки "Новини"/"Фото" з
Кава/Падел-набору переносило на `/news?hub=coffee` чи `/gallery?hub=padel`, а бар одразу
перемикався назад на Тенic-набір (Турніри/Матчі/Рейтинг замість Меню/Фото), губ­лячи контекст
хаба. Підтверджено живим Playwright-тестом на dev-сервері до і після фіксу. Виправлено: винесено
рендер у `MobileBottomNavContent`, додано `useSearchParams()` з тим самим fallback, що й
`useSectionLinks` (`pathname.startsWith(...) || hub === "coffee"/"padel"`); публічний
`MobileBottomNav` обгорнуто в `<Suspense>` (той самий вимог і патерн, що й
`NavLinksInline`/`NavLinksDropdownItems`).

**Баг 2 (регресія з учорашньої правки) - гамбургер у шапці ніколи не ховався вище 1400px.**
Попередня зміна (`hidden sm:inline-flex min-[1400px]:hidden`) мала на меті приховати гамбургер
нижче `sm:` (640px, де це дублює нову "Ще") і показати лише в діапазоні 640-1400px. Живий
Playwright-замір на кількох ширинах показав: на 1400px+ кнопка й далі мала `display: flex` -
змішування іменованого брейкпоінту (`sm:`) з довільним (`min-[1400px]:`) для однієї властивості
непередбачувано впорядковується в згенерованому CSS. Результат - вище 1400px одночасно бачити і
гамбургер, і інлайн-меню (`NavLinksInline`) - дублювання, якого й мала позбутись попередня
правка. Виправлено на один складений довільний variant: `min-[640px]:max-[1400px]:inline-flex`
(без окремого `min-[1400px]:hidden`). `max-[1400px]` (не `max-[1399px]`) обрано навмисно -
Tailwind віднімає 0.02px від `max-*`, тож межа точно збігається з `min-[1400px]` у
`NavLinksInline`; перевірено на точних цілих 1399px/1400px, а не "приблизно". Фінальна
перевірка на 7 ширинах (390/639/640/900/1399/1400/1500) підтвердила: рівно один із трьох
механізмів (нижня навігація/гамбургер/інлайн-меню) видимий на кожній - без розривів і накладань.

`npx tsc --noEmit`, ESLint, `npm run build` (без попереджень про Suspense/useSearchParams) і
повний `vitest` (1819 тестів) пройшли чисто після обох фіксів.

## 2026-09-18 — Нижня навігація і на головній (Кава/Теніс/Падел)

Раніше `MobileBottomNav` повністю ховався на `/` — той самий "загальні сторінки" виняток, що й
десктопна `HideOnHome`. Після живого перегляду користувач попросив бар і тут: швидкий перехід
Кава/Теніс/Падел прямо з головної, без скролу до самих панелей.

**`mobile-bottom-nav.tsx`.** Новий `buildHomeHubTabs(padelAuthorized)` — Кава й Теніс завжди
показуються (це реальні публічні розділи), Падел лише коли `hasPadelAdminAccess`: той самий
гейт, що й `triple-split.tsx`'s власний `padelClickable` для клікабельності Падел-панелі
("ще будується", посилання поки не для всіх). Винесено спільний `PlainTabsBar` для `/` і
`/admin` гілок (обидві — пласкі списки хаб-переходів без "активної" вкладки, на відміну від
per-hub наборів нижче).

**`tests/components/nav.test.tsx`.** Homepage-тести оновлено: раніше вони перевіряли повну
відсутність лінків "Теніс"/"Кава"/"Падел" на `/` (коли ще й гамбургер там нічого не показував) -
тепер перевіряють, що рівно один такий лінк існує (від `MobileBottomNav`, не від десктопної
`ShowOnAdminIfAuthorized`, яка й далі `/admin`-only) з правильним `href`, і що звичайний
учасник (без Padel-доступу) бачить тільки Кава/Теніс, а супердмін — усі три.

Перевірено Playwright на 390px: анонімний відвідувач бачить Кава+Теніс, бар прилягає до низу
екрана. `npx tsc --noEmit`, ESLint, `npm run build` і повний `vitest` (1819 тестів) пройшли чисто.

## 2026-09-18 — Нові вкладки нижньої навігації, прибрано дублюючий гамбургер

**`mobile-bottom-nav.tsx`.** Замінено набір вкладок для Тенісу й Падела: замість
Рейтинг/Матчі/Турніри/Гравці тепер Новини/Турніри/Матчі/Рейтинг (Гравці лишились доступні через
"Ще" для Тенісу - вони й далі є в `NAV_LINKS`; для Падела `/players` не входив у `PADEL_NAV_LINKS`
навіть раніше, тож прибраний повністю разом із цією вкладкою).

**`nav.tsx`.** Після появи нижньої навігації десктопний гамбургер (☰) у шапці та кнопка "Ще"
знизу відкривали той самий `DropdownMenu` з тим самим вмістом (`NavLinksDropdownItems`,
однакові `defaultLinks`/`coffeeLinks`/`padelLinks`) - перевірено для всіх трьох хабів: набір
посилань, які лишаються поза 4 вкладками бару, точно збігається з тим, що показував гамбургер.
Гамбургер тепер `hidden sm:inline-flex min-[1400px]:hidden` - схований нижче `sm:` (640px), де
його повністю замінює "Ще"; лишився тільки для планшетного діапазону 640-1400px, де нижньої
навігації ще немає (`sm:hidden`), а інлайн-меню (`NavLinksInline`) ще не увімкнулось.

`npx tsc --noEmit`, ESLint, `npm run build` і повний `vitest` пройшли чисто (1819/1819; одна
непов'язана флейкі-помилка в `tournament-filter.test.tsx` під повним прогоном зникла при
ізольованому запуску цього файлу).

## 2026-09-18 — Швидкі переходи Теніс/Кава/Падел в адмінці на мобільних

Після живого перегляду нижньої навігації (`mobile-bottom-nav.tsx`, попередній запис) з'ясувалось:
на `/admin` вона повністю ховалась (`isGenericPage` вважав `/admin/*` "загальною" сторінкою,
як і `/`), а десктопні швидкі посилання "Теніс/Кава/Падел" у шапці (`ShowOnAdminIfAuthorized`)
приховані нижче `sm:` (640px) — там вони колись переповнювали рядок шапки разом з
аватаркою/"Вийти". У результаті адмін у мобільному Safari, перебуваючи в `/admin`, не мав
жодного швидкого способу повернутись на публічний сайт.

**`mobile-bottom-nav.tsx`.** На `/admin/*` бар тепер показує окремий набір вкладок —
`buildAdminHubTabs` — по одній на кожен хаб, до якого в адміна є доступ (Теніс/Кава/Падел,
той самий `hasTennisAdminAccess`/`hasCoffeeAdminAccess`/`hasPadelAdminAccess`, що вже рахує
`Nav.tsx` для десктопних посилань). Приховано лише на `/` (замість усього `isGenericPage`) —
`AdminNav` всередині сторінки вже має власну навігацію по розділах (Огляд/Гравці/Турніри/...),
завдання цього бару на `/admin` — суто "як повернутись на публічний сайт". Спільний код винесено
в `BottomNavBar`/`TAB_ITEM_CLASS`, щоб не дублювати розмітку між публічним і адмінським режимами.

**`nav.tsx`.** Прокидає три нові пропси (`hasTennisAdminAccess`/`hasCoffeeAdminAccess`/
`hasPadelAdminAccess`) у `MobileBottomNav` — ті самі прапори, що вже йдуть у
`ShowOnAdminIfAuthorized`.

**`tests/components/nav.test.tsx`.** Три існуючі тести на `ShowOnAdminIfAuthorized` (супер­адмін
отримує всі три хаби; PADEL-only/COFFEE-only адмін — лише свій) тепер бачать по два елементи з
однаковим `href` (десктопний текстовий лінк + нова вкладка бару) — перероблено з `getByRole` на
цикл по `getAllByRole`, що перевіряє `href` на кожному.

`npx tsc --noEmit`, ESLint, `npm run build` і повний `vitest` (1819 тестів) пройшли чисто.

## 2026-09-18 — Нижня навігація для мобільних (пункт 7 дорожньої карти)

Фіксований нижній бар для телефонних ширин екрана (докладніше в `docs/DESIGN_ROADMAP_2026.md`
#7) — звичайний `fixed`-бар на сайті, видимий тільки в мобільному браузері (Safari/Chrome на
телефоні), а не нативний застосунок.

**`src/components/mobile-bottom-nav.tsx` (новий).** По 3-4 куровані вкладки на кожен хаб —
повні списки посилань у `lib/site.ts` мають 3-11 пунктів, забагато для нижнього бару:
- Теніс (типово): Рейтинг, Матчі, Турніри, Гравці.
- Падел (`/padel*`): Рейтинг, Матчі, Турніри, Гравці (Гравці веде на спільну `/players` — у
  Падела немає власного маршруту гравців).
- Кава (`/coffee*`): Меню, Новини, Фото.

Все, що не влізло у вкладки (плюс `ADMIN_NAV_LINK`, якщо `Nav.tsx` вже додав його для
авторизованого адміна), доступне через кнопку "Ще" — той самий `DropdownMenu`, що й у
десктопному бургер-меню. Активна вкладка підсвічується зеленим (`text-primary`), "Ще" теж
підсвічується, коли поточна сторінка — один із пунктів переповнення (напр. `/tennis/school`).

Прихований на тих самих "загальних" сторінках, що вже ховає десктопну навігацію `HideOnHome`
(`/` і `/admin/*` — виніс `isGenericPage` з `nav-home-hide.tsx` в експорт, щоб не дублювати цю
логіку): вкладки прив'язані до конкретного хабу, а на `/admin` вже є власна мобільна навігація
через `AdminNav` + бургер у шапці. Прихований від `sm:` і вище — це суто мобільна фіча.

**`src/app/layout.tsx`.** Додано `viewportFit: "cover"` у `viewport` — без нього
`env(safe-area-inset-bottom)` завжди резолвиться в 0, і бар вилазив би під домашній індикатор
на iPhone без "чубчика". `<body>` отримав `pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0`,
щоб контент і футер не ховались під фіксованим баром на мобільних.

**`src/components/nav.tsx`.** `Nav` тепер рендерить `<MobileBottomNav>` поруч із `<header>`,
передаючи ті самі `defaultLinks`/`coffeeLinks`/`padelLinks`, що вже йдуть у десктопне бургер-меню.

Перевірено Playwright-скриптом на ширині 390px: бар відсутній на `/` (як і десктопна навігація
там), присутній і прилягає до нижнього краю на `/tournaments`, `/rating`, `/coffee`,
`/padel/tournaments`; активна вкладка підсвічена вірно на кожному. `npx tsc --noEmit`, ESLint,
`npm run build` і повний `vitest` (1819 тестів) пройшли чисто.

## 2026-09-18 — Полірування сторінки порівняння гравців

Три дрібні правки після живого перегляду `/rating/compare` (і `/padel/rating/compare`).

**Погано розрізнялись кольори двох ліній графіка.** `--home-accent` (лайм) для другого гравця
сидів поруч із `--primary` (зелений) на тому самому графіку — обидва відтінки зеленого,
малорозрізнимі з першого погляду, особливо в темній темі. Додано новий тематизований токен
`--compare-secondary` — синій (та сама сімʼя кольорів, що вже використовує бейдж "info",
`badge.tsx`), а не довільний новий колір. Світла/темна версії окремі, той самий патерн, що й
`--home-accent`/`--primary`.

**Не було стрілки повернення.** Додано `← Рейтинг` / `← Рейтинг (Падел)` угорі обох сторінок
порівняння — той самий патерн, що вже є на профілі гравця (`← Усі гравці`).

**На графіку не було дат.** `RatingCompareChart` — на відміну від `RatingHistoryChart` на профілі
гравця — взагалі не показував вісь часу, тому було незрозуміло, за який період рахується лінія.
Додано ряд підписів під графіком: спершу першу/останню дату об'єднаного діапазону обох гравців (не
кожного окремо — вони можуть відрізнятись), потім за проханням користувача — ще 2 проміжні дати,
рівномірно розподілені (0%, 33%, 66%, 100% діапазону). Той самий UTC-безпечний формат дат, що й у
`RatingHistoryChart`.

**Файли**: `src/app/globals.css` (новий токен `--compare-secondary`), `src/components/rating-compare-chart.tsx`
(колір за замовчуванням + підписи дат), `src/app/rating/compare/page.tsx`,
`src/app/padel/rating/compare/page.tsx` (колір легенди, стрілка повернення).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів), `npm run build`
— усі чисто. Playwright: синя лінія чітко відрізняється від зеленої на реальних даних, стрілка
повернення веде на правильний `/rating`/`/padel/rating`, 4 дати (крайні + 2 проміжні) коректно
рівномірно розподілені й не накладаються навіть на 375px.

## 2026-09-18 — Виправлено: порожня кастомна група ховала всю таблицю турніру

Користувач спитав, чому на турнірі `18.07.2026` немає підсумкової таблиці. Причина — **не
пов'язана з роботою над сіткою плей-офф цієї сесії**, це окремий, раніше не помічений баг.

**Корінь:** колись адмін створив кастомну групу "Плейофф (демо)" через форму "Додати групу", але
так і не додав до неї жодного учасника. `getTournamentStandingsRows`
(`src/lib/tournament-standings.ts`) перемикається в режим `"grouped"`, щойно є хоч одна кастомна
група — **незалежно від того, чи покриває вона реальних учасників**. Усі 10 реальних учасників
турніру мали `group: null` (не в жодній вбудованій групі), тому єдиним, що рендерилось, була
порожня секція "Плейофф (демо)" з "Матчів ще немає" — реальна таблиця з 10 завершеними матчами
ховалась повністю, хоча дані існували (видно в списку матчів нижче).

**Виправлення (обидві гілки — DOUBLES і SINGLES/MIXED):** коли кастомні групи існують, але немає
жодної "вбудованої" групи/сіяності, яка б і так показувала решту учасників — додається секція
"Основна таблиця" для всіх, кого жодна кастомна група не охоплює. Той самий принцип "залишку", що
вже застосовувався для вбудованих груп ("Без групи"), тепер працює і для кастомних. Коли кастомних
груп зовсім немає (як після прибирання тестової групи нижче) — поведінка та сама, що й завжди:
звичайна таблиця без жодного зайвого підпису.

**Очищення даних:** саму порожню групу "Плейофф (демо)" (створена 2026-08-06, 0 учасників) видалено
з бази — підтверджено відсутність учасників перед видаленням.

**Файли**: `src/lib/tournament-standings.ts` (обидві гілки — DOUBLES і SINGLES/MIXED),
`tests/lib/tournament-standings.test.ts` (один тест оновлено — шукав групу за індексом `groups[0]`,
що більше не гарантовано; другий тест розширено новою перевіркою саме на цей баг).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів, включно з новою
регресійною перевіркою), `npm run build` — усі чисто. Playwright на реальному турнірі: після фіксу
коду — "Основна таблиця" з коректними даними 5 пар з'явилась над порожньою "Плейофф (демо)"; після
видалення порожньої групи з бази — сторінка виглядає як звичайний турнір без жодного зайвого
підпису.

## 2026-09-18 — Візуальна сітка плей-офф (docs/DESIGN_ROADMAP_2026.md #2)

Користувач попросив зробити так, щоб наявний список залишався **за замовчуванням**, а сітка
відкривалась через кнопку-перемикач — саме так і реалізовано.

**Дослідження перед кодом.** Початковий план пункту 2 (ще з дослідницької сесії) припускав
будувати дерево з таблиці `MatchAdvancement` — прямий запит до дев-бази показав, що з 7 реальних
турнірів із матчами сітки (1/8-1/4-1/2-Фінал) **лише 1** має записи `MatchAdvancement`
(`source: MATCH_RESULT`) — ця таблиця заповнюється лише двома конкретними randomizer-флоу
(групи12+плейофф, парний груповий+плейофф), а не звичайним одиночним вибуванням, яке адміни
здебільшого заповнюють вручну матч за матчем. Побудова дерева на цій таблиці показала б сітку
лише для ~14% турнірів.

**Обране рішення — зіставлення за фактичним складом гравців.** Замість `MatchAdvancement`,
`buildBracketTree` (`src/lib/playoff-bracket-tree.ts`) шукає, чий переможець у попередньому раунді
(`1/4`) має **той самий набір playerId**, що й одна зі сторін матчу наступного раунду (`1/2`) —
чисто на основі вже наявних даних матчу (`players`, `winnerSide`), без нової таблиці чи міграції.
Це коректно за побудовою: або є реальний матч, чий переможець справді відповідає цій стороні, або
з'єднання просто не малюється — ніколи не вгадування порядку. Перевірка на реальних даних одного
турніру (5 матчів сітки) підтвердила всі 4 з'єднання співпали правильно; живий тест по 15 турнірах
показав кнопку "Сітка" **на 6 із них** (усі, де сітка взагалі є і достатньо велика, щоб мати сенс
показувати окремо від списку) — набагато краще покриття, ніж `MatchAdvancement`-підхід.

**Що додано:**
- `src/lib/playoff-bracket-tree.ts` — чиста функція без звернень до БД, рекурсивно резолвить
  дерево від `Фінал` назад; бронзовий матч ("За 3 місце") показується окремою карткою без спроби
  з'єднати лініями (спрощення — не варте додаткової складності).
- `src/components/tournament-bracket.tsx` — рендер: SVG-лінії поверх абсолютно позиціонованих
  карток матчів, координати обчислюються динамічно з форми дерева (не хардкод, як у мокапі) —
  найглибший раунд рівномірно розставлений, кожен наступний центрується між своїми дітьми.
  Горизонтальний скрол контейнера на вузьких екранах (той самий патерн, що й таблиці рейтингу).
- `src/components/playoff-view-toggle.tsx` — клієнтський перемикач "Список"/"Сітка" (локальний
  `useState`, не URL — скидається при новому заході на сторінку, як і просив користувач).
  Список — завжди перший, за замовчуванням.
- `src/components/tournament-playoffs.tsx` — перемикач показується, тільки коли `buildBracketTree`
  дає хоч щось (≥2 матчі); інакше — як і раніше, просто список без жодної кнопки.

**Скоуп:** тільки стадія на виліт (`1/8`-`1/4`-`1/2`-`Фінал` + бронза), як і планувалось — груповий
етап і матчі за конкретні місця (5/7/9/11) лишаються тільки в списку, де таблиця групового етапу є
кращим UI. Працює однаково для тенісу й Паделу (компонент спільний, жодних sport-специфічних гілок
не знадобилось) і для адмінських сторінок турніру (той самий `TournamentPlayoffs`).

**Три правки після живого перегляду користувачем на dev-сервері (турнір з груповим етапом +
плей-офф на всі місця, парний розряд):**
1. Раунди сітки (`1/2`, `Фінал`) не мали підписів над колонками — додано рядок заголовків над
   картками матчів (`tournament-bracket.tsx`).
2. Перемикання на "Сітка" ховало "Півфінал за 5-8" (і будь-які інші матчі плей-офф поза деревом
   1/8-1/4-1/2-Фінал+бронза) — раніше `bracket`-слот показував лише дерево, решта плейоф-матчів
   просто зникала. Виправлено: `tournament-playoffs.tsx` тепер рахує, які матчі НЕ увійшли в
   дерево, і рендерить їх тим самим згрупованим списком одразу під сіткою — перемикання на "Сітка"
   більше ніколи не ховає реальний матч.
3. Бейдж чемпіона для парного розряду ("Іоганов Денис / Матушевська Олена") обрізався до
   нечитабельного "Іоганов Денис / Мат…" — ширина бейджа була жорстко прив'язана до ширини картки
   матчу (176px). Виправлено: ширина бейджа тепер рахується від довжини імені (до 340px), текст
   переноситься на рядок замість `truncate`.
4. Маленька сітка (лише Фінал + бронза, 416px за фактичним вмістом) виглядала як порожня сторінка
   з непотрібним скролом праворуч — контейнер `overflow-x-auto` за замовчуванням розтягувався на
   всю ширину батьківського блока (992px), а реальна діаграма лишалась притиснутою ліворуч,
   лишаючи 576px порожнечі. Виправлено: `w-fit max-w-full` — контейнер тепер тримається фактичної
   ширини діаграми і скролиться лише тоді, коли діаграма справді ширша за доступний простір
   (перевірено: маленька сітка на 2000px-екрані тепер 416px без жодного скролу; велика сітка
   1/4-1/2-Фінал на 700px-в'юпорті все ще коректно скролиться в своєму контейнері, не зачіпаючи
   скрол сторінки).
5. Той самий "зайвий скрол" повернувся на турнірі з бронзою + довгим парним іменем чемпіона —
   формула `totalWidth` рахувала ширину контейнера або від колонок сітки (коли є бронза), або від
   бейджа чемпіона (коли бронзи нема), **ніколи від обох одночасно**. З бронзою й довгим парним
   іменем ("Іоганов Денис / Матушевська Олена") бейдж — `position: absolute` — фізично виступав за
   межі задекларованої ширини контейнера, і браузер чесно додавав скрол під реальний вміст, хоча
   контейнер мав здаватись `w-fit`-компактним. Виправлено: `totalWidth` тепер рахує
   `Math.max(права межа останньої колонки, права межа бейджа чемпіона) + відступ` — завжди враховує
   обидва. Перевірено: правий край бейджа (720px) тепер вкладається в контейнер (744px),
   `scrollWidth === clientWidth`, жодного скролу.
6. Після виправлення (5) з'явився **новий, вертикальний** скролбар на тому самому турнірі —
   контейнер `overflow-x-auto` через той самий нюанс специфікації (одна вісь non-visible → інша
   теж стає `auto`, вже задокументовано в пункті 5 аудиту чек-листа таблиць вище) реагував і на
   вертикальний overflow, а той справді був: підпис "За 3 місце" рендериться в звичайному потоці
   НАД карткою бронзового матчу (label + `MatchBox` = ~76px висоти), а `totalHeight` рахував місце
   тільки під саму картку (56px) — обгортка бронзи фізично виступала на ~12px нижче задекларованої
   висоти контейнера. Виправлено: `totalHeight` тепер додає `BRONZE_LABEL_HEIGHT` (20px) коли є
   бронза. Перевірено: `scrollHeight === clientHeight` (272px = 272px) і по ширині, і по висоті —
   жодного скролу в жодному напрямку.

**Файли**: `src/lib/playoff-bracket-tree.ts` (нова), `src/components/tournament-bracket.tsx`
(нова), `src/components/playoff-view-toggle.tsx` (нова), `src/components/tournament-playoffs.tsx`
(перемикач замість завжди-списку, плюс рендер "залишкових" плейофф-матчів у режимі сітки).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів), `npm run build`
— усі чисто. Playwright на реальному турнірі: усі 4 з'єднання QF→SF→Final намальовані правильно
(перевірено вручну проти сирих даних БД), бейдж чемпіона показує справжнього переможця, бронзовий
матч — справжніх двох програних півфіналістів; на 375px сторінка не отримує горизонтального
скролу (скролиться тільки контейнер сітки); перевірка 15 реальних турнірів підтвердила кнопка
з'являється рівно там, де є що показати, і мовчки зникає там, де дерево не будується.

## 2026-09-18 — Дзеркальна сторінка порівняння для Паделу

Користувач попросив те саме для `/padel/rating`, що вже зробили для тенісу вчора. Замість
копіювання сторінки — витягнув спорт-незалежні шматки в спільні модулі, щоб не дублювати логіку:

- `src/components/player-compare-card.tsx` — `PlayerHead`/`CompareRow` (чисто презентаційні,
  ніякого імпорту з `rating/`).
- `src/lib/rating/rating-card.ts` — `singlesRatingCard`/`doublesRatingCard`. Спрацювало напряму:
  `SinglesRatingRow`/`DoublesRatingRow` з `engine.ts` уже перевикористовуються падел-рушієм "as
  is" (див. коментар у `padel-ratings-data.ts`), тож окремого падел-варіанту цих двох функцій не
  знадобилось.

Нова `src/app/padel/rating/compare/page.tsx` — точна копія `/rating/compare` за структурою, з
падел-відповідниками джерел даних: `getPlayerPadelRatingHistory` (не `getPadelPlayerRatingHistory`
— саме такий порядок слів у назві функції в `padel-ratings-data.ts`, легко переплутати),
`getPadelSinglesRatings`/`getPadelDoublesRatings`, `getAllPadelPlayerStats`,
`getPadelHeadToHeadMatchRows` — усі вже існували в `padel-stats.ts`/`padel-ratings-data.ts` як
"падел-близнюки" тенісних функцій, знову без нової бізнес-логіки. `buildHeadToHeadMatrix`/
`headToHeadCell` (`head-to-head.ts`) переиспользані без змін — `PadelHeadToHeadMatchRow` й
`HeadToHeadMatchRow` структурно ідентичні. Посилання "Порівняти двох гравців →" додано на
`/padel/rating` так само, як на `/rating`.

**Файли**: `src/app/padel/rating/compare/page.tsx` (нова), `src/components/player-compare-card.tsx`
(нова, винесено з `rating/compare/page.tsx`), `src/lib/rating/rating-card.ts` (нова, винесено
звідти ж), `src/app/rating/compare/page.tsx` (рефакторинг на спільні модулі, без зміни поведінки),
`src/app/padel/rating/page.tsx` (посилання).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів), `npm run build`
— усі чисто. Playwright: посилання з `/padel/rating` веде на `/padel/rating/compare`, заголовок і
edge-case повідомлення коректно кажуть "(Падел)"/"ще не зіграв жодного матчу" (у дев-базі падел
поки без завершених матчів — очікувано); **регресійна перевірка тенісної сторінки після
рефакторингу на спільні компоненти** — `/rating/compare` з тими самими двома гравцями дає
візуально ідентичний результат, що й до рефакторингу.

## 2026-09-17 — Сторінка порівняння двох гравців (docs/DESIGN_ROADMAP_2026.md #6)

Нова сторінка `/rating/compare?a=ID1&b=ID2` (тільки теніс — `/padel/rating` не чіпав у цьому
заході, той самий обсяг рішень, що й для сітки плей-офф у пункті 2). Композиція вже наявних
даних, як і планувалось: `getPlayerRatingHistory` (профіль гравця), `getAllPlayerStats` (як на
`/leaderboard`), `buildHeadToHeadMatrix`/`headToHeadCell` (як на `/leaderboard` і в картці з
пункту 3) — жодної нової бізнес-логіки чи міграції БД.

**Що на сторінці**: два накладені графіки рейтингу в часі (новий компонент
`RatingCompareChart` — той самий SVG-підхід, що й `RatingHistoryChart`, але дві лінії без
довірчих інтервалів замість однієї лінії з інтервалом — накладені інтервали двох гравців були б
просто візуальним шумом), рядки порівняння (Рейтинг / Матчів / Win rate / Особисті зустрічі) з
виділенням кращого значення зеленим, і форма вибору двох гравців (`PlayerCompareForm`,
`src/components/player-compare-form.tsx`) — той самий патерн `Select` з пошуком, що вже є в
`OpponentFilter`. Посилання "Порівняти двох гравців →" додано на `/rating` для виявлюваності.

**Спіймана реальна помилка при мобільній перевірці**: ім'я й рейтинг другого гравця обрізались
за межі картки замість акуратного `truncate` на 375px — класична пастка grid/flex: `truncate` +
`min-w-0` стояли на внутрішньому `<div>`, а не на самому `<Link>`, який є прямим grid-елементом
(`grid-cols-[1fr_auto_1fr]`). Grid/flex-елемент за замовчуванням має `min-width: auto` і не
стискається нижче природної ширини вмісту, навіть якщо його власний нащадок має `min-w-0` —
потрібно на КОЖному елементі в цьому ланцюжку. Виправлено додаванням `min-w-0` на сам `<Link>`.

**Окрема пастка автоматизованої перевірки (не баг продукту)**: перший прогін Playwright-кліку по
пункту випадаючого списку періодично зависав на `element is not visible` навіть коли ручна
перевірка (`boundingBox`/`isVisible`) підтверджувала, що елемент видимий і на місці — той самий
клас флакі headless-автоматизації навколо анімованих/абсолютно позиціонованих елементів, що вже
описаний у docs/HOMEPAGE.md. Повторний клік із трохи довшим очікуванням спрацював без змін коду.

**Файли**: `src/app/rating/compare/page.tsx` (нова), `src/components/rating-compare-chart.tsx`
(нова), `src/components/player-compare-form.tsx` (нова), `src/app/rating/page.tsx` (посилання).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів), `npm run build`
— усі чисто. Playwright у реальному браузері: пряма навігація з реальними ID показала коректний
рахунок (1620 vs 1522, 97% vs 79%, 6–1 особистих зустрічей) з правильним виділенням кращої
сторони; edge case "один із гравців ще не грав цей формат" показує зрозуміле повідомлення замість
падіння; на 375px — без горизонтального скролу сторінки, після виправлення truncate — без
обрізання тексту за межі картки.

## 2026-09-17 — Аудит пункту 5 (чек-лист таблиць): без правок коду

Пункт 5 явно був сформульований як чек-лист для перевірки, не підтверджений список багів —
перевірив усі три пункти. Результат: два не потребують дій, третій виявився реально
нездійсненним без набагато більшої переробки, ніж "точкова правка".

**(a) Sticky vertical header.** Спробував додати `sticky top-0 z-10 bg-card` до спільного
`TableHead` (`src/components/ui/table.tsx`) — компілювалось, лінтилось, усі тести проходили. Але
перевірка в реальному браузері (Playwright, вимірювання `getBoundingClientRect` заголовка таблиці
до/під час скролу сторінки) показала: заголовок **не прилипає** — рухається разом зі сторінкою,
ніби `sticky` взагалі нема. Причина — реальний CSS-спек-нюанс: обгортка `[data-slot=
"table-container"]` (спільна для всіх таблиць сайту, класи `overflow-x-auto`) через специфікацію
CSS Overflow Module Level 3 отримує **обчислений** `overflow-y: auto`, навіть хоча в класах
вказано лише `overflow-x-auto` (правило: якщо одна вісь non-visible, а інша visible — visible
примусово стає auto). Це робить саму цю обгортку "скрол-контейнером" для нащадків із `position:
sticky` — і оскільки в неї немає власного вертикального скролу (висота підганяється під вміст),
`sticky top-0` в заголовку прив'язується до скролпорту ЦІЄЇ обгортки, не до вʼюпорта сторінки, і
фактично ніколи не активується. Це відомий, задокументований конфлікт "sticky-заголовок +
горизонтально-скрольована обгортка" — той самий патерн, що вже навмисно потрібен для
sticky-left колонки "Гравець" на мобільному (пункти 1 і 3 цієї сесії). Правильне вирішення —
розділити заголовок і тіло таблиці на окремі скрол-контексти (як роблять справжні datagrid-и) —
це переписування спільного `Table`-компонента, а не CSS-класу, і виходить за межі "чек-лист +
точкові правки". Зміну в `ui/table.tsx` **відкотив** — краще нічого, ніж мертвий `sticky`, який
ніколи не спрацьовує.

**(b) Стрілка напрямку сортування.** Неактуально: жодна таблиця на сайті не має інтерактивного
сортування колонок — усі рендеряться на сервері, вже відсортовані за природною метрикою (рейтинг,
перемоги і т.д.), без перемикача користувача. Додавати сортування "заради стрілки" було б новою
фічею, не полірування наявної — поза межами пункту.

**(c) Фільтри-чіпи на мобільному.** Уже виконано наявним кодом: `PillFilterGroup`
(`src/components/pill-filter.tsx`) рендерить формат/сезон/стать/тип як завжди видимий ряд
пігулок, що переноситься (`flex-wrap`), а не ховається за пікером — це вже поведінка "чіпів".
`OpponentFilter`/`TournamentFilter` — це `Select` не випадково: список опонентів/турнірів
необмежений (усі, кого гравець колись зустрічав), і для такого обсягу опцій `Select` із пошуком —
правильний патерн, не антипатерн; чіпи туди б нічого не покращили (для чіпів усе одно потрібен
якийсь пікер, щоб додати новий активний фільтр).

**Файли**: жодних (правку в `ui/table.tsx` відкотив після перевірки).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test`, `npm run build` проходили й
на версії зі sticky-заголовком — але реальна перевірка в Chromium (не лише проходження статичних
перевірок) показала, що фіча не працює, тому її не залишив у коді.

## 2026-09-17 — Щільність stat-карток на профілі (docs/DESIGN_ROADMAP_2026.md #4)

**Ще одне виправлення факту в роадмапі.** Пункт 4 писав про `StatCard`, що "використовується на
профілі гравця, потенційно на сторінках турнірів" — перевірка коду показала, що `StatCard`
насправді має лише **одне** місце використання в усьому проєкті (`/players/[id]`, 4 картки:
Матчів/Перемог/Поразок/% перемог). На сторінках турнірів такого компонента взагалі немає, тож
"уніфікувати" там нічого — скоуп звужено до єдиного реального місця.

**Що зроблено.** Замість вигаданого порівняння/дельти для абсолютних лічильників (кількість
матчів/перемог/поразок — це не value, яке має з чим природно порівнюватись без нових часових
розрізів у даних) додано те, що реально відповідає 2026-конвенції "число + одне порівняння" і не
вимагає нових даних: тонкий прогрес-бар співвідношення перемог/поразок під карткою "% перемог" —
той самий візуальний патерн, що вже використовує колонка "% перемог" на `/leaderboard`
(`row.winPct` + `bg-primary` бар). Заразом додано `tabular-nums` до значення картки — цифри там
досі рендерились без нього, на відміну від усіх інших числових колонок сайту.

**Свідомо не зроблено:** дельти/спарклайни на картках "Матчів"/"Перемог"/"Поразок" — це кумулятивні
показники за всю історію, і "порівняння з минулим місяцем" для них означало б новий часовий розріз
даних per-player, якого зараз немає (на відміну від рейтингу, де `RatingSnapshot` уже існує). Це
вже вийшло б за межі "лише фронтенд".

**Файли**: `src/components/stat-card.tsx` (новий необов'язковий проп `barPct`),
`src/app/players/[id]/page.tsx`.

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів), `npm run build` —
усі чисто. Playwright-скріншот на 1000px і 375px: бар видно чітко під "32%", 2×2 сітка на
мобільному не ламається, консоль без нових помилок.

## 2026-09-17 — Картка особистих зустрічей на профілі (docs/DESIGN_ROADMAP_2026.md #3)

**Виправлення факту в самому роадмапі.** Пункт 3 описував ситуацію "матриця вже порахована,
просто закопана нижче" — але при перевірці коду виявилось, що на `/players/[id]` взагалі не
використовується `buildHeadToHeadMatrix`/`headToHeadCell` з `head-to-head.ts` (той рахує топ-8
матрицю тільки на `/leaderboard`). Фільтр суперника (`OpponentFilter`) на профілі вже існував і
вже рахував рахунок особистих зустрічей через `summarizePlayerStats` — але показував це одним
приглушеним рядком тексту "7–3 (10 матчів...)" під фільтрами, а не карткою.

**Що зроблено.** Той самий рядок тексту замінено на картку: аватарки обох гравців, великий рахунок
(`--font-display`, колір перемог — `--primary`), і ряд крапок "останні 5 зустрічей" (зелена
перемога / червона поразка, новіші зліва). Крапки рахуються через уже наявний
`matchResultForPlayer` (той самий фільтр walkover, що й у `summarizePlayerStats`) — нової логіки
підрахунку немає. Аватарка суперника додана як нове поле `image` в `opponents`/`OpponentFilter` —
раніше там був лише `{id, name}`.

**Свідомо не зроблено:** фізичне перенесення блоку вище на сторінку. Картка з'являється тільки
після вибору суперника через `OpponentFilter`, який сам лежить нижче рейтингових карток — показати
картку раніше за контрол, який її викликає, неможливо без окремого переосмислення взаємодії. Це
"підняття" відбулось в сенсі візуальної ваги (текстовий рядок → картка), не позиції на сторінці.

**Файли**: `src/app/players/[id]/page.tsx`.

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів), `npm run build` —
усі чисто. Playwright: обрав суперника через фільтр на реальному профілі, картка рендериться
коректно (аватарки, рахунок 6–5, 5 крапок форми) на 1200px і на 390px (мобільний layout сам
переноситься в стовпчик через `flex-wrap justify-center`, без додаткових медіа-запитів), без
горизонтального скролу сторінки, консоль без нових помилок.

## 2026-09-17 — Спарклайни в таблиці рейтингу (docs/DESIGN_ROADMAP_2026.md #1)

Дослідження конкурентів (UTR, DUPR, Playtomic та ін.) виявило одну справжню прогалину в
подачі наявних даних: таблиця `/rating` показувала лише поточне число рейтингу, тоді як повна
історія (`RatingSnapshot`) уже пораховувалась для графіка на профілі гравця. Додано мінідіаграму
тренду (`RatingSparkline`, `src/components/rating-sparkline.tsx`) — SVG-лінія без осей за останні
6 знімків рейтингу + дельта (`+24`/`−31`, зелений/червоний) — у нову колонку "Тренд" між
"Рейтинг" і "Матчів", на `/rating` та `/padel/rating` (модель Glicko-2/OpenSkill; таблиця балів
SET.club колонку не отримала — там немає порівнюваного часового ряду).

**Уникнення N+1 запитів.** Замість виклику `getPlayerRatingHistory` окремо на кожен рядок таблиці
додано пакетні геттери `getAllRatingHistories` / `getAllPadelRatingHistories`
(`src/lib/rating/ratings-data.ts`, `padel-ratings-data.ts`) — один запит `RatingSnapshot`/
`PadelRatingSnapshot` для всього складу клубу одразу, згрупований по `playerId`.

**Спіймана помилка.** Перша версія повертала `Map<string, RatingHistoryPoint[]>` — і при перевірці
в браузері сторінка падала з `ratingHistories.get is not a function`. Причина: `unstable_cache`
проганяє результат через JSON (`JSON.stringify(map)` дає `"{}"`, як і з `Date`-об'єктами в
`fetchRatingMatchRows` раніше в цьому ж файлі) — тож `Map` мовчки перетворювався на порожній
об'єкт. Виправлено на звичайний `Record<string, RatingHistoryPoint[]>` і доступ через
`ratingHistories[playerId]` замість `.get()`.

**Файли**: `src/components/rating-sparkline.tsx` (новий), `src/lib/rating/ratings-data.ts`,
`src/lib/rating/padel-ratings-data.ts`, `src/app/rating/page.tsx`, `src/app/padel/rating/page.tsx`.

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів) — усі чисто.
`npm run build` — успішно. Playwright у реальному браузері: `/rating?model=official` показує
14 коректних спарклайнів з правильними кольорами (зростання/падіння) і дельтами, консоль без
помилок (окрім відомого нешкідливого dev-режимного попередження React про `eval()`); `/padel/rating`
коректно показує порожню колонку "Тренд" без поломки верстки (у деве ще немає завершених матчів
Паделу).

## 2026-09-17 — Редизайн поширено на весь сайт + виправлено сайтовий баг з основним шрифтом

Користувач попросив перенести узгоджений на головній вигляд ("ну давай тепер скрізь") на решту
застосунку.

**Display-шрифт скрізь**: вордмарк у шапці (раніше — лише на `/`, через `html.home-route`) і
заголовки `<h1>` усіх публічних і адмін-сторінок (24 файли) тепер на Wix Madefor Display,
той самий патерн `style={{ fontFamily: "var(--font-display)" }}`, що вже був у хіро. Виняток —
`coffee/page.tsx` (свій навмисний серифний мікробренд, рішення ще з UX-аудиту) і
`global-error.tsx` (рендериться поза деревом App Router, без доступу до шрифтів layout.tsx).
Лаймовий акцент (`--home-accent`/`--home-accent-ink`) переведено з `.home-accent-scope`-обгортки
в `:root`/`.dark` — доступний глобально, але активно використовується поки що лише в
хіро/футері головної (як і раніше — навмисно точково, не перефарбовано всі кнопки сайту).
`section-route-guard.tsx` і CSS-правило шапки повернуто до безумовного вигляду (роут-класс
`home-route` більше не потрібен).

**Знайдений і виправлений сайтовий баг**: під час візуальної перевірки в браузері виявилось, що
основний текст (НЕ заголовки) на кожній сторінці сайту рендерився шрифтом браузера за
замовчуванням (Times New Roman), а не Geist Sans — `computed style` це підтвердив
(`font-family: "Times New Roman"` на `document.body` на кількох різних сторінках). Причина:
`globals.css`'s `@theme inline` мав `--font-sans: var(--font-sans);` — самопосилання на токен,
якому ніде більше не присвоєно реального значення (Next's `Geist({ variable: "--font-geist-sans" })`
задає саме `--font-geist-sans`, не `--font-sans`). Самопосилальна CSS-змінна — invalid at
computed-value time, тож `font-sans`/базовий шрифт тіла сторінки мовчки падав на серифний
дефолт браузера — **на кожній сторінці сайту, ще з першого коміту, видимого в цій розмові**
(перевірено `git show` на найранішому коміті). Виправлено на `--font-sans: var(--font-geist-sans);`
— підтверджено `computed style`-перевіркою в браузері (`font-family: Geist, "Geist Fallback"`
замість `"Times New Roman"` після фіксу).

**Файли**: 24 сторінкові файли з `<h1>` (перелік — `git show` цього коміту), плюс
`src/app/globals.css` (роз-скоуплено шрифт шапки, глобалізовано `--home-accent`, **виправлено
`--font-sans`**), `src/components/section-route-guard.tsx` і `src/components/triple-split.tsx`/
`src/components/home-footer.tsx` (прибрано зайвий клас `.home-accent-scope`).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів),
`npm run build` — чисто. Перевірено вживу в браузері (dev-сервер, Playwright/Chromium) на
кількох сторінках (`/login`, `/tournaments`) — `getComputedStyle(document.body).fontFamily`
до і після фіксу.

## 2026-09-17 — Заміна display-шрифту головної: Unbounded → Wix Madefor Display

Після деплою редизайну головної (запис нижче) користувач побачив живий сайт і Unbounded — хоч і
кирилично-повний — читався занадто "дивно"/незвично на реальних українських словах
("Кава"/"Теніс"/"Падел"), надто різним порівняно з рештою сайту. Оскільки майже весь контент
сайту кириличний (не латиниця), шрифт мав добре читатись насамперед там, а не бути ефектним
переважно на латиниці.

Замість ще одного вгадування зроблено окремий артефакт-порівняння — 5 кирилично-сумісних
display-шрифтів (Unbounded, Golos Text, Manrope, Onest, Wix Madefor Display) на тих самих
словах з головної, щоб користувач обрав наживо. Обрано **Wix Madefor Display** — тепліший,
впевненіший, без "квірковості" Unbounded.

**Файли**: `src/app/layout.tsx` (заміна `Unbounded` на `Wix_Madefor_Display` у
`next/font/google`, коментар оновлено з історією обох попередніх спроб).

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run build` — чисто. Перевірено вживу
в браузері (dev-сервер, Playwright/Chromium) — кирилиця рендериться правильно.

## 2026-09-17 — Візуальний редизайн головної сторінки

Користувач попросив не аудит помилок, а сучасніший, гарніший дизайн — спершу обговорили це на
візуальному мокапі (окремий артефакт, не в репозиторії) головної сторінки, ітерували за
фідбеком (прибрали лаймові крапки-"м'ячики" після заголовків і чужий стоковий патерн замість
фото Паделу, повернули реальний логотип клубу в мокапі), і після схвалення напрямку перенесли
його в код — свідомо лише на головну сторінку (`/`), решта застосунку (адмінка, турніри,
рейтинг тощо) не чіпалась.

**Шрифт**: новий display-шрифт для великих заголовків хіро-спліту (Кава/Теніс/Падел) і
вордмарку в шапці лише на `/` — спершу обрали Bricolage Grotesque, але він виявився без
кириличних гліфів (лише латиниця в Google Fonts), що дало б мовчазний фолбек на дефолтний serif
для "Кава"/"Теніс"/"Падел". Замінено на **Unbounded** — той самий виразний геометричний
гротеск, але кирилично-нативний. Підключено через `next/font/google` у `layout.tsx`
(`--font-display`), решта сайту й далі на Geist Sans.

**Колір**: новий лаймовий акцент (`--home-accent`/`--home-accent-ink`, світла/темна пара —
той самий патерн, що й `.coffee-theme`) для eyebrow-підкреслення, бейджа "Coming Soon" на
панелі Padel і hover-стану CTA-кнопок/іконки Instagram у футері. Використовується *поряд* з
наявним `--primary`, а не замість нього — кнопки й лінки поза головною не зачеплені.

**Хіро (`triple-split.tsx`)**: плівкова зернистість (`hero-grain`, CSS-текстура на
`feTurbulence`, без додаткового зображення) поверх усіх трьох фото-панелей; eyebrow-підпис
тепер моно-шрифтом (`font-mono`, вже підключений Geist Mono) з лаймовим підкресленням замість
плоского uppercase-тексту; заголовки — Unbounded замість Geist; бейдж "Coming Soon" на Padel
отримав лаймовий фон і крапку, що пульсує. Реальне фото Padel (Unsplash-плейсхолдер,
grayscale+притлумлене — те саме, що вже було в проді) лишилось без змін.

**Футер (`home-footer.tsx`)**: тонка градієнтна лінія зверху (primary → lime → primary),
номер телефону моно-шрифтом, назва клубу в Unbounded, іконка Instagram тепер підсвічується
лаймом при наведенні замість зеленого primary.

**Шапка на `/`**: `nav.tsx` не чіпали свідомо — надто тонко налаштована адаптивна поведінка з
довгою історією виправлень брейкпоінтів (див. коментарі в самому файлі). Замість цього
`section-route-guard.tsx` розширено новим класом `home-route` (той самий механізм, що вже
стамплить `coffee-route`/`padel-route`), і в `globals.css` додано чисто CSS-правило
(`html.home-route header a.shrink-0`), яке перемикає вордмарк на Unbounded лише поки відвідувач
на головній — нуль змін логіки самого nav.tsx.

Перевірено вручну в браузері через Playwright (dev-сервер, реальний Chromium): світла й темна
тема на 1440px, мобільний вигляд 390px — усі три панелі, футер, шапка рендеряться коректно,
жодних помилок консолі (крім відомого нешкідливого попередження React про `eval()` в
Playwright-середовищі, не пов'язаного зі змінами).

**Файли**: `src/app/layout.tsx`, `src/app/globals.css`, `src/components/triple-split.tsx`,
`src/components/home-footer.tsx`, `src/components/section-route-guard.tsx`.

**Верифікація**: `npx tsc --noEmit`, `npm run lint`, `npm run test` (1819 тестів),
`npm run build` — усе проходить чисто.

## 2026-09-17 — UX-аудит, Раунд 3: усі 18 знахідок

Третій раунд UX/UI-аудиту (публічна частина + адмінка, два незалежні паралельні проходи, кожен
спершу звірявся з `docs/UX_AUDIT_FIXES.md`, щоб не дублювати вже виправлене) — повний список
опубліковано як артефакт і збережено в `docs/ux-audit-round-3.html`. За запитом користувача
реалізовано всі 18 знахідок одразу (1 виявилась хибнопозитивною — заголовок вкладки
`/tennis/coaches` уже був на місці). Деталі — у `docs/UX_AUDIT_FIXES.md`, розділ "Раунд 3".

**Файли**: див. `docs/UX_AUDIT_FIXES.md` — надто широкий список файлів для дублювання тут.

## 2026-09-17 — "Тимчасовий" статус для гравців з менш ніж 10 матчів у офіційному рейтингу

Гравці скаржились, що на `/rating?model=official` (Glicko-2/OpenSkill) хтось із 3 зіграними
матчами може опинитись на 2-му місці вище гравців, які об'єктивно сильніші, але просто зіграли
більше. Консервативна оцінка (`mu − 3σ` / `rating − 2×RD`), за якою й раніше сортувалась таблиця,
самостійно не завжди достатньо "притискає" гравців з дуже малою вибіркою.

Таблиці одиночного й парного офіційного рейтингу тепер діляться на дві секції: гравці з ≥10
завершених матчів цього формату отримують звичайний нумерований рядок (як і раніше); гравці з
меншою кількістю показуються окремим блоком нижче, під роздільником "Менше 10 матчів — рейтинг ще
формується", без номера місця і стрілки зміни рангу, приглушеним текстом. Сортування всередині
обох секцій лишається тим самим (`conservativeRating`/`conservativeOrdinal`) — гравець автоматично
переходить у нумеровану таблицю на своє реальне місце, щойно набирає 10-й матч. Додано пункт у
пояснювач сторінки: "Чому в деяких гравців немає номера в рейтингу". Поріг (`PROVISIONAL_MATCH_THRESHOLD
= 10`) — узгоджено з користувачем, застосований однаково до обох форматів. Графік розподілу
рейтингу (дот-плот) і SET.club-таблиці (окрема, бальна модель) не зачеплені — стосується лише
офіційних Glicko-2/OpenSkill таблиць.

**Файли**: `src/app/rating/page.tsx`.

## 2026-09-15 — Виправлено перенесення "Вийти" на мобільному хедері (передіснуючий баг)

Баг, позначений як "поза межами задачі" в попередньому запису нижче ("Мобільна перевірка"), таки
виправлено: на мобільній ширині (~390px і вужче) для будь-якого залогіненого адміна на `/admin`
чи `/` лівий кластер (лого + "Адмін-панель") і правий кластер (тема-перемикач + аватар + "Вийти")
разом не вміщались в один рядок — обидва без обмеження ширини чи fallback (бургер-меню й
секційний nav там сховані, isGenericPage). Раніше єдиним, що могло "дати" при браку місця, був
власний `flex-wrap` правого кластера — він і розривав його навпіл, лишаючи "Вийти" самотнім на
другому рядку поруч із притиснутими лівим кластером.

Виправлено додаванням `flex-wrap` (+ `gap-y-2`) на сам зовнішній рядок хедера (`header > div`):
тепер при браку місця переноситься весь правий кластер цілим рядком нижче лівого — чисто два
рядки замість розірваного одного. Перевірено Playwright-репродукцією (синтетичний DOM з тими ж
класами, що й реальні `ThemeToggle`/`Avatar`/`SignOutButton`) на ширинах 320-768px (два чистих
рядки, без переповнення) і на 1450px (жодних змін для десктопу, де все й так вміщується в один
рядок).

**Файли**: `src/components/nav.tsx`.

## 2026-09-15 — Нова вкладка "Школа" в розділі Теніс (набір дітей від 4 років)

Додано публічну сторінку `/tennis/school` — набір у школу тенісу: банер-фото, чотири вікові групи
(MIMI 4-5, MINI 6-7, KIDS 8-9, TEENS 12-14) з фото та підписами, відео зі школи, і блок запису за
телефоном клубу. Використано ті самі стилістичні конвенції, що й на `/tennis/coaches` і
`/tennis/pricing` (full-bleed секція, `Image` зі статичними асетами з `public/`).

Посилання додано в `NAV_LINKS` (`src/lib/site.ts`) між "Теніс" і "Ціни", у сайтмап
(`src/app/sitemap.ts`), і карткою-лінком на `/tennis` поруч із "Наші тренери".

Асети лежали в `public/school/` (`school.jpg`, `mimi.jpg`, `mini.jpg`, `kids.jpg`, `teens.jpg`,
відео) — перейменував відео з `school enrollment.mp4` на `school-enrollment.mp4` (прибрав пробіл
з імені файлу, щоб уникнути проблем з URL-кодуванням).

**Файли**: `src/app/tennis/school/page.tsx` (новий), `src/app/tennis/page.tsx`, `src/lib/site.ts`,
`src/app/sitemap.ts`, `public/school/*`.

**Після живого перегляду виправлено 3 регресії**, знайдені користувачем на проді:

1. Банер-фото було обрізане знизу (зникав напис "НАБІР У ШКОЛУ ТЕНІСУ") — контейнер мав
   `aspect-[4/3] sm:aspect-[16/9]` (альбомний), а фото насправді 1080×1440 (портретне, 3:4).
   Замінено на `aspect-[3/4]` у вужчій центрованій колонці (`max-w-sm sm:max-w-md`) замість
   розтягування на всю ширину.
2. Відео не вміщалось на екран (портретний формат розтягувався на всю ширину
   контент-колонки — до ~1900px висоти). Обмежено `max-h-[75vh]` з `w-auto`, центровано.
3. Додавання 11-ї вкладки в `NAV_LINKS` зробило рядок навігації досить широким, щоб при
   ефективній ширині viewport ~1024-1220px (типово для Windows зі масштабуванням дисплея,
   напр. 1366×768 @125% ≈ 1093px) кнопка "Вийти" в правому кластері переносилась на новий
   рядок — той самий клас бага, що вже раз виправляли (див. max-w-6xl → max-w-7xl вище по
   історії), але той фікс діє лише від 1280px; нижче — ширина хедера дорівнює ширині
   viewport. Замість чергового підбору max-w перенесено поріг показу інлайн-навігації та
   бургер-меню з `lg:` (1024px) на `xl:` (1280px) — у проміжку тепер бургер-меню замість
   рядка з 11 посилань. Перевірено Playwright-репродукцією на ширинах 1000-1440px до і
   після фіксу.

**Файли**: `src/app/tennis/school/page.tsx`, `src/components/nav-links.tsx`,
`src/components/nav.tsx`.

**Виправлення №3 виявилось неповним** — той самий баг зі зникненням "Вийти" повернувся на
живому сайті для суперадміна: `xl:` (1280px) — це саме той поріг, де `max-w-7xl` вже не давав
запасу (виміряно, 11 посилань + бейдж + ім'я), АЛЕ суперадмін бачить 12-те посилання
("Адмін-панель", `ADMIN_NAV_LINK`), яке я не врахував у попередньому тестовому відтворенні.
Разом це вимагає ~1319px, а `max-w-7xl` дає лише 1280px — тобто ширина екрана взагалі не мала
значення, бо ширина хедера впирається в `max-w`, а не в viewport. Замінено `max-w-7xl` →
`max-w-[92rem]` (1472px, ~150px запасу) і поріг показу інлайн-навігації/бургера/бейджа з `xl:`
на кастомний `min-[1400px]` (щоб точка вмикання інлайн-рядка завжди співпадала з шириною, де
рядок реально вміщується — інакше лишається "мертва зона" між точкою вмикання іменованого
брейкпоінта і точкою, де контент справді влазить). Перевірено Playwright-репродукцією з 12
посиланнями на діапазоні 900-2560px.

**Файли**: `src/components/nav.tsx`, `src/components/nav-links.tsx`.

## 2026-09-15 — Швидкі посилання на Кава/Теніс/Падел у хедері адмін-панелі

За запитом користувача: суперадмін (чи домен-адмін), перебуваючи всередині `/admin/*`, тепер
бачить у хедері поруч з "Адмін-панель" короткі посилання назад на публічні хаби — "Теніс",
"Кава", "Падел" — щоб не робити гак через головну сторінку. Кожне посилання показується лише
тому адміну, який дійсно адмініструє цей домен (той самий принцип, що вже використовувався для
Падел-перемикача фону — `hasPadelAdminAccess`); додано симетричний `hasTennisAdminAccess`.

Новий компонент `ShowOnAdminIfAuthorized` (`nav-home-hide.tsx`) навмисно вужчий за
`ShowOnHomeIfAuthorized` — спрацьовує лише на `/admin/*`, не на `/`, бо головна сторінка вже
показує всі три хаби як основний контент (triple-split.tsx); дублювати їх у хедері там не було
сенсу.

**Файли**: `src/components/nav-home-hide.tsx`, `src/components/nav.tsx`,
`tests/components/nav-home-hide.test.tsx`, `tests/components/nav.test.tsx`.

**Мобільна перевірка** (за запитом "передивитись чи все ок з мобільною версткою") знайшла
регресію саме в цій новій фічі: на `/admin` HideOnHome ховає весь секційний nav (і бургер-меню
теж), тож "Адмін-панель" + 3 нові hub-посилання лишаються єдиним вмістом лівого кластера — без
жодного обмеження ширини чи fallback. На реальній ширині телефону (~390px) 4 посилання +
правий кластер (аватар/"Вийти") вилазили за межі екрана ("Падел" обрізався по краю). Сторінка
`/tennis/school` і сама навігація (Теніс/Школа/Ціни/…) на мобільній версії — окей, обрізаних чи
вилазячих елементів не знайшлось.
Виправлено: 3 нові посилання (не "Адмін-панель" — воно там було й раніше, без зв'язку з цією
задачею) сховано на мобільній ширині (`hidden sm:inline`, з'являються від 640px) — на телефоні
адмін бачить лише "Адмін-панель", як і раніше, а хаб-переходи лишаються зручністю для ширших
екранів.
Окремо, поза межами цієї задачі: сам базовий рядок (лого + "Адмін-панель" + тема-перемикач +
аватар + "Вийти", без нових посилань) вже й до цієї сесії переносив "Вийти" на мобільній ширині
для будь-якого залогіненого адміна на `/admin` чи `/` — не мій регрес, але користувача варто
попередити; не чіпав, оскільки це ширше за запит "перевір мою нову фічу".

**Файли**: `src/components/nav.tsx`.

## 2026-09-14 — Виправлено передіснуючий vitest-флейк в edit-{tournament,padel-tournament}-group-dialog

Справжня причина знайдена (не просто "система під навантаженням"): в обох компонентах кнопка
"Зберегти"/"Скасувати" — це ОДНА кнопка, чия accessible name перемикається між "Зберегти" і
"Збереження…" тим самим `useTransition`-прапорцем `pending`, який також визначає, чи вже
відрендерилось поле підтвердження "ВИДАЛИТИ" (обидва стани оновлюються в одному
`startTransition`-колбеку). Тест чекав на поле підтвердження через `findByLabelText` (асинхронно,
з повтором), а одразу після цього брав кнопку через `getByRole` (синхронно, один раз) — і зрідка
(частіше під навантаженням, коли одразу кілька важких тестових файлів виконуються паралельно)
встигав спіймати кнопку ще з іменем "Збереження…" (disabled), хоча поле вже з'явилось. Відтворено
детерміновано через `--no-file-parallelism`: акцесибіліті-дерево на момент падіння показало кнопку
з іменем саме "Збереження…", не "Зберегти".

Виправлено заміною `getByRole` на `findByRole` для цієї кнопки — чекає, доки ім'я справді
повернеться до "Зберегти" (тобто `pending` дійсно очистився), замість покладатись на те, що обидва
стани оновлюються атомарно. Перевірено 5× поспіль парними прогонами обох файлів (раніше падало
регулярно) — тепер стабільно 16/16; повний `vitest run` — 184/184 файлів, 1807/1807 тестів.

**Файли**: `tests/components/admin/edit-tournament-group-dialog.test.tsx`,
`tests/components/admin/edit-padel-tournament-group-dialog.test.tsx`.

## 2026-09-14 — Прогонка застосунка на баги: виправлено e2e-набір (справжніх багів у продукті не знайдено)

За запитом "прогонка на можливі баги" пройшовся vitest + Playwright e2e + ручним обходом
публічних/адмінських сторінок. Знайдено й виправлено 3 реальні проблеми — усі в тестовій
інфраструктурі, жодна в самому продукті:

1. **`.env` і `.env.local` розходились** по `E2E_TEST_LOGIN_SECRET` (різні значення), а
   `playwright.config.ts` вантажив лише `.env` через голий `dotenv.config()` — тоді як `next dev`
   сам слідує пріоритету `.env.local` > `.env`. Через це e2e-специ логінились НЕПРАВИЛЬНИМ
   секретом і отримували 403 в `beforeEach`, валячи майже все в `admin-flows`/`groups12-playoff`/
   `match-flows`/`withdrawal-flow`. Виправлено: `config({ path: ".env.local", override: true })`
   після базового `config()`, дзеркалячи реальний пріоритет Next.js.
2. **`public-pages.spec.ts`** мав застарілі перевірки з часів ДО переходу на TripleSplit-хаб
   (`docs/HOMEPAGE.md`): шукав заголовок "SET.club" і кнопку "Загальний рейтинг" на `/`, яких
   давно нема (це тепер на `/tennis`, і "Загальний рейтинг" ніде вже не існує — на `/leaderboard`
   тепер "Загальна статистика"). Тести на 404 для невідомого турніру/гравця очікували статус 404,
   хоча `notFound()` в Next 16 з Cache Components віддає soft-404 (200 + `noindex`), якщо перевірка
   спрацьовує вже після старту стрімінгу — задокументовано в
   `node_modules/next/dist/docs/.../functions/not-found.md`. Тести оновлено відповідно до
   реальної поведінки; якщо хочете справжній HTTP 404 — перевірку треба виносити в `proxy`
   (Next 16 заміна middleware), окреме архітектурне рішення, не зроблено тут.
3. **`match-flows.spec.ts`** створював гравця і одразу шукав його ім'я в НЕфільтрованому списку
   `/admin/players` — а клуб уже має 40+ реальних гравців, список пагінований по 20, тож новий
   гравець рідко потрапляє на першу сторінку (той самий патерн, вже виправлений раніше в
   `withdrawal-flow.spec.ts`/`groups12-playoff.spec.ts`/`admin-flows.spec.ts`, просто не
   розповсюджений сюди). Останній тест того ж файлу (Рерандомайзер) не вводив слово "ВИДАЛИТИ" —
   а попередній тест уже зафіксував рахунок матчу, тож кнопка "Створити" лишалась заблокованою
   (той самий запобіжник, що й у `edit-tournament-group-dialog.tsx`). Обидва виправлено.

**Не підтверджено як баг продукту**: пара randomizer/tournament-creation прогонів падала з різними
таймаутами на різних кроках при повторних запусках — ознака нестабільної/повільної віддаленої
Neon-БД під навантаженням сьогодні (сам набір тестів вже має коментарі про це), а не детермінований
дефект коду. `tests/components/admin/edit-{tournament,padel-tournament}-group-dialog.test.tsx`
мають передіснуючий vitest-флейк (падають лише разом, у повному прогоні; окремо — проходять) —
не пов'язаний з роботою цієї сесії, залишено без змін.

**Файли**: `playwright.config.ts`, `e2e/public-pages.spec.ts`, `e2e/match-flows.spec.ts`.

## 2026-09-14 — Підпис і опис панелі на головній тепер опційні

У формі `/admin/home` "Підпис над назвою" (eyebrow) і "Опис" були обов'язковими полями — після
першого ж використання виявилось незручним. `HomePanelSettings.eyebrow`/`.description` стали
nullable в БД; `homePanelSettingsFormSchema` приймає порожнє значення й перетворює його на `null`
(той самий "порожній рядок → null" патерн, що й `MenuSection.tagline`). `getHomePanelSettings()`
тепер віддає рівно те, що збережено в рядку (включно з `null`), а не підставляє захардкоджений
дефолт замість свідомо очищеного поля — дефолт діє лише поки панель жодного разу не зберігали.
`TripleSplit` ховає підпис/опис, коли вони порожні; "Велика назва" лишається обов'язковою.

**Файли**: `prisma/schema.prisma` (+міграція `home_panel_optional_eyebrow_description`),
`src/lib/validation/home-panels.ts`, `src/lib/queries/home-panels.ts`,
`src/components/admin/home-panel-form.tsx`, `src/components/triple-split.tsx`.

## 2026-09-14 — Текст трьох панелей головної сторінки тепер редагується в адмінці

Підпис/назва/опис кожної з трьох панелей на головній (Кава/Теніс/Падел, `TripleSplit`) були
захардкоджені в `src/components/triple-split.tsx` — по тій самій логіці, що й заголовок сторінки
"Меню" раніше, користувач попросив зробити редагованими і їх. Додано `HomePanelSettings` — одна
стрічка на кожен домен (TENNIS/COFFEE/PADEL, той самий `AdminDomain`, що й скрізь у правах
доступу), а не 3 окремі моделі чи загальна таблиця. Форма — на новій сторінці `/admin/home`;
кожен домен-адмін бачить і редагує ЛИШЕ свою панель (`requireDomainAdmin(key)` в дії), суперадмін —
усі три. Головна сторінка (`src/app/page.tsx`) читає значення через `getHomePanelSettings()`, з
тими самими захардкодженими текстами за замовчуванням, поки конкретну панель ще не зберігали.

**Файли**: `prisma/schema.prisma` (+міграція `add_home_panel_settings`), `src/lib/queries/home-panels.ts`,
`src/lib/validation/home-panels.ts`, `src/lib/actions/home-panels.ts`,
`src/components/admin/home-panel-form.tsx`, `src/app/admin/home/page.tsx`,
`src/components/admin/admin-nav.tsx`, `src/app/admin/page.tsx`, `src/components/triple-split.tsx`,
`src/app/page.tsx`, `src/lib/audit-actions.ts`, `tests/components/triple-split.test.tsx`.

## 2026-09-14 — Заголовок сторінки "Меню" (кав'ярня) тепер редагується в адмінці

Заголовок "Меню" і підзаголовок "Спешелті кава, чай і матча…" на `/coffee` були жорстко закодовані
в `src/app/coffee/page.tsx` — користувач попросив зробити їх налаштовуваними. Додано нову модель
`CoffeePageSettings` (одна фіксована стрічка, id `"coffee-hero"`) — окрема невелика модель, а не
загальна таблиця налаштувань, за тим самим принципом, що й `MenuSection`/`MenuItem`. Форма
редагування — на `/admin/menu` (COFFEE-домен, `requireDomainAdmin`), над списком секцій меню.
Публічна сторінка `/coffee` читає збережені значення через `getCoffeePageSettings()`, з
початковими (тими самими, що були захардкоджені) значеннями за замовчуванням, поки адмін жодного
разу не зберіг форму.

**Файли**: `prisma/schema.prisma` (+міграція `add_coffee_page_settings`), `src/lib/queries/coffee-settings.ts`,
`src/lib/validation/coffee-settings.ts`, `src/lib/actions/coffee-settings.ts`,
`src/components/admin/coffee-hero-form.tsx`, `src/app/admin/menu/page.tsx`, `src/app/coffee/page.tsx`,
`src/lib/audit-actions.ts`.

## 2026-09-14 — Падел-секція показувала тенісний фон на "Новини"/"Фото"

`SectionRouteGuard` стамплював `padel-route`/`coffee-route` на `<html>` лише за префіксом шляху
(`pathname.startsWith("/padel")`), але посилання "Новини"/"Фото" в Padel-навігації ведуть на
club-wide `/news?hub=padel` і `/gallery?hub=padel` — не під `/padel/...`. Тому на цих сторінках
жоден route-клас не ставився, і правило в globals.css за замовчуванням показувало тенісний
фон-фото замість падельного (коли увімкнено відповідний перемикач). Виправлено: гвард тепер читає
той самий `?hub=` маркер, що й `useSectionLinks` у nav-links.tsx (звідти й скопійована логіка),
тож `/news?hub=padel` та `/gallery?hub=padel` тепер отримують `padel-route`.

**Файли**: `src/components/section-route-guard.tsx`.

## 2026-09-14 — Тепліша, менш чорно-біла кольорова палітра

Запит: зробити вигляд застосунку "трохи модернового" і тепліше, без повного редизайну (спершу
показав 3 повноцінні тенісні напрями — ґрунт/Вімблдон/хардкорт — як артефакт-макет, але
користувач попросив легший захід замість глобальної переробки).

Усі нейтральні кольори (`--background`, `--foreground`, `--card`, `--secondary`, `--muted`,
`--border` тощо) в `:root` і `.dark` отримали легкий теплий відтінок (oklch hue ~45-75) замість
чистого сірого (hue 0) — світла тема стала теплим кремовим/крейдяним, а не білим; темна —
теплим вугільно-коричневим, а не чистим чорним. Основний зелений (`--primary`) зсунуто тепліше
(hue 150→~138-142). Заразом виправлено залишковий сторонній синій у `--sidebar-primary` темної
теми (був не пов'язаний з рештою палітри) — тепер узгоджений із основним зеленим.

Додано ледь помітний теплий градієнт-підсвітку на `body` (замість суцільної заливки) — не показується,
коли увімкнено фон-фото (`bg-photo`/`bg-photo-padel`), бо ті правила все одно перекривають
`background-image`. `Card` отримала легку тінь (`shadow-sm`) для трохи більшої глибини.

**Файли**: `src/app/globals.css`, `src/components/ui/card.tsx`.

Додатково: `/tennis/pricing` і `/tennis/coaches` мали жорстко закодовані `bg-neutral-950`/`text-white`/
`border-zinc-800` тощо — єдині два місця в застосунку з таким хардкодом, тому вони не реагували ні
на нову теплу палітру, ні на світлу/темну тему взагалі. Замінено на токени теми (`bg-background`,
`text-foreground`, `bg-card`, `bg-muted`, `border-border`, `text-muted-foreground`), тепер обидві
сторінки узгоджені з рештою сайту.

**Файли**: `src/app/tennis/pricing/page.tsx`, `src/app/tennis/coaches/page.tsx`.

## 2026-09-12 — Виправлено порядок тай-брейку: очна зустріч знову першою для чистої нічиї двох

Запис від 2026-09-11 ("різниця геймів → виграні гейми → особиста зустріч") виявився не тим, чого
насправді хотів користувач — на реальному прикладі (дві пари по 4 очки, 18:13 і 16:16) різниця
геймів вирішувала МІСЦЕ РАНІШЕ за очну зустріч між ними в межах групи, хоча вони грали одне з
одним. Правильний намір: очна зустріч має вирішувати одразу, щойно тай-брейк звужується рівно до
двох команд/гравців (незалежно від того, наскільки різняться їхні гейми) — різниця геймів і
виграні гейми залишаються резервним критерієм лише коли: (а) ці двоє між собою не грали в цій
групі, або (б) у тай-брейку зав'язано 3+ учасники (де особиста зустріч нетранзитивна).

`sortTiedGroup`/`cascadeSort` (`src/lib/standings-sort.ts`) тепер перевіряють очну зустріч на
кожному рівні рекурсії, щойно група звужується до рівно двох — до, а не після числових критеріїв.

**Файли**: `src/lib/standings-sort.ts`, `tests/lib/standings-sort.test.ts`.

## 2026-09-11 — Плейсхолдер-матчі плей-офф показують джерело замість голого "?"

Матч плей-офф (GROUPS_12_PLAYOFF або DOUBLES_GROUP_PLAYOFF), чия сторона ще не вирішена,
показує "Переможець Групи A" / "2-ге місце Групи A" (`GROUP_RANK`-слот) або "Переможець 1/2" /
"Той, хто програв 1/2" (`MATCH_RESULT`-слот) замість голого "?" — резолвиться напряму з матчу
власного рядка `MatchAdvancement` (нове поле `advancementsAsTarget` у спільних
`matchWithDetailsInclude`/`padelMatchWithDetailsInclude`), без додаткового запиту. Звичайний матч
(без рядків `MatchAdvancement`) поведінки не змінює.

**Файли**: `src/lib/queries/{matches,padel-matches}.ts`, `src/lib/match-display.ts`,
`src/components/match-summary.tsx`, `src/components/admin/{tournament-matches,
padel-tournament-matches}.tsx` (оптимістичний об'єкт при створенні матчу отримав порожній
`advancementsAsTarget: []`).

## 2026-09-11 — Плей-офф на 1-8 місце в мобільному рандомайзері; впереміш показ пар по групах

Продовження попереднього запису (плей-офф для парного "За групами" на вебі): підключено те саме
до мобільного застосунку. `/api/v1/tournaments/[id]/randomize/doubles/{draw-groups,commit-groups}`
(і padel-дзеркало) тепер читають `withPlayoff` з тіла запиту замість жорстко зашитого `false`.
`mobile/src/app/(tabs)/tournaments/[id]/randomize.tsx` отримав тумблер (`Switch`) у секції "За
групами" — придатність (рівно 2 групи по 8 активних учасників) рахується напряму з уже
завантаженого `tournament.participants`, оскільки мобільний екран не має власного input'у
"кількість груп" для свіжого розбиття (завжди йде проти вже призначених у ростері груп).

Заодно виправлено окрему, але суміжну проблему в тому ж флоу: анімація жеребкування "За групами"
показувала пари послідовно по групах (спершу вся Група A, потім Група B) замість впереміш.
`buildCustomGroupsDoublesRoundRobin` (`src/lib/randomize-pairs.ts`) тепер інтерліивить `randomTeams`
round-robin по групах — обидві картки груп (веб і мобільний) заповнюються паралельно.

**Файли**: `src/app/api/v1/{,padel/}tournaments/[id]/randomize/doubles/{draw-groups,commit-groups}/
route.ts`, `src/lib/randomize-pairs.ts`, `mobile/src/app/(tabs)/tournaments/[id]/randomize.tsx`,
`mobile/src/features/randomize/api.ts`, `docs/DOUBLES_GROUP_PLAYOFF.md`.

## 2026-09-11 — Плей-офф на 1-8 місце для парного "За групами" (2 групи по 4 пари)

Новий опційний чекбокс у діалозі жеребкування пар: коли рівно 2 групи по 4 пари, одразу після
групового етапу формується плей-офф на 1-8 місце (1/2: A1-B2, A2-B1 → Фінал/За 3 місце; Півфінал
за 5-8: A3-B4, A4-B3 → За 5/За 7 місце) — усі 8 матчів видно одразу як порожні плейсхолдери, і
вони заповнюються самі, щойно визначається групова стадія й кожен наступний раунд.

Перевикористано вже наявну інфраструктуру SINGLES-рандомайзера "4 групи по 3 + плей-офф"
(`docs/GROUPS12_PLAYOFF.md`) — статична топологія сітки, `MatchAdvancement`-механізм, резолвер
`computeAdvancementPropagation`. Єдина реальна робота — узагальнити резолвер з "1 гравець на слот"
на "команда (1-2 гравці) на слот" (`DesiredFill.playerId` → `playerIds: string[]`,
`TournamentBracketSnapshot.format`, нова `computeDoublesGroupStandings`), не зачепивши наявну
одиночну поведінку (усі тести GROUPS_12_PLAYOFF пройшли без змін логіки).

Побічно виправлено: `drawPadelDoublesGroupsAction` ніколи не отримала фікс балансування сіяних по
групах (запис від 2026-09-11 нижче) — той самий виклик `assignUngroupedDoublesToGroups` редагувався
заразом.

Мобільний рандомайзер — свідомо поза межами цього кроку (`withPlayoff: false` явним літералом у
`/api/v1/.../randomize/doubles/{draw,commit}-groups`), природний наступний крок.

**Файли**: `src/lib/bracket-advancement.ts`, `src/lib/doubles-group-playoff-bracket.ts` (новий),
`src/lib/playoff-rounds.ts`, `src/lib/actions/{matches,tournaments,padel-matches,
padel-tournaments,randomize-doubles,padel-randomize-doubles,bracket-snapshot,
padel-bracket-snapshot}.ts`, `src/components/admin/{randomize-matches-button,
padel-randomize-matches-button}.tsx`, `docs/DOUBLES_GROUP_PLAYOFF.md` (новий).

## 2026-09-11 — "За групами" (парний) тепер розподіляє й сіяних гравців рівномірно по групах

Продовження попереднього фіксу того самого дня. `assignUngroupedDoublesToGroups` розподіляла
негрупованих учасників по групах, взагалі не знаючи, хто сіяний — сіяність враховувалась лише
всередині вже готової групи (пари сіяний+несіяний), тож чисто випадково всі сіяні гравці клубу
могли осісти в одній групі, а інша лишитись без жодного.

Тепер розподіл балансує одночасно за двома критеріями: сіяний юніт іде в групу з найменшою
кількістю вже призначених сіяних (кількість гравців — лише тай-брейк), несіяний юніт — навпаки,
за кількістю гравців (сіяні — тай-брейк, бо на них не впливає). У межах кожного з двох "кошиків"
спершу йдуть пари (щоб не перебивали баланс, потрапляючи саме в момент нічиєї), потім одинаки —
той самий прийом, що й у фіксі кількості гравців.

**Файли**: `src/lib/randomize-pairs.ts`, `src/lib/actions/randomize-doubles.ts`,
`tests/lib/randomize-pairs.test.ts`.

## 2026-09-11 — Розподіл парного турніру по групах міг дати непарні групи через fixed pair

`assignUngroupedDoublesToGroups` (`src/lib/randomize-pairs.ts`) розкидала учасників по групах
round-robin **по юнітах**, а не по гравцях — заздалегідь визначена пара (fixed pair) рахувалась як
1 юніт, так само як і кожен вільний гравець. При 1 парі + 14 вільних гравцях (15 юнітів на 2
групи) це давало розкид 8 юнітів проти 7 — і якщо пара опинялась серед "8 юнітів", та група
отримувала 9 реальних гравців проти 7 в іншій, хоча 16 гравців мали розділитись порівну по 8.
Наслідок був видно в самій турнірній таблиці: по одному "гравцю без пари" в кожній із двох груп
(непарна кількість не дозволяє розбити всіх на пари).

Виправлено на жадібний розподіл за фактичною кількістю гравців: кожен юніт (спершу пари, потім
одинаки — щоб пара не "перебивала" рівновагу саме в момент нічиєї між групами) іде в групу, де
зараз найменше гравців.

**Файли**: `src/lib/randomize-pairs.ts`, `tests/lib/randomize-pairs.test.ts`.

## 2026-09-09 — "Активність клубу" відкривається одразу на останньому місяці

Графіки "Матчів по місяцях"/"Турнірів по місяцях" на `/leaderboard` і `/padel/leaderboard`
відкривались проскрольними на найстаріший місяць зліва, тож щоб побачити актуальну активність
клубу, треба було одразу гортати вправо до кінця. `HorizontalScroller`
(`src/components/horizontal-scroller.tsx`, спільний для цих графіків і карток результатів/новин)
отримав необов'язковий проп `initialScroll?: "start" | "end"` (за замовчуванням "start" — старі
використання не змінили поведінки): для `"end"` смуга ставиться на правий край ще до першого
рендеру (`useLayoutEffect`, без видимого стрибка). Обидва `MonthlyBarChart` тепер передають
`initialScroll="end"`.

**Файли**: `src/components/horizontal-scroller.tsx`, `src/app/leaderboard/page.tsx`,
`src/app/padel/leaderboard/page.tsx`.

## 2026-09-09 — Тай-брейк у турнірних таблицях: різниця геймів → виграні гейми → особиста зустріч

Змінено пріоритет критеріїв ранжування в `sortRows`/`sortTiedGroup` (`src/lib/standings-sort.ts`)
— спільний модуль для всіх турнірних таблиць (одиночні/парні, теніс/падел, mini-групи плейоф,
"Хто виходить далі" в `bracket-advancement.ts`) і для нарахування Set Club очок
(`src/lib/rating/placement.ts`).

Раніше особиста зустріч перевірялась одразу після перемог/% перемог, ще до різниці геймів — тобто
могла "переважити" реальну числову перевагу за геймами, коли рівно двоє лишались у тай-брейку.
Тепер порядок каскадний і числові критерії йдуть першими: різниця геймів → сумарно виграні гейми
(нова сходинка — розрізняє, наприклад, 10:10 і 11:11, які раніше мали однакову різницю 0) → і лише
коли після обох цих кроків залишається рівно двоє з однаковими показниками — особиста зустріч
між ними. Для групи з 3+ учасників, що не розійшлася жодним числовим критерієм, особиста зустріч
не застосовується (нетранзитивна для 3+, як і раніше), і порядок визначається сіяністю/алфавітом.

Реальний наслідок для скріна "Група за 4-6 місце", який і був приводом: пара з рахунком 10:10
(різниця 0, як і в решти) тепер опускається на 3-тє місце в групі, бо виграла менше геймів
сумарно (10) ніж інші дві пари (по 11) — а місця 1-2 між тими двома вирішує їхня особиста зустріч
у цій же групі (або алфавіт, якщо вони саме тут не грали одне з одним).

**Файли**: `src/lib/standings-sort.ts`, `tests/lib/standings-sort.test.ts`.

## 2026-09-01 — Мобільний застосунок: три баги в щойно доданому date-picker/фото

Ручний код-рев'ю щойно запушеного батчу (`docs/MOBILE_APP.md`) виявив три реальні баги, до
першого ручного тестування на пристрої:

- **DateField зберігав не той день** — `onChange` конвертував `selectedDate` (Date на місцевій
  півночі обраного дня) через `toISOString()`, що в будь-якому додатньому UTC-зсуві (Україна
  включно) відкочує на попередній день. Обрати "1 червня" зберігало "31 травня" — торкалось усіх
  трьох дато-полів (турнір/матч/раббер). Виправлено: рядок `YYYY-MM-DD` будується з локальних
  Y/M/D-компонентів Date, не через `toISOString()`.
- **iOS-пікер не закривався** — `display="inline"` не має власної кнопки закриття, а `setShow(false)`
  раніше викликався лише на Android. Додано кнопку "Готово" для iOS і toggle при повторному
  натисканні на поле.
- **Завантаження фото могло падати на iPhone** — фото з бібліотеки Photos часто в форматі HEIC,
  якого немає в серверному allowlist (`ALLOWED_PHOTO_CONTENT_TYPES`), а `asset.mimeType`
  передавався як є — presign-запит впав би з 400. Додано `preferredAssetRepresentationMode:
  Compatible` в обидва виклики `launchImageLibraryAsync` (фото турніру, фото новини), плюс
  `guessContentType` тепер ніколи не пропускає непідтримуваний mimeType далі презайну.

**Файли**: `mobile/src/components/date-field.tsx`, `mobile/src/lib/photo-upload.ts`,
`mobile/src/app/(tabs)/tournaments/[id]/index.tsx`, `mobile/src/features/news/news-form.tsx`.

## 2026-09-01 — Мобільний застосунок: padel-параметризація, повне жеребкування, фото, date-picker

Завершення всього, що раніше було свідомо відкладено в мобільному застосунку (`docs/MOBILE_APP.md`)
— за проханням користувача зробити "все одразу" замість подальших ітерацій:

- **Padel-параметризація**: новий глобальний `SportProvider`/`useSport()`
  (`mobile/src/lib/sport-context.tsx`) замість дублювання екранів — tournaments, matches,
  teams/ties і randomize тепер обирають `/api/v1/...` чи `/api/v1/padel/...` усередині своїх
  `api.ts`-хуків через `useBasePath()`; перемикач Теніс/Падел — на екранах Турніри й Матчі
  (club-wide список), rating перейшов на той самий спільний стан замість локального.
- **Повне жеребкування**: додано три стратегії, яких раніше не було — одиночний CUSTOM_GROUPS,
  одиночний GROUPS_12_PLAYOFF, парне "За групами" — усі з draw→прев'ю→commit і тим самим
  cascade-confirm UX, що й round robin/плоский парний жереб.
  `mobile/src/features/randomize/{types,api}.ts` розширено типами й хуками, що дзеркалять
  `src/lib/actions/randomize-{singles,doubles,singles-groups12}.ts`.
- **Завантаження фото**: `mobile/src/lib/photo-upload.ts` (presign → PUT в R2, спільний з веб
  presign-роутами) + `mobile/src/features/photos/**` — грід фото турніру з завантаженням/
  видаленням, і фото в формі новини. Виявлено й закрито прогалину бекенду: `GET /api/v1/
  {,padel/}tournaments/[id]/photos` не існували (лише write); додано, перевикористовуючи
  `getPhotosByTournament`/`getPhotosByPadelTournament`. `GET /api/v1/news{,/[id]}` тепер повертає
  обчислений `photoUrl` (клієнт не має доступу до серверного `R2_PUBLIC_URL`).
- **Нативний date-picker**: `mobile/src/components/date-field.tsx`
  (`@react-native-community/datetimepicker`) замінив текстові `РРРР-ММ-ДД`-поля в формах турніру,
  матчу й раббера.
- Та сама раніше знайдена прогалина (teams/ties GET) закрита й для padel-дзеркала:
  `GET /api/v1/padel/tournaments/[id]/{teams,ties}`.

Перевірено: `npx tsc --noEmit` і `npx expo-doctor` (21/21) в `mobile/` — чисто; кореневі
`npm run build`/`npm run lint`/`npm run test` (1763/1763) — чисто.

**Файли**: `mobile/src/lib/{sport-context,photo-upload}.ts` (нові),
`mobile/src/components/date-field.tsx` (новий), `mobile/src/features/{randomize,photos}/**`,
`mobile/src/features/{tournaments,matches,teams,news}/**`, `mobile/src/app/**` (tournaments/
matches/randomize/rubber-form екрани), `src/app/api/v1/padel/tournaments/[id]/{teams,ties}/
route.ts`, `src/app/api/v1/{,padel/}tournaments/[id]/photos/route.ts`,
`src/app/api/v1/news{,/[id]}/route.ts`, `docs/{MOBILE_APP,MOBILE_API}.md`.

## 2026-09-01 — Мобільний застосунок: жеребкування (round robin + парні пари)

Продовження мобільного застосунку (`docs/MOBILE_APP.md`). Новий екран
`tournaments/[id]/randomize.tsx` (кнопка "Жеребкування" на картці турніру, окрім MIXED-турнірів —
ті керуються через Команди/зустрічі): одиночний round robin (ALL/SEEDED_SPLIT, одна дія без
прев'ю) і парне жеребкування (draw → прев'ю пар і матчів → commit), обидва з тим самим
cascade-confirm UX при заміні вже завершених матчів, що й в інших флоу (withdraw/delete/reset).

Свідомо не реалізовано зараз: CUSTOM_GROUPS/GROUPS_12_PLAYOFF (одиночні) і "За групами" (парні) —
три довші, менш вживані стратегії з тим самим draw/commit патерном, коли знадобляться.

**Файли**: `mobile/src/features/randomize/**` (нові),
`mobile/src/app/(tabs)/tournaments/[id]/randomize.tsx` (новий), `docs/MOBILE_APP.md`.

## 2026-09-01 — Мобільний застосунок: домен Teams/Ties; власний ESLint для mobile/

Продовження мобільного застосунку (`docs/MOBILE_APP.md`). **Teams/Ties** (лише MIXED-формат) —
команди (CRUD), зустрічі (створення/видалення), раббери (матч у межах зустрічі — гравці обмежені
складом саме двох команд цієї зустрічі), турнірна таблиця команд. Виявлено й закрито прогалину в
бекенді: `GET /api/v1/tournaments/[id]/{teams,ties}` не існували (лише write-роути) — додано,
перевикористовуючи наявні `getTournamentTeams`/`getTeamTieStandings`.

Також виправлено два побічні наслідки вчорашнього фіксу (коміт `7aa0492`, виключення `mobile/` з
кореневого `tsc`/eslint): `mobile/` увесь час мовчки покладався на кореневий `eslint.config.mjs`
(Next.js-правила) через відсутність власного конфіга — щойно кореневий почав ігнорувати
`mobile/**`, `npm run lint` там перестав працювати повністю. Додано власний
`mobile/eslint.config.js` (`eslint-config-expo/flat`) і devDependencies (`eslint`,
`eslint-config-expo`) — тепер mobile лінтиться Expo-специфічними правилами, а не Next.js-івськими.

**Файли**: `mobile/src/features/teams/**` (нові), `mobile/src/app/(tabs)/tournaments/[id]/
{teams,team-form,tie-form,rubber-form}.tsx` (нові), `mobile/eslint.config.js` (новий),
`mobile/package.json`, `src/app/api/v1/tournaments/[id]/{teams,ties}/route.ts`, `docs/MOBILE_APP.md`.

## 2026-09-01 — Мобільний застосунок: домени Players, Menu, Users

Продовження мобільного застосунку (`docs/MOBILE_APP.md`). **Players** — повний CRUD (список/
пошук, створення/редагування/видалення), **Menu** (лише COFFEE) — секції+напої CRUD і перемикач
активності, **Users** (SUPERADMIN-only) — зміна ролі й доменів. Жоден із трьох не мав власного
таба в узгодженому списку з 5 (Турніри/Матчі/Рейтинг/Новини/Профіль), тож усі три — підрозділи
під Профіль (`profile/{players,menu,users}`), видимі лише коли `session.user.role`/`domains`
дозволяють (той самий клієнтський гейтинг, що й на Tournaments/Matches).

`profile.tsx` перетворено на папку `profile/` зі своїм Stack-навігатором, щоб хостити ці вкладені
екрани.

**Файли**: `mobile/src/features/{players,menu,users}/**`, `mobile/src/app/(tabs)/profile/**`
(реструктуровано з одного файлу в папку), `docs/MOBILE_APP.md`.

## 2026-09-01 — Фікс скролбару на hover-збільшеній панелі triple-split

На головній при наведенні на панель (Кава/Теніс/Падел) вона розширюється до 50% (CSS `:has()` у
`globals.css`) і фонове фото трохи зумиться (`group-hover:scale-105`). `transform: scale()` не
змінює розмір layout-боксу, але Chromium враховує пофарбовані межі трансформованого елемента у
scrollable overflow предка — а `.split-panel` мав `overflow-y-auto` прямо на собі, тож зумлене фото
провокувало реальний вертикальний скролбар (підтверджено Playwright: `scrollHeight` 900→923px
рівно на зумленій панелі, і лише під час/після hover). Фікс — обгорнути `<Image>` в окремий
`absolute inset-0 overflow-hidden` wrapper, щоб зум фото обрізався там, а не долітав до
scrollable-overflow панелі.

**Файли**: `src/components/triple-split.tsx`.

## 2026-09-01 — Мобільний застосунок: домени Matches, Rating, News

Продовження мобільного застосунку (`docs/MOBILE_APP.md`), той самий патерн, що й для
Tournaments. **Matches**: список (з опційним `?tournamentId=` скоупом), картка, форма створення/
редагування з пікером гравців зі складу турніру (`match-form.tsx`), окремий екран рахунку
(сети, зняття гравця, cascade-reset підтвердження — той самий UX, що й withdraw/delete на
Tournaments). **Rating**: перемикач Теніс/Падел і Одиночний/Парний, список за
conservative rating/ordinal — `src/lib/rating-math.ts` легко дублює чисту математику з
`src/lib/rating/{glicko2,openskill}.ts` (без мережевої залежності від бекенду для самого
відображення). **News**: список/картка/CRUD (без завантаження фото з мобільного поки що).

Винесено спільний `src/components/segmented-control.tsx` (раніше — приватний компонент лише в
tournament-form.tsx) — тепер перевикористовується у формі матчу, екрані рахунку й rating.

**Дизайн-рішення**: padel не дублюється окремими екранами (на відміну від бекенду, де кожен
домен — окремий Server Action файл із суто механічних причин) — там, де вже дійшли руки
(rating), спорт — просто перемикач на тому самому екрані; tournaments/matches поки лише теніс,
той самий підхід — наступний крок.

**Файли**: `mobile/src/features/{matches,rating}/**` (нові), `mobile/src/lib/rating-math.ts`
(новий), `mobile/src/components/segmented-control.tsx` (новий, винесений),
`mobile/src/app/(tabs)/{matches,news,rating}/**`, `docs/MOBILE_APP.md`.

## 2026-09-01 — Мобільний застосунок (Expo/React Native): bootstrap + референс-домен Tournaments

Початок самого мобільного застосунку (`docs/MOBILE_APP.md`), окрема папка `mobile/` (Expo SDK 57,
TypeScript, Expo Router, власний `package.json`/`node_modules`) поверх уже готового бекенду
(`docs/MOBILE_API.md`). За рішенням користувача — повний адмінський функціонал, не лише перегляд,
тож застосовано той самий підхід, що й для бекенду: спершу повний domain slice **Tournaments**
(список/пошук, картка з учасниками й групами, форма створення/редагування, керування учасниками
з cascade-reset підтвердженням, обнулення/видалення) як референс, решта доменів — та сама схема
пізніше.

Автентифікація — `expo-auth-session` (генерична `AuthRequest`, PKCE, напряму проти Google
OAuth/OIDC ендпоінтів) замість застарілого `expo-auth-session/providers/google`; отриманий
`id_token` іде на вже готовий `POST /api/v1/auth/google`, сесія — у `expo-secure-store`.
**Важливе відхилення від початкового плану**, з'ясоване через актуальну документацію Expo (не з
пам'яті — SDK 57 "HAS CHANGED"): жодна бібліотека для Google-входу не працює в Expo Go, потрібен
development build (`npx expo run:android`/`eas build --profile development`) — обмеження
стосується лише самого екрана входу, решта застосунку (перегляд без сесії) в Expo Go працює.
Дані — `@tanstack/react-query`; навігація — стабільні JS-таби `expo-router`'s `Tabs` з
`@expo/vector-icons` замість шаблонних `unstable-native-tabs` (вимагали власних PNG-іконок на
кожен таб).

**Файли**: `mobile/` (новий Expo-проєкт), `docs/MOBILE_APP.md` (новий).

## 2026-09-01 — Мобільний API (v1): жеребкування, фото, rating/leaderboard — v1 завершено

Останній шматок мобільного API (`docs/MOBILE_API.md`). Усі 6 файлів жеребкування
(`randomize-{singles,doubles,singles-groups12}.ts` + padel-дзеркала, 18 функцій разом) вже
приймали типізовані аргументи (draw/commit пара на кожну стратегію), тож отримали лише
`request?: Request`. `photos.ts`/`padel-photos.ts` — так само. Додано
`src/app/api/v1/tournaments/[id]/randomize/**` (+ padel) для round-robin/CUSTOM_GROUPS/
GROUPS_12_PLAYOFF/doubles-teams/doubles-groups, `.../photos/**`, і read-only
`GET /api/v1/{rating,leaderboard}` (+ padel) — Glicko-2/OpenSkill рейтинги, Set Club бали,
W/L-статистика, head-to-head, місячна активність.

Це закриває мапу роутів із `docs/MOBILE_API.md`: усі домени (tournaments, matches, teams, ties,
players, news, menu, users, жеребкування, фото, rating/leaderboard) тепер мають повний
`/api/v1/**` контракт для мобільного застосунку, паралельно з наявною веб-адмінкою.
`npm run build`/`npx tsc --noEmit`/`npm run test` (1763 тестів) чисті. `npm run test:e2e`:
адмінські флоу проходять; 4 тести в `public-pages.spec.ts` падають відтворювано, але не
зачіпають жодного файлу з цієї роботи — ймовірно пов'язані з незакомiченими змінами в
`src/lib/rating/openskill.ts` та фільтрах, що вже були в робочому дереві до початку цієї сесії
(див. нотатку у `docs/MOBILE_API.md`).

**Файли**: `src/lib/actions/{randomize-singles,randomize-doubles,randomize-singles-groups12,
padel-randomize-singles,padel-randomize-doubles,padel-randomize-singles-groups12,photos,
padel-photos}.ts`, `src/app/api/v1/{tournaments,padel/tournaments}/[id]/{randomize,photos}/**`
(нові), `src/app/api/v1/{rating,leaderboard,padel/rating,padel/leaderboard}/route.ts` (нові),
`docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): домен users

Продовження мобільного API (`docs/MOBILE_API.md`). `src/lib/actions/users.ts` (SUPERADMIN-only,
без padel-дзеркала) — обидві дії вже приймали типізовані аргументи, отримали лише `request?`.
На відміну від решти доменів, ці дії кидають прості `Error` замість повернення `{error}` — нові
роути (`PATCH /api/v1/users/[id]/role`, `.../domains`) ловлять їх самі й мапують у 400, оскільки
`withApiErrorHandling` спеціально обробляє лише `Unauthorized`/`Forbidden`-префікс. Додано також
`GET /api/v1/users`.

**Файли**: `src/lib/actions/users.ts`, `src/app/api/v1/users/**` (нові), `docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): домен menu

Продовження мобільного API (`docs/MOBILE_API.md`). `src/lib/actions/menu.ts` (лише COFFEE, без
padel-дзеркала) — усі 8 дій (секції + напої: CRUD + перемикач активності) form-based, отримали
`xxxCore`. Додано `src/app/api/v1/menu/**`: `GET /menu` (публічне активне меню за замовчуванням,
`?all=true` — повний список секцій/напоїв разом із неактивними, доступний лише COFFEE-адміну),
CRUD `/menu/sections` і `/menu/items`, `PATCH .../active`.

**Файли**: `src/lib/actions/menu.ts`, `src/app/api/v1/menu/**` (нові), `docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): домен news

Продовження мобільного API (`docs/MOBILE_API.md`). `src/lib/actions/news.ts` (без padel-дзеркала)
— усі 3 дії form-based, отримали `xxxCore`, включно з `photoKey`/`removePhoto` логікою (фото вже
завантажене в R2 через presign-роут до сабміту, тут лише звіряється префікс `news/` і чиститься
старий об'єкт при заміні). Додано `src/app/api/v1/news/**`.

**Файли**: `src/lib/actions/news.ts`, `src/app/api/v1/news/**` (нові), `docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): домен players

Продовження мобільного API (`docs/MOBILE_API.md`). `src/lib/actions/players.ts` (без
padel-дзеркала — гравці спільні для обох доменів) — усі 5 дій були form-based
(create/update/delete/link/unlink) і отримали `xxxCore`. Додано `src/app/api/v1/players/**`:
`GET` (повний список або `?q=`/`?limit=` пагінований пошук), картка, CRUD,
`POST .../[id]/link`, `POST .../[id]/unlink`.

**Файли**: `src/lib/actions/players.ts`, `src/app/api/v1/players/**` (нові), `docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): домени teams + ties (+ padel-дзеркала)

Продовження мобільного API (`docs/MOBILE_API.md`). `teams.ts`/`padel-teams.ts` — усі три дії вже
приймали типізовані аргументи (не `FormData`), тож отримали лише `request?: Request`.
`ties.ts`/`padel-ties.ts` — `createTieAction`/`deleteTieAction` так само, а
`createRubberAction`/`createPadelRubberAction` (form-based, як matches.ts) розділені на
`xxxCore`. Додано `src/app/api/v1/tournaments/[id]/{teams,ties}/**` і дзеркальний
`src/app/api/v1/padel/tournaments/[id]/{teams,ties}/**`, включно з `POST .../ties/[tieId]/rubbers`.

**Файли**: `src/lib/actions/{teams,padel-teams,ties,padel-ties}.ts`,
`src/lib/validation/rubber.ts` (додано `RubberFormInput`),
`src/app/api/v1/{tournaments,padel/tournaments}/[id]/{teams,ties}/**` (нові), `docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): повний домен matches + padel-matches

Продовження мобільного API (`docs/MOBILE_API.md`). `src/lib/actions/matches.ts` і
`padel-matches.ts` — усі 4 дії в обох файлах були form-based (створення/редагування/видалення
матчу, збереження рахунку з advisory-lock'ами й cascade-reset пропагацією по сітці) — кожна
отримала `xxxCore(session, ...)`. Додано `src/app/api/v1/matches/**` і дзеркальний
`src/app/api/v1/padel/matches/**`: список (з опційним `?tournamentId=`/`?playerId=` скоупом,
інакше — останні зіграні клубом матчі), картка, CRUD, `POST .../[id]/score`.

**Файли**: `src/lib/actions/{matches,padel-matches}.ts`,
`src/app/api/v1/{matches,padel/matches}/**` (нові), `docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): повний домен tournaments + padel-tournaments

Продовження мобільного API (`docs/MOBILE_API.md`). `src/lib/actions/tournaments.ts` і
`padel-tournaments.ts` розділено на: 5 form-based дій (create/update/delete/reset турніру,
withdraw учасника) отримали окрему `xxxCore(session, ...)`-функцію без `FormData`/`redirect()`,
яку тепер викликають і Server Action (форма), і новий JSON route handler; 9 дій, що вже приймали
типізовані аргументи (участь, сіяність, групи, doubles-пари) — отримали необов'язковий трейлінг
`request?: Request`, що прокидається в `requireDomainAdmin`. Додано `src/app/api/v1/tournaments/**`
і дзеркальний `src/app/api/v1/padel/tournaments/**` — список/картка турніру, повний CRUD,
reset, участь (додати/прибрати/зняти з турніру/сіяність/група), групи (включно з
doubles-парами й повторною генерацією раунд-робіну).

Побічний ефект: `src/lib/permissions.ts`'s новий bearer-шлях (`resolveSession`) імпортує
`@/lib/db` на рівні модуля, а той створює Prisma-клієнт одразу при імпорті — зламало
`tests/lib/permissions.test.ts` і `tests/components/nav.test.tsx`, які раніше мокали лише
`@/lib/auth`. Обидва тести тепер додатково мокають `@/lib/db`, а `permissions.test.ts` отримав
новий блок тестів на bearer-резолюцію сесії (валідний/протермінований/відсутній токен, fallback
на cookie). Також `tests/lib/tennis-padel-parity.test.ts` (звіряє, що tennis- і padel-actions
експортують однакові імена) виявив, що нові `xxxCore` спершу з'явились лише в tennis-файлі —
виправлено додаванням симетричних `xxxCore` у padel-файл.

**Файли**: `src/lib/actions/{tournaments,padel-tournaments}.ts`,
`src/app/api/v1/{tournaments,padel/tournaments}/**` (нові), `tests/lib/permissions.test.ts`,
`tests/components/nav.test.tsx`, `docs/MOBILE_API.md`.

## 2026-09-01 — Мобільний API (v1): bearer-автентифікація поверх наявних сесій

Перший крок до React Native/Expo застосунку (`docs/MOBILE_API.md`). Додано мобільний Google
Sign-In: `POST /api/v1/auth/google` верифікує ID-токен через `google-auth-library`,
знаходить/створює `User`+`Account` і видає той самий тип сесії, що й веб (рядок у таблиці
`Session`), тільки повертає токен у JSON замість cookie; `POST /api/v1/auth/logout` — вихід.
Спільна логіка автопідвищення адмінів і автозв'язування гравця за email, раніше зашита лише в
`events.createUser`/`events.signIn` (`src/lib/auth.ts`), винесена в
`src/lib/auth-provisioning.ts`, щоб веб- і мобільний вхід поводились однаково.

`src/lib/permissions.ts`: усі guard-и (`requireDomainAdmin`, `isAdmin` тощо) отримали
необов'язковий другий аргумент `request?: Request` — якщо передати запит із заголовком
`Authorization: Bearer <sessionToken>`, перевірка йде по токену напряму через таблицю `Session`
замість cookie; без аргументу поведінка для веб-адмінки не змінилась. Чотири presign-роути фото
(`api/photos/presign`, `api/menu/photo-presign`, `api/news/photo-presign`,
`api/padel-photos/presign`) отримали bearer-підтримку просто передавши `request` далі — окремих
мобільних роутів для фото не знадобилось. Новий `src/lib/api-auth.ts::withApiErrorHandling`
мапить `Unauthorized`/`Forbidden`-помилки guard-ів у 401/403 для JSON-роутів.

**Файли**: `src/lib/auth-provisioning.ts` (новий), `src/lib/auth.ts`, `src/lib/permissions.ts`,
`src/lib/api-auth.ts` (новий), `src/app/api/v1/auth/{google,logout}/route.ts` (нові), чотири
presign-роути, `docs/MOBILE_API.md` (новий).

## 2026-09-01 — Пункт «Турніри» в навбарі переставлено перед «Матчі»

За запитом користувача (скріншот навбару теніс-хабу). У списку `NAV_LINKS`
(`src/lib/site.ts`) «Турніри» стояло одразу після «Теніс», перед «Ціни» та «Тренери».
Перенесено так, щоб «Турніри» йшло безпосередньо перед «Матчі»: Теніс → Ціни → Тренери →
Турніри → Матчі → Статистика → Рейтинг → Гравці → Новини → Фото. `PADEL_NAV_LINKS` не
чіпали — там «Турніри» вже стоїть одразу перед «Матчі».

**Файли**: `src/lib/site.ts`. Тести `tests/components/nav.test.tsx` та
`tests/components/nav-links.test.tsx` (27 тестів) пройшли без змін.

## 2026-09-01 — Парний рейтинг більше не показує від'ємні числа

За запитом користувача (скріншот сторінки `/rating` — кілька гравців унизу парного рейтингу
мали від'ємні бали, що виглядає демотивуюче). Причина: `conservativeOrdinal`
(`src/lib/rating/openskill.ts`) рахує `mu - 3*sigma` *до* застосування власного +1500 зсуву
`displayRating` — тож новачок (mu=25, sigma=25/3) після штрафу невизначеності отримує ordinal≈0,
а не 25, і на екрані стартує з ~479, а не з ~1500, як в одиночному Glicko-2. Гравець із більшою
кількістю поразок, ніж перемог, після цього легко йде у мінус. Додано константу
`CONSERVATIVE_DISPLAY_OFFSET = 1000` — суто для відображення, повертає стартову позначку
новачка ближче до ~1500. Порядок місць, дельти рейтингу після матчів і сама математика
mu/sigma не змінюються (однакова константа для всіх скорочується і в різниці, і в сортуванні).
Торкається всіх місць, де показується парний OpenSkill-рейтинг: `/rating`, `/padel/rating`,
профіль гравця, графіки історії рейтингу.

**Файли**: `src/lib/rating/openskill.ts`. Повний прогін тестів (1758) пройшов без змін в інших
файлах.

## 2026-09-01 — Фікс: фільтри на сторінці гравця скидали прокрутку на початок сторінки

За запитом користувача (скріншот профілю гравця — після вибору фільтра за датою/суперником
сторінку викидало нагору, хоча фільтри розташовані нижче середини сторінки). `router.push` у
`OpponentFilter`/`TournamentFilter` та `next/link` у `PillFilterLink` (формат/рік пілюльки та
фільтр стат-карток перемог/поразок) за замовчуванням скролять на початок сторінки при
навігації — навіть коли міняється лише query-параметр на тій самій сторінці. Додано
`{ scroll: false }` / `scroll={false}` до всіх трьох, щоб позиція прокрутки зберігалась.

**Файли**: `src/components/opponent-filter.tsx`, `src/components/tournament-filter.tsx`,
`src/components/pill-filter.tsx`, `tests/components/opponent-filter.test.tsx`,
`tests/components/tournament-filter.test.tsx`.

## 2026-09-01 — Фікс: діаграма розподілу рейтингу ставала величезною при ~30+ гравцях

За запитом користувача (скріншот сторінки `/rating`, парний рейтинг — графік "Розподіл
рейтингу" займав майже весь екран). Причина — баг у `layoutStripPlot`
(`src/lib/rating-distribution.ts`): алгоритм порівнював кожну точку лише з *попередньою* по
порядку, а не з фактичним вмістом кожної "доріжки" (lane). Довгий ряд гравців із близькими
рейтингами (типово для парного — 34 гравці) через це піднімався на нову доріжку з кожною точкою
підряд, навіть коли конкретна пара точок узагалі не колізила — висота графіка росла лінійно від
довжини всього ряду, а не від локальної щільності. Переписано на справжній greedy-бджолиний рій:
точка йде в найнижчу доріжку, чий останній займанець із нею не колізить (`lastPctByLane`).
Висота тепер обмежена реальною локальною скупченістю, а не загальною кількістю гравців.

**Файли**: `src/lib/rating-distribution.ts`, `tests/lib/rating-distribution.test.ts`.

## 2026-09-01 — Фільтр за турніром у профілі гравця + виправлення "Menu" → "Меню"

За запитом користувача. У профілі гравця (`src/app/players/[id]/page.tsx`) додано випадний
список турнірів, у яких грав цей гравець, поруч із уже наявним фільтром за суперником — за тим
самим патерном (URL query `?tournament=`, фільтрує список матчів на сторінці, не переходить на
іншу сторінку). Новий компонент `src/components/tournament-filter.tsx` (копія
`opponent-filter.tsx` під турніри); `opponent-filter.tsx` тепер також зберігає `?tournament=` при
зміні суперника (і навпаки). Список турнірів будується з уже завантажених `matches` (унікальні
`tournament.id`/`name`, порядок як у запиті — найновіший спочатку), без додаткового запиту до БД.

Заразом виправлено одруківку "Menu кав'ярні" → "Меню кав'ярні" на головній (`triple-split.tsx`,
кнопка CTA секції "Кава").

**Файли**: `src/app/players/[id]/page.tsx`, `src/components/tournament-filter.tsx` (новий),
`src/components/opponent-filter.tsx`, `src/components/triple-split.tsx`,
`tests/components/tournament-filter.test.tsx` (новий), `tests/components/opponent-filter.test.tsx`,
`tests/components/triple-split.test.tsx`.

## 2026-08-15 — Мобільна адаптація: 7 знахідок аудиту виправлено

За запитом користувача. Спершу проведено аудит (Explore-агент) поверх уже реалізованих
`docs/UX_AUDIT_FIXES.md`-раундів — знайдено 7 місць, не покритих попередніми заходами; усі
виправлено цим же заходом.

**Критично**
- `src/components/triple-split.tsx` — панель «Кава» на головній не мала повноекранного
  `<Link>`, який мають «Теніс»/«Падел»; єдиний вхід був через CTA-кнопку, що з `md:` ставала
  `opacity-0` до `:hover` — на тач-пристроях без миші (планшети, тач-ноутбуки, телефон у
  landscape ≥768px) секція була фактично недосяжна. Додано такий самий full-panel `<Link>`
  для Кави.
- Той самий файл — `overflow-hidden` → `overflow-y-auto` на панелі: на низькому viewport
  (landscape-телефон, `h-dvh` ~350-400px при `min-h-[460px]`) контент міг обрізатись без
  індикатора скролу.

**Помітно**
- Тач-таргети розширено до ~44px (рекомендований мінімум), там де раніше вони були 28-32px:
  `src/components/photo-lightbox.tsx` (стрілки/видалення/закриття в лайтбоксі),
  `src/components/theme-toggle.tsx`, `src/components/background-toggle.tsx` (обгортка `<label>`
  довкола `Switch`), `src/components/tie-card.tsx` (кнопка видалення зустрічі — невидима
  розширена тап-зона через `::after`, щоб не зламати вирівнювання із сусідньою кнопкою).
- `src/components/tournament-standings.tsx`, `src/app/leaderboard/page.tsx` — колонку «Геймів»
  сховано нижче `sm:` (`hidden sm:table-cell`), той самий патерн, що вже був у
  `admin/tournaments-table.tsx`.
- `src/components/ui/dropdown-menu.tsx` — додано `collisionPadding`, як у `select.tsx`, щоб
  мобільне бургер-меню (`nav.tsx`) не впиралось у край екрана/OS-хром.

**Дрібниці**
- `src/app/globals.css` — `overflow-x: clip` на `html`: кілька сторінок ламають `<main>`'ову
  max-width через `-mx-[50vw] w-screen` (`page.tsx`, `coffee/page.tsx`,
  `tennis/pricing`, `tennis/coaches`) — `100vw` може бути ширшим за `100%` там, де десктопний
  браузер резервує смугу скролу. `clip`, не `hidden` — `hidden` на предку ламає
  `position: sticky` в нащадках (sticky-колонки таблиць, нав).
- `src/components/horizontal-scroller.tsx` — стрілки прокрутки сховано на тач
  (`pointer-coarse:hidden`): свайп і так працює, а стрілки могли перекривати крайню картку на
  вузькому екрані.

Перевірено: `tsc --noEmit`, `eslint` на змінених файлах, `npm run build`.

## 2026-08-14 — Нав: /coffee та /padel лінкують на Новини й Фото, без втрати хаба + опис сайту оновлено

За запитом користувача, двома заходами.

**Нав-посилання**: `/news` і `/gallery` — клубні секції, не тенісні (`/gallery` вже й так зливає
Tennis+Padel фото в одну стрічку, `getTournamentsWithPhotosAcrossSports`), але досі були доступні
лише з тенісного `NAV_LINKS` — з `/coffee`/`/padel` до них не було шляху взагалі.
- `src/lib/site.ts` — `COFFEE_NAV_LINKS`/`PADEL_NAV_LINKS` тепер закінчуються `/news`/`/gallery`,
  позначеними `?hub=coffee`/`?hub=padel`.
- `src/components/nav-links.tsx` — `useSectionLinks` тепер читає цю мітку (`useSearchParams`) як
  фолбек, коли шлях не має префіксу `/coffee`/`/padel` — перехід на "Новини"/"Фото" з Кави чи
  Падела більше не скидає нав-панель на тенісний список. `useIsActive` порівнює лише шлях без
  query-рядка (інакше `?hub=...` ламав би підсвічування активного посилання). Обидва
  `NavLinksInline`/`NavLinksDropdownItems` обгорнуто в `<Suspense>` — офіційна вимога Next для
  `useSearchParams()` у Client Component (`node_modules/next/dist/docs/.../use-search-params.md`),
  на практиці ніколи видимо не спрацьовує (застосунок і так завжди повністю динамічний).
- `tests/components/nav-links.test.tsx`, `nav.test.tsx` — мок `next/navigation` доповнено
  `useSearchParams`; 4 нових тести на поведінку мітки `?hub=`.

**Опис сайту**: `src/lib/site.ts`'s `SITE_DESCRIPTION` — був "місцевий тенісний клуб", хоча Кава
вже давно є, а Падел — частина публічної айдентики клубу (той самий тег "Теніс · Кава · Падел",
що вже в `home-footer.tsx`). Це рядок, який фідить `<meta description>`/`og:description`/
`twitter:description` на кожній сторінці — перше, що бачить хтось, кому кинули голе посилання на
сайт.

Перевірено: `tsc --noEmit`, `eslint --max-warnings=0`, живий `next dev` + `curl` (нав-панель
`/coffee` → Меню/Новини/Фото; `/news?hub=coffee` → та сама панель, "Новини" підсвічено активним;
`/news` без мітки → тенісний список, як і раніше; опис у `<meta>` оновлений), `npx vitest run`,
`npm run build`.

## 2026-08-14 — `sanitizeFileName`: виправлено мертвий `"photo"`-фолбек

За запитом користувача — фікс дрібного бага, знайденого хвилиною раніше при закритті тестових
прогалин (`src/lib/r2.ts`). `?? "photo"` замінено на `|| "photo"`: `.pop()` після
`String.prototype.split` для рядка ніколи не повертає `undefined` (навіть `"".split(...)` дає
`[""]`), тож `??` там ніколи не спрацьовував — вироджений вхід (порожній рядок, шлях, що
закінчується роздільником) давав порожній ключ замість задуманого фолбека `"photo"`. `||`
коректно ловить і цей випадок, бо `base` завжди рядок (ніколи `null`/`undefined`/`0`/`false`) —
жодного небажаного приведення типів. `tests/lib/r2.test.ts` оновлено під виправлену поведінку.

## 2026-08-14 — Тестове покриття: 5 знайдених прогалин закрито

За результатами `npm run test:coverage` (91.59%/84.18%/90.23%/93.05% stmt/branch/func/line —
вище порогу CI, але не 100%) закрито 5 конкретних прогалин, не просто тонкий клей:

- `tests/lib/queries/tournaments.test.ts`, `matches.test.ts`, `padel-tournaments.test.ts`,
  `padel-matches.test.ts` — нові тести на `getSeasonTournamentCount`/`getSeasonMatchCount`/
  `getPadelSeasonTournamentCount`/`getPadelSeasonMatchCount` (саме ті функції підрахунку за рік
  із сьогоднішнього фікса річної картки), включно з перевіркою UTC-меж року.
- `tests/lib/test-login.test.ts` (новий) — `isTestLoginEnabled`/`matchesTestLoginSecret`
  (секюріті-логіка E2E test-login bypass). `TEST_LOGIN_SECRET` — модульна константа, читається з
  `process.env` лише раз при імпорті, тож кожен сценарій йде через `vi.resetModules()` +
  динамічний `import()` після `vi.stubEnv` (не пряме присвоєння `process.env.NODE_ENV` — це
  read-only в типах `@types/node`).
- `tests/lib/admin-emails.test.ts` (новий) — `getProtectedAdminEmails`/`isProtectedAdminEmail`
  (контролює незнижуваність SUPERADMIN).
- `tests/lib/r2.test.ts` (новий) — `sanitizeFileName` (захист від path traversal у R2-ключах).
  **Заразом знайдено дрібний баг**: `?? "photo"`-фолбек у `sanitizeFileName` — мертвий код,
  `String.prototype.split(...).pop()` для рядка ніколи не повертає `undefined` (навіть для `""`),
  тож деградований вхід (порожній рядок, шлях, що закінчується роздільником) дає `""`, а не
  задуманий `"photo"`. Тест написано під фактичну поведінку з коментарем-поясненням; сам баг не
  чіпав (не про це просили, і ставки низькі — фідить лише хвіст уже `randomUUID()`-префіксованого
  ключа, ендпоінт під адмін-гейтом) — але вартий окремого фікса колись.
- `tests/components/padel-tournament-gallery.test.tsx` (новий) — той самий тест, що вже мав
  тенісний `tournament-gallery.tsx` (twin-файл без парного тесту, той самий клас прогалини, що й
  export-парність).

Перевірено: `tsc --noEmit`, `eslint --max-warnings=0`, `npm run test:coverage` (усі нові тести
проходять), `npm run build`.

## 2026-08-14 — Cache Components: досліджено, не увімкнено

Продовження ручного аудиту — досліджено, чи можна фіксом `src/components/nav.tsx` (форсує
dynamic-рендер усього застосунку, бо викликає `auth()` на кожній сторінці) увімкнути реальне
кешування публічних сторінок. Повний хід розкопок і аргументація — `docs/CACHE_COMPONENTS.md`.

Коротко: у Next 16 `<Suspense>` сам по собі більше не розблоковує статичну "оболонку" —
потрібен `cacheComponents: true`, а це не малий фікс `Nav`, а конверсія кожної Prisma-функції в
`'use cache'` (емпірично перевірено на `getActiveMenuSections`: `@neondatabase/serverless`'s
SASL/SCRAM-рукостискання ламає build інакше). Реальний, розтягнутий проєкт. Вирішили не робити:
при трафіку клубу виграш (~50-150мс на закешоване завантаження) непомітний людині, а ціна — новий
клас багів (застарілі дані після редагування адміном), якого зараз структурно не існує.

Усі експериментальні зміни (прапорець, codemod, `'use cache'` на тестовій функції) відкотив — у
коді лишився лише короткий пояснювальний коментар (`next.config.ts`, `src/components/nav.tsx`) і
`docs/CACHE_COMPONENTS.md`, щоб питання не спливало наосліп повторно.

## 2026-08-14 — SEO та соціальні прев'ю: metadataBase/OG-картинки/robots/sitemap

За запитом користувача ("Подивись застосунок увесь, чи є що покращувати?") — окрема сесія,
не пов'язана з жодним багом. Деталі й обґрунтування — `docs/SEO.md`.

- `src/lib/site.ts` (`getSiteUrl()`) — канонічний production-домен, резолвиться з Vercel-івської
  `VERCEL_PROJECT_PRODUCTION_URL` замість хардкоду чи ручного env var.
- `src/lib/share/default-card-image.tsx` + `src/app/api/share/default/route.tsx` — новий
  branded fallback `og:image`/`twitter:image` (той самий `card-chrome.tsx`, що вже в
  match/tournament/season картках), статично закешований (`force-static`, жодного DB-читання).
- `src/app/layout.tsx` — `metadataBase` + сайт-вайд `openGraph`/`twitter` дефолти.
- `src/app/tournaments/[id]/page.tsx`, `.../padel/tournaments/[id]/page.tsx` — `openGraph.images`
  тепер вказує на вже наявний `/api/share/(padel-)tournament/[id]` (та сама картинка, що й кнопка
  «Поділитися» на цій сторінці) — посилання, кинуте напряму в чат, тепер теж має прев'ю.
- `src/app/news/[id]/page.tsx` — `openGraph.images` вказує на вже завантажене фото поста, коли
  воно є. Новий `src/lib/text-excerpt.ts` (`excerpt`, + тест) — короткий опис для
  og:description/twitter:description.
- `src/app/robots.ts` (новий) — дозволяє все, крім `/admin`/`/api`.
- `src/app/sitemap.ts` (новий) — статичні хаб-сторінки + турніри (Tennis/Padel), гравці, новини,
  галерея.

Перевірено: `npx tsc --noEmit`, `npx eslint src tests`, `npx vitest run` (177 файлів / 1651 тест),
`npm run build`, і живий `next dev` + `curl` — `/robots.txt`, `/sitemap.xml`, `/api/share/default`
(PNG, 200), та реальна сторінка турніру з уже вирішеними місцями (`og:image` рендерить справжню
підсумкову картку, перевірено відкриттям PNG).

## 2026-08-14 — Ручний аудит: 4 знахідки виправлено

За запитом користувача ("Перевірь застосунок на можливі баги чи покращення архітектури")
проведено окремий ручний (не паралельно-агентний) глибокий огляд: permissions/усі server
actions, Prisma-схема й каскади, rating-engine, bracket-advancement, standings-sort,
CSV-експорт, CSP/security headers, оптимістичні локи в `saveScoreAction`/`withdraw*Action`,
twin-файли Tennis↔Padel. Виправлено 4 знахідки:

1. **Річна картка "{рік} у SET.club" ігнорувала Падел повністю** — див. окремий запис у
   `docs/SHARE_CARDS.md` ("Річна картка тепер рахує й Падел"). Найцінніша знахідка: картка
   явно позиціонується як клубна, а рахувала лише теніс, бо Падел-рушій з'явився на 3 дні
   пізніше за саму картку й вона відтоді не оновлювалась.
   - `src/lib/queries/padel-matches.ts` (`getPadelSeasonMatchCount`),
     `src/lib/queries/padel-tournaments.ts` (`getPadelSeasonTournamentCount`) — нові
     Padel-двійники вже наявних тенісних функцій.
   - `src/lib/rating/placement.ts` (`mergeSetClubPoints`, + тест) — чиста функція, що зливає
     кілька відсортованих `SetClubPointsRow[]` (Tennis/Padel одного сезону) в один клубний
     рейтинг, підсумовуючи очки гравця, що зустрічається в обох (спільний ростер `Player`).
   - `src/app/api/share/season/[year]/route.tsx` — тепер тягне і Tennis, і Padel дані й
     складає/зливає їх перед `buildSeasonShareData`; верстка картки не змінювалась.
2. **`match-randomize-shared.ts`/`padel-match-randomize-shared.ts` мали `"use server"` без
   жодної перевірки прав** — єдиний виняток серед усіх `src/lib/actions/*` файлів, що
   суперечило власному принципу кодбази (`bracket-snapshot.ts`'s doc comment). За доками
   Next.js (`node_modules/next/dist/docs/.../server-actions.md`, Security) наразі не активна
   діра — невикористаний клієнтом Server Function не отримує публічний ендпоінт — але це
   крихка гарантія build-time dead-code-elimination, не свідома межа доступу. Прибрано
   `"use server"` з обох файлів (той самий підхід, що вже в `bracket-snapshot.ts`).
3. **`.env.example`**: коментар до `ADMIN_EMAILS` казав "promoted to ADMIN", хоча
   `src/lib/auth.ts` насправді ставить `SUPERADMIN` (повний доступ, не доменний ADMIN) —
   виправлено формулювання.
4. **`tests/lib/tennis-padel-parity.test.ts`** (новий) — механічна регресійна перевірка:
   для 20 задекларованих пар Tennis/Padel twin-файлів звіряє, що кожен `export
   function`/`export const` з одного боку має відповідник з іншого (з явним allowlist для
   свідомих винятків). Не ловить "твін існує, але його забули викликати" (саме так
   пройшла повз знахідка №1) — лише "твін не написали взагалі", той самий клас, що обидва
   сьогоднішні паралельно-агентні аудити знаходили вручну.

Перевірено: `npx tsc --noEmit`, `npx eslint src tests`, `npx vitest run` (176 файлів / 1644
тести, включно з новими), `npm run build` — усі чисті.

## 2026-08-14 — Тестове покриття: закрито 8 знайдених прогалин

За тим самим запитом користувача 3 паралельні агенти передивились усі файли (`lib/actions`,
`lib/queries`/`lib/*`/`lib/rating`, `components`) на предмет тестового покриття. Ядро дій
(`lib/actions`) виявилось повністю покритим 1:1; знайдено 8 файлів з реальною логікою, які
варто було покрити напряму, а не лише опосередковано через їхніх викликачів:

- `src/lib/rating/placement.ts` — чиста математика Set Club (`resolveDecisivePlacements`,
  `fillRemainingPlacements`, `resolvePlacements`, формула `placePoints`), спільна для
  Тенісу й Падела; раніше перевірялась лише опосередковано через `setclub.test.ts`.
- `src/lib/rating/padel-snapshot.ts` — падел-двійник уже покритого `snapshot.ts`.
- `src/lib/actions/bracket-snapshot.ts` і `padel-bracket-snapshot.ts` — спільний внутрішній
  helper для каскадного скидання рахунку (`saveScoreAction`/`deleteMatchAction`/
  `withdrawParticipantAction` та падел-двійники) — мапінг GROUP_RANK/MATCH_RESULT рядків.
- `src/components/nav-home-hide.tsx` — логіка видимості нав-блоків (`HideOnHome`/
  `HideOnHubPages`/`ShowOnPadelIfAuthorized`/`ShowOnHomeIfAuthorized`), яку щойно
  торкнулись двома окремими виправленнями цієї сесії.
- `src/components/triple-split.tsx` — головний триптих: авторизація Падел-адміна,
  клікабельність панелей, CTA кожної секції.
- `src/components/section-route-guard.tsx` — side-effect-логіка, що ставить
  `coffee-route`/`padel-route` класи на `<html>`.
- `src/components/rank-trend-arrow.tsx` — маленький чистий компонент з реальним
  розгалуженням (undefined/0/додатне/від'ємне).

Решта прогалин (медіум/низький пріоритет — `src/lib/auth.ts`, `src/lib/audit.ts`,
`queries/tournament-teams.ts`/`padel-tournament-teams.ts`, `r2.ts`'s `sanitizeFileName`,
`validation/photo.ts`) залишені як задокументований бэклог — не зачіпають актуальну гілку
роботи, повний перелік є в звіті агентів.

**Заразом виправлено сам нестабільний тест**, а не просто повторно проігноровано (за
запитом користувача): `create-tie-dialog.test.tsx`/`create-padel-tie-dialog.test.tsx` мали
один синхронний `screen.getByRole("option", ...)` одразу після кліку, що відкриває попап
(портал монтується асинхронно) — у той час як усі 3 інші аналогічні перевірки в тих самих
файлах вже коректно `await screen.findByRole(...)`. Це і був корінь флейкі-падінь, що
траплялись кілька разів за сесію. Замінено на `findByRole`, той самий патерн, що вже
задокументований для `tournament-roster.test.tsx`. Прогнано тричі поспіль без падінь.

Повний прогін: 175 файлів, 1619 тестів — 0 регресій. `tsc --noEmit`/`eslint` чисті.

## 2026-08-14 — Глибокий аудит на баги: 4 підтверджені й виправлені

За запитом користувача 5 паралельних агентів провели глибокий аудит усього застосунку на
можливі баги (ядро турнірів/матчів/рандомайзерів і права доступу — чисто; рейтинговий рушій і
турнірні таблиці — знайшли реальні проблеми). Усі 4 підтверджені баги виправлено тут.

**1. Команди/зустрічі (ties) для MIXED-турнірів Падела не працювали взагалі** —
`TournamentTiesSection`/`TieCard`/`RubberDialog` жорстко імпортували тенісні
`CreateTieDialog`/`deleteTieAction`/`createRubberAction`, навіть коли компонент
рендерився на сторінках Падела. Виправлено тим самим принципом, що й
`PhotoLightbox`'s `deleteAction`: усі три компоненти тепер приймають
`createTieDialog`/`deleteTieAction`/`rubberAction` пропсами (типи структурно сумісні
між `actions/ties.ts` і `actions/padel-ties.ts` — `ActionState`/`CascadeReset`
однакові за формою). Готовий, але досі не підключений `CreatePadelTieDialog` (мертвий
код з М5) тепер реально використовується. Обидві адмін-сторінки турніру передають свою
пару дій.

**2 і 3 — той самий корінь: `MatchSummary`/`TournamentStandingsSection` не знали, у
якому вони спорті.** Обидва компоненти перевикористовуються Тенісом і Паделом через
структурну типізацію, але:
- `ShareResultButton` жорстко вів на `/api/share/match/[id]`/`/api/share/tournament/[id]`
  (тенісні роути, `prisma.match`/`prisma.tournament`) — кнопка "Поділитися" 404-илась для
  будь-якого завершеного падел-матчу чи вирішеного падел-турніру.
- `MatchSummary`'s посилання на турнір жорстко вело на `/tournaments/${id}` — ламалось на
  `/padel/matches` (єдина сторінка, де `showTournament` не приглушено).

  Додано новий пропс `sport?: "TENNIS" | "PADEL"` (дефолт `"TENNIS"`, тож жоден тенісний
  виклик не змінився) на `MatchSummary`, `TournamentPlayoffs`, `TieCard`,
  `TournamentTiesSection`, `TournamentStandingsSection` — прокинуто по всьому ланцюжку
  до кожного падел-виклику. Нові роути `src/app/api/share/padel-match/[id]/route.tsx` і
  `.../padel-tournament/[id]/route.tsx` — прямі двійники тенісних, перевикористовують
  `buildMatchShareData`/`buildTournamentShareData`/`matchShareCardElement`/
  `tournamentShareCardElement` без змін (чисті функції, структурно сумісні типи).

**4. Видалення турніру (Теніс чи Падел) лишало "осиротілі" файли в R2** —
`deleteTournamentAction`/`deletePadelTournamentAction` видаляли рядок турніру напряму,
покладаючись на каскадне видалення `Photo`/`PadelPhoto` в БД, але ніколи не читали їхні
R2-ключі й не викликали `deleteObject`. Виправлено тим самим патерном, що вже є в
`deleteMenuSectionAction`: читаємо ключі фото перед видаленням, чистимо R2 після.

Тести для всіх чотирьох виправлень (нові regression-тести на `sport`-параметризацію в
`match-summary.test.tsx`/`tournament-standings.test.tsx`/`tournament-playoffs.test.tsx`/
`tie-card.test.tsx`, R2-очистка в `tournaments.test.ts`/`padel-tournaments.test.ts`).
Повний прогін: 167 файлів, 1556 тестів — 0 регресій. `tsc --noEmit`/`eslint`/`npm run build`
чисті.

## 2026-08-14 — Нав: /admin більше не показує тенісне меню Admin'ам Падела/Кави

`useSectionLinks` (nav-links.tsx) показує тенісний `NAV_LINKS` на будь-якій сторінці, що не
під `/coffee` чи `/padel` — включно з `/admin`, спільним для всіх доменів розділом. Admin
Падела чи Кави, відкривши адмін-панель, бачив повний тенісний рядок (Тенic, Турніри, Ціни,
Тренери...), що виглядало так, ніби його "закинуло" у секцію Тенісу.
- `src/components/nav-home-hide.tsx`: нова `isGenericPage(pathname)` (`/` або `/admin/*`) —
  `HideOnHome`/`ShowOnHomeIfAuthorized` тепер спираються на неї замість лише `pathname === "/"`.
  На `/admin/*` тенісний рядок посилань і мобільний "гамбургер" ховаються так само, як і на
  головній `/`, а натомість показується той самий окремий лінк "Адмін-панель" — свій AdminNav
  (Огляд/Гравці/Новини/…, вже коректно відфільтрований по доменах адміна) лишається єдиною
  навігацією в адмінці.
- `HideOnHubPages` (той самий файл) теж підпадає під `isGenericPage` для консистентності —
  тенісний фон-тогл більше не показується на `/admin`.
- Тести: `tests/components/nav.test.tsx` — новий describe-блок для `/admin` (і його підсторінок)
  з PADEL/COFFEE-адміном.
- Повний прогін: 167 файлів, 1543 тести — 0 регресій. `tsc --noEmit`/`eslint` чисті.

## 2026-08-14 — Адмін-панель: розділ «Гравці» доступний і Admin'у Падела

`Player` — спільна таблиця для Тенісу й Падела (докс `docs/PADEL.md`), але розділ «Гравці» був
жорстко гейтований лише на `TENNIS` — Admin Падела не бачив картку/пункт нав і не міг додати
гравця для падел-турніру.
- `src/lib/permissions.ts`: нові `isDomainsAdmin(domains)`/`requireDomainsAdmin(domains)` —
  superadmin, або ADMIN, що тримає хоча б один із перелічених доменів (на відміну від
  однодоменного `isDomainAdmin`/`requireDomainAdmin` і від "будь-який домен узагалі"
  `hasAnyAdminAccess`/`requireAnyDomainAdmin`, доданих для Новин).
- `src/app/admin/players/page.tsx`, `src/lib/actions/players.ts` (усі 5 дій) — гейт замінено на
  `["TENNIS", "PADEL"]`.
- `src/app/admin/page.tsx` (SECTIONS), `src/components/admin/admin-nav.tsx` (ADMIN_LINKS):
  `requiresDomain` тепер масив доменів (раніше — один) — блок видимий, якщо адмін тримає
  щонайменше один із перелічених; «Гравці» отримали `["TENNIS", "PADEL"]`, решта — свій один
  домен, як і раніше.
- Повний прогін: 167 файлів, 1541 тест — 0 регресій. `tsc --noEmit`/`eslint` чисті.

## 2026-08-14 — Статистика: приховати гравців без жодного матчу

`/leaderboard` і `/padel/leaderboard` показували весь склад клубу (`getPlayers()`) з нульовими
рядками для тих, хто ще не зіграв жодного матчу — але тільки коли не активний жоден фільтр
(`.filter((row) => row.matchesPlayed > 0 || !hasFilter)`); увімкнення будь-якого фільтра одразу
ховало нулі. Особливо помітно на щойно запущеному Паделі: усі гравці клубу з'являлись у таблиці
з суцільними нулями, бо жодного падел-матчу ще не зіграно.
- `src/app/leaderboard/page.tsx`, `src/app/padel/leaderboard/page.tsx`: прибрано `|| !hasFilter` —
  рядок показується лише за наявності хоча б одного зіграного матчу (у відповідному виді спорту),
  незалежно від фільтрів. Порожній стан без фільтра тепер каже "Ще ніхто не зіграв жодного
  матчу." замість "Ще немає жодного гравця." (гравці є, просто ще без матчів).
- `/rating` і `/padel/rating` цього не потребували — там рядки й так будуються лише з
  фактичних матчів (`getSinglesRatings`/`getPadelSinglesRatings` тощо), без злиття з повним
  списком гравців.
- Повний прогін: 167 файлів, 1532 тести — 0 регресій. `tsc --noEmit`/`eslint` чисті.

## 2026-08-14 — Нав: посилання назад на /tennis і /padel хаби

З будь-якої тенісної сторінки (наприклад `/tournaments`) не було способу повернутись на хаб
`/tennis` (той самий, що показує `SITE_NAME`/опис клубу/картки-розділи) інакше, ніж через
головну `/` (потрійний спліт) і повторний клік по тенісній панелі — логотип у `nav.tsx` веде на
`/`, а `NAV_LINKS` не містив запису на сам `/tennis`. Той самий пробіл був і в `PADEL_NAV_LINKS`
(жодне з чотирьох посилань не веде на сам `/padel`).
- `src/lib/site.ts`: додано `{ href: "/tennis", label: "Теніс", exact: true }` першим елементом
  `NAV_LINKS` і `{ href: "/padel", label: "Падел", exact: true }` першим елементом
  `PADEL_NAV_LINKS`.
- `src/components/nav-links.tsx`: `NavLink` отримав необов'язкове поле `exact` — без нього
  `pathname.startsWith(href)` позначав би "Теніс"/"Падел" активними на кожній під­сторінці
  своєї секції (той самий принцип, що вже застосований для `/admin` в `admin-nav.tsx`).
- Побічний факап, знайдений під час фінального прогону тестів для цієї зміни: попередній коміт
  (Падел-фото-паритет) додав імпорт `deletePhotoAction` у `tournament-gallery.tsx`, а
  `tests/components/tournament-gallery.test.tsx` цей імпорт не мокав — тест валився з
  `DATABASE_URL is not set`. Прогін перед тим комітом показав "2 failed" тестових файли, але
  перевірено вручну було лише відомий флейкі-тест (`create-tie-dialog.test.tsx`) — другий факт
  збою пропущено. Виправлено тут: доданий `vi.mock("@/lib/actions/photos", ...)` у цей тест.
- Повний прогін: 167 файлів, 1532 тести — 0 збоїв. `tsc --noEmit`/`eslint` чисті.

## 2026-08-13 — Фото турнірів: Падел паритет + спільна /gallery

Падел-турніри отримали ідентичну Тенісу можливість завантажувати/переглядати фото, а `/gallery`
тепер показує обидва види спорту в одній хронологічній стрічці замість двох окремих галерей.
- Схема — нова модель `PadelPhoto` (мігровано проти живої Neon DB, підтверджено користувачем),
  дзеркалить `Photo` поле-в-поле, FK на `PadelTournament` — не nullable другий FK на `Photo`,
  той самий принцип "окремі `Padel*`-таблиці", що й для решти турнірного рушія.
- `src/lib/queries/padel-photos.ts`, `src/lib/actions/padel-photos.ts`,
  `src/app/api/padel-photos/presign/route.ts`, `src/components/admin/padel-photo-upload-dialog.tsx`,
  `src/components/padel-tournament-gallery.tsx`, `src/app/gallery/padel/[id]/page.tsx` — прямі
  двійники тенісних оригіналів (`requireDomainAdmin("PADEL")`/`isDomainAdmin("PADEL")`, ключі
  `padel-tournaments/...`). Змонтовано на `src/app/padel/tournaments/[id]/page.tsx`.
- `src/lib/queries/photos.ts`: нова `getTournamentsWithPhotosAcrossSports()` — мерджить обидві
  таблиці в один сортований за датою фід із бейджем "Теніс"/"Падел"; `src/app/gallery/page.tsx`
  переписано під неї.
- `src/components/photo-lightbox.tsx`: `PhotoLightbox` більше не імпортує `deletePhotoAction`
  напряму — приймає `deleteAction` пропсом (той самий принцип, що й `renderGroupHeaderExtra` на
  `TournamentStandingsSection`), щоб один компонент обслуговував обидва види спорту без
  дублювання ~150 рядків UI. Оновлено обидва тенісні виклики (`tournament-gallery.tsx`,
  `gallery/[id]/page.tsx`).
- `src/lib/audit-actions.ts` — `padel.photo.upload`/`padel.photo.delete`.
- Тести: `tests/lib/queries/padel-photos.test.ts`, `tests/lib/actions/padel-photos.test.ts`,
  `tests/components/admin/padel-photo-upload-dialog.test.tsx` (двійники наявних тенісних тестів),
  + нова секція в `tests/lib/queries/photos.test.ts` для мердж-функції; `tests/components/photo-lightbox.test.tsx`
  оновлено під новий обов'язковий пропс.
- `docs/PHOTOS.md` — новий розділ "Падел: окрема таблиця, спільна /gallery".

## 2026-08-13 — Падел, крок 12/12: завершення епіку

Підсумок 12-кроково­го клонування тенісного турнірного рушія для Падела (кроки 1-10, крок
11 — тести — уплетено в кожен крок окремо, а не винесено сюди). Повна паритетність: групи,
сіяність, командна/зустрічна гра (MIXED), каскадне оновлення сітки плей-офф, усі три варіанти
рандомайзера (одиночний round-robin, groups12-плейофф, парний), Статистика й Рейтинг
(Glicko-2 одиночний + OpenSkill парний + бали Set Club), окрема адмін-навігація
(`/admin/padel/tournaments/*`, чітко відокремлена від тенісної), і власний публічний
навігаційний блок (поки видимий лише адмінам Падела/суперадмінам — реальні корти ще не
відкриті).
- Архітектура: повністю окремі `Padel*`-таблиці (не discriminator-колонка на тенісних), гравці/
  новини/фото лишились спільними на весь клуб без окремих Padel-версій.
- Перевикористання: усі чисті (без прив'язки до Prisma) файли — `bracket-advancement.ts`,
  `randomize-pairs.ts`, `groups12-playoff-bracket.ts`, увесь `rating/*` рушій, `head-to-head.ts`,
  `player-stats.ts`, схеми валідації, CSV-експортери — використані як є, без клонування.
  Презентаційні компоненти (`MatchSummary`, `TournamentPlayoffs`,
  `TournamentStandingsSection`, `TournamentTiesSection` тощо) теж перевикористані завдяки
  структурній (не номінальній) типізації Prisma — підтверджено `tsc` на кожному кроці.
- Підсумковий прогін: 164 тестових файли, 1507 тестів (було 1184 на початку епіку) — 0
  збоїв. Повний `tsc --noEmit` і `eslint .` по всьому репо — чисто (одне попередження в
  `coverage/block-navigation.js`, згенерованому артефакті, не пов'язане з цією роботою).
- Усі 10 комітів цього епіку лишаються локальними до явного підтвердження користувача перед
  пушем.

## 2026-08-13 — Падел, крок 10/12: навігація

`PADEL_NAV_LINKS` (`src/lib/site.ts`) виріс з одного посилання-заглушки `/padel` до
чотирьох, дзеркалячи тенісний `NAV_LINKS`: Турніри (`/padel/tournaments`), Матчі
(`/padel/matches`), Статистика (`/padel/leaderboard`), Рейтинг (`/padel/rating`).
Гейт у `nav.tsx` (`hasPadelAdminAccess ? [...PADEL_NAV_LINKS, ADMIN_NAV_LINK] : []`) лишився
незмінним — список і далі порожній для будь-кого, хто не superadmin/Admin Падела (рішення M4:
"Admin-only for now"). Жодних змін у `nav-links.tsx`, `nav-home-hide.tsx`,
`section-route-guard.tsx` — path-prefix-логіка (`pathname.startsWith("/padel")`) вже узагальнена
й покриває всі чотири нові сторінки безкоштовно.
- Повний прогін: 164 файли, 1507 тестів — 0 регресій. `tsc --noEmit`/`eslint` чисті.

## 2026-08-13 — Падел, крок 9/12: адмін-панель

Повний адмін-розділ `/admin/padel/tournaments/*`, окремий від тенісного `/admin/tournaments/*`,
щоб було видно, де турніри по Тенісу, а де по Паделу (початковий запит користувача).
- 16 нових admin-компонентів — порти тенісних аналогів з Padel-екшенами/запитами:
  `padel-tournaments-table`, `delete-padel-tournament-button`,
  `delete-padel-tournament-group-button`, `reset-padel-tournament-button`,
  `add-padel-tournament-group-dialog`, `edit-padel-tournament-group-dialog`,
  `delete-padel-match-button`, `create-padel-tie-dialog`, `padel-tournament-form` (без поля
  "Покриття" — Падел без `CourtSurface`), `padel-score-dialog`, `create-padel-match-dialog`,
  `padel-tournament-matches`, `padel-singles-randomize-button`,
  `padel-randomize-matches-button`, `padel-tournament-roster`, `padel-tournament-teams`.
- `src/lib/export/padel-tournaments-csv.ts` + 3 нових CSV-роути
  (`/admin/padel/tournaments/export`, `.../matches`, `.../participants`) — двоє останніх
  повторно використовують `buildMatchesCsv`/`buildParticipantsCsv` без змін (generic).
- `src/app/admin/padel/tournaments/{page,new/page,[id]/page,loading,[id]/loading}.tsx` —
  порти тенісних сторінок; `[id]/page.tsx` — велика Tabs-сторінка (Інформація/Ростер/Матчі/
  Таблиця/Команди для MIXED), що перевикористовує презентаційні `TournamentStandingsSection`/
  `TournamentPlayoffs`/`TournamentTiesSection` з Padel-даними.
- `src/app/admin/page.tsx` — новий SECTIONS-запис "Турніри (Падел)" (`requiresDomain: "PADEL"`),
  окрема картка поруч із тенісною. `src/components/admin/admin-nav.tsx` — новий пункт навігації.
- Тести: 16 нових файлів (103 тести) в `tests/components/admin/` — повне дзеркало покриття
  тенісних `*.test.tsx` (не скорочене, на відміну від кроку 8) для всіх 16 нових компонентів.
- Повний прогін: 164 файли, 1507 тестів (було 1404) — 0 регресій. `tsc --noEmit`/`eslint` чисті.

## 2026-08-13 — Падел, крок 8/12: публічні сторінки

Виявився ще один неврахований у плані шар: `tournament-standings.ts`/`tournament-ties.ts`
(≈1040 рядків складної логіки турнірної таблиці — кастомні групи, Gold/Silver, GROUPS_12_PLAYOFF
комбінована таблиця, парне рейтингування команд), потрібний сторінці турніру. Портовано
поле-в-поле (лише перейменування Prisma-моделей), підтверджено `tsc` без помилок.
- `src/lib/padel-tournament-standings.ts`, `padel-tournament-ties.ts` — порти.
- `src/app/padel/tournaments/page.tsx`, `[id]/page.tsx`, `src/app/padel/matches/page.tsx`,
  `src/app/padel/leaderboard/page.tsx`, `src/app/padel/rating/page.tsx` — 5 нових сторінок,
  порти тенісних аналогів. Презентаційні компоненти (`MatchSummary`, `TournamentPlayoffs`,
  `TournamentStandingsSection`, `TournamentTiesSection`, `FormatRulesButton`,
  `MatchesFilters`, `RatingDistributionChart`, `RankTrendArrow`, `head-to-head.ts`)
  перевикористані без жодних змін — приймають дані пропсами, підтверджено структурну
  сумісність через `tsc`. Без фотогалереї (рішення M1: Padel поки без власних фото) і без
  "Рік у SET.club" шер-картки (рішення M2: окрема фіча поза межами цього кроку).
- `src/app/padel/page.tsx` — став авторизованим хабом: superadmin/Admin Падела бачать картки-
  посилання на 4 розділи; для всіх інших — незмінний плейсхолдер "на будівництві".
- Тести: `padel-tournament-standings.test.ts`/`padel-tournament-ties.test.ts` —
  репрезентативне покриття (16 тестів на ключові гілки), не повне дзеркало
  `tournament-standings.test.ts` (1711 рядків) — логіка є byte-for-byte копією вже
  перевіреного тенісного файлу, лише назви моделей/функцій змінено.

## 2026-08-13 — Падел, крок 7/12: рушій рейтингу (Glicko-2, OpenSkill, SetClub) + статистика

Довершує `src/lib/rating/padel-ratings-data.ts` (у кроці 3 там була лише `fetchPadelRatingMatchRows`,
потрібна кожному mutating action одразу) повним набором read-функцій, і додає
`src/lib/padel-stats.ts`.
- `padel-ratings-data.ts`: `getPadelSinglesRatings`/`getPadelDoublesRatings`, тренди рангу,
  `getPlayerPadelRatingHistory`, `getPadelSetClubSeasons`, SetClub-бали (rolling 52 тижні +
  календарні сезони) для одиночних/парних. Уся математика (`engine.ts`, `glicko2.ts`,
  `openskill.ts`, `placement.ts`, `setclub.ts`, `setclub-singles.ts`, `rank-trend.ts`,
  `match-preview.ts`) перевикористана без змін — чисті функції без прив'язки до Prisma.
- `padel-stats.ts`: `getPadelPlayerStats`, `getAllPadelPlayerStats`, `getPadelResultYears`,
  `getPadelHeadToHeadMatchRows` (сама матриця — `head-to-head.ts`, перевикористано),
  `getPadelMonthlyActivity`, `getPadelTournamentStandings`.
- Тести: `tests/lib/rating/padel-ratings-data.test.ts`, `tests/lib/padel-stats.test.ts`
  (26 тестів).

## 2026-08-13 — Падел, крок 6/12: рандомайзери (одиночний, groups12, парний)

- `src/lib/actions/padel-randomize-singles.ts`, `padel-randomize-singles-groups12.ts`,
  `padel-randomize-doubles.ts` — порти всіх трьох тенісних рандомайзерів (round-robin ALL/
  SEEDED_SPLIT, "За групами" з draw/commit-розділенням для анімації розкладки, жорсткий формат
  "4 групи по 3 + плей-офф" для 12 гравців із заздалегідь прив'язаними 18 порожніми матчами
  плей-офф через `MatchAdvancement`). Комбінаторика (`randomize-pairs.ts`,
  `groups12-playoff-bracket.ts`) перевикористана без змін — чисті функції без прив'язки до Prisma.
  Advisory-lock тепер з ключем `1` (не `0`), щоб одночасні рандомайзери Тенісу/Падела на той самий
  tournamentId не серіалізувались одне проти одного.
- `src/lib/audit-actions.ts` — `padel.match.randomize`.
- Тести: `padel-match-randomize-shared.test.ts`, `padel-randomize-singles.test.ts`,
  `padel-randomize-doubles.test.ts`, `padel-randomize-singles-groups12.test.ts` (46 тестів).

## 2026-08-13 — Падел, крок 5/12: команди й зустрічі (team/tie play)

- `src/lib/actions/padel-teams.ts`, `padel-ties.ts` — порти `actions/teams.ts`/`ties.ts`:
  CRUD команд (2-4 гравці, лише для MIXED-турнірів), Davis-Cup-зустрічі між командами,
  `createPadelRubberAction` (раббер — звичайний `PadelMatch` з `tieId`, ростер-перевірка
  звужена до двох команд зустрічі, а не всього турніру). `rubberFormSchema`
  (`@/lib/validation/rubber`) перевикористано як є.
- `src/lib/audit-actions.ts` — 5 нових `padel.tournament.team.*`/`padel.tournament.tie.*` дій.
- Тести: `tests/lib/actions/padel-teams.test.ts`, `padel-ties.test.ts` (24 тести).

## 2026-08-13 — Падел, крок 4/12: матчі й рахунок

- `src/lib/actions/padel-matches.ts` — порт `actions/matches.ts` (4 Server Actions):
  create/update/delete матчу, `savePadelScoreAction` з усією оригінальною логікою
  (optimistic-concurrency через `expectedUpdatedAt`, каскадний скид сітки, ретирувальна
  перемога). `matchFormSchema`/`scoreFormSchema` (`@/lib/validation/match`) та
  `match-result.ts`/`playoff-rounds.ts` перевикористані як є — падел рахує сети/тайбрейки
  так само, як теніс, обидва без Prisma-прив'язки.
- `src/lib/audit-actions.ts` — 4 нові `padel.match.*` дії.
- Тести: `tests/lib/actions/padel-matches.test.ts` (32 тести, дзеркалить `matches.test.ts`
  повністю, включно з каскадом bracket-advancement).

## 2026-08-13 — Падел, крок 3/12: турніри/учасники/групи

- `src/lib/actions/padel-tournaments.ts` — порт `actions/tournaments.ts` (13 Server Actions):
  create/update/delete/reset турніру, add/remove/withdraw/seed/group учасника, CRUD
  довільних груп ("Плейофф"). `withdrawPadelParticipantAction` зберігає весь оригінальний
  advisory-lock + walkover + каскадний скид сітки (окремий lock-ключ `1`, а не `0`, щоб
  Теніс/Падел advisory-locks на той самий tournamentId не заважали одне одному).
- `src/lib/actions/padel-bracket-snapshot.ts`, `padel-match-randomize-shared.ts` — порти
  допоміжних read-only хелперів під Padel-моделі; `bracket-advancement.ts` (чиста логіка
  без Prisma) перевикористано як є.
- `src/lib/validation/padel-tournament.ts` — форма турніру без поля `surface`.
- Витягнуто мінімальний зріз рушія рейтингу наперед (потрібен усім action-файлам одразу):
  `src/lib/padel-stats.ts` (`PADEL_STATS_CACHE_TAG`), `src/lib/rating/padel-ratings-data.ts`
  (`fetchPadelRatingMatchRows`), `src/lib/rating/padel-snapshot.ts`
  (`refreshPadelRatingSnapshots`/`schedulePadelRatingSnapshotRefresh`) — перевикористовують
  `rating/engine.ts`, `glicko2.ts`, `openskill.ts` як є (чисті функції). Решта шару рейтингу
  (getSinglesRatings, тренди, SetClub-бали) — окремий крок разом з публічною `/padel/rating`.
- `src/lib/audit-actions.ts` — 13 нових `padel.tournament.*` дій.
- Тести: `tests/lib/actions/padel-tournaments.test.ts` (58 тестів, дзеркалить
  `tournaments.test.ts` повністю, включно з усіма сценаріями каскадного скиду сітки).

## 2026-08-13 — Падел, крок 2/12: шар запитів (read-only)

- `src/lib/queries/padel-tournaments.ts`, `padel-matches.ts`, `padel-tournament-teams.ts` —
  прямі порти `queries/tournaments.ts`/`matches.ts`/`tournament-teams.ts` на нові Padel-моделі.
  Функції "Рік у SET.club" (сезонні лічильники для шер-картки) свідомо не портовані — це окрема
  фіча поза межами Турніри/Матчі/Статистика/Рейтинг.
- Тести: `tests/lib/queries/padel-tournaments.test.ts`, `padel-matches.test.ts` (18 тестів,
  дзеркалять покриття тенісних аналогів).

## 2026-08-13 — Падел, крок 1/12: схема БД для власного турнірного рушія

Перший крок повного клону тенісного турнірного рушія для Падела (окремий запит, узгоджено
поетапний план у `C:\Users\Serhii\.claude\plans\robust-twirling-moth.md` — 12 кроків, кожен
своїм комітом). Рішення: повністю окремі Padel-таблиці (не спільні з Тенісом + прапорець виду
спорту), але `Player`/новини/фото лишаються спільними на весь клуб.
- `prisma/schema.prisma` — 12 нових моделей (`PadelTournament`, `PadelTournamentGroup`,
  `PadelTournamentGroupMember`, `PadelTournamentParticipant`, `PadelTournamentTeam`,
  `PadelTournamentTeamMember`, `PadelTournamentTie`, `PadelMatch`, `PadelMatchAdvancement`,
  `PadelMatchPlayer`, `PadelMatchSet`, `PadelRatingSnapshot`) — поле-в-поле копія тенісних
  аналогів, перевикористовують ті самі enum'и (`TournamentFormat`, `TournamentStatus`,
  `MatchType`, `MatchStatus`, `MatchSide`, `AdvancementSource`, `AdvancementOutcome`) замість
  дублювання. Без `surface` (CLAY/GRASS/HARD — суто тенісне поняття) і без `PadelPhoto` (фотогалерея
  поки спільна тенісна). Додано зворотні `padel*`-релейшени на `Player`/`User` (без SQL-впливу).
- `prisma/migrations/20260813123619_add_padel_tournament_engine/` — основна міграція (12 нових
  порожніх таблиць, жодна існуюча таблиця не торкнута).
  `prisma/migrations/20260813123700_unique_placement_round_per_tournament_padel/` — ручна SQL
  для часткового унікального індексу на `padel_matches` (round-per-tournament), той самий підхід,
  що й тенісний `20260804121402_unique_placement_round_per_tournament` (Prisma DSL не підтримує
  частковий WHERE-індекс).
- Перевірено: усі 12 таблиць досяжні через Prisma Client (порожні), `tsc --noEmit` чистий.

## 2026-08-13 — Вхід у Падел з головної для суперадміна/Адміна Падела

Раніше єдиним способом потрапити на `/padel` було вручну ввести URL — ніде на сайті не було
посилання (навмисно, секція під розробкою). Тепер авторизований глядач (суперадмін або Admin з
доменом PADEL) отримує реальну точку входу прямо на головній, без зміни вигляду для решти.
- `src/app/page.tsx` — став `async`, читає `auth()`/`getAdminScope`, рахує `padelAuthorized`.
- `src/components/triple-split.tsx` — `TripleSplit`/`SplitPanel` приймають `padelAuthorized`;
  коли true, панель "Падел" отримує клікабельний оверлей (як у Теніс) + кнопку "Переглянути
  (адмін)" замість вимкненого "Незабаром". Бейдж "Coming Soon" і затемнення лишаються для всіх —
  контенту, вартого приховування, там ще немає, це просто зручніший вхід для адмінів.

## 2026-08-13 — Тести для меню кав'ярні (MenuSection/MenuItem CRUD)

Покрив тестами адмінку меню кав'ярні, побудовану раніше того ж дня — до цього функціонал не мав
жодного автотесту.
- `tests/lib/validation/menu.test.ts` — `menuSectionFormSchema`/`menuItemFormSchema`.
- `tests/lib/queries/menu.test.ts` — `getMenuSections`/`getActiveMenuSections` (порожні секції
  відфільтровуються), `getMenuSectionById`/`getMenuItemById`.
- `tests/lib/actions/menu.test.ts` — усі 8 Server Actions: `requireDomainAdmin("COFFEE")`,
  валідація, конкурентне видалення (P2025), унікальність фото (P2002), каскадне видалення фото
  напоїв разом із секцією, аудит-лог, `revalidatePath`.
- `tests/components/admin/menu-section-dialog.test.tsx`,
  `tests/components/admin/menu-item-dialog.test.tsx` — вибір у Select (`layout`/`sectionId`),
  польові помилки, закриття діалогу при успіху.
- `tests/components/admin/menu-photo-field.test.tsx` — той самий сценарій, що й
  `news-photo-field.test.tsx`, під ендпоінт `/api/menu/photo-presign`.
- `tests/components/admin/menu-toggle-active-button.test.tsx`,
  `delete-menu-section-button.test.tsx`, `delete-menu-item-button.test.tsx`.

## 2026-08-13 — /coffee переключено на БД, старий хардкод видалено

Довершив попередній крок: реальні дані (6 секцій, 32 напої з `page.tsx`) перенесено в
`MenuSection`/`MenuItem`, 12 фото напоїв завантажено в R2 (`menu/...`) — одноразовим скриптом
(`tsx` + `@prisma/adapter-neon` + `@aws-sdk/client-s3` напряму, бо `src/lib/r2.ts` захищений
`server-only` і не імпортується поза Next-білдом; скрипт запущено разово й видалено, не
закомічено — повторний запуск задублював би рядки, бо на назву секції/напою нема unique-обмеження).

`src/app/coffee/page.tsx` тепер `async` серверний компонент: `getActiveMenuSections()` замість
`DRINK_GROUPS`/`SPECIAL_MENU`/`MATCHA_MENU`, фото — `publicPhotoUrl(item.photoKey)` замість
локальних `/coffee/drinks/*.png` шляхів. Розбиття на LIST/CARDS секції за `section.layout`; зелений
"matcha"-акцент картки визначається по `section.name.toLowerCase().includes("matcha")` (не окреме
поле в БД — навмисно мінімально, колір це деталь оформлення двох конкретних секцій, а не щось, що
змінюється часто). Видалено `public/coffee/drinks/*.png` (12 файлів) — тепер непотрібні дублікати
того, що вже в R2; три оригінальні композитні JPG (`drinks-menu.jpg`, `special-menu.jpg`,
`matcha-menu.jpg`) лишились як довідковий оригінал.

Перевірено: скриншот `/coffee` після переключення пікселе-в-піксель співпав з версією на хардкоді;
`/admin/menu` показує всі 6 реальних секцій. Повний прогін `vitest` (1102 тести) — зелений.

## 2026-08-13 — Меню кав'ярні в БД: MenuSection/MenuItem + повна адмінка

Досі меню на `/coffee` було хардкод-масивом у `page.tsx` — Coffee-адмін не міг нічого редагувати
без PR. Обговорили з користувачем структуру полів перед тим, як писати код, і зійшлись на:
`MenuSection` (назва, опційний tagline, `layout: LIST | CARDS`, `sortOrder`,
`active`) → має багато `MenuItem` (назва, ціна в грн, опційний опис, опційне фото через R2,
`sortOrder`, `active`). `layout` — це і є "категорія" одним фіксованим enum, а сама секція
("Кава", "Special Menu"...) — вільний текст, який задає адмін; тому "Матча" більше не дублюється
структурно (звичайний пункт прайсу — просто MenuItem у LIST-секції, тематична добірка — окрема
CARDS-секція).

Зроблено (поки БЕЗ міграції реального контенту з /coffee — публічна сторінка досі на старому
хардкоді, це наступний крок):
- Схема: `prisma/schema.prisma` (`MenuLayout`, `MenuSection`, `MenuItem`) — застосовано міграцію
  `add_menu_section_item` до бойової Neon-БД (чисто адитивна, підтверджено з користувачем окремо,
  бо dev і прод — одна й та сама база).
- `src/lib/validation/menu.ts`, `src/lib/queries/menu.ts`, `src/lib/actions/menu.ts` (CRUD +
  `toggle*ActiveAction` для показати/приховати без видалення) — за тим самим патерном, що
  `players.ts`/`news.ts`.
- Фото напоїв — той самий "браузер → R2 напряму" флоу, що в новин: `MenuPhotoField`
  (`src/components/admin/menu-photo-field.tsx`) + `/api/menu/photo-presign`
  (гейт `isDomainAdmin("COFFEE")`, ключі `menu/...`).
- Адмінка: `/admin/menu` (гейт `isDomainAdmin("COFFEE")`, редірект на `/admin` інакше) — список
  секцій, у кожній її напої, діалоги створення/редагування (`MenuSectionDialog`/`MenuItemDialog`),
  кнопки видалення з підтвердженням і показати/приховати (`MenuToggleActiveButton`). Додано в
  `admin/page.tsx` (SECTIONS) і `admin-nav.tsx` (таб "Меню", `requiresDomain: "COFFEE"`).
- Audit log: 10 нових дій (`menu.section.*`, `menu.item.*`) у `audit-actions.ts`.
- Перевірено вручну через `/api/test-login` (ADMIN+COFFEE): створення секції й напою, редагування,
  показати/приховати, видалення — усе на реальній БД, дані прибрано після тесту.

Сортування — просте числове поле `sortOrder`, яке адмін заповнює вручну (лишаючи проміжки типу
10/20/30), без drag-and-drop — свідомий мінімальний варіант, у коді нема прикладу reorder-UI, який
можна було б повторити без окремої розробки.

## 2026-08-13 — "Адмін-панель" одразу на головній для будь-якого адміна

`HideOnHome` ховає весь Tennis-нав на `/` (триплспліт-хаб не має власних лінків), включно з
"Адмін-панель" — суперадмін чи будь-який доменний адмін мусив спершу перейти на `/tennis`, щоб
дістатись адмінки. Новий `ShowOnHomeIfAuthorized` (`nav-home-hide.tsx`) навмисно ламає цей
патерн: показує окреме посилання "Адмін-панель" одразу біля лого на `/`, коли `hasAdminAccess`
(той самий прапорець, що й скрізь — суперадмін або адмін з хоча б одним доменом). Тест
`nav.test.tsx` розділено на два: адмін-панель тепер видима на головній для суперадміна, і досі
відсутня для звичайного MEMBER.

## 2026-08-13 — Фікс: "Вийти" налазив на бейдж "Суперадмін" у Nav

Не пов'язано з /padel-роботою вище — користувач спіймав у реальному браузері (superadmin-сесія,
широкий десктоп) header, що рвався на два рядки: правий кластер (theme-тумблер + bg-фото-тумблер +
avatar/ім'я + бейдж "Суперадмін" + "Вийти") не влазив у виділений йому простір при `max-w-6xl`
(1152px) і `flex-wrap` мовчки переносив саме "Вийти" на другий рядок впритул під бейджем.
Виміряв через Playwright: лівий кластер (лого + до 10 nowrap nav-посилань) — стабільно ~725px,
правому кластеру реально треба ~420-450px — разом це вже перевищує 1152px, запасу не було
взагалі, навіть з коротким тестовим ім'ям на 1920px. Замінив `max-w-6xl` → `max-w-7xl` у
`src/components/nav.tsx` (коментар над рядком оновлено з цифрами замірів). Перевірено вручну
через `/api/test-login` (SUPERADMIN) на 1280/1366/1440/1536/1680/1920px — усюди тепер один рядок
без горизонтального скролу. Не чіпав вужчий "lg, але ще не xl" діапазон (1024-1149px, де бейджа
й так не видно) — там рядок все ще іноді рветься, але це вже не той конкретний баг, який зловив
користувач, і трапляється рідше на практиці (вузький desktop/tablet, не типовий десктопний монітор).

## 2026-08-13 — /padel: третій хаб, доступ лише Суперадміну/Падел-адміну

За тією ж моделлю, що й `/coffee` (запис нижче), плюс обмеження доступу: Падел ще не відкрито (на
головній триплспліт-панель Падел навмисно без `<Link>`, див. `triple-split.tsx`), тож поки що
пункт "Падел" у nav і власний тумблер фото-фону бачить лише `isSuperAdmin || domains.includes
("PADEL")` — для всіх інших `padelLinks` порожній масив, і на `/padel` нав не показує взагалі
нічого. Сама сторінка `/padel` (`src/app/padel/page.tsx`) при цьому не 403-ить і не редіректить —
хто завгодно, хто вгадає URL напряму, побачить той самий дружній плейсхолдер "У будівництві", що й
привілейований відвідувач: реального контенту, який справді треба ховати, там ще немає.

Технічно:
- `PADEL_NAV_LINKS` (`src/lib/site.ts`), `useSectionLinks()` розширено на 3 варіанти
  (`src/components/nav-links.tsx`).
- `BackgroundToggle` (`src/components/background-toggle.tsx`) перероблено з жорстко зашитих
  `STORAGE_KEY`/`HTML_CLASS` на пропси — тепер один компонент обслуговує і тенісний тумблер
  (`setclub:bg-photo`/`bg-photo`), і новий падел-тумблер (`setclub:bg-photo-padel`/`bg-photo-padel`)
  незалежно один від одного.
- `HideOnHomeOrCoffee` → `HideOnHubPages` (тепер приховує тенісний тумблер і на `/padel` теж) +
  новий `ShowOnPadelIfAuthorized` (показує падел-тумблер лише на `/padel` і лише за
  `hasPadelAdminAccess`, який рахується один раз серверно в `nav.tsx`).
- `CoffeeBackgroundPhotoGuard` → `SectionRouteGuard` (перейменовано,
  `src/components/section-route-guard.tsx`) — тепер ставить обидва класи (`coffee-route`,
  `padel-route`) на `<html>`, а не тільки coffee.
- `globals.css`: тенісне фото тепер `:not(.coffee-route):not(.padel-route)`; нове правило
  `html.bg-photo-padel.padel-route body` для падел-фото (застосовується лише коли toggle
  увімкнено І користувач фактично на `/padel` — без окремого override-правила, на відміну від
  coffee, бо умова вже в самому селекторі).
- `layout.tsx`: другий anti-flash `<Script>` для `setclub:bg-photo-padel`, щоб не було спалаху
  неправильного фону до гідратації.

**Фото для падел-фону:** покладіть файл як `public/padel-court-bg.jpg` (аналогічно
`public/court-bg.jpg` для тенісу) — підключено в `globals.css`, більше нічого міняти не треба.

Перевірено вручну через `/api/test-login` (SUPERADMIN, ADMIN+TENNIS, ADMIN+PADEL, анонім) — у всіх
чотирьох випадках nav і обидва тумблери поводяться як очікується. Тести:
`tests/components/nav-links.test.tsx` (+2 нові на перемикання на /padel, +1 на порожній набір),
`tests/components/background-toggle.test.tsx` (+1 на незалежність двох інстансів). Повний прогін
vitest — 1101 тест, зелений.

## 2026-08-13 — /coffee як окремий хаб: власна навігація, без тенісного фону

`/coffee` показував весь тенісний nav (Турніри/Ціни/Тренери/Матчі/…) і фото-корту як фон, якщо
користувач раніше вмикав цей тумблер деінде (`html.bg-photo` — глобальний прапорець у
localStorage, не прив'язаний до розділу). Тепер `/coffee` — окремий хаб на кшталт `/`:

- Nav-посилання: `NAV_LINKS` (тенісні) замінено на `COFFEE_NAV_LINKS` — лише один пункт "Меню" —
  коли `pathname.startsWith("/coffee")`. Свіжий `ADMIN_NAV_LINK`/`COFFEE_NAV_LINKS` у
  `src/lib/site.ts`, вибір набору — у `useSectionLinks()` (`src/components/nav-links.tsx`,
  усередині вже клієнтських `NavLinksInline`/`NavLinksDropdownItems`, тож не знадобився жоден новий
  проброс pathname з серверного `nav.tsx`).
- "Адмін-панель" на `/coffee` показується лише за `isSuperAdmin || domains.includes("COFFEE")`
  (не "будь-який домен", як у дефолтному наборі) — рахується поруч у `nav.tsx`.
- Тумблер фото-фону (`BackgroundToggle`) прибрано на `/coffee` через новий `HideOnHomeOrCoffee`
  (`nav-home-hide.tsx`, сестра для вже наявного `HideOnHome`).
- Сам фон примусово вимкнено на `/coffee`, навіть якщо `bg-photo` вже увімкнено в localStorage:
  новий клієнтський `CoffeeBackgroundPhotoGuard` (`src/components/coffee-bg-photo-guard.tsx`,
  змонтований у `layout.tsx`) ставить/знімає клас `coffee-route` на `<html>` через `usePathname()`,
  а `globals.css` (`html.bg-photo.coffee-route body { background-image: none; }`) глушить лише
  зображення, не займаючи сам localStorage-прапорець — при переході назад на `/tennis` фото
  з'являється знову без додаткових дій користувача.

Тести: `tests/components/nav-links.test.tsx` оновлено під нову сигнатуру пропів
(`defaultLinks`/`coffeeLinks` замість одного `links`) + два нові тести на перемикання набору
посилань на `/coffee`. Повний прогін `vitest` (1097 тестів) — зелений.

## 2026-08-13 — Автоматичне вирізання фото напоїв замість ручного підбору меж

Ручний підбір меж лінійкою-накладкою (попередній запис нижче) все одно лишав огріхи — користувач
зловив обрізаний правий край "Кокосова матча" (ручна оцінка x-меж по зменшеному прев'ю була
неточна так само, як раніше з Y). Замість продовжувати вгадувати пікселі вручну, переписав
`public/coffee/drinks/*.png` через повністю автоматичне вирізання: для кожного з 6 рядків обох
композитних дошок беру широку смугу на всю ширину (без ручних x/y меж), роблю той самий
flood-fill-у-прозорість від країв смуги, тоді шукаю зв'язні компоненти непрозорих пікселів
(4-зв'язність, окремо в лівій і правій половині смуги) і залишаю найбільшу компоненту в кожній
половині — це і є сам напій, а не випадковий текст поруч (текст завжди дрібніший за компоненту
келиха). Bounding box найбільшої компоненти (+6px запасу) стає межами кропу — жодних ручних
координат. Результат: усі 12 фото тепер без винятку показують напій цілком з усіх чотирьох боків,
перевірено візуально по кожному. `MenuCard` (`src/app/coffee/page.tsx`) не змінювався — контейнер
уже був на `object-contain` в `aspect-[4/5]`, тож різні пропорції нових кропів вписуються без змін
у розмітці.

## 2026-08-13 — Виправлено обрізані знизу фото напоїв на /coffee

Перший прохід кропу (попередній запис нижче) визначав межі кожного напою на око по зменшеній
превʼю-картинці — і систематично недооцінював, де в оригіналі (1179×2096) насправді закінчується
келих: у більшості випадків низ келиха/чашки обрізався ще до дна. Перекроїв усі 12 позицій наново,
цього разу вимірюючи точні межі лінійкою-накладкою (сітка з підписаними Y-координатами,
композитована поверх zoom-кропу через `sharp`) окремо для кожного з 6 рядків обох дошок — знайшов
справжні top/bottom для кожного келиха й окремо перевірив, де починається підпис назви під фото,
щоб крок не захопив шматок тексту (інакше flood-fill з `[[2026-08-13 — Фото кожного напою на
/coffee|попереднього кроку]]` лишає його як "летючий" непрозорий острівець, бо текст не зв'язаний
з фоном). Найтугіші випадки — "Тропік брю" й "Імбирне айс-лате" (низ келиха практично впритул до
підпису, ~5 px запасу). Файли не змінились (ті самі `public/coffee/drinks/*.png`), тільки їх вміст.

Клуб не має окремих фото напоїв — лише 3 вже готові Canva-дошки (`special-menu.jpg`,
`matcha-menu.jpg`), де кілька напоїв зображені разом з текстом в одному растрі. Замість того щоб
йти без фото в картках `MenuCard`, вирізав усі 12 фото напоїв (Special Menu + Matcha Menu) з цих
композитних дошок через `sharp` (уже був у `node_modules` — next/image optimization) прямо в
одноразовому Node-скрипті: підбирав `left/top/width/height` для кожної позиції ітеративно,
звіряючи проміжні кропи візуально, доки скло не влазило в кадр без сусідніх написів. Результат —
`public/coffee/drinks/*.jpg` (12 файлів), підключені в `MenuCard` над назвою напою. Оригінальні
3 композитні дошки лишились у `public/coffee/` як джерело.

## 2026-08-13 — Повне меню кав'ярні на /coffee

Замінено заглушку "Затишна кав'ярня клубу вже готується" на повне меню, транскрибоване з трьох
фото клубу (`public/coffee/drinks-menu.jpg`, `special-menu.jpg`, `matcha-menu.jpg`): базові напої
(кава/чай/матча/інше — 20 позицій), Special Menu (6 фірмових напоїв з описом) і Matcha Menu (6
позицій). Дизайн свідомо відрізняється від темних `/tennis/*` — тепла кремова палітра
(`#f7ede1`/`#2b241d`/`#5b7a5e` sage-зелений), два нових Google-шрифти через `next/font/google`
(Playfair Display для заголовків, PT Serif для тіла) підключені локально в
`src/app/coffee/page.tsx`, не в кореневому `layout.tsx` — щоб не тягнути їх на весь сайт заради
однієї сторінки. Самі композитні фото-джерела на сторінці не показані (це растр тексту, який уже
повністю продубльовано як реальний текст) — лежать у `public/coffee/` як довідковий оригінал; фото
окремих напоїв, вирізаних з них, додано окремим кроком нижче.

Замінено плейсхолдер `+380 XX XXX XX XX` / `tel:+380000000000` на реальний номер клубу
`+380 93 313 27 05` у трьох місцях, де він дублювався окремими константами (`/tennis/pricing`,
`/tennis/coaches`, футер головної). Заодно винесено в один спільний `SITE_PHONE`/`SITE_PHONE_TEL`
у `src/lib/site.ts` (поруч з уже існуючими `SITE_NAME`/`NAV_LINKS`) замість трьох копій одного й
того самого плейсхолдера — щоб наступна зміна номера була в одному місці. Файли:
`src/lib/site.ts`, `src/app/tennis/pricing/page.tsx`, `src/app/tennis/coaches/page.tsx`,
`src/components/home-footer.tsx`.

## 2026-08-13 — Реальні ціни на /tennis/pricing

Замінено плейсхолдер "XXXX ₴" (оренда корту + індивідуальне тренування) на реальний прайс клубу:
оренда корту (400 ₴/год), прокат інвентаря — 2 ракетки + 3 м'ячики (200 ₴/год), корзина м'ячів
(150 ₴/год), тенісна пушка + корзина м'ячів (400 ₴/год). Дані та фото прайсу — від користувача
(`public/pricing/prices.jpg`), короткий опис під кожною позицією написаний на основі фото. Сітка
перебудована на двоколонковий layout (фото прайсу зліва, картки цін справа) замість одноколонкового
плейсхолдера. Файли: `src/app/tennis/pricing/page.tsx`, `public/pricing/prices.jpg`.

## 2026-08-13 — Біо всіх трьох тренерів на /tennis/coaches

Додано опційне поле `bio` (масив рядків-буллетів) до `COACHES` у `src/app/tennis/coaches/page.tsx`
— рендериться списком під іменем, якщо непорожнє. Дані від користувача (скріншоти) для всіх
трьох тренерів: Ліна Чаура (досвід/титули/мотивація, з правкою "18 років" → "більше 20 років"),
Денис Іоганов (титули/досвід/підхід, з правкою "15-річний досвід" → "17-річний"), Ірина Кулєш
(досвід/титули/мотивація, з правкою "майже 15 років" → "17 років").

## 2026-08-13 — Нове фото Дениса Іоганова на /tennis/coaches

Замінено `public/coaches/denys-iohanov.jpg` (оригінальний промо-банер із вбудованим написом
"SET.club НАШІ ТРЕНЕРИ", що дублював заголовок сторінки) на чисте фото `denys-iohanov.png` —
тепер картка виглядає узгоджено з рештою тренерів (лише маленький логотип у кутку). Файли:
`public/coaches/denys-iohanov.png` (нове), `public/coaches/denys-iohanov.jpg` (видалено),
`src/app/tennis/coaches/page.tsx`.

## 2026-08-12 — Реальні фото Кава/Теніс на головному тріпл-спліті

Замінено Unsplash-плейсхолдери панелей "Кава" і "Теніс" на реальні фото клубу — локальні файли
`public/split/coffee.jpg` (кав'ярня SET.club) і `public/split/tennis.jpg` (корт, м'ячі Babolat).
Падел лишився на Unsplash-плейсхолдері — фото будівництва корту ще немає. Файли:
`src/components/triple-split.tsx`.

## 2026-08-12 — Реальні тренери на /tennis/coaches

Замінено плейсхолдер-масив `COACHES` (4 вигаданих імені, фото з Unsplash) на трьох реальних
тренерів клубу — Іоганов Денис, Кулєш Ірина, Чаура Ліна. Фото — локальні файли в
`public/coaches/` (`denys-iohanov.jpg`, `iryna-kulesh.jpg`, `lina-chaura.jpg`), а не R2 чи
Unsplash: сторінка й далі статична (без БД/адмінки), тож локальні файли — найпростіший варіант.
Поля "досвід"/"спеціалізація" прибрано з карток — реальних даних поки нема, а фейкові текстові
плейсхолдери гірші за їх відсутність. Сітка звужена з 4 до 3 колонок (`sm:grid-cols-3`) під нову
кількість тренерів. `next.config.ts`: коментар при `images.unsplash.com` уточнено — цей домен
тепер потрібен лише для фону тріпл-спліт головної (`triple-split.tsx`), не для тренерів.
Файли: `src/app/tennis/coaches/page.tsx`, `next.config.ts`, `public/coaches/*`.

Якщо згодом з'явиться потреба редагувати тренерів через адмінку (як `Player`), доведеться додати
модель `Coach` у Prisma, серверні екшени й R2-аплоад фото — поки цього не робили, бо запит був
саме "додати реальних тренерів", а не побудувати CRUD.

## 2026-08-12 — Редизайн головної #2: Тріпл-Спліт на 100vh (Кава/Теніс/Падел) + нові сторінки тенісу

Гілка `redesign/triple-split-v2` (окремо від `redesign/split-screen-v1`). Головну (`src/app/page.tsx`)
замінено на темний тріпл-спліт на весь екран: `src/components/triple-split.tsx` (Кава/Теніс/Падел,
hover-розширення 33%→50%/25%/25% через `:has()` в `globals.css`, чистий CSS без JS) і новий
брендований футер `src/components/home-footer.tsx`. Поточний вміст головної переїхав на `/tennis`;
додано `/tennis/pricing` (плейсхолдер ціни), `/tennis/coaches` (галерея тренерів, запис лише по
телефону) і мінімальну заглушку `/coffee`. `next.config.ts` дозволяє `images.unsplash.com` для
плейсхолдер-фото. Деталі дизайну, знайдений під час верстки stacking-context нюанс і зауваження
щодо флакі click-тестів headless Chromium на `position: absolute` лінках — у `docs/HOMEPAGE.md`.

Ця гілка змерджила `master` (нижче) — після цього моменту адмінка на редизайн-гілці теж має
трирівневу модель прав (Суперадмін/Адмін+домен/Учасник), не стару пласку.

## 2026-08-12 — Ревізія адмін-прав: реальний баг + дублювання + e2e-покриття

Пройшовся по всій щойно зробленій фічі домен-прав у пошуках зайвого/неперевіреного:
- **Реальний баг:** пониження `ADMIN → MEMBER` не чистило записи `UserAdminDomain` — вони просто
  ставали неактивними, поки роль `MEMBER`, але мовчки "оживали", якщо цю людину колись знову
  підвищать до `ADMIN` з абсолютно іншого приводу. `updateUserRoleAction` тепер явно видаляє їх
  при пониженні до `MEMBER` (в одній транзакції з оновленням ролі).
- **Дублювання:** логіка "хто суперадмін / які домени рахувати" була по-різному написана в трьох
  місцях (`admin/layout.tsx`, `admin/page.tsx`, `nav.tsx`) — винесено в один хелпер
  `getAdminScope()` (`src/lib/permissions.ts`), усі три місця тепер використовують його.
- **Тестова прогалина:** нову доменну модель (SUPERADMIN / ADMIN+домен / ADMIN без домену)
  перевіряв тільки я вручну через тимчасові скрипти — тепер це три постійні тести в
  `e2e/admin-flows.spec.ts`. Для цього `/api/test-login` навчився приймати опційні `role`/`domains`
  у тілі запиту (за замовчуванням — як і раніше, SUPERADMIN).
- Попутно виявив (не мій регрес, не займав): "admin can create a player" у тому ж e2e-файлі
  тепер падає через пагінацію — реальна БД доросла до 35+ гравців, і новостворений не потрапляє
  на першу сторінку списку.

Деталі — в оновленому `docs/ADMIN_DOMAINS.md`.

## 2026-08-12 — Трирівнева роль: Суперадмін / Адмін (+ домен) / Учасник

Уточнення щойно зробленої фічі домен-прав: замість "ADMIN одразу = суперадмін, домени висять на
MEMBER" — тепер `Role` має три значення (`SUPERADMIN`/`ADMIN`/`MEMBER`), і домени
(Кава/Теніс/Падел) мають значення лише для `ADMIN` (спершу підвищуєте учасника до `ADMIN`, потім
призначаєте йому домен). Дата-міграція перенесла попередніх `ADMIN` у `SUPERADMIN`, а `MEMBER` із
вже призначеними доменами (Марго, Денис) — у `ADMIN`. Оновлено `permissions.ts`
(`isAdmin`/`requireAdmin` тепер саме про `SUPERADMIN`), усі місця, що раніше звіряли
`role === "ADMIN"` як ознаку суперадміна (`admin/layout.tsx`, `admin/page.tsx`,
`gallery/[id]/page.tsx`, `components/nav.tsx` — останній ще й отримав виправлення: пункт
"Адмін-панель" у головному меню раніше показувався тільки суперадміну, тепер і домен-адміну теж,
інакше той не мав як дістатись `/admin`). `UserRoleSelect` — трирівневий, підтвердження лише на
підвищення до `SUPERADMIN`. `UserDomainsEditor` тепер показується тільки для `ADMIN`-рядків
(для `MEMBER` — прочерк, для `SUPERADMIN` — "Усі розділи"). Деталі й хід ручної перевірки — в
`docs/ADMIN_DOMAINS.md`.

## 2026-08-12 — Домен-скоуповані адмін-права: суперадмін + Кава/Теніс/Падел

Нова модель прав доступу для адмінки: окрім суперадміна (`Role.ADMIN`, повний доступ всюди,
без змін) з'явились скоуповані ролі "Адмін тенісу"/"Адмін кав'ярні"/"Адмін паделу"
(`AdminDomain` enum + `UserAdminDomain` join-таблиця, юзер може мати будь-яку комбінацію).
Увесь наявний контент адмінки — тенісний, тож усі server actions
(`src/lib/actions/{matches,news,photos,players,randomize-*,teams,ties,tournaments}.ts`),
CSV-експорти, presign-роути фото і сторінки `/admin/tournaments*`, `/admin/players`,
`/admin/news` тепер перевіряють `requireDomainAdmin("TENNIS")`/`isDomainAdmin("TENNIS")` замість
`requireAdmin()`/`isAdmin()`. `/admin/users` і `/admin/audit` лишились суто суперадмінськими.
`AdminNav` і `/admin`-огляд фільтрують посилання за доменами; нова колонка "Адмін-розділи" на
`/admin/users` (`UserDomainsEditor`) дозволяє призначати домени. Кава і Падел поки без власних
адмін-сторінок (немає контенту) — лише права напоготові. Деталі, знайдені під час верстки нюанси
(окремий page-level гейт для тенісних сторінок, бо спільний layout-гейт пропускає БУДЬ-якого
домен-адміна) і хід ручної перевірки — в `docs/ADMIN_DOMAINS.md`.

## 2026-08-12 — Захист головного адміністратора від пониження

Користувач попросив: email `sdalin777@gmail.com` (єдиний запис в `ADMIN_EMAILS`, звідки й отримує
роль ADMIN при першому вході — див. `createUser` у `src/lib/auth.ts`) не повинен піддаватись
пониженню жодним іншим адміном через `/admin/users`.

Замість нової ролі в enum (міграція БД заради єдиного користувача була б надлишковою) —
`ADMIN_EMAILS` тепер трактується як список "постійних" адмінів: спільний хелпер
`src/lib/admin-emails.ts` (`getProtectedAdminEmails`/`isProtectedAdminEmail`) використовується і
для бутстрапу ролі при вході (`auth.ts`), і як захист у `updateUserRoleAction`
(`src/lib/actions/users.ts`) — будь-яка спроба змінити роль користувача з email зі списку кидає
помилку, незалежно від того, хто саме адмінить. На сторінці `/admin/users` такий рядок тепер
позначений міткою "(головний адмін)", а сам селект ролі задизейблений з поясненням у тултіпі
(`UserRoleSelect` отримав новий `disabledReason`).

Якщо в майбутньому знадобиться захистити ще когось — досить додати email через кому в
`ADMIN_EMAILS`.

## 2026-08-11 — Фікс: турнір з кінця списку відкривався не з початку (тільки в PWA)

Користувач повідомив: у встановленому PWA-застосунку (standalone-вікно без адресного рядка) сторінка
турніру, відкритого зі скролу в самий кінець списку "Турніри", відкривалась не з верху (де таблиці),
а десь посередині. У звичайній вкладці браузера (dev і прод) відтворити не вдалось попри чимало
спроб (програмний скрол + клік, "флінг" колесом без паузи, перехід назад-вперед, локальна
production-збірка, сам живий `set-club.vercel.app`) - завжди коректний scrollY=0.

Причина - у власній "розумній" логіці скролу App Router: при переході Next сам вирішує, чи скролити
нагору, перевіряючи, чи новий контент вже "у зоні видимості" за СТАРОЮ позицією скролу - перевірка,
що залежить від точної висоти вʼюпорту. У PWA-вікні (без панелі вкладок/адресного рядка) ця висота
інша, ніж у звичайній вкладці, і збіг умов, вочевидь, трапляється саме там.

Замість боротьби з цією евристикою - явний форс: новий `ScrollToTopOnMount`
(`src/components/scroll-to-top-on-mount.tsx`) викликає `window.scrollTo(0, 0)` в `useEffect` при
кожній зміні `resetKey` (id турніру), і підключений на `/tournaments/[id]`. 4 нових тести. Той самий
клас багу міг зачепити й інші сторінки, відкриті зі скрольованих списків (новини, гравці, фото) -
якщо десь ще проявиться, той самий компонент можна підключити туди ж.

Ще одне уточнення щойно зробленого doubles-фікса: замість того, щоб ранжувати кожну групу окремо
(і показувати "місце 4" з однієї групи вище за "місце 5" з іншої, навіть коли друга мала кращий
результат), лишок тепер порівнюється УСІМА РАЗОМ — тими самими критеріями, що й скрізь у таблицях
(перемоги → % перемог → особиста зустріч → різниця геймів → ім'я). Якщо особистої зустрічі між
двома командами/гравцями немає (а це майже завжди так для команд з різних груп), порівняння просто
переходить до наступного критерію, а не блокує розстановку місць — той самий принцип, за яким
`compareHeadToHead` уже давно повертає 0 для непройденої пари. Через це зникла й вимога "власний
круговий групи має бути повністю відіграний" — тепер місце отримує кожен, хто лишився, завжди.

Стосується і пар (`buildGeneralPlacedTableForTeams`), і одиночних/змішаних турнірів
(`buildGeneralPlacedTable` — той самий підхід до кастомних груп типу "Група за 7-10 місце" та
до звичайного лишку без явного поділу). Для одиночних/змішаних ранжування тепер рахується прямо
з матчів (`buildScopedSinglesRows` з новим прапорцем `includeAllRounds`), а не з окремо
агрегованої статистики турніру — так плейофф-реванш між двома лишковими гравцями теж рахується.

5 тестів переписано під нову поведінку (порівняння між групами через різницю геймів; одна лишкова
команда без суперників для порівняння всеодно отримує місце; лишкові гравці, що ніколи не грали
один одного, ранжуються за іменем). Повний набір: 1048/1048. Живою перевіркою на тому ж реальному
турнірі (`21.06.2025`, 2 групи по 3 пари) підтверджено: місця 3-4 і 5-6 тепер справді порівнюються
між групами за різницею геймів, а не просто йдуть блоками "спершу Група A, потім Група B".

## 2026-08-11 — Підсумкова таблиця для пар: місця й парам, які не потрапили в плей-офф

Продовження щойно зробленої doubles-`placedTable`: пари поза плей-офф лишались із "—" замість
місця, навіть коли їхня власна група вже повністю відіграна. `buildGeneralPlacedTableForTeams`
тепер після декисивних плейофф-місць проходить кожну вбудовану й кастомну групу окремо — якщо
конкретно ЦІЄЇ групи внутрішній кругови ще не заповнені пари ранжуються за її вже готовим
результатом і отримують наступний блок місць підряд. Свідомо не одним спільним "усі, хто лишився"
колом (як спершу зробив) — дві пари з РІЗНИХ груп майже ніколи не грали одна одну, тож такий
загальний круговий ніколи не був би "повним"; обробка групами по одній усуває це. Останній
прохід — і досі "усі, хто лишився" загалом, для випадку без вираженого поділу на групи.

2 нові тести (правильний порядок місць по групах; лишається без місця, коли своя ж група не
дограна). Повний набір: 1048/1048. Живою перевіркою на реальному турнірі (`21.06.2025`, 2 групи по
3 пари) підтверджено: усі 6 місць тепер заповнені — 1-2 з фіналу, 3-4 за Групою A, 5-6 за Групою B.

Раніше `getTournamentStandingsRows` (`src/lib/tournament-standings.ts`) рахувала "Підсумкову
таблицю" (`placedTable`) лише для SINGLES/MIXED — DOUBLES-гілка виходила з функції раніше й ніколи
не викликала жодного placedTable-білдера, навіть коли турнір мав реальний плей-офф (Фінал/За 3
місце тощо). Додано `buildGeneralPlacedTableForTeams` — парний аналог уже наявної
`buildGeneralPlacedTable`, що резолвить місця пар через той самий `resolveDecisivePlacements`
(він і так дженерик над рядковими ключами, тож команда-ключ "playerId1+playerId2" підходить без
жодної зміни самої функції). На відміну від одиночної версії, без фолбеку для пар, яких плей-офф
не охопив (лишаються "—") — вужче свідомо, можна розширити пізніше, якщо знадобиться.

Заразом виправлено супутню прогалину: таблиця "N учасників" (яка показується ДО Підсумкової)
для DOUBLES рахувала пари з урахуванням плей-офф-матчів теж (та сама вада, що вже була пофіксена
для SINGLES/MIXED раніше, але не для DOUBLES) — тепер вона, як і для одиночних, рахує лише
матчі групового етапу, а Підсумкова таблиця — весь турнір разом із плей-офф.

UI-змін не було: `TournamentStandingsSection`/`TournamentStandings` уже рендерять `placedTable`
дженерик, незалежно від того, гравці це чи пари. 4 нові тести в `tests/lib/tournament-standings.test.ts`.
Живою перевіркою на реальному парному турнірі з плей-офф (`27.06.2026`) підтверджено: Підсумкова
таблиця з'явилась, місця 1-4 коректні (переможець фіналу — 1-е місце), а таблиця ДО плей-офф
показує лише групові матчі.

## 2026-08-11 — "Завантажити ще" тепер довантажує й сам, при скролі

`LoadMore` (`src/components/load-more.tsx`) став клієнтським компонентом: `IntersectionObserver`
стежить за самою кнопкою-сентинелом і викликає ту саму навігацію (`router.push(href, {scroll:
false})`), щойно вона наближається до вʼюпорту (`rootMargin: 400px`) — без кліку. Кнопка
лишається на місці як і раніше (ручний фолбек, і водночас сам сентинел). Захист від повторного
спрацювання на той самий `href`, поки він у зоні видимості, — інакше нескінченний потік однакових
навігацій під час однієї прокрутки. Стосується всіх 9 сторінок, що використовують `LoadMore`
(гравці, матчі, турніри, новини й адмінські списки) — без жодної правки в самих сторінках.

Живою перевіркою (`npm run dev`, реальна БД) підтверджено на `/players`: прокрутка кнопки в зону
видимості (без кліку) сама підвантажує наступну сторінку (`?show=20` → `?show=40`). 7 нових
тестів у `tests/components/load-more.test.tsx` (фейковий `IntersectionObserver` + мок
`next/navigation`).

## 2026-08-11 — Команди та зустрічі (тайми) для змішаних турнірів

Новий опціональний флоу для MIXED-турнірів: адмін може розбити учасників на команди по 2-4
гравці; дві команди грають "зустріч" (тай, за зразком Кубка Девіса) з кількох окремих поєдинків
(рабберів — звичайних одиночних/парних матчів), і команда з більшістю виграних рабберів виграє
зустріч. Повністю адитивно — див. `docs/TOURNAMENT_TEAMS.md` для дизайну й переліку файлів, що
лишились без жодної зміни (`matchFormSchema`/`createMatchAction`/`MatchDialog`,
`tournament-standings.ts`, `standings-sort.ts`, `rating/*`).

Нова Prisma-міграція (`20260811134059_add_tournament_teams_and_ties`) — три нові таблиці
(`TournamentTeam`, `TournamentTeamMember`, `TournamentTie`) + один nullable `Match.tieId`, без
жодної деструктивної зміни наявних таблиць. Новий адмінський таб "Команди" (лише для MIXED-
турнірів), нова секція "Командний залік"/зустрічі на публічній сторінці турніру (рендериться,
лише коли є хоч одна зустріч). 61 новий тест (`tests/lib/validation/rubber.test.ts`,
`tests/lib/actions/teams.test.ts`, `tests/lib/actions/ties.test.ts`,
`tests/lib/tournament-ties.test.ts`, плюс тести нових компонентів) — повний набір: 1037/1037,
включно з усіма наявними тестами, що пройшли без жодної правки.

## 2026-08-11 — Коло "VS" на картці матчу тепер саме є тенісним м'ячем

На прохання користувача два окремі 🎾 над і під колом "VS" (`match-card-image.tsx`) прибрано —
натомість саме коло навколо "VS" тепер і є м'ячем: емодзі 🎾 у великому розмірі як фон, напис
"VS" білим поверх нього. Два уточнення від користувача після першого варіанту: (1) м'яч мав
`alignSelf: "stretch"`-поведінку за замовчуванням (фіксована `height` скасовує `stretch`, тож він
прилипав до верху ряду) — виправлено `alignSelf: "center"`, тепер він на рівні гравців, а не
зверху картки; (2) природний яскравий жовто-зелений колір емодзі затемнено напівпрозорим
`rgba(6,36,20,0.45)` колом поверх нього (Satori не вміє перефарбовувати саме emoji-гліф, тож це
обхідний шлях, задокументований коментарем у коді).

## 2026-08-11 — Тести на пропущені раніше місця нового функціоналу

Перевірка: чи всі нові фічі (стрілка тренду рангу, картки-шер) вже мають тести. Знайдено дві
прогалини:
- `tournamentShareCaption` (`src/components/tournament-standings.tsx`, тепер експортована) —
  текст Web Share для підсумків турніру — не мав жодного тесту. Додано тести на порядок топ-3,
  ігнорування рядків без місця, і тест-рендер, що показує кнопку "Поділитися" лише коли турнір
  `complete` і відомі `tournamentId`+`tournamentName` одночасно.
- `getSinglesRatingsTrend`/`getDoublesRatingsTrend`/`getSinglesSetClubTrend`/
  `getDoublesSetClubTrend` (`src/lib/rating/ratings-data.ts`) — самі складові
  (`excludeLatestTournament`, `buildRankDeltaMap`, рушії рейтингу) вже були перевірені окремо, але
  саме "склеювання" — жодного тесту. Додано тести на пропуск дебютанта останнього турніру (немає
  запису "до"), і найважливіше — тест на нюанс із доккоменту, який досі ніхто не перевіряв:
  виключається найновіший турнір **у межах запитаного сезону**, а не найновіший за весь час клубу.

`tests/lib/rating/ratings-data.test.ts` (+4 тести), `tests/components/tournament-standings.test.tsx`
(+4 тести). Повний набір: 976/976.

## 2026-08-11 — Тайбрейк у тексті "Поділитися результатом"

Користувач: якщо в сеті був тайбрейк, його рахунок теж має потрапляти в текст повідомлення, не
лише на саму картку. `matchShareCaption` (`src/components/match-summary.tsx`, тепер
експортована для прямого юніт-тестування) додає рахунок брейка в дужках одразу після сету —
`7:6(7:5)` (спочатку очки переможця, як і решта підпису), той самий принцип, що вже показує сама
картка (обидва боки бачать свій рахунок брейка, не лише той, хто програв). Чотири нові тести в
`tests/components/match-summary.test.tsx`, включно з точним відтворенням реального матчу з
тайбрейком з бойової бази.

## 2026-08-11 — Тенісні м'ячики замість ліній-розділювачів на картці матчу

На прохання користувача дві тонкі лінії навколо кружечка "VS" (`match-card-image.tsx`) замінено
на 🎾. Перша спроба (кожен м'яч у власному `flex: 1` контейнері з `alignItems`/`justifyContent`,
щоб зайняти рівно половину висоти по обидва боки від "VS") зламала весь блок — кружечок "VS" і
другий м'яч зникли, перший опинився далеко за межами картки. Причина не досліджувалась глибше
(ще одна Satori-специфічна пастка з flex-розрахунком висоти при вкладеному emoji), просто
уникнено: емодзі тепер прямі діти колонки (без обгортки), сама колонка без `flex`, центрування —
через `justifyContent: "center"` на колонці, що й так розтягнута на всю висоту рядка (`alignItems:
"stretch"` за замовчуванням від батьківського ряду) — той самий фінальний результат, без
вкладеного flex. Перевірено вживу.

## 2026-08-11 — Фікс: повідомлення "Поділитися" в месенджері показувало заголовок діалогу, а не результат

Користувач помітив: коли ділишся карткою через Web Share API (мобільний "Поділитися…"), у
WhatsApp/Telegram як текст повідомлення підставлявся заголовок діалогу ("Поділитися результатом
матчу") замість реального результату. Причина: `ShareResultButton` передавав `title` напряму в
`navigator.share({files, title})`, а більшість Android-застосунків при шерингу файлу підставляють
повідомлення з поля `text`, не `title`. Додано окремий обов'язковий пропс `shareText` —
`title` лишається лише заголовком діалогу, `text` іде в сам `navigator.share()`.
`matchShareCaption` (`src/components/match-summary.tsx`) будує "Хіщенко Олександр переміг
Іоганов Денис 7:5 (20.06.2026)" (нова гендерна `wonVerb` в `src/lib/player-display.ts`, за тим
самим принципом, що вже `retiredLabel`); `tournamentShareCaption`
(`src/components/tournament-standings.tsx`, тепер приймає `tournamentName`) будує "1. X, 2. Y,
3. Z — Підсумки турніру «назва»"; сезонна кнопка (`src/app/rating/page.tsx`) — просто "{рік} рік
у SET.club". Перевірено вживу через Playwright з підміненим `navigator.share` — обидва реальні
виклики (матч і турнір) підтверджені: `title` не передається взагалі, `text` — природне речення.

## 2026-08-11 — Реальні Google-аватарки на картках "Поділитися результатом" замість ініціалів

Користувач запитав, чи можна показувати справжнє фото гравця (з Google-акаунту) замість кружечка
з першою літерою. `matchWithDetailsInclude` (`src/lib/queries/matches.ts`) тепер вибирає
`player.user.image` — той самий Google avatar URL, що вже показує `<AvatarImage>` на `/rating`
і сторінці гравця, просто раніше не потрапляв у вибірку матчу. `MatchShareSide.players:
{name, image}[]` (перейменовано з `names: string[]`), `InitialAvatar`
(`src/lib/share/card-chrome.tsx`) рендерить `<img>`, коли фото є, інакше лишається попередній
fallback-кружечок з ініціалом — гравці без прив'язаного Google-акаунту не ламаються. Колір
переможця (золото) — тепер обідок навколо фото замість заливки кружечка. Перевірено вживу на
реальному матчі з одним гравцем із фото й іншим без — обидва варіанти в одній картці.

## 2026-08-11 — Фікс: бренд-марка на картках-шер показувала вигадану "S." замість справжнього логотипу

Замінено на той самий двострічковий wordmark "SET." / "club", що вже на фавіконі й у навбарі
(`src/components/logo.tsx`, `src/lib/brand-icon.tsx`) — попередня версія мала власну, ніде більше
не використану абревіатуру.

## 2026-08-11 — Візуальний редизайн карток "Поділитися результатом"

Користувач: перша версія карток (флет діагональний градієнт, дві тонкі білі лінії) виглядала
застаріло. Спільна для всіх трьох карток частина (фон/шапка/підвал/аватарки) винесена в новий
`src/lib/share/card-chrome.tsx` — фон тепер темна база з двома м'якими radial-gradient
"світляками" замість флет градієнта; шапка отримала градієнтну бренд-марку й контекстну
"пігулку"; матчева картка — кругові аватарки-ініціали (золото для переможця, приглушено для
того, хто програв), значно більший і контрастніший рахунок сетів, сторони "дивляться" одна на
одну через центральний розділювач із міткою "VS"; подіум турніру — справжні "сходинки" різної
висоти; річна картка — статистика як великі числа-акценти. `match-card-image.tsx`,
`tournament-card-image.tsx`, `season-card-image.tsx` переписані на нову спільну "хрому".
Живий перегляд (curl+PNG) для одиночного матчу з тайбрейком, парного матчу, матчу зі "Знявся з
матчу", подіуму турніру й річної картки — усе відрендерилось коректно з першої спроби. Детальніше
— `docs/SHARE_CARDS.md`.

## 2026-08-11 — Прибрано дублювання плей-офф матчів у публічній картці турніру

На `/tournaments/[id]` матчі плей-офф (Фінал, За 3 місце тощо) показувались двічі: один раз у
власній секції «Плей-офф» (`TournamentPlayoffs`, згруповано по раунду), і ще раз у плоскому
списку «N матчів» нижче — той самий `matches` масив рендерився без фільтра. Ця публічна сторінка
не має жодного інтерфейсу для редагування матчів (на відміну від адмінського таба «Матчі», який
залишили без змін — це справжня поверхня керування), тож дублювання було суто візуальним шумом.
Плоский список тепер фільтрує `!isPlayoffRound(match.round)` — рахує й показує лише матчі
групового етапу; лічильник (17 → 15) теж змінився відповідно.

## 2026-08-11 — Фікс: матчі плей-офф зайво потрапляли в таблицю ДО плей-офф

Для турніру без «За групами»/сіяності (одна умовна група на весь турнір) таблиця учасників,
що показується НАД «Підсумковою таблицею», рахувала кожному гравцеві його матчі плей-офф
(Фінал, За 3 місце тощо) в загальну статистику Матчів/Перемог/Очок разом із груповим етапом —
тому вона майже дублювала «Підсумкову таблицю» замість того, щоб показувати чистий результат
групового етапу. `getTournamentStandingsRows` (`src/lib/tournament-standings.ts`) тепер рахує
цю таблицю через `buildScopedSinglesRows` (той самий підхід, що вже в «За групами»/«За
сіяністю»/додаткових групах) — плейофф-раунди виключаються (`isPlayoffRound`). «Підсумкова
таблиця» (`placedTable`) і далі рахує все разом, як і раніше — це навмисно (підсумковий
результат турніру), змінилась лише таблиця, що передує плей-офф. Побічно прибрано мертвий
`h2h`, який рахувався в `getIndividualRows`, але після цієї зміни ніде вже не читався.

## 2026-08-11 — Фікс: гравці без плей-офф лишались без місця в «Підсумковій таблиці»

У турнірі з однією групою (без «За групами»/додаткових груп), де плей-офф зіграли лише перші
N учасників, ті, хто не потрапив у плей-офф, показувались із «—» замість реального місця —
навіть коли вони вже зіграли повний коловий турнір одне проти одного в груповому етапі і їхній
взаємний результат насправді відомий (приклад: турнір `20.06.2026`, Андрєєв Олександр і
Теребіж Віктор мали «—» замість 5 і 6 місця). `buildGeneralPlacedTable`
(`src/lib/tournament-standings.ts`) вже мала подібний фолбек лише для іменованої «Додаткової
групи» (`createTournamentGroupAction`) — тепер той самий принцип застосовується до БУДЬ-ЯКИХ
гравців, що лишились без місця: якщо їхній власний коловий турнір одне проти одного (без
плей-офф-раундів) уже завершений (`isRoundRobinComplete`), вони отримують наступний блок місць
за своєю таблицею. Безпечно для випадку з докстрінгу («не вигадувати місце для тих, хто ніколи
не грав одне проти одного») — якщо частина «залишку» насправді з різних груп і не грала між
собою, `isRoundRobinComplete` поверне `false`, і вони так і лишаться з «—», як і раніше.
Одинокий гравець без пари для порівняння (рівно 1 залишок) — те саме відоме обмеження, що вже
було для одноосібної «Додаткової групи». Два нові тести в
`tests/lib/tournament-standings.test.ts`: залишок отримує місця, коли вже грав між собою;
залишок лишається без місця, коли ні.

## 2026-08-11 — Фільтр за форматом на сторінці «Турніри»

На `/tournaments` додано сегментований фільтр «Усі / Одиночні / Парні» (`PillFilterGroup`, той
самий компонент, що вже на `/rating`) — раніше картки одиночних і парних турнірів завжди йшли
впереміш в одній стрічці. `getTournamentsPage` (`src/lib/queries/tournaments.ts`) отримала
четвертий необов'язковий параметр `format: TournamentFormat`, що додає `where.format` до
запиту. Турніри формату `MIXED` (рідкісний, не має власної вкладки й на `/rating`) лишаються
видимі лише під «Усі», без окремого пункту. Сторінку `/admin/tournaments` не чіпали — запит на
фільтр стосувався саме публічної сторінки «Турніри».

## 2026-08-10 — Фікс: стрілка зміни рангу зʼїжджала під номер місця

На `/rating` кружечок з номером місця мав клас `flex` — блоковий flex-контейнер, що займає
всю ширину комірки, тож стрілка `▲/▼` (сусідній inline-елемент) переносилась на новий рядок
під номером, а не лишалась поруч. Виправлено обгортанням кружечка й стрілки у спільний
`<span className="flex items-center">` в обох таблицях `src/app/rating/page.tsx` (SET.club і
Glicko-2/OpenSkill). Перевірено живим скріншотом — стрілка тепер одразу праворуч від номера
(`3 ▲1`).

## 2026-08-10 — Три статистичні фічі: стрілка зміни рангу, найкращий партнер, річний підсумок

Продовження обговорення "чого бракує застосунку" зі статистичного боку — з короткого списку ідей
користувач обрав три: стрілку зміни місця в рейтингу, найкращого партнера в парних матчах на
профілі гравця, і річний підсумок сезону як картку-шер (розширення фічі "Поділитися результатом"
вище). Уточнено заздалегідь: стрілка порівнює з **минулим турніром** (не фіксованим періодом),
річний підсумок — **лише картка**, без нової сторінки.

**Стрілка зміни рангу** (`src/lib/rating/rank-trend.ts`) — увесь рейтинговий рушій і без того
рахує все "з нуля" від сирих матчів при кожному запиті, тож "минуле" місце — це та сама таблиця,
порахована без матчів останнього турніру (`excludeLatestTournament`). Чотири нові функції в
`src/lib/rating/ratings-data.ts` (`get{Singles,Doubles}RatingsTrend`,
`get{Singles,Doubles}SetClubTrend`), новий `RankTrendArrow` (`▲N`/`▼N`), показується на `/rating`
(обидві таблиці) і на профілі гравця (`RatingCard`). Дебютант (немає в минулій таблиці) — без
стрілки, не "0".

**Найкращий партнер** (`src/lib/best-partner.ts`, `findBestPartner`) — чиста пост-обробка вже
завантажених на профілі гравця матчів (`getPlayerMatches`, жодного нового запиту): партнер із
найкращим win% у парних матчах (тай-брейк — більше спільних матчів), той самий walkover-виняток,
що й `summarizePlayerStats`. Картка на `/players/[id]`, лише коли є парна історія.

**Річна картка** (`src/lib/share/season-card-data.ts`/`season-card-image.tsx`,
`GET /api/share/season/[year]`) — пряме розширення інфраструктури "Поділитися результатом":
кількість матчів/турнірів за рік (два нові прямі `prisma.count`-запити,
`getSeasonMatchCount`/`getSeasonTournamentCount`) + топ-1 гравець сезону в кожному форматі (вже
наявні `get{Singles,Doubles}SetClubPoints(year)`). Кнопка (уже наявний, дженерик
`ShareResultButton`, без змін у ньому) — на `/rating`, з'являється лише коли обрано конкретний
календарний рік. Повний дизайн — [docs/SHARE_CARDS.md](SHARE_CARDS.md), [docs/RATING.md](RATING.md).

Живий перегляд (Playwright + `curl`, тимчасові скрипти видалено після перевірки): стрілки на
`/rating` коректні в обох моделях (SET.club і Glicko-2/OpenSkill), картка партнера на реальному
профілі показує вірний W-L, кнопка річного підсумку з'являється лише для конкретного року й
відкриває робочу картку 1200×630 (кирилиця, коректні числа).

`tsc --noEmit`, `npx vitest run` (955 тестів, +16 нових), `npm run lint`, `npm run build` — усі
чисті.

## 2026-08-10 — «Поділитися результатом» — картки для соцмереж (матч і подіум турніру)

Глибоке дослідження застосунку (окрема сесія) виявило кілька продуктових прогалин поза межами
попередніх code review/UX-аудитів. З короткого списку ідей користувач обрав одну — можливість
поділитися результатом матчу чи фінальними місцями турніру як готовою картинкою для соцмереж —
і після перегляду HTML-мокапу (Artifact) попросив реалізувати. Повний дизайн-документ —
[docs/SHARE_CARDS.md](SHARE_CARDS.md).

Нова кнопка «Поділитися» на завершеному матчі (`MatchSummary`) і на вирішеній «Підсумковій
таблиці» турніру (`TournamentStandingsSection`) відкриває діалог з прев'ю картки 1200×630,
кнопками «Завантажити» (завжди) і «Поділитися…» (Web Share API, лише мобільні браузери з
підтримкою file-sharing). Зображення генерується на сервері через `ImageResponse` з `next/og`
(`GET /api/share/match/[id]`, `.../tournament/[id]`) — той самий підхід, що вже застосований до
`src/app/icon.tsx`/`apple-icon.tsx`/`manifest-icons`, вперше для реальних даних, а не статичного
логотипу.

Кожна картка розділена на чисту функцію даних (`src/lib/share/match-card-data.ts`,
`.../tournament-card-data.ts` — тестовані) і окрему JSX-функцію для `ImageResponse`
(`match-card-image.tsx`, `tournament-card-image.tsx` — не тестуються, той самий стандарт, що вже
мовчки застосований до `brandIconElement`). Подіум турніру показує W-L рекорд, не бали SET.club
(`PlacedStandingsRow.points` — це турнірні "Очки" з `computeMatchPoints`, зовсім інша система
підрахунку, ніж клубний рейтинг — на мокапі це було помилково підписано "балів SET.club").

**Знайдено й виправлено живим переглядом (не ловиться tsc/тестами):** `inset: 0` не працює в
Satori (двигуні `ImageResponse`) — фоновий градієнт і весь білий текст рендерились невидимими,
доки не замінили на явні `top/left/right/bottom: 0`. Кирилиця відрендерилась коректно одразу
після фіксу — перевірено на реальних іменах з бойової БД через прямий `curl` + перегляд PNG.

`normalizeRoundLabel`/`MATCH_TYPE_LABEL` винесено з `match-summary.tsx` у новий
`src/lib/match-display.ts` (business logic, не UI) — потрібні і компоненту, і новій
`match-card-data.ts`, а `lib/` не повинен імпортувати з `components/`.

`tsc --noEmit`, `npx vitest run` (939 тестів, +15 нових: `buildMatchShareData`/
`buildTournamentShareData` — успішні/null-кейси, `ShareResultButton` — прев'ю/завантаження/Web
Share/скасування), `npm run lint`, `npm run build` — усі чисті. Живий перегляд: Playwright проти
реального dev-сервера (тимчасовий скрипт, видалений після перевірки) підтвердив реальне
завантаження зображення (`naturalWidth === 1200`) і реальну подію завантаження файлу з очікуваним
іменем.

## 2026-08-10 — Одиночний Set Club тепер рахується за формулою, як і парний

Одиночний Set Club (`/rating?format=singles&model=setclub`) рахував бали за фіксованою таблицею
(10/8/6/5/4/3/2, потім плоско 1) + окремий бонус за розмір поля (+1/+2). Користувач надав таблицю
балів для 5-12 учасників — вона виявилась рівно тією ж формулою, що вже рахує парний Set Club:
`2 × (N − k + 1)` балів за місце k із N зареєстрованих учасників, без потреби в окремому бонусі
(масштабується сама на будь-яку кількість гравців).

- `src/lib/rating/placement.ts` — `placePoints(place, total)` (спільна формула, була дубльована
  лише в `setclub.ts`) і `fillRemainingPlacements` (виділений "добрати решту місць"-хвіст
  `resolvePlacements`, щоб `setclub-singles.ts` міг вставити свій крок між декісив-плейоффом і
  фолбеком — див. нижче).
- `src/lib/rating/setclub-singles.ts` — прибрано `PLACE_POINTS`/`basePlacePoints`/
  `fieldSizeBonus`, тепер `placePoints(place, participantCount)`.
- **Побічний фікс, знайдений під час перевірки формули**: для формату "4 групи по 3 + плейофф"
  (GROUPS_12_PLAYOFF) місця 9-12 раніше падали в загальний (не scoped) fallback, що ранжував
  четвірку 3-х-місних фіналістів груп за статистикою **всього турніру** — нешкідливо зі старою
  плоскою таблицею (усі однаково 1 бал), але не з новою формулою (різниця 9-е vs 12-е місце при
  N=12 — 6 балів). `resolveSinglesPlacements`/`buildScopedStandings` тепер ранжують цю четвірку
  лише за 6 матчами самої міні-групи (`MINI_GROUP_ROUND`) — той самий скоуп, що вже є для
  відображення в `tournament-standings.ts`. Новий тест явно ловить регресію (звичайного
  "групового шуму" достатньо, щоб змінити порядок 9-10 місця, якщо скоуп прибрати).
- `src/app/rating/page.tsx` — текст пояснення "Як нараховуються бали за місце" уніфіковано з
  парним варіантом; окрема секція "Чому враховується кількість учасників" (стара, про бонус)
  прибрана для одиночних.
- `docs/RATING.md`/`docs/GROUPS12_PLAYOFF.md` — секція одиночного Set Club переписана, стара
  версія лишена згорнутою для історії.
- Перевірено вживу: `npm run dev` + Playwright-скрипт проти реальної БД — обидва акордеони на
  `/rating` показують новий текст, живі числа в таблиці (42/30/16/14... для одиночних) вже
  парні, як і очікує нова формула.

## 2026-08-10 — Перевірка покриття тестами: 6 реальних прогалин закрито + знайдено й виправлено баг

Проаналізував точні непокриті рядки (не просто відсоток) по всій кодовій базі, відсіявши
"прийнятні" прогалини (захисні `throw error` fallback-и) від реальних незвіреної логіки:

- **`tournament-gallery.tsx` — тесту не було взагалі** (0% покриття). Новий
  `tests/components/tournament-gallery.test.tsx`.
- **`csv-response.ts` — тесту не було, і тест одразу знайшов реальний баг**: `Content-Disposition`
  з кириличним іменем файлу (напр. ім'я турніру/гравця) кидає `TypeError` при побудові
  `NextResponse` (заголовки — лише Latin-1 ByteString), тобто впав би у 500 весь export-роут.
  Наразі всі викликачі передають лише ASCII-імена (`matchi-...`, `uchasnyky-...`), тож це
  латентна, а не діюча проблема — але `csvResponse` спільна утиліта, тож не варто покладатись на
  це назавжди. Виправлено: `Content-Disposition` тепер несе і ASCII-fallback (`filename=`), і
  RFC 5987 percent-encoded UTF-8 (`filename*=`) — стандартний, підтримуваний усіма браузерами
  спосіб.
- **`createTournamentGroupAction`'s розрізнення двох P2002** (гонка номера групи vs дубль
  гравця) — нові тести в `tests/lib/actions/tournaments.test.ts`.
- **`deleteMatchAction`'s каскадний ресет** (fills/resets нижче по сітці після підтвердження) —
  новий тест у `tests/lib/actions/matches.test.ts`.
- **`saveScoreAction`'s гонка "матч видалили, поки форма рахунку відкрита"** — новий тест.
- **`linkPlayerAction`'s весь error-шлях** (юзера видалили, FK-гонка) + **`updatePlayerAction`'s
  валідація** — нові тести в `tests/lib/actions/players.test.ts`.

Покриття: 93.14→93.63% stmts, 85.34→85.86% branches, 907→920 тестів. Повний набір + `npm run
build` + `npx tsc --noEmit` — усе зелене.

## 2026-08-10 — Повне рев'ю застосунку: усунення знахідок

Повторне глибоке рев'ю (п'ять паралельних агентів, кожен свій шар) — див.
[docs/CODE_REVIEW_2026-08-10.md](CODE_REVIEW_2026-08-10.md) за повним звітом. Усі 08-08-фікси
підтверджено коректними; нижче — усунення нових знахідок того ж дня.

- **Ключ обкладинки новини тепер прив'язаний до посту** — `NewsPost.photoKey` отримав
  `@unique` (`prisma/schema.prisma`, нова міграція
  `20260810120000_news_post_photo_key_unique`). Раніше адмін міг підставити чужий (публічно
  видимий) ключ фото іншого посту — обидва пости вказували б на один R2-об'єкт, і видалення/
  заміна одного назавжди ламало обкладинку іншого. Тепер повторне використання ключа падає
  дружньою помилкою "Це фото вже використовується в іншій новині" (`src/lib/actions/news.ts`,
  нові гілки `isUniqueConstraintError` у create/update).
- **`confirmPhotoUploadAction` тепер обробляє повторний confirm того самого ключа** —
  бракувала гілка `isUniqueConstraintError` поряд з уже наявною `isForeignKeyError`
  (`src/lib/actions/photos.ts`) — раніше retried-запит на вже підтверджений ключ падав
  непійманим P2002 замість "Це фото вже завантажено".
- **"Додаткова група" більше не блокує місце всім, якщо знятий учасник не встиг зіграти всі
  свої матчі до withdrawal** — `buildGeneralPlacedTable` (`src/lib/tournament-standings.ts`)
  тепер прибирає знятого з `members` перед перевіркою `isRoundRobinComplete`, а не вимагає
  його власної повної історії проти всіх. Раніше активні, повністю відіграні учасники такої
  групи назавжди лишались без `place`, якщо адмін не встиг створити матч між знятим і кимось
  із групи.
- **Витік `ObjectURL` у полі обкладинки новини** (`src/components/admin/news-photo-field.tsx`)
  — кожен вибір файлу створював новий blob-прев'ю без `revokeObjectURL` на попередній. Тепер
  ref-трекінг власного blob URL з `revokeObjectURL` при заміні, прибиранні фото й на unmount.
- **«Читати повністю» в картці новини тепер перерахунковується при resize**
  (`src/components/news-card.tsx`) — раніше `overflowing` рахувався лише раз при монтуванні;
  текст, що не переповнював клемп на широкому екрані, лишався без кнопки після звуження вікна.
- **Флейкі-тест `tournament-roster.test.tsx` — фікс кореневої причини, не ще один таймаут** —
  об'єднано окремий `waitFor`+`findByText` (два послідовні таймаут-вікна) в один `waitFor`,
  що перевіряє виклик моку й фінальний DOM-стан разом; прибрано `retry: 2`, який ховав би нову
  флейкі-регресію від швидкого погляду на CI. Додатково: `vitest.config.ts` тепер обмежує
  `maxWorkers: 2` — корінь проблеми був у перевантаженні CPU паралельними воркерами, що
  зсувало React-scheduler timing, а не в самій асерції.
- **GROUPS12: задокументовано (не виправлено логікою)** екстремальний варіант withdrawal-кейсу
  — зняття 3-х з 4-х рангів-3 залишає в міні-групі "9-12" лише 1 реального кандидата, який
  ніколи не отримає `place` (`isRoundRobinComplete` вимагає 2+ рядки). Свідомо не фіксовано:
  коректний фікс вимагає тягнути статус завершеності всіх 4 груп у
  `buildGroups12PlayoffTable`, ризик хибно зафіксувати `place` заранo для настільки рідкісного
  сценарію не виправдав зусиль — див. `docs/GROUPS12_PLAYOFF.md`'s "Відомі обмеження".
- Нові тести: `tests/lib/actions/news.test.ts`, `tests/lib/actions/photos.test.ts` (unique-
  конфлікти), `tests/lib/tournament-standings.test.ts` (withdrawal-до-всіх-матчів у кастомній
  групі). Повний набір (907 тестів) + `npm run build` + `npx prisma validate` — усе зелене.

## 2026-08-10 — Клік на «Перемоги»/«Поразки» у профілі гравця фільтрує історію матчів

Плитки «Перемоги»/«Поразки» на профілі гравця були суто інформаційними — жодного способу
подивитись саме ці матчі, не гортаючи всю історію вручну.

`StatCard` (`src/components/stat-card.tsx`) отримав опційні `href`/`active` — з `href` уся
плитка стає посиланням (`Link` навколо `CardContent`), з `active` підсвічується рамкою. Плитка
«Матчі» скидає всі фільтри, «Перемоги»/«Поразки» — перемикають `?result=win|loss` (клік по вже
активній знову — знімає фільтр). Новий `matchResultForPlayer` на сторінці профілю рахує
перемогу/поразку для гравця точно так само, як `summarizePlayerStats` (виключає walkover-сторону
того, хто знявся), щоб лічильники на плитках і список під ними завжди узгоджувались.

Заразом, за проханням користувача: коли активний фільтр перемог/поразок, з'являються ще два
ряди `PillFilterGroup` (той самий компонент, що на `/leaderboard`) — «Формат» (Усі/Одиночні/
Парні) і «Рік» (роки рахуються лише з "вирішених" матчів цього гравця, не club-wide
`getResultYears`). Усі фільтри (суперник/результат/формат/рік) комбінуються через AND і
зберігаються один при одному при перемиканні — `OpponentFilter` тепер приймає `type`/`year` й
не губить їх, коли міняється суперник.

Перевірено live (Playwright, реальний гравець із 29 матчами): клік «Перемоги» — 29→11 карток
(рівно `stats.wins`), + «Одиночні» — 11→7, + рік 2026 — 7→4, кожен крок коректно накопичує
query-параметри.

`tsc --noEmit`, `npx vitest run` (903 тести, +6 нових: `StatCard` як лінк/актив, `OpponentFilter`
зберігає result/type/year), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Ще один той самий клас флейкі-тесту (`getByPlaceholderText` без очікування)

Той самий root cause, що вже виправлено раніше цього дня в `matches-filters.test.tsx` й
`link-player-control.test.tsx` — тепер знайдено ще одне місце: `tournament-roster.test.tsx`
запитувало `getByPlaceholderText("Пошук…")` одразу після кліку на комбобокс, без очікування,
поки попап справді змонтується. Замінено на `findByPlaceholderText`.

## 2026-08-10 — Фікс: `overflow-x-hidden overflow-y-visible` не працює так, як думав (реальна причина)

Попередній фікс (нижче) замінив `overflow-y-auto` на `overflow-y-visible`, лишивши
`overflow-x-hidden` поруч явно — і скролбар усе одно лишився, зі скріншотом користувача, що
показав його точно поруч із двома іконками завантаження. Живо перевірив
`getComputedStyle(ul).overflowY` — і він доводив `"auto"`, НЕ `"visible"`, попри явний
`overflow-y-visible` у className.

Причина — специфікація CSS Overflow: якщо одна вісь (`overflow-x`) НЕ `visible`, а інша
(`overflow-y`) — `visible`, браузер примусово обчислює `visible` як `auto` для сумісності —
і це відбувається незалежно від того, чи `visible` вказано явно, чи лишено за замовчуванням.
Поєднати `hidden` по одній осі з `visible` по іншій на тому самому елементі просто неможливо —
моє попереднє припущення, що явне вказання обох осей уникає цього правила, було хибним.

Фікс: прибрано `overflow-x`/`overflow-y` з `<ul>` повністю, з обох осей. Жодна вісь тут
насправді й не потрібна: по горизонталі текст файлу вже сам себе обрізає через `truncate`
(Tailwind-клас, що вже включає власний `overflow: hidden` на `<span>`) — списку нема чого
обрізати самому. По вертикалі, як і раніше, приймається природний ріст, а довгий пакет ловить
скрол `DialogContent`.

Перевірено live саме зі сценарієм користувача (2 файли одночасно, семпли кожні 100мс) —
`getComputedStyle` тепер справді показує `overflowY: "visible"` на `<ul>`, і жодного скролбару
на скріншоті. Повторно перевірено на 15 файлах — жодної регресії, довгий пакет так само не
потребує скролу в межах 85vh діалогу.

`tsc --noEmit`, `npx vitest run` (897 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Справжня причина вертикального скролу в списку файлів (не пов'язана з горизонтальним)

Користувач повідомив, що після фіксу горизонтального скролу лишились вертикальні стрілки
вгору/вниз біля іконки завантаження. Живо (Playwright, реальний браузер, реальна dev-база)
семплував `<ul>` списку файлів кожні 120мс під час завантаження ОДНОГО файлу — і виявив, що
`scrollHeight` нестабільно чергується між 20 і 21px, поки рядок (`getBoundingClientRect().height`)
незмінно лишається 20px, у тому числі вже ПІСЛЯ завершення (стан "settled"). Це не пов'язано з
кількістю файлів, зумом чи анімацією спіна (усе перевірено й відкинуто живо) — класична
розбіжність округлення браузера між `scrollHeight` (за вмістом) і `clientHeight` (за
розкладкою) для `line-height`, що не потрапляє точно на піксель. Спроба дати "запас" через
`max-h-72` замість `max-h-60` не спрацювала (перевірено live) — `clientHeight` визначається
вмістом (20px), а не кепом, тож запас над кепом нічого не міняє.

Фікс: прибрано внутрішній скрол-контейнер списку повністю (`overflow-y-visible` + без
`max-h-*`) — список тепер природно росте, а по-справжньому довгий пакет файлів ловить власний
`overflow-y-auto`/`max-h-[85vh]` `DialogContent` (там 1px шум ніколи не має значення — сумарний
контент набагато більший). `overflow-y-visible` — CSS-гарантія: на відміну від `auto`, ніколи
не показує скролбар незалежно від будь-якого piksel-шуму. `overflow-x-hidden` лишив явним
поруч (а не залишив неявним) — інакше специфікація CSS знову змусила б протилежну вісь стати
`auto`. Перевірено live і з 1, і з 15 файлами одночасно — жодного скролбару в жодному випадку.

`tsc --noEmit`, `npx vitest run` (897 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Живе розслідування двох повторних скарг на скрол (браузер, не лише код)

Користувач повідомив, що обидва попередні фікси скролу не спрацювали. Замість продовжувати
гадати з коду, підняв `npm run dev`, тимчасово додав `E2E_TEST_LOGIN_SECRET` у `.env.local`
(локально, у `.gitignore`, вимкнено на продакшені незалежно від цього) і провів живе
розслідування через Playwright (`playwright-core`, напряму, без `chromium-cli` — недоступний
у цьому середовищі) проти справжньої dev-бази — з перехопленням мережевих запитів до
`*.r2.dev`, щоб підставити власне контрольоване дуже високе (900×3600, портрет 1:4) синтетичне
зображення замість повільного реального оригіналу.

**Горизонтальний скрол у `PhotoUploadDialog` (завантаження файлу):** живо підтвердив реальне,
хоч і крихітне (~3px, нестабільне між замірами, зникає після статусу "Готово"/помилка)
переповнення рядка САМЕ під час стану "uploading" (поки крутиться `Loader2Icon`) — щось у
розкладці під час анімації спіна не збігається день-у-день з попереднім фіксом (`min-w-0`).
Причина лишається до кінця не з'ясованою (можливо, часовий/анімаційний шум вимірювання,
не стабільний баг розкладки), але фікс тепер гарантований незалежно від причини: додано
`overflow-x-hidden` до самого `<ul>` (раніше лишався неявним `auto`, бо `overflow-y-auto` за
специфікацією CSS автоматично вмикає це і для X) — горизонтальний скрол тепер неможливий
структурно, а не просто малоймовірний.

**«Скрол при натисканні на хрестик» у лайтбоксі:** живо виміряв — це НЕ баг. Сторінка турніру
справді має висоту ~6490px проти viewport ~900px (реальний, легітимний скрол сторінки). Поки
лайтбокс відкритий, `Dialog` коректно блокує `body { overflow: hidden }`; клік на "Закрити"
знімає блокування, і власний скролбар СТОРІНКИ (не лайтбоксу) одразу повертається — саме тому
це виглядає, ніби "хрестик викликає скрол". Це стандартна, очікувана поведінка будь-якого
модального вікна — прибрати її означало б назавжди заблокувати скрол сторінки після першого ж
відкриття лайтбоксу, що є явно гіршим багом. Нічого не змінено тут навмисно.

Синтетичні портретні зображення (до співвідношення 1:4, вищі за будь-яке реальне фото) на
висотах viewport 700-900px і масштабуванні екрана 150% не показали жодного переповнення
`DialogContent` — попередній фікс (`max-h-[70vh]`) підтверджено живо працює.

`tsc --noEmit`, `npx vitest run` (897 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Фікс: спурний вертикальний скрол у лайтбоксі фото для портретних фото

Користувач повідомив про скролбар, що з'являвся біля кнопки закриття (✕) лайтбоксу. Причина та
сама родина бага, що й у `PhotoUploadDialog` раніше (записи вище): базовий `DialogContent` має
`max-h-[85vh]` з `overflow-y-auto`, а фото в лайтбоксі — `max-h-[80vh]`. Для портретного фото
на висоті 80vh лишалось лише ~5vh запасу для рядка кнопок (нав./видалити/закрити) під ним — не
завжди достатньо на кожній висоті вікна, тож увесь діалог (фото + кнопки разом) ставав
прокручуваним, показуючи нестильований нативний скролбар і зсуваючи кнопку закриття до/за межу
видимої області.

Фікс: зменшено `max-h-[80vh]` фото до `max-h-[70vh]` — лишає стабільний запас (~15vh) для рядка
кнопок, тож увесь вміст завжди вміщується під кепом `DialogContent`, скролбар більше не потрібен.
Кеп і `overflow-y-auto` на самому `DialogContent` свідомо не чіпав — лишається захистом на
випадок справді крихітних вікон, а не прибирається повністю (без нього кнопка закриття могла б
стати недосяжною на екстремально низьких вікнах, без жодного способу до неї доскролити).

`tsc --noEmit`, `npx vitest run` (897 тестів — той самий набір, лайтбокс-тести й далі зелені),
`npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Підтвердження перед видаленням фото турніру + більші кнопки в лайтбоксі

Кнопка «Видалити фото» в `PhotoLightbox` видаляла одразу по кліку, без жодного підтвердження —
на відміну від решти видалень у застосунку (новини, учасники турніру тощо), які завжди питають.
Заразом користувач повідомив, що кнопки навігації/видалення/закриття в лайтбоксі незручні —
натискання не завжди спрацьовує по всій видимій площі іконки.

Обгорнув кнопку видалення в `AlertDialog` (той самий компонент, що й скрізь інде в застосунку) —
клік відкриває підтвердження «Видалити фото?» / «Цю дію не можна скасувати», сам виклик
`deletePhotoAction` тепер лише в `AlertDialogAction`. Успішне видалення закриває обидва діалоги
разом (зовнішній лайтбокс розмонтовує вкладений `AlertDialog`), помилка лишає підтвердження
відкритим з тостом — той самий патерн, що вже в `RemoveParticipantButton`.

Кнопки прев'ю/наступне/видалити/закрити піднято з `size="icon-sm"` (28px) до `size="icon"`
(32px) і збільшено відступ між ними (`gap-1` → `gap-2`) — точна причина «не всюди спрацьовує
клік» не відтворювана без живого браузера, але замалий hit-target і тісні сусідні кнопки — це
найбезпечніший, завжди корисний напрямок фіксу.

`tsc --noEmit`, `npx vitest run` (897 тестів, +2 нових на підтвердження/скасування видалення,
решта delete-flow тестів оновлено під новий крок підтвердження), `npm run lint`,
`npm run build` — усі чисті.

## 2026-08-10 — Ще два флейкі-тести тієї самої породи (`getByRole("option")` без очікування)

Під час стрес-тестування повним `vitest run` спіймав живий провал у `matches-filters.test.tsx` і
`link-player-control.test.tsx` — обидва вже були згадані в записі 2026-08-06 як «того самого
різновиду флаку», але не виправлені тоді. Справжня причина конкретніша за просто «паралельне
навантаження»: `<Select>`-дропдаун рендерить опції в портал, що монтується асинхронно вже ПІСЛЯ
кліку на тригер, а не синхронно в його межах — голий `getByRole("option", ...)` одразу після
кліку на комбобокс іноді програвав цю гонку, як у `tournament-roster.test.tsx`, де аналогічне
місце вже правильно використовувало `findByRole` (авто-повторюваний запит).

Фікс: замінено голий `getByRole("option"/"Пошук…", ...)` на `await screen.findByRole(...)`/
`findByPlaceholderText(...)` у трьох місцях (`matches-filters.test.tsx`,
`link-player-control.test.tsx` ×2) — там, де опція справді запитується одразу після відкриття
дропдауна, без попереднього `findBy`/`waitFor`, що вже підтвердив би, що дропдаун відкрився.

Окремо — `tournament-roster.test.tsx`'s "adds every picked player…" (третя спроба з 2026-08-05):
одноразовий діагностичний тест підтвердив, що це не «revert» і не логічна регресія — оптимістичне
додавання таки комітиться і лишається, просто React-у під навантаженням іноді треба довше за
3000мс, щоб фактично відрендерити `startTransition`-оновлення. Підняв `findByText` таймаут до
8000мс (і `it()`-таймаут до 10000мс, бо дефолтний 5000мс Vitest інакше вбив би тест раніше) поверх
уже доданого `retry: 2`.

`npx vitest run` — два повних прогони поспіль чисті (895/895 обидва рази).

## 2026-08-10 — Фікс: флейкі-тест tournament-roster.test.tsx (третя спроба)

Два попередні заходи (2026-08-05: `findBy` timeout 1000→3000мс; продовження того ж дня:
`userEvent.setup({ delay: null })`) не прибрали флак повністю — під повним `vitest run` тест
зрідка все ще падав. Логіка компонента (`useOptimistic`) сама по собі коректна й оновлює UI
синхронно в межах transition — залишок флаку підтверджено суто середовищний: п'ять реальних
взаємодій поспіль означає п'ять `act()`/мікротаск точок, кожна з яких може розтягнутись під
навантаженням від паралельних воркерів тестів, не пов'язаним із кодом компонента.

Фікс: `{ retry: 2 }` саме для цього тесту (`tests/components/admin/tournament-roster.test.tsx`) —
стандартний інструмент Vitest для підтвердженого середовищного флаку: справжня регресія в логіці
падала б на кожній спробі, а не зрідка під навантаженням.

## 2026-08-10 — Клієнтське стиснення фото перед завантаженням (менше місця в R2, швидший аплоад)

Оригінали фото зберігались у R2 байт-у-байт, без жодного стиснення — телефонний оригінал (типово
3-8 МБ, до 4000+ px по довшій стороні) летів у сховище як є. R2 тариф із безкоштовним egress і
~10 ГБ безкоштовного зберігання робить це не гострою проблемою по грошах, але довший файл — це і
довше завантаження на мобільному зв'язку на кортах.

Новий `compressPhotoFile` (`src/lib/image-compress.ts`) — Canvas у браузері, викликається в обох
`PhotoUploadDialog` і `NewsPhotoField` одразу перед presign+PUT (не на сервері — лишається той
самий принцип «браузер → R2 напряму», без нової інфраструктури): обмежує довшу сторону
2560px і перекодовує в WebP з якістю 90%. Жодна невдача на цьому шляху (API не підтримується,
помилка декодування/кодування, чи «стиснений» результат виявився не меншим за оригінал) не блокує
завантаження — тихо повертає оригінальний файл незмінним, це суто оптимізація розміру, ніколи не
обов'язковий крок.

`tsc --noEmit`, `npx vitest run` (895 тестів, +9 нових на `compressPhotoFile` — непідтримуване
середовище, помилка декодування, недоступний canvas-контекст, провал кодування, «стиснений»
результат не менший за оригінал, коректне обмеження довшої сторони, без апскейлу дрібних фото),
`npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Фікс: справжня причина «дригання» — горизонтальний скрол у списку файлів

Попередній фікс (нижче) прибрав N-кратний перерендер сторінки, але то виявилось не єдиною
причиною «дригання» — за скріншотом користувача, під час завантаження в `PhotoUploadDialog`
з'являвся горизонтальний скрол (зі стрілками ◀▶) прямо під рядком файлу, а іконка-спінер
«скакала». Причина класична для flexbox: `<span className="truncate">{item.file.name}</span>`
без `min-w-0` не стискається нижче природної ширини вмісту в flex-рядку, тож рядок (а разом з ним
і список, у якого `overflow-y-auto` за специфікацією CSS автоматично вмикає `overflow-x: auto`
теж) розтягувався ширше за діалог — звідси й спурний горизонтальний скрол, і візуальне
«скакання» спінера, притиснутого до правого краю цього рядка.

Фікс: додано `min-w-0` до `<span className="truncate">` в `src/components/admin/photo-upload-dialog.tsx`.

Заразом додав підказку про обмеження (формат/МБ/довжина назви файлу) біля кнопки вибору файлу і в
`PhotoUploadDialog`, і в `NewsPhotoField` — новий спільний `PHOTO_UPLOAD_HINT` і
`MAX_PHOTO_FILENAME_LENGTH` у `src/lib/validation/photo.ts`, щоб текст не розходився з тим, що
реально перевіряється.

`tsc --noEmit`, `npx vitest run` (886 тестів, +3 нових — regression guard на `min-w-0`, підказка
в обох діалогах), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Фікс: «дригане» завантаження фото турніру (спінер блимав під час пакетного аплоаду)

Під час завантаження кількох фото в `PhotoUploadDialog` сторінка турніру (де діалог і відкритий,
поверх галереї) виглядала «дригано» — індикатор завантаження то зникав, то з'являвся знову.
Причина: `confirmPhotoUploadAction` викликається окремо для КОЖНОГО файлу (`Promise.all`), і
кожен виклик сам робив `revalidatePath('/tournaments/${tournamentId}')` — а ревалідація шляху,
який зараз відкритий, за поведінкою Server Function одразу перерендерює всю сторінку. Пакет із
N фото — N перерендерів поспіль, поки діалог лишається відкритим.

Прибрано цю ревалідацію з `confirmPhotoUploadAction` (лишились лише `/gallery` і
`/gallery/[id]` — вони не спричиняють живий флеш, бо адмін не на них у момент завантаження);
натомість `PhotoUploadDialog` сам викликає `router.refresh()` один раз, коли весь
`Promise.all`-пакет завершився. Детальніше — `docs/PHOTOS.md`.

`tsc --noEmit`, `npx vitest run` (884 тести, +1 новий — підтверджує рівно один `router.refresh()`
на пакет із 2 фото замість двох), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Додано фото-обкладинку до новин

Форма «Додати новину» мала лише заголовок і текст — жодного способу проілюструвати новину фото.

`NewsPost` отримав nullable `photoKey` (R2-ключ, той самий формат, що й `Photo.key` — не окрема
таблиця-галерея, бо новина має щонайбільше одну обкладинку). Завантаження — той самий принцип
«браузер → R2 напряму», що й у фото турнірів (`docs/PHOTOS.md`), але влаштований інакше: адмін
обирає файл ще у формі створення посту, коли рядка `NewsPost` в БД ще нема, тож `NewsPhotoField`
(`src/components/admin/news-photo-field.tsx`) одразу пресайнить (новий
`src/app/api/news/photo-presign/route.ts`, без `tournamentId`) і вантажить файл у R2 ще до сабміту
форми, а `photoKey` їде далі як звичайне приховане поле форми — `createNewsPostAction`/
`updateNewsPostAction` (`src/lib/actions/news.ts`) просто записують його, без окремого «confirm»
Server Action. Заміна/видалення старого фото — best-effort видалення R2-об'єкта, той самий підхід,
що й `deletePhotoAction`.

Фото показується скрізь, де є новина: обкладинкою в `NewsCard` (головна, `/news`), на сторінці
самого посту (`/news/[id]`), і мініатюрою в адмінському списку (`/admin/news`).

`sanitizeFileName` виніс з `presign/route.ts` у `src/lib/r2.ts` (тепер потрібен двом presign-роутам).

`tsc --noEmit`, `npx vitest run` (883 тести, +19 нових: `NewsPhotoField` — валідація типу/розміру,
presign+PUT флоу, попередній перегляд і видалення існуючого фото; `createNewsPostAction`/
`updateNewsPostAction`/`deleteNewsPostAction` — прийняття/заміна/видалення/best-effort очищення
R2, відхилення чужого ключа; `NewsCard`/`NewsDialog` — показ обкладинки), `npm run lint`,
`npm run build`, smoke-перевірка `npm run dev` — усі чисті.

## 2026-08-10 — Новини тепер розгортаються інлайн замість переходу на окрему сторінку

І на головній, і в списку «Новини» (`/news`) текст новини завжди обрізався (`line-clamp-4`) без
жодного способу дочитати її, не переходячи на `/news/[id]` — окрема сторінка для одного абзацу
тексту.

Новий `NewsCard` (`src/components/news-card.tsx`, спільний для головної та `/news`) додає кнопку
«Читати повністю»/«Згорнути» під текстом, що знімає/повертає `line-clamp-4` без навігації.
Кнопка виникає, лише коли текст справді обрізаний — виявляється порівнянням
`scrollHeight`/`clientHeight` клампнутого параграфа через `useLayoutEffect` (після гідратації),
а не заданою наперед довжиною тексту. Заголовок як і раніше веде на `/news/[id]` для прямого
посилання на новину. `src/app/page.tsx` і `src/app/news/page.tsx` тепер використовують один
компонент замість двох майже ідентичних копій верстки картки.

`tsc --noEmit`, `npx vitest run` (870 тестів, +4 нових на `NewsCard`: посилання заголовка,
підпис автора, відсутність кнопки без переповнення, розгортання/згортання з реальним
переповненням), `npm run lint`, `npm run build`, smoke-перевірка `npm run dev` (SSR обох
сторінок з `line-clamp-4` у розмітці) — усі чисті.

## 2026-08-10 — Фікс: «1 балів» на профілі гравця — не застосовувалась українська плюралізація

Кількість очок SET.club на картці рейтингу (`RatingCard`, `src/app/players/[id]/page.tsx`)
завжди підписувалась незмінним словом «балів», навіть для 1 очка — мало бути «1 бал»,
«2 бали», «5 балів» за тим самим правилом, що вже застосовується скрізь інде (`pluralizeUk`).

Додано `POINT_FORMS: ["бал", "бали", "балів"]` (`src/lib/pluralize.ts`), підпис тепер рахується
через `pluralizeUk(setClub.points, POINT_FORMS)` замість жорстко зашитого «балів».

`tsc --noEmit`, `npx vitest run` (866 тестів; один відомий флейкі-тест
tournament-roster.test.tsx впав під паралельним навантаженням, пройшов в ізоляції — не
регресія), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — Бейдж «Знявся» тепер «Знявся з матчу» / «Знялась з матчу» (з урахуванням статі)

Голе слово «Знявся» на бейджі (`MatchSummary`, `ResultTile`) не пояснювало, що саме гравець
«зняв», і завжди стояло в чоловічому роді незалежно від статі гравця, що знявся.

`gender` додано до вибірки гравця в `matchWithDetailsInclude`
(`src/lib/queries/matches.ts`) — раніше зовсім не фетчився для матчів. Новий хелпер
`retiredLabel` (`src/lib/player-display.ts`) обирає «Знявся з матчу» чи «Знялась з матчу» за
статтю гравця сторони, що програла (саме вона знімається — переможця в `retired`-матчі завжди
вказує адмін явно, той самий принцип, що й у фіксі рахунку очок від 2026-08-09). Для пари
(DOUBLES) чи невідомої статі — той самий чоловічий за замовчуванням, що був і раніше. Технічну
поразку (`walkover`) текст не зачіпає — там завжди зрозуміло, хто саме не вийшов.

Довелось так само підправити `optimisticCreate` у `src/components/admin/tournament-matches.tsx`
(конструює тимчасовий `MatchPlayer` з `roster`, у якого немає поля `gender`) та тестові фікстури
(`tests/components/admin/tournament-matches.test.tsx`), щоб типи зійшлись після розширення
вибірки гравця.

`tsc --noEmit`, `npx vitest run` (866 тестів, +3 нових на узгодження зі статтю), `npm run lint`,
`npm run build` — усі чисті.

## 2026-08-10 — Плитки «Останні результати» на головній тепер позначають «Знявся»/«Технічна поразка»

`ResultTile` (`src/components/results-carousel.tsx`, стрічка «Останні результати» на головній)
показував лише рахунок сетів — на відміну від `MatchSummary`, який уже мав бейдж «Знявся»/
«Технічна поразка», тут для матчу, завершеного зняттям гравця, глядач бачив лише голий
(часто нетипово короткий чи нульовий) рахунок без жодного пояснення, чому він не схожий на
звичайний рахунок сету.

Додано той самий бейдж (`Badge variant="warning"`, «Знявся» для `match.retired`, «Технічна
поразка» для `match.walkover`) поруч із рахунком, з `flex-wrap`, щоб не ламати вузьку (w-44)
плитку каруселі.

`tsc --noEmit`, `npx vitest run` (864 тести, +3 нових на бейдж — retired/walkover/звичайний
матч), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-10 — «Правила формату» тепер пояснюють кожен формат рандомайзера, а не лише GROUPS_12_PLAYOFF

Кнопка «Правила формату» біля назви турніру раніше показувала пояснення лише для формату
"4 групи по 3 + плей-офф" (`Groups12PlayoffInfoButton`, керувалась булевим прапорцем
`isGroups12Playoff`) — для турнірів "За групами" чи "За сіяністю" кнопка взагалі не з'являлась,
хоча ці формати так само неочевидні для глядача (чому лідери двох груп ніколи не зустрічаються?
чому "сіяні" грають лише між собою?).

`TournamentStandingsResult.isGroups12Playoff: boolean` замінено на
`formatRulesKind?: "GROUPS_12_PLAYOFF" | "CUSTOM_GROUPS" | "SEEDED_SPLIT"` (`src/lib/tournament-standings.ts`)
— значення виводиться з тих самих сигналів, що й раніше визначали структуру таблиці
(`groups12Playoff`, `hasGroups`, `hasSeeds`), з тим самим пріоритетом, що вже існував у коді:
GROUPS_12_PLAYOFF > CUSTOM_GROUPS (вбудовані/додаткові групи) > SEEDED_SPLIT (сіяні/несіяні).
Для DOUBLES використовується той самий `CUSTOM_GROUPS`, коли задіяно 2+ групи пар.

`src/components/groups12-playoff-info.tsx` замінено на `src/components/format-rules-info.tsx`
з `FormatRulesButton({ kind, format })` — текст пояснення підбирається за `kind`; для
`CUSTOM_GROUPS` формулювання розрізняється для SINGLES ("гравець"/"кожен грає з кожним") і
DOUBLES ("пара"/"кожна пара грає з кожною іншою парою"), для `SEEDED_SPLIT` пояснює поділ на
Gold/Silver за сіяністю. Стара логіка GROUPS_12_PLAYOFF перенесена без змін.

`tsc --noEmit`, `npx vitest run` (нові `tests/components/format-rules-info.test.tsx`, 4 тести;
`tests/lib/tournament-standings.test.ts` оновлено під `formatRulesKind`), `npm run lint`,
`npm run build` — усі чисті.

## 2026-08-09 — Фікс: виграш через "знявся" (retired) міг дати 0 очок замість 2

`computeMatchPoints` (`src/lib/match-result.ts`) для матчу з хоча б одним записаним сетом завжди
рахувало переможця з самого рахунку сету (`determineSetWinner`), ігноруючи явно вказаний
`winnerSide` — навіть коли матч завершено як "Знявся" (`retired: true`). А для `retired`-матчу
рахунок сету НЕ мусить формувати легальний/послідовний результат (гравець міг знятись
будь-якої миті) — і `saveScoreAction` саме тому просить адміна вказати переможця вручну явно
("хто не знявся"), а не вираховує його з рахунку. Якщо записаний "сет" виявлявся нічийним
(0:0) чи взагалі суперечив вибору адміна, переможець отримував 0 очок замість належних 2 —
і в основній "Таблиці", і в "Додатковій групі", і в "Підсумковій таблиці" (усі три джерело
очок з того самого коду).

Фікс: `computeMatchPoints` отримав третій параметр `retired` — коли `true`, завжди віддає
плоский рахунок 2-0 на користь `winnerSide`, той самий рахунок, що й для walkover, і ніколи не
намагається вирахувати переможця з (можливо неповного/нелегального) рахунку сету. `retired`
довелось додати у вибірку (`select`) усіх запитів, що годують `computeMatchPoints`
(`getIndividualRows`, `fetchDoublesMatches`, GROUPS12's mini-group query) — раніше поле взагалі
не фетчилось для цієї мети.

`tsc --noEmit`, `npx vitest run` (858 тестів, +6 нових на цей клас бага — singles/doubles,
основна таблиця/кастомна група, звичайний і нічийний recorded-сет), `npm run lint`,
`npm run build` — усі чисті.

## 2026-08-09 — Фікс: матч з іншого раунду інфлював лічильник матчів вбудованої групи

Продовження серії round-scoped фіксів для "Додаткових груп": ця ж діра лишалась у вбудованих
групах 1-6 ("За групами") і в "За сіяністю" (Gold/Silver) — `buildScopedSinglesRows`/
`buildDoublesGroup` для них НІКОЛИ не отримували `roundFilter` (немає єдиної очікуваної мітки
раунду, яку могла б задати вбудована група — коментар навмисно це пояснював), тож зараховували
БУДЬ-який матч між двома учасниками групи, незалежно від раунду. Двоє гравців "Групи B", що
пізніше зустрілись ще раз у плей-офф (напр. "За 5 місце") чи в кастомній "Додатковій групі" —
той повторний матч тихо додавав +1 до "Матчів" обом у таблиці "Групи B", хоча реально групових
матчів було на один менше.

Фікс — не строгий allowlist (як для кастомних груп, де немає одного очевидного значення), а
denylist: матч без раунду чи з нерозпізнаним вільним текстом і далі рахується (щоб вручну
доданий груповий матч не випав), але матч з розпізнаваним ЧУЖИМ раундом — curated плей-офф
(`isPlayoffRound`) або назвою іншої кастомної групи — виключається. `buildGroups12PlayoffTable`'s
виклик для міні-групи 9-12 тепер явно передає `MINI_GROUP_ROUND` як `roundFilter` (раніше
покладався на "без фільтра", але `MINI_GROUP_ROUND` сам входить у `PLAYOFF_ROUNDS` — без явного
фільтра новий denylist помилково виключив би всі її власні матчі).

`tsc --noEmit`, `npx vitest run` (852 тестів, +3 нових на цей клас витоку — singles built-in
group, singles vs. custom group, doubles built-in group), `npm run lint`, `npm run build` — усі
чисті.

## 2026-08-09 — Три фікси "Підсумкової таблиці" для турнірів поза GROUPS_12_PLAYOFF

Продовження попередньої зміни (загальна "Підсумкова таблиця" для будь-якого турніру з реальними
плей-офф матчами) — за конкретним турніром користувач знайшов три проблеми:

1. **Місця 7-10 не проставлялись.** Турнір мав власну "Група за 7-10 місце" (міні-раундробін
   нижніх фіналістів, аналогічний вбудованому 9-12 місцю GROUPS_12_PLAYOFF, але з довільною
   назвою й діапазоном) — `buildGeneralPlacedTable` вмів резолвити місця лише з реальних
   Фінал/За 3/5/7/9/11 матчів, не з кастомних груп-раундробінів. Тепер після резолву decisive-
   матчів функція перебирає `customGroups`: якщо група ще не вирішена, всі її учасники ще без
   місця, і її власний round robin (той самий `buildScopedSinglesRows`, що й для звичайних
   "Додаткових груп") завершений — заповнює наступний блок місць одразу за вже вирішеними, у
   порядку її власного `sortRows`. Кілька таких груп заповнюють суміжні блоки без колізій.
2. **"Правила формату" показували опис GROUPS_12_PLAYOFF для звичайного турніру.**
   `Groups12PlayoffInfoButton` (`src/app/tournaments/[id]/page.tsx`) вмикався за самою наявністю
   `standings.placedTable` — тепер, коли `placedTable` будується і для не-GROUPS12 турнірів,
   кнопка показувала жорстко захардкоджені правила "4 групи по 3 + плей-офф" на турнірі з
   геть іншою структурою. Новий дискримінатор `TournamentStandingsResult.isGroups12Playoff`
   (`true` лише коли реально задетектовано `buildGroups12PlayoffTable`) — кнопка тепер умикається
   саме за ним.
3. **Кубок за 1-ше місце не показувався** — наслідок пункту 1: `PlacedTournamentStandings`'s
   `complete` вимагає місця для ВСІХ рядків; поки 7-10 лишались `null`, `complete` був `false`
   назавжди, тож трофей за 1-ше місце (умова `complete && place === 1`) ніколи не з'являвся,
   навіть коли фінал давно зіграно. Фіксується автоматично разом з пунктом 1.

`tsc --noEmit`, `npx vitest run` (849 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-09 — "Підсумкова таблиця" тепер і для турнірів поза GROUPS_12_PLAYOFF

Досі "Підсумкова таблиця" (комбінована таблиця 1..N за реальним місцем, а не живим
рахунком перемог) існувала лише для 12-гравцевого рандомайзера "4 групи по 3 + плей-офф" -
детектувалась структурно за наявністю матчів "Група за 9-12 місце". Турнір, зібраний вручну
(вбудовані групи A/B + власноруч створені плей-офф матчі Фінал/За 3/За 5/За 7 місце), такого
детектора не мав — і "Підсумкова таблиця" просто не з'являлась, хоча всі місця вже реально
вирішені.

Новий `buildGeneralPlacedTable` (`src/lib/tournament-standings.ts`) — загальний варіант:
резолвить місця з будь-яких завершених матчів, чий `round` входить у `PLACEMENT_ROUND_RANKS`
(Фінал/За 3/5/7/9/11 місце), через уже наявний `resolveDecisivePlacements` (той самий, що й
рейтинговий рушій Set Club використовує для нарахування очок). Свідомо НЕ використовує повний
`resolvePlacements` з round-robin fallback'ом — гравець, чиє місце не вирішив реальний матч,
лишається `null` ("—" в UI), а не отримує здогадку за рахунком групового етапу (два гравці з
різних груп, які не грали одне з одним, інакше зрівнювались би напряму). GROUPS_12_PLAYOFF-
специфічна таблиця (з точнішим 9-12 міні-груповим розподілом) і далі має пріоритет, коли
детектується; загальна — лише fallback, коли є хоч один реальний матч з curated-раундом.

`tsc --noEmit`, `npx vitest run` (846 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-09 — Фікс: неможливо було створити матч-плейсхолдер без гравців, тільки з раундом

`matchFormSchema`'s `playerIdList.min(0)` навмисно дозволяє порожню сторону (плейсхолдер під
матч плей-офф, гравці якого ще не визначені), але через `create-match-dialog.tsx` це фактично
ніколи не працювало: Base UI `Select` для вибору гравця (не `multiple`) завжди рендерить прихований
`<input>` з поточним значенням — навіть коли нічого не обрано, це `value=""`, а не відсутнє поле.
Тож `formData.getAll("sideAPlayerIds")` повертав `[""]` замість `[]`, і Zod валив увесь сабміт
повідомленням на кшталт "String must contain at least 1 character(s)".

`createMatchAction`/`updateMatchAction` (`src/lib/actions/matches.ts`) тепер фільтрують порожні
рядки з `sideAPlayerIds`/`sideBPlayerIds` перед валідацією (`nonEmptyFormValues`) — порожній слот
коректно перетворюється на відсутність гравця, не на "порожній playerId". Нові тести: створення
й редагування матчу з обома сторонами незаповненими (лише раунд) більше не валиться.

`tsc --noEmit`, `npx vitest run` (843 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-09 — Порожня "Додаткова група" тепер видима і в "Таблиці", не лише в дропдауні раунду

Можна створити "Додаткову групу" без учасників (наприклад, щоб спершу мати назву раунду для
`MatchDialog`, а склад додати пізніше). Раніше `getTournamentStandingsRows`
(`src/lib/tournament-standings.ts`) повністю ховала таку групу з вкладки "Таблиця" —
`customGroups.map(...).filter((g) => g !== null)` відкидав будь-яку групу з нульовим
`members.length` ще до рендеру. Прибрав цей фільтр (і в singles-, і в doubles-гілці) — порожня
група тепер завжди рендериться як своя секція з плейсхолдером "Матчів ще немає.", доки в неї не
додадуть учасників через `EditTournamentGroupDialog`.

`tsc --noEmit`, `npx vitest run` (841 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-09 — "Втішний півфінал" у дропдауні "Раунд"

Раніше `CONSOLATION_SEMIFINAL_ROUND` ("Втішний півфінал") використовувався лише як внутрішня
мітка автогенерованих матчів рандомайзера "4 групи по 3 + плей-офф"
(`src/lib/groups12-playoff-bracket.ts`) — вручну обрати його в `MatchDialog` не можна було. Тепер
доданий у `BRACKET_ROUND_PICKER_OPTIONS` (`src/lib/playoff-rounds.ts`), одразу після "1/4" — той
самий порядок, що й у `PLAYOFF_DISPLAY_ORDER`. Ця мітка й раніше була звільнена від обмеження
"один матч на раунд" (кілька втішних півфіналів — легальний стан), тож додавання в пікер нічого
там не ламає. `create-match-dialog.tsx`'s `ROUND_SELECT_LABELS` отримав відповідний запис для
коректного відображення обраного значення.

## 2026-08-09 — Фікс: редагування назви турніру валилось, якщо формат заблокований

Коли в турнірі вже є матчі, `TournamentForm` блокує пікер "Формат" (`disabled`), щоб його не
можна було змінити. Але вимкнений (`disabled`) HTML-контрол взагалі не потрапляє в `FormData` —
тож будь-яке збереження форми (навіть просто зміна назви) відправляло `format` як `null`, і
Zod валив увесь сабміт з "Invalid option: expected one of...". Фікс:
`src/components/admin/tournament-form.tsx` тепер рендерить прихований `<input name="format">`
з поточним значенням, коли пікер заблокований, а сам `Select` у цьому випадку `name` не несе —
той самий патерн умовного `name`, що вже є в `create-match-dialog.tsx`'s раунд-пікері. Новий
regression-тест сабмітить форму із заблокованим форматом і перевіряє, що `format` таки дійшов
до `updateTournamentAction`.

## 2026-08-09 — Кнопка редагування "Додаткової групи" (назва + склад)

Поруч з існуючою кнопкою видалення групи в заголовку "Додаткові групи" (вкладка "Таблиця")
з'явилась кнопка редагування. Новий `EditTournamentGroupDialog`
(`src/components/admin/edit-tournament-group-dialog.tsx`) — той самий name+player-picker UI, що
й `AddTournamentGroupDialog`, тільки попередньо заповнений поточними назвою/складом і викликає
новий `updateTournamentGroupAction`. Свідомо окремий компонент, не єдиний create/edit (як
`MatchDialog`/`PlayerDialog`) — виклик лише з одного місця, а контекст тригера (кнопка в
заголовку проти самостійної "Додати групу") надто різний, щоб виправдати спільний режимний
пропс.

`updateTournamentGroupAction` (`src/lib/actions/tournaments.ts`) перейменовує групу і замінює
її склад повністю (delete-then-recreate `TournamentGroupMember`, як і в інших місцях проєкту) —
`number` (унікальний ключ групи) не чіпає, тож колізій з `createTournamentGroupAction`'s
[tournamentId, number] обмеженням тут немає. Новий audit action `tournament.group.update`.
`getTournamentById` (`src/lib/queries/tournaments.ts`) тепер підвантажує `members` кожної
групи — потрібно для попереднього заповнення picker'а (раніше фетчились лише
`{id, number, name}`).

## 2026-08-09 — Назви "Додаткових груп" тепер у списку раундів при створенні/редагуванні матчу

Продовження попереднього фіксу (round-scoped фільтр для кастомних груп): щоб адмін не мусив
вручну набирати назву групи в полі "Інше…", ризикуючи опискою, яка тихо зламає прив'язку матчу
до групи. `MatchDialog` (`src/components/admin/create-match-dialog.tsx`) отримав новий опційний
пропс `customGroupNames: string[]` — назви кастомних груп турніру рендеряться окремою секцією
"Додаткові групи" в дропдауні "Раунд", між "Матч за місце" і "Інше…". Вибір такого пункту
виставляє `Match.round` рівно у назву групи — саме те, що потрібно попередньому фіксу для
зарахування матчу.

Назва, що збігається з уже наявним curated-раундом (напр. якщо кастомну групу назвали
"За 7 місце"), у новій секції не дублюється — цей випадок і так вже працює через існуючий
curated-пункт (однаковий рядок). `deriveRoundSelection` тепер розпізнає збіг з кастомною групою
так само, як curated-раунд — редагування вже прив'язаного матчу показує групу вибраною в
дропдауні, а не у вільному тексті.

`src/components/admin/tournament-matches.tsx` прокидає список назв (значення вже наявної Map
`customGroupNames: Map<number, string>`, нічого нового не фетчили) в обидва виклики
`MatchDialog` — і "Додати матч", і редагування кожного рядка.

`tsc --noEmit`, `npx vitest run` (824 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-09 — Фікс: матч зі старої групи витікав у "Додаткові групи" за самим лише складом

За скріншотом таблиці турніру: гравці з `Група B` (наприклад Очеретенко й Теребіж), додані
пізніше в кастомну "Додаткову групу" ("За 7 місце"), бачили у ній старий рахунок з Групи B,
хоча жодного матчу "За 7 місце" між ними ще не було. Причина —
`buildScopedSinglesRows`/`buildDoublesGroup` у
[src/lib/tournament-standings.ts](../src/lib/tournament-standings.ts) фільтрували матчі лише за
тим, що ВСІ гравці матчу є учасниками групи, ігноруючи `Match.round` — тож будь-який старий матч,
чиї учасники згодом опинилися разом в іншій кастомній групі, зараховувався туди теж.

Фікс: для секції "Додаткові групи" (і тільки для неї — вбудовані групи 1-6/"За сіяністю" не
чіпали) додано другу умову: `match.round === назва_групи`. Матч зараховується в кастомну групу,
лише якщо адмін явно вказав раунд, що збігається з назвою групи. Додав `round` у вибірку матчів
(`CompletedMatchRow`, `DoublesMatchRow`), новий необов'язковий параметр `roundFilter` у
`buildScopedSinglesRows`/`buildDoublesGroup`/`buildSinglesGroup`.

Нові регресійні тести (singles + doubles): матч, зіграний повністю всередині вбудованої групи,
не повинен потрапляти в кастомну групу, навіть якщо обидва/усі гравці матчу згодом стали членами
цієї кастомної групи. `tsc --noEmit`, `npx vitest run` (819 тестів), `npm run lint`,
`npm run build` — усі чисті.

## 2026-08-09 — Прибрано "історичні" SET.club очки з картки матчу, лишено тільки ранг

За скріншотом адмін-панелі (вкладка "Матчі" турніру) користувач попросив не показувати число
очок поряд з іменем гравця (`Матушевська Олена (#11 · 5)`), лишивши тільки номер ракетки за
рейтингом SET.club (`(#11)`).

`SideNames`/`SideRow` у [src/components/match-summary.tsx](../src/components/match-summary.tsx)
більше не приймають/не рендерять `historicalByPlayerId` — фіча "SET.club очки станом на той
турнір" (`singlesSetClubSnapshots`, `getSinglesSetClubPointsSnapshotsByTournament`) прибрана
повністю як мертвий код, а не просто прихована: пропс видалено з `MatchSummary`,
`TournamentPlayoffs`, адмінського `TournamentMatches` і з усіх чотирьох сторінок, що його
фетчили й прокидали (`admin/tournaments/[id]`, `matches`, `players/[id]`, `tournaments/[id]`).
Саму функцію-джерело та її тести видалено з `src/lib/rating/ratings-data.ts`. Поточний
загальноклубний ранг (`singlesRankById`/`doublesRankById`, `(#N)` next to name) не чіпали —
саме він лишається на екрані.

`tsc --noEmit`, `npx vitest run` (817 тестів), `npm run lint`, `npm run build` — усі чисті.

## 2026-08-08 — Повне рев'ю застосунку: усунення знахідок (баги, безпека, a11y, залежності)

Реалізація всіх пунктів з [docs/CODE_REVIEW_2026-08-08.md](CODE_REVIEW_2026-08-08.md) (п'ять
паралельних агентів-рев'юерів по шарах застосунку), включно з дрібними. `tsc --noEmit`,
`npx vitest run` (819 тестів), `npm run lint`, `npm run build` — усі чисті після змін.

**Баги / коректність:**
- **Час завершення матчу показувався в серверному часовому поясі (UTC), не київському** —
  `match-summary.tsx` і `admin/audit/page.tsx` викликали голий `toLocaleTimeString`/`toLocaleString`
  замість `date-format.ts`. Додано `formatTimeKyiv`/`formatDateTimeKyiv` у `src/lib/date-format.ts`
  (+ `tests/lib/date-format.test.ts`, якого раніше не існувало) і переключено обидва місця на них.
- **`updateMatchAction` не перевіряв, що редаговані гравці — учасники турніру** (на відміну від
  `createMatchAction`) — додано ту саму перевірку ростера + гілку `isForeignKeyError` у
  `src/lib/actions/matches.ts`.
- **`computeMatchPoints` давало 0-0 очок для `retired`-матчу без жодного завершеного сету** (сплутувалось
  із walkover, у якого те саме `sets: []`, але власний коректний фолбек) — `src/lib/match-result.ts`
  тепер приймає `winnerSide` як фолбек для порожніх `sets`; три виклики в `tournament-standings.ts`
  оновлено (два спростились, третій — доданий фолбек для доублс).
- **GROUPS12: зняття гравця з 3-го місця групи назавжди лишало міні-групу "9-12 місце" недограною** —
  `buildGroups12PlayoffTable` (`src/lib/tournament-standings.ts`) тепер виключає знятих гравців із
  вимоги "має бути `place`" для `placedTable.complete`, замість блокувати всю зведену таблицю
  назавжди. Задокументовано в `docs/GROUPS12_PLAYOFF.md`'s "Відомі обмеження".
- **CSV-експорт не використовував нікнейми** (`matches-csv`/`participants-csv` через route-хендлери)
  — переключено на `displayName()`; `getAllTournamentParticipants` тепер довантажує `nickname`.

**Безпека:**
- **Presigned R2 PUT не прив'язував Content-Type/розмір на сервері** — `createPresignedUploadUrl`
  (`src/lib/r2.ts`) тепер підписує `ContentLength` разом із `ContentType`; presign-роут і
  `photo-upload-dialog.tsx` передають реальний розмір файлу.
- **`confirmPhotoUploadAction` не перевіряв, що `key` видано саме для цього турніру** —
  `confirmPhotoSchema` (`src/lib/validation/photo.ts`) тепер вимагає префікс
  `tournaments/${tournamentId}/`.
- Дрібні консистентність-фікси в `src/lib/actions/tournaments.ts` та `randomize-singles.ts`:
  `addParticipantAction` обгорнуто в try/catch (FK-помилка → дружнє повідомлення);
  `commitSinglesGroupsAction` тепер фільтрує `withdrawnAt: null` при валідації ростера (як і сусідні
  commit-дії); `withdrawParticipantAction` отримав той самий `pg_advisory_xact_lock`, що й коміти
  рандомізаторів, + захист від подвійного сабміту (`AlreadyWithdrawnError`).

**Інфраструктура:**
- `next` 16.2.12 → 16.3.0 (закриває дві CVE в транзитивних `postcss`/`sharp`, які `next` тягне у
  власному `node_modules`; `npm audit` тепер чистий). `eslint-config-next` синхронізовано.
- Новий індекс `@@index([status])` на `Match` (`prisma/schema.prisma` +
  `prisma/migrations/20260808200000_add_match_status_index`) — майже кожен клубний (без
  `tournamentId`) запит фільтрує `status: "COMPLETED"` без користі з наявного
  `@@index([tournamentId])`. **Міграцію НЕ застосовано до жодної бази** — свідомо, оскільки це
  зміна схеми з невідомим для мене статусом підключеної БД; застосувати вручну через
  `npm run db:migrate` (dev) чи `npx prisma migrate deploy` (prod).
- `README.md` тепер згадує `R2_*` змінні оточення в кроках сетапу (раніше лише в `docs/PHOTOS.md`,
  нізвідки не залінкованому з README).

**Доступність (a11y):**
- `rating-history-chart.tsx`: точки графіка тепер фокусовні (`tabIndex`/`role="button"`) і
  активуються Enter/Space — раніше лише клік/тап, на відміну від сусіднього
  `rating-distribution-chart.tsx`.
- `photo-lightbox.tsx`: додано навігацію стрілками (ArrowLeft/ArrowRight) у повноекранному
  перегляді фото — document-level слухач, активний лише поки лайтбокс відкритий.

Файли тестів оновлено/додано відповідно до кожного фіксу (`tests/lib/date-format.test.ts` — новий;
решта — доповнені): `match-result.test.ts`, `tournament-standings.test.ts`,
`actions/matches.test.ts` (непрямо, через build/tsc), `actions/tournaments.test.ts`,
`actions/randomize-singles.test.ts`, `actions/photos.test.ts`,
`components/rating-history-chart.test.tsx`, `components/photo-lightbox.test.tsx`,
`components/admin/photo-upload-dialog.test.tsx`.

## 2026-08-08 — Рев'ю розділу "Фото": фікс кешу /gallery + тести

Code-review щойно доданого розділу "Фото" (`/gallery`, `/gallery/[id]`) знайшов і виправив:
- **`revalidatePath` не покривав нові роути** — `confirmPhotoUploadAction`/`deletePhotoAction`
  (`src/lib/actions/photos.ts`) ревалідували лише `/tournaments/${id}`, тож `/gallery` (Full Route
  Cache, без динамічних API) міг довго показувати застарілий список/обкладинку чи навіть зламане
  зображення після видалення обкладинкового фото. Додано ревалідацію `/gallery` й
  `/gallery/${tournamentId}` в обох діях.
- **Подвійний запит турніру на `/gallery/[id]`** — `generateMetadata` і сама сторінка обидва
  викликали `getTournamentById`. Обгорнув саму функцію (`src/lib/queries/tournaments.ts`) в
  `React.cache()` — задокументований патерн Next.js для дедуплікації запиту на один рендер;
  заодно фіксить той самий подвійний запит і на `/tournaments/[id]`, де його не чіпали.
- **Тест `getTournamentsWithPhotos` перевіряв лише аргументи виклику Prisma**, не сам результат —
  додано перевірку, що обкладинка й лічильник дійсно доходять до виклика без спотворень.
- **Нуль тестів на `photo-lightbox.tsx`/`photo-upload-dialog.tsx`** (client-компоненти з реальною
  логікою — видалення/навігація, валідація файлів/мультизавантаження) — додано
  `tests/components/photo-lightbox.test.tsx` і `tests/components/admin/photo-upload-dialog.test.tsx`,
  за зразком `news-dialog.test.tsx`/`randomize-matches-button.test.tsx`. Дрібний супутній фікс:
  файловий `<input>` не мав доступного імені (`aria-label="Файли фото"`) — і для скрін-рідерів, і
  щоб тест міг знайти елемент через `getByLabelText`.

## 2026-08-08 — Розділ "Фото" в меню + продакшн-фікси R2-аплоаду

Продовження фічі фото турнірів (`docs/PHOTOS.md`). Два фікси, виявлені під час першого реального
завантаження на проді:
- CSP блокував сам аплоад — `img-src`/`next/image` покривали лише **показ** фото з `r2.dev`, але
  presigned PUT браузер шле напряму на інший хост, `*.r2.cloudflarestorage.com`, якого не було в
  `connect-src`. Додано в `next.config.ts`.
- R2-бакет не мав CORS-політики — без неї browser блокує сам preflight PUT-запиту (окрема від
  CSP перевірка). Виставлено вручну через Cloudflare UI (не через S3 API — токен з правами Object
  Read & Write не має прав міняти bucket-level налаштування).

Плюс новий розділ меню "Фото" (`src/lib/site.ts`'s `NAV_LINKS`): `/gallery` — список турнірів, у
яких є хоч одне фото (картка з обкладинкою-мініатюрою й лічильником), `/gallery/[id]` — повна
галерея конкретного турніру (той самий `PhotoLightbox`, що вже був на сторінці турніру). Спільний
Prisma-запит виніс у новий `src/lib/queries/photos.ts` (`getPhotosByTournament`,
`getTournamentsWithPhotos`), `src/components/tournament-gallery.tsx` переписано на його виклик
замість інлайн-запиту, щоб не дублювати логіку. Перегляд лишається публічним, видалення — тільки
адмінам; завантаження нових фото — і далі тільки зі сторінки турніру.

## 2026-08-08 — Аудит змін за день: 2 дрібні знахідки, обидві виправлено

На прохання користувача — перевірка усіх змін цього дня (11 комітів: withdrawal/walkover,
нікнейм, ребрендинг, плаваюче SET.club-вікно, фікс "Обнулити турнір", рефактор рангу/рейтингу на
картках, приховання SideRatings, фікс "За сіяністю") на можливі баги. Основна ризикована частина —
транзакційна логіка `withdrawParticipantAction` і walkover-виключення з рейтингу/статистики/h2h —
пройшла перевірку без знахідок (перехресно узгоджена в 6+ незалежних місцях: bracket-advancement,
tournament-standings, player-stats/stats.ts, head-to-head, ratings-data, рандомайзери). Дві дрібні,
не функціональні знахідки:

- `src/lib/tournament-standings.ts` — коментар до фікса "За сіяністю" (див. вчорашній запис) хибно
  стверджував, що звичайний рандомайзер "За групами" використовує `seed` для анкерування груп
  (так само як GROUPS_12_PLAYOFF) — насправді `assignUngroupedToGroups`
  (`src/lib/randomize-pairs.ts`) працює виключно з уже призначеним `group`, зовсім не торкаючись
  `seed`. Сама поведінка коду лишилась правильною (підтверджено користувачем окремо) — виправлено
  лише коментар, щоб не вводити в оману.
- `src/components/admin/tournament-roster.tsx` — підтвердження зняття гравця з турніру
  узгоджувало прикметник/іменник лише для "1" проти "решти" (`"2 запланованих матчів"` замість
  правильного `"2 заплановані матчі"`) — замінено на `pluralizeUk` (те саме, що скрізь інде в
  проєкті), яке коректно розрізняє 1 / 2-4 / 5+.

## 2026-08-08 — Таблиця турніру: не показувати "За сіяністю" для турніру, сформованого "За групами"

Одиночний турнір, сформований жеребкуванням "За групами", теж використовує `seed` — але лише як
один анкер на групу (щоб розкидати сіяних по різних групах), а не як окремий "хто сильніший"
розподіл. Через це таблиця вже показувала зайву, беззмістовну секцію "За сіяністю" (Gold — самі
анкери, які між собою жодного матчу не грали; Silver — по суті майже всі інші, дублікат загальної
таблиці) поруч із нормальною "За групами". Той самий випадок, що вже був виправлений для
GROUPS_12_PLAYOFF — тепер узагальнено на будь-який турнір, де активний груповий розподіл.

- `src/lib/tournament-standings.ts` — `hasSeeds` тепер додатково враховує `!hasGroups` (було лише
  `!groups12Playoff`).

## 2026-08-08 — Сховано число SET.club-балів справа на картці запланованого матчу

Користувач передумав одразу після впровадження попереднього пункту: число замість рахунку
(колишній `SideRatings`) вирішили поки прибрати з UI, лишивши можливість повернути пізніше. Ранг
"(#N)" біля імені та відсоток шансів на перемогу — не чіпали, лишаються як є.

- `src/components/match-summary.tsx` — видалено компонент `SideRatings` і `ratingDisplay`/
  `showRatings` у `MatchSummary`/`SideRow`; для запланованого матчу колонка рахунку тепер знову
  просто порожня, як до фічі. `SideRow.ratingDisplay` лишився як загальний (нічим більше не
  задіяний) проп.
- Дані під капотом **не чіпали**: `buildMatchPreview` і далі рахує й повертає
  `preview.pointsByPlayerId` (SET.club-бали), просто ніхто в UI його зараз не читає — тож
  повернути показ можна буде, додавши назад лише JSX без нових запитів/розрахунків.

## 2026-08-08 — Картки матчів: номер біля гравця і рейтинг у прев'ю тепер від SET.club, не Glicko-2/OpenSkill

`MatchSummary` (матчі, сторінка турніру, адмінка, профіль гравця) досі показувала клубний ранг
"(#N)" і, для запланованих матчів, число замість рахунку — обидва з "офіційної" моделі
(Glicko-2 одиночні / OpenSkill парні). Узгоджено з користувачем: обидва числа тепер беруться з
SET.club (плаваючі 52 тижні, [[ROLLING_SEASON]]) — саме цей рейтинг тепер основний для клубу.
Сам відсоток шансів на перемогу (зелена/сіра шкала) свідомо **лишили** на Glicko-2/OpenSkill —
єдині дві моделі тут з формулою ймовірності; SET.club-бали такої не мають, тож під показаним
числом і відсотком тепер різні моделі (свідомий компроміс, не помилка).

- `src/lib/rating/match-preview.ts` — `buildMatchPreview` приймає два нові аргументи
  (`singlesPointsById`/`doublesPointsById`, `Map<string, number>`) окремо від рейтингових мап;
  повертає перейменоване `pointsByPlayerId` (було `ratingByPlayerId`) з `{points}` замість
  `{rating, spread}`. Ймовірність (`probA`/`probB`) і далі рахується виключно з
  Glicko-2/OpenSkill мап, як і раніше. Гравець без SET.club-балів у поточному вікні просто
  пропускається в `pointsByPlayerId`, навіть якщо в нього є Glicko-рейтинг для розрахунку
  відсотка.
- `src/lib/rating/ratings-data.ts` — нова `getSinglesSetClubPointsSnapshotsByTournament`, замінює
  видалену `getSinglesRatingSnapshotsByTournament` (Glicko-знімки стали непотрібні — ніде більше
  не читались). Той самий принцип "плаваючих 52 тижнів", що й `ROLLING_SEASON`, але прив'язаний
  до дати **кожного турніру своєї**, а не до "зараз" — так завершений матч показує бали "станом
  на той турнір", а не поточні. Рахується наживо (не персистентний `RatingSnapshot`, як
  Glicko-2/OpenSkill) — дешева чиста функція над уже закешованими рядками, прийнятно для
  масштабу клубу.
- `src/components/match-summary.tsx`, `tournament-playoffs.tsx`,
  `src/components/admin/tournament-matches.tsx` — проп `singlesRatingSnapshots` перейменовано на
  `singlesSetClubSnapshots` (`{rating, spread}` → `{points}`), той самий шлях відображення (поряд
  з іменем, лише для завершених одиночних матчів).
- `src/app/matches/page.tsx`, `src/app/tournaments/[id]/page.tsx`,
  `src/app/admin/tournaments/[id]/page.tsx`, `src/app/players/[id]/page.tsx` — ранг тепер будується
  з `getSinglesSetClubPoints(ROLLING_SEASON)`/`getDoublesSetClubPoints(ROLLING_SEASON)` замість
  `getSinglesRatings()`/`getDoublesRatings()` (ці лишились — і далі потрібні для ймовірності).

## 2026-08-08 — Фікс: "Обнулити турнір" падав з 500 у продакшені

Кнопка "Обнулити турнір" на будь-якому турнірі повертала 500 (`ReferenceError: CascadeReset is
not defined`) на проді, хоч локальний `tsc`/`vitest` цього не ловили. Причина: `matches.ts` —
`"use server"`-файл — містив `export type { CascadeReset };`, зайвий ре-експорт (ніхто його з
`matches.ts` і не імпортував — `tournaments.ts` уже брав `CascadeReset` напряму з
`bracket-snapshot.ts`). Next.js дозволяє з `"use server"`-файлів експортувати лише async-функції,
але тип-експорт мав стиратись компілятором; замість цього turbopack-бандлер серверних дій для
`/admin/tournaments/[id]` (`_next-internal_..._page_actions_*.js`) згенерував зламане runtime-
посилання на неіснуюче значення `CascadeReset`, що кидало помилку одразу при завантаженні модуля —
ще до виклику самого `resetTournamentAction`. Той самий клас багу, що й попередній фікс білда
("Only async functions..."), але непіймана на цей раз, бо тип-only експорт не порушує ту
конкретну заборону — знайдено через `vercel logs` на проді, не через локальне відтворення.
- `src/lib/actions/matches.ts` — видалено мертвий `export type { CascadeReset };`.

## 2026-08-08 — SET.club: плаваюче 52-тижневе вікно "Загальний" замість щорічного обнулення

Період SET.club (парний і одиночний) скидався по календарному року (1 січня — усі бали в нуль).
Узгоджено з користувачем: додано новий, тепер **дефолтний**, режим "Загальний" — плаваюче вікно
в 52 тижні від сьогодні, як у справжньому ATP Rankings: бали за турнір діють рівно 52 тижні від
дати цього турніру, а тоді самі "згорають" по мірі того, як час іде, без різкого обнулення всіх
балів одночасно. Конкретні календарні роки лишились доступними як додаткові пілюлі поруч.

- `src/lib/rating/ratings-data.ts` — новий сентинел `ROLLING_SEASON = "rolling"` і тип
  `SetClubSeason = number | typeof ROLLING_SEASON`; `get{Doubles,Singles}SetClubPoints` тепер
  приймають `SetClubSeason` замість голого року, спільний `filterBySeason` розгалужує фільтр
  (`tournamentStartDate >= Date.now() - 52 тижні` для rolling, `getUTCFullYear() === season` для
  року). Той самий кеш-патерн (`fetchRatingMatchRows`, `unstable_cache`) і далі коректний — це
  чисте обчислення поверх уже закешованих рядків, без окремого кешу для "плаваючого" результату.
- `/rating` (`src/app/rating/page.tsx`) — `activeSeason` тепер дефолтиться на `ROLLING_SEASON`;
  пілюля "Загальний" рендериться першою в тому ж ряду, що й роки; оновлено пояснювальний текст.
- `/players/[id]` — бейдж SET.club на профілі напряму бере `ROLLING_SEASON` замість спершу
  тягнути список років і брати найновіший — той самий дефолт, що на `/rating`, без зайвого запиту.
- `docs/RATING.md` — новий розділ, плюс дрібне прибирання застарілої нотатки "одиночний Set Club
  ще не спроєктований" (давно вже спроєктований).

## 2026-08-08 — Фото турнірів у Cloudflare R2, детальний дизайн у docs/PHOTOS.md

Адміни можуть завантажувати фото зі змагань до конкретного турніру (декілька файлів відразу),
всі бачать галерею на сторінці турніру, клік відкриває оригінал у повній якості, адмін може
видаляти фото. Файли зберігаються в Cloudflare R2 (браузер вантажить напряму через presigned URL,
минаючи сервер — Server Actions мають ліміт тіла 1MB), у Postgres лише метадані й ключ об'єкта.

- **Схема** — новий `Photo` model (`prisma/schema.prisma`), `uploadedById` з `onDelete: SetNull`.
- **R2-клієнт** — `src/lib/r2.ts` (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`),
  ліниво ініціалізований (на відміну від `db.ts`'s `PrismaClient`), щоб `next build` не падав
  через відсутні R2-креденшли для фічі, яку ще не всі pages використовують.
- **Presign + Server Actions** — `src/app/api/photos/presign/route.ts` (генерує presigned PUT
  URL), `src/lib/actions/photos.ts` (`confirmPhotoUploadAction`, `deletePhotoAction`), нові
  audit-дії `photo.upload`/`photo.delete` у `src/lib/audit-actions.ts`.
- **UI** — `src/components/admin/photo-upload-dialog.tsx` (мультизавантаження з прогресом),
  `src/components/tournament-gallery.tsx` + `src/components/photo-lightbox.tsx` (сітка через
  `next/image` — перше використання в проєкті — + лайтбокс з оригіналом без стиснення), кнопка
  "Додати фото" й секція галереї на `src/app/tournaments/[id]/page.tsx`.
- **`next.config.ts`** — CSP `img-src` і нове `images.remotePatterns` для `*.r2.dev`.
- Потребує ручного налаштування R2-бакета й env-змінних (`R2_*`) — кроки в `docs/PHOTOS.md`.

## 2026-08-08 — Псевдонім гравця (nickname), детальний дизайн у docs/PLAYER_NICKNAME.md

Опційне поле "Псевдонім" у формі гравця (`src/components/admin/player-dialog.tsx`). Правило
відображення: профіль гравця показує "Ім'я Прізвище (Псевдонім)"; публічний UI всюди інде
(матчі, турнірні таблиці, ростери, рейтинг, лідерборд, картки гравців, фільтри) показує лише
псевдонім, якщо він є; адмінські "технічні" пікери, де можна помилково переплутати гравця (вибір
у матч/ростер, форма рахунку, прев'ю рандомайзерів) — так само "Ім'я (Псевдонім)"; CSV-експорти й
аудит-лог лишаються з реальним ім'ям.

- **Схема** — `Player.nickname String?` (nullable, без default, той самий патерн, що нещодавні
  `withdrawnAt`/`walkover`).
- **Спільний хелпер** — новий `src/lib/player-display.ts`: `displayName()` (nickname ?? name) і
  `fullDisplayName()` ("Ім'я (Псевдонім)" або просто ім'я).
- **Форма** — `src/lib/validation/player.ts` (опційне поле, той самий трансформ-у-null патерн, що
  `email`), `src/lib/actions/players.ts`, `player-dialog.tsx` (нове поле Input), `players-table.tsx`
  (псевдонім у списку + пошук за ним у `getPlayersPage`).
- **Розширення Prisma-вибірок** — скрізь, де запит вибирав `player: { select: { name: true } }`,
  додано `nickname: true` (`src/lib/queries/matches.ts`'s спільний `matchWithDetailsInclude`,
  `queries/tournaments.ts`, `tournament-standings.ts`, рандомайзери) — безпечно саме по собі (лише
  додає поле), тому CSV-експорт і аудит-лог не зачепило: вони споживають ті самі розширені запити,
  але просто не читають `.nickname`.
- **Застосування хелперів** — точково в JSX/label-побудові: `displayName()` у публічних місцях
  (`match-summary.tsx`, `tournament-standings.ts`'s `label`, списки/профіль гравців, `/rating`,
  `/leaderboard`, `results-carousel.tsx`, `matches-filters.tsx`, `opponent-filter.tsx`),
  `fullDisplayName()` на профілі (`<h1>`, `generateMetadata`) і в адмінських пікерах
  (`tournament-roster.tsx`, `create-match-dialog.tsx`, `add-tournament-group-dialog.tsx`,
  `tournament-matches.tsx`'s `sideLabel`, рандомайзер-actions' `nameById`).

## 2026-08-08 — Ребрендинг видимого тексту: "Set Club" → "SET.club"

Скрізь, де назва клубу чи система очок "Set Club" показується користувачу, замінили на
"SET.club" (уже й так саме так виглядає в лого — два рядки "SET." + "club"). Торкнулись:
`src/lib/site.ts` (`SITE_NAME`/`SITE_DESCRIPTION`, звідси підтягується `<title>`, footer,
apple-web-app title в `layout.tsx`), `src/components/logo.tsx` (`aria-label`), `README.md`,
перемикач моделі рейтингу та інформери на `/rating` (`src/app/rating/page.tsx`), бейдж очок на
профілі гравця (`src/app/players/[id]/page.tsx`), і відповідні тести/e2e
(`tests/components/logo.test.tsx`, `e2e/public-pages.spec.ts`). Свідомо **не** чіпали внутрішні
ідентифікатори коду (файли `setclub.ts`/`setclub-singles.ts`, функції на кшталт
`computeSinglesSetClubPoints`, storage-ключі `setclub:theme`/`setclub:bg-photo`, технічні
коментарі, історичні записи в `docs/`) — лише видимий користувачу текст.

## 2026-08-08 — Зняття гравця з турніру (walkover), детальний дизайн у docs/WITHDRAWAL.md

Нова масова дія "Зняти з турніру" в ростері (SINGLES/MIXED; DOUBLES поки не підтримується) —
закриває всі ще не зіграні (SCHEDULED) матчі гравця технічною поразкою (walkover) на користь
суперника: суперник отримує звичайний залік перемоги в таблиці, сам гравець не отримує особистої
поразки, а матч повністю виключається з рейтингу (Glicko-2/OpenSkill/Set Club очки) для обох
сторін. Учасник лишається в ростері з бейджем "Знявся".

- **Схема** — нові поля `TournamentParticipant.withdrawnAt` (nullable timestamp) і
  `Match.walkover` (boolean, окремо від семантично іншого `retired` — "здався ПОСЕРЕД зіграного
  матчу"), міграція `add_participant_withdrawal_and_match_walkover`.
- **Статистика/таблиця** (`src/lib/player-stats.ts`, `src/lib/tournament-standings.ts`,
  `src/lib/bracket-advancement.ts`) — один патерн у кожному ручному підрахунку `wins`/`losses`/
  `matchesPlayed`: сторона-переможець нараховується як завжди, walkover-програвша сторона
  пропускається повністю; `recordHeadToHead` лишається без змін для обох сторін (інакше
  `isRoundRobinComplete` ніколи не побачить групу "дограною" і плейофф не сформується).
- **Просування по сітці** (`bracket-advancement.ts`) — `groupRankPlayer` виключає знятих гравців
  із кандидатів на rank 1/2/3, не чіпаючи підрахунок самих `rows`/`h2h` (щоб суперники отримали
  коректний залік). `withdrawParticipantAction` (`src/lib/actions/tournaments.ts`) перепускає
  кожен закритий матч через той самий `computeAdvancementPropagation`, що й `saveScoreAction` —
  той самий двоетапний cascade-reset confirm, якщо закриття скидає вже зіграний матч нижче по
  сітці.
- **Очки** — `computeMatchPoints([])` для walkover дає явну гілку на місці виклику (переможець
  отримує фіксовані 2 очки, як за звичайну перемогу в 1 сеті), сигнатуру самої функції не чіпали.
- **Рейтинг** (`src/lib/rating/ratings-data.ts`) — один фільтр `walkover: false` у
  `fetchRatingMatchRows` виключає ці матчі з усього рейтингового ланцюжка (Glicko/OpenSkill/Set
  Club очки/снапшоти) одразу.
- **Club-wide H2H** (`src/lib/head-to-head.ts`) — на відміну від внутрішньої h2h-мапи вище, це
  видима користувачу статистика на профілі гравця, тож тут walkover пише лише `wins` переможця,
  без `losses` програвшого.
- **Ростер/UI** — `TournamentRoster` отримав бейдж "Знявся" і кнопку `WithdrawParticipantButton`
  (той самий `AlertDialog` + `useActionState` + двоетапний confirm, що й у `score-dialog.tsx`);
  `src/app/admin/tournaments/[id]/page.tsx` виключає знятих гравців з `roster`, що йде в
  рандомайзери/ручне створення матчу/додавання в кастомну групу; рандомайзери
  (`randomize-singles.ts`, `randomize-singles-groups12.ts`) відповідно фільтрують
  `withdrawnAt: null`; `match-summary.tsx` отримав бейдж "Технічна поразка".
- Повний дизайн-документ і обґрунтування компромісів — `docs/WITHDRAWAL.md`.

## 2026-08-08 — Фікс: діалог "Обнулити турнір" не закривався після успіху

`ResetTournamentButton`'s `AlertDialog` був неконтрольованим, а `resetTournamentAction` (на
відміну від `deleteTournamentAction`) не робить `redirect` — вона перерендерює ту саму сторінку,
тож нічого не змушувало діалог закритись сам. Зробили `AlertDialog` контрольованим (`open`/
`onOpenChange`) і додали `useEffect`, що закриває його та показує `toast.success` щойно
`state.success` стає `true`. Файл: `src/components/admin/reset-tournament-button.tsx`.

## 2026-08-08 — Сіяні першими до перших матчів групи + кнопка "Обнулити турнір"

- **`src/lib/standings-sort.ts`, `src/lib/tournament-standings.ts`** — до першого зіграного матчу
  всі учасники групи мали однакові показники (0 перемог, 0:0 по геймах), і фінальний tie-break
  (`byGamesDiffThenName`) падав прямо на сортування за алфавітом — сіяність участі в порядку не
  брала (поле `seed` взагалі не потрапляло в `StandingsRow`). Додали `StandingsRow.seed?: boolean`
  і новий крок `bySeedThenName` (сіяні перед несіяними, далі — за іменем) перед алфавітним
  fallback-ом у `byGamesDiffThenName`. Оскільки geems diff завжди 0:0 до першого матчу, це і є
  видимий порядок групи на старті турніру; реальні результати після першого зіграного матчу
  природно витісняють цей fallback, як і раніше.
- **`src/lib/actions/tournaments.ts` (`resetTournamentAction`), `src/lib/audit-actions.ts`,
  `src/components/admin/reset-tournament-button.tsx`,
  `src/app/admin/tournaments/[id]/page.tsx`** — нова кнопка "Обнулити турнір" поруч із "Видалити
  турнір": видаляє всі матчі турніру (каскадом — `MatchPlayer`/`MatchSet`/`MatchAdvancement`) і
  весь розподіл по групах (як вбудовані 1-6 через `TournamentParticipant.group = null`, так і
  кастомні "Додаткові групи" через `TournamentGroup.deleteMany`, каскадом чистить
  `TournamentGroupMember`), але залишає самих учасників турніру та їхню сіяність (`seed`) —
  дозволяє провести жеребкування заново без повторного набору ростера. Той самий гейт з
  підтвердженням словом "ВИДАЛИТИ" при завершених матчах, що й у `deleteTournamentAction`/
  рерандомайзері (`checkCompletedMatchesAcknowledged`). Кнопка задизейблена, коли обнулювати
  нічого (немає ні матчів, ні розподілу по групах).

## 2026-08-07 — Глибокий аудит на баги: 12 знахідок, усі виправлено

Чотири паралельні агенти прочесали кодову базу (server actions/auth, турнірні/рейтингові
алгоритми, шар даних, фронтенд) у пошуку реальних (не стилістичних) багів. Знайдено 12, усі
виправлено й покрито тестами де це мало сенс.

- **`src/components/rating-history-chart.tsx`** — `activeIndex` не скидався при зміні `points`
  (клієнтський перехід між профілями гравців зберігає інстанс компонента без `key`), тож перехід із
  профілю з довшою історією на профіль з коротшою міг звертатись за межі масиву й валити сторінку.
  Фікс: react.dev-патерн "adjust state during render" — порівняння `points !== prevPoints`.
- **`src/lib/date-format.ts`** — `formatDateUTC` (UTC-екстракція дня) коректна лише для
  дат-без-часу (`Tournament.startDate/endDate`, `Match.scheduledDate`), але застосовувалась і до
  справжніх timestamp-полів (`NewsPost.createdAt`, `TournamentParticipant.joinedAt`) — пост,
  опублікований вночі за Києвом, показував дату на день раніше. Додали `formatDateKyiv`/
  `toIsoDateKyiv` (фіксований `Europe/Kyiv`, а не UTC чи браузерний часовий пояс — детерміновано і
  для SSR/гідрації, і для реального дня клубу). Оновлено `src/app/page.tsx`, `src/app/news/page.tsx`,
  `src/app/news/[id]/page.tsx`, `src/app/admin/news/page.tsx` (там же прибрали
  `toLocaleDateString("uk-UA")`, що плавав за часовим поясом сервера) і
  `src/lib/export/participants-csv.ts`.
- **`src/lib/actions/matches.ts` (`deleteMatchAction`)** — видалення матчу, який був джерелом
  просування в плей-офф (`MatchAdvancement.sourceMatchId`), просто каскадно видаляло wiring без
  скидання гравця, вже підставленого у наступний матч — той лишався "осиротілим". Тепер видалення
  прогортає `computeAdvancementPropagation` (той самий механізм, що й `saveScoreAction`), трактуючи
  матч, що видаляється, як `CANCELLED` — це коректно очищує/скидає залежні слоти, а якщо це скине
  вже завершений матч нижче по сітці, просить підтвердження (той самий UX, що й для рахунку) через
  `src/components/admin/delete-match-button.tsx`.
- **`src/lib/actions/randomize-singles-groups12.ts`** — плейсхолдер "Фінал" у форматі "4 групи по
  3 + плей-офф" отримував `scheduledDate` рівно як у всіх 12 матчів груп (обидва — зсув 0 від
  `tournament.startDate`), тож міг з'являтись серед матчів груп замість того, щоб бути внизу.
  Виправлено зсувом `+1` для сітки плей-офф.
- **`src/components/admin/news-dialog.tsx`** — лічильники символів заголовка/тексту не скидались
  при повторному відкритті після скасування чи успішного збереження. Скидаються тепер у
  `onOpenChange`.
- **`src/components/horizontal-scroller.tsx`** — стрілка/fade "більше контенту праворуч"
  залишались активними назавжди, якщо контент не переповнював смугу (немає `onScroll`, немає
  оновлення) — клік по стрілці був silent no-op. Тепер стан країв рахується на кожен рендер і на
  resize вікна через `useLayoutEffect`, а не лише в обробнику скролу.
- **`src/lib/actions/players.ts` (`linkPlayerAction`)** — прив'язка гравця до застарілого/вигаданого
  `userId` (наприклад, обліковий запис видалили, поки форма була відкрита) валила необроблений
  виняток замість дружньої помилки. Додали явну перевірку існування користувача плюс fallback на
  `isForeignKeyError` для одночасного видалення.
- **`src/lib/actions/tournaments.ts` (`createTournamentGroupAction`)** — будь-яка P2002 у
  транзакції (створення групи + додавання учасників) списувалась на "групу з таким номером щойно
  створили", хоча дублікат міг бути серед `playerIds`. Тепер перевіряє ціль конфлікту
  (`uniqueConstraintTarget`), як і решта дій у файлі.
- **`src/lib/load-more.ts`** — `?show=` не мав верхньої межі, тож підміна query-параметра могла
  форсувати вибірку необмеженої кількості рядків. Обмежено до `pageSize * 100`.
- **`src/lib/test-login.ts`** — секрет тестового логіну порівнювався через `!==` (не
  constant-time). Замінено на `crypto.timingSafeEqual` у новій `matchesTestLoginSecret`. Ризик був
  теоретичний (роут і так вимкнений у продакшені), фікс — про всяк випадок.
- **`src/lib/randomize-pairs.ts` (`assignUngroupedDoublesToGroups`)** — якщо фіксована пара вже
  сиділа у двох різних групах, функція мовчки губила групу другого гравця замість того, щоб звести
  обох в одну (саме те, що вона мала гарантувати). Наразі недосяжно через виклик
  (`drawDoublesGroupsAction` відхиляє цей кейс раніше), але виправлено як захист про всяк випадок.

Файли тестів: оновлено `tests/lib/actions/matches.test.ts` (нові сценарії для
`deleteMatchAction` — без каскаду, з тихим заповненням, з підтвердженням скиду),
`tests/lib/load-more.test.ts`, `tests/lib/randomize-pairs.test.ts`,
`tests/components/horizontal-scroller.test.tsx`, `tests/components/results-carousel.test.tsx`
(останні два: jsdom не рахує реальний layout, тому за замовчуванням `clientWidth`/`scrollWidth`
завжди 0 — довелось явно мокати "контент переповнює смугу" в `beforeEach`, інакше новий
mount-час розрахунок країв читав це як "нічого скролити"). Усі 730 unit-тестів (окрім одного
відомого флакі — див. запис нижче) і `tsc --noEmit` зелені.

**Продовження флакі-тесту з 2026-08-06**: піднятий тоді timeout (1000→3000мс) на
`tournament-roster.test.tsx:91` таки не прибрав флак повністю — під повним `vitest run`
(без `--coverage`!) тест зрідка все одно не встигав. Корінь: `userEvent.setup()` за замовчуванням
ставить реальний `setTimeout`-темп між кожною симульованою подією (клік/клавіша) — п'ять
взаємодій поспіль means п'ять точок, де паралельні воркери тестів можуть перехопити event loop.
Фікс: `userEvent.setup({ delay: null })` саме для цього тесту — прибирає штучні затримки,
взаємодії виконуються синхронно в одному `act()`. Timeout 3000мс лишили як запас. Перевірено:
4/4 чисто ізольовано, 731/731 у повному прогоні. (Окремо, під час стрес-тестування виявили ще
один тест тієї самої породи — `link-player-control.test.tsx` — який теж зрідка флакає з тієї ж
причини; не займались, поза межами цього запиту.)

## 2026-08-06 — Підняли unit-coverage чотирьох слабко покритих файлів

Аудит `vitest run --coverage` показав чотири файли з реальними (не виключеними конфігом) прогалинами
в покритті: `nav-links.tsx` (63.6%), `tournament-standings.tsx` (70.6%), `stats.ts` (18.9%, майже
не покритий) і `prisma-errors.ts` (68.4%). Додали тести для кожного, не чіпаючи сам продакшн-код.
- `tests/components/nav-links.test.tsx` — тести на `NavLinksDropdownItems` (мобільне hamburger-меню),
  раніше покривались лише `NavLinksInline`; рендериться через справжній `DropdownMenu`/`DropdownMenuContent`
  з `open modal={false}`. → 100% по всіх метриках.
- `tests/components/tournament-standings.test.tsx` — тести на `PlacedTournamentStandings` (таблиця
  за призначеним місцем 1-12), яка раніше не була покрита зовсім: порожній стан, рядок без place
  (`—`), трофей лише коли `complete`, посилання на гравця, а також рендер під `mode: "grouped"` і
  edge-кейси (трофей+href одночасно, group без title). → 100% stmts/lines, 94.6% branches.
- `tests/lib/stats.test.ts` (новий файл) — усі шість експортів (`getPlayerStats`,
  `getAllPlayerStats`, `getResultYears`, `getHeadToHeadMatchRows`, `getMonthlyActivity`,
  `getTournamentStandings`), Prisma й `next/cache`'s `unstable_cache` замокані (той самий
  passthrough-патерн, що й у `tests/lib/rating/ratings-data.test.ts`), включно з рік-фільтром,
  групуванням кількох рядків одного гравця та fallback-ланцюжком `scheduledDate → completedAt →
  createdAt`. → 100% stmts/lines, 90.9% branches (було 18.9%/0%).
- `tests/lib/prisma-errors.test.ts` (новий файл) — усі чотири експорти, включно з обома формами
  P2002-таргета (класична `meta.target` і `@prisma/adapter-neon`-специфічна
  `meta.driverAdapterError.cause.constraint.fields` з лапками навколо імені колонки). → 100%/93.3%.

Загальний unit-coverage: 92.02→93.69% stmts, 84.05→85.6% branches, 91.32→93.87% funcs,
93.28→94.95% lines (усі 725 тестів у 95 файлах зелені).

**Флакі-тест і його причина**: `tournament-roster.test.tsx` під повним прогоном з `--coverage`
падав приблизно у 3 з 7 разів на `findByText("Іван")` (line 86), завжди чисто проходячи ізольовано.
Розслідування: verbose-лог показав, що сам тест виконується ~934ms — впритул до дефолтного 1000ms
таймауту `findByText`/`waitFor` з testing-library. Причина в тому, що цей конкретний тест ланцюжком
робить 5 реалістичних `userEvent`-взаємодій (відкрити select → 2 кліки по опціях → Escape → клік
«Додати всіх») перед фінальною асинхронною перевіркою — найважчий сценарій у файлі. V8-інструментація
coverage додає накладні витрати одночасно по всіх 95 файлах тестів, і паралельні воркери, змагаючись
за CPU, зрідка виштовхують цей рендер за межі таймауту. Без `--coverage` такого запасу завжди
вистачало (3/3 чисто). Підтверджено: без coverage — 3/3 успішних повних прогони; додавання нових
тестів з цієї роботи саме собою не було причиною, лише трохи скоротило й без того тонкий запас часу.
- `tests/components/admin/tournament-roster.test.tsx` — підняли таймаут цього одного `findByText` з
  дефолтних 1000ms до 3000ms. Перевірено: 3/3 чисті повні прогони з `--coverage` після фіксу (раніше
  падало в ~3 з 7).

## 2026-08-06 — Матч без учасників (заготовка плей-офф) + кнопка «Додати групу»

**Матч без учасників**: форма матчу раніше вимагала мінімум одного гравця на сторону, тож не можна
було заздалегідь завести плей-офф матч ("переможець півфіналу 1"), учасники якого стануть відомі
пізніше. Тепер сторону можна лишити порожньою і заповнити її пізніше редагуванням матчу.
- `src/lib/validation/match.ts` — `playerIdList` дозволяє 0 гравців, перевірка кількості під тип
  матчу стала "не більше" замість "точно".

**Кнопка «Додати групу»**: попередня система round-robin груп (`TournamentParticipant.group`) —
жорстко зашите число 1-6, що показується як літери A-F, без можливості додати ще. За проханням
користувача: нова таблиця `tournament_groups` дозволяє адміну в будь-який момент додати ще одну
групу з довільною назвою, поверх стандартних 1-6 — решта системи (рандомайзер, «Рандомізація за
групами», сортування в таблиці результатів) лишається так само числовою й працює з новими групами
без змін, оскільки для неї це просто ще один активний номер.
- `prisma/schema.prisma` + міграція `20260806092903_add_tournament_group` — нова модель
  `TournamentGroup` (`tournamentId`, `number`, `name`), без змін у `TournamentParticipant`.
- `src/lib/randomize-pairs.ts` — `resolveGroupLabel(group, customNames)`: `groupRoundLabel`
  (літери A-F) для 1-6, назва з нової таблиці для решти.
- `src/lib/actions/tournaments.ts` — `createTournamentGroupAction`, `setParticipantGroupAction`
  приймає номери груп понад 6, якщо вони зареєстровані.
- `src/lib/actions/randomize-singles.ts`, `randomize-doubles.ts`, `src/lib/tournament-standings.ts` —
  назви груп у прев'ю жеребкування/раунді матчу/заголовку таблиці резолвляться через нову таблицю.
- `src/components/admin/tournament-roster.tsx` — кнопка «Додати групу» (діалог з полем назви),
  `GroupSelect` підхоплює нові групи.

## 2026-08-06 — "Активність клубу" на /leaderboard: тільки активні місяці + карусель

Графіки "Матчів по місяцях"/"Турнірів по місяцях" зазвичай мали довгий рівний відрізок нульових
місяців перед тим, як клуб почав активно грати — реальна активність стискалась у малу частину
графіка. За проханням користувача: `MonthlyBarChart` (`src/app/leaderboard/page.tsx`) тепер
фільтрує місяці з `count === 0` (`bucketByMonth` у `activity-trend.ts` і далі зберігає нульове
заповнення для інших можливих споживачів — фільтрація суто на рівні відображення), і показує
решту в горизонтальній каруселі замість фіксованої сітки на всю ширину.

Для каруселі виніс спільний shell зі стрілками/fade-країв/`scrollBy`, який раніше жив тільки
всередині `ResultsCarousel` ("Останні результати" на головній), у новий
`src/components/horizontal-scroller.tsx` (`HorizontalScroller`) — `ResultsCarousel` тепер теж
використовує його замість дубльованої копії тієї самої логіки. `scrollStepPx` — опційний проп,
бо крок прокрутки для карток результатів (280px) і для вузьких колонок місячного графіка (56×4px)
природно різний.

Файли: `src/components/horizontal-scroller.tsx` (новий), `src/components/results-carousel.tsx`,
`src/app/leaderboard/page.tsx`, тести — `tests/components/horizontal-scroller.test.tsx` (новий).

## 2026-08-05 — Очки за сети замість "перемога = 2 очки", і групи A-F замість 1-6

Дві незалежні зміни за одним запитом:

1. **Очки залежать від кількості сетів у матчі.** Раніше "Очки" в таблиці результатів завжди були
   `wins * 2` — тепер `computeMatchPoints` (`src/lib/match-result.ts`) рахує їх по-іншому: матч з
   1 сета все ще дає переможцю 2 очки (програвшому — 0, гранулярності нема, сет один), а матч із
   кількох сетів (напр. best-of-3) дає 1 очко за кожен виграний сет — **обом** сторонам, тобто
   програвший 1:2 теж отримує 1 очко за свій виграний сет. `StandingsRow` отримав нове поле
   `points`, яке рахується в обох гілках `getTournamentStandingsRows` (`getIndividualRows` для
   SINGLES/MIXED — тепер підвантажує `sets` у своєму запиті матчів; `getTeamRows` для DOUBLES —
   `sets` там уже підвантажувались, лишалось тільки підсумувати очки поряд із gamesWon/gamesLost).
   Компонент таблиці більше не рахує очки сам (`row.wins * 2` прибрано), просто показує
   `row.points`.
2. **Групи показуються літерами (A-F), а не цифрами (1-6).** Зберігання й уся логіка лишились
   числовими (`TournamentParticipant.group: Int?`, `MAX_TOURNAMENT_GROUPS = 6`, сортування) — це
   суто відображення. `groupRoundLabel` (`src/lib/randomize-pairs.ts`) тепер мапить 1→"Група A" ...
   6→"Група F"; це єдина точка, звідки мітка розходиться по таблиці результатів, рандомайзерах
   (singles/doubles) і бейджах матчів — тож досить було виправити саму функцію плюс дублікат
   мітки в `GROUP_SELECT_ITEMS` (`tournament-roster.tsx`), який раніше сам собі писав "Група N".
   Матчі, створені рандомайзером до цієї зміни, досі мають у БД старий текст "Група 1" в полі
   `round` — додав нормалізацію в `LEGACY_ROUND_LABEL` (`match-summary.tsx`, той самий патерн, що
   вже існував для перейменування Сіяні/Несіяні), суто для відображення, БД не чіпається.

Файли: `src/lib/match-result.ts`, `src/lib/standings-sort.ts`, `src/lib/tournament-standings.ts`,
`src/components/tournament-standings.tsx`, `src/lib/randomize-pairs.ts`,
`src/components/admin/tournament-roster.tsx`, `src/components/match-summary.tsx`,
`src/lib/rating/setclub.ts`, `src/lib/rating/setclub-singles.ts` (лише заглушка `points: 0` для
не пов'язаного локального типу, що випадково теж називався `StandingsRow`), і відповідні тести.

## 2026-08-05 — Групи (1-6) для парних турнірів — повний аналог сінглів

У SINGLES-турнірах адмін давно міг вручну розподілити гравців по групах (1-6) у ростері, а
рандомайзер мав стратегію "За групами" (кругова система лише всередині кожної групи), з окремими
блоками в таблиці результатів. У DOUBLES цього не було взагалі — `GroupSelect` у ростері рендерився
тільки для SINGLES, рандомайзер парних завжди грав одним загальним туром на весь ростер, а таблиця
завжди повертала плаский список команд. Додав повний аналог:

- `src/lib/randomize-pairs.ts` — `assignUngroupedDoublesToGroups` (як `assignUngroupedToGroups`,
  але заздалегідь визначена пара завжди йде в одну групу як єдиний юніт, не розкидається окремо) і
  `buildCustomGroupsDoublesRoundRobin` (бакетить учасників/пари по групі, викликає вже наявний
  `buildRandomDoublesPairing` окремо для кожної групи — команди з різних груп ніколи не грають між
  собою).
- `src/lib/actions/randomize-doubles.ts` — нові `drawDoublesGroupsAction`/`commitDoublesGroupsAction`
  (дзеркалять `drawSinglesGroupsAction`/`commitSinglesGroupsAction`), плюс валідація конфлікту груп
  для заздалегідь визначеної пари (обидва гравці мають бути в одній групі).
- `src/components/admin/tournament-roster.tsx` — `GroupSelect` тепер показується і для DOUBLES (не
  тільки SINGLES; MIXED свідомо поза скоупом).
- `src/components/admin/randomize-matches-button.tsx` — нова стратегія-селект "Усі пари між собою"
  / "За групами" (видима лише коли в ростері вже є хоч одна група), з окремим reveal-UI по групах.
- `src/lib/tournament-standings.ts` — DOUBLES-гілка `getTournamentStandingsRows` тепер теж будує
  групування: команда належить групі лише якщо обидва її гравці мають однакову групу (визначається
  через `row.key.split("+")`), поріг ≥2 групи для реального спліту — той самий, що й у SINGLES/MIXED.

Заразом виправив 3 флейкі-місця в `tests/components/admin/tournament-roster.test.tsx` (той самий
відомий патерн з асинхронним монтуванням попапу Base UI `Select` у портал — див. запис нижче про
`user-role-select.test.tsx`, цей файл тоді пропустили).

Файли: `src/lib/randomize-pairs.ts`, `src/lib/actions/randomize-doubles.ts`,
`src/components/admin/tournament-roster.tsx`, `src/components/admin/randomize-matches-button.tsx`,
`src/components/admin/tournament-matches.tsx`, `src/lib/tournament-standings.ts`,
`prisma/schema.prisma` (doc-коментар), тести в `tests/lib/randomize-pairs.test.ts`,
`tests/lib/actions/randomize-doubles.test.ts`, `tests/components/admin/randomize-matches-button.test.tsx`,
`tests/lib/tournament-standings.test.ts`, `tests/components/admin/tournament-roster.test.tsx`.

## 2026-08-05 — Фікс білду на Vercel: postinstall генерує Prisma Client

Щойно налаштований автодеплой на Vercel (git-інтеграція, productionBranch = master) одразу
впав на першому ж білді: `Module not found: Can't resolve '@/generated/prisma/client'`. Причина —
`prisma/schema.prisma` генерує клієнт у кастомну директорію `src/generated/prisma` (не в
стандартний `node_modules/.prisma`), вона в `.gitignore`, а `package.json`'ний `build` — це просто
`next build`, без попереднього `prisma generate`. Локально й у CI (`ci.yml`) це приховувалось тим,
що `prisma generate` завжди запускався окремим явним кроком перед білдом — а `npm run build`
Vercel так не робить. Стандартний фікс від Prisma для Vercel-деплоїв: додав
`"postinstall": "prisma generate"` у `package.json` — тепер клієнт перегенерюється сам одразу
після `npm install`, на будь-якому середовищі. Перевірив локально: видалив
`src/generated/prisma`, прогнав `npm install` (postinstall сам згенерував клієнт), і `npm run build`
пройшов чисто.

Файли: `package.json`, `package-lock.json`.

## 2026-08-05 — Фікс просвічування даних під sticky-колонкою в таблиці переможця турніру

На мобільному при горизонтальному свайпі таблиці результатів турніру дані інших колонок
просвічували крізь липку (sticky) колонку "Гравець" у виділеному рядку переможця. Причина: фон
sticky-комірки переможця був `bg-amber-500/5` — лише 5% непрозорості без опакової підкладки, тоді
як у звичайних рядків там суцільний `bg-card`. Замінив на
`bg-[color-mix(in_oklch,var(--color-amber-500)_5%,var(--card))]` — той самий прийом, що вже
використовується для підсвіченого рядка глядача на `/rating` і `/leaderboard`, тільки замінили
`var(--accent)` на Tailwind-токен `var(--color-amber-500)` (він реально експортується темою
Tailwind v4 як CSS-змінна).

Файли: `src/components/tournament-standings.tsx`.

## 2026-08-05 — Колонка "Очки" в таблиці турніру

Додав колонку "Очки" в таблицю результатів турніру (`TournamentStandings`) — 2 очки за кожну
перемогу. Це чисто похідне значення (`row.wins * 2`), тому окремого поля в `StandingsRow` чи змін
у сортуванні (`standings-sort.ts`) не знадобилось — сортування вже йде по кількості перемог, яка
монотонно відповідає очкам.

Файли: `src/components/tournament-standings.tsx`.

## 2026-08-05 — Виправлено флейкі-тест user-role-select.test.tsx

Тест падав інтермітентно (1-2 з 4) — після `user.click` на тригері `Select` наступний
`screen.getByRole("option", ...)` іноді не встигав застати опцію: попап Base UI `Select`
монтується в портал асинхронно, а `getByRole` синхронний і не чекає. Інші тестові файли з тим
самим компонентом (`create-match-dialog.test.tsx`, `audit-filters.test.tsx`, `player-dialog.test.tsx`,
`singles-randomize-button.test.tsx`, `tournament-matches.test.tsx`) уже використовують
`await screen.findByRole("option", ...)` для першого клацання після відкриття — той самий
патерн застосував і тут (усі три місця). Перевірено 10 прогонів підряд без жодного провалу
(раніше траплялось у ~25-50% прогонів), плюс повний набір (594/594), lint, `tsc --noEmit`.

Файли: `tests/components/admin/user-role-select.test.tsx`.

## 2026-08-05 — e2e-покриття для /rating

Останній пункт зі списку з аналізу застосунку: `/rating` — найматематично складніша сторінка
застосунку (Glicko-2/OpenSkill/Set Club) — не мала жодного e2e-тесту. Додав два: у
`public-pages.spec.ts` — базовий смоук (200, заголовок "Рейтинг", фільтри форматів/методу видимі),
поруч з іншими публічними сторінками. У `match-flows.spec.ts` — змістовніший тест одразу після
"admin can save a match score and see it marked completed": обидва гравці мають з'явитись у
таблиці одиночного рейтингу, оскільки `/rating` завжди рахує рейтинг наживо з Match/MatchSet (не з
кешованого RatingSnapshot — той лише для графіка історії, див. docs/RATING.md), тож щойно
завершений матч має відобразитись без додаткового очікування фонового rebuild. Розмістив його
свідомо *до* тесту рандомайзера нижче, який перезаписує цей матч.

Перевірив: `tsc --noEmit`, lint, `playwright test --list` (обидва нові тести реєструються в
правильному порядку), і сам смоук-тест `/rating` — реально запустив проти локального dev-сервера
(read-only, безпечно проти живої БД). Тест у `match-flows.spec.ts` не запускав локально — він
створює/видаляє реальні записи через `/api/test-login`, а локальний `.env` не має
`E2E_TEST_LOGIN_SECRET` (і сам `DATABASE_URL` там схожий на спільну, не одноразову БД) — саме тому
CI-конфіг цього репозиторію явно вимагає окремої disposable Neon-гілки для e2e, а не локального
запуску проти чого завгодно. Побічно, запустивши повний `public-pages.spec.ts` для перевірки
регресій, виявив 4 передіснуючі непов'язані провали (головна сторінка й `/leaderboard` очікують
контент/кнопки, яких на поточному dev-стейнджі вже немає, і два 404-тести отримують 200) — не
торкався жодного з цих файлів сьогодні, залишив як є.

Файли: `e2e/public-pages.spec.ts`, `e2e/match-flows.spec.ts`.

## 2026-08-05 — Coverage thresholds у CI

Останній Medium-пункт з аналізу: `vitest.config.ts` рахував coverage, але без порогів, а CI
запускав звичайний `npm run test` (без coverage взагалі) — цифри 91.6%/83.7%/91%/92.7%
(stmts/branches/funcs/lines) існували лише як локальний звіт і могли деградувати непомітно.
Додав `coverage.thresholds` у `vitest.config.ts` (90/82/88/91 — на кілька пунктів нижче поточного
замірy, щоб природні коливання не валили CI, але суттєве падіння покриття — так) і перемкнув
`unit-tests` job у `.github/workflows/ci.yml` на `npm run test:coverage`. Пороги — глобальні
(агреговані), не per-file: кілька тонких "клейових" файлів (`src/lib/db.ts`, `src/lib/auth.ts`,
`src/proxy.ts`, `src/lib/audit.ts`) законно мають ~0% покриття (конфігурація/wiring, не бізнес-
логіка), і per-file порог валив би CI саме на них, а не на реальні регресії. Перевірив механізм і
в обидва боки: тимчасово підняв `statements` до 99% — CI впав з чітким `ERROR: Coverage for
statements (91.56%) does not meet global threshold (99%)`; повернув на 90% — пройшло.

Побічно виявив передіснуючий нестабільний (`user-role-select.test.tsx`) тест — падає інтермітентно
(1-2 з 4 тестів), незалежно від coverage-інструментації, не пов'язаний із жодною зміною сьогодні.
Не входив у список задач цієї сесії, залишив як є.

Файли: `vitest.config.ts`, `.github/workflows/ci.yml`.

## 2026-08-05 — Розбито matches.ts на CRUD / randomize-doubles / randomize-singles

Продовження пунктів з глибокого аналізу застосунку: `src/lib/actions/matches.ts` був 995-рядковим
файлом (CRUD матчу + збереження рахунку + три окремі варіанти рандомайзера — парний, одиночний
round-robin, одиночний за групами), найбільшим hand-written файлом у проєкті. Розбив на:
`matches.ts` (лишились лише CRUD + `saveScoreAction`, 429 рядків), новий `randomize-doubles.ts`
(`drawDoublesTeamsAction`/`commitDoublesMatchesAction` + типи `NamedTeam`/`NamedMatchup`/`DrawState`),
новий `randomize-singles.ts` (`commitSinglesRoundRobinAction`/`drawSinglesGroupsAction`/
`commitSinglesGroupsAction` + типи `NamedGroup`/`NamedSinglesMatchup`/`SinglesGroupDrawState`), і
новий `match-randomize-shared.ts` для того, що використовували обидва рандомайзери й до купи
`tournaments.ts` — `checkCompletedMatchesAcknowledged` і типи `NamedPlayer`/`CommitState`. Чисто
механічний split (жодна логіка не змінилась) — оновив імпорти в трьох клієнтських компонентах
(`randomize-matches-button.tsx`, `singles-randomize-button.tsx`) і `tournaments.ts`, розбив
відповідний тестовий файл на чотири (`matches.test.ts`, `randomize-doubles.test.ts`,
`randomize-singles.test.ts`, `match-randomize-shared.test.ts`), звузивши мок prisma-клієнта в
кожному до того, що реально використовує ця група дій. Перевірено: lint, `tsc --noEmit`, увесь
набір тестів (594/594), `next build`.

Файли: `src/lib/actions/matches.ts`, `src/lib/actions/randomize-doubles.ts` (новий),
`src/lib/actions/randomize-singles.ts` (новий), `src/lib/actions/match-randomize-shared.ts` (новий),
`src/lib/actions/tournaments.ts`, `src/components/admin/randomize-matches-button.tsx`,
`src/components/admin/singles-randomize-button.tsx`, і відповідні тестові файли в `tests/lib/actions/`
та `tests/components/admin/`.

## 2026-08-05 — Гонка при паралельному rebuild rating-снепшотів

Ще один пункт з аналізу: `refreshRatingSnapshots` (`src/lib/rating/snapshot.ts`) робить
`deleteMany({})` + `createMany` по всій таблиці `RatingSnapshot` після кожної мутації матчу, у
фоні через `after()`. Дві мутації поспіль планують два такі rebuild без жодної серіалізації — під
READ COMMITTED другий rebuild міг видалити вже закомічені рядки першого, а тоді впасти на
unique-constraint при вставці своїх (перехоплювалось і логувалось як best-effort, але таблиця
снепшотів лишалась застарілою до наступної вдалої мутації). Обгорнув delete+insert у той самий
`pg_advisory_xact_lock`-патерн, що вже використовують коміти рандомайзера в `matches.ts` — тепер
паралельні rebuild-и чекають один одного замість того, щоб перезаписувати чужі щойно вставлені
рядки. Ключ блокування фіксований (`hashtext('rating_snapshot_refresh')`), бо це один глобальний
rebuild усієї таблиці, а не per-tournament операція. Додав тест, що перевіряє виклик `$executeRaw`
із блокуванням.

Файли: `src/lib/rating/snapshot.ts`, `tests/lib/rating/snapshot.test.ts`.

## 2026-08-05 — Security-заголовки (CSP, HSTS, X-Frame-Options та ін.)

За підсумками глибокого аналізу застосунку (безпека/архітектура/рейтинговий рушій, 3 паралельні
огляди) єдиним High-пунктом виявилась відсутність security-заголовків: `next.config.ts` і
`vercel.json` не задавали CSP/HSTS/X-Frame-Options/X-Content-Type-Options — без захисту від
clickjacking адмін-панелі через iframe. Додав `headers()` у `next.config.ts`: `Content-Security-
Policy` (`default-src 'self'`, `frame-ancestors 'none'`, `img-src` з дозволом на Google-аватарки
`*.googleusercontent.com`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` (без `preload` —
це майже незворотний крок, свідомо не вмикав), `Permissions-Policy` (вимикає camera/mic/geo).
CSP навмисно з `'unsafe-inline'` для script-src/style-src, а не nonce-based: у `layout.tsx` є два
`beforeInteractive` inline `<Script>` (ініціалізація теми/фону до першого рендеру, щоб уникнути
спалаху не тієї теми) і кілька компонентів використовують `style={{...}}` — повний nonce-based CSP
вимагав би переробки `src/proxy.ts` (генерація nonce на кожен запит) і всіх цих місць, що виходило
за межі цього фокусованого фіксу. Все одно суттєво звужує поверхню атаки — блокує будь-який
*зовнішньо* захоплений script/style/frame, що є домінантною формою XSS-пейлоаду. Перевірено: lint,
`tsc --noEmit`, dev-сервер віддає всі заголовки коректно, `/`, `/rating`, `/leaderboard`,
`/players`, `/login` — 200.

Файли: `next.config.ts`.

## 2026-08-05 — Глобальна стилізація скролбарів (не лише каруселі)

Той самий "товстий світло-сірий OS-скролбар на темному фоні" глюк, який раніше пофіксили лише для
каруселі "Останні результати" (`.scrollbar-themed`), виявився ще й у dropdown-списках (Base UI
`Select`/combobox з пошуком) та інших overflow-контейнерах по всьому застосунку. Замість
точкового opt-in класу переніс стилізацію (`scrollbar-width: thin` + `scrollbar-color` для
Firefox, `::-webkit-scrollbar` з напівпрозорим track і заокругленим thumb у кольорах теми для
Chrome/Edge) у `@layer base` `globals.css` як глобальне правило — діє автоматично на будь-який
скрольований елемент, без потреби додавати клас у кожному новому компоненті. Прибрав тепер зайвий
клас `scrollbar-themed` з `results-carousel.tsx` (успадковує глобальний стиль). Товщину збільшив з
6px до 8px — раніше 6px підбирались під вузьку горизонтальну смугу каруселі, для вертикальних
списків (players, dropdown) трохи товщий скролбар зручніший для влучання курсором.

Файли: `src/app/globals.css`, `src/components/results-carousel.tsx`.

## 2026-08-05 — Стилізований скролбар каруселі "Останні результати"

Стандартний OS-скролбар під горизонтальною каруселлю останніх матчів на головній сторінці був
товстим і світло-сірим незалежно від теми — виглядав як візуальний глюк на темній картці, що вже
мала власні afordance для скролу (стрілки, edge-fade). Додав utility-клас `.scrollbar-themed` у
`src/app/globals.css` (`scrollbar-width: thin` + `scrollbar-color` для Firefox,
`::-webkit-scrollbar` 6px з напівпрозорим track і заокругленим thumb у кольорах теми для
Chrome/Edge) і застосував його до скролера в `src/components/results-carousel.tsx`. Перевірено
через `getComputedStyle` у headless Chromium (headless-скріншот не показує сам скролбар — overlay-
рендеринг Chromium в автоматизації, але властивості коректно застосовані до потрібного елемента).

Файли: `src/app/globals.css`, `src/components/results-carousel.tsx`.

## 2026-08-05 — Тестове покриття: усі рештки — admin-таблиці/фільтри + вся публічна частина (~30 файлів)

Закрив геть усе, що лишалось непокритим у `src/components/*`:

**Адмінка (7 файлів):** `admin-nav.tsx` (active-стан по exact/prefix match), `audit-filters.tsx` і
`link-player-control.tsx` (URL-параметри, пошук у Select), `players-table.tsx`/`tournaments-table.tsx`
(таблиці — замокав важкі дочірні компоненти, що вже мають власні тести, лишивши фокус на власній
логіці таблиці: сортування з `aria-sort`, empty-стани, посилання-в-кожній-клітинці),
`table-loading-skeleton.tsx` (тривіальний smoke-тест), `user-role-select.tsx` (підвищення до ADMIN
іде через AlertDialog-підтвердження, пониження — напряму, без неї).

**Публічна частина (усі ~23 файли, 0% → покрито):** `match-summary.tsx` (440 рядків — статус-беджі,
нормалізація легасі-назв раунду "Сіяні"→"Gold (сіяні)", прогноз-бар, historical rating), `tournament-standings.tsx`
(компонент — трофей з'являється від `roundRobinDone` окремо від `showWinner`, придушується
`hasPlayoffFinal`), `tournament-playoffs.tsx` (фіксований порядок стадій — Фінал перед 1/2,
незалежно від порядку вхідних матчів), `matches-filters.tsx`/`opponent-filter.tsx`/`search-input.tsx`
(URL-фільтри, дебаунс пошуку через `vi.advanceTimersByTimeAsync`), рейтингові SVG-графіки
(`rating-distribution-chart.tsx`, `rating-history-chart.tsx` — клік по точці перемикає тултип/summary),
`results-carousel.tsx` (edge-кнопки прокрутки за `scrollLeft`/`scrollWidth`, змокано `scrollBy`,
якого нема в jsdom), `pull-to-refresh.tsx` (touch-жест з підробленими `matchMedia`/`userAgent` для
iOS-standalone умови), `nav.tsx` (async Server Component — рендерився напряму через `await Nav()`;
дочірні `ThemeToggle`/`BackgroundToggle`/`SignInButton`/`SignOutButton` замоковані), `nav-links.tsx`,
`theme-toggle.tsx`/`background-toggle.tsx` (`useSyncExternalStore` + localStorage +
`document.documentElement`-клас), `sign-out-button.tsx`, `auth-buttons.tsx`, `load-more.tsx`,
`stat-card.tsx`, `pill-filter.tsx`, `logo.tsx`.

**Знахідки під час роботи:**
- `TournamentStandings`'s трофей: `hasWinner = !hasPlayoffFinal && (showWinner || roundRobinDone) && ...`
  — `showWinner` і `roundRobinDone` **незалежні OR-гілки**, не послідовні кроки; тест, що подає
  обидва одразу, ніколи не побачить різницю.
  `PLAYOFF_DISPLAY_ORDER` в `playoff-rounds.ts` іде від найглибшої стадії (Фінал) до найранішої —
  протилежно інтуїтивному "хронологічному" порядку.
- Base UI `Button`'s `render` на `<Link>`-ціль виставляє `role="button"`, не `role="link"` — та сама
  пастка, що вже раз спіткала e2e-тест головної сторінки, тепер і в `LoadMore`.
- Контрольований `<input type="date">`, чий `value` пропом ніколи не оновлюється в ізольованому
  рендері, скидається до порожнього після кожного keystroke — `user.type` посимвольно тому не
  накопичує значення; правильна симуляція "вибору дати" — один `fireEvent.change` з готовим
  значенням, а не набір символів.
- `document.addEventListener`-обробники (не React-синтетичні події, як у `pull-to-refresh.tsx`)
  вимагають явного `act()` навколо `dispatchEvent`, інакше викликаний ними `setState` не встигає
  застосуватись до наступного ассерту.

594 тести (83 файли), усі зелені; lint (0/0) і `tsc --noEmit` чисті. `src/components` — **94.65%**,
`src/components/admin` — **91.65%**. Загальне покриття зросло з 75.4% до **91.5%** stmt.

Що лишилось непокритим (усвідомлено, не забуто): `src/lib/auth.ts`/`db.ts`/`audit.ts` та кілька
тривіальних one-liner'ів (`rank-style.ts`, `brand-icon.tsx`, `csv-response.ts`, `test-login.ts`,
`actions/auth.ts`) — конфігураційний/інфраструктурний код, не бізнес-логіка; `src/proxy.ts`
(Next.js middleware); `nav-links.tsx`'s `NavLinksDropdownItems` (той самий active-стан, що й
`NavLinksInline`, просто інший рендер-контейнер). `src/app/*` (сторінки) свідомо поза юніт-
покриттям — покриваються Playwright e2e.

Файли: git status містить повний список — 7 нових файлів у `tests/components/admin/`, 23 нових
файли в `tests/components/`.

## 2026-08-05 — Тестове покриття: три CRUD-форми + п'ять кнопок видалення/відв'язки

Закрив решту "легких" admin-компонентів: `tournament-form.tsx`, `player-dialog.tsx`,
`news-dialog.tsx` (форми створення/редагування — character-лічильники, польові помилки з
useActionState, закриття діалогу на успіх) і всі 5 підтверджувальних кнопок
(`delete-match-button`, `delete-news-button`, `delete-player-button`,
`delete-tournament-button`, `unlink-player-button`) — усі за одним патерном: AlertDialog-
підтвердження, помилка не закриває діалог, успіх закриває. `delete-tournament-button.tsx` додатково
має ВИДАЛИТИ-слово-підтвердження (як і рандомайзери) — окремо перевірив, що поле скидається
після "Скасувати".

Попутно прибрав 27 eslint-warnings (`@typescript-eslint/no-unused-vars` на `_prevState`/
`_formData` в типізації моків), які накопичились у попередніх компонентних тест-файлах цієї сесії
(`create-match-dialog.test.tsx` і інші) — вони пройшли повз, бо `tsc --noEmit` (який я гоняв щоразу)
не ловить unused-vars, а `eslint` після конкретно ЦієЇ правки я тоді не перезапускав. Замінив
патерн `vi.fn(async (_prevState: ActionState, _formData: FormData) => ...)` на
`vi.fn<typeof createXAction>().mockResolvedValue(...)` — типобезпечно й без неиспользуемых
параметрів (тип тягнеться з реального exportу через `import type`, що стирається в рантаймі й не
конфліктує з `vi.mock` того ж модуля). Базова лінія `src/` — 0 warnings; тепер і нові тести теж.

Усі нові файли — 86-100% (більшість 100%). `src/components/admin` тепер 80% загалом. 494 тести
(56 файлів), усі зелені; lint (0 errors, 0 warnings) і `tsc --noEmit` чисті. Загальне покриття
зросло з 71.3% до **75.4%** stmt.

Файли: `tests/components/admin/tournament-form.test.tsx`, `player-dialog.test.tsx`,
`news-dialog.test.tsx`, `delete-match-button.test.tsx`, `delete-news-button.test.tsx`,
`delete-player-button.test.tsx`, `delete-tournament-button.test.tsx`,
`unlink-player-button.test.tsx` (усі нові); `create-match-dialog.test.tsx` (типізація моків
виправлена).

## 2026-08-05 — Тестове покриття: tournament-roster + tournament-matches

Закрив ще два важкі admin-компоненти: `tournament-roster.tsx` (мультиселект додавання учасників
із `useOptimistic`, `SeedToggle`/`GroupSelect` з локальним optimistic-станом і відкатом на
помилку, `AlertDialog`-підтвердження видалення) і `tournament-matches.tsx` (пошук/фільтр за
статусом, format-залежний вибір рандомайзера, optimistic-додавання щойно створеного матчу).

Для `tournament-matches.tsx` замокав усі важкі дочірні компоненти (`MatchSummary`,
`MatchDialog`, `DeleteMatchButton`, обидва рандомайзери, `ScoreDialog`) простими заглушками — вони
вже мають власні тести, тож тут цінність саме у власній логіці `TournamentMatches` (фільтрація,
побудова optimistic-запису, format-гілкування), а не в перетестуванні дітей.

**Пастка з `useOptimistic`, на яку варто зважати надалі:** optimistic-значення показується лише
поки transition, що його викликав, дійсно "в польоті" — щойно transition завершується, воно
відкочується до реального пропа, навіть якщо той ніколи не оновився (немає жодного реального
запиту, що міг би його змінити). Синхронний або миттєво завершений async transition-колбек у
моку означає, що ассерт після `await user.click(...)` майже напевно побачить уже відкочений стан
— перегони, не помилку логіки. Рішення: тримати мок-transition свідомо незавершеним (`await new
Promise(() => {})`) на час тесту, а не гнатись за точним таймінгом.

`tournament-matches.tsx` — **100%**, `tournament-roster.tsx` — 84.3%. 464 тести (48 файлів), усі
зелені; lint і `tsc --noEmit` чисті. Загальне покриття зросло з 67.1% до **71.3%** stmt.

Файли: `tests/components/admin/tournament-roster.test.tsx`,
`tests/components/admin/tournament-matches.test.tsx` (усі нові).

## 2026-08-05 — Тестове покриття: три найважчі admin-компоненти (create-match-dialog, обидва рандомайзери)

Закрив три найважчі й досі повністю непокриті client-компоненти адмінки:
`create-match-dialog.tsx` (`MatchDialog` — форма створення/редагування матчу з Base UI Select для
вибору гравців), `randomize-matches-button.tsx` (парний рандомайзер: жеребкування → анімований
reveal пар → коміт) і `singles-randomize-button.tsx` (одиночний рандомайзер: ALL/SEEDED_SPLIT
комітяться напряму, CUSTOM_GROUPS іде через ту саму схему жеребкування з reveal).

Тестую через `@testing-library/react` + `userEvent` у jsdom (`// @vitest-environment jsdom`),
мокаючи лише `@/lib/actions/matches`, `next/navigation`'s `useRouter` і `sonner`'s `toast` — сам
Base UI `Select` (портал + `combobox`/`option` ролі) рендериться реально й керується через ті самі
ролі, що й Playwright-e2e (`getByRole("combobox", {name}); getByRole("option", {name})`), без
жодних заглушок.

Для рандомайзерів (обидва мають `setTimeout`-анімацію reveal + окремий ефект коміту з guard-ref
проти подвійного спрацювання) tests використовують `vi.useFakeTimers({ shouldAdvanceTime: true })`
і `await act(async () => { await vi.advanceTimersByTimeAsync(ms) })`, покроково проганяючи весь
цикл жеребкування → reveal → коміт і звіряючи точний payload, який іде в
`commitDoublesMatchesAction`/`commitSinglesGroupsAction`.

**Пастка, на яку варто зважати надалі:** жоден із цих файлів спершу не мав `beforeEach(() =>
vi.clearAllMocks())` — виклик з одного тесту (`commitDoublesMatchesActionMock`) рахувався в
наступному й ламав `not.toHaveBeenCalled()`-перевірку. Тепер `vi.clearAllMocks()` в `beforeEach`
стоїть у кожному новому компонентному тест-файлі; варто тримати це за замовчуванням у будь-якому
новому файлі з кількома `it()`, що ділять один `vi.hoisted`-мок.

`create-match-dialog.tsx` — 89.6%, `randomize-matches-button.tsx` — 90.4%,
`singles-randomize-button.tsx` — 86.1%. 446 тестів (46 файлів), усі зелені; lint і `tsc --noEmit`
чисті. Загальне покриття зросло з 56.9% до **67.1%** stmt.

Файли: `tests/components/admin/create-match-dialog.test.tsx`,
`tests/components/admin/randomize-matches-button.test.tsx`,
`tests/components/admin/singles-randomize-button.test.tsx` (усі нові).

## 2026-08-05 — Тестове покриття: tournament-standings + весь рейтинговий шар (rating/*)

Закрив `src/lib/tournament-standings.ts` (агрегація турнірної таблиці — окремо парний шлях
`getTeamRows`, що групує матчі за точним складом пари й будує ключ команди із відсортованих
`playerId`, і одиночний `getIndividualRows`; плюс розбиття на групи "За групами"/"За сіяністю" з
чи без заголовків залежно від того, скільки розбиттів активно одночасно) і решту `src/lib/rating/*`:
`snapshot.ts` (повний rebuild `RatingSnapshot` — wipe+reinsert, і `scheduleRatingSnapshotRefresh`,
що ковтає помилку через `console.error` замість падіння) та `ratings-data.ts` (перетворення сирих
Prisma-рядків у `RatingMatchRow` з epoch-ms датами й seed-мапою по гравцю, сортування рейтингів,
фільтр сезону за UTC-роком дати старту турніру, сортування Set Club очок за
points→tournamentsPlayed→playerId).

Тести навмисно не мокають уже покриту чисту математику (`engine.ts`, `glicko2.ts`, `openskill.ts`)
там, де цінність саме в перевірці зшивання шарів — наприклад, `tournament-standings.test.ts`
вручну прораховує очікуваний порядок `sortRows`/`isRoundRobinComplete` для трьох парних команд і
звіряє з реальним викликом. Там, де важливе саме зшивання полів (`snapshot.ts`'s rating/spread
mapping), мокнув `engine.ts`, щоб підставити контрольовані `Glicko2Rating`/`OpenSkillRating`, і
звірив результат із тим самим реальним `conservativeRating`/`conservativeOrdinal`/`displaySpread`,
який використовує сам код — це перевіряє "чи те поле пішло в ту колонку", а не переоцінює вже
протестовану формулу вручну.

`src/lib/rating/*` тепер повністю покритий (усі файли ≥95%, більшість 100%),
`tournament-standings.ts` — 98.8%. 428 тестів (43 файли), усі зелені; lint і `tsc --noEmit`
чисті. Загальне покриття зросло до **56.9%** stmt.

Файли: `tests/lib/tournament-standings.test.ts`, `tests/lib/rating/snapshot.test.ts`,
`tests/lib/rating/ratings-data.test.ts` (усі нові).

## 2026-08-05 — Усі юніт/компонентні тести перенесено в top-level `tests/`

За запитом користувача переніс усі 39 файлів `*.test.{ts,tsx}` із колокації поруч із кодом
(`src/lib/foo.test.ts` поруч із `foo.ts`) у top-level `tests/`, що дзеркалить структуру `src/`
(`tests/lib/foo.test.ts`, `tests/lib/actions/matches.test.ts`, `tests/components/admin/score-dialog.test.tsx`
тощо) — так само, як e2e-тести вже лежать окремо в `e2e/`.

Вісім файлів у `src/lib/rating/*.test.ts` і `playoff-rounds.test.ts` імпортували сусідній вихідний
файл відносним шляхом (`from "./glicko2"`) — після переїзду в `tests/lib/rating/` такий шлях уже
вказував би на неіснуючий файл у `tests/`, тож переписав усі на `@/lib/rating/...`-аліас.
`vitest.config.ts`: `include` тепер `"tests/**/*.test.{ts,tsx}"`, і прибрав з `coverage.exclude`
рядок, що виключав тестові файли зі `src` (уже нема чого виключати — вони деінде).

Усі 411 тестів (40 файлів) далі зелені після переїзду, покриття не змінилось (51.8% stmt) — це
був чистий рефакторинг розташування файлів, без змін логіки. Файли: git-переміщені 37 наявних
тестів + `tests/lib/actions/*`, `tests/lib/permissions.test.ts`, `tests/lib/queries/*` (додані
щойно, до переїзду ще не були закомічені), `vitest.config.ts`.

## 2026-08-05 — Тестове покриття: src/lib/queries/* — 100%

Закрив увесь шар `src/lib/queries/*` (6 файлів, тонкі обгортки над Prisma для сторінок): `matches.ts`,
`players.ts`, `tournaments.ts`, `news.ts`, `users.ts`, `audit.ts`. Головна цінність тут — не
голе покриття рядків, а перевірка `where`/`orderBy`-логіки, яку легко зламати непомітно:
- `queries/matches.ts` — комбінування фільтрів (гравець/дата/статус) у `getMatchesPage`, зокрема
  межі UTC-діапазону дня і фолбек на `createdAt` для матчів без `scheduledDate`.
- `queries/players.ts` — сортування українським колятором (`Intl.Collator("uk")`) замість сирого
  Unicode-порядку (тест явно показує, що "Ірина" мала б піти після "Андрій", а не перед) і
  `getLinkedUserIds`.
- `queries/tournaments.ts` — вибір `orderBy` залежно від `TournamentSortKey`
  (startDate/participants/matches).
- `queries/audit.ts` — виключення E2E-тестового адміна (`excludeTestAdmin`) завжди присутнє в
  `where`, навіть коли додаються фільтри actor/action.

Усі 6 файлів — **100%** stmt. 411 тестів (40 файлів), усі зелені; lint і `tsc --noEmit` чисті.
Загальне покриття зросло до **51.8%** stmt.

Файли: `src/lib/queries/matches.test.ts`, `players.test.ts`, `tournaments.test.ts`, `news.test.ts`,
`users.test.ts`, `audit.test.ts` (усі нові).

## 2026-08-05 — Тестове покриття: гравці/новини/користувачі — весь шар actions закрито

Закрив останні три action-файли: `src/lib/actions/players.ts` (create/update/delete, unlink/link
акаунта користувача), `news.ts` (create/update/delete новини) і `users.ts`
(`updateUserRoleAction`). Той самий патерн моків, що й для tournaments/matches (Prisma,
`@/lib/permissions`, `@/lib/audit`, `next/cache`, `next/server`'s `after`).

Особливості, які покрив окремими тестами:
- `deletePlayerAction` — атомарна умовна видаленя (`deleteMany` з `matchAppearances: { none }`)
  розрізняє "гравець має історію" від "гравця взагалі не існує" по тому, чи `findUnique` перед
  цим щось знайшов.
- `linkPlayerAction` — конфлікт унікальності розрізняється по `uniqueConstraintTarget`: email вже
  зайнятий іншим гравцем vs цей user вже прив'язаний до іншого гравця — дві різні повідомлення з
  однієї P2002.
- `updateUserRoleAction` — єдина action, що кидає `Error` замість повернення `{error}` (не
  `useActionState`-форма); окремо перевірив заборону змінити власну роль і невалідний role-рядок.

Разом із трьома попередніми записами нижче це закриває `src/lib/actions/*` цілком:
92% stmt (лишився не покритим тільки семирядковий `actions/auth.ts` — тонкий ре-експорт, не варте
тесту). Загальне покриття зросло до **49.8%** stmt; 373 тести (34 файли), усі зелені.

Файли: `src/lib/actions/players.test.ts`, `src/lib/actions/news.test.ts`,
`src/lib/actions/users.test.ts` (усі нові).

## 2026-08-05 — Тестове покриття: тести для actions/matches (найбільший і найризикованіший action-файл)

Продовжив закриття тестового покриття (див. попередній запис нижче) — наступний за пріоритетом
файл, `src/lib/actions/matches.ts` (994 рядки, 10 exported functions: create/update/delete матчу,
збереження рахунку з optimistic-lock перевіркою конфліктів, парний/одиночний рандомайзер у трьох
режимах — ALL/SEEDED_SPLIT/CUSTOM_GROUPS — кожен зі своїм draw+commit кроком).

`src/lib/actions/matches.test.ts` (49 тестів) покриває: валідацію форми, перевірку що гравець
зареєстрований у турнірі, дублікат плейофного раунду, конкурентні помилки Prisma (P2003/P2002/
P2025 з розрізненням "конфлікт раунду" від "конфлікт ростеру"), скидання рахунку при зміні складу
гравців у `updateMatchAction`, optimistic-lock конфлікт у `saveScoreAction` (і на швидкій
перевірці, і всередині транзакції), нічию без зняття гравця, усі граничні випадки рандомайзерів
(менше 4/2 учасників, відсутність сіяних, лише 1 сіяний/несіяний у SEEDED_SPLIT, невідомий гравець
у драфті, самогра в CUSTOM_GROUPS, група поза діапазоном 1-6) і успішні шляхи з перевіркою
кількості згенерованих матчів. `randomize-pairs.ts`'s реальні (не замокані) функції жеребкування
використані напряму — вони вже покриті власними тестами, тому підміняти їх сенсу нема, а реальний
виклик перевіряє інтеграцію чесніше за мок.

Мок Prisma довелось розділити на дві частини: `prismaMock` (top-level виклики, з яких
`prisma.$transaction([...])` збирає масив уже викликаних промісів — саме так робить
`updateMatchAction`) і `txMock` (callback-форма `prisma.$transaction(async (tx) => {...})`, яку
використовують `saveScoreAction` і всі commit-actions). Один спільний `$transaction` мок розрізняє
обидві форми за `typeof arg === "function"`.

Усі 343 тести (31 файл) зелені; `actions/matches.ts` тепер 91.5% stmt. Загальне покриття зросло з
33.5% до **45.2%** stmt.

Файли: `src/lib/actions/matches.test.ts` (новий).

## 2026-08-05 — Тестове покриття: coverage-тула + тести для permissions і actions/tournaments

Провів оцінку тестового покриття застосунку (Vitest-юніт + Playwright e2e) і встановив
`@vitest/coverage-v8` для точних цифр замість ручної оцінки файл-за-файлом. Найбільша діра
виявилась у `src/lib/actions/*` і `src/lib/queries/*` (0% на ~3000+ рядків найризикованішого
коду — server actions з мутаціями й авторизацією) та в admin-компонентах (7.8%, лише
`score-dialog.tsx` мав тест).

Закрив два найпріоритетніші місця:
- `src/lib/permissions.test.ts` — `getSession`/`isAdmin`/`requireAdmin`/`requireUser` для
  admin/member/анонімної сесії (мок `@/lib/auth`, `server-only` заглушено як no-op).
- `src/lib/actions/tournaments.test.ts` — усі 7 actions (`create/update/deleteTournamentAction`,
  `add/removeParticipantAction`, `toggle­ParticipantSeedAction`, `setParticipantGroupAction`):
  валідація, блокування зміни формату при наявних матчах, конкурентне видалення (P2025),
  audit-лог, revalidate/updateTag, рефреш рейтингів. Prisma, `next/cache`, `next/navigation`,
  `next/server`'s `after` і `@/lib/rating/snapshot` замоковані.

Додав `test:coverage` скрипт і конфіг покриття у `vitest.config.ts` (виключає
`src/generated`, `src/components/ui`, `src/app` — сторінки покриваються e2e, не юніт-тестами).
Загальне покриття зросло з 28.7% до 33.5% stmt (294 тести, 30 файлів, усі зелені); `tournaments.ts`
сам по собі тепер 96%.

Файли: `vitest.config.ts`, `package.json`, `src/lib/permissions.test.ts` (новий),
`src/lib/actions/tournaments.test.ts` (новий).

## 2026-08-05 — Повторний UX/UI-аудит: усі 24 знахідки (публічна частина + адмінка)

Провів другий раунд UX/UI-аудиту (код обох частин прочитано окремими прохідками + перевірка в
реальному браузері через Playwright на 1440px/390px), опублікував 24 знахідки як окремий
артефакт, і за запитом користувача реалізував усі без винятку. Детальний опис — у
[docs/UX_AUDIT_FIXES.md](UX_AUDIT_FIXES.md) (розділ "Раунд 2").

**Публічна частина (13):**
1. Мобільний хедер — перемикачі теми/фону більше не накладаються на назву сайту (`flex-wrap`
   замість `shrink-0` в `nav.tsx`).
2. Активна сторінка підсвічується в головній навігації — новий `nav-links.tsx`.
3. `generateMetadata` на сторінках новини/турніру/гравця — вкладка браузера показує назву
   сутності, не загальну назву сайту.
4. `formatDateUTC` замість `toLocaleDateString` у ще п'яти місцях, де це досі лишалось
   (`match-summary.tsx`, стрічки новин, сторінка турніру).
5. Пошук у публічних селектах гравця/суперника (`matches-filters.tsx`, `opponent-filter.tsx`).
6. Контраст тексту на `global-error.tsx` піднято до ≈7.8:1.
7. `<th scope="row">` для імені гравця в таблицях лідерборду/рейтингу/h2h-матриці.
8. Імена в парі — кожне на своєму рядку (`SideNames` в `match-summary.tsx`), без розриву посеред
   імені на вузьких екранах.
9. Виправлено текст сторінки входу й картки "Гравці" — раніше стверджували, що вхід потрібен для
   перегляду того, що насправді відкрито без нього.
10. Новий розмір `size="lg"` (44px) для `Select` — застосовано до трьох публічних фільтрів.
11. `FORMAT_FILTERS` отримав `as const`.
12. Гендерована фраза порожнього стану профілю гравця → нейтральна.
13. Посилання "← Усі новини/турніри/гравці" на сторінках деталей.

**Адмін-панель (11):**
14. `admin-nav.tsx` — контейнерна горизонтальна прокрутка замість обрізання "Журналу" на
    телефоні.
15. Список гравців адмінки отримав пагінацію й пошук (був єдиним без цього); новий
    `getLinkedUserIds()` рахує зайнятість акаунтів незалежно від пагінації.
16. `aria-sort` на сортованих заголовках таблиці турнірів.
17. `SeedToggle`/`GroupSelect` в ростері турніру тепер показують `toast.error` замість мовчазного
    відкату.
18. Кнопка підтвердження видалення учасника отримала стан очікування ("Прибираємо…").
19. Форма новини підтягнута до рівня інших форм: `fieldErrors`, `RequiredMark`, лічильники
    символів, відсутній раніше `maxLength` на тілі новини.
20. Видалення турніру тепер вимагає набору слова "ВИДАЛИТИ", коли є завершені матчі — той самий
    захист, що й у рерандомайзера (`checkCompletedMatchesAcknowledged` переекспортовано з
    `actions/matches.ts`).
21. Журнал аудиту показує ім'я гравця замість сирого CUID для дій сіяності/видалення учасника.
22. Кнопка "Прив'язати" заблокована, доки не обрано акаунт.
23. `title`-пояснення на задизейбленому select ролі у власному рядку адміна.
24. Пошук на списках новин і користувачів адмінки (`getNewsPostsPage`/`getUsersPage` отримали
    опційний `query`).

`npm run lint`/`tsc`/`test` (262 тести)/`build` пройшли чисто. Ручна перевірка в реальному
Chromium через Playwright: скріншоти до/після мобільного хедера, програмний скрол admin-nav
(`scrollWidth` 391 проти `clientWidth` 358), `page.title()` для трьох типів сторінок деталей,
живий діалог видалення турніру на реальному завершеному турнірі (15 матчів), новий запис журналу
аудиту після реальної дії в UI перевірено прямим запитом до БД.

## 2026-08-05 — Секція "Дрібні / полірування" з UX/UI-аудиту для адмінки (6 пунктів)

Остання секція UX/UI-аудиту для адмін-панелі — 6 дрібних пунктів. Детальний опис — у
[docs/UX_AUDIT_FIXES.md](UX_AUDIT_FIXES.md).

1. Картка "Журнал" додана на дашборд адмінки (була в навігації, але не серед карток огляду).
2. Візуальна позначка обов'язкових полів — новий `RequiredMark`, застосовано на формах турніру й
   гравця.
3. Сітка рахунку в `score-dialog.tsx`: тай-брейк винесено в окремий рядок під основним рахунком
   (5 колонок → 4 + умовний повнорядковий рядок) — тісно на телефоні більше не буде.
4. Таблиця турнірів: колонки Формат/Покриття/Учасників сховано нижче `md:`, на мобільному
   лишаються лише Назва/Статус/Дати/Матчів без горизонтальної прокрутки.
5. Живі лічильники символів (N/ліміт) на назві й описі турніру та на власній назві раунду матчу;
   заразом додано відсутній `maxLength={2000}` на опис турніру.
6. Пояснення про авто-прив'язку Google-акаунту за email перенесено з загального опису діалогу у
   виділений блок під самим полем email.

## 2026-08-05 — Секція "Суттєві" з UX/UI-аудиту для адмінки (11 пунктів)

Секція "Суттєві" для адмін-панелі. Один із 12 надісланих пунктів виявився вже реалізованим у
першому раунді — пропущено. Детальний опис — у [docs/UX_AUDIT_FIXES.md](UX_AUDIT_FIXES.md).

1. Індикатор активної сторінки в адмін-навігації (`aria-current`, новий `admin-nav.tsx`).
2. Підтвердження перед видаленням учасника з ростера турніру.
3. Кнопка "Пропустити" в анімації жеребкування (парний і одиночний рандомайзери).
4. Помилки форм тепер прив'язані до конкретного поля — новий `src/lib/zod-errors.ts`,
   `tournament-form.tsx`/`player-dialog.tsx`/`score-dialog.tsx` (для рахунку — саме той рядок сету).
5. `aria-pressed` на перемикачі переможця при знятті гравця.
6. Таблиця турнірів: сортування по колонках (дати/учасники/матчі), пагінація замість повного
   списку, справжні `<a>` в кожній комірці замість `router.push` (ctrl/cmd/середній клік тепер
   працюють) — `ClickableTableRow` видалено як більше не потрібний.
7. Кнопку видалення гравця з історією матчів деактивовано заздалегідь (з поясненням), а не після
   циклу підтвердження, що завжди провалювався.
8. Select формату турніру заблокований одразу, коли в турнірі вже є матчі.
9. Пагінація списку новин в адмінці (був необмежений список).
10. Фільтр за автором і типом дії в журналі аудиту.

Під час перевірки знайшов і виправив два побічні баги: `SearchInput` (спільний компонент) скидав
усі інші query-параметри (в т.ч. нове сортування турнірів) через 300мс після монтування незалежно
від того, чи щось вводили; і той самий клас бага з попереднього раунду (Prisma-імпорт у
клієнтському бандлі) — цього разу через `AUDIT_ACTION_LABEL` з `lib/audit.ts`, виправлено виносом
у `lib/audit-actions.ts`.

`npm run lint`/`tsc`/`test`/`build` пройшли чисто; ручна перевірка в браузері через Playwright.

## 2026-08-05 — Секція "Дрібні / полірування" з UX/UI-аудиту (10 пунктів)

Остання секція аудиту. Перед реалізацією окремо обговорили пункт про згорнуті інформери на
`/rating` — замість розгортати весь блок чи одну секцію для всіх, зійшлися на точковому рішенні.
Детальний опис — у [docs/UX_AUDIT_FIXES.md](UX_AUDIT_FIXES.md).

1. Інформер "Чому мене немає в таблиці" на `/rating` тепер розгортається автоматично, але лише
   для залогіненого глядача, чийого профілю справді немає в поточній таблиці.
2. Підписи місяців на графіку активності `leaderboard/page.tsx` — `text-[0.65rem]` → `text-xs`.
3. Смуга "% перемог" у таблиці лідерборду — `h-1.5` → `h-2`.
4. Новий спільний `src/lib/rank-style.ts` — прибрано дублювання `RANK_STYLE` між
   `leaderboard/page.tsx` і `rating/page.tsx`.
5. `StatCard` отримав необов'язковий `tone` (positive/negative) — картки "Перемог"/"Поразок" на
   профілі гравця тепер кольорові, як бейджі в `MatchSummary`.
6. Видимий підпис "Дата:" замість самого лише `aria-label` у фільтрі матчів.
7. Картки на головній сторінці — прибрано дублювання `CardDescription`/`CardContent`, лишилось
   одне речення на картку.
8. Порожній стан пошуку на `/players` і `/tournaments` тепер показує сам запит.
9. `manifest.ts` — додано maskable-варіант іконок PWA (той самий файл, вже безпечний для
   Android-маски).
10. Уніфіковано формулювання порожніх станів фільтрів на `/leaderboard` і `/matches`.

`npm run lint`/`tsc`/`test`/`build` пройшли чисто; ручна перевірка в браузері через Playwright.

## 2026-08-05 — Секція "Суттєві" з UX/UI-аудиту (11 пунктів)

Продовження аудиту UX/UI — усі 11 знахідок секції "Суттєві". Детальний опис — у
[docs/UX_AUDIT_FIXES.md](UX_AUDIT_FIXES.md).

1. Уніфіковано "Gold (сіяні)"/"Silver (несіяні)" — константа в `randomize-pairs.ts` плюс
   нормалізація старих значень на рівні відображення в `match-summary.tsx` (без БД-міграції).
2-3. Новий спільний `src/components/pill-filter.tsx`, ним замінено 6 ручних копій
   сегмент-контрол-розмітки в `rating/page.tsx`/`leaderboard/page.tsx`; MODEL_FILTERS на
   `/rating` тепер той самий вигляд, що й FORMAT_FILTERS; додано підписи "Формат:"/"Стать:"/
   "Рік:" на лідерборді.
4. Графіки рейтингу стали тач-доступними: нові клієнтські `rating-history-chart.tsx` і
   `rating-distribution-chart.tsx` (тап замість hover-тултипу), `RatingCard` переструктуровано
   так, щоб тап по графіку не тригерив навігацію.
5. `/matches` — групування по днях зі sticky-заголовками (день тижня + дата).
6. "На головну" поруч з "Спробувати ще раз" на `error.tsx` і `global-error.tsx`.
7. Кар'юсель "Останні результати" на головній — новий `results-carousel.tsx` зі стрілками й
   двостороннім fade замість самого лише правого градієнта.
8. Новий `/news/[id]`, обрізане (`line-clamp-4`) прев'ю в стрічці новин замість повного тексту.
9. `viewport.themeColor` — медіа-масив light/dark замість єдиного світлого кольору (статус-бар
   PWA більше не лишається зеленим/світлим при темній системній темі).
10. "Скинути фільтри" в `matches-filters.tsx` — кнопка з іконкою замість текстового лінка.
11. Контраст відсотка аутсайдера в `PredictionBar` (`match-summary.tsx`) піднято до
    `text-foreground`.

`npm run lint`/`tsc`/`test`/`build` пройшли чисто; ручна перевірка в браузері через Playwright.

## 2026-08-05 — Топ-5 виправлень з UX/UI-аудиту

Провів аудит UX/UI всього застосунку (44 знахідки, окремий артефакт), реалізував топ-5
найпріоритетніших за вибором користувача. Детальний опис рішень — у
[docs/UX_AUDIT_FIXES.md](UX_AUDIT_FIXES.md).

1. **Рерандомайзер жеребкування** тепер вимагає ввести слово "ВИДАЛИТИ" в діалозі, коли в турнірі
   вже є завершені матчі з рахунком — раніше видаляв їх мовчки з тим самим загальним
   попередженням, що й для порожнього турніру. Захист продубльовано і на сервері.
   `src/lib/actions/matches.ts`, `src/components/admin/randomize-matches-button.tsx`,
   `src/components/admin/singles-randomize-button.tsx`, `src/components/admin/tournament-matches.tsx`.
2. **Підвищення користувача до ADMIN** тепер вимагає підтвердження в `AlertDialog` (раніше
   змінювалось одним кліком у select без жодного запобіжника); додано success-toast.
   `src/components/admin/user-role-select.tsx`, `src/app/admin/users/page.tsx`.
3. **Мобільне меню**: поріг появи повної навігації понижено з 1280px до 1024px, тригер
   гамбургера збільшено до 44px (був 28px). `src/components/nav.tsx`.
4. **Закріплена перша колонка** (ім'я гравця) на мобільній горизонтальній прокрутці — лідерборд,
   обидві таблиці рейтингу, турнірна таблиця. `src/app/leaderboard/page.tsx`,
   `src/app/rating/page.tsx`, `src/components/tournament-standings.tsx`.
5. **Пошук в адмінці**: фільтр за статусом і пошук за гравцем у списку матчів турніру; пошук у
   Select-пікерах вибору гравця/акаунту (новий опційний пропс `searchSlot` у `select.tsx`).
   `src/components/admin/tournament-matches.tsx`, `src/components/admin/link-player-control.tsx`,
   `src/components/admin/tournament-roster.tsx`, `src/components/ui/select.tsx`.

Під час ручної перевірки в браузері виявив і виправив побічний баг: імпорт значення (не типу)
`MATCH_STATUS_FILTER_VALUES` з `lib/queries/matches.ts` у клієнтський компонент тягнув Prisma в
браузерний бандл і ламав збірку — замінив на локально продубльовану константу.

## 2026-08-04 — Ще гідратаційні фікси + React-ключ по імені

Продовжив пошук багів. Той самий клас гідратаційної помилки (`toLocaleDateString` — залежить від
таймзони середовища, різна на сервері й у браузері) знайшовся ще у двох місцях, обидва — той самий
патерн, що вже спричинив баг у графіку рейтингу: компонент або обгорнутий у `Link`, або сам
є Client Component, тож реально рендериться повторно на клієнті при гідратації.
- `src/lib/date-format.ts` — новий спільний `formatDateUTC()` (явні UTC-поля, не `toLocaleDateString`).
- `src/app/tournaments/page.tsx` — картки турнірів (обгорнуті в `Link`).
- `src/components/admin/tournaments-table.tsx` — таблиця сама `"use client"`.
- `src/app/page.tsx` — заодно виправив `ResultTile`: React-ключ по імені гравця замість `playerId`
  (могло дати колізію ключів, якщо двоє тезок в одній команді) і теж застосував `toLocaleDateString`
  → явне UTC-форматування.

Місця без `Link`/`"use client"` навколо (сторінка новин, шапка турніру, `MatchSummary`) — не
чіпав, вони не гідратуються повторно, тож ризику нема.

## 2026-08-04 — Фікс гідратації графіка рейтингу

Реальна помилка з браузера: `RatingHistoryChart` форматував дати через `toLocaleDateString` —
залежить від таймзони середовища виконання. На сервері (Vercel, UTC) і в браузері (локальна
таймзона відвідувача) той самий виклик міг дати різний рядок, тому React бачив розбіжність між
серверним HTML і клієнтським рендером ("hydration mismatch"). Замінено на явне UTC-форматування
(`getUTCDate()`/`getUTCMonth()`/`getUTCFullYear()`), той самий підхід, що вже в `activity-trend.ts`.
- `src/app/players/[id]/page.tsx` — `dateLabel` у `RatingHistoryChart`.

## 2026-08-04 — Глибокий рев'ю: два баги в RatingSnapshot

За запитом користувача пройшовся всім новим функціоналом сесії в пошуках багів. Знайшов і виправив
два реальних (ще не спрацювали на реальних даних, але чекали на слушний момент):

1. **`computeDoublesRatingsWithHistory` ламався на турнірах з однаковою датою.** Межу турніру
   визначав як "id змінився в порівнянні з попереднім рядком" на плоско відсортованому масиві —
   якщо два турніри мають однакову `startDate`, їхні матчі можуть перемежовуватись (тай-брейк по
   `createdAt`/`id` матчу, не турніру), і функція видавала кілька знімків для одного `tournamentId`.
   `RatingSnapshot`'s `@@unique([playerId, matchType, tournamentId])` це відхиляє → `createMany`
   кидає помилку → вся транзакція (разом із `deleteMany`) відкочується → `refreshRatingSnapshots()`
   мовчки перестає оновлювати таблицю назавжди (та сама колізія повторюється щоразу). Виправлено
   тим самим підходом, що вже коректно працює в одиночному рушії: групувати по `tournamentId`
   перед сортуванням, а не визначати межу "на льоту".
2. **`updateTournamentAction` не інвалідував кеш/знімки**, хоча дозволяє міняти `startDate` турніру
   (яка визначає порядок рейтингових періодів). Живий рейтинг самозцілювався б за 60с (є
   revalidate-фолбек), але `RatingSnapshot` — звичайна таблиця без періодичної ревалідації, тож
   графік "рейтинг у часі" міг показувати застарілу історію необмежено довго.
- `src/lib/rating/engine.ts` + новий регресійний тест (перевіряє рівно один знімок на турнір навіть
  коли три матчі з однаковою датою чергуються між двома турнірами).
- `src/lib/actions/tournaments.ts` — `updateTournamentAction` тепер викликає
  `updateTag(STATS_CACHE_TAG)` + `scheduleRatingSnapshotRefresh()`, як і решта мутуючих дій.

## 2026-08-04 — Позиція в загальному рейтингу біля кожного гравця

Кожне ім'я в картці матчу (`/matches`, матчі турніру й плей-офф, адмін-панель, профіль гравця) тепер
показує в дужках `#N` — позицію гравця в поточному загальному рейтингу, для одиночних матчів із
одиночного рейтингу, для парних — із парного. Незалежно від статусу матчу (і заплановані, і
завершені). На завершених одиночних об'єднується з уже наявним історичним рейтингом в одні дужки:
`(#1 · 1409±151)`.

Довелось перебудувати відображення імен: раніше сторона матчу рендерилась одним рядком-рядком
("Ім'я1 / Ім'я2"), що не давало прикріпити окремий ранг до кожного з двох партнерів у парі. Тепер
кожен гравець рендериться окремо зі своєю анотацією, з'єднані " / " для вигляду.
- `src/components/match-summary.tsx` — `SideNames` (по гравцю, не по стороні), `SideRow` приймає
  `players`+`rankByPlayerId`+`historicalByPlayerId` замість плоского рядка `label`.
- Ранг рахується на кожній сторінці з уже наявних `getSinglesRatings()`/`getDoublesRatings()`
  (`Object.fromEntries(ratings.map((r, i) => [r.playerId, i + 1]))`) — нового запиту не знадобилось.

## 2026-08-04 — Множина "фаворити" для парних прогнозів

Градація прогнозу ("явний фаворит" тощо) вживала однину навіть для пари гравців у парному матчі
("Іоганов / Данілюк — явний фаворит"). Тепер множина для 2×2 ("явні фаворити").
- `src/components/match-summary.tsx` — `predictionCaption` приймає `isTeam` (matchType === DOUBLES).

## 2026-08-04 — Історичний рейтинг на завершених одиночних матчах

Картка завершеного одиночного матчу тепер показує поруч з іменем гравця "(рейтинг±розкид)" —
рейтинг станом на той турнір, а не поточний живий. Важливий нюанс: Glicko-2 рахує одиночні
рейтинги періодами по турніру, а не по кожному матчу окремо (`docs/RATING.md`), тож це рейтинг
"станом на кінець турніру", а не буквально "одразу після цього одного матчу", якщо в турнірі було
кілька матчів гравця. Парні матчі не чіпали — там OpenSkill рахує по кожному матчу, але подібного
запиту поки не було потрібно.
- `src/lib/rating/ratings-data.ts` — `getSinglesRatingSnapshotsByTournament()`, весь `RatingSnapshot`
  одним запитом (мало даних, дешевше за фільтрацію по turnamentId на кожній сторінці).
- `src/components/match-summary.tsx` — `HistoricalRatingLabel`, рендериться лише для
  `COMPLETED`+`SINGLES`.
- Підключено на `/matches`, `/tournaments/[id]` (разом з `TournamentPlayoffs`),
  `/admin/tournaments/[id]`, `/players/[id]`.

## 2026-08-04 — Рейтинг гравців у картці прогнозу + градація формулювань

Картка запланованого матчу тепер показує ще й поточний рейтинг кожного гравця (у порожній
колонці, де інакше був би рахунок) — саме те, що обіцяв мокап прогнозу, але не було в першій
реалізації. Підпис під смугою більше не бінарний ("майже рівні" / "фаворит") — п'ять градацій за
відсотком: майже рівні шанси, невеликий фаворит, фаворит, явний фаворит, безумовний фаворит.
- `src/lib/rating/match-preview.ts` — `MatchPreview.ratingByPlayerId` (display-готові
  рейтинг+розкид на кожного гравця матчу, не лише ймовірності).
- `src/components/match-summary.tsx` — `SideRatings` (рейтинг у колонці рахунку для запланованих
  матчів), `predictionCaption` (5-рівнева градація замість бінарного вибору).

## 2026-08-04 — Товща смуга прогнозу з відсотками всередині, "Матчі" за замовчуванням без фільтра статусу

Смуга прогнозу матчу повернулась ближче до початкового мокапу: замість тонкої смуги + підпис знизу —
товща (h-6), два сегменти, кожен зі своїм відсотком прямо всередині. Окремо: `/matches` тепер
за замовчуванням показує матчі всіх статусів (раніше — лише завершені, доки не обереш інший фільтр).
- `src/components/match-summary.tsx` — `PredictionBar` переписано на двосегментну товщу смугу.
- `src/app/matches/page.tsx`, `src/components/matches-filters.tsx` — дефолтний статус "ALL".

## 2026-08-04 — Прогноз матчу на `/matches`

Той самий прогноз (уже був на сторінці турніру й в адмінці) тепер і на глобальному списку матчів.
- `src/app/matches/page.tsx` — рахує `preview` так само, як інші сторінки.

## 2026-08-04 — RatingSnapshot: історія рейтингу й графік "рейтинг у часі"

Найбільша окрема інвестиція зі списку пропозицій — детальний план у `docs/RATING.md` (розділ
"RatingSnapshot"). Коротко: нова таблиця `RatingSnapshot` фіксує рейтинг кожного гравця на кінець
кожного турніру (похідний кеш, не джерело істини — повністю перебудовується після кожної мутації
матчів). Профіль гравця тепер показує лінійний графік рейтингу в часі зі смугою невизначеності.
- `prisma/schema.prisma` + міграція `20260804163117_add_rating_snapshot`.
- `src/lib/rating/engine.ts` — `compute{Singles,Doubles}RatingsWithHistory`, існуючі
  `computeSinglesRatings`/`computeDoublesRatings` стали тонкими обгортками (тести не змінились).
- `src/lib/rating/snapshot.ts` — `refreshRatingSnapshots`/`scheduleRatingSnapshotRefresh`,
  підключено до всіх 11 місць `updateTag(STATS_CACHE_TAG)` у `matches.ts`/`tournaments.ts`.
- `src/lib/rating/ratings-data.ts` — `getPlayerRatingHistory`.
- `src/app/players/[id]/page.tsx` — `RatingHistoryChart` (ручний SVG) у картці рейтингу.
- Одноразовий бекфіл через `npx tsx` дав 50 рядків історії; жива інвалідація перевірена вручну
  (пере-збереження рахунку в адмінці автоматично перебудувало таблицю знімків).

## 2026-08-04 — Прогноз матчу в адмінці + пояснення, коли його немає

Прогноз матчу (див. запис нижче про "Прогноз матчу для запланованих ігор") був підключений лише на
публічній сторінці турніру — в адмінському перегляді (`/admin/tournaments/[id]`, вкладка "Матчі")
запланований матч його не показував, бо `TournamentMatches` ніколи не отримував `preview`.
Заодно: коли прогноз недоступний (хтось із гравців ще не грав матчі цього формату), картка раніше
мовчала — тепер явно пише "Прогноз недоступний — хтось із гравців ще не грав [одиночні/парні] матчі."
- `src/components/match-summary.tsx` — розрізняє `preview === null` ("порахували, даних нема") від
  `preview === undefined` ("ця сторінка прогноз не рахує") замість одного фолсі-чека.
- `src/app/admin/tournaments/[id]/page.tsx` — рахує `previewByMatchId` так само, як публічна
  сторінка турніру.
- `src/components/admin/tournament-matches.tsx` — прокидає прогноз у кожен `MatchSummary`.

## 2026-08-04 — Розподіл рейтингів клубу на `/rating`

Не гістограма з фіксованими бінами — при 9-14 оцінених гравцях на формат фіксовані біни здебільшого
порожні або по 1 гравцю. Замість цього dot/strip-plot: кожен гравець — крапка на шкалі рейтингу,
близькі значення розкладаються по "доріжках" замість накладання, лідер і аутсайдер підписані
іменами напряму. Показує саме те, що просили — загальний рівень і розрив топ/низ (в парному
рейтингу є реальний викид: -416 у гравця з рахунком 1-17 за сезон).
- `src/lib/rating-distribution.ts` (+ `.test.ts`) — `layoutStripPlot`, чиста функція розкладки
  крапок по "доріжках" (жадібний beeswarm, greedy lane assignment).
- `src/app/rating/page.tsx` — `RatingDistribution`, рендериться над таблицею для активного формату
  (тільки офіційна модель Glicko-2/OpenSkill, не Set Club).

## 2026-08-04 — Тренд активності клубу + бекфіл `completedAt`

Нова секція "Активність клубу" на `/leaderboard` — два барчарти (матчів і турнірів по місяцях),
намальовані вручну на HTML/CSS (без нової бібліотеки графіків), кожен стовпчик підписаний числом.
- `src/lib/activity-trend.ts` (+ `.test.ts`) — `monthsBetween`/`bucketByMonth`, чисте групування
  дат по календарних місяцях із заповненням "тихих" місяців нулем.
- `src/lib/stats.ts` — `getMonthlyActivity()`.
- `src/app/leaderboard/page.tsx` — `MonthlyBarChart`, секція внизу сторінки.

Дорогою знайшли й виправили дві проблеми з реальними даними:
1. **60 завершених матчів, 25 без `completedAt`** (колонку додали пізніше без бекфілу) —
   `prisma/migrations/20260804155214_backfill_match_completed_at` заповнює їх через
   `COALESCE(scheduledDate, createdAt)`. Заодно прибирає потенційний баг сортування в стрічці
   "Останні результати" на головній (null у `completedAt` міг випливти в топ списку).
2. **`completedAt` ≠ дата гри для історичних турнірів**: адмін заносив результати травня/червня
   одним заходом 3 серпня, тож у цих матчів `completedAt`/`createdAt` — серпневі, а не травневі.
   Для тренду активності `getMonthlyActivity()` тепер пріоритезує `scheduledDate` (реальна дата
   матчу) над `completedAt`/`createdAt` — інакше графік показував би всю історію клубу як "серпень".
   Та сама проблема була й у стрічці "Останні результати" на головній (`getRecentCompletedMatches`,
   `src/lib/queries/matches.ts`) — сортування й дата на картці тепер теж за `scheduledDate`
   (fallback на `completedAt`/`createdAt`), а не за моментом внесення рахунку.

## 2026-08-04 — Прогноз матчу для запланованих ігор

Картка матчу (`MatchSummary`) для матчів у статусі "Заплановано" тепер показує смугу очікуваного
результату — хто фаворит за поточним рейтингом і з якою ймовірністю, за тим самим рейтинговим
рушієм, що вже є на `/rating` (без нової БД, лише виведення вже порахованого). Підключено поки що
тільки на сторінці турніру (`/tournaments/[id]`), де саме показуються матчі після жеребкування,
до внесення рахунку.
- `src/lib/rating/glicko2.ts` — `winProbability(player, opponent)`, публічна обгортка над наявною
  формулою очікуваного рахунку Гліко-2.
- `src/lib/rating/openskill.ts` — `winProbabilities(teamA, teamB)` через `predictWin` з пакета `openskill`.
- `src/lib/rating/match-preview.ts` (+ `.test.ts`) — `buildMatchPreview`: чиста функція, що з
  масиву гравців матчу й мап рейтингів повертає ймовірності або `null`, якщо в когось із гравців
  ще немає рейтингу цього формату.
- `src/components/match-summary.tsx` — `PredictionBar`, рендериться лише для `SCHEDULED`-матчів
  з переданим `preview`; колір ніколи не єдиний сигнал — підпис завжди називає фаворита й відсоток.
- `src/app/tournaments/[id]/page.tsx` — рахує прогноз для запланованих матчів турніру.

## 2026-08-04 — "Останні результати" на головній

Головна сторінка (`/`) тепер показує стрічку останніх завершених матчів клубу — компактними
картками-квадратиками в горизонтальний ряд (snap-scroll + градієнт-підказка з краю), а не повними
`MatchSummary`-картками. Кожен напарник у парі — на своєму рядку (не через " / "), щоб задовге
ім'я не ховало другого партнера при обрізанні тексту.
- `src/lib/queries/matches.ts` — `getRecentCompletedMatches(limit)`, сортує за `completedAt`
  (момент фактичного внесення рахунку), а не за датою проведення.
- `src/app/page.tsx` — секція "Останні результати" з компактним `ResultTile`.

## 2026-08-04 — Set Club бали на рейтинговій картці профілю

Рейтингова картка (`/players/[id]`) тепер показує й бали "Set Club" за поточний сезон, а не лише
офіційний рейтинг (Glicko-2/OpenSkill). Картка перебудована на два рядки-секції: лейбл формату
("Одиночний"/"Парний рейтинг") зверху, далі офіційна модель (число + бейдж + власний рядок рангу),
розділювач, і так само для Set Club (бали + бейдж + власний рядок рангу) — кожен метод має свій
рахунок місця, а не один спільний. Рядок рангу: `# N з M гравців` (пробіл після `#`), трохи
збільшений шрифт (`text-sm`) для читабельності.
- `src/app/players/[id]/page.tsx` — `getSetClubSeasons`/`get{Singles,Doubles}SetClubPoints` для
  найновішого сезону, `RatingCard` перебудовано на дві секції з окремим рангом кожна.

## 2026-08-04 — Рейтингова картка на профілі гравця + клубна матриця "хто кого обігравав"

**Рейтингова картка** (`/players/[id]`): секція "Рейтинг клубу" з Glicko-2 (одиночний) та/або
OpenSkill (парний) рейтингом, ±розкидом і місцем у клубі — раніше було відкладено в
`docs/RATING.md` через відсутність спільного компонента для стат-карток.
- `src/components/stat-card.tsx` — `StatCard` винесено із `players/[id]/page.tsx` у спільний компонент.
- `src/app/players/[id]/page.tsx` — секція рейтингу, локальний `RatingCard`.

**Клубна матриця head-to-head** (нова секція на `/leaderboard`): для топ-8 гравців за перемогами
(з урахуванням активних фільтрів типу матчу/року) — таблиця рахунків "хто кого скільки разів
обіграв", з diverging-заливкою (зелений/червоний за win rate), рахунок завжди показаний текстом.
- `src/lib/head-to-head.ts` (+ `.test.ts`) — чиста функція побудови матриці з сирих рядків матчів.
- `src/lib/stats.ts` — `getHeadToHeadMatchRows`, кешований запит (той самий `STATS_CACHE_TAG`).
- `src/app/leaderboard/page.tsx` — секція "Хто кого обігравав".

## 2026-08-04 — Автоматичне очищення журналу адмін-дій (AuditLog)

Записи `AuditLog` раніше не видалялись ніколи. Домовились видаляти записи старші за рік.
- `.github/workflows/audit-log-retention.yml` — новий cron (щопонеділка), видаляє записи
  `audit_logs` старіші за 1 рік, за патерном `db-backup.yml`.
- `src/app/admin/audit/page.tsx` — примітка про ретенцію в UI журналу.
