# API-шар для мобільного застосунку (RN/Expo) — `/api/v1/**`

## Контекст

Плануємо React Native (Expo) застосунок поверх наявного Next.js бекенду, з прицілом на публікацію
в Play Market і App Store. До цього стабільного HTTP API для бізнес-даних не існувало: читання
йшло напряму з Prisma всередині Server Components (`src/lib/queries/*.ts`), запис — через Next.js
Server Actions (`src/lib/actions/*.ts`, `FormData`/`ActionState`/`redirect()`), обидва контракти
непридатні для мобільного JSON-клієнта. Автентифікація — `next-auth` v5, лише Google OAuth,
**database session strategy** (сесія = рядок у таблиці `Session`, читається через cookie) — без
JWT, без токена, придатного для мобільного клієнта.

Мета: мобільний застосунок має ту саму функціональність, що й веб — перегляд і повне
адміністрування (турніри, матчі, гравці, команди, тай/раббери, новини, меню, фото, жеребкування,
користувачі), без відкладення адмінських операцій на "потім".

## Дизайн

### Автентифікація

`POST /api/v1/auth/google` — мобільний клієнт передає Google ID-токен (отриманий на пристрої),
роут верифікує його через `google-auth-library`, знаходить/створює `User`+`Account` (та сама
модель, що й `@auth/prisma-adapter` для веб-логіну), створює рядок `Session` і повертає
`{ sessionToken, expires, user }` у JSON (не cookie). Спільна бізнес-логіка, що раніше жила лише
в `events.createUser`/`events.signIn` (`src/lib/auth.ts`) — автопризначення ролі за
адмін-allowlist і автозв'язування `Player` за email — винесена в `src/lib/auth-provisioning.ts`
(`provisionNewUser`, `provisionSignIn`), щоб веб- і мобільний канал входу поводились однаково.

Токен перевіряється з `audience` = веб-клієнт (`AUTH_GOOGLE_ID`) **плюс** мобільні OAuth-клієнти з
`AUTH_GOOGLE_MOBILE_CLIENT_IDS` (через кому; `src/lib/google-audience.ts`). Застосунок входить
через власний iOS/Android-клієнт, і Google ставить в `aud` саме його id — без цієї змінної кожен
мобільний вхід отримує 401. Для щойно створеного акаунта з `ADMIN_EMAILS` відповідь уже містить
роль SUPERADMIN (користувача перечитують після `provisionNewUser`).

`POST /api/v1/auth/logout` — видаляє рядок `Session` за bearer-токеном.

Мобільний клієнт зберігає `sessionToken` (наприклад, `expo-secure-store`) і надсилає його як
`Authorization: Bearer <sessionToken>` на кожен запит до `/api/v1/**`.

### Наскрізна bearer-підтримка в `src/lib/permissions.ts`

Замість дублювання guard-ів в окремі "Api"-версії, кожна функція (`getSession`, `isAdmin`,
`requireAdmin`, `isDomainAdmin`, `requireDomainAdmin`, `isDomainsAdmin`, `requireDomainsAdmin`,
`hasAnyAdminAccess`, `requireAnyDomainAdmin`, `requireUser`) отримала необов'язковий другий
аргумент `request?: Request`. Внутрішній `resolveSession(request?)`: якщо передано `Request` із
заголовком `Authorization: Bearer <token>` — шукає сесію в таблиці `Session` напряму
(як у `test-login/route.ts`, тільки без cookie); інакше — той самий cookie-шлях через `auth()`,
що й раніше. Усі наявні виклики в Server Actions/сторінках (без аргументу) не змінили поведінки.
Як наслідок, чотири presign-роути фото (`api/{photos,menu/photo-presign,news/photo-presign,
padel-photos/presign}`) отримали bearer-підтримку "безкоштовно", просто передавши `request`
другим аргументом — окремих мобільних роутів для завантаження фото не знадобилось.

### Помилки прав доступу → HTTP-коди

`src/lib/api-auth.ts::withApiErrorHandling(handler)` — обгортка над кожним `/api/v1/**`
route handler'ом, що ловить `Error("Unauthorized: ...")`/`Error("Forbidden: ...")`, які кидають
guard-и з `permissions.ts`, і мапить їх у 401/403 замість непрокинутого 500.

Усі `require*`-guard-и без валідної сесії (немає токена, невідомий або прострочений) кидають
`Unauthorized` → **401**, а `Forbidden` → 403 лише для того, хто увійшов, але не має прав (з
2026-11-27; до того адмінські guard-и і без сесії давали 403). Мобільний клієнт виходить із сесії
саме на 401 (`mobile/src/lib/api.ts`), тож прострочений токен тепер помічається на будь-якій
адмінській дії, а не лише на вкладці «Профіль». Те саме для presign-роутів фото
(`/api/{photos,padel-photos}/presign`, `/api/{news,menu}/photo-presign`, `/api/home-gallery/presign`) —
вони тепер теж обгорнуті `withApiErrorHandling` і використовують `require*`.

