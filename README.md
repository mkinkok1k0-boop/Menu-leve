# Menu Leve v1.2 — online menu maker

Menu Leve is a bilingual menu-making application, not a restaurant ordering or food-payment service. Restaurant owners can edit English and Portuguese menu text, add dish photos, configure MZN/USD display, preview, save private projects when Supabase is configured, and export standalone HTML, print/PDF, or catalogue JSON. The included café and all menu items/prices are fictional.

**Launch status:** the front end, sample editor, PostgreSQL schema, row-level security, and server-side entitlement logic are implemented. Cloudflare Pages (free static hosting) via **Git integration from a private GitHub repository** is the selected deployment path, and the build settings and verification workflow are in place, but **nothing has been deployed or published**: no repository, Cloudflare project, Supabase project, OAuth credentials, production email delivery, domain, merchant account, or payment integration has been configured. Cloud account flows require the setup below; payment buttons are deliberately disabled. Nothing is for sale. See `DEPLOYMENT.md` for the exact publish steps and `DEMO-LIMITATIONS.md` for what the current (Supabase-less) build can and cannot do.

**This build is a demo, not a SaaS.** No Supabase URL or anon key is compiled in, so sign-in, saving, accounts, subscriptions and checkout are all inactive; editing works only in memory and reloading the page discards changes. Exports (JSON, standalone HTML, print/PDF) still work. Do not describe the site as production-ready until a Supabase-backed build has been deployed and its auth, persistence and entitlement paths tested end to end.

## Run and test locally

Use Node.js 22.12 or newer and npm. The project is developed on Windows (PowerShell) and
also runs on Linux without global packages:

```powershell
cd "C:\Users\Administrator\Documents\Projects\first-income-project"
npm ci
copy .env.example .env.local   # optional: leave Supabase values blank for local demo mode
npm run dev
```

Open the local URL printed by Vite. Leave the Supabase values blank to try the local sample editor; it does not save projects online, but bilingual editing, photo compression, JSON import/export, standalone HTML export, and print/PDF preview work locally. Stop Vite with `Ctrl+C`.

```powershell
npm test                 # menu-domain unit tests + PostgreSQL-emulation/RLS tests
npm run build            # creates web-dist/; does not overwrite release ZIPs
npm run preflight        # deployment gate: asset links, secrets, stale build, _headers
npm run verify:deploy    # 28 HTTP checks on web-dist/, prints its SHA-256
npm run test:dist        # browser suite against web-dist/ (deploy-faithful)
npm run test:browser     # headless Chrome against the Vite dev server
npm run test:all
```

The browser runner detects Chrome automatically on Windows, macOS, and Linux; set
`CHROME_BIN` to override the detected executable. The database tests use PGlite to execute
the actual migration and exercise policies/functions. They are not a deployment to Supabase
and do not test a real OAuth/email/provider transaction. Browser tests run headless Chrome
and refresh the genuine screenshots in `previews/`.

`npm run serve:dist` serves `web-dist/` the way Pages does (no SPA fallback, no directory
listing, `_headers` applied) if you want to click through the artifact yourself at
http://127.0.0.1:4180. `npm run verify:deploy -- https://<site>` runs the same HTTP checks
against a real deployment.

### Reproducible builds and CI

`.nvmrc` pins Node 22.12.0 and `package.json` declares `engines.node >= 22.12.0`; use
`npm ci`, not `npm install`, so the lockfile is honoured. A clean checkout of `HEAD`
(`git archive`, no ignored files, no `.env.local`) followed by `npm ci` and `npm run build`
produces a byte-identical artifact — SHA-256
`04211a763149bf36c952e55a2662ff6bdb835ed669f5461fcfd948714cf8f9f5` — because
`.gitattributes` forces LF endings even when `core.autocrlf=true`. Verified on 2026-10-28
with a clean `git archive` of this commit.

`.github/workflows/verify.yml` runs the same gates on GitHub-hosted Ubuntu for every push and
pull request to `main`: `npm ci`, `npm test`, `npm run build`, `npm run preflight`,
`npm run verify:deploy`, `npm run test:dist`, with Node taken from `.nvmrc`. It is read-only
(`contents: read`) and does not deploy anything.

## Configure Supabase cloud accounts

The frontend uses Supabase Auth and PostgreSQL (`@supabase/supabase-js`). Cloud projects are private to the signed-in owner through database RLS, and new projects must be created through the `create_menu_project` RPC. Do not expose a service-role key in browser code.

