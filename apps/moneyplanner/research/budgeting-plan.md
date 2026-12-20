# Budgeting: research and plan (for review)

Status: **draft for the developer's review. No app code changes until approved.**
Data from `scripts/store-lookup.mjs` (App Store and Google Play, US and UAE), December 2026.

## 1. The apps people rate highest

| App | Store, rating (ratings) | Price | Method |
| --- | --- | --- | --- |
| Monarch | iOS 4.9 (123,798) | about $99/yr, bank sync | Category budgets, flexible budget, net worth |
| YNAB | iOS 4.8 (62,525); Android 4.6, 1M+ | about $100/yr | Zero-based: "give every dollar a job" |
| Copilot | iOS 4.8 (31,373) | subscription | Bank sync, rules, weekly review |
| EveryDollar | iOS 4.7 (84,330) | free manual, $17/mo bank link | Zero-based monthly plan |
| Fleur | iOS 4.8 (13,438) | subscription, no trial | Calm, pretty budget |
| Goodbudget | iOS 4.6 (13,604) | free 20 envelopes, paid more | Envelopes, shared with a partner |
| Buddy | iOS 4.7 (9,726) | free manual, $10/mo bank link | Simple, cute, shared |
| Cashew | Android 4.8 (29,098), 500k+ | free, one-time Pro | Manual budgets, no ads |
| Money Manager (Realbyte) | Android 4.6 (471,859), 10M+ | free with ads, paid | Expense log + budgets |
| PocketGuard | Android 4.3 | subscription | "In my pocket" pace |

UAE results are almost the same list, plus Budge (AED in-app prices) and Beyond Budget.
**None of them is built for UAE salaries, payday, cheques, card instalments and AED**, and the best-rated ones charge a subscription.

## 2. What people love (5-star reviews)

1. **A plan for every dirham** (YNAB, EveryDollar, Goodbudget): "life changing", "saving became a game", "first time I know where my money goes".
2. **Fast manual entry, no bank link** (Buddy, EveryDollar free, Cashew): "takes seconds", "I like that I enter it myself, I notice what I spend".
3. **Rollover / carry over** of what's left in a category (EveryDollar, Cashew).
4. **A pace check**: "am I on track this week?" (PocketGuard, Copilot weekly review).
5. **Saving for big yearly costs** in small monthly amounts (sinking funds; YNAB, EveryDollar).
6. **Calm, pretty, colourful look** (Fleur, Buddy).
7. **No ads, one-time price, privacy** (Cashew).
8. **Couples on the same page** (Goodbudget, Monarch, YNAB).

## 3. What people hate (1–3-star reviews)

1. **Subscriptions and paywalls before trying** (Monarch, YNAB, Fleur, Buddy, EveryDollar). Paywalled extra budgets (Cashew).
2. **Bank sync breaks**: duplicates, wrong signs, missing days (Monarch, Copilot, PocketGuard, YNAB, EveryDollar).
3. **Data lost** after an update or restore (Buddy, Goodbudget, PocketGuard, Money Manager).
4. **Forced "close the month"** and locked past months (EveryDollar).
5. **Budget month doesn't match payday** ("I'm paid on the 25th", EveryDollar), and paycheck dates not linked to the budget.
6. **Too complex** / learning curve (YNAB: "just use Excel"); too many setup questions (Monarch).
7. **Redesigns that add taps** (YNAB, EveryDollar).
8. **No category groups** (YNAB, Fleur); envelope maths errors (Goodbudget); can't delete things (Cashew).
9. **Ads**, even for paying users (Money Manager).
10. **No view of past and future months** side by side (Copilot).

Requests seen more than once: notes on a month, a widget, PDF export, "safe to spend today", future projection.

## 4. What Money Planner already has

Monthly limits on cost categories (Month screen, `src/engine/limits.ts`), safe to spend until payday, a 12-month forecast from recurring items, debts, cheques and instalments, one-time items per month, alerts, profiles (one database each), reports and PDF (Pro), Edit Home with ✎ on every card, backups.
So the forecast part (what most budget apps lack) is done; the **budget** part is thin: one fixed limit per category, no plan for the month, no pace, no rollover, no goals.

## 5. Proposed design: "Budget"

One idea: **your payday plan**. Salary arrives → bills are already known (recurring items, debts, cheques) → the rest gets a job (spending categories and savings goals) → the app shows the pace until the next payday.

### 5.1 Budget period follows payday
- Default: from payday to the day before the next payday (uses the payday already in Settings). Option: calendar month.
- Salary on a weekend/holiday: use the payday date as set (no guessing).
- Past periods stay editable. **No "close month" step**; a period simply ends.

### 5.2 The plan screen (new "Budget" tab or section)
- Top: **Income this period** − **Bills already planned** (recurring, debt payments, cheques, instalments due in the period) = **Left to plan**.
- Then **category budgets**, each with a row: budget, spent, left, and a thin bar with a pace mark.
- **Left to plan** turns green at zero ("every dirham has a job") — shown as a friendly target, not required. Simple users can ignore it.
- Bills categories are filled automatically from what the forecast already knows (rent, DEWA, school fees), so the user only sets the flexible ones (groceries, dining, shopping, fuel).

