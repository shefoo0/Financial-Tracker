# Budgeting and refinement: research and plan (for review)

Status: **approved by the developer on 2026-12-20, with the recommended answer to every question in section 11. B0 (look) is in `design/budget/`.**
Second version (20 Dec 2026). It replaces the first draft on the `claude/budget-plan` branch, which was written
before accounts, credit cards, Move money and the Pro purchase existed.

Data comes from `scripts/store-lookup.mjs` (App Store and Google Play, US and UAE, December 2026): the ratings
and about 400 recent reviews (5-star, and 1–3-star) of YNAB, EveryDollar, Monarch, Copilot, Fleur, Buddy,
Weekly, Envy, Cashew, Wallet, Money Manager and Money+.

---

## 1. The apps people rate highest

| App | Rating (ratings) | Price | What it is |
| --- | --- | --- | --- |
| Monarch | iOS 4.9 (123,798) | ~$99/yr, bank sync | Category budgets, flexible budget, net worth |
| YNAB | iOS 4.8 (62,525) | ~$100/yr | Zero-based: "give every dollar a job" |
| Copilot | iOS 4.8 (31,373) | subscription | Bank sync, rules, very polished design |
| Fleur | iOS 4.8 (13,438); Android 4.9 | one-time / subscription | Calm, pretty budget and bills |
| Weekly: Budget Planner & Bills | iOS 4.8 (3,912) | subscription | **Paycheck to paycheck, "safe to spend"** |
| Envy (envelopes) | iOS 4.8 (847) | **one-time** | Very simple envelopes |
| EveryDollar | iOS 4.7 (84,330); Android 4.2 | free manual, $17/mo | Zero-based monthly plan |
| Buddy | iOS 4.7 (9,726) | free manual, sub for sync | Simple, cute, shared |
| Goodbudget | iOS 4.6 (13,604) | free 20 envelopes | Envelopes, shared with a partner |
| Cashew | Android 4.8 (29,100), 500k+ | free, one-time Pro | Manual budgets, no ads |
| Money Manager (Realbyte) | Android 4.6 (471,859), 10M+ | free with ads, paid | Expense log + budgets |
| Wallet | Android 4.6 (390,498), 10M+ | subscription | Accounts, budgets, bank sync |
| Money+ (cute) | Android 4.8 ae (130,804) | free, Pro | Cute, fast entry |

The UAE lists are the same names with small counts (Money Manager 4.8 with 3,357, Spending Tracker 4.7, Wallet 4.5,
Monefy 4.7, Spendee 4.6). **No app is built around a UAE salary, payday, rent cheques, card instalments and AED**,
and the best-rated ones charge a subscription. This is still the gap.

## 2. What people love (5-star reviews)

1. **A plan for every dirham.** YNAB: "life changing", "saving becoming a game", "no surprises at the end of the month".
2. **Budget by paycheck, not by calendar month.** Weekly: "the only app that works for weekly paychecks", "I just want
   to know how much I have to spend", "helps me see my whole month at a glance and what I actually have". Envy: "meets
   my needs as a biweekly paid person".
3. **Simple, not overwhelming.** Envy: "lots of bells and whistles … made things more complicated. The simplicity is
   exactly what I needed", "downloaded 10 budgeting apps, deleted them all because they were over complicated".
4. **Beautiful and calm.** Fleur: "super calm … without feeling overwhelmed", "beautiful and no notes". Copilot:
   "extremely well designed (I'm a UI/UX engineer), intuitive and polished". Cashew: "the user interface is amazing".
5. **Fast manual entry, no bank link.** Buddy: "super easy to add an expense while I'm out", EveryDollar: "I love the
   manual entry and calculator". Buddy free users: "great even without premium".
6. **One-time price, no ads, nothing essential locked.** Envy: "buy an app's functionality for life, no subscription,
   no ads". Money+: "upgraded version is only a nice-to-have that doesn't lock essentials".
7. **Seeing where the money goes.** Monarch: "the graphics are extremely helpful", Wallet: "I understand my expense
   structure", "very useful with multiple cards or accounts".
8. **Couples on the same page** (YNAB, Weekly, Monarch). Wanted, but needs sharing, which we don't do (section 8).

Requests seen more than once: **sinking funds / envelopes for bills and savings** (Wallet, EveryDollar), **a budget
widget** (Wallet), **notes on a month** (EveryDollar), "safe to spend" always visible (Weekly).

## 3. What people hate (1–3-star reviews)

1. **Paywalls on the basics.** Cashew: "forcing me to pay to add more budgets", Money Manager: "more than 3 recurring
   transactions is paywalled", Fleur/Monarch: "paid before I could try it", Weekly: "billed for a year after a free
   week". → The free budget must be complete.
