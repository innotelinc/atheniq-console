# atheniq-console — working notes

The course and mobile API console. Production is **https://console.atheniq.institute**.
The institution's own console (admissions, roster, catalog authoring) is a different
application at `registrar.atheniq.institute`; do not confuse the two, and do not
add mobile routes to it.

## Before you commit

- `git status` first. Untracked route files have shipped to production before: the
  console answered `/api/mobile/v1/{coach,analytics,premium,premium/sync}` for hours
  while those files were untracked and absent from `main`, so a redeploy from `main`
  would have deleted four working screens. Fixed in `f142771`; the habit is the fix.
- Commit the **whole** `mobile/` tree, tracked and untracked. CI typechecks a fresh
  clone, and one untracked imported file fails the whole iOS build
  (`Cannot find module '@/lib/premium'`).
- No AI attribution in commit messages. Owner identity only. The `ips` repo runs a
  secret-scanning pre-commit hook; do not rotate a secret into a file to "fix" it.

## Release: iOS TestFlight

`.github/workflows/ios-testflight.yml`, `workflow_dispatch`, ~25 minutes.

- `app.json` holds the release: `version` (marketing) and `ios.buildNumber`.
- The workflow stamps `buildNumber` with the workflow's **run counter**, which is a
  per-workflow count, not a global one — builds 3 and 4 went out while `app.json`
  said 6. It now takes `max(run counter, declared buildNumber)`, so the number you
  write down is the number Apple receives. Bump `app.json` on every upload anyway;
  App Store Connect refuses a duplicate.
- Secrets: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY` (repo secrets). The key
  is a Team key with App Manager rights; revoke and replace it in App Store Connect →
  Users and Access → Integrations if it is ever pasted anywhere.
- The build must be assigned to an internal group in App Store Connect before testers
  see it; uploading is not distributing.

## Palette

The console wears the Institution's palette — paper `#f7f3ea`, ink `#12181f`, one
ultramarine signal `#1e3fa8`, brass `#8f6a24`, serif display — the same tokens as
`atheniq.institute` (`/assets/styles.css`). Everything lives in `app/globals.css`;
console names (`--canvas`, `--surface`, `--brand`) are aliases onto it, so there is
one theme, not two. Do not add a `prefers-color-scheme` block: the site has one
appearance.

`node scripts/contrast-check.mjs` measures the 23 pairs the stylesheet actually
combines and fails under 4.5:1 (small text) / 3:1 (large text, rules). It runs in
`.github/workflows/design-tokens.yml` on every push and pull request. This exists
because a token can keep its name and change role: `brandSoft` was mint *text* in
the dark theme and became a pale lavender *tint* in the paper one, leaving course
codes at about 1.2:1 with nothing failing. When you add a rule that pairs two
tokens, add the pair to the script.

## Tests that exist

- `npm run typecheck`
- `npm run test:mobile-api` — the app's contract against a running console
  (`MOBILE_API`, `STAFF_EMAIL`/`STAFF_PASSWORD` for the paid path).
- `node scripts/contrast-check.mjs`
- CI: `mobile-api.yml` (install, typecheck, build, start, contract) and
  `design-tokens.yml`, both on push to `main` and on pull requests.

## Credentials, by name only

Never print values. Bootstrap staff comes from `AUTH_EMAIL` / `AUTH_PASSWORD` /
`AUTH_NAME` / `AUTH_TITLE` on first boot and is stored as a scrypt hash; extra staff
are created in `/staff` with a password typed there, so the only copy is whatever was
typed. `registrar.atheniq.institute` authenticates with `REGISTRAR_EMAIL` /
`REGISTRAR_PASSWORD` (`REGISTRAR_PASSWORD_HASH` preferred) from the deployment's
environment, not from this repo. `console.atheniq.institute/sign-in` authenticates
through Authentik (`auth.innotel.us`, client `classroom`).

## Staff roles

`lib/staff-policy.ts`: `registrar` and `publisher`, and that is all. There is no
admin role and no admissions role in this application; admissions is a form on the
public site worked from the institution console.
