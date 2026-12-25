# Money Planner releases

## 1.0.0 (versionCode 3), closed test update

New: Search, Add again and Your week (design agreed 2026-12-25). Listing: both descriptions and the release notes changed (store/listing.md); store forms: no change (nothing new is collected, no new permission).

## 1.0.0 (versionCode 2), closed test update

Fixes from the full review of 2026-12-25 (see the release notes in store/listing.md). Store forms and listing text: no change.

## 1.0.0 (versionCode 1), Google Play closed test

| Step | Status |
| --- | --- |
| Store requirements | targetSdk 36 (Google Play minimum 36), checked by the build |
| Privacy, terms and support pages | Live 2026-12-24, with the ads text |
| Play Console set-up (11 forms, store listing, pictures) | Done by the developer 2026-12-24 |
| European consent form | Run 51665625366 (ee101eb): 3 of 3 flows passed |
| Test build | Run 51660238465 (ee101eb): 11 of 11 flows passed |
| Signed release, sample ads (`real_ads=false`) | Run 51669034698 (main, ee101eb): 11 of 11 flows passed; artifact `moneyplanner-1.0.0-1-android`, kept until 2027-01-07 |
| Upload to the closed testing track | Uploaded and sent for review by the developer (told 2026-12-25); waiting for Google |
| 12 or more testers for 14 days in a row | Not started: write the start date here |
| Pro products and the Play licence key | After the first upload |
| Production access, then a release with `real_ads=true` | After the closed test |

Notes
- Backup only: run 51641480936 (911b554) is the signed build without ads. It has the same versionCode, so only one of the two can be uploaded.
- Every later upload needs a higher versionCode: `node scripts/bump-version.mjs apps/moneyplanner build`.
- iPhone: no ads yet; last simulator run was before the ads work.
