# Menu Leve

Menu Leve is a lightweight, editable bilingual digital-menu template for restaurants, cafés and takeaway businesses. Visitors can switch between English and Portuguese, search and filter the menu, add quantities to an order, and prepare a WhatsApp message. Prices are entered in MZN; optional USD amounts are estimates using a rate the restaurant configures. The sample restaurant and all sample prices are fictional.

## Included

- Responsive, text-based HTML menu and local catalogue editor.
- English / Português interface and bilingual business, product, description and category fields. Missing translations fall back to the other language.
- Search, category filters, quantity controls, cart totals and WhatsApp order links or a copy-message fallback.
- MZN source prices, optional USD estimates, a restaurant-editable MZN-per-USD rate and its date/label.
- Import and export of `catalog.json`; the reader supports the previous single-language catalogue format.
- No JavaScript libraries, external assets, tracking, paid APIs or subscriptions.

The menu is not a point-of-sale or payment system. It does not include hosting, a domain, online payments, delivery, inventory, real food photography or customer support from third parties.

## Run the demonstration on Linux Mint

Python 3 and a modern browser are sufficient; no packages need installing.

```bash
cd ~/first-income-project
python3 -m http.server --bind 127.0.0.1 8000
```

Open <http://localhost:8000>. Stop the local server with `Ctrl+C`. The menu uses `fetch()` to load `catalog.json`, so serve the folder over HTTP rather than opening `index.html` directly. The editor can be opened at <http://localhost:8000/editor.html> or directly as a file.

## Configure a restaurant menu

1. Open `editor.html`; choose the editor's interface language in the top-right selector.
2. Enter the business name and optional tagline in English and Portuguese. For each product, fill at least one language for its name, description and category; the menu uses the available language as a fallback. Set the whole-number MZN source price and availability.
3. Add the restaurant's WhatsApp number in international format using digits only (for example, Mozambique country code `258` followed by the confirmed number). Leave it blank to use the order-message copy fallback. Confirm the number with its owner.
4. Enter the restaurant's MZN-per-USD rate if USD estimates are wanted. Set its date or explanatory label, and choose whether to show both currencies or just the primary currency. The sample rate is explicitly illustrative, not current; replace it using a source/date the restaurant trusts. No rate is fetched or updated automatically. Blank/invalid rates do not produce USD prices.
5. Import a current or older `catalog.json` to continue editing it, or edit the sample. Download the new `catalog.json` and replace the file alongside `index.html`.
6. Serve the menu locally and verify both languages, products, prices, phone number and order wording before the restaurant publishes it. Use `LICENSE.txt` for the permitted project scope.

MZN is the source price. USD is rounded to two decimal places from `MZN price ÷ configured MZN per USD`. For example, at an explicitly illustrative 64.10 MZN/USD, 250 MT is approximately $3.90 USD. This is a calculation using the configured figure, not a live exchange quote or financial advice. The menu displays a disclosure beside the menu and includes it in the order message when USD estimates are active. MZN uses whole meticais; USD formatting uses two decimal places.

The editor reads imported files in the browser and downloads the updated catalogue; it does not upload menu data or save it on a server. The public-menu page requires a web host that serves static HTML/JSON. Hosting and domain are not included.

## Test and package

Quick syntax checks:

```bash
python3 -m json.tool catalog.json >/dev/null
node --check app.js
node --check editor.js
```

For a manual functional check, start the server, switch between English and Português, search in each language, filter categories, add/remove quantities, inspect both price amounts and the total, and prepare the WhatsApp message. In the editor, change languages without losing form data, edit bilingual fields and currency options, export, re-import, and verify the settings. Importing an older single-language catalogue should copy its available text to both language fields. This release was additionally checked in local Chrome against the same flows; no browser test dependency is included in the buyer ZIP.

For the seller/maintainer, rebuild the distributable from the full source-project folder (the buyer ZIP does not include the packaging script):

```bash
python3 package.py
```

The bilingual buyer download is `dist/menu-leve-v1.1.zip`. The previous `dist/menu-leve-v1.0.zip` is left untouched as the original Portuguese-only release and is not the current product. The v1.1 ZIP contains the menu, catalogue editor, catalogue example, README and licence. Seller listing images are maintained separately in `previews/` in the full source project; they are not in the buyer ZIP. The UI captures show the implemented interface and illustrative demo rate, not customer photos.

## Delivery and support

Deliver the ZIP after payment is confirmed through a method and account eligible for both parties. Ask the buyer to provide their bilingual text, prices, currency-rate source/date and confirmed WhatsApp number. The buyer can edit the catalogue, test locally, and publish it on their own static web host. Suggested included support is limited to 30 days for reproducible defects in the files supplied; new features, content, hosting and ongoing support are not included.

No listing is published and no buyer has been contacted. Review platform eligibility, age/guardian requirements, payout method, fees, taxes and the license before offering the product.

## Licence

`LICENSE.txt` grants one non-exclusive commercial use for one final establishment/project. It does not permit redistribution or resale of the editable template as a competing reusable product. Review the full terms before purchase/use.