2. **Redesigns that add taps or hurt reading.** YNAB: "now takes multiple steps to do the same thing", "dumbed down".
   Envy: "made it cutesy instead of utilitarian … fonts hard to read". → Pretty, but numbers first; no extra taps.
3. **Too complex to set up.** YNAB: "so difficult and confusing", Monarch: "tried for hours", "a million questions".
4. **Forced "close the month".** EveryDollar: "PLEASE make an option to turn off close month", "annoying to scroll
   sideways to see my numbers".
5. **Budget dates not matching payday.** EveryDollar: "paycheck planning dates are not connected to the budget dates".
   Wallet: "constantly pushes a 30-day rolling period … most people want a simple monthly tracker". → Let people
   choose: payday or calendar month.
6. **Sinking funds confusing.** EveryDollar: "setting one up, tracking what's in it … confusing".
7. **No category groups** (Fleur: "I should be able to make a Housing group"), can't delete or rename things (Envy,
   Cashew), can't record refunds (Money+).
8. **Data lost or app won't open after an update** (Buddy, Wallet, Money+, Weekly). → Migrations with tests, backups.
9. **Slow, laggy animations.** Cashew: "option to remove animations, it lags a lot". → Short motion, respect
   Reduce Motion, no blocking animations.
10. **Can't see the real balance next to the budget.** Fleur: "I need to see my actual balance as well".

## 4. What Money Planner already has (Dec 2026)

- Balance across **accounts and credit cards** (card purchases are spending; card payments show as "Paid to cards";
  Move money between accounts doesn't count as spending), a 12-month forecast from recurring items, debts, cheques
  and instalments, **safe to spend until payday**.
- **Monthly limit per cost category** (Month tab, `src/engine/limits.ts`, schema v3 `monthlyLimit`).
- Import that auto-categorises (Pro), reports and PDF (Pro), Edit Home with cards, alerts, profiles, lock, backups.
- The Pro one-time purchase (`/pro`, expo-iap), with "Unlock Pro" buttons everywhere.

So the forecast is our strength (most budget apps lack it). The **budget** is thin: one fixed limit per category, no
plan for the period, no pace, no rollover, no goals, and it lives in a small "Limits" section of Month.

## 5. The idea: "your payday plan"

Salary arrives → bills are already known (recurring items, loan and card instalments, cheques) → the rest gets a job
(spending categories and savings goals) → the app shows how fast you're spending until the next payday.

### 5.1 Budget period
- Default: **payday to the day before the next payday**, from the payday already in Settings. Option: calendar month.
- Past periods stay viewable and editable. **No "close the month" step**; a period simply ends.

### 5.2 What counts as spending (fits the account and card model)
- Spending = cost items on any account **or card**, on the purchase date (a card purchase uses the budget the day
  you buy, not when the card is paid).
- **Not** spending: Move money, payments to cards (already counted at purchase), the opening balance. This avoids
  double counting.
- Loan and card **instalments** and cheques are bills in the Debt and Bills groups (known in advance).
- A **refund** (income in a cost category, or a negative amount) reduces that category's spending.
- Imported transactions (Pro) land in their auto-category, so budgets fill in without extra work.

### 5.3 The Budget screen
- Top: **Income this period − Bills already planned − Budgets − Goals = Left to plan.**
  Left to plan at zero is a friendly target ("every dirham has a job"), never required.
- Then **category groups** (Bills & essentials, Everyday, Savings & goals, Debt), each with its total and its
  categories: budget, spent, left, and a bar with a pace mark.
- Bills fill themselves from the forecast (rent, DEWA, school fees, instalments), so people only set the flexible
  categories (groceries, dining, shopping, fuel).

### 5.4 Pace
- Overall and per category: "AED 640 left for 9 days · about AED 71 a day".
- Chip: **On track**, **Spending fast** (ahead of the days passed), **Over**. Colour plus words and an icon, never
  colour alone.
- Safe to spend on Home uses the budget when one exists.

### 5.5 Quick setup (under a minute)
- Existing monthly limits become the first budgets (no data lost).
- Budgets repeat each period until changed (no copying needed).
- "Fill from my last 3 months" (average, rounded to AED 50) and "Same as last period": suggestions shown on each
  category, one tap to accept.

### 5.6 Rollover, per category
- Off (default) / carry what's left / carry what's left and the overspend. Shown on the row as "+AED 120 from last
  period".

### 5.7 Savings goals (sinking funds), UAE-flavoured
- Name, target, date → monthly amount worked out ("AED 1,250 a month until 1 Sep").
- Ready-made: school fees term, annual rent cheque, car registration and insurance, summer travel, Eid and Ramadan,
  emergency fund (3 months of bills, worked out from the plan). Optional link to the account the money sits in.
- Goal money counts as **set aside** in the forecast, so safe to spend doesn't treat it as free.
- "Add to goal" and "Use from goal" are two plain buttons (the EveryDollar sinking-fund complaint).

### 5.8 Home, alerts, notes
- **Budget card** on Home (added and edited in Edit Home, like the others).
- Alerts on the phone only: a category at 80% and over 100%, on/off per category.
- **Notes on a period** ("Eid this month, gifts higher").

---

## 6. Look and feel (the main part of this plan)

The goal: the best-looking budget in the store **and** the fastest to use. The reviews say both matter, and that
"cute but hard to read" (Envy) and "pretty redesign with more taps" (YNAB) both lose users.

### 6.1 Rules for every new screen
1. **Glanceable in 2 seconds**: one big number per screen (Left this period), everything else smaller.
2. **Numbers first**: tabular figures so amounts line up, no amount ever cut off ("AED 12,4…"), large readable sizes.
3. **Same meaning, same colour everywhere**: emerald = on track, amber = spending fast, pink-red = over; theme tokens
   `positive`, `warning`, `negative`, never new colours. Each also has words and an icon.
4. **No more taps than today**: adding a cost stays at 3 taps; every budget edit is on the screen where you see it.
5. **Built on the current design** ("Bold cards + Glass fintech", `design/redesign-2026`): glass cards over the
   aurora background, emerald hero gradient for the main button, the same radii and spacing. Light and dark are
   both designed, not one converted from the other.

### 6.2 Budget tab, top card (the hero)
- A **ring** for the period: the filled arc is what's spent, a small tick on the ring marks today (how much of the
  period has passed). If the arc is behind the tick, you're fine; if it passes it, the ring turns amber.