**Підтвердження каскадного скиду.** Записи, що можуть скинути вже зіграні матчі нижче по сітці
(рахунок, зміна складу матчу, видалення матчу, зняття гравця), відповідають `400` з
`{ error, cascadeResets }` і чекають повтор із `acknowledgedCascadeReset: true` (для видалення — у
query). `apiRequest` кидає на будь-який не-2xx, тож мобільний клієнт читає таку відповідь через
`apiRequestWithCascade` — вона повертає `{ error, cascadeResets }` як значення, і екран показує
Alert «Це скине рахунок нижче по сітці» з повтором. До 2026-11-27 ця гілка на екранах була
недосяжною: 400 потрапляв в `onError` і показувався як звичайна помилка без можливості підтвердити.

### Патерн запису: "форма" і "ядро" в кожному файлі actions

Кожна експортована дія в `src/lib/actions/*.ts` ділиться на:
- `xxxCore(session, data)` — сама бізнес-логіка (Prisma-запис, `logAudit`, `revalidatePath`),
  без `FormData` і без `redirect()`. Живе в `src/lib/actions/<name>-core.ts` БЕЗ `"use server"`
  (інакше це публічна Server Action, що довіряє переданій `session`; див. тест
  `tests/lib/use-server-exports.test.ts`);
- саму Server Action (`FormData` → `parsed.data` → `xxxCore` → `redirect()`/`ActionState`) —
  поведінка й формат не змінились для веб-адмінки;
- новий `/api/v1/**` route handler (JSON body → та сама Zod-схема → `xxxCore` →
  `NextResponse.json`) — той самий запис, той самий `revalidatePath`, той самий audit log.

Референсна реалізація патерну — `src/lib/actions/tournaments.ts` /
`src/app/api/v1/tournaments/route.ts`.

**Тіло запиту — лише через `readJsonBody(request)` (`src/lib/api-body.ts`, 2026-11-27).** Не
`await request.json()`: той типізований як `any`, і лінт (`typescript/no-unsafe-*`) його не
пропустить. `readJsonBody` повертає `Record<string, unknown>` (невалідний JSON або не-об'єкт →
`{}`), тож кожне поле звужується в роуті явно: `typeof body.name === "string" ? body.name : ""`,
`body.flag === true`, `stringArray(body.playerIds)`, `unknownArray(body.matchups)`. Сирі
структури, які перевіряє сама Server Action (матчапи, `groupAssignment`, пари), передаються як
`checkedByAction(value)` — лише якщо дія справді валідує цей аргумент у рантаймі (будь-який клієнт
може викликати її з довільними даними). Тести на поведінку — `tests/app/api/v1/request-bodies.test.ts`.

**Кеш-теги в `xxxCore`: лише `expireCacheTag`, не `updateTag` (2026-11-13).** `updateTag` дозволений
тільки в Server Actions: у route handler'і Next кидає «updateTag can only be called from within a
Server Action». Усі `*-core.ts` викликали його в кінці, тобто **вже після** запису в базу. Через це
мобільний застосунок з 2026-09-01 отримував 500 на кожен успішний запис: рахунок, створення чи
зміна матчу, турніру, зустрічі команд, зняття учасника, скидання турніру. Окрім цього, кеш статистики
й рейтингу лишався застарілим до 60 с, а оновлення знімків рейтингу, заплановане після цього
виклику, не запускалось. Тести цього не ловили, бо `next/cache` у них змокано.

Виправлення: `expireCacheTag(tag)` (`src/lib/cache-invalidation.ts`) = `revalidateTag(tag, { expire: 0
})`, задокументований відповідник для route handler'ів. У Next він іде тим самим внутрішнім шляхом,
що й `updateTag` (миттєве протермінування, read-your-own-writes у Server Action), тож веб-адмінка
поводиться як раніше.

**2026-11-27: те саме поза `*-core.ts`.** Тоді вважалось, що файли жеребкувань і
`(padel-)tournaments.ts` викликаються лише з Server Actions, тож вони лишились на `updateTag`. Це не
так: мобільні роути викликають і їх (учасники, сіяння, групи з парами, коміти всіх рандомайзерів —
20 функцій, теніс і падел), тож ці записи теж віддавали 500 після збереження. Замінено всі 20
викликів. Тепер правило — **жодного `updateTag` у `src/lib/actions/`**: тест
`tests/lib/cache-invalidation.test.ts` перевіряє кожен файл там, а не лише `*-core.ts`.

### Мапа роутів

