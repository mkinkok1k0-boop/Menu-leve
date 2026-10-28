# Menu Leve SaaS — research and launch assumptions

## Decision and evidence boundary

Menu Leve has been repositioned from a downloadable restaurant menu template to a lightweight menu-making application: bilingual editing, private saved projects, and portable exports. **This is a product hypothesis, not validated demand.** No customer interviews, signups, sales, conversion data, or willingness-to-pay evidence were collected. No customers were contacted and no listing was published.

The hypothesized user is a small restaurant, café, takeaway business, or independent designer who needs to maintain a bilingual menu without buying a point-of-sale or ordering system. English/Portuguese content and MZN source prices with optional configured USD estimates may be useful to businesses serving mixed-language customers, but no evidence yet proves that this audience wants this tool or will pay for it. Do not describe the positioning as locally validated.

## Competitor and alternative pricing

| Product | Published price observed | What it includes / comparability |
| --- | --- | --- |
| MenuTiger | Free; Regular US$17/month; Advanced US$46/month; Premium US$119/month | Official pricing page also advertises online/QR ordering, POS, kitchen display, table management, and operations. This is a broader restaurant system, not a directly comparable menu editor. The free menu/ordering tier is evidence of a no-cost alternative, not evidence of demand for Menu Leve. |
| GloriaFood | Free online-ordering offering advertised | The page is centered on ordering, restaurant operations and order widgets; excluded as a direct menu-maker price comparison. |
| Canva | Pricing could not be verified in this research: its public page returned an unsupported-browser notice. | A general design tool may be an alternative for static menu graphics; no specific price is quoted here. |
| Menu Leve draft | $0 for one account project; $3.68 one-time per extra menu; proposed $5.99/month multi-menu access | Product draft only. No checkout exists and these are not approved prices. There is no reliable direct competitor median or Mozambique willingness-to-pay evidence to justify them. |

