# Menu Leve — authentication and payments setup

Production site: <https://menu-leve.pages.dev/>  
Supabase project: `menu-leve` (`blpuuiegvfpuokmkmooq`)  
Supabase API URL: `https://blpuuiegvfpuokmkmooq.supabase.co`

## Current remote setup

- Supabase project created on the Free plan at $0/month.
- The core schema and the access-tightening migration have been applied.
- All seven exposed application tables have row-level security enabled.
- Google OAuth, email-link sign-in and workspace persistence are already wired in `app.js`; they still require the production build variables and dashboard provider configuration below.
- Supabase Edge Functions currently deployed: `create-checkout`, `capture-checkout`, `paypal-webhook`, and `delete-account`.
- Checkout is deliberately disabled. Do not switch it on for production yet.

## 1. Cloudflare Pages build variables

In Cloudflare → Workers & Pages → `menu-leve` → Settings → Builds → Environment variables, configure these under Production:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://blpuuiegvfpuokmkmooq.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Copy the project's Publishable key from Supabase → Project Settings → API Keys |
| `VITE_ONE_TIME_CHECKOUT_ENABLED` | `false` |
| `VITE_SUBSCRIPTION_CHECKOUT_ENABLED` | `false` |
| `VITE_ENABLE_FACEBOOK_OAUTH` | `false` |

Save and trigger a deployment after the source patch has been pushed. These `VITE_` settings are read during the build, not dynamically at runtime.

## 2. Supabase Auth URL configuration

In Supabase → Authentication → URL Configuration:

- Site URL: `https://menu-leve.pages.dev`
- Additional Redirect URLs:
  - `https://menu-leve.pages.dev/`
  - `http://127.0.0.1:5173/`
  - `http://localhost:5173/`

The app returns users to the current origin's root URL after OAuth or magic-link sign-in.

## 3. Google OAuth provider

Create a Web application OAuth client in the Google Cloud Console, then configure:

- Authorized JavaScript origin: `https://menu-leve.pages.dev`
- Optional local development origin: `http://127.0.0.1:5173`
- Authorized redirect URI: `https://blpuuiegvfpuokmkmooq.supabase.co/auth/v1/callback`

Next, open Supabase → Authentication → Sign In / Providers → Google, enable Google and enter the client details. Use the exact redirect URI shown above for the Google provider callback, not the website root.

End-to-end test sequence:

1. Rebuild and deploy with the two Supabase frontend settings configured.
2. Click Continue with Google and complete the consent flow.
3. Confirm the browser returns to `menu-leve.pages.dev` and the account appears.
4. Create a menu, refresh the page, and confirm the menu remains saved.
5. Sign out, then use a second test account to verify it cannot read or edit the first account's menus.

Email magic-link sign-in is also implemented. Before inviting real users, check Auth email delivery, sender settings and rate limits in Supabase.

## 4. One-time payment status

The backend has a PayPal one-time checkout flow for a proposed USD 3.68 menu credit. The server creates the checkout order, verifies the returned order and amount, and only then records a credit. The signed webhook handler verifies PayPal's event signature and deduplicates event IDs.

The current production settings remain:

- `APP_ORIGIN=https://menu-leve.pages.dev`
- `PAYMENTS_ENABLED=false`
- `PAYMENT_PROVIDER=disabled`
- `PAYPAL_MODE=sandbox`

Do not enable the frontend purchase button yet. Before doing so, complete PayPal sandbox tests for successful payment, cancellation, duplicate notifications, wrong amount, failure, refund and dispute. Keep the live provider disabled until an eligible merchant account is approved and the full test list passes.

The proposed USD 5.99/month subscription is still not implemented as a purchasable product. PayPal plan creation, recurring checkout, renewals, cancellations and subscription webhooks need a separate tested step. The subscription button must remain disabled for now.

M-Pesa should be added as a separate provider integration after merchant onboarding is confirmed; this schema and checkout code are currently PayPal/USD-specific. Do not set `PAYMENT_PROVIDER=m_pesa` in the current code.

## 5. Verification and release

1. Apply the integration patch while preserving the current deployment scripts and repository history.
2. Run `npm test`, build, preflight, the artifact browser tests and `npm run verify:deploy -- https://menu-leve.pages.dev`.
3. Inspect the diff, then push the reviewed changes to `main` so Cloudflare Pages builds the new source.
4. Confirm that `/menu-preview.html` redirects to `/menu-preview`, that unknown routes/assets return 404, and that `/_headers` is not served.
5. Test OAuth only after the dashboard settings and build variables are in place.
6. Keep checkout disabled until provider testing and merchant approval are complete.

## 6. Custom domain

Keep `menu-leve.pages.dev` as the production origin for now. Connect `menuleve.com` only after the domain is registered and its DNS requirements are understood. Update the Cloudflare domain, Supabase Site URL/redirects, Google OAuth origin and `APP_ORIGIN` together when the domain is ready.

## 7. No-cost launch promotion

Promote the current site as a preview while account setup and checkout are being finalized. Avoid promising cloud saving or paid purchases until you've tested them end-to-end. Start with organic posts to local restaurants and ask a few owners to try the editor and give feedback. Paid advertisements can come later when the product and merchant setup are ready.
