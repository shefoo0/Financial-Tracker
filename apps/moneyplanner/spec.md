# Money Planner — spec

**Slug:** `moneyplanner` · **Bundle ID / package:** `com.shefoo.moneyplanner` (from the request `com.<Shefoo>.moneyplanner`; IDs are lowercase and can't contain `<>`) · **Version:** 1.0.0 · **Expo SDK:** 58 (React Native 0.88, New Architecture) · **Store category:** Finance · **Currency:** AED (label; amounts stored in fils) · **Language:** English

## Who it's for

Salaried UAE residents who run their money in a spreadsheet: a setup list of recurring income and costs, a tab per month for one-time items, and a dashboard of free money and category totals. They want to see **where their money will be in the coming months**, including loans, credit cards, card instalment plans and post-dated rent cheques, and to be warned **before** a shortfall or too much debt. They don't want to link their bank, create an account, watch ads, or pay a subscription.

## The gap (from `ideas/2026-11-21-similar-modular-finance-forecast.md`)

- **Leaders are expense logs, not planners:** Money Manager (Realbyte, Android 4.6, 469,955 ratings, 10M+), Money manager & expenses (innim, 4.8, 494,465, 10M+), Wallet (4.7, 389,363, 10M+), Money Lover (4.4, 208,329, 5M+), Rocket Money and Monarch (US bank-linking subscriptions). None forecasts balances or tracks instalments and card limits.
- **Forecast apps are tiny and paywalled:** Money Forecast: CashFlow (iOS us 4.3, 77 ratings, subscription wall); newer ones have 1-21 ratings.
- **Users ask for exactly this:** "0% installment options (3/6/10 mos) with auto-generated entries and editable bill dates" (Money Lover); credit limit, outstanding and available balance (Money Manager).
- **Top complaints to avoid:** paywalls and subscriptions, ads, bank sync failing in the Gulf, updates wiping data, rigid recurring schedules, poor OCR.

**Positioning:** private, offline, no account, no ads in Pro, Pro monthly, yearly or lifetime, never loses data, built for UAE money patterns.

## Modules

The user switches optional modules on in Settings or in the setup wizard. Turned-off modules hide their screens and are left out of the forecast.

| Module | Always on? | What it does |
| --- | --- | --- |
| **Planner** (core) | Yes | Starting balance, recurring income and costs, one-time items, categories, month and year dashboard, forecast |
| **Debts** | Optional | Loans, credit cards, card instalment and buy-now-pay-later plans |
| **Cheques** | Optional | Post-dated cheques (rent and others) as dated future payments |
| **Alerts** | Optional (on by default) | Local notifications from the forecast |
| **Import** | Optional | Statement import: CSV/OFX, PDF text, and on-device OCR for photos and scanned pages, with a review screen |

## Features and screens

### 1. Setup wizard (first launch)
Currency label (AED), salary amount and payday, current bank balance, a "buffer" (minimum balance the user wants to keep), and which modules to switch on. Every step can be skipped and changed later in Settings.

### 2. Recurring items (the spreadsheet's Setup sheet, improved)
- Income or cost; name; category; amount; schedule: **monthly (day N, or last day)**, **weekly**, **every 2 weeks**, **every N months**, **yearly**; start date; optional end date or number of payments.
- **Per-occurrence overrides:** skip one, move one's date, change one's amount, mark one as paid.
- **Paid early or late (developer, 2026-12):** money counts on the day it moved. Marked paid before its due date, an item, debt payment, cheque or planned item is dated today and moves the balance at once; it stays in the budget period it was due in. What is recorded today counts even when the balance was typed in today; for a planned payment the app then asks whether that balance already holds it.
- **"Did your salary arrive?" (developer, 2026-12):** regular income that is due counts only after the user says it arrived. Home asks from the due date (a notification comes at 9 that morning); until then the forecast expects it tomorrow. "Not yet" asks again the next day; a late yes counts on the day it came. Setting a new balance while waiting keeps the question, which then also asks whether that balance already holds it. Income nobody asked about for a month is taken as received.
- **Cheques that have not cleared (developer, 2026-12):** a cheque leaves the balance only when the user marks it cleared. From its date until then it stays in the balance, is held back from safe to spend (also when payday comes first) and is expected tomorrow in the forecast, whatever day the balance was set. Coming up keeps it at the top, tagged "Delayed" from the day after its date. Marking it cleared asks whether the balance already had it taken off, when that balance was set on or after the cheque's date. One notification comes the morning after its date. After 180 days it is taken as paid.
- **Changing or stopping an item** asks whether the payments that already happened change too ("From now on" / "Past ones too"; "Stop from now on" / "Delete everything"). Marking a debt paid off or updating its figures never moves the bank balance. A cleared cheque stays off the balance.
- Screen: list grouped by income and costs, with monthly totals; add and edit forms.

### 3. One-time items (the month tabs, without copying tabs)
- Income or spend; date (past or planned future); description; category; amount; note.
- Screen: month view (swipe between months) listing recurring occurrences and one-time items for that month, with paid and planned states.

### 4. Dashboard (the spreadsheet's Dashboard, improved)
- **This month:** total income, recurring costs, one-time costs, total spend, free money, spent as % of income.
- **Year:** month-by-month table (income, spend, free money, running total of free money), year totals, average monthly spend, highest-spend month.
- **Paying a card (developer, 2026-12-29):** the card's page opens on "Pay this card": the amount due is filled in, "Paid from" offers every account (Pro; hidden with only the main one) and starts on the account used last. A logged payment can be tapped to change its amount, date or account. "Paid" anywhere (Coming up, a regular item's own payments, the cheque list, "Did your salary arrive?") asks "Paid from / Received into which account?" when there is more than one (bills and planned costs can also be put on a card); an item that already has its own account or card uses that, and the undo bar names it. The answer is kept on that one payment. Payments read from a bank statement leave that bank; from a card statement, the bank that paid the card last.
- **Matching (developer, 2026-12-29; screens approved the same day):** a statement row that is a record the user already has (one-time item, recurring payment, cheque, logged or due debt payment) is linked to it instead of being added. Review groups "Check this match" (same amount, unlike names: the app asks), "Matched with your records" and "New"; "What is this row?" offers the records most alike, the rest, or "Not matched". Saving a match gives the record the bank's amount, day and account and marks it paid or cleared. Each link is stored (`statement_matches`, database v10, in backups) with what undoes it, shows on the record ("Matched with the ADCB statement · Change") and can be moved to another record or undone at any time; an imported item can be matched later too. Importing the same statement again leaves out rows already linked. Code: `src/features/match`, `src/features/import/link.ts`.
- **Card statements (same date):** a card's page shows each statement: due date, what it came to, "Paid and closed" or what is left, what paid it (account, match), what it was for, and the next statement so far. Code: `src/engine/debts/statement.ts`.
- **Card statement import:** purchases dated up to the day the card's balance was set only add to what is owed when the user says they were not in it (asked once per import, with the amount).
- **Spending by category** for the selected month and the year, with a bar for debt payments and one for cheques (they have no category), so the bars add up to what was spent. Month and the This month card list both too.
- **Balance card:** balance today, the lowest balance ahead and its date, by account, and "See ahead". The payday line is the only chart at the top of Home.
- **Your balance ahead (developer, 2026-12, free):** the same line for 1W, 1M, 3M, 6M or 1Y with amounts at the side and dates below, a gold dot on every payday, and a finger to read any day (its amount and date show on the axes); below it the lowest point against the buffer and the end of each month.
- New months and years appear automatically; there are no tabs to copy.