- Inside the ring: **AED 2,340 left**, under it "9 days · ~AED 260 a day".
- Under the ring, the pace chip and the period ("25 Nov – 24 Dec", tap to see past periods, swipe left/right).
- Dark mode: the ring has the soft emerald glow the balance chart already uses.

### 6.3 "Left to plan" strip
- One **stacked bar**: Bills | Budgets | Goals | Unplanned, in four calm shades with a legend underneath.
- "AED 1,200 left to plan" with a small "Plan it" button that scrolls to the first category without a budget.
  At zero: a check mark and "Every dirham has a job".

### 6.4 Category rows
- Left: the category's coloured icon tile. Middle: name, and "AED 420 left of 1,200". Right: the pace chip (only when
  amber or red, to keep the list calm).
- Under it, a **thin progress bar** with a small pace tick. Overspend continues past the end in pink-red with a
  striped pattern, so it's clear even without colour.
- Groups are collapsible cards with their total and a mini bar; tap a group header to fold it.
- Tap a row → the category sheet. Long-press → reorder.

### 6.5 Category sheet
- Big amount at the top with the number pad (the same one as Add), suggestion chips under it: "Last period
  AED 1,180", "3-month average AED 1,150", "Same as now".
- A **mini bar chart of the last 6 periods** (spent vs budget) so you can see if the amount is realistic.
- Rollover switch, alert switch, and the list of this period's items in that category.

### 6.6 Goals
- Each goal is a card with a **progress ring**, the target date, and "AED 1,250 a month" in large text.
- Ready-made goals have their own icon (school, key, car, plane, crescent, shield).
- Small, quick celebration at 25 / 50 / 75 / 100% (a short ring pulse and a light haptic, nothing if Reduce Motion
  is on).
- Empty state: the six ready-made goals as tappable tiles, so setting one is a single tap plus a number.

### 6.7 Home Budget card
- Compact version of the hero ring on the left, "AED 2,340 left · 9 days" on the right, and the **3 categories
  closest to their limit** as small bars. Tap → Budget tab.

### 6.8 Quick add, refined
- The + opens the amount pad first; category chips show the most used ones with a tiny "AED 380 left" under each,
  so you see the budget before saving.
- After saving: a snackbar "Groceries · AED 380 left" with **Undo** (instead of nothing, or a dialog).
- Decimal point always available on the pad (the Money+ complaint), refunds with a −/+ switch.

### 6.9 First-time setup (Budget tab, empty)
- One friendly card: "Plan your money until payday", 3 dots for 3 steps: **period → amounts (suggested) → done**.
- Takes under a minute; every step has "Skip". No forced setup on app start.

### 6.10 Motion, feel and accessibility
- Bars and rings fill once when the screen opens (about 250 ms), never block a tap, and stay still with Reduce
  Motion on (as PinPad already does). Light haptic on save and on goal milestones.
- Screen readers: every row reads as one sentence ("Groceries, 420 dirhams left of 1,200, on track").
- The contrast test (`src/constants/__tests__/contrast.test.ts`) is extended to every new colour pair in both themes.
- Text sizes up to 130% without cut-off amounts; 44-point touch targets; layouts ready for Arabic right-to-left
  later (no left/right hard-coding).