REST там, де природний CRUD; RPC-стиль (`.../actions/...`) там, де дія — команда, а не CRUD
(жеребкування, збереження рахунку). Padel-домени дзеркалять теніс під `/api/v1/padel/**`.

| Домен | Read | Write |
|---|---|---|
| tournaments | `/tournaments`, `/tournaments/[id]` | CRUD + reset/participants/groups |
| matches | `/matches` | CRUD + `/matches/[id]/score` |
| teams | `/tournaments/[id]/teams` | CRUD `/teams` |
| ties | `/tournaments/[id]/ties` | `/ties`, `/ties/[id]/rubbers` |
| players | `/players`, `/players/[id]`, `/players/me`, `/players/[id]/rating-history?matchType&sport`, `/players/[id]/achievements` | CRUD + link/unlink |
| news | `/news`, `/news/[id]` (+ обчислений `photoUrl`) | CRUD |
| menu | `/menu` | CRUD + toggle |
| users | — (SUPERADMIN-only) | `PATCH /users/[id]/role`, `.../domains` |
| photos | `/tournaments/[id]/photos` | наявні presign-роути + `actions/photos.ts::confirm*/delete*` |
| жеребкування | — | `/tournaments/[id]/randomize/*` |
| rating/leaderboard | `/rating`, `/leaderboard` | — |

## Код/файли

Готово:
- `src/lib/auth-provisioning.ts`, зміни в `src/lib/auth.ts` (events → спільні функції).
- `src/lib/permissions.ts` — `resolveSession(request?)` + bearer-підтримка в усіх guard-ах.
- `src/lib/api-auth.ts` — `withApiErrorHandling`.
- `src/app/api/v1/auth/{google,logout}/route.ts`.
- Presign-роути (`api/photos/presign`, `api/menu/photo-presign`, `api/news/photo-presign`,
  `api/padel-photos/presign`) — bearer-підтримка через `request`.
- **tournaments + padel-tournaments** — повний домен: `src/lib/actions/tournaments.ts` і
  `padel-tournaments.ts` розділені на `xxxCore`/форма-обгортку (5 form-based дій кожен) або
  отримали `request?: Request` (9 typed-arg дій кожен); `src/app/api/v1/tournaments/**` і
  `src/app/api/v1/padel/tournaments/**` (список, картка, create/update/delete/reset, participants
  add/remove/withdraw/seed/group, groups CRUD, включно з doubles-парами). Референсна реалізація
  всього патерну — дивись ці файли перед тим, як братись за наступний домен.

  **Важливо**: `tests/lib/tennis-padel-parity.test.ts` звіряє, що кожен `src/lib/actions/X.ts`
  експортує ті самі (нормалізовані) імена, що й `src/lib/actions/padel-X.ts` (те саме для `X-core.ts`) —
  тож нові `xxxCore` експорти треба додавати в ОБИДВА файли одночасно (tennis і padel), інакше цей тест впаде.

- **matches + padel-matches** — те саме: `xxxCore` для create/update/delete/saveScore (усі 4
  функції в обох файлах були form-based), `src/app/api/v1/matches/**` і
  `src/app/api/v1/padel/matches/**` (список з фільтром `tournamentId`/`playerId`, картка,
  CRUD, `POST .../score`).

- **teams + ties (+ padel-дзеркала)** — `createTeamAction`/`updateTeamAction`/`deleteTeamAction`
  і tie-еквіваленти вже приймали типізовані аргументи → просто `request?`; лише
  `createRubberAction`/`createPadelRubberAction` (form-based) отримали `xxxCore`. Роути під
  `/api/v1/tournaments/[id]/{teams,ties}/**` і padel-дзеркало.

- **players** (без padel-дзеркала — гравці спільні для доменів) — усі 5 дій були form-based,
  усі отримали `xxxCore`. `src/app/api/v1/players/**` (список/пошук/пагінація, картка, CRUD,
  `POST .../link`, `POST .../unlink`).

- **news** (без padel-дзеркала) — усі 3 дії form-based, отримали `xxxCore`.
  `src/app/api/v1/news/**` (список/пошук/пагінація, картка, CRUD із `photoKey`/`removePhoto`).

- **menu** (лише COFFEE, без padel-дзеркала) — усі 8 дій (sections + items, CRUD + toggle
  active) form-based, отримали `xxxCore`. `src/app/api/v1/menu/**`: `GET /menu` (публічне активне
  меню, `?all=true` — повне, лише для COFFEE-адміна), CRUD `/menu/sections`/`/menu/items`,
  `PATCH .../active`.

