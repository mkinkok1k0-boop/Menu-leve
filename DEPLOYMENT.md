# Deployment runbook — Menu Leve

Status as of 2026-10-28: **deployment prepared and verified locally; nothing is published.**
The remaining blocker is an account action only you can perform (Cloudflare login, and a
Supabase project if you want cloud accounts). No code blocker remains.

Locally verified at the time of writing:

- `npm run preflight` — passes (9 files, 0.29 MiB, `_headers` syntax, build freshness).
- `npm run verify:deploy` — 28/28 HTTP checks against the exact `web-dist/` artifact.
- `npm run test:dist` — 7/7 browser tests against that same artifact (not the dev server).

## What the build actually needs

| Requirement | Reality |
| --- | --- |
| Runtime | None on the host. `web-dist/` is static HTML/CSS/JS (9 files, ~0.29 MiB). |
| Server routes | None. The app is a single page plus `menu-preview.html`; navigation is in-memory, so no SPA rewrite rule is needed. |
| Build-time env | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, optional `VITE_SUBSCRIPTION_DRAFT_PRICE`. These are compiled into the bundle, so they must be present **when building**, not at runtime. |
| Database/auth | Supabase (Postgres + Auth + RLS). Optional: without it the site runs in local-draft mode. |
| Background jobs | None in the web app. `delete-account` and `create-checkout` are Supabase Edge Functions (Deno) deployed separately. |
| Persistence | Supabase only. No local files are used for customer data. |

The anonymous/publishable Supabase key is designed to be public; row-level security is the
access boundary. Never put a `service_role` key in `VITE_*` variables.

## Hosting decision: Cloudflare Pages (free)

Checked against official documentation on 2026-10-28:

| Provider | Free static hosting | Why it was or was not chosen |
| --- | --- | --- |
| **Cloudflare Pages** | Static asset requests are **free and unlimited** on both free and paid plans; 500 builds/month; 20,000 files; 25 MiB per file. | **Chosen.** No sleep for static sites, no bandwidth meter on static assets, commercial use is not prohibited by the self-serve free plan. |
| Vercel Hobby | 100 GB transfer, 1M requests. | Hobby is explicitly **non-commercial personal use only** — unsuitable for a business. |
| Netlify Free | 300 credits/month (≈15 GB bandwidth or ≈20 production deploys at published credit rates). | Workable but easy to exhaust; credit model is less predictable. |
| GitHub Pages | Public repositories on the free plan. | Would require publishing the source repository, which is not authorised. |

Sources:

- https://developers.cloudflare.com/pages/platform/limits/
- https://developers.cloudflare.com/pages/functions/pricing/ (static assets free and unlimited)
- https://vercel.com/docs/plans/hobby (Hobby is non-commercial)
- https://www.netlify.com/pricing/
- https://supabase.com/pricing (free plan quotas and pausing)

### Free-tier caveats you must not forget

- **Supabase Free pauses a project after one week without activity.** The database/auth stops
  until you unpause it in the dashboard. Fine for a pilot, not for "always on" customer promises.
  Free plan: 2 active projects, 500 MB database, 5 GB egress, 50,000 MAU, 500,000 Edge Function
  invocations, no automatic backups.
- Cloudflare Pages allows 500 builds per month and one concurrent build.
- Neither service is "unlimited" or "permanently free". Terms and quotas change; re-read them
  before selling access.
- Payments remain disabled in the app (`create-checkout` returns HTTP 503). Hosting does not
  change that, and no real payment may be collected until a provider is verified and approved.
- **Do not collect card data on this site while it is on the free plan.** Cloudflare's Self-Serve
  Subscription Agreement §2.2.1(h) forbids you to "process or collect personal or business credit
  card information on any web property that is receiving Free Services". That is a contractual
  rule, not a technical limit: even a working Stripe form would breach it. Take payments through
  a hosted checkout on the payment provider's own domain (or move to a paid Cloudflare plan and
  get written permission) before enabling anything. Source: https://www.cloudflare.com/terms/

## Step 1 — Supabase project (needed for sign-in and saved menus)

Skip this step for a local-draft-only demo.

1. Create a project at https://supabase.com/dashboard (free plan is enough to test).
2. Open **SQL Editor** and run `supabase/migrations/202610240001_menu_leve_saas.sql`.
   Confirm it reports success.
3. **Project Settings → API**: copy the Project URL and the publishable/anon key.
4. Create `.env.local` in the project root (never commit it):

   ```
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable-or-anon-key>
   ```

5. **Authentication → URL Configuration**: set Site URL to the final site origin
   (for example `https://menu-leve.pages.dev`) and add it to the redirect allow list.
   Add `http://127.0.0.1:4173` during local testing. OAuth and magic links redirect to
   `window.location.origin`, so a missing entry is the usual cause of a failed sign-in.
6. Optional providers: enable Google/Facebook in **Authentication → Providers** and register
   the Supabase callback URL with each provider. Production email needs your own SMTP server;
   Supabase's built-in sender is rate-limited and not a production mail service.
7. Optional Edge Functions (only after auth works): deploy `delete-account` with
   `supabase functions deploy delete-account`, set the `APP_ORIGIN` secret, and keep the
   service-role key in the function environment only.

## Step 2 — Build the exact upload folder

```powershell
cd "C:\Users\Administrator\Documents\Projects\first-income-project"
npm ci
npm run test          # unit + PGlite database/RLS tests
npm run build         # writes web-dist/
npm run preflight     # blocks missing assets, dev URLs, leaked secrets, stale build, bad _headers
npm run verify:deploy # 28 HTTP checks against the artifact, prints its SHA-256
npm run test:dist     # browser suite against the artifact, not the dev server
```

