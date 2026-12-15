# Розклад занять · аспіранти І курсу · УДХТУ 2026/2027

An offline-first, zero-dependency web page that turns the official PDF timetable of
ННІ УДХТУ into a per-specialty schedule with one-click calendar export.

The codes in the table header (`A7`, `F3`, `C1`, `G1`, `G8`, `G11`, `E3`, `G3`, `Н1`) are
**specialty codes** from the official list, not student group numbers. A student picks
their code (for example `G3`) and gets:

- the weekly grid (desktop) or a day-by-day list (mobile);
- subject, class type, teacher, format and room/Zoom link for every class;
- the exact dates of every meeting, including alternating-week (чисельник/знаменник) classes;
- **Google Calendar**, **Outlook** and **iCal (.ics)** buttons per class, plus a whole-schedule `.ics`.

## Run it

No build step, no dependencies, no server required:

```bash
open index.html          # macOS
# or
xdg-open index.html      # Linux
```

It also works from `file://`, from a USB stick, or from any static host.
For a local server (optional):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Data source

`source/Розклад_занять_1_семестр_2026_2027_УДХТУ.pdf` — «Розклад занять аспірантів першого
курсу денної форми навчання на І семестр 2026-2027 навчального року», затверджено
29.09.2026. The signed PDF is kept in `source/` so the project is self-contained.

The PDF is a table with merged cells, so the specialty → class mapping was **not** taken from
plain text extraction. The mapping was recovered from the table's vector gridlines
(vertical/horizontal rules in `page.rects`) and cross-checked against word coordinates and
rendered page images. The recovered spans split the English streams into two clean
cohorts of 29 students each, which corroborates the reading:

| Stream 1 (29) | Stream 2 (29) |
| --- | --- |
| A7 = 5, F3 = 3, C1 = 1, G1 = 14, G8 = 2, G11 = 4 | E3 = 13, G3 = 11, Н1 = 5 |

## Specialties