Sources: [MenuTiger pricing](https://www.menutiger.com/pricing), [GloriaFood pricing](https://www.gloriafood.com/pricing), [Canva pricing](https://www.canva.com/pricing/). Prices and plan details may change; check the original pages before any launch.

### Price-fee calculation (illustrative scenario)

PayPal's [Mozambique merchant-fee schedule](https://www.paypal.com/mz/business/paypal-business-fees) lists domestic receipts in “all other markets” at 3.40% plus a fixed fee and most international receipts at 5.39% plus a fixed fee. The page lists a US-dollar fixed fee of $0.30.

- Hypothetical $5.99 USD international monthly charge: $5.99 × 5.39% + $0.30 ≈ $0.62 fee; about **$5.37** remains before FX/conversion, payout charges, tax, refunds, disputes, hosting, email or other costs.
- Hypothetical $3.68 USD international one-time charge: $3.68 × 5.39% + $0.30 ≈ $0.50 fee; about **$3.18** remains before those same costs.
- Five $5.99 subscriptions would produce about $26.85 after that fee assumption, just above a $25/month Supabase Pro base plan. This is a rough break-even illustration, not a sales forecast; it excludes all other operating costs and assumes a payment setup that is **not confirmed or enabled**.

These figures do not establish that PayPal will accept this merchant or product, that the fee category applies to an actual account, or that MZN payout is available. Verify account-specific fee, settlement, conversion and payout terms before using this calculation commercially.

## Backend and hosting costs

Supabase's [official pricing page](https://supabase.com/pricing) lists Free at $0 with 50,000 monthly active users, 500 MB database, 5 GB egress, 1 GB file storage, and up to two active projects. Free projects can pause after one week inactive, so Free cannot support a promise of always-on service. Supabase Pro starts at $25/month; pricing describes $10/month compute credits covering one Micro instance. Additional usage, custom SMTP, a static host/domain, and taxes may incur costs.

Menu photos are currently embedded in JSON stored in Postgres rather than a separate object-storage bucket. Menu content has an 8 MB limit and photos are compressed to 350 KB each in the browser. Provisions and backups are not configured; no cost for a production static-hosting provider or custom domain is claimed because none was selected.

## Authentication setup and limits

Supabase documents [Google OAuth setup](https://supabase.com/docs/guides/auth/social-login/auth-google) as requiring a real Google Cloud project, OAuth web client ID/secret, redirect URLs, and provider configuration. [Passwordless email](https://supabase.com/docs/guides/auth/auth-email-passwordless) supports one-use magic links and requires a configured Site URL and allowed redirects. The owner has not created credentials or an Auth project. The code uses real Supabase client methods but cannot pass provider callbacks without those configuration steps.

Do not place Google/Facebook secrets or Supabase service-role credentials in a browser build. The app's anon/publishable key is public by design; RLS is the database boundary. Configure and test production SMTP before launch; the included code does not supply an email provider.

## Payment/provider feasibility in Mozambique

### PayPal — promising marketing coverage, not confirmed for this merchant

The [PayPal Mozambique business page](https://www.paypal.com/mz/business) advertises online checkout, accepting payment methods from international markets, and recurring payments. Its [user agreement for Mozambique](https://www.paypal.com/mz/legalhub/paypal/useragreement-full) says service availability varies by country and must be checked in an account. It requires an individual to be at least 18 or the local age of majority, requires true residence/business details, and recommends a business account for commercial selling. Therefore the marketing page alone does not prove this exact account can accept cards, set up subscriptions, or withdraw proceeds to an eligible local bank.

The fee page provides a schedule (above) but fees, currency conversion, settlement and payout for this account remain unverified. No PayPal application, merchant account, or sandbox transaction was created.

### M-Pesa — local business collection is listed; web integration not verified

Vodacom's [M-Pesa page](https://www.vm.co.mz/m-pesa) lists M-Pesa for businesses, including collections, disbursements, payments, integrations and an Open API. The public page links to a tariff simulator and business services. This research did not verify merchant onboarding/documentation requirements, web checkout support for a SaaS product, fees, recurring subscription support, age/KYC rules, payout settlement for this use, or a safe sandbox. M-Pesa is not implemented.

### Other candidates

- [Stripe country/global information](https://stripe.com/global) did not provide enough accessible evidence here to confirm direct merchant and payout eligibility for a Mozambique-resident operator. Do not infer eligibility from Stripe Atlas marketing or register an entity to work around unsupported-country rules.
- Paystack documentation access returned HTTP 403 during this research. Mozambique merchant eligibility, local methods, fees, payouts, subscriptions and sandbox were not verified.
- No local provider has been confirmed end-to-end for card and recurring payments to this specific merchant.

**Decision:** leave payments disabled. The payment abstraction/data model and transaction-safe entitlement grant pathway are present, but there is no provider integration or verified webhook handler. The `create-checkout` Edge Function returns HTTP 503, UI checkout controls are disabled, and no real or simulated payment is accepted. Do not grant entitlements based on browser state.

## Age, consent, legal, and discovery limitations

The operator is under 18. PayPal requires age 18 or local age of majority. Do not bypass provider identity/age checks, misstate residence, or create an account in another person's name. Any future guardian-run merchant account must belong to a willing guardian who is the actual operator/beneficial owner, meets all platform terms, and consents; it is not configured.

Before a public paid launch, verify local business/tax and consumer obligations, privacy/data retention/account-deletion terms, billing/refund/dispute requirements, and terms for each provider with qualified local guidance. No domain, hosting account, OAuth application, merchant account, or real-user data is in use.

The practical next validation step after the owner authorizes outreach is to show the real demo privately to a small number of businesses/designers with an identifiable bilingual-menu need, ask consent before sharing more, and record objections and willingness to pay. Do not mass-message, scrape private contact details, imply customer endorsement, or claim demand from competitor listing counts.
