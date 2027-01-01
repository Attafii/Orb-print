# Public Orbprint release and operator procedure

Orbprint remains free, with no account or automatic GitHub edits. Public visitors can use both galleries, generate and download their artwork, and embed both formats. Only public Glass PNG **publishing** invokes the Cloudflare managed Turnstile widget. Existing protected previews do not require Turnstile. The previously generated `release/` snapshot stays unchanged until a reviewed replacement is intentionally promoted.

## Build and environment

- Node 24, `npm ci`, `npm test`. Verify shader distribution/attribution scope, and build the exact audited source using `buildRelease(output, {glass:true, publicGlass:true})` into an empty directory, or set `ENABLE_AUTHORIZED_SHADER=true ORB_PUBLIC_GLASS=true` for `npm run build`. Inspect the artifact manifest and verify all hashes; do not deploy the source tree or the existing protected build.
- Dedicated permanent Orbprint Neon PostgreSQL branch, exact confirmed origin `https://orbprint.vercel.app`. Protected testing uses a separate exact allowed hostname and a separate database/role. Do not expose the old protected stage or import its test rows.
- Provision a managed Turnstile widget scoped to the exact public hostname; no pre-clearance. Conditionally load it **only** after the visitor chooses to publish. Dashboard supplies `ORB_TURNSTILE_SITE_KEY` (public) and `ORB_TURNSTILE_SECRET_KEY` (server-only, encrypted Vercel setting). Do not put secrets or snapshots of secrets in code, client build, chat, command args or logs. Dummy keys never unlock the public app.
- Deploy artifact with `ORB_PUBLIC_GLASS=true`, `ENABLE_AUTHORIZED_SHADER=true`, `ORB_VISUAL_ONLY=false`, `ORB_PROTECTED_PREVIEW=false`, `ORB_PUBLIC_ORIGIN=https://orbprint.vercel.app`, `ORB_VERCEL_TRUST=true` on actual Vercel only, encrypted `DATABASE_URL` for the dedicated runtime role and secret `ORB_RATE_SECRET`. For preflight keep `ORB_PUBLIC_GLASS_UPLOADS=false`; set it to `true` only once the dedicated widget, migration, and signed-out flow are ready. Revert that flag and redeploy to stop publishing while continuing to serve the app and existing SVG/PNG links.
- Host/platform rules must preserve the exact Vercel-verified client address; no public alternate origin, no deployment bypass credential, no raw IP/body/challenge logging. Siteverify uses a fixed endpoint, exact hostname/action checks, a short timeout, no redirect or optional `remoteip`, and an atomic database fingerprint claim. Image bytes are validated only after challenge and reservation. The challenge checks the action, not the artwork's origin, rights or GitHub identity.
- Approved limits: up to 3 accepted uploads per address per hour / 20 global per day, 200 distinct PNGs / 100 MiB total, 6/40 verified processing attempts and 12/80 Siteverify calls (bounded pre-verification calls), 120 read cache misses per address/hour / 2,000 global/day. Switches may reduce quotas. Track 429, availability and storage; no plan upgrade or changes to other projects.

## Database migration and exact grants

Apply `db/schema.sql` first if the base schema is absent. Apply `db/public-upload.sql` as the same schema owner only after staging rehearsal. The public migration is additive and idempotent: it does not alter stored artwork on application, replace existing quota functions, or change protected-preview behavior. It adds separate verification budgets, token claims, digest bans, and a trigger preserving the existing `accept_image` signature. Test staging using a distinct restricted runtime role.

Grant the permanent runtime role **only** the following new permissions, in addition to existing schema usage, column SELECT on artwork, and the three existing function executions:

```sql
GRANT EXECUTE ON FUNCTION orbprint.reserve_challenge_attempt(text,bigint,bigint,integer,integer) TO orbprint_runtime_prod;
GRANT EXECUTE ON FUNCTION orbprint.claim_publish_attempt(text,text,bigint,bigint,integer,integer) TO orbprint_runtime_prod;
```

