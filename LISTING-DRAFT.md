# Menu Leve v1.2 — unpublished product draft

**Status:** development build only. No cloud project, OAuth providers, production email, payment merchant, hosting, or domain is configured. Do not publish or sell this as a live cloud service until the launch gates in `README.md` have been completed.

**Product:** Menu Leve — bilingual online menu maker  
**Package:** `dist/menu-leve-v1.2.zip`  
**Price proposal for later testing:** $3.68 one-time per additional menu; $5.99/month subscription draft. Neither is an enabled checkout or validated market price.  
**Genuine current previews:** `previews/cover.png`, `previews/saas-home-desktop.png`, `previews/pricing-desktop.png`, `previews/editor-desktop.png`, `previews/menu-desktop.png`, `previews/menu-mobile.png`, `previews/menu-mobile-pt.png`.

## Suggested title

Menu Leve — English & Portuguese Digital Menu Maker | MZN / USD Estimates | HTML Export

## Description for review

Create and edit a digital restaurant menu in English and Portuguese. Menu Leve is a menu-making tool for cafés, restaurants, and takeaway businesses—not a food-ordering, delivery, or payment service.

Edit menu names, descriptions, categories, metical prices, and optional dish photos. Preview in either language, configure an MZN-per-USD rate and its label, and choose the currency display. USD values are estimates calculated from the rate entered by the restaurant; there is no live exchange feed. Export catalogue JSON or a standalone bilingual HTML menu that can be printed or saved as PDF from a browser.

The fictional sample café and its menu items/prices are demonstrations only. Replace them before publishing a menu.

### Features in the current code

- Bilingual interface and menu preview; translation fallback if one language is blank.
- Add/edit/reorder/delete categories and dishes, optional compressed dish photos, availability toggles.
- MZN source prices, configurable USD estimates and an explanatory rate label.
- Local sample editing with JSON import/export and portable HTML/print output.
- Supabase-ready OAuth/email-link entry, private owner-scoped projects, project saving and account deletion flow after owner configuration.
- Database-enforced one lifetime free project, one-time credits, and subscription entitlements; existing projects remain editable after subscription access ends.

### Not active or included

The cloud project and identity providers still need customer/owner credentials. Local sample edits are not cloud-saved. Purchase and subscription buttons are disabled; the payment endpoint returns an explicit unavailable response. No provider, checkout, hosting, domain, SMTP, customer support operation, food ordering, cart, WhatsApp order, delivery, or restaurant payment is included. Do not claim OAuth, cloud saving, account deletion, or payment is live until configured and end-to-end tested.

## Files and technical setup

The ZIP contains the Vite source and built `web-dist/`, Supabase migration and Edge Functions, tests, `.env.example`, README, market notes, license notice, and preview assets. The owner runs `npm ci`, applies the SQL migration, configures real Supabase settings and OAuth providers, builds the static app, and deploys both static files and Edge Functions. The free Supabase project may pause after a week of inactivity; production uptime is not promised.

## Draft price and market evidence

MenuTiger lists a $0 tier and $17, $46, and $119/month tiers on its official pricing page, but those plans bundle restaurant ordering/POS/operations and are not a like-for-like menu editor. A direct comparable price and Mozambique-specific willingness to pay remain unverified. The proposed $5.99/month is a test hypothesis, not a supported market average or final approved price.

PayPal's Mozambique fee page lists a domestic rate of 3.40% plus a fixed amount and a typical international rate of 5.39% plus a $0.30 USD fixed amount for USD receipts. If an eligible account actually received a $5.99 international transaction under that schedule, about $5.37 would remain before conversion, taxes, payout charges, refunds, and other fees. PayPal merchant/card/recurring eligibility and payout for this particular operator have not been confirmed, and the operator is under 18. Payments must remain disabled.

## Preview integrity

Images are fresh local Chrome screenshots of the implemented application, not product mockups. Home/editor/pricing screenshots show the actual current interface; public-menu captures use the fictional sample and its explicitly illustrative configured rate. The old ordering screenshot and artwork are not part of the new release. Do not add testimonials, customer logos, claimed sales, live exchange-rate claims, or “payments available” badges.

## Publication gates

Do not publish or accept payment until the operator has configured and tested Supabase Auth/redirect URLs, production SMTP, database backups/restore, account deletion, privacy and service terms, hosting cost/uptime, provider eligibility and cancellation/refund handling, age/guardian and identity requirements, and local legal/tax obligations. See `MARKET-RESEARCH.md` for source links and what remains unverified.
