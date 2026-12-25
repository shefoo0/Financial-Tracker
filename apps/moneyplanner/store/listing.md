# Money Planner: store listing

Notes for the lead (not part of the store text):

- Status 2026-11-24: the Pro one-time purchase is built (milestone 4, T14: Google Play Billing and StoreKit through the free expo-iap library; product `com.shefoo.moneyplanner.pro`). Create that product in Play Console (managed product, one-time) and App Store Connect (non-consumable) before testers can buy it; until then the Pro screen says Pro isn't on sale yet.
- The descriptions, Data safety, privacy label and privacy policy already cover the purchase (it goes straight to the store; no other server).
- Contact: the support address (chosen by the developer, public on purpose) is in privacy-policy.md and support.md. Privacy policy URL for the consoles: https://shefoo0.github.io/Financial-Tracker/privacy/moneyplanner/ (terms: .../terms/moneyplanner/, support: .../support/moneyplanner/) (live once GitHub Pages is on: Settings → Pages → main, /docs).
- Pro check (2026-12-21): the phone verifies the store's signed purchase (Google Play RSA signature with the app's licensing key; Apple StoreKit 2 JWS chained to Apple Root CA - G3) and keeps that proof, not a flag. **Before release, put the Play Console licensing public key (Monetize > Licensing; public, not a secret) in app.json `expo.extra.playLicenseKey`, or Pro cannot unlock in Android store builds.** Pro-preview test builds are unaffected.
- Status 2026-12-21: budgeting (B1–B4: payday budget, Budget tab, Home card, quick add, alerts, notes, goals; Pro budget extras) added to both descriptions, the subtitle, promotional text, short description, review notes and release notes. No new data or permissions: Data safety and the privacy label are unchanged.
- Features in the text that are still open on the PROGRESS.md release bar (bill reminders with lead time, faster entry with recent chips, optional category limits, import): remove any that are not built when you submit.
- Not claimed anywhere: bank connection, advice, loans, a Pro price (set in the store consoles).
- Pro plans (P5, 2026-12-21): monthly `com.shefoo.moneyplanner.pro.monthly` ($3.99 ≈ AED 14.99) and yearly `com.shefoo.moneyplanner.pro.yearly` ($29.99 ≈ AED 109.99, 3-day free trial) auto-renewing subscriptions in one group, plus lifetime `com.shefoo.moneyplanner.pro` ($59.99 ≈ AED 219.99, one-time). The descriptions name the plans but no prices. Subscriptions need a Terms of Use link: the app's Pro screen opens Apple's standard EULA on iPhone; in App Store Connect leave the standard EULA selected and add its link (https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) to the App Store description or the EULA field before submitting.

## App Store name

Money Planner

## App Store subtitle

Budget, bills and forecast

## App Store keywords

budget,bills,planner,forecast,cash flow,expense,tracker,due,reminder,AED,loan,cheque,offline,savings

## App Store promotional text

A payday budget and a forecast of your money. Bills, salary, loans, cards and cheques in one place. No account and no bank link. Your data is kept on your phone.

## App Store description

Money Planner shows where your money will be in the coming weeks and months, so a bill or a cheque never surprises you.

Add your salary, rent, loans and other bills once. Money Planner builds a forecast from them: a daily view for the next 60 days and a monthly view for the next 24 months, with your lowest balance and the date it happens.

HOME
- Balance today and the forecast line
- Safe to spend until payday, and about how much a day
- Coming up: the next bills, instalments, cheques and salary, with a one-tap Paid button
- Alerts in the app when the forecast drops below zero or below the buffer you choose

PLAN YOUR MONEY
- Recurring income and costs: monthly (a day or the last day), weekly, every 2 weeks, every N weeks or months, yearly
- Skip one payment, move it, change its amount or mark it paid, without touching the rest
- A month calendar with your bills and payday
- Categories you can rename

