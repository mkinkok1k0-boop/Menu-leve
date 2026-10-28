# Deployment runbook — Menu Leve

Status as of 2026-10-28: **deployment prepared and verified locally; nothing is published.**
The remaining blocker is an account action only you can perform (Cloudflare login, and a
Supabase project if you want cloud accounts). No code blocker remains.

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
npm run preflight     # blocks missing assets, dev URLs, leaked secrets, size limits
```

`npm run preflight` is the gate before every upload. It verifies every local `src`/`href`,
CSS asset, the `_headers` file, file count/size limits, and scans for secrets.

## Step 3 — Publish (choose one)

### A. Dashboard upload (no CLI, lightest for this machine)

1. Sign in at https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Upload assets**.
2. Project name: `menu-leve` (the free URL becomes `https://menu-leve.pages.dev`).
3. Drag the **contents** of `web-dist/` (not the folder itself) into the upload area.
4. Deploy. Copy the `*.pages.dev` URL.

### B. CLI (repeatable updates)

```powershell
npx --yes wrangler@4 login          # opens the browser once
npm run deploy:cf                   # deploys web-dist/ to project "menu-leve"
```

`wrangler.toml` already sets `pages_build_output_dir = "web-dist"`. The first run downloads
Wrangler; it is not part of the app's dependencies.

### C. Git integration (later)

Push this repository to a **private** GitHub repository, connect it in Cloudflare Pages with
build command `npm run build`, output directory `web-dist`, and set `NODE_VERSION=22.12.0`.
Add the `VITE_*` values as build environment variables. Do not make the repository public.

## Step 4 — Verify the live deployment

Replace `<url>` with the deployed origin:

- [ ] `https://<url>/` loads with no console errors; hero, plans, and footer render.
- [ ] `https://<url>/menu-preview.html` opens the example menu and switches EN/PT.
- [ ] "Try the editor locally" opens the editor, edits a dish, and exports HTML/JSON.
- [ ] `curl -I https://<url>/assets/main-<hash>.js` returns 200 with
      `cache-control: public, max-age=31536000, immutable` (proves `_headers` applied).
- [ ] 404 behaviour: `https://<url>/does-not-exist` returns 404, not a directory listing.
- [ ] If Supabase is configured: magic-link/OAuth sign-in returns to the site, one free menu
      can be created, saved, reopened, and exported.
- [ ] Re-run the browser suite against production:
      `$env:MENU_LEVE_TEST_URL="https://<url>"; npm run test:browser`
      (the console/network assertions fail on any 4xx asset or runtime error).
- [ ] Mobile layout check on the phone: no horizontal scroll at 390 px width.

## Rollback

Cloudflare Pages keeps every deployment. **Deployments → select the previous build →
"Rollback to this deployment"**. For a bad env value, fix it, rebuild, and upload again;
the app has no server state to migrate.

## Known gaps after deployment

- No custom domain (budget decision), so the `*.pages.dev` subdomain is used.
- No production SMTP, so magic-link email deliverability is unproven.
- Payments intentionally disabled.
- Supabase Free can pause after a week of inactivity; unpause manually or upgrade to Pro
  ($25/month, no pausing) before promising availability.
- No automated database backups on the free plan; users can export menu JSON themselves.
- `package.py` (release ZIP packaging) requires Python 3, which is not installed on this
  Windows machine; it is not needed for hosting.
