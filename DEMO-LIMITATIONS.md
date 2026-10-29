# What this build can and cannot do — demo scope

**Status as of 2026-10-28.** The artifact produced by `npm run build` in this repository is a
**front-end demo**. No Supabase project URL or anon key is compiled into it, so
`supabaseReady` is false at runtime and every cloud feature is inactive. It is safe to host as
a static demo, but it is **not a production SaaS** and must not be sold, advertised with
account features, or described as "ready".

The exact flag is in `app.js`:

```js
const supabaseReady = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.url) && ...
```

Both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` must be present at **build** time for
that to become true. `npm run preflight` warns when they are missing; it does not fail.

## Works in this build (verified against `web-dist/`)

These are covered by `npm run test:dist` (7 browser tests) and `npm run verify:deploy`
(28 HTTP checks) against the built artifact, not the dev server.

| Capability | Detail |
| --- | --- |
| Landing page | Hero, plan section, footer, EN/PT switch render; no console errors. |
| Example menu | `menu-preview.html` shows the fictional café menu and switches languages. |
| Local editor | "Try the editor locally" opens the sample menu in the editor. |
| Menu editing | Add/edit/reorder/show-hide/remove categories and dishes, both languages. |
| Photos | JPEG/PNG/WebP compressed in-browser to WebP, max 350 KB each, embedded in the catalogue. |
| Currency display | MZN source prices with an owner-supplied MZN/USD rate and date/source label; no live rate is fetched. |
| Export JSON | Downloads the catalogue for backup/restore; re-import works, including v1.1 single-language files. |
| Export HTML | Downloads a standalone menu file with a language switch and print button. |
| Print / PDF | Browser print dialog; a PDF is produced by the browser, not a bundled service. |
| Limits | Up to 100 dishes, 30 categories, 8 MB normalized JSON per project. |

## Does not work in this build

| Missing | Consequence |
| --- | --- |
| Sign-in | Google/Facebook buttons are `disabled`; the email link form is present but there is no backend to send or verify a link. The auth panel says cloud sign-in is not configured. |
| Saving | "Save project" is unavailable; a local draft is memory-only. **Reloading or closing the tab discards every edit.** There is no `localStorage`, `sessionStorage`, or IndexedDB persistence. |
| Accounts / projects | No account, no project list, no cross-device access, no delete-account flow. |
| Entitlements | The one-free-menu claim and paid credits exist only in SQL; nothing exercises them without Supabase. |
| Payments | Every purchase and subscription control is `disabled`. `create-checkout` returns HTTP 503. No order can be started and no payment is simulated. |
| Server routes | None. It is static HTML/CSS/JS; unknown paths return a real 404. |
| Analytics/monitoring | None configured. |

## Do not claim

Until a Supabase-backed build is deployed **and** its auth, persistence, and entitlement
paths are exercised end to end, do not state or imply any of the following:

- that users can create an account, sign in, or save menus online;
- that menus persist across devices or sessions;
- that a free/paid menu can be purchased, or that subscriptions exist as an offer;
- that the site is "production-ready", "secure multi-tenant SaaS", or has live customer data;
- that OAuth, email delivery, account deletion, or backups have been tested in production.

The $3.68 one-time price and $5.99/month subscription are **drafts**, not approved offers.
Payments stay disabled on the Cloudflare free plan in any case (card-data clause, see
`DEPLOYMENT.md`).

## How to get a real build later

1. Create the Supabase project, apply
   `supabase/migrations/202610240001_menu_leve_saas.sql`, and set the auth redirect URLs.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as **build-time** environment
   variables (locally in `.env.local`; on Cloudflare under Settings → Environment variables).
3. Rebuild — the values are compiled into the bundle, so a rebuild is mandatory.
4. Re-run `npm test`, `npm run build`, `npm run preflight`, `npm run verify:deploy`,
   `npm run test:dist`, then test sign-in, one-free-menu creation, save/reopen, export, and
   account deletion against the deployed site.
5. Only then revisit this document and the launch checklist in `README.md`.

## Related documents

- `DEPLOYMENT.md` — exact Cloudflare Pages Git-integration settings, rollback, known gaps.
- `README.md` — feature and pricing reality, local commands, launch checklist.
- `LISTING-DRAFT.md` — unpublished, feature-accurate description.