BUDGET FROM PAYDAY TO PAYDAY
- A budget for each category, payday to payday or by calendar month
- Bars show what is left and if you are on track for today
- Left to plan: income minus bills, budgets and goals
- Add a cost in two taps and see what is left in its budget, with Undo
- Alerts at 80% and when a category goes over, and a note for each period
- Savings goals (school fees, the rent cheque, Eid, an emergency fund) with the amount to set aside each month

ACCOUNTS AND CARDS
- Your balance is the total of your bank and cash accounts; tap it to see each one
- Card purchases count as spending when you make them and add to what you owe; the bank pays the card on its due date, and the payment is not counted twice
- Move money between your own accounts without it counting as spending or income

DEBTS, CARDS AND CHEQUES
- Loans with payment day and end date
- Credit cards with limit, balance and available credit, and a repayment plan the forecast follows
- Instalment and buy-now-pay-later plans with editable payment dates
- Post-dated cheques, including a helper for a series such as rent
- Partial and extra payments
- Debt-to-income percentage and the debt-free date

REMINDERS
- Notifications on your phone for upcoming bills, instalments and cheques, and for forecast alerts
- You choose the lead time, and switch them on or off
- Notifications are created on the device; nothing is sent from a server

PRIVATE BY DESIGN
- No account and no sign-up
- No bank link: you type items in, or import a statement file
- Works offline
- Your data is kept on your phone, not on our servers
- A PIN lock for each profile, with fingerprint or Face ID if your phone has it
- Profiles for a partner or a shared household, each with its own data and lock
- Automatic local backups of the last 7 days, and a backup file you can save wherever you choose
- Export your data to a spreadsheet (CSV)

MONEY PLANNER PRO
Planning, forecast, budgets, 2 savings goals, debts, cheques, alerts, profiles, lock and backups are free. Get Pro monthly, yearly (3 days free) or once for life:
- Charts on Home, and quarterly and yearly reports: income, spending, saved, savings rate, cash flow, debts and key figures compared with earlier periods, with a PDF you can share
- Statement import from CSV, Excel, OFX, PDF, photos and shared text (your first import is free). Reading happens on your phone and the files never leave it
- Several bank and cash accounts, the account of each item and a default account, and statements imported straight into an account or onto a card
- Budget extras: suggestions from 3 months, carry-over, your own groups, unlimited goals, budget vs actual and a budget history chart
- Home-screen widgets: safe to spend, budget and coming up
- Eight more app colours

Made with the UAE in mind: AED by default, cheques, card instalments and monthly salary. Money Planner is a tracking tool and does not give financial advice. It is not a bank, does not lend money and does not hold your money.

## Google Play title

Money Planner: Bills Forecast

## Google Play short description

Payday budget and a forecast of your money. Bills, cheques, loans and goals.

## Google Play full description

Money Planner shows where your money will be in the coming weeks and months, so a bill, a card payment or a cheque never surprises you. Easy to set up, simple to keep up to date.

Add your salary, rent, loans and other bills once. Money Planner builds a cash flow forecast from them: daily for the next 60 days and monthly for the next 24 months, with your lowest balance and the date it happens.

HOME
• Balance today and the forecast line
• Safe to spend until payday, and about how much a day
• Coming up: the next bills, instalments, cheques and salary, with a one-tap Paid button
• In-app alerts when the forecast drops below zero or below the buffer you set

PLAN YOUR MONEY
• Recurring income and costs: monthly (a chosen day or the last day), weekly, every 2 weeks, every N weeks or months, yearly
• Skip one payment, move it, change its amount or mark it paid, without changing the rest
• A month calendar with your bills and payday
• Categories you can rename

BUDGET FROM PAYDAY TO PAYDAY
• A budget for each category, payday to payday or by calendar month
• Bars show what is left and if you are on track for today
• Left to plan: income minus bills, budgets and goals
• Add a cost in two taps and see what is left in its budget, with Undo
• Alerts at 80% and when a category goes over, and a note for each period
• Savings goals (school fees, the rent cheque, Eid, an emergency fund) with the amount to set aside each month