### 5.3 Category groups
- Four default groups: **Bills & essentials**, **Everyday spending**, **Savings & goals**, **Debt**. Rename, reorder, collapse; move a category by editing it.
- Group totals on the plan screen.

### 5.4 Quick setup (under a minute)
- "Fill from my last 3 months" (average spend per category, rounded to AED 50), "Same as last period", or type amounts.
- The existing monthly limits become the starting budgets (no user data lost).

### 5.5 Rollover, per category
- Off (default) / carry leftover / carry leftover and overspending. Shown on the row as "+AED 120 from last period".

### 5.6 Pace
- Per category and overall: "AED 640 left for 9 days · about AED 71 a day".
- Status chip: **On track**, **Ahead of pace** (spending faster than the days passing), **Over**. Colours: emerald / amber / red (no purple).
- Safe-to-spend on Home uses the budget when one exists.

### 5.7 Savings goals (sinking funds), UAE-flavoured
- Name, target, date → monthly amount worked out ("AED 1,250 a month until 1 Sep").
- Suggested goals: school fees term, annual rent cheque, car registration and insurance, summer travel, Eid and Ramadan, emergency fund (3 months of bills, worked out from the plan).
- Goals appear in the forecast as money set aside, so safe-to-spend doesn't count it as free.

### 5.8 Home, alerts, notes
- **Budget card** on Home (✎ like the others): overall left, pace chip, top 3 categories closest to their budget. Added through Edit Home.
- Local alerts: a category at 80% and over 100% (on/off in the same sheet). No network.
- **Notes on a period** ("Eid this month, gifts higher").
- Budget vs actual in Reports (Pro), and a "Budget history" chart in the Add a chart gallery.

### 5.9 Faster spending entry (refinement)
- "+" → amount keypad first, category as big recent chips, today's date, Save: 3 taps.
- Undo snackbar after delete instead of a confirm dialog for single items.

### 5.10 Other refinement already on the list
- Fix: the "+" button overlaps "Unlock Pro" on the Savings rate sample.
- Fix: savings-rate sample data drops below −50%.

## 6. Free and Pro (proposal)

Free keeps the full budget, since paywalled budgets are a top complaint and the free budget is our best answer to $100-a-year apps:
- **Free:** payday period, all category budgets, groups, pace, rollover, Home card, alerts, notes, 2 savings goals.
- **Pro (the same one-time unlock):** unlimited goals, budget vs actual in Reports and PDF, Budget history chart.

## 7. What we won't do

- No bank sync, accounts, cloud or sharing server (privacy, cost, and the #2 complaint). Couples can share a profile through a backup file, as now.
- No subscription, no ads.
- No forced month close, no locked months.
- No long setup: budgets start from the existing plan.

## 8. Technical outline

- **Schema v6** (migration with tests, data kept):
  - `category_groups` (id, name, sort); `categories.group_id`, `categories.rollover` (`off`|`leftover`|`all`).
  - `budgets` (category_id, period_start, amount) — one row per category per period; missing rows fall back to the category's default (the old `monthlyLimit`).
  - `goals` (id, name, target, due_date, saved, archived).
  - `period_notes` (period_start, text).
  - Setting `budget_period` (`payday`|`month`).
- **Engine** (`src/engine/budget.ts`, pure, integer fils): period dates from payday; planned bills from the forecast; spent per category; rollover chain; pace; goal monthly amount. Replaces `limits.ts` (kept as a thin wrapper until screens move).
- **Screens:** Budget (plan) screen, category budget sheet, goals list and sheet, Home Budget card, quick-add sheet.
- **Tests:** unit tests for every engine rule (payday on the 25th/31st, February, rollover chains, overspend), migration v5→v6, Maestro flows for "set a budget", "add an expense and see pace", "create a goal", walkthrough screenshots. `node scripts/preflight.mjs apps/moneyplanner` passes before any GitHub run.

## 9. Milestones

| # | Work | Done when |
| --- | --- | --- |
| B1 | Schema v6 + budget engine + unit tests | Engine tests pass, migration keeps old limits |
| B2 | Budget screen, category sheet, groups, quick setup, rollover | Web walkthrough screenshots reviewed by you |
| B3 | Pace on Home, Budget card, alerts, notes, quick add | Pre-flight passes |
| B4 | Goals + forecast set-aside, Pro reports/chart, polish fixes | Pre-flight passes, then one Android and one iPhone run |

One GitHub run per platform at the end of B4 (unlimited minutes now, but the rule "test properly first" stays).

## 10. Questions for you

1. **Budget period:** payday to payday by default (recommended), or calendar month?
2. **"Left to plan" (every dirham a job):** show it always (recommended, as a friendly target), or only in an "advanced" switch?
3. **Free/Pro split** in section 6: OK, or keep more for Pro?
4. **Where:** a new 5th tab "Budget" (recommended), or inside the Month tab?
5. **Goals in the forecast:** count goal money as set aside, lowering safe-to-spend (recommended)?
6. Anything from section 3 you want to add or drop?