The header codes are decoded per the list approved by Cabinet of Ministers resolution
№ 1021 of 30.08.2024 — [zakon.rada.gov.ua/laws/show/1021-2024-п](https://zakon.rada.gov.ua/laws/show/1021-2024-%D0%BF#Text).

| Code | Specialty (official name) | Field of knowledge | Students | Classes in this schedule |
| --- | --- | --- | --- | --- |
| `A7` | Фізична культура і спорт | Освіта | 5 | English (Mon), Philosophy seminar (Wed), Philosophy lecture (Wed) |
| `F3` | Комп’ютерні науки | Інформаційні технології | 3 | 7 classes (both streams' subjects) |
| `C1` | Економіка | Соціальні науки, журналістика та інформація | 1 | 7 |
| `G1` | Хімічні технології та інженерія | Інженерія, виробництво та будівництво | 14 | 7 |
| `G8` | Матеріалознавство | Інженерія, виробництво та будівництво | 2 | 7 |
| `G11` | Машинобудування | Інженерія, виробництво та будівництво | 4 | 7 |
| `E3` | Хімія | Природничі науки, математика та статистика | 13 | 7 |
| `G3` | Електрична інженерія | Інженерія, виробництво та будівництво | 11 | 7 |
| `Н1` | Агрономія | Сільське, лісове, рибне господарство та ветеринарна медицина | 5 + 5 | split into two cohorts, see below |

### Н1 is two cohorts

The header cell under `Н1` reads:

```
Агрономія-
I курс, 5 асп. (Іноземна мова)
II курс, 5 асп. (Філософія науки)
```

The page therefore exposes **Н1 · І курс** and **Н1 · ІІ курс** as separate chips.
The first cohort is modelled with the English class (Thu 13:00) only, the second with the
two Philosophy classes (Wed 13:00 lecture and Wed 14:30 seminar). The shared Philosophy
lecture is limited to the second cohort via `course: { N1: 2 }`.

## Assumptions and interpretations

These are the judgement calls made while digitising the PDF. They are deliberately
centralised in `assets/data.js` so they are easy to correct.

1. **Two-hour classes are one pair.** A cell that says `2 години` is rendered as a single
   80-minute pair. For example Tuesday `Методологія (практичні, 2 години)` is `11:00–12:20`.
2. **The four-hour lecture is two pairs.** Tuesday `Методологія (лекції 4 години)` is
   `11:00–14:20`, i.e. `11:00–12:20` and `13:00–14:20` back to back. It runs through 17.11.
3. **Parity weeks.** The semester starts on Monday **05.10.2026** and that week is
   **знаменник** (denominator). Weeks alternate: знаменник, чисельник, знаменник, …
   Only the IT lab is parity-bound (`знаменник`), so its dates are
   06.10, 20.10, 03.11, 17.11, 01.12, 15.12.
4. **Date ranges are inclusive and weekday-aligned.** Each lesson carries `from`/`to`
   dates; occurrences are generated on the lesson's weekday inside that range, filtered by
   parity. The Methodology lecture runs through 22.11. From 24.11 the practical moved to
   Tuesdays `11:00–12:20`; the former 24.11 and 01.12 consultations are now regular
   two-hour practicals, so the cycle runs weekly on 24.11, 01.12, 08.12, 15.12 and 22.12.
5. **Н1 course split** as described above. The source table has one `Н1` column covering
   both cohorts, so the split follows the parenthetical notes in the header rather than a
   separate column.
6. **Teacher names and academic titles** are copied from the PDF as written. Short names on
   cards are derived as `Прізвище І. Б.`.
7. **English ends early.** The last class with Савченко О. В. is **30.11.2026**; from 07.12
   it is not scheduled. Earlier weeks still show it.

## Interface notes

- The schedule always opens on the current week, and the heading follows the local
  date: «Розклад на поточний тиждень `dd.mm.yy-dd.mm.yy`» (Monday–Sunday). On any
  other week it reads «Розклад на тиждень `dd.mm.yy-dd.mm.yy`».
- A week switcher (`‹` / `Сьогодні` / `›`) walks through the semester weeks. The
  semester is sliced into Monday-based weeks from `SEMESTER.start` to `SEMESTER.end`
  (12 weeks for 2026/2027 autumn), the arrows are disabled at the first and last week,
  and «Сьогодні» returns to the current week and disables itself there. A meta line
  under the heading shows «Тиждень N із 12 · чисельник/знаменник».
- Only lessons that actually take place in the selected week are rendered: biweekly
  parity (`чис.`/`знам.`) and each lesson's `from`/`to` range are respected. Weeks
  without classes show «Цього тижня занять немає.». The summary statistics and the
  «Увесь розклад у .ics» export always cover the whole semester.
- Weekday columns and mobile agenda headings show the date next to the day name
  (`Понеділок 02.11`), so the current week is readable without opening the modal.
- Grid cards show the full class type (`Лекція`, `Практичні`, `Семінар`,
  `Лабораторні`, `Консультація`) on one line, and a short cadence badge in the footer
  (`щотиж.`, `чис.`, `знам.`) with the full word in its tooltip. A one-off lesson
  (if one is added) shows «однораз.» / «Одноразово» instead of a weekly cadence.
  The agenda and modal keep the full badges (`Щотижня`, `Чисельник`, `Знаменник`).
- Choosing a chip scrolls to the result with an offset equal to the sticky header
  height, so the specialty summary cards stay fully visible instead of hiding under
  the header. Opening a link with `#CODE` deliberately does not scroll.
- The modal is compact and puts the calendar buttons above the date chips, so
  Google Calendar / Outlook / iCal are visible without scrolling at laptop heights.
- The hint above those buttons ends with `*`, and the fineprint below the date chips
  starts with `* Outlook-посилання додає найближче заняття…` — the asterisk pair marks
  the Outlook one-meeting limitation without repeating it inline.
- Selecting a date chip updates the modal in place: only that chip gets the active
  style, and the Google / Outlook / iCal buttons are rewired to the single meeting.
  Re-rendering the chip list is avoided, so focus never jumps to another date and no
  stray focus ring appears on mobile.
- «ННІ УДХТУ» in the header links to <https://udhtu.edu.ua/>; the footer contains the
  source link and the author credit. It lives outside `#result`, so it is visible on
  the empty state too, before any specialty is selected.

## Calendar integration

All three exports are generated in the browser; nothing is uploaded anywhere.

- **Google Calendar** — a prefilled `action=TEMPLATE` link. Times are sent as floating local
  times with `ctz=Europe/Kyiv`, plus an `RRULE` that repeats weekly (every two weeks for
  lab classes) for the exact number of meetings.
- **Outlook** — an `outlook.live.com/calendar/0/deeplink/compose` link. Outlook deeplinks do
  not support recurrence, so this button adds **the next meeting only**. The modal says so.
- **iCal / .ics** — a generated RFC 5545 file with **one recurring `VEVENT` per class cycle**
  (`RRULE:FREQ=WEEKLY`, `INTERVAL=2` for the biweekly lab, `COUNT` = number of meetings),
  a `VTIMEZONE` block for `Europe/Kyiv` and `DTSTART;TZID` local times, so a series that
  crosses the 25.10.2026 DST switch keeps its wall-clock slot. Each event carries the
  teacher, the class type, the date range, the Zoom/Classroom link, a 15-minute `VALARM`,
  and **both** a plain `DESCRIPTION` and an HTML `X-ALT-DESC` — Outlook renders the HTML
  body, and some clients ignore the plain-text one.

Why a series instead of one `VEVENT` per date: exporting every meeting separately made
Outlook fold same-named events into one series on import and keep the description only on
the current week's occurrence; later occurrences showed just the title and the Zoom link.
A real `RRULE` master has a single body that every occurrence inherits.

The class-level `.ics` contains the whole cycle as a series; selecting a single date chip in
the modal exports a one-off `VEVENT` for that meeting. «Увесь розклад у .ics» exports one
series per class of the selected specialty.

Times are computed from the lesson's `start`/`end` plus a Kyiv DST helper in
`assets/calendar.js` (`kyivOffset`), rather than from a timezone database; the `.ics` writer
emits the matching `VTIMEZONE` rules.

## Air alerts

The site marks lessons that overlapped a real air-raid alert in Dnipro. This is a
**historical** marker, not a live status: "there was an alert during this class", never
"this class was cancelled".

- **Source** — [`Vadimkin/ukrainian-air-raid-sirens-dataset`](https://github.com/Vadimkin/ukrainian-air-raid-sirens-dataset),
  `datasets/volunteer_data_uk.csv` (volunteer / [eTryvoga](https://app.etryvoga.com), MIT).
  The official CSV in the same repo stopped updating on 07.09.2026 and is not used.
- **Scope** — the whole **Дніпропетровська область** (oblast level, which is the granularity
  the official siren system uses since December 2025), filtered to the semester window
  `05.10–27.12.2026` and clipped to `07:00–18:00` Kyiv time.
- **Semantics** — intervals are merged when the gap is ≤ 10 min and dropped when shorter
  than 1 min. A card shows a marker only when the alert actually overlapped that lesson's
  `start`–`end`; the modal sums the whole cycle and keeps a constant block regardless of
  the selected date, so nothing jumps when picking a chip.
- **Honesty** — every class is online (Zoom/Classroom), so an alert does not imply a
  postponement. The modal says so and credits `alerts.in.ua / eTryvoga`.
- **Coverage** — the dataset is updated once a day, so the current day (and any day after
  the last source row) may be incomplete. Absence of a marker means "no recorded alert",
  not "no alert".

Regenerate the data after the source updates:

```bash
node scripts/build-alerts.mjs            # download the CSV into .cache/ and rewrite assets/alerts.js
node scripts/build-alerts.mjs --refresh  # ignore the cache and re-download
node --test scripts/build-alerts.test.mjs
```

`.github/workflows/alerts.yml` runs the same script daily at 04:20 UTC (plus manual
`workflow_dispatch`) and commits `assets/alerts.js` only when it changed. `.cache/` is
git-ignored, so the 11 MB CSV never lands in the repository.

Live status ("alert right now") runs on a **Cloudflare Worker cron**, not GitHub Actions:

- `cloudflare/worker.js` polls `api.alerts.in.ua/v1/alerts/active.json` **every minute** and
  stores one compact snapshot in Workers KV. The API is therefore polled once a minute in
  total, not once per visitor.
- The alert for **Дніпро** is resolved by granularity precedence: `м. Дніпро` →
  `Дніпровський район` → `Дніпропетровська область`, using the first level that has rows and
  never mixing levels. The API rarely publishes an oblast row for Dnipropetrovsk, and its
  hromada rows near the front line stay open for months, so a naive "anything in the oblast"
  rule would either never fire or always fire. The raion name is also cross-checked against
  the oblast, because `Дніпровський район` exists in Kyiv too. That filtering lives in
  `shared/alerts-snapshot.mjs`, which the CLI builder and the Worker both import.
- The token lives **only** as the Worker secret `ALERTS_TOKEN`. It never appears in the
  repository, in the KV value, or in a response body. `scripts/worker.test.mjs` asserts the
  token is absent from the JSON the browser receives.
- KV holds `{ checkedAt, snapshot }`. A write happens only when the alert set actually changed
  (the `generated` and `checkedAt` fields are ignored when comparing) or every 3 minutes
  otherwise — about 480 writes a day, well inside the free tier. Every write also refreshes
  `generated`, because that field is the «станом на» the strip displays: keeping it frozen
  during a quiet period would make a live, freshly checked snapshot announce itself as stale
  after 15 minutes. If alerts.in.ua fails, KV is left untouched: the last good snapshot keeps
  being served and the page's own 15-minute staleness rule labels it honestly.
- Responses carry `Access-Control-Allow-Origin: *` and `Cache-Control: public, max-age=30`.
  `GET /` and `GET /health` report whether the secret and the KV binding are wired up.
- `assets/live-alerts.js` reads `https://udhtu-alerts.mixmaxdp.workers.dev/alerts.json` and
  falls back to the old `raw.githubusercontent.com/mixmaxdp/schedule/live/alerts-live.json`
  mirror if the Worker is unreachable. It refreshes every 60 s and when the tab regains
  focus, and treats a snapshot older than 15 minutes as stale.
- The strip is a snapshot, not a push channel, and says so: «Тривог немає · станом на 14:32»,
  «Тривога в Дніпрі · з 14:05», «Тривога в Дніпровському районі · з 14:05», «Дані застаріли ·
  оновлено 13:10». An alert still never means a postponement. Times are Kyiv wall-clock;
  viewers whose browser runs in another zone get « за Києвом» appended, so the stamp is not
  mistaken for local time.

One-time Worker setup (Cloudflare account, `npx wrangler` — nothing is installed globally):

```bash
cd cloudflare
npx wrangler login
npx wrangler kv namespace create ALERTS   # copy the printed id into wrangler.toml
npx wrangler secret put ALERTS_TOKEN      # paste the alerts.in.ua token
npx wrangler deploy                       # prints https://udhtu-alerts.mixmaxdp.workers.dev
```

`CONFIG.workerUrl` in `assets/live-alerts.js` already points at
`https://udhtu-alerts.mixmaxdp.workers.dev/alerts.json`. Only change it if the Worker is
renamed or moved to another account subdomain; if it is empty or unreachable, the strip keeps
using the `live`-branch mirror, so the page never goes blank — it just shows older data with a
visible timestamp. Verify with:

```bash
curl -s https://udhtu-alerts.mixmaxdp.workers.dev/alerts.json
curl -s https://udhtu-alerts.mixmaxdp.workers.dev/health   # configured + storage must be true
```

The first request after `wrangler deploy` may need a minute for the first cron tick and for
the new `*.mixmaxdp.workers.dev` certificate; until then TLS can abort the handshake and the
site falls back to the mirror.

The old `.github/workflows/alerts-live.yml` (5-minute cron, force-push to the orphan `live`
branch) stays only as that mirror. It can be deleted together with the `live` branch and the
`ALERTS_TOKEN` Actions secret once the Worker has served a full day without a stale reading.
Keep `.github/workflows/alerts.yml` — the history refresh is unrelated.

One-time setup for the mirror (GitHub UI; the `gh` CLI is not required):

1. Settings → Secrets and variables → Actions → **New repository secret**.
2. Name `ALERTS_TOKEN`, value = the alerts.in.ua API token.
3. Run **Alerts (live snapshot)** once with *Run workflow* to publish the `live` branch.

## Files

```
Schedule/
├── index.html            live page: all three ННІ, default УДХТУ
├── test/index.html       noindex QA copy of the live page
├── assets/
│   ├── styles.css        design system, dark mode, responsive, print styles
│   ├── logo-udhtu.png    УДХТУ seal, white background keyed out for the header chip
│   ├── logo-udunt.png    УДУНТ seal, trimmed and scaled for the header chip
│   ├── logo-diit.png     ДІІТ mark, shown when the ДІІТ institute is selected
│   ├── logo-dmety.png    ДМетІ crest, shown when the ДМетІ institute is selected
│   ├── data.js           SEMESTER, SLOTS, GROUPS, LESSONS, Zoom/Classroom links (УДХТУ)
│   ├── data-institutes.js  ДМетІ + ДІІТ data and the three-institute registry
│   ├── alerts.js         generated air-alert history (do not edit by hand)
│   ├── live-alerts.js    live status strip: Worker snapshot with mirror fallback, 60 s refresh
│   ├── dates.js          occurrence generation, parity, Ukrainian date formatting
│   ├── calendar.js       Google/Outlook URLs, .ics builder, Kyiv DST handling
│   ├── app.js            shared UI: ННІ selector, selection state, grid, agenda, modal
│   └── app-preview.js    compatibility shim for cached QA pages (loads app.js)
├── shared/
│   └── alerts-snapshot.mjs    city → raion → oblast resolution shared by CLI and Worker
├── cloudflare/
│   ├── worker.js              cron + KV live snapshot, CORS JSON, health endpoint
│   └── wrangler.toml          Worker name, 1-minute cron, KV binding
├── scripts/
│   ├── build-alerts.mjs       CSV → assets/alerts.js generator
│   ├── build-alerts.test.mjs  Node tests for parsing, merging, clipping, splitting
│   ├── build-live-alert.mjs       alerts.in.ua API → snapshot file (mirror builder)
│   ├── build-live-alert.test.mjs  Node tests for oblast filtering, sorting, junk payloads
│   ├── worker.test.mjs            Node tests for KV caching, heartbeat, fallback, CORS
│   └── institutes.test.mjs        Node tests for three-institute data, parity, overlaps
├── source/
│   ├── Розклад_занять_1_семестр_2026_2027_УДХТУ.pdf       original УДХТУ timetable
│   └── Розклад_занять_1_семестр_2026_2027_ДМетІ_ДІІТ.pdf  original ДМетІ + ДІІТ timetable
├── .github/workflows/alerts.yml   daily air-alert history refresh
├── .github/workflows/alerts-live.yml   transitional 5-minute mirror → `live` branch
└── README.md
```

`assets/data.js` remains the **single source of truth** for the УДХТУ schedule.
`assets/data-institutes.js` adds ДМетІ and ДІІТ and reuses `window.SCHEDULE` for УДХТУ,
so the two files never duplicate the same timetable. Everything else is presentation and
date arithmetic; `assets/alerts.js` is generated from an external dataset.

## Analytics

The live `index.html` includes a cookieless [GoatCounter](https://www.goatcounter.com/)
visitor counter for the `mixmax` site (`https://mixmax.goatcounter.com/count`). It sets no
cookies and needs no consent banner. The `test/index.html` QA mirror is not tracked, and
GoatCounter ignores `localhost` and `file://` loads by default. To opt a browser out, load
the page with `#toggle-goatcounter` (or set `localStorage.skipgc = 't'`).

## Three institutes

`index.html` serves all three institutes from one registry:

- **УДХТУ** — reads `assets/data.js` exactly as before;
- **ДМетІ** — `C1, F3, G1, G4, G8, G9, G10, G11`;
- **ДІІТ** — `B10, C1, D3, F3, G4, G19, J7`.

The ННІ selector starts on УДХТУ for a first visit and remembers the last chosen
institute after that. Each institute keeps its own last selected
specialty (`udhtu-group`, `udhtu-group-dmety`, `udhtu-group-diit`). URLs are shareable:
`index.html#dmety/F3`, `index.html#diit/J7`; old `index.html#G3`-style links still work.
When ДІІТ or ДМетІ is selected, the header swaps the УДХТУ mark for that
institute's logo; УДХТУ keeps the original mark.

`test/index.html` is an optional noindex copy of the same page for UAT. It loads the
same `data.js`, `data-institutes.js` and `app.js`, so the two pages cannot drift apart.

The two new timetables come from
`source/Розклад_занять_1_семестр_2026_2027_ДМетІ_ДІІТ.pdf`. Its colour coding was
verified by pixel sampling: light blue `#8CB2E1` = ДМетІ, light green `#D5E2BB` = ДІІТ,
white = shared by both. The Tuesday 16:00 slot is split — ДМетІ on the numerator week,
ДІІТ on the denominator week.

> **One assumption to confirm with the відділ аспірантури:** the PDF names the
> numerator/denominator split but not which calendar week is which. This implementation
> reuses the university-wide convention already used by УДХТУ — the week of **05.10.2026**
> is the **denominator**. If the new institutes count from the numerator, swap the two
> `parity` values on `dmety-it-tue-num` and `diit-it-tue-den` in `assets/data-institutes.js`.

The three-institute UI was promoted to `index.html` on 08.12.2026.

## Updating the schedule

1. Edit the matching data file: `assets/data.js` for УДХТУ, or `assets/data-institutes.js`
   for ДМетІ / ДІІТ. A lesson looks like this:

```js
{
  id: 'it-lab',                  // stable, used in UIDs and file names
  day: 2,                        // 1 = Monday … 5 = Friday
  slot: 5,                       // index into SLOTS (0 = 08:00)
  span: 1,                       // how many SLOTS rows the card covers
  start: '16:00', end: '17:20',
  subject: '…', subtitle: '…',    // subtitle is shown under the title
  type: 'lab',                   // lecture | practical | seminar | lab
  hours: 2,
  teacher: '…', teacherInfo: '…',
  groups: ['E3', 'G3'],           // specialty codes that attend this class
  course: { N1: 2 },             // optional: restrict a specialty to one cohort
  from: '2026-10-05', to: '2026-12-27',
  parity: 'numerator',           // 'all' | 'numerator' | 'denominator'
  format: 'Онлайн · Zoom',
  note: '…',                     // optional free text shown in the modal
  links: [{ label: 'Zoom', url: '…' }]
}
```

2. To roll over to a new semester, change only `SEMESTER.start`, `SEMESTER.end` and
   `SEMESTER.firstWeek` (`'numerator'` or `'denominator'`), then update each lesson's
   `from`/`to` and parity.
3. Reload the page. No rebuild needed.

## Known limitations

- This is an **unofficial** interactive copy. If it disagrees with the document from the
  відділ аспірантури та докторантури, the document wins.
- Outlook deeplinks cannot express recurrence, which is why the modal falls back to `.ics`
  for the whole cycle.
- The Н1 split and the "all groups" Philosophy lecture are interpretations of a merged
  table cell, not separate rows in the source.
- The ДМетІ / ДІІТ PDF has no approval date, no student counts and no Zoom link for the
  Monday ДМетІ Philosophy lecture. The page therefore shows «—» for students, and that one
  Zoom link is marked as borrowed from the lecturer's УДХТУ seminar — confirm it before class.
- The ДМетІ / ДІІТ timetables are live on `index.html`. The only open item is the
  numerator/denominator assumption described above; confirm it with the відділ аспірантури.
- Calendar links assume the browser's locale can open the respective service; the `.ics`
  file is the most portable option.

## QA performed

- `node --check` passes on all four scripts.
- A Node smoke test validates every specialty's occurrences (weekday, range, parity) and
  confirms all lessons have at least one date.
- Browser checks: `G3`, `Н1 · І курс`, `Н1 · ІІ курс`, an invalid code, hash routing,
  keyboard-opened modal, date chips, Google/Outlook URLs, `.ics` download and unfolding,
  desktop grid, mobile agenda, dark mode and print styles.
- Week navigation is covered by a headless-browser run: first/last week bounds, all 12
  week headings and parity labels, in-week filtering (biweekly lab, lecture ending
  22.11, Tuesday practical from 24.11), «Сьогодні» reset, agenda on a 390 px viewport,
  dark mode, no horizontal overflow down to 390 px, and a whole-semester `.ics` export
  that stays unchanged while browsing weeks.
- The `.ics` builder is validated with `ical.js`: every cycle is one series with the exact
  `COUNT`, expansions reproduce the same dates, local times stay fixed across the DST
  switch, and every `VEVENT` has both `DESCRIPTION` and `X-ALT-DESC`.
- Air alerts: `node --test scripts/build-alerts.test.mjs` covers CSV parsing, Kyiv wall-clock
  conversion, day splitting across midnight, gap merging, `07:00–18:00` clipping, sub-minute
  rejection, other oblasts and out-of-semester dates. A headless-browser pass checks markers
  on week 6 (5 cards, method lecture `1 год 55 хв`), the cycle summary `6 із 7 · 4 год 29 хв`,
  absence of markers on a week without data, calendar buttons staying above the fold,
  zero layout shift when picking a date, dark mode and 390 px width.
- Live status: `node --test scripts/build-live-alert.test.mjs` covers the city → raion →
  oblast precedence, no mixing of levels, other cities of the same oblast, the same raion
  name in another oblast, duplicate ids, sorting, unknown alert types and malformed payloads.
  `node --test scripts/worker.test.mjs` covers the Worker contract: cold-cache live build,
  KV hit without an upstream call, no write inside the heartbeat window, heartbeat rewrite,
  immediate adoption of a changed alert set, last-good snapshot after an upstream failure,
  503 when nothing is stored, CORS preflight, 405, health/404, running without a KV binding,
  and the token never appearing in a response body.
  A headless-browser pass stubs the snapshot endpoint and checks all four states — quiet,
  active, stale and unreachable — plus the 60 s refresh, the «станом на …» wording and no
  layout shift when the state changes.
- Three institutes: `node --test scripts/institutes.test.mjs` validates the registry, unique
  group codes, lesson fields, every lesson producing occurrences inside its period and parity,
  no time overlaps in ДМетІ / ДІІТ, the Tuesday 16:00 split (ДМетІ numerator, ДІІТ denominator),
  and that shared lectures match in both institutes. A headless-browser pass on `index.html`
  covers УДХТУ / ДМетІ / ДІІТ selection, chips and title updates, `#dmety/F3` and `#diit/J7`
  deep links, legacy `#G3` links, the numerator week showing the ДМетІ practical and hiding
  the ДІІТ one, the modal's 3 calendar buttons (above the fold and 0 px shift on date
  selection at 1280 px and 390 px), per-institute `.ics` files, dark mode, print, `file://`
  loading and no horizontal overflow.
