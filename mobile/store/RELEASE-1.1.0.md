# AthenIQ app 1.1.0 — release notes and submission sheet

`app.json`: version `1.1.0`, iOS build `8`, Android `versionCode 8`.
`store/submission.json`: version `1.1.0`, with the `whatsNew` copy below.
Bundle id / package: `institute.atheniq.app`. App Store app `6835960485`,
team `BH7WW2BR39`.

## What's New (paste into App Store Connect and Play Console)

AthenIQ 1.1 brings the Institute into the app: an Institute tab with the intake
that is open and its deadlines, all four programs and their fees, how the
Institute works, and credential verification. AthenIQ Plus is now available -
keep the whole library offline, ask the AI study coach about the lesson in front
of you, see your pace and the modules that need another pass, and have
certificate requests reviewed first. The app stays free for browsing, lessons,
progress and certificates, and Restore Purchases is on the subscription screen.

## What is in the build

- Catalog, enrollment, lessons, progress, credits and certificates.
- Offline reading: one course on the free tier, the whole library with Plus.
- **AthenIQ Plus** (`institute.atheniq.plus.monthly` / `.yearly`), one
  subscription group, entitlement `plus`, paywall with title, length, price,
  renewal terms, Terms, Privacy and Restore Purchases.
- AI study coach and study analytics, both server-gated by the `plus` entitlement.
- Institute tab reading `https://atheniq.institute/api/v1/institute`
  (`EXPO_PUBLIC_SITE_URL` overrides it).
- Registrar queue priority for Plus members: queue order only, never a shortcut
  in the award itself.

## Build and submit

```bash
npx eas-cli build  --platform ios     --profile production
npx eas-cli build  --platform android --profile production
npx eas-cli submit --platform ios     --profile production
npx eas-cli submit --platform android --profile production
```

The repository's own release order, which hangs screenshots and the build off
the draft version, is in `README.md` ("Release order"):

1. Actions → **iOS TestFlight** — archives, signs and uploads the `.ipa`.
2. Actions → **App Store draft submission** — creates `1.1.0` from
   `store/submission.json` and attaches the newest processed build.
3. Actions → **App Store screenshots** — captures and uploads the 6.9-inch set.
4. In App Store Connect: answer the age rating, then **Submit for review**.

Local dry run of the metadata step, which sends nothing:

```bash
node scripts/asc-submission.mjs
```

## Still manual, and not proven by this release

- A sandbox purchase, restore, renewal, cancellation and refund on a device.
- The App Store and Play products themselves, the subscription group and the
  RevenueCat offering.
- Screenshots (needs a simulator) and the review submission.
- Apple signing credentials (`ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY`)
  and the Expo token (`EXPO_TOKEN`), which live outside this repository.
- The edge must exempt `^/api/internal/revenuecat/webhook$` and `^/api/mobile/`
  on `console.atheniq.institute`, or the app cannot sign in. Check with
  `npm run probe:edge` at the repository root.