ACCOUNTS AND CARDS
• Your balance is the total of your bank and cash accounts; tap it to see each one
• Card purchases count as spending when you make them and add to what you owe; the bank pays the card on its due date, and the payment is not counted twice
• Move money between your own accounts without it counting as spending or income

DEBTS, CARDS AND CHEQUES
• Loans with payment day and end date
• Credit cards with limit, balance and available credit, and a repayment plan that drives the forecast
• Instalment and buy-now-pay-later plans with editable payment dates
• Post-dated cheques, with a helper for a series such as rent
• Partial and extra payments
• Debt-to-income percentage and the debt-free date

BILL REMINDERS
• Notifications for upcoming bills, instalments and cheques, and for forecast alerts
• Choose the lead time and switch each one on or off
• Created on your phone, with no server involved

PRIVATE BY DESIGN
• No account, no sign-up
• No bank link: add items yourself or import a statement file
• Works offline
• No bank login
• Your data is kept on your phone, not on our servers
• A PIN lock for each profile, with fingerprint or face unlock if your phone supports it
• Profiles for a partner or a shared household, each with its own data and lock
• Automatic local backups of the last 7 days, and a backup file you can save wherever you like
• Export to a spreadsheet (CSV)

MONEY PLANNER PRO
The planner is free to use: forecast, budgets, 2 savings goals, debts, cheques, alerts, profiles, lock and backups. Pro is monthly, yearly (3 days free) or paid once for life.
• Charts on Home, and quarterly and yearly reports: income, spending, saved, savings rate, cash flow, debts and key figures compared with earlier periods, with a shareable PDF
• Statement import from CSV, Excel, OFX, PDF, photos and shared text, read on your phone (first import free). The files never leave it
• Several bank and cash accounts, the account of each item and a default account, and statements imported straight into an account or onto a card
• Budget extras: suggestions from 3 months, carry-over, your own groups, unlimited goals, budget vs actual and a budget history chart
• Home-screen widgets: safe to spend, budget and coming up
• Eight more app colours

Built with the UAE in mind: AED by default, post-dated cheques, card instalments and a monthly salary.

Money Planner is a tracking tool. It does not give financial advice, is not a bank, does not lend money and does not hold your money.

## Category

- App Store primary category: Finance. Secondary: Productivity.
- Google Play: App, category Finance. Tags: Budgeting, Personal finance (pick from the console list).

## App Store age rating

Apple's current questionnaire (2025 version), all answers No or None:
- In-app controls (parental controls, age assurance): No
- Capabilities: unrestricted web access No; user-generated content No; messaging or chat No; advertising No
- Medical or wellness: No
- Violence (cartoon or realistic, graphic): None; sexual content or nudity: None; profanity or crude humour: None
- Horror or fear themes: None; alcohol, tobacco or drug references: None
- Simulated gambling: None; contests: None; real-money gambling: No
- Result: **4+**. Pro and the purchase are not age-gated; no loot boxes.

## Google Play content rating (IARC)

Category: All other app types (not a game). Answers: violence No, sexual content No, profanity No, controlled substances No, gambling and simulated gambling No, user-generated content or user interaction No, shares user location No, digital purchases Yes (Pro subscriptions and a one-time lifetime unlock), web browsing or social features No. Expected result: **IARC 3+ / Everyone** (ESRB Everyone, PEGI 3, USK 0). Target audience: 18 and over (a finance app, not for children); not a Designed for Families app.

## App Store privacy label

**Data Not Collected.** The app has no account, no analytics, no ads, no crash reporting and makes no network calls of its own. Data stays on the device. The Pro purchase is made by the App Store itself (StoreKit, through expo-iap, which has no server of its own); the app only asks StoreKit whether Pro is owned.