### 6.11 How the look is approved
- **B0, before any code**: HTML mock-ups of the Budget tab, category sheet, goals, Home card and quick add, in
  light and dark, drawn with the real theme tokens and rendered to PNG (`scripts/render-graphic.mjs`), like
  `design/redesign-2026`. You review and pick; nothing is built until you're happy.
- Each milestone ends with the web walkthrough screenshots of every new screen in both themes for your review, and the
  final iPhone simulator run adds real-device screenshots.

---

## 7. Free and Pro

Following your rule: *the free app stays good and working; convenience features that make life easier are Pro.*
The reviews agree: paywalled basic budgets are a top reason for 1-star reviews (Cashew, Money Manager).

| Free (a complete budget) | Pro (the same one-time unlock) |
| --- | --- |
| Payday or calendar-month period | **Fill from my last 3 months** and other one-tap suggestions |
| Budget on every category, the 4 groups | Own groups (add, rename, reorder) |
| Left to plan, pace, ring, Home card | **Rollover** per category |
| 80% / 100% alerts, period notes | **Unlimited goals** (free: 2), goal linked to an account |
| 2 savings goals, set aside in the forecast | Budget vs actual in Reports and PDF |
| Quick add with Undo, budget left on chips | "Budget history" chart in the Add a chart gallery |
| Past periods viewable and editable | Imported transactions fill budgets automatically (import is already Pro) |

Free users see Pro items with a small lock and "Unlock Pro" opens `/pro`, as everywhere else.

## 8. What we won't do

- No bank sync, no cloud, no sharing server (privacy, cost, and bank-sync breakage is a top complaint).
  Couples can still share through a backup file.
- No subscription, no ads, no forced month close, no long setup.

## 9. Technical outline

- **Schema v7** (append-only migration in `src/data/sqlite/schema.ts`, with upgrade tests; data kept):
  - `category_groups` (id, name, sort); `categories.group_id`, `categories.rollover` (`off`|`leftover`|`all`).
  - `budgets` (category_id, period_start, amount): a row only when a period differs; otherwise the category's
    default amount, which starts as the old `monthlyLimit`.
  - `goals` (id, name, kind, target, due_date, account_id null, archived) and `goal_moves` (goal_id, date, amount).
  - `period_notes` (period_start, text). Setting `budget_period` (`payday`|`month`).
  - Memory repository and **backup format v4** (older backups still restore), CSV unchanged.
- **Engine** `src/engine/budget.ts` (pure, integer fils): period dates from payday (25th, 31st, February); planned
  bills from the forecast; spending per category with the account/card rules of 5.2; rollover chain; pace; goal
  monthly amount; goal set-aside in `forecast.ts` and `payday.ts`. `limits.ts` becomes a thin wrapper, then goes.
- **Screens**: Budget tab, category sheet, goals list and sheet, setup card, Home Budget card, quick-add changes;
  shared `ProgressRing` and `PaceBar` components.
- **Tests**: unit tests for every engine rule (card purchase vs card payment, transfer excluded, refunds, payday
  edge dates, rollover chains, overspend), migration v6→v7, backup v3→v4, screen tests, Maestro flows ("set a
  budget", "add a cost and see pace", "create a goal"), walkthrough sections for each screen in both themes.
  `node scripts/preflight.mjs apps/moneyplanner` (and `--pro-preview`) passes before every GitHub run.

## 10. Milestones

| # | Work | Done when |
| --- | --- | --- |
| B0 | Look: HTML mock-ups of all new screens, light and dark | **You approve the look** |
| B1 | Schema v7, backup v4, budget engine, unit tests | Engine and migration tests pass; old limits kept |
| B2 | Budget tab: hero ring, Left to plan, groups, rows, category sheet, setup card, rollover | Walkthrough screenshots reviewed by you |
| B3 | Home Budget card, quick add (chips with left, Undo, decimal, refunds), alerts, notes | Pre-flight passes, screenshots reviewed |
| B4 | Goals + forecast set-aside, Pro items (suggestions, groups, reports, chart), sample for free users | Pre-flight passes (free and Pro preview) |
| B5 | Polish, review, QC, store listing text and screenshots | Android run, then iPhone simulator run, then an APK for your phone |

Each step is logged in `PROGRESS.md` as it finishes, so work can resume after a break.

## 11. Questions for you

1. **Period**: payday to payday by default with calendar month as an option (recommended), or calendar month first?
2. **Where**: a new **Budget** tab between Month and Plan (recommended; 5 tabs), or replace the "Limits" section
   inside Month only?
3. **Free/Pro split** in section 7: OK? In particular rollover and "fill from last 3 months" as Pro, and 2 free goals.
4. **Goals in the forecast**: count goal money as set aside, lowering safe to spend (recommended)?
5. **Look first**: start with B0 mock-ups for your approval (recommended), or go straight to building?
6. Anything from sections 2–3 you want added or dropped?