### 5. Forecast
- **Daily for the next 60 days, monthly for the next 24 months**, from the starting balance plus every recurring occurrence (with overrides), planned one-time items, debt payments, card repayments and cheques.
- Shows the lowest balance and its date, end-of-month balances, the debt-free date and total remaining debt.
- A pure TypeScript engine (`src/engine/`) with no React or storage dependencies, fully unit-tested.

### 6. Debts module
- **Loans:** lender label (free text), remaining balance, monthly payment, interest rate (optional, informational), payment day, end date (or computed from the payments).
- **Credit cards:** name (free text, no bank logos), limit, current balance, statement day, due day, minimum payment rule (percentage with a floor, set by the user), monthly interest rate (user-entered), and a repayment plan (pay in full / minimum / fixed amount) that drives the forecast. Shows **available = limit − balance** and usage.
- **Instalment plans** (0% card plans and buy-now-pay-later): total, monthly amount, months left, linked card (optional), end date. Payments are generated automatically and their dates can be edited.
- Payment log with **partial and extra payments**.
- Screen: debts list with total remaining, monthly debt payments, debt-to-income %, and the debt-free date.

### 7. Cheques module
- Payee (free text), amount, date, purpose (rent and so on), status (upcoming / cleared / cancelled), with a series helper ("4 cheques, every 3 months, starting …").
- Shown in the month view and the forecast; alerts if the projected balance on a cheque date is below the cheque amount.