1. Create a Supabase project and run `supabase/migrations/202610240001_menu_leve_saas.sql` in the SQL Editor (or apply it with the Supabase CLI). Confirm the migration succeeds before configuring login.
2. In Supabase **Project Settings → API**, put the project URL and publishable/anon key in `.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The anon key is intentionally browser-visible; RLS is the access boundary. Do not use a `service_role` key for either variable.
3. Set the Supabase Auth **Site URL** and allowlist the exact local and production redirect URLs. For development, add the Vite origin (normally `http://localhost:5173` or `http://127.0.0.1:5173`).
4. For Google, create an OAuth web client in Google Cloud Console, add the application origin, and register the Supabase callback URL shown in the Supabase Google provider settings. Enable Google in Supabase Auth and store the client secret only in the Supabase dashboard. Supabase requires OpenID, email, and profile scopes; follow its [Google setup guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google). For Facebook, create a Meta app, configure its OAuth redirect to the Supabase callback, and add its app ID/secret in Supabase Auth. Follow the [Facebook setup guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook), including the required email permission.
5. Email magic-link sign-in is provided by Supabase Auth; a new address is automatically registered and receives the one lifetime free-project claim. Set up production SMTP and verify rate limits/deliverability before launch; Supabase's built-in email sending is not a production mail service.
6. Restart Vite after changing `.env.local`. For a hosted static build, set the two `VITE_` values in that host's **build-time** environment and run `npm run build`. These values are compiled into the public browser application.

Provider credentials and a real Supabase project are not included. OAuth callback handling and cloud persistence cannot be claimed as live-tested until those credentials, allowed URLs, and email setup have been provided and exercised.

### Account deletion

The account page invokes the `delete-account` Supabase Edge Function. Deploy it only after a real Supabase project is configured, set an exact `APP_ORIGIN` function secret, and keep Supabase's service-role key in the Edge Function environment only. The function verifies the user's bearer token server-side and refuses to delete an account with a pending, past-due, or active subscription. Deploy/test this function in a non-production Supabase project before launch. Deleting an account cascades its private menus, profile, free entitlement and unused credits; minimal provider billing records are detached from the account, not used to restore access.

Users can also export any menu as JSON before deleting. There is no automatic data backup configured by this source package.

## Menu editing, currencies and export

- English is the demonstration default; the interface and public example menu can switch to Portuguese. Missing translations fall back to the available language. Each menu stores English and Portuguese business names/taglines, categories, dish names and descriptions.
- Add, edit, reorder, show/hide, or remove categories and dishes. Optional JPEG/PNG/WebP dish photos are compressed in the browser to WebP (350 KB maximum each) and embedded in the catalogue; ingredient photos are not a separate feature.
- MZN whole-metical prices are the source values. Set an MZN-per-USD rate and a date/source label yourself to show indicative USD estimates. No rate is fetched or represented as live. USD is rounded to two decimal places from `MZN ÷ configured MZN-per-USD`; when the rate is blank, USD-only preference safely falls back to MZN. The disclosure is included in previews and portable HTML.
- The editor imports compatible catalogue JSON, including the previous single-language v1.1 format. Export JSON for backup/restore, or export a standalone HTML file with a language switch and a print button. The browser's print dialog can save a PDF; a dedicated PDF-generation service is not bundled.
- A project may contain up to 100 dishes, 30 categories, and 8 MB of normalized JSON. Images are part of that limit.
- The locally opened sample editor is a draft: it cannot save to the cloud. A signed-in user can create one free project, save/reopen it across devices, and export it. Existing projects remain editable/exportable even after subscription access ends.

### Deliver a finished restaurant menu

Open a saved project, review its text, prices, language fallback, rate label and photos with the restaurant owner, then export the standalone HTML or print/save it as PDF. The owner can provide that file to the restaurant to host on its own website or other chosen static hosting. The JSON export is the editable backup and should be retained separately. Menu Leve does not publish or host the restaurant's exported menu in this release. Do not upload a customer's menu, publish it, or contact prospective customers without that customer's and the operator's approval.

## Plans, entitlements and payments

The database is designed for three access states:

| Access | Draft terms | Enforcement |
| --- | --- | --- |
| Free | One lifetime menu per account, fully editable/exportable | Signup creates an entitlement row; a transaction-locked server RPC claims it once. Deleting the menu does not reset it. |
| One-time | **$3.68 USD** for each additional menu | A verified provider event can create one idempotent permanent credit. Deleting a project does not return a redeemed credit. |
| Subscription | **$5.99/month proposed draft**, not approved or live | Active access allows new projects; the RPC uses subscription access before spending one-time credits. Expired/cancelled subscription does not remove or lock existing projects. |

All current purchase/subscription controls are disabled. `supabase/functions/create-checkout` explicitly returns HTTP 503. No order can be initiated and no payment is simulated. The SQL payment-event RPC is executable only by `service_role`; it is not itself a webhook verifier. Any future provider must verify a signed event or retrieve transaction status server-side, validate account/product/amount/currency/status, then call the RPC. Refund/dispute events revoke only unused credits. Never grant access from a browser redirect, store card details, or put provider secrets in the front end.

### Price and fee basis (not a live offer)