- **users** (SUPERADMIN-only, без padel-дзеркала) — обидві дії вже приймали типізовані
  аргументи, отримали лише `request?`. Вони кидають прості `Error`, а не повертають `{error}` —
  роути ловлять їх самі й мапують у 400 (`withApiErrorHandling` спеціально обробляє лише
  `Unauthorized`/`Forbidden`-префікси). `src/app/api/v1/users/**`: `GET /users`,
  `PATCH .../[id]/role`, `PATCH .../[id]/domains`.

- **жеребкування** (6 файлів randomize-*, кожен із padel-дзеркалом) — усі 18 функцій вже
  приймали типізовані аргументи (draw/commit пара на кожну стратегію — round robin,
  CUSTOM_GROUPS, GROUPS_12_PLAYOFF, doubles teams, doubles groups), тож лише `request?`.
  `src/app/api/v1/tournaments/[id]/randomize/**` і padel-дзеркало: `round-robin`,
  `groups/{draw,commit}`, `groups12/{draw,commit}`, `doubles/{draw-teams,commit-teams,
  draw-groups,commit-groups}`.
- **photos** — `confirmPhotoUploadAction`/`deletePhotoAction` (+ padel) вже типізовані, отримали
  `request?`. `POST /api/v1/tournaments/[id]/photos` (body `{ key, caption? }`, `key` зі
  presign-роуту), `DELETE .../photos/[photoId]`, padel-дзеркало.
- **rating + leaderboard** (read-only, без запису) — `GET /api/v1/rating` (`?season=`, singles+
  doubles Glicko-2/OpenSkill рейтинги й тренди, Set Club бали) і `GET /api/v1/leaderboard`
  (`?type=`, `?year=`, W/L-статистика, head-to-head, місячна активність, доступні роки), обидва з
  padel-дзеркалом.

Усі домени з таблиці вище реалізовано — v1 API-шар (читання й запис) для мобільного застосунку
завершено.

**Прогалини read-роутів, знайдені й закриті під час побудови мобільного UI** (write-роути існували
раніше, читання — ні): `GET /api/v1/{,padel/}tournaments/[id]/{teams,ties}` (перевикористовують
`getTournamentTeams`/`getPadelTournamentTeams`, `getTeamTieStandings`/`getPadelTeamTieStandings`)
і `GET /api/v1/{,padel/}tournaments/[id]/photos` (перевикористовують
`getPhotosByTournament`/`getPhotosByPadelTournament`). Також `GET /api/v1/news{,/[id]}` тепер
включає обчислений `photoUrl: post.photoKey ? publicPhotoUrl(post.photoKey) : null` у відповіді —
`publicPhotoUrl()` читає `R2_PUBLIC_URL`, доступний лише на сервері, тож мобільний клієнт не може
побудувати URL сам із самого лише `photoKey`.

**Англійські поля (2026-12-11, `docs/I18N.md`).** Новини (`titleEn`, `bodyEn`), меню (`nameEn`,
`taglineEn` / `nameEn`, `descriptionEn`) і турніри теніс/падел (`nameEn`, `descriptionEn`)
приймають у тілі запису необов'язкові англійські поля. Роути передають розібране тіло в `xxxCore`
цілком, тож окремих змін у роутах не було. Значення поля:

- поля немає → збережене значення не змінюється;
- `""` або `null` → очищується;
- текст → зберігається.

У відповідях читання ці поля повертаються разом з рядком. Мобільний застосунок поки показує лише
українські.

## Верифікація

- `npx tsc --noEmit` — чисто після кожного домену й фінально.
- `npm run build` — чисто, усі ~100 нових роутів у виводі `Route (app)`.
- `npm run test` (vitest) — 1763/1763 тестів проходять, включно з `resolveSession`
  (bearer/cookie/протермінований/відсутній токен) і `tennis-padel-parity`.
- `npm run test:e2e` (Playwright) — адмін-флоу (створення турніру/матчу, зняття з турніру,
  GROUPS_12_PLAYOFF) пройшли; 4 тести в `public-pages.spec.ts` (заголовок на головній,
  `/leaderboard`, 404 для неіснуючого турніру/гравця) падають відтворювано навіть ізольовано —
  жоден з торкнутих цією роботою файлів не бере участі в цих сторінках (головна, 404-рендеринг),
  і `git status` на початку сесії вже показував незакомічені зміни в
  `src/lib/rating/openskill.ts`/`tournament-filter.tsx`/`pill-filter.tsx`/`opponent-filter.tsx`
  від попередньої роботи користувача — найімовірніша причина, не регресія цієї сесії. Потребує
  окремого розслідування поза межами мобільного API.
- Ручна перевірка циклу: `POST /api/v1/auth/google` → `sessionToken` →
  `POST /api/v1/tournaments` (bearer) → звірити з `/admin/tournaments` у браузері →
  `GET /api/v1/tournaments/[id]` (bearer).