### 8. Alerts module (local notifications, scheduled from the forecast)
- **Shortfall:** the projected balance drops below zero, or below the buffer, with the date and amount ("On 14 Mar your balance is projected at −AED 1,240").
- **Debt payments vs income:** monthly debt payments above a chosen share of income. Defaults are 40% (caution) and 50% (high). The UAE Central Bank's personal-loan rules use 50% of salary as a limit; this must be verified before release, and the alert is phrased as a fact, not advice.
- **Card near limit:** usage above a chosen percentage (default 80%).
- **Uncovered cheque:** the balance on a cheque date is below its amount.
- **Minimum-only interest:** when a card's plan is "minimum", shows the estimated interest for the month from the user's rate.
- **Good news:** a loan or plan ends, freeing up money.
- Notifications are rescheduled whenever data changes. In-app alert list on the dashboard. Permission is asked in context, with an explanation first.
- Wording states facts, never advice ("you should…" is not allowed).

### 9. Statement import module
- **Sources:** a CSV file; an OFX/QFX file; a PDF statement (text read on the device); and a photo or scanned PDF read with **free on-device OCR** (Google ML Kit on Android, Apple Vision on iOS, via `expo-text-extractor` or `@react-native-ml-kit/text-recognition`; chosen in a spike). Files never leave the phone.
- **Parser:** finds transaction lines (date, description, amount, debit or credit) in AED, using common UAE statement formats (DD/MM/YYYY, DD MMM YYYY, "Cr/Dr", "AED 1,234.50"). Remembers the column or line layout per statement source (user-named, no bank names built in).
- **Review screen:** every row is editable before saving (date, description, amount, direction, category); suggested categories from saved rules ("description contains X → category Y"); likely duplicates flagged; transfers between own accounts can be excluded; "import selected".
- Rows the plan already counts (salary, rent, loan payments, cheques: same amount within 5 days, or the same name and nearly the same amount) start unticked, so nothing counts twice.
- Imported rows become one-time items marked "imported", and are counted in the dashboard and forecast.

### 10. Settings and data safety
- Module switches, currency label, payday, buffer, alert thresholds, categories (the 15 defaults are editable: Housing, Utilities & Bills, Transport & Car, Groceries, Dining & Coffee, Insurance, Subscriptions, Health, Shopping, Entertainment & Travel, Loans & Credit Cards, Family & Gifts, Education, Savings & Investments, Other).
- **Backup and restore** to a file (export via the share sheet, restore via the file picker, with the backup checked before it replaces anything), **CSV export** of transactions, **biometric/PIN lock** (`expo-local-authentication`), and delete all data.
- About screen: the "tracking only, not financial advice" note, and the privacy policy link.

### 11. Pro unlock (subscription or lifetime)
- Free core: up to 10 recurring items, 2 debts, 2 cheques and 2 statement imports per month; everything else is included.
- Pro (developer, 2026-12-21): monthly $3.99 (≈ AED 14.99), yearly $29.99 (≈ AED 109.99, "Save" badge, the default choice, 3-day free trial) or lifetime $59.99 (≈ AED 219.99, one-time); prices are set in the store consoles. No limits, and no ads (ads for free users are planned, P4).
- Purchases (decided 2026-11-24: free only, no RevenueCat): Google Play Billing and StoreKit through the free, open-source `expo-iap` (MIT), behind `src/lib/purchases.ts` (product `com.shefoo.moneyplanner.pro`, a non-consumable) and `src/lib/store.ts`. No server and no API key: the unlock is remembered on the phone, checked with the store at start (a refund locks Pro again) and restorable with "Restore purchase" on the Pro screen (`/pro`), which every "Unlock Pro" button opens. Without a store (web build, a build not from a store, or before the product exists) the Pro screen says so instead of showing a dead button. Pro preview test builds stay unlocked.