The $5.99 subscription is a configurable research draft (`VITE_SUBSCRIPTION_DRAFT_PRICE`), not a validated market price. MenuTiger's public pricing page currently lists a free plan and paid plans at $17, $46 and $119 per month, but those bundles include restaurant ordering/POS/operations and are not equivalent menu-maker products. No defensible Mozambique-specific price evidence or direct menu-maker competitor median was found. Test willingness to pay before approving a price.

The official PayPal Mozambique merchant-fee page lists 3.40% plus a fixed fee for domestic receipts in “all other markets” and 5.39% plus a fixed fee for most international receipts; the USD fixed fee shown is $0.30. At the international rate, a hypothetical $5.99 monthly payment would leave about **$5.37** before currency conversion, tax, refunds, disputes, payout costs, or other account-specific charges; about five such monthly payments would cover a $25/month Supabase Pro base plan before any other costs. This is arithmetic on the published fee schedule, not evidence that this merchant can activate PayPal subscriptions or receive a payout in Mozambique. Recheck fees and the account's actual terms before pricing.

## Payments, eligibility and legal/age requirements

PayPal's current Mozambique business pages advertise checkout and recurring payments, but its agreement says services vary by country and must be checked in the account. Merchant card acceptance, recurring billing, KYC, payout to the user's bank, and applicable account-specific fees have not been confirmed. The PayPal agreement requires an individual to be at least 18 or the local age of majority. A minor must not open or misrepresent an account; a guardian would need to be the genuine account owner and personally satisfy provider/platform requirements and consent.

Vodacom's official M-Pesa pages list business collections, disbursements, payments and integrations/Open API. Commercial merchant onboarding, fees, API test/sandbox access, recurring billing and this application's web checkout eligibility were not verified. Paystack access was blocked in this research; Stripe support for this particular Mozambique-based merchant and payout setup was not confirmed. Therefore none is enabled. Before any real billing, verify merchant eligibility, identity/guardian rules, settlement currency and timing, taxes, refund/dispute duties, consumer and privacy rules, and cancellation mechanics with the provider and qualified local guidance.

## Deployment, costs and backups

`npm run build` creates the static website in `web-dist/`; `npm run preflight` checks that folder for broken asset links, development URLs, leaked secrets, a stale build and `_headers` mistakes, and `npm run verify:deploy` exercises it over HTTP. Cloudflare Pages (free) is the selected host because static asset requests are free and unlimited there, while Vercel's free Hobby plan is restricted to non-commercial use. **Nothing has been deployed or published yet.** `DEPLOYMENT.md` contains the exact Git-integration procedure: create a private GitHub repository, push `main`, import it in Cloudflare Pages, and build with `npm ci && npm run build`, output directory `web-dist`, `NODE_VERSION=22.12.0`, `SKIP_DEPENDENCY_INSTALL=1`. It also lists the post-deploy checklist, rollback and known gaps. A Pages project is either Git-integrated or Direct Upload and cannot be converted later, so choose once. The app's browser bundle is static and lightweight; the Supabase project is the ongoing cloud database/auth dependency.

The repository is not published. Pushing requires your GitHub login, and importing the repository in Cloudflare requires your Cloudflare login and an approval of the first deployment; no credentials are stored on this machine.

- Supabase Free is listed at $0 with 50,000 monthly active users, 500 MB database, 5 GB egress, 1 GB file storage and a two-active-project limit, but free projects pause after one week of inactivity. This is unsuitable for promising uninterrupted production service.
- Supabase Pro starts at $25/month and includes $10/month compute credits covering one Micro compute instance under the published pricing description. Usage beyond included quotas, storage/egress, email SMTP, static hosting, domains, transaction fees, currency conversion and taxes may add cost. Prices/quotas can change; check the official pricing page before deployment.
- No static hosting, custom domain, SMTP provider, or recurring backup has been provisioned. Export JSON locally from the editor as a portable project backup. A production operator must configure and test database backups/restore and account deletion.

## Product package and launch checklist

The distributable is `dist/menu-leve-v1.2.zip`. `package.py` packages the app source, built static output, migration, Edge Functions, tests and documentation; it does not include `node_modules/`, secrets, or user data. To rebuild:

```bash
npm ci
npm run test:all
npm run build
python3 package.py
```

Before a public launch: configure Supabase and both required auth paths, set up trustworthy production email, test OAuth and account deletion, choose hosting and verify its costs/terms, review privacy/terms/license and account deletion requirements, and resolve an eligible payment/guardian arrangement before enabling any billing. No website is deployed, no account has been created, no customers have been contacted, and no money has been spent or charged.

`LISTING-DRAFT.md` is an unpublished, feature-accurate description; `MARKET-RESEARCH.md` records verified facts, estimates and untested hypotheses. `LICENSE.txt` explains why the previous downloadable-template license does not cover this SaaS.
