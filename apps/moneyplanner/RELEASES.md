# Money Planner releases

## 1.0.0 (versionCode 7), Google Play closed test: the first upload

Amounts no longer show in Android's recent apps view (asked by the developer 2026-12-30). Android 13 and newer still allow screenshots; Android 12 and older block them inside the app. A field being typed in stays above the keyboard on every screen, sheet and dialog (reported by the developer 2026-12-30: Android 15 and newer no longer make room for it; new free package `react-native-keyboard-controller`, MIT); the emulator run now measures it. Holds all of versionCode 6. Listing: release notes only; privacy page and store forms: no change.

Signed release, sample ads: run 52836812640 (889e933), 12 of 12 flows and 4 of 4 keyboard checks passed; artifact `moneyplanner-1.0.0-7-android`, kept until 2027-01-14.

Nothing was uploaded to Google Play before this version (told by the developer 2026-12-30), so versionCodes 1 to 6 are skipped. Upload: waiting for the developer. Write the date of the closed test's 14 days here once 12 testers have joined.

## 1.0.0 (versionCode 6), closed test update

Fixes from the first whole-app audit (app-auditor, 2026-12-29), each with a test: a card payment made in another month than its bill is counted once (worked out from the data each time, so payments saved by earlier versions are right too); a payment between two due days asks which one it is for; a card's statement agrees with what the app counts as paid and with a card just added; a purchase matched from an SMS is not added again by the monthly statement; balances typed today stay right when a bill, cheque or imported item is matched, changed or deleted; ticks taken off on the review stay off. An import and the balances it moves are saved together. Holds all of versionCode 5. Listing: release notes only; privacy page: one line on matched rows; store forms: no change.

Signed release, sample ads: run 52618730130 (42224fb), 12 of 12 flows passed; artifact `moneyplanner-1.0.0-6-android`, kept until 2027-01-12. Upload: waiting for the developer.

## 1.0.0 (versionCode 5), closed test update

Statement rows are matched with the user's records and can be changed later; a card's page shows its statements (design approved by the developer 2026-12-29). Database v10 (new table; older data and backups read as before). Holds all of versionCode 4. Listing: release notes only; store forms: no change (nothing new is collected, no new permission).

Signed release, sample ads: run 52496869609 (79283cb), 12 of 12 flows passed; artifact `moneyplanner-1.0.0-5-android`, kept until 2027-01-12. Held back for the audit; not needed if versionCode 6 is uploaded.

## 1.0.0 (versionCode 4), closed test update

Cheques and debt payments in Spending by category (Home) and in Month's summary (asked by the developer 2026-12-29). Card payments: the account they were paid from can be chosen and changed; a card statement asks whether older purchases are still to pay. "Paid" on any payment asks which account it came from when there are several. Database v9 (new account columns; older data reads as before). Listing: release notes only; store forms: no change.

Signed release, sample ads: run 52489236215 (a47c4f4), 12 of 12 flows passed; artifact `moneyplanner-1.0.0-4-android`, kept until 2027-01-12. Not needed if versionCode 5 is uploaded.

## 1.0.0 (versionCode 3), closed test update

New: Search, Add again and Your week (design agreed 2026-12-25). Listing: both descriptions and the release notes changed (store/listing.md); store forms: no change (nothing new is collected, no new permission).

Signed release, sample ads: run 51884245301 (4fd4846), 12 of 12 flows passed without a retry; artifact `moneyplanner-1.0.0-3-android`, kept until 2027-01-09. It holds all of versionCode 2. Upload: waiting for the developer.

## 1.0.0 (versionCode 2), closed test update

Fixes from the full review of 2026-12-25 (see the release notes in store/listing.md). Store forms and listing text: no change.

Test build run 51853892520 and signed release run 51857870322 (a3ba64d): 11 of 11 flows passed, some after emulator drop-outs; artifact `moneyplanner-1.0.0-2-android`, kept until 2027-01-08. Not needed if versionCode 3 is uploaded.

## 1.0.0 (versionCode 1), Google Play closed test

| Step | Status |
| --- | --- |
| Store requirements | targetSdk 36 (Google Play minimum 36), checked by the build |
| Privacy, terms and support pages | Live 2026-12-24, with the ads text |
| Play Console set-up (11 forms, store listing, pictures) | Done by the developer 2026-12-24 |
| European consent form | Run 51665625366 (ee101eb): 3 of 3 flows passed |
| Test build | Run 51660238465 (ee101eb): 11 of 11 flows passed |
| Signed release, sample ads (`real_ads=false`) | Run 51669034698 (main, ee101eb): 11 of 11 flows passed; artifact `moneyplanner-1.0.0-1-android`, kept until 2027-01-07 |
| Upload to the closed testing track | Never uploaded (corrected by the developer 2026-12-30); versionCode 7 is the first upload |
| 12 or more testers for 14 days in a row | Not started: write the start date here |
| Pro products and the Play licence key | After the first upload |
| Production access, then a release with `real_ads=true` | After the closed test |

Notes
- Backup only: run 51641480936 (911b554) is the signed build without ads. It has the same versionCode, so only one of the two can be uploaded.
- Every later upload needs a higher versionCode: `node scripts/bump-version.mjs apps/moneyplanner build`.
- iPhone: no ads yet; last simulator run was before the ads work.
