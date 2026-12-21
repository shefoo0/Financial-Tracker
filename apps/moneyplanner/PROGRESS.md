# Money Planner — progress

Legend: `[ ]` to do · `[~]` in progress · `[x]` done

## Steps
- [x] 1. Research and plan — research in `ideas/2026-11-21-similar-modular-finance-forecast.md`; spec in `spec.md`
- [x] Developer confirmed the spec and milestones; bundle ID `com.shefoo.moneyplanner` for now (can change before the first upload)
- [x] 2. Scaffold — Expo SDK 58 template, deps, app.json, shared types/lib/data contracts, UI kit, navigation, tab icons, Jest + lint
- [x] Milestone 1 — Core planner
  - [x] T1 engine · [x] T2 data and backup · [x] T3 plan and item screens · [x] T4 dashboard and month · [x] T5 wizard, settings and categories
  - [x] review (3 reviewers) · [x] tests (208 unit + screen tests, 4 Maestro flows) · [x] fix loop round 1 (all blockers/majors fixed)
  - [x] Android test build: run 44936594995 passed (APK `moneyplanner-1.0.0-1-android`, signed with the upload key, target API check passed; first cold build 35 min)
  - [x] First real runs: the app installs and opens on the Android emulator and the iPhone simulator; "delete all data" passed on both; 3 flows failed on test-script issues (off-screen taps, iOS number pad couldn't be closed)
  - [x] Fixes: iOS "Done" bar above number pads (app), flows scroll and use a shared dismiss-keyboard subflow (tests)
  - [x] Re-runs 44941101336 (Android) and 44942614309 (iPhone): first launch and delete-all pass; flows 02/03 found a real bug (form stayed open after Save: "Discard changes?" guard), fixed in 624a390
  - [x] Re-runs with the fix: android.yml run 44944552322, ios-simulator.yml run 44944555203
- [x] Redesign + profiles (developer asked after testing the first build; spec §12; design/redesign-2026.png)
  - [x] Lead: tokens, profile types/provider, layouts · [x] R1 stores · [x] R2 kit · [x] R3 dashboard · [x] R4 month/plan/forms · [x] R5 profiles/settings/wizard · [x] quick-add button (one-handed use; developer asked)
  - [x] review (no blockers; major + minors fixed) · [x] tests (287 Jest, Maestro 05-profiles) · [x] fix loop · [x] Android + iPhone test runs — Android run 45007110473 and iPhone simulator run 45011207458: all 5 flows + screenshots pass
  - [x] Save-closes-form fix v2: the state-based guard switch was still blocked on iPhone (run 44944555203); now a ref mark + repeat
- [x] Milestone 2 — Debts, cheques, alerts, lock (decisions in spec "Milestone 2 decisions")
  - [x] Lead: types, repository interface, schema v2, plan input, expo-notifications/local-authentication/secure-store/crypto + app.json plugins
  - [x] D data · [x] T6 engine (logged payments after the balance date count as outflows) · [x] T7 debts screens · [x] T8 cheques screens · [x] T9 alerts + lock · [x] lead wiring (Plan cards, routes, dashboard alerts, lock gate + scheduler, modules on, CSV buttons)
  - [x] review (1 blocker: lock bypass with modals; 4 majors; all fixed) · [x] tests (502 Jest; Maestro 06 debt, 07 cheques, 08 lock) · [x] fix loop · [x] Android + iPhone test runs
  - [x] Earlier runs (old private repo): Android 45153618898 passed all 8 flows; iPhone 6/8 → fixed whole-row switches (lock) and amount patterns (06), check-maestro flags bare amounts
  - [x] Final runs on the public repo `shefoo0/financial-tracker`, commit 47a27ad, pre-flight passed first: android.yml run 45184675406 (APK built with the debug key; all 8 flows passed on the re-run of the e2e job; attempt 1 lost the emulator — "device offline" at app launch in 06, no app error) and ios-simulator.yml run 45184669279 (new Expo build; all 8 flows passed)
  - Note: the 8 iPhone flows took ~25 minutes; the macOS job's cap was raised from 30 to 60 minutes (hang guard only, minutes are free on the public repo), leaving room for the M3 import flows
- [~] Milestone 3 — Import and OCR (Pro): [x] T10 parsers (+xlsx, Arabic, learned rules) · [x] T11 PDF · [x] T12 OCR · [x] T13 flow/review/share-in · [x] review (6 majors fixed) · [x] tests (938 Jest; walkthrough free + Pro preview) · [~] device runs · review · tests · [x] Android test build
  - [x] Pro preview Android build for the developer's phone: android.yml run 45195728692 on main 2400515 (`pro_preview: true`, debug key; pre-flight --pro-preview passed first); APK `moneyplanner-1.0.0-1-android` (expires 2026-12-07); all Maestro flows passed on the emulator
  - [x] Developer imported a real statement on the phone: good overall. Fixed from the feedback (2026-11-23):
    - minus amounts went to income on a card statement (the PDF reader read every minus on a card statement as a refund); now a minus means spending when most signed amounts carry one, as in CSV/Excel
    - spending with no matching category now goes to "Other" instead of no category
    - card payments ("payment received", "thank you for your payment", autopay…) as money in start unticked with a "Card payment" label: not income, so they are left out
    - app icon was a white square with a dot: the adaptive-icon foreground had been rendered without transparency; re-rendered with `render-graphic.mjs --transparent`, and test/app-icons.test.mjs guards it
  - [x] Pro preview build with these fixes and the design fixes: android.yml run 45213129450 on 5c1f27c (pre-flight --pro-preview passed first); all Maestro flows passed on the e2e re-run (attempt 1: emulator went offline at launch in 07; the auto-retry missed it, fixed in df3d6f8)
  - [ ] Developer re-tests the import (minus = spending, Other, card payment left out) and the icon on the phone
- [ ] Milestone 3b — Money accounts, cards and transfers (developer decided 2026-11-23: accounts yes, several accounts Pro with one free, ship the small card-payment fix first; spec "Milestone 3b decisions")
  - [x] Small fix first: card payments on a statement are logged on the matching card in Debts (only card / last 4 digits / file name, else the user picks or leaves it out), never income; saved with the import in one transaction
  - [~] Randomized import tests (test agent): generated statements in every format with random amounts and dates, checked against the ground truth
  - [x] Plan agreed (2026-11-23): free = one bank account + cards, Pro = more accounts, per-item/recurring account and a default account; card forecast from actual purchases; spec "Milestone 3b decisions"
  - [x] A1 data: accounts (bank/cash; main = the Settings balance, named), accountId/cardId on items, recurring, imports and layouts, default account setting, schema v6 (NULL = main account, no copying; upgrade tested from v1-v5), backup v3 (v1/v2 still restore), CSV Account column
  - [x] A2 engine: total of accounts in Balance today, forecast, history and report balances (per-account breakdown adds up); card items never move cash, card forecast bills actual purchases per statement (statement day before the due day) under the full/minimum/fixed plan; Month "paid to cards" for cards with recorded purchases (others unchanged); transfers (transferId, added to the unreleased schema v6) never income or spending; 1,161 tests
  - [x] A3 import: "Into" target per review (main / account / card; remembered per file source, not for pasted text; card statements default to the matching card); card statements charge purchases and refunds to the card; bank "credit card payment" rows pay the named card (left out when the card statement already logged it); money in that pays a card is never income; transfer pairing with another own account (same amount, other direction, ≤5 days) with "Not a transfer"; 1,175 tests
  - [x] A4 screens: Settings → Accounts (rename main, add/edit/close bank & cash accounts — Pro; cards listed, open Debts; default account — Pro); Home balance sheet "By account"; "Paid from / Received into" on one-time and recurring items (free: main or a card; Pro: any account, default for new items); Move money (Pro, + button, two sides with one transferId); Month/Home "Paid to cards"; walkthrough section 14 (free + Pro) and Maestro flow 09-accounts; pre-flight passed; 1,201 tests
  - [x] Device runs: android.yml run 45254204820 (Pro preview, b249cb9): APK built, all 9 flows passed (emulator dropped out on 07 and 09; the retry saved both); ios-simulator.yml run 45261839049 (0ff26f8, reusing Expo build c8c1b1d6): all 9 flows + screenshots passed (the first run 45254210180 failed only 09-accounts: iOS reads the account row as one label — fixed in the flow)
  - [ ] Developer tests 3b on the phone (APK from run 45254204820)
- [x] Design fixes (developer, 2026-11-23): sample charts' Unlock Pro is now compact and on the left, so Home's floating "+" (bottom-right) no longer covers it; the demo household pays rent in six AED 11,000 cheques instead of four of 22,000, so the Savings rate sample stays between about -11% and 78% (a test keeps it within -50%..100%). Pre-flight --pro-preview passed; not yet on a device build
- [x] 3b feedback round 2 (developer, 2026-11-24), commits dfe6e1e + 8cf45d6, android.yml run 45379895335 (Pro preview; all 9 flows passed on the e2e re-run — attempt 1 lost the emulator's Maestro driver in 09):
  - chart scrubbing locks the screen's scroll (6775dc6)
  - balance = bank and cash accounts minus what the cards owe, everywhere (Home, forecast line, history, alerts, By account); a card purchase lowers it on its day, paying the card moves nothing (`cardCharges`, `cardOwedAt`, `cardsOwed`)
  - Accounts: "Add an account, card or debt" asks what it is (bank/debit, cash — Pro; credit card, loan — free, continue to the Debts form); overdrawn switch (negative balance)
  - Home: visible "By account ›" link under the balance
  - bug: Move money did nothing when made on the day the balances were set; a transfer now counts from an account's start day (`countsAfterStart(…, transfer)`, `transfersOn`)
  - [ ] Developer: remove cards that were added as bank accounts and add them again as credit cards; re-test on the phone
- [x] Milestone 4 — Pro unlock and store, done 2026-11-24 except the developer's release items below (started 2026-11-24; each step is committed and pushed when done, so a new session can resume here)
  - [x] M4.1 Accessibility pass: scanned every Pressable (all have a role and label; 2 modal backdrops got a role), touch targets ≥ 44pt (buttons 50, PIN keys 72, small links use hitSlop), font scaling on (only chart tooltips cap it at 1.2-1.4x), every chart has a spoken label, contrast test for text/secondary/accent/status colours on screen and card backgrounds in light and dark (all ≥ 4.5:1, src/constants/__tests__/contrast.test.ts), wrong PIN is announced and its shake is skipped with Reduce motion
  - [x] M4.2 T14 Pro one-time purchase + Restore (e6d41fb): expo-iap 6.4.2 (MIT, no server, no key) behind src/lib/purchases.ts + store.ts (store.web.ts: none); ProProvider remembers the unlock in secure storage, checks the store at start (refund locks), restore; /pro screen (features, store price, buy, restore; "can't be bought in this version" without a store); every Unlock Pro opens it; 18 tests; listing/Data safety/spec updated. [ ] Developer at release: create product `com.shefoo.moneyplanner.pro` (Play: managed product; App Store: non-consumable) and test a real purchase with a licence tester (Play account on hold). [ ] Native build check (Android run)
  - [x] M4.3 QC (qc-inspector, 2026-11-24): FAIL with 1 blocker → fixed. Passing: listing limits, pro_preview can't reach a store build, Pro screen with Restore, privacy answers vs code, permissions, iOS privacy manifest, no placeholders. Fixed: (blocker) a free user's "Add bank account" left the account pop-up covering the Pro screen — the form now closes first (app bug, test added); listing Pro bullets now include charts; stale contact note replaced with the Pages URL; App review notes added; accessibility claims noted. Open for the developer: create the Pro product in both consoles before submitting (Apple 3.1.1: submit the IAP with the first build); tick accessibility labels only after a device check; release-bar items (60-second first use, UX audit, OCR on a real phone)
  - [x] M4.5 Privacy + support pages in docs/ (4555165); About links to https://shefoo0.github.io/Financial-Tracker/privacy/moneyplanner/ [ ] Developer: turn on GitHub Pages (Settings → Pages → main, /docs) after main is updated
  - [~] M4.6 REPORT.md drafted (a41275b); final runs and verdicts filled in at the end
  - [x] M4.4 Store screenshots: iPhone 6.9-inch set in run 45413350000's artifact (01 setup, 02 recurring form, 03 plan, 04 dashboard, 05 month, 06 settings); the iPhone simulator run's screenshot flow (.maestro-screens/screens.yaml, realistic plan, 6.9-inch) at the end; Google Play phone shots (aspect ≤ 2:1) from the phone or /release-app
  - [x] M4.7 Pre-flight passed (8b71f51, all 12 steps, free + Pro preview walkthroughs); Android free test build android.yml run 45406352340 PASSED (expo-iap compiles; APK built; all 9 Maestro flows passed on the emulator). [x] iPhone simulator run ios-simulator.yml 45413350000 (c729b4a, new Expo build with expo-iap) PASSED: build ok, all 9 Maestro flows + the screenshot flow passed (artifact `moneyplanner-ios-simulator`)
  - Later, at release (needs the developer): upload key, signed AAB, Play closed test, Apple program
- [~] Budget milestone (plan: research/budgeting-plan.md, approved by the developer 2026-12-20 with the recommended answers: payday period with calendar month as an option, a new Budget tab between Month and Plan, the Free/Pro split in section 7, goal money set aside in the forecast, look first)
  - [x] B0 Look: mock-ups of 7 screens in light and dark with the real theme tokens (design/budget/mockups.html; PNGs from `node apps/moneyplanner/design/budget/render.mjs`): budget tab, groups further down, category sheet, goals, Home card + Undo, quick add, first-time setup. Approved by the developer 2026-12-20
  - [x] B1 Data and engine (2026-12-20), no screens yet:
    - Types: CategoryGroup, Budget (row per category and period start, repeats until changed; 0 = none), Goal + GoalMove (signed), PeriodNote; Category.groupId / rollover / rolloverSince; setting budgetPeriod ('payday' default, or 'month')
    - Schema v7 (category_groups with the 4 defaults, categories.group_id / rollover / rollover_since, budgets, goals, goal_moves, period_notes); upgrade tests from v1-v6; repository methods on SQLite and memory (shared contract tests)
    - Backup v4 (older files restore with the default groups and nothing else; damaged budget lists rejected); DataProvider loads groups, budgets, goals and moves into PlanInput
    - Engine src/engine/budget.ts: payday periods (clamped for short months; salary day when payday is empty; calendar month option), groupOf (default groups for the starting categories), budgetAmount (latest row, else the old monthly limit), periodBudget (spent / upcoming / refunds per category, transfers and card payments never spending, card purchases on the day bought, bills, Left to plan, pace ok/fast/over with 5% room, per day), rollover from rolloverSince (max 12 periods, a period without a budget ends it), suggestions (last period, 3-period average rounded up to AED 50), goals (saved, %, monthly amount), emergency fund target (3 months of bills)
    - Tests: 1,278 pass (28 engine, 8 contract x2, 7 migration, 4 backup new); tsc clean; lint 0 errors
    - Decision: rollover carries only from the period it was turned on (rolloverSince), so turning it on never pulls in months of old leftovers
  - [~] B2 Budget tab, category sheet, setup, rollover (2026-12-20; pre-flight passed, free + Pro preview; waiting for the developer's look)
    - Budget tab (5th tab between Month and Plan, pie-chart icon tabs/budget*.png): ‹ › and swipe between periods, "Back to this period"; glass hero with the ring (arc = used, tick = today, colour by pace), Left / Over in the centre, pace chip, days to payday, a-day amount, dates; Left to plan card (stacked bar Bills / Budgets / Goals / Free, legend, "Plan it ›" opens setup step 2); collapsible group cards; category rows (line icon tile, left/over words, compact chip, pace bar with today tick, still-to-come lighter, overspend striped); "Without a budget" chips open the sheet; a past period without budgets says so
    - Category sheet (features/budget/CategorySheet.tsx): amount, Pro suggestion chips (last period, 3-month average; free users see them locked → Pro), last 6 periods bars with a dashed budget line, group, carry over what's left / overspending too (Pro; free row → Pro), Save, Remove budget
    - Saving rules (features/budget/save.ts): the current period sets it from now on; an ended period changes only itself (the next period keeps its amount); turning rollover on starts it in the shown period
    - Setup (app/budget-setup.tsx): 1 period (payday to payday / calendar month, shows this period), 2 amounts (old limits filled in, bills groups folded under "Show N more", Fill from my last 3 months = Pro, "Left to plan after this"), 3 done; Skip on each step
    - Engine: categoryHistory (last N periods with used and budget); income of a period that has not ended is at least the plan's monthly income, so a salary added today counts before its first payday (found in the walkthrough: Left to plan was hidden for a new user)
    - Shared visuals (features/budget/visuals.tsx): LineIcon + category icons, CategoryTile, PaceChip (icon + words), ProgressRing, PaceBar, StackBar
    - Settings → Money sheet has "Budget period" (payday to payday / calendar month); not a new Settings row, so Settings still fits one small phone screen
    - Walkthrough: sections 2-4 had November 2026 typed in ("Nov 2026", "15 Dec 2026") and failed in December; they now use months relative to today
    - Tests: engine (history, planned income), save rules, screen tests for the tab, sheet and setup (7); walkthrough section 15 (setup, spending on/fast/over, sheet, add, periods, dark); Maestro flow 10-budget and a Budget shot (05b) in the screenshot flow
    - Screens for review: design/budget/b2-screens/ (light and dark)
  - [~] B3 Home Budget card, quick add, alerts, notes (2026-12-20; pre-flight passed, free + Pro preview; waiting for the developer's look)
    - Home Budget card (features/budget/BudgetCard.tsx, card id `budget` after payday; shown once a category has a budget; appended hidden to saved layouts like other new cards): ring with % used, left / over, days and a-day amount, pace chip, the 3 categories closest to their limit, "Open budget ›"
    - Quick add (features/quickadd/QuickCost.tsx + pad.ts): the + sheet opens on "Add a cost": big amount on a number pad (decimal point, 2 decimals, delete), cost / money back, Today / Yesterday, paid from (when there is more than one place), category chips (most used in 90 days, then budgeted) with "AED N left" on budgeted ones; Save closes the sheet and the snackbar says what is left this period, with Undo (5 s). Money back saves income in the cost category ("Groceries refund"), which lowers its spending. The old options stay below under "More ways to add"
    - Alerts (engine budgetAlerts, free): a category at 80% (info) and over its budget (caution), listed on Home and in Alerts for the period, routed to Budget; the phone is notified only on the day it happened, so never twice. Each category's sheet has "Alert me at 80% and when over" (settings.budgetAlertsMuted)
    - Period notes (features/budget/PeriodNote.tsx, free): a note card on the Budget tab per period, saved when the field loses focus; blank deletes
    - Fix found by the tests: QuickAddButton's writes moved into children that render only with plan data, so the button still works outside DataProvider (import entry-point tests)
    - Screens for review: design/budget/b3-screens/ (light and dark)
    - Tests: pad (7), quick add (4: errors, chips + snackbar, Undo, refund yesterday), budget alerts (7), alert route, sheet toggle, notes, Home card (2); walkthrough section 16; Maestro 10-budget adds quick add + Undo + the Home card; screenshot flow adds 05c-quick-add
  - [~] B4 Goals + forecast set-aside, Pro items (2026-12-21; pre-flight passed, free + Pro preview; waiting for the developer's look)
    - Goals screen (app/goals.tsx, features/goals): a card per goal with a ring, "AED 1,000 a month", saved of target and date, Add to goal / Use from goal (sheets; Undo snackbar; 25/50/75/100% milestone words); "Start a goal" tiles: Rent cheque, Car renewal, Summer travel, Eid & Ramadan, School fees, Emergency fund (3 months of bills), Your own; dates suggested (travel 1 Jul, school 1 Sep, rent/car/emergency in 12 months); 2 goals free, Pro unlimited and "where the money sits" (account link)
    - Budget tab: Savings & goals card (what each goal asks this period, % saved, Goals ›; empty: Start a goal) and "Edit groups ›" (Pro badge for free users)
    - Set-aside (engine goalSetAside, plan 5.7): safe to spend takes off the money saved in goals and what they still ask this period; "How this adds up" shows both lines. A goal's ask for a period is fixed at the period start (goalAskInPeriod), so adding money mid-period doesn't shrink Left to plan. The forecast balance itself is unchanged (the money is still in the account)
    - Own groups (Pro, app/budget-groups.tsx): add, rename (save on blur), move up/down, delete (its categories go back to their usual group); free users see the groups and Unlock Pro
    - Budget vs actual (Pro) in Reports and the PDF (engine budgetReport over the budget periods starting in the report range); the free sample report has budgets too
    - Budget history chart (Pro) in Add a chart: budget and spent bars for the last 3/6 periods; free users see the labelled sample
    - Imported transactions fill budgets on their own (they land in their auto-category); nothing extra needed
    - Bug found by the web walkthrough only: the React Compiler read `moving!.goal` while rendering and the Goals screen crashed on web; fixed and noted in the developer's memory
    - Tests: engine (goalAskInPeriod, goalSetAside, payday set-aside, budgetReport, chart build), goals (5), groups (3), screens (goals 6, groups 3, reports budget); walkthrough section 17 (free and Pro paths); Maestro 11-goals
    - Screens for review: design/budget/b4-screens/ (Pro preview run, light and dark)
  - [x] B5 Polish, review, QC, listing; pre-flight, Android run, iPhone simulator run, APK (2026-12-21)
    - Listing: budget section in both descriptions, Pro budget extras, subtitle "Budget, bills and forecast", promotional text, short description, review notes, release notes (all limits pass); support page answers budget, Left to plan and goals; screenshot flow adds 05d-goals
    - Code review (code-reviewer, B1–B4): no blockers. Fixed: Left to plan counted carried-over money as new money (now uses this period's budgets; `budgeted`); a Pro user could not unlink a goal's account; failed saves showed nothing (catch + message in quick add, goal and move sheets, category sheet, setup, groups, goal delete and Undo); a typed period note was lost when the period changed before the field blurred (saved on unmount); future-dated goal money counted as saved; tap areas of the quick-add pills; report says "the current one so far"; setup step 2 re-reads amounts when the period kind changes; removed an unsupported "most people in the UAE" claim
    - Left for later (not bugs, noted for a later milestone): ring/bar fill animation, haptics and the goal milestone pulse (no expo-haptics; a native module needs a new build); safe to spend on Home using the budget (plan 5.4); long-press reorder of categories (plan 6.4); budgetAlerts recomputes flows per day and can date a crossing early when a later occurrence is marked paid; archived categories drop out of past periods and reports; the category sheet's three writes are not one transaction; a free user has no "archive goal" to get under the 2-goal limit (delete works)
    - QC (qc-inspector): pass after one fix: the privacy policy now lists budgets, groups, goals, set-aside amounts, period notes and alert settings (pages republished in docs/). Data safety, privacy label and permissions unchanged
    - Device runs found what the web walkthrough could not: (1) iPhone: the see-through native tab bar covered the + button and the Undo message (a tap on + opened Settings) — both now in a bottom SafeAreaView; (2) the setup's Next sat at the end of a 2-page list on the 320x640 emulator — now a fixed footer (Screen `footer`); (3) setup rows broke names mid-word on small phones — the amount now wraps under the name. Flow fixes: scroll to buttons and the groceries amount, tap Add to goal by id (iPhone reads "Add to School fees"), iPhone row wording, quick-add keys instead of the sheet container; the Home card check left to the walkthrough (Home shows the welcome screen without a plan)
    - Final runs on a091095 (pre-flight passed first): android.yml run 50815078927 PASSED (Pro preview, debug key; APK `moneyplanner-1.0.0-1-android`, expires 2027-01-04; all 11 flows passed, 01 and 06 after emulator drop-outs on retry); ios-simulator.yml run 50815083044 PASSED (reused Expo build ec649077 from run 50802551103; all 11 flows + the screenshot flow incl. 05b budget, 05c quick add, 05d goals). Expo iOS builds used this milestone: 2 (ff38969f, ec649077)
  - [ ] Developer tests the budget on the phone (APK from run 50815078927)

- [x] Pro changes and hardening (2026-12-21, developer request)
  - Free/Pro: one free statement import (then Pro; remembered per phone, used up only by a saved import); goal account link free; "Last period" suggestion free (3-month average stays Pro); four Pro balance-card styles (Midnight, Rose, Desert, Lagoon); the Pro screen lists Budget extras, Charts and reports, Import, Accounts, Card styles
  - Pro check hardened without a server (src/lib/verify.ts): the phone keeps the store's SIGNED purchase and verifies it at each launch — Google Play: RSA-SHA1 over the purchase JSON with the app's licensing key (app.json extra.playLicenseKey, still to add from Play Console), package and product checked, purchaseState 0; Apple: StoreKit 2 JWS (ES256), x5c chain to Apple Root CA - G3 (SHA-256 pinned), Apple's leaf/intermediate markers, validity dates, bundle and product, not revoked. Crypto: @noble/curves + @noble/hashes (audited, MIT, pure JS); RSA via BigInt. The old "1" flag is ignored. Re-checked with the store at start and whenever the app returns to the front (a refund or another account's purchase locks Pro). R8 shrinking/obfuscation is on for release builds (Expo template default). A patched app can still bypass it; only a server stops that
  - Tests: verify (real RSA and ECDSA signatures and a generated 3-certificate chain), Pro provider (forged/edited/unsigned refused, offline keeps a valid proof), free import, Pro styles, last period
  - [ ] Developer: Play Console licensing key into app.json before release
  - Pricing decided (developer, 2026-12-21): Pro as monthly $3.99 (≈ AED 14.99), yearly $29.99 (≈ AED 109.99, "save 37%", the default choice) and lifetime one-time (price to confirm; $59.99 ≈ AED 219.99 suggested, 2 years of yearly). Prices are set in USD in the consoles, which fill in AED; prices live in the store consoles, not the app. To build: subscriptions + lifetime in the purchase code (Google signs no expiry for subscriptions: offline grace of 7 days after the last store check; Apple JWS carries expiresDate), a 3-plan picker on the Pro screen, products and steps in the release guide; optional 7-day yearly trial and launch offer
  - Queued: widgets (expo-widgets, Android + iOS), Pro plans (above), then ads for free users removed by Pro (AdMob; developer creates the account)

## Release bar: beat the competition (developer, 2026-11-22)
Ship only when every row is done. Source: ideas/2026-11-21-similar-modular-finance-forecast.md (competitor complaints).
- [x] No paywall to try it: free core works fully; Pro is one-time (M4) — never block first use.
- [x] Flexible schedules (every N weeks/months, last day, move/skip/change one payment, partial and extra payments).
- [x] Cards with limit/available/usage, 0% instalment plans with editable dates, UAE cheques.
- [x] Works offline, no account, per-profile lock.
- [x] **"Safe to spend until payday"** on Home (the loved Rocket Money "Payday view": what's left after bills until the next salary) — the clearest everyday reason to open the app.
- [x] **"Mark paid" in one tap** from Coming up (bills, card payments, cheques) — users ask for a "Pay bill" button.
- [x] **Never lose data**: automatic local backup (last 7 days, rotated) plus a monthly "save a backup file" reminder; restore from the automatic copies in Settings.
- [x] **Quarterly and yearly reports** (spec §13, Pro; free users see a labelled sample report) with PDF export — no competitor offers company-style personal reports.
- [x] **Bill reminders** for every upcoming bill, instalment and cheque, with a lead time (default 1 day before, 09:00), per item on/off — the most loved thing in 5-star reviews (ideas/2026-11-22-what-users-love-finance.md: 39 hits; TimelyBills' whole base).
- [x] **Faster entry**: recent-item chips and last-used category on the add forms, "repeat this" templates — under 10 seconds per item (55 "fast/easy" hits; widget praise is really about speed).
- [x] **Optional monthly limit per category** with "spent vs left" on Month (≈29 mentions/wishes) — optional, no envelope or zero-based rules.
- [x] **Opening and closing balance per month** on Month (small, asked for by Wallet/EveryDollar users).
- [x] Daily allowance ("about AED x a day") — already in the payday card.
- Later (v1.1 / after launch): month calendar grid; Android home-screen widget (needs native code; few mentions).
- [ ] First use in under 60 seconds to a useful forecast (time the wizard in the walkthrough).
- [ ] UX audit of every screen from the walkthrough screenshots (light + dark, one-handed reach, empty states, wording, tap targets, numbers readable at a glance) — fix every major item.
- [ ] Statement import with good OCR (M3) — competitors' OCR is "garbage" and paywalled; ours must read totals correctly and be free to try.
- [ ] Accessibility pass (VoiceOver/TalkBack labels, large text, contrast) and store-quality QC (M4).

## Launch plan (developer, 2026-11-22)
- Start the Google Play **closed test** (12+ testers, 14 days) right after milestone 2 passes on the phones; keep building M3 (import) and M4 (Pro purchase) and ship them to testers as updates; apply for production after 14 days.
- [ ] Developer: Play developer account ON HOLD (personal accounts show the full legal name; developer is checking options); collect 12+ testers' Gmail addresses.
- [~] Release kit: [x] store listing, [x] icon, [x] feature graphic, [x] privacy/support text; [ ] phone screenshots, privacy + support pages from a small PUBLIC repo (GitHub Pages; the code repo stays private), Data safety / content rating / financial features answers, signed AAB.

## Decisions
- Bundle ID `com.shefoo.moneyplanner`, read from `com.<Shefoo>.moneyplanner` (IDs are lowercase, no `<>`); needs the developer's confirmation, because it's permanent after the first upload.
- The developer chose the full scope (OCR in v1) over the research's recommended forward-planner-first option; OCR is milestone 3, so milestones 1-2 ship a usable app first.
- Money is stored in integer fils; the forecast engine is pure TypeScript, tested without React or storage.
- Free core limits: 10 recurring items, 2 debts, 2 cheques, 2 imports a month. Pro is a one-time purchase.
- Debt-to-income defaults: 40% caution, 50% high (the UAE Central Bank's limit, to be verified before release).

- Cloud sessions: Expo CLI needs `EXPO_OFFLINE=1` (Expo's servers are blocked); versions come from the installed SDK.
- Routes live in `src/app/` (SDK 58 template), not `app/` as the spec's task table says.

- Redesign: Bold cards + Glass fintech, light and dark with an Appearance setting; profiles on one phone, one database per profile (the first keeps moneyplanner.db, so no data migration); no money accounts; no version bump (1.0.0 isn't released yet).

- Reports are Pro only (developer's choice); a sample report with demo numbers shows free users what they get.

## Open findings
- Privacy policy URL (`src/features/settings/links.ts`) is filled at release; the repo is now public (`shefoo0/financial-tracker`), so GitHub Pages can host the pages (milestone 4).
- Module switches are hidden until each module ships: add it to `AVAILABLE_MODULES` in `src/data/modules.ts`.
- Needs a real-device check: native tabs, date picker, SQLite, backup/restore/CSV share sheets, discard-changes prompt, keyboard and safe areas, month swipe.
- Month view expands occurrences twice (minor performance; fine for now).