Do not grant any table write or SELECT on new tables, EXECUTE on the takedown/trigger functions, or owner membership. Verify `PUBLIC` is denied. Apply equivalent grants with the exact restricted staging role only for protected public-mode rehearsal. Use a different role/password from production. Rate rows and token fingerprint rows are pruned on activity; if no activity occurs, run owner-only periodic pruning of expired challenge claims and obsolete buckets. Don't retain raw provider tokens or address inputs.

## Verification and cutover

1. On protected hosting, rehearse all migrations and grants and verify write kill-switch behavior preserves reads; use a distinct test widget/allowed hostname, not production credentials in staging. Preview uses auth externally or app preview credential, but serving behavior must also be validated signed-out on the promoted public URL.
2. Test real browser rendering, keyboard controls, download with no widget call, explicit confirmation to publish, a real managed widget success, direct SVG and PNG as a signed-out visitor, Markdown copy, cache headers, and a rendered signed-out GitHub README from an authorized test repo. Do not claim experimental animated SVG plays on GitHub without testing. Mocked checks do not establish live widget or GitHub compatibility.
3. Verify rejection of missing/expired challenges, duplicate fingerprint, wrong host/action, foreign origin, excess attempts, disabled writes, unsupported PNG, and outage. Exercise operator removal on a synthetic published image, exact-byte reupload rejection and post-cache 404. Verify production owner/runtime separation, no test or owner credentials, and legal/attribution/abuse contact.
4. Keep Vercel protection on the existing protected release. Promote the separately verified public artifact only with owner-approved final scope; signed-out checks and alias confirmation are required. Hosting is free noncommercial beta; evaluate platform terms before monetization. Roll back to the protected artifact and restore project protection, or redeploy with writes paused, if needed.

## Repeatable local browser regression

The optional `scripts/verify-public-browser.mjs` drives a fresh headless Chrome profile against the built release and an in-memory PostgreSQL instance. Install pinned QA-only `@electric-sql/pglite@0.3.15` and `playwright-core@1.58.2` into a disposable directory (do not change application dependencies), set `ORBPRINT_QA_DIR` to that directory, `ORBPRINT_CHROME` to the Chrome binary, and optionally `ORBPRINT_PUBLIC_ARTIFACT` to the reviewed artifact directory. From the source root run `node scripts/verify-public-browser.mjs`. The widget and network verification are mocked, external requests blocked, and no live data, accounts, or services touched.

## Digest takedown (owner only)

Review requests sent to **hi@attafii.dev** and record authorization privately. Extract exactly the 64 lowercase hex digest from a canonical `/glass/<digest>.png` URL for this deployment. Never upload a report or evidence to Orbprint. In a private operator shell load the separate Neon migration-owner connection and verified expected host/role via `ORBPRINT_OPERATOR_DATABASE_URL`, `ORBPRINT_OPERATOR_EXPECTED_HOST`, and `ORBPRINT_OPERATOR_EXPECTED_ROLE`. Do not use the runtime credential or expose an administrative HTTP route.

```text
node scripts/takedown.mjs <digest> --check
node scripts/takedown.mjs <digest> --confirm <same-digest>
```

The second command irreversibly removes current artwork and retains its digest on the denylist; do not run it until the particular removal is authorized. The database operation is atomic with publish and blocks exact-content reupload after refreezing/re-encoding. It does not detect modified pixels. Confirm stored=false and blocked=true, purge the exact public path with the host's cache tooling when available, and verify 404 after the origin/CDN cache expires. Orbprint sets a five-minute HTTP cache for public PNGs; caches outside the project, GitHub's image proxy and downloaded copies cannot be guaranteed removed. Don't promise revocation. For systemic abuse set the independent upload kill switch without taking down existing embeds.

References: [Turnstile server validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), [Turnstile CSP](https://developers.cloudflare.com/turnstile/reference/content-security-policy/), [Vercel request headers](https://vercel.com/docs/headers/request-headers).