## Google Play Data safety

Checked in the code on 2026-11-23: a search for fetch, XMLHttpRequest, WebSocket and http(s) URLs in `src/` found no network calls in the app (the one `fetch` is in `files.web.ts`, the web build's reader for a file the user picked in the browser; it is not in the phone app). Libraries used: expo-sqlite, expo-secure-store, expo-notifications (local only), expo-local-authentication, expo-sharing, expo-document-picker, expo-image-picker (camera and photo picker), expo-print, expo-file-system, expo-text-extractor (on-device text recognition: Google ML Kit on Android, Apple Vision on iOS), expo-pdf-text-extract and react-native-pdf-thumbnail (PDF text and pages, on the device). The ML Kit text model comes with Google Play services on the phone; the app makes no request of its own, but ML Kit does (see below). Android's own app backup (allowBackup) is on, so the user's Google account can hold a copy of the app's data; the privacy policy says so.

- **These answers are for the version with ads (AdMob, 2026-12-24). The first closed-test build, 1.0.0 (1), has no ads: for that one leave out the ad rows and answer Ads: No.** Google's list for AdMob: https://developers.google.com/admob/android/privacy/play-data-disclosure. Re-read it when filling in the form.
- Google's ML Kit (reads photos on Android) sends Google technical usage data, and Google says the app must declare it (https://developers.google.com/ml-kit/android-data-disclosure). Re-read that page when filling in the form. 
- Does your app collect or share any of the required user data types? **Yes, collected and shared** (the types below; money data is neither).
- Is all of the user data collected by your app encrypted in transit? **Yes** (ML Kit uses HTTPS).
- Do you provide a way for users to request that their data is deleted? **No** (the ML Kit data is not linked to a person we could look up). In the app, a profile and all its data can be deleted in Manage profiles, and uninstalling removes everything.
- **Collected and shared, by AdMob** (purposes: Advertising or marketing; Analytics; Fraud prevention, security and compliance): Location → Approximate location (from the IP address); App activity → App interactions (ads seen and tapped); App info and performance → Diagnostics; Device or other IDs (advertising ID). Not ephemeral; required.
- **Collected, not shared, by ML Kit:** App info and performance → Diagnostics; Device or other IDs (ML Kit's per-installation identifier). Purpose: Analytics. Not processed ephemerally; required (the user has no switch for it).
- Data types, each marked **Not collected / Not shared**: precise location, personal info, financial info, health and fitness, messages, photos and videos, audio, files and docs, calendar, contacts, other app activity, web browsing, crash logs and other app performance data.
- Why "financial info" is not collected: the amounts, bills and balances the user types are kept only in a database on the phone and are never sent to the developer or anyone else. Google's definition of "collect" is transmitting data off the device.
- What the app does on the device (for the privacy policy, not Data safety fields): notifications are scheduled locally; the PIN is stored as a salted hash in the phone's secure storage; fingerprint and face unlock are handled by the operating system and the app only receives yes or no; the user may share a backup, CSV or PDF file through the system share sheet, which is the user's own action; imported statement files and photos are read on the device.
- Pro purchase (checked 2026-11-24): made through Google Play Billing (expo-iap 6.4.2, MIT, no server of its own, no API key, none of its optional paid services set up). The app asks Google Play whether Pro is owned and keeps the store's signed purchase in the phone's secure storage, checking its signature on the phone at each launch; nothing is sent to the developer, so purchase history is **not collected** by the app (Google Play handles it under its own policy). Permission added by Play Billing: `com.android.vending.BILLING`.

## Google Play declarations

- **Financial features declaration:** "Other" (the form has no budgeting option; checked 2026-12-24), described as: "Personal budgeting and bill tracking. Users type in their own income and bills. The app doesn't lend, hold or move money, connect to banks or give financial advice." None of the loan, banking, payment, trading, insurance or advice options.
- **App access (Sign-in details):** Yes, restricted (it counts in-app purchases and biometrics). No username or password. Reviewers unlock Pro free with a code: Settings > Money Planner Pro > Have a code? (`src/lib/reviewCode.ts`, Android only; the code itself is only in Play Console, never in this public repository).
- **Ads:** Yes, the app contains ads (free version, Google AdMob). The first closed-test build, 1.0.0 (1), has none: answer No until the build with ads is uploaded.
- **Advertising ID:** Yes, used for advertising or marketing, analytics, and fraud prevention (the permission com.google.android.gms.permission.AD_ID comes with Google's ad library).
- **Permissions:** POST_NOTIFICATIONS (reminders and alerts, asked in context after an explanation), RECEIVE_BOOT_COMPLETED (so scheduled reminders survive a restart), USE_BIOMETRIC and USE_FINGERPRINT (optional unlock), CAMERA (only when the user chooses to photograph a statement or receipt to import; asked at that moment), com.android.vending.BILLING (Pro subscriptions and the lifetime purchase through Google Play). No SMS, contacts, location or storage permissions. Photos and files are picked with the system picker.
- **Government app / health / news declarations:** No.

## Accessibility features

Claim only what works across common tasks (verify on a device during the closed test before ticking in App Store Connect):
- Larger text: yes (dynamic text sizes in all screens).
- Dark interface: yes (light, dark or follow the phone, in Settings).
- VoiceOver / TalkBack: yes, buttons and controls have labels. Re-check on a device before ticking the VoiceOver label.
- Sufficient contrast: yes for text and key numbers in light and dark (a test checks every text and status colour is at least 4.5:1); verify on device.
- Differentiate without colour: yes, income and spending also carry plus and minus signs and words; alerts have icons and text.
- Voice Control: not claimed until tested on a device.
- Reduced motion: the opening animation, the slide between tabs, filling bars and the shake on a wrong PIN are all skipped when Reduce Motion is on. Claim after a device check.

## App review notes (both stores)

No login or account: everything works offline on the device. Pro is sold three ways: auto-renewing subscriptions com.shefoo.moneyplanner.pro.monthly and com.shefoo.moneyplanner.pro.yearly (one subscription group; yearly has a 3-day free trial), and the non-consumable lifetime purchase com.shefoo.moneyplanner.pro. The Pro screen shows each plan's price and renewal terms, with Restore, Terms of Use and Privacy links. Open it from any "Unlock Pro" button (for example Home → a chart's Unlock Pro, or Plan → Import statements); the Pro screen has the buy button and "Restore purchase". Pro unlocks charts and reports, statement import, more bank accounts and budget extras (suggestions, carry-over, own groups, more than 2 goals, budget vs actual, budget history chart) and the eight other app colours; the first statement import, budgets and everything else are free. The app is a personal tracking tool: it does not lend money, move money, connect to banks or give financial advice.
- Captions, audio descriptions: not applicable (no video or audio).

## Release notes

Closed test update, 1.0.0 (2):
- Fixed: a card payment could be counted twice, and money back or an overpayment on a card was lost.
- Fixed: instalment plans already running, loan balances and refunds now add up everywhere.
- Changing or deleting a transfer now updates both accounts.
- Reminders no longer repeat when you open the app again.
- Amounts can be typed with a comma or Arabic digits.
- Import: "Not a card payment" when a bill was mistaken for one.
- The 1-year balance is much faster.

First closed test, version 1.0.0:
- Set up in three steps.
- Forecast for 60 days and 24 months, safe to spend until payday.
- Payday budget with pace, quick add with Undo, alerts and savings goals.
- Bills, loans, cards, instalments and cheques.
- Bank and cash accounts, card purchases, moving money.
- Reminders, PIN lock, profiles, backups and CSV export.
- Charts, reports, import, accounts and budget extras are Pro: monthly, yearly or lifetime, with Restore.
Tell us what is slow or confusing.