### 12. Look, appearance and profiles (2026 redesign, during milestone 1)
- **Look (2026-12-22, replaces "Bold cards + Glass fintech"):** "Payday line", see `design/new-look/`. A solid field of the app colour at the top of a screen holds the number that matters, and a plain sheet with round corners scrolls over it. Lists are flat rows without dividers; only a few things sit on soft panels. Gold always means payday or today. Readex Pro (OFL, also covers Arabic) is bundled. The app colour is green for everyone; Calm (white, with bars instead of the line), Ocean, Sunset, Graphite, Midnight, Rose, Desert and Lagoon come with Pro. Light and dark. All colours live in `src/constants/theme.ts`, and contrast.test.ts checks each one.
- **Motion:** the app opens by drawing the payday line, then the field shrinks to the top of Home; tabs slide and fade a little in the direction you move while the field changes height. Everything stays still with Reduce Motion.
- **Tabs:** Home, Month, Add (opens the add sheet), Budget, Plan. Settings is behind the picture on Home (press and hold it to switch profile).
- **Light and dark:** both are designed (pastel aurora and white glass in light; deep navy aurora, translucent glass and neon accents in dark). **Settings → Appearance: System / Light / Dark**, saved on the device; native parts (date picker, alerts, tab bar, status bar) follow it.
- **Profiles on one phone:** for a partner or a shared household budget. The profile button (avatar + name ▾) on the dashboard opens the **profile switcher** sheet: the list of profiles (avatar, name, tick on the open one), **Add profile**, **Manage profiles**, and the Appearance switch. Each profile has completely separate data (its own plan, one-time items, categories and settings, and its own backup, export and "delete all data"), stored in its own database. A new profile starts with the setup wizard. Profiles: up to 6, names 1-24 characters, a colour for the avatar; rename, recolour and delete (with a typed confirmation; the open profile and the last profile can't be deleted). Existing data becomes the first profile, "Me". No sign-in and no sync: everything stays on the phone. A per-profile PIN or Face ID lock comes with the lock in milestone 2.
- ~~No money accounts~~ — **reversed 2026-11-23**: money accounts come in milestone 3b (see "Milestone 3b decisions"). Until then the forecast keeps a single starting balance per profile.

### 13. Reports (quarterly and yearly, Pro)
Company-style reports for a person, so they can track how they're doing and see where to improve (facts only, never advice).
- **Periods:** each calendar quarter (Q1-Q4) and each year; the current period is "so far".
- **Summary:** income, spending, saved (income − spending) and savings rate, each vs the previous quarter and the same quarter last year (▲/▼ %).
- **Income statement:** income by source and spending by category, with the change vs the previous period.
- **Cash flow:** balance at the start and end, and what moved it (salary, recurring costs, one-time items, debt payments, cheques).
- **Debts:** owed at the start and end, paid off, estimated interest, debt-to-income % trend, debt-free date then vs now.
- **Key figures:** savings rate, debt-to-income, spending as % of income, biggest category, fixed vs flexible costs, months of buffer.
- **Highlights:** up to 5 factual lines, e.g. "Dining rose 32% vs Q2 (+AED 840)", "Car loan: 9 payments left".
- **Year in review** (yearly report): the 4 quarters side by side and the best and worst month.
- **Where:** a Reports card on Home → list of periods → report screen; **PDF** save/share with `expo-print` + `expo-sharing` (free).
- **Pro only** (developer's decision): everything in Reports needs Pro. Free users see a Reports card that opens a **sample report** built from demo numbers (clearly labelled "Sample"), so they can see what they get before buying — never their own figures.
- Reports use the data in the app (plan + recorded items); after statement import (milestone 3) they reflect real transactions.

### Simplification decisions (developer, 2026-11-22) — these override older text above
- **Import is Pro** (files, photos, shared SMS text, all of it). Free users see the Import entry and what it does, with "Unlock Pro". Reports are Pro too. Free stays a complete planner (plan, forecast, payday view, debts, cheques, alerts, profiles, lock, backups).
- **No "Delete all data".** One action instead: **Delete profile** (Manage profiles), allowed for any profile including the open one and the last one. Deleting the open profile switches to another; deleting the last one starts a fresh empty "Me" with the setup wizard. Typed confirmation; a safety copy is kept 7 days (Automatic backups). Forgot PIN → "Delete this profile". Why: one clear way to start over or clear the phone; no accounts, and uninstalling removes everything.
- **No module switches.** Debts and Cheques are always available (cards on Plan with a short empty state); Alerts are always computed and shown in the app; phone notifications are switched on from the Alerts card / Settings → Alerts (explainer, then permission). `enabledModules` is no longer shown anywhere (kept in storage for old data, treated as all on). Why: fewer switches, nothing to configure before use.
- **Appearance lives only in Settings** (not in the profile switcher). Why: the switcher only switches profiles.
- **One export:** "Export to spreadsheet (CSV)" saves one CSV file with sections (one-time items, recurring items, debts, payments, cheques). Why: one action instead of three.
- **Setup wizard: 3 steps** — salary (optional), payday, today's balance — then Start. The buffer defaults to AED 1,000 (changeable in Settings). No modules step. Goal: useful in under 60 seconds.

### 14. Edit in place, Edit Home and short Settings (developer, 2026-11-22; research/customisation-ux.md, design mock in the chat)
- **✎ on cards:** each Home card has a small ✎ (44pt) opening one bottom sheet that saves instantly (no Save buttons): Balance card (balance today, safety buffer), Safe to spend (payday; with budgets, also "Set budget money aside": takes what is left in the budgets off the number, off by default, also asked on the last budget setup step), Coming up (bill reminders on/off + lead time), Alerts (phone notifications + alert levels), Spending by category (period). Tapping the big balance number opens the same sheet (shortcut, never the only way).
- **Edit Home** (link at the bottom of Home): show/hide each card (switch) and move up/down (↑/↓ buttons; drag optional), "Reset to default"; layout saved per profile; app updates never rearrange a saved layout (new cards are added hidden at the end).
- **Add a chart** gallery in Edit Home, built on one shared chart card: **Income vs spending** (free), **Debt payoff** (Pro), **Savings rate** (Pro; free users see a labelled sample, like reports). Each can be added once.
- **Short Settings:** Profile · Appearance (Mode System/Light/Dark + app colour, live preview) · Lock · Notifications · Money (currency label, payday, balance, buffer) · Categories · Backups & export · About. Each row shows its current value and opens the same sheet as the matching card ✎ — one editor per setting.
- **One-time tips:** "Tap the pencil to edit" on the balance card the first time; "Edit Home" later.
- **Not doing:** per-chart colours, chart-type switching, resizable widgets, gesture-only controls.
- **Code:** one settings schema (key, default, validate, merge, deviceLocal) driving defaults, repositories, backup and the settings rows; one colour token layer (no hex outside src/constants); a shared chart frame (axes, scrub, legend, range chips) + chart registry; plan input loaded once in DataProvider and shared; split the largest screens.

## Data model (SQLite via `expo-sqlite`, money in integer fils)

- `settings` (key/value): currency, payday, buffer, thresholds, enabled modules, onboarding done, lock enabled
- `categories` (id, name, kind income|cost, sort, archived)
- `recurring_items` (id, kind, name, category_id, amount_fils, schedule JSON, start_date, end_date, count, note)
- `occurrence_overrides` (id, recurring_id, original_date, action skip|move|amount|paid, new_date, new_amount_fils)
- `transactions` (id, kind, date, description, category_id, amount_fils, note, source manual|import, import_id, planned bool)
- `debts` (id, type loan|card|plan, name, fields JSON, created_at)
- `debt_payments` (id, debt_id, date, amount_fils, kind regular|extra|partial)
- `cheques` (id, payee, amount_fils, date, purpose, status)
- `imports` (id, source_name, file_type, imported_at, row_count), `import_templates` (source_name, layout JSON), `category_rules` (pattern, category_id)

Storage is behind a repository interface (`src/data/`), with an in-memory version for tests. Dates are local calendar dates (`YYYY-MM-DD`), with the time zone fixed to the device. All money maths uses integers.

## Data the app collects

Ads (P4, 2026-12-24): Google AdMob for free users on Android (src/features/ads), never given any plan data; the rest of this paragraph is about the user's own data. Nothing leaves the device: no account, no analytics, no network calls except the purchase SDK talking to the stores when Pro is bought. Financial data is stored only on the phone. Store privacy answers: **Data not collected** (on-device only), except purchase history handled by Apple/Google and RevenueCat. This is to be confirmed by QC against the code.

## Store notes

- Google Play **Financial features declaration**: personal finance management with no financial services (no lending, payments or credit scores).
- "Tracking only, not financial advice" shown in the app and the listing. No bank or provider names or logos.
- Age rating: 4+ / Everyone (no user-generated content shared, no ads).
- `ios.privacyManifests`: UserDefaults (`CA92.1`), plus file timestamp and disk space reasons if libraries need them.

## Milestones and tasks

Each milestone ends with a working, tested app: code review, the test engineer's full run, and an Android test build on GitHub Actions with Maestro flows. "Owns" lists the files each parallel task may edit; the lead owns `package.json`, `app.json`, `src/theme/`, `src/types/`, `src/data/schema.ts`, `src/data/repository.ts` (the interface) and `app/_layout.tsx`.

### Milestone 1 — Core planner (no native code; runs in Expo Go and on the web)
| Task | Owns |
| --- | --- |
| Lead: scaffold, theme, types, schema, repository interface, navigation (tabs: Dashboard, Month, Plan, Settings) | shared files above |
| T1 Engine: schedules (all recurrence kinds, overrides), month and year summaries, category totals, daily and monthly forecast | `src/engine/**` |
| T2 Data: SQLite repository + in-memory repository + migrations + backup/restore and CSV export serialisers | `src/data/sqlite/**`, `src/data/memory/**`, `src/data/backup/**` |
| T3 Recurring items and one-time items screens and forms | `app/(tabs)/plan/**`, `src/features/items/**` |
| T4 Month view and Dashboard (summary, year table, categories, forecast chart) | `app/(tabs)/index.tsx`, `app/(tabs)/month/**`, `src/features/dashboard/**`, `src/components/charts/**` |
| T5 Setup wizard and Settings (modules, categories, payday, buffer, backup/restore/export, delete all) | `app/onboarding/**`, `app/(tabs)/settings/**`, `src/features/settings/**` |

### Milestone 2 — Debts, cheques, alerts, lock
| Task | Owns |
| --- | --- |
| T6 Engine: loans, cards (minimum rule, plan, interest estimate), instalment plans, cheques in the forecast; debt-to-income, utilisation, debt-free date; alert rules; debts and cheques in the month view and Coming up | `src/engine/**`, `src/features/dashboard/month-items.ts`, `src/features/dashboard/upcoming.ts` |
| T7 Debts screens (list, loan/card/plan forms, payment log) | `app/debts/**`, `src/features/debts/**` |
| T8 Cheques screens (list, series helper) | `app/cheques/**`, `src/features/cheques/**` |
| T9 Notifications scheduler, in-app alert list, permission explainer, biometric/PIN lock | `src/features/alerts/**`, `src/features/lock/**`, `src/app/lock*.tsx`, `src/app/(tabs)/settings.tsx` |
| D Data: debts/payments/overrides/cheques in the SQLite and memory repositories, schema v2 migration test, backup v2 (v1 still restores), CSV export rows | `src/data/sqlite/**`, `src/data/memory/**`, `src/data/backup/**` |

### Milestone 2 decisions (lead)
- **Where things live:** Debts and Cheques are separate screens (`/debts`, `/cheques`) opened from cards on the Plan tab (and the dashboard's Coming up / alerts). The 4-tab bar stays as it is for one-handed use.
- **Forecast:** loan payments (monthly on the payment day until the balance or end date is reached), card payments on the due day by plan (full: the statement balance; minimum: the minimum rule; fixed: the amount, capped at the balance), instalment plan payments (plans linked to a card are paid as part of that card), and upcoming cheques all count as outflows in the forecast, the month view, Coming up and the dashboard. Cleared and cancelled cheques don't count. Logged payments (the payment log) reduce balances; a logged regular payment replaces that month's scheduled one.
- **Alerts** are computed from the forecast for the open profile only and shown in an in-app list on the dashboard. Local notifications are scheduled for the open profile (at 09:00 local time on `notifyOn`), rescheduled after every change, and cleared when switching profiles. When the profile has a lock, the notification text is generic ("A payment needs attention in Money Planner") so amounts never show on the lock screen. Permission is asked only after the explainer, when the user turns Alerts on.
- **Lock (per profile):** a 4-6 digit PIN, with Face ID / fingerprint as a shortcut when the phone has it. The PIN is never stored: a salted SHA-256 hash is kept in the phone's secure storage (`expo-secure-store`) under the profile's id. Opening a locked profile (at launch, after switching, or after the app was in the background for over 60 seconds) shows the lock screen. Forgetting the PIN: the only way in is deleting that profile's data from the lock screen (typed confirmation), so other people's data is never exposed; the lock screen says so up front.
- **Modules:** Debts, Cheques and Alerts switches appear in the wizard and Settings once built (`AVAILABLE_MODULES`). Turning a module off hides its data everywhere but keeps it.
- Backup files are version 2 (debts, payments, schedule changes, cheques); version 1 files still restore.

### Milestone 3 decisions (developer, 2026-11-22; research in research/milestone3-import.md)
- **Ship:** import by **sharing into the app** (PDF statements incl. password-protected ones, photos/screenshots of statements and receipts, Excel/CSV, OFX/QFX, and the text of a bank SMS shared from the Messages app), plus "Import" in the app with a file picker and the camera. On-device only: `expo-text-extractor` (Apple Vision / ML Kit, model downloaded at install via a config plugin), `expo-pdf-text-extract` for text PDFs, `react-native-pdf-thumbnail` to OCR scanned PDFs; review screen before anything is saved; duplicate detection and category rules.
- **Import review screen (T13):** uncertain rows are highlighted with the reason; one tap flips income/spending or fixes the date; "Apply to all similar rows" (same merchant); changing a category asks "Always put <merchant> in <category>?" and saves a learned rule used on every later import; each bank/source's layout and choices are remembered so the next statement imports without questions. Excel .xlsx is read directly (fflate + a small reader). Category suggestions understand Arabic merchant names and words.
- **Not in v1:** automatic reading of SMS (Google Play's SMS permission is case-by-case and risky for a personal account) and of notifications (Android restricted settings, needs our own native module; impossible on iPhone). Revisit automatic Android notification capture after the app is approved on Google Play. The spec's "live SMS/notification capture" is replaced by share-in (two taps, both phones).
### Milestone 3 — Statement import and OCR (native code; needs a development build)
| Task | Owns |
| --- | --- |
| T10 Parsers: CSV (column mapper), OFX/QFX, statement text → transactions (UAE date and amount formats, Cr/Dr), layout templates, duplicate detection, category rules | `src/import/parse/**` |
| T11 PDF text extraction on the device (bundled pdf.js in a WebView, offline) | `src/import/pdf/**` |
| T12 OCR spike and integration (`expo-text-extractor` vs `@react-native-ml-kit/text-recognition`), image picker and camera capture, with a mock for Jest and Expo Go | `src/import/ocr/**`, `modules/**` if a local module is needed |
| T13 Import flow and review screen (source picker, preview, edit, rules, duplicates, import selected) | `app/import/**`, `src/features/import/**` |

### Milestone 3 import feedback (developer, 2026-11-23, after importing a real statement on the phone)
- A minus on a card statement means spending when most signed amounts carry one; unmatched spending goes to **Other**; money in that pays off a card ("payment received", "thank you for your payment", autopay…) is a **card payment**, never income.
- **Card payment closes the card (shipped before 3b):** on the review screen a card payment is linked to a card in Debts (the only card, or the one matching the statement's last 4 digits or the file name; otherwise the user picks or leaves it out). Importing logs it as a payment on that card (its balance goes down; the forecast's expected payment is replaced). Known limit until 3b: purchases still reduce the cash balance the day they are made, so card spending and the card payment can both show.

### Milestone 3b decisions (developer, 2026-11-23) — money accounts and cards
- **Accounts per profile:** bank accounts (each with its own starting balance), cards (the cards in Debts), optional cash. Balance today and the forecast show the total of the bank and cash accounts, with a per-account breakdown. With no accounts added, the app works as before (one balance); existing data moves into a "Main account" automatically.
- **Each statement belongs to one account:** picked on the first import from a source (or matched by name or last 4 digits) and remembered per source, like the column layout.
- **Full card model:** card purchases are spending in their categories and add to that card's balance; the bank balance drops when the card is paid. A card payment closes the card's balance and is never income or spending.
- **Transfers between own accounts are matched, not counted:** bank → card (card payment) and bank → bank. When both statements are imported, the two rows pair up (same amount, opposite directions, a few days apart) and show as "Transfer: A → B", which the user can unpair. When only one side is imported but the other end is a tracked account, it is still a transfer; to anyone else it stays spending or income.
- **Free vs Pro (developer, 2026-11-23):** *the free app stays good and complete; features that add convenience and make it easier to use are Pro.* Free: **one bank account plus every card tracked in Debts** (cards keep working as today), and every item uses the main account. Pro: more bank and cash accounts, choosing the account per item and per recurring item, a **default account** for new items (set once, so nobody chooses every time), and linking statements to accounts (with import).
- **Card forecast follows the actual purchases:** a card's payment in the forecast (full, minimum or fixed plan) is worked out from the purchases in that statement cycle on top of the opening balance, not from a fixed snapshot.
- **Month:** "Spent" is what was bought (card purchases included); card payments show separately as "Paid to cards", so nothing counts twice. Transfers are never spending or income.
- **Migration:** the current balance becomes the bank account "Main account"; every transaction moves into it; each card in Debts gets a card account. Nothing changes for the user until a second account is added. Backup version 3 (older backups still restore); CSV export gains an Account column.
- **Order:** milestone 3b comes before milestone 4. Staged on the work branch; `main` and the developer's APK stay as they are until 3b passes on both platforms.

### Milestone 3b — Money accounts, cards and transfers (planned)
| Task | Owns |
| --- | --- |
| A1 Data: accounts (bank, cash, card linked to its Debts card), account id on transactions, recurring items, imports and import templates, default account setting, schema v11 upgrade (existing data → "Main account", cards → card accounts), backup v3, CSV Account column; upgrade tested from every past schema version | `src/types/**`, `src/data/**` |
| A2 Engine: per-account and total balance, card purchases add to the card's balance, transfers excluded from spending/income, forecast and reports | `src/engine/**` |
| A3 Import: account per source (picked/matched, remembered), transfer pairing across statements, review rows "Transfer: A → B" with unpair | `src/import/**`, `src/features/import/**` |
| A4 Screens: Settings → Accounts, account breakdown on Home, Pro gating for more than one account | `src/features/accounts/**`, `src/app/accounts/**` |

### Milestone 4 — Pro unlock, store material, QC, release prep
| Task | Owns |
| --- | --- |
| T14 Purchases module, limits, upgrade screen, restore purchases | `src/lib/purchases.ts`, `src/features/pro/**` |
| Lead: icon, store listing, privacy policy, support page, privacy manifest, QC, test build, REPORT.md | `store/**`, `assets/**`, `REPORT.md` |

### Redesign and profiles (during milestone 1)
| Task | Owns |
| --- | --- |
| Lead: tokens, profile types and provider, root and tab layouts | `src/constants/theme.ts`, `src/data/profiles/types.ts`, `src/data/profiles/ProfileProvider.tsx`, `src/data/repository.ts`, `src/data/create-repository*.ts`, `src/hooks/**`, `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx` |
| R1 Profile stores (SQLite + memory), repository `close()` and database name | `src/data/sqlite/**`, `src/data/memory/**`, `src/data/profiles/*-profile-store.ts` |
| R2 UI kit and charts restyle, new pieces (aurora, glass, hero, stat tile, sheet, avatar) | `src/components/**` |
| R3 Dashboard redesign | `src/app/(tabs)/index.tsx`, `src/features/dashboard/**` |
| R4 Month, Plan, item forms and Categories restyle | `src/app/(tabs)/month.tsx`, `src/app/(tabs)/plan.tsx`, `src/app/recurring/**`, `src/app/transaction/**`, `src/app/categories.tsx`, `src/features/items/**` |
| R5 Profile switcher, Manage profiles, Appearance, Settings and wizard restyle | `src/features/profiles/**`, `src/app/profiles.tsx`, `src/app/(tabs)/settings.tsx`, `src/features/settings/**`, `src/app/onboarding.tsx` |

## Testing

- **Unit:** the engine (every recurrence kind, overrides, month-end and leap years, debt maths, alert rules), parsers (fixture statements in several layouts, with personal data removed), repositories, backup round-trips.
- **Render tests:** at least one per screen, including empty states.
- **Maestro** (`.maestro/`, `appId: com.shefoo.moneyplanner`): first launch and setup; add salary and rent and see the forecast; add a card and an instalment plan and see the debt-to-income figure; import a CSV and confirm rows; backup and restore.
- **Real-device checks:** OCR and notifications on Android (APK from GitHub Actions), and on iPhone via TestFlight at release.

### Search, Add again and Your week (developer, 2026-12-25)
- **Search** (free): the magnifier on Month opens a list of everything added, newest first, found by name, category, note or the start of an amount (accents, Arabic spellings and Arabic digits are the same). All / Spending / Income / Bills. The total leaves out what is still to come, moves between accounts and payments to cards whose purchases are recorded; money back lowers spending.
- **Add again** (free): the Add sheet offers what was bought at least twice in the last 90 days, the most often first, at its latest price. It fills in the amount, category and where it was paid from, all still changeable; the item keeps its name.
- **Your week**: Monday to Sunday, one-time costs without bills. A notification on Sunday at 18:00 (no amounts in it; off in Settings > Notifications) and a row in Home's Reports card open it. It shows the last finished week (this one on Sunday, or while the last one is empty). Free: total, bars per day, what is due next, one ad card. Pro: against the usual week (the middle one of the last 8, from 2 full weeks) and spending by category.