`npm run preflight` is the gate before every upload. It verifies every local `src`/`href`,
CSS assets, `_headers` syntax and required security/cache rules, artifact hygiene, file
count/size limits, build freshness, and scans for secrets.

Record the SHA-256 that `verify:deploy` prints. It is the fingerprint of exactly what you are
about to upload; write it next to the deployment URL in your notes.

## Step 3 — Publish (choose one)

> **Decide once: Direct Upload or Git integration.** Cloudflare cannot convert a Direct Upload
> project to Git integration later; you would have to create a second project. Drag-and-drop and
> Wrangler uploads can be mixed inside one Direct Upload project. Git integration additionally
> requires a private GitHub repository with the `VITE_*` values stored as build variables.
> Source: https://developers.cloudflare.com/pages/get-started/direct-upload/

### A. Dashboard upload (no CLI, lightest for this machine)

Only 9 files, so the 1,000-file drag-and-drop limit is irrelevant here.

1. Sign in at https://dash.cloudflare.com.
2. **Workers & Pages → Create application → Get started → Drag and drop your files**.
3. Project name: `menu-leve` (the free URL becomes `https://menu-leve.pages.dev`; if the name is
   taken Cloudflare appends random characters, so check the URL it shows you).
4. Drag the **contents** of `web-dist/` into the upload area — `index.html`, `menu-preview.html`,
   `_headers`, `favicon.ico`, and the `assets/` folder. Do not upload the `web-dist` folder itself
   as a nested folder.
5. Select **Deploy site**, then open the `*.pages.dev` URL.
6. Future updates: **Create a new deployment** in the project, or keep using Wrangler (below).

### B. CLI (repeatable updates)

```powershell
npx --yes wrangler@4 login              # opens the browser once; choose your account
npx --yes wrangler@4 pages project create menu-leve
npm run deploy:cf                       # preflight + verify, then deploys web-dist/
```

`npm run deploy:cf` refuses to upload if preflight or the HTTP verifier fails. The first
Wrangler run downloads the CLI; it is not an app dependency. If you skip
`pages project create`, `wrangler pages deploy` prompts for a project name and creates it.

### C. Git integration (only if you want automatic builds)

Create a **new** Pages project from Git (do not reuse the Direct Upload project). Push this
repository to a **private** GitHub repository, connect it, set build command `npm run build`,
output directory `web-dist`, and `NODE_VERSION=22.12.0` (`.nvmrc` pins the same version). Add the
`VITE_*` values as build environment variables. Do not make the repository public.

## Step 4 — Verify the live deployment

Run the automated checks first (replace `<url>` with the deployed origin, no trailing slash):

```powershell
npm run verify:deploy -- https://<url>
```

This re-runs the same HTTP assertions locally verified above against the real host: page and
asset status codes, security headers from `_headers`, immutable caching on `/assets/*`, a
real 404 for unknown paths, and `_headers` not being publicly readable.

Then run the click-through suite against production. PowerShell:

```powershell
$env:MENU_LEVE_TEST_URL="https://<url>"; npm run test:browser
```

Command Prompt: `set MENU_LEVE_TEST_URL=https://<url> && npm run test:browser`.

Manual checklist, if you want a second pair of eyes:

- [ ] `https://<url>/` loads with no console errors; hero, plans, and footer render.
- [ ] `https://<url>/menu-preview.html` opens the example menu and switches EN/PT.
- [ ] "Try the editor locally" opens the editor, edits a dish, and exports HTML/JSON.
- [ ] `curl -I https://<url>/assets/main-<hash>.js` returns 200 with
      `cache-control: public, max-age=31536000, immutable` (proves `_headers` applied).
- [ ] `https://<url>/does-not-exist` returns 404, not a directory listing or the app shell.
- [ ] If Supabase is configured: magic-link/OAuth sign-in returns to the site, one free menu
      can be created, saved, reopened, and exported.
- [ ] Mobile layout check on the phone: no horizontal scroll at 390 px width.

## Rollback

Cloudflare Pages keeps every deployment. **Deployments → select the previous build →
"Rollback to this deployment"**. For a bad env value, fix it, rebuild, and upload again;
the app has no server state to migrate. Rolling back does not affect Supabase data, which is
why the database migration must stay backward compatible with the previous build.

## Actions only you can perform

These are account or legal actions; no local work can substitute for them.

1. **Cloudflare:** sign in, create the `menu-leve` Pages project, and upload `web-dist/`
   (dashboard) or run `npx wrangler@4 login` then `npm run deploy:cf`.
2. **Supabase (optional, for accounts/saving):** create the project, run the migration, set the
   auth redirect URLs, then put the URL + anon key in `.env.local` and rebuild.
3. **Do not enable payments** while on the free plan; see the card-data clause above.

## Known gaps after deployment

- No custom domain (budget decision), so the `*.pages.dev` subdomain is used.
- No production SMTP, so magic-link email deliverability is unproven.
- Payments intentionally disabled.
- Supabase Free can pause after a week of inactivity; unpause manually or upgrade to Pro
  ($25/month, no pausing) before promising availability.
- No automated database backups on the free plan; users can export menu JSON themselves.
- `package.py` (release ZIP packaging) requires Python 3, which is not installed on this
  Windows machine; it is not needed for hosting.
- No Content-Security-Policy yet: `_headers` has the low-risk headers, but a CSP needs the exact
  Supabase origin, which is only known after step 1. Add it before advertising the site widely.
- The dashboard upload path accepts 1,000 files; the artifact has 9. If the app grows past that,
  switch to Wrangler (20,000 files) rather than creating a second project.
