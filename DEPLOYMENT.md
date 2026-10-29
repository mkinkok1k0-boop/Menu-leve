# Deployment runbook — Menu Leve

Status as of 2026-10-28: **deployment prepared and verified locally; nothing is published.**
The intended path is now a **private GitHub repository plus Cloudflare Pages Git
integration**, so every push to `main` rebuilds the site. The remaining blockers are
account actions only you can perform (create the private repo and push, then connect it in
Cloudflare; optionally a Supabase project for cloud accounts). No code blocker remains.

Locally verified at the time of writing:

- A **clean checkout** (`git archive` of `HEAD`, no ignored files, no `.env.local`) followed by
  `npm ci` and `npm run build` produced a **byte-identical artifact** (same SHA-256).
- `npm run preflight` — passes (9 files, 0.29 MiB, `_headers` syntax, build freshness).
- `npm run verify:deploy` — 28/28 HTTP checks against the exact `web-dist/` artifact.
- `npm run test:dist` — 7/7 browser tests against that same artifact (not the dev server).
- `.github/workflows/verify.yml` — repeats all of the above on GitHub-hosted Ubuntu with Node
  from `.nvmrc`; linted clean with actionlint 1.7.12 and ShellCheck 0.11.0.

**This build has no Supabase project compiled in.** That is a demo build: no accounts, no
saved projects, no subscriptions. See `DEMO-LIMITATIONS.md`; do not describe it as a
production SaaS.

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

## Step 2 — Build and verify the artifact locally

```powershell
cd "C:\Users\Administrator\Documents\Projects\first-income-project"
npm ci
npm run test          # unit + PGlite database/RLS tests
npm run build         # writes web-dist/
npm run preflight     # blocks missing assets, dev URLs, leaked secrets, stale build, bad _headers
npm run verify:deploy # 28 HTTP checks against the artifact, prints its SHA-256
npm run test:dist     # browser suite against the artifact, not the dev server
```

`npm run preflight` is the gate before every deployment. It verifies every local `src`/`href`,
CSS assets, `_headers` syntax and required security/cache rules, artifact hygiene, file
count/size limits, build freshness, and scans for secrets.

Record the SHA-256 that `verify:deploy` prints. It is the fingerprint of the artifact; write it
next to the deployment URL in your notes. Cloudflare rebuilds from source, so this local hash is
evidence that the committed source builds deterministically, not a hash Cloudflare will publish.

### Repository hygiene (checked 2026-10-28)

The private repository is source only. What was verified before proposing the push:

- `.gitignore` excludes `node_modules/`, `web-dist/`, `dist/*.zip` unless intentionally added,
  `.env`, `.env.local`, `.env.*.local`, `*.local`, `.wrangler/`, `.dev.vars*`, coverage/logs and
  OS/editor files. `.env.example` contains placeholders only and is safe to commit.
- 66 tracked files, about 2.9 MB. The only tracked archive is `dist/menu-leve-v1.2.zip`, which
  contains `.env.example` (placeholders) and no keys. `backups/` (v1.1 source) and `previews/`
  are intentionally versioned.
- A scan of every tracked file for `service_role`, `SUPABASE_SERVICE_ROLE_KEY`, provider secret
  patterns, private-key headers and JWT prefixes found only documentation references and SQL
  role names. The two `eyJ` hits are binary false positives inside PNG files.
- No `.env.local` exists on this machine, no GitHub token environment variables are set, and no
  remote is configured. `git config credential.helper` is `manager`; credentials are not stored
  in the repository.
- `.gitattributes` forces LF (`* text=auto eol=lf`) so the hashed asset names and the artifact
  hash do not depend on the machine's `core.autocrlf`.

If you later add a real Supabase URL/key, keep the anon key only in build environment variables
(or an untracked `.env.local`). Never commit a service-role key, provider secret, password or
phone number.

## Step 3 — Publish through Git integration (the chosen path)

> **Choose this at project creation.** A Pages project is either Git-integrated or Direct
> Upload; Cloudflare cannot convert one into the other later. This runbook assumes Git
> integration. Source: https://developers.cloudflare.com/pages/get-started/git-integration/

### A. Create the private GitHub repository and push (requires your login)

Do this yourself; the project has no GitHub credentials stored and no remote configured.

1. Create an **empty private** repository named `menu-leve` at https://repo.new. Do not add a
   README, `.gitignore` or licence — the local repo already has them.
2. From the project folder, confirm the tree is clean and you are on `main` first:

   ```powershell
   git status --short        # must print nothing
   git branch --show-current # main
   git log --oneline -3      # inspect the history you are about to publish
   ```

3. Add the remote and push `main`:

   ```powershell
   git remote add origin https://github.com/<your-account>/menu-leve.git
   git push -u origin main
   ```

   If Git Credential Manager prompts, sign in with the account that owns the private repo.
   Never paste a token into a file in this repository.

4. On GitHub, confirm **Settings → General → Danger Zone** shows the repo as **Private**, and
   that `web-dist/`, `node_modules/`, `.env*` and `*.local` are absent from the file list (they
   are ignored; `web-dist` is rebuilt by Cloudflare).

The push is the only GitHub step. No secrets are needed: the demo build has no `VITE_*` values.

### B. Connect Cloudflare Pages to the repo (requires your Cloudflare login)

1. Sign in at https://dash.cloudflare.com.
2. **Workers & Pages → Create application → Pages → Import an existing Git repository**.
3. Authorise the Cloudflare GitHub App. Grant it access to **only** this repository (private
   repositories are supported on the free plan).
4. Select `menu-leve` and **Begin setup**.
5. Project name: `menu-leve` → URL `https://menu-leve.pages.dev` (if taken, Cloudflare appends
   random characters; use the URL it shows).
6. Production branch: `main`. Leave **Root directory** empty (repo root).
7. Framework preset: **None** (do not use the Vite preset: it expects `dist`, not `web-dist`).

**Build settings — exact values**

| Setting | Value |
| --- | --- |
| Build command | `npm ci && npm run build` |
| Build output directory | `web-dist` |
| Root directory | *(empty)* |
| Environment variable | `NODE_VERSION=22.12.0` |
| Environment variable | `SKIP_DEPENDENCY_INSTALL=1` |

`SKIP_DEPENDENCY_INSTALL=1` makes Pages skip its own install so the command installs exactly
the locked versions. If the variable is rejected or the build log shows no install, use the
fallback: clear `SKIP_DEPENDENCY_INSTALL` and set the build command to `npm run build`; Pages
installs dependencies automatically. `.nvmrc` pins Node 22.12.0 as well, and the v3 build image
supports `.nvmrc`; `package.json` `engines` is **not** read by Pages v3, so keep both.

8. **Save and Deploy**. Watch the build log for: Node `v22.12.0`, `npm ci`, `vite build`, and
   `web-dist/assets/main-<hash>.js`. The site is not public until this first deployment
   succeeds; that is the moment to ask for approval if you have not already.

### C. Add `VITE_*` values later, when Supabase exists

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Environment variables**
for the **Production** environment (and Preview if desired), then trigger a new deployment.
They are compiled into the bundle at build time; changing them requires a rebuild. Until they
are set, the deployment is the demo described in `DEMO-LIMITATIONS.md`.

### D. Direct Upload fallback (only if you deliberately choose it instead)

Direct Upload and Git integration are mutually exclusive. If you decide against automatic
builds, do **not** create the Git project: use **Create application → Pages → Drag and drop
your files** and upload the contents of `web-dist/`, or run:

```powershell
npx --yes wrangler@4 login
npx --yes wrangler@4 pages project create menu-leve
npm run deploy:cf
```

`npm run deploy:cf` refuses to upload if preflight or the HTTP verifier fails. Drag-and-drop
accepts 1,000 files (the artifact has 9); Wrangler accepts 20,000.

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

- [ ] The Cloudflare build log shows Node `v22.12.0`, `npm ci`, `vite build`, and a
      `web-dist` output; the deployment is the latest `main` commit.
- [ ] `https://<url>/` loads with no console errors; hero, plans, and footer render.
- [ ] `https://<url>/menu-preview.html` opens the example menu and switches EN/PT.
- [ ] "Try the editor locally" opens the editor, edits a dish, and exports HTML/JSON. Reloading
      the page discards the edit — expected in demo mode.
- [ ] The page does not offer a working sign-in, "save online", subscription, or checkout; the
      demo limitation is visible (`DEMO-LIMITATIONS.md`).
- [ ] `curl -I https://<url>/assets/main-<hash>.js` returns 200 with
      `cache-control: public, max-age=31536000, immutable` (proves `_headers` applied).
- [ ] `https://<url>/does-not-exist` returns 404, not a directory listing or the app shell.
- [ ] If Supabase is configured: magic-link/OAuth sign-in returns to the site, one free menu
      can be created, saved, reopened, and exported.
- [ ] Mobile layout check on the phone: no horizontal scroll at 390 px width.

## Rollback

Cloudflare Pages keeps every deployment. **Deployments → select the previous build →
"Rollback to this deployment"**. For a bad commit, revert it on `main` and push: Git
integration rebuilds automatically. The app has no server state to migrate, and rolling back
does not affect Supabase data, which is why the database migration must stay backward
compatible with the previous build.

## Actions only you can perform

These are account or legal actions; no local work can substitute for them.

1. **GitHub:** create the private `menu-leve` repository, add the remote and push `main`
   (Step 3A). This requires your GitHub login; the machine has no stored GitHub session.
2. **Cloudflare:** sign in, import the private repository, apply the build settings in Step 3B,
   and approve the first deployment.
3. **Supabase (optional, for accounts/saving):** create the project, run the migration, set the
   auth redirect URLs, then add the URL + anon key as **build** environment variables and redeploy.
4. **Do not enable payments** while on the free plan; see the card-data clause above.

## Known gaps after deployment

- **The current artifact is a demo, not a SaaS.** No Supabase URL/key was compiled in, so there
  is no authentication, no persistent account data and no subscription. `DEMO-LIMITATIONS.md`
  lists exactly what works. Do not advertise accounts, saving, or "production-ready" hosting
  until a Supabase build has been deployed and its auth/persistence tested end to end.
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
- Git integration and Direct Upload are mutually exclusive; a Git-integrated project cannot use
  the dashboard drag-and-drop later (Wrangler deploys remain possible).
