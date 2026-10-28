export const MAX_MENU_BYTES = 8 * 1024 * 1024;
export const MAX_ITEMS = 100;
export const MAX_CATEGORIES = 30;
const IMAGE_DATA_URL = /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/;

export function translationPair(value) {
  if (typeof value === "string") return { en: value.trim(), pt: value.trim() };
  return {
    en: String(value?.en ?? value?.pt ?? "").trim(),
    pt: String(value?.pt ?? value?.en ?? "").trim()
  };
}

export function localized(value, language = "en") {
  const pair = translationPair(value);
  return pair[language] || pair[language === "en" ? "pt" : "en"] || "";
}

export function normalizeCatalog(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Catalogue must be a JSON object.");
  }
  if (!Array.isArray(input.products) || !Array.isArray(input.categories)) {
    throw new Error("Catalogue needs product and category arrays.");
  }
  if (input.products.length > MAX_ITEMS || input.categories.length > MAX_CATEGORIES) {
    throw new Error(`A menu is limited to ${MAX_ITEMS} dishes and ${MAX_CATEGORIES} categories.`);
  }

  const categoryNames = new Map();
  const categories = input.categories
    .filter((category) => !(typeof category === "string" && category.toLowerCase() === "todos"))
    .map((category, index) => {
      const name = translationPair(typeof category === "string" ? category : category?.name);
      const id = String(typeof category === "string" ? `category-${index + 1}` : category?.id || `category-${index + 1}`);
      if (!name.en && !name.pt) return null;
      categoryNames.set(id, name);
      return { id, name };
    })
    .filter(Boolean);

  const usedIds = new Set();
  const products = input.products.map((product, index) => {
    if (!product || typeof product !== "object" || Array.isArray(product)) {
      throw new Error(`Dish ${index + 1} is invalid.`);
    }
    const id = String(product.id || `dish-${index + 1}`);
    if (usedIds.has(id)) throw new Error(`Dish IDs must be unique: ${id}.`);
    usedIds.add(id);
    const price = Number(product.price);
    if (!Number.isSafeInteger(price) || price < 0) {
      throw new Error(`Dish ${index + 1} must have a whole-number MZN price.`);
    }
    const name = translationPair(product.name);
    const description = translationPair(product.description);
    if (!name.en && !name.pt) throw new Error(`Dish ${index + 1} needs a name.`);
    const categoryId = String(product.categoryId || "");
    const category = categoryNames.get(categoryId) || translationPair(product.category || product.categoryName || "");
    if (!category.en && !category.pt) throw new Error(`Dish ${index + 1} needs a category.`);
    if (!categoryNames.has(categoryId)) {
      const matched = categories.find((entry) => entry.name.en === category.en && entry.name.pt === category.pt);
      if (matched) product.categoryId = matched.id;
      else {
        const newId = categoryId || `category-${categories.length + 1}`;
        if (categories.length >= MAX_CATEGORIES) throw new Error(`A menu is limited to ${MAX_CATEGORIES} categories.`);
        categories.push({ id: newId, name: category });
        categoryNames.set(newId, category);
        product.categoryId = newId;
      }
    }
    const image = typeof product.image === "string" && IMAGE_DATA_URL.test(product.image) ? product.image : "";
    return {
      id,
      name,
      description,
      price,
      categoryId: String(product.categoryId || categoryId || categories.at(-1).id),
      category: translationPair(categoryNames.get(String(product.categoryId || categoryId)) || category),
      available: product.available !== false,
      image,
      symbol: String(product.symbol || "◉")
    };
  });

  const settings = input.currencySettings && typeof input.currencySettings === "object"
    ? input.currencySettings : {};
  const rawRate = settings.exchangeRateMznPerUsd;
  const rate = rawRate === null || rawRate === "" ? null : Number(rawRate);
  const currencySettings = {
    exchangeRateMznPerUsd: Number.isFinite(rate) && rate > 0 ? rate : null,
    rateLabel: String(settings.rateLabel || "").slice(0, 100),
    displayBothCurrencies: settings.displayBothCurrencies !== false,
    primaryCurrency: settings.primaryCurrency === "USD" ? "USD" : "MZN"
  };
  const catalog = {
    schemaVersion: 2,
    businessName: translationPair(input.businessName || input.business?.name || "Untitled menu"),
    tagline: translationPair(input.tagline || ""),
    currencySettings,
    categories,
    products
  };
  if (!catalog.businessName.en && !catalog.businessName.pt) {
    throw new Error("Add a business or menu name.");
  }
  const bytes = new TextEncoder().encode(JSON.stringify(catalog)).byteLength;
  if (bytes > MAX_MENU_BYTES) throw new Error("This menu is larger than the 8 MB project limit.");
  return catalog;
}

export function formatPrice(value, currencySettings, language = "en") {
  const mzn = `${new Intl.NumberFormat(language === "pt" ? "pt-MZ" : "en-US", { maximumFractionDigits: 0 }).format(value)} MT`;
  const rate = currencySettings?.exchangeRateMznPerUsd;
  const usd = Number.isFinite(rate) && rate > 0
    ? `${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Math.round((value / rate + Number.EPSILON) * 100) / 100)} USD`
    : "";
  if (currencySettings?.displayBothCurrencies && usd) return `${mzn} · ${usd}`;
  if (currencySettings?.primaryCurrency === "USD" && usd) return usd;
  return mzn;
}

function scriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function buildStandaloneMenu(input) {
  const catalog = normalizeCatalog(input);
  const serialized = scriptJson(catalog);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="A bilingual digital menu.">
<title>${escapeHtml(localized(catalog.businessName))} — Menu</title>
<style>
:root{color-scheme:light;--ink:#24312b;--muted:#65726a;--paper:#f5f4ed;--card:#fffefa;--green:#355b45;--line:#dfdfd4;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink)}.wrap{width:min(980px,calc(100% - 32px));margin:auto}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:20px 0;border-bottom:1px solid var(--line)}
header strong{font:400 clamp(25px,5vw,40px)/1.05 Georgia,serif}select{padding:10px;border:1px solid var(--line);border-radius:6px;background:white;color:var(--ink)}
.tagline{color:var(--muted);line-height:1.6}.notice{color:var(--muted);font-size:.84rem;line-height:1.5}
section{margin:30px 0}h2{font:400 27px Georgia,serif;border-bottom:1px solid var(--line);padding-bottom:10px}
.items{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.item{display:grid;grid-template-columns:84px 1fr;gap:15px;align-items:center;padding:14px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
.item img,.placeholder{width:84px;height:84px;object-fit:cover;border-radius:6px;background:#e8ecdf}.placeholder{display:grid;place-items:center;color:#687b5c;font:26px Georgia,serif}
h3{font:400 20px/1.2 Georgia,serif;margin:0 0 6px}.description{color:var(--muted);font-size:14px;line-height:1.5;margin:0}.price{font-weight:700;color:var(--green);font-size:14px;margin:9px 0 0}
.disclosure{font-size:12px;color:var(--muted);line-height:1.5}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.print{display:block;margin:20px 0;padding:10px 13px;border:1px solid var(--line);background:white;color:var(--green);cursor:pointer}footer{padding:20px 0;border-top:1px solid var(--line);color:var(--muted);font-size:12px}
@media(max-width:620px){.items{grid-template-columns:1fr}.item{grid-template-columns:72px 1fr}.item img,.placeholder{width:72px;height:72px}}
@media print{body{background:white}.wrap{width:100%}header{padding-top:0}.item{break-inside:avoid}.language,.print{display:none}.item{box-shadow:none}}
</style>
</head>
<body><div class="wrap"><header><strong id="business"></strong><label class="language"><span class="sr-only">Language</span><select id="language"><option value="en">English</option><option value="pt">Português</option></select></label></header><button class="print" type="button" onclick="window.print()">Print / Save PDF</button><p class="tagline" id="tagline"></p><p class="notice" id="notice"></p><main id="menu"></main><footer id="footer"></footer></div>
<script>
const catalog=${serialized};
function tr(value,lang){if(typeof value==="string")return value;return value?.[lang]||value?.[lang==="en"?"pt":"en"]||""}
function price(value,lang){const c=catalog.currencySettings,m=new Intl.NumberFormat(lang==="pt"?"pt-MZ":"en-US",{maximumFractionDigits:0}).format(value)+" MT",r=c.exchangeRateMznPerUsd,u=r>0?"$"+(Math.round((value/r+Number.EPSILON)*100)/100).toFixed(2)+" USD":"";return c.displayBothCurrencies&&u?m+" · "+u:c.primaryCurrency==="USD"&&u?u:m}
function render(){const lang=document.getElementById("language").value;document.documentElement.lang=lang;document.getElementById("language").setAttribute("aria-label",lang==="en"?"Menu language":"Idioma do menu");document.querySelector(".language .sr-only").textContent=lang==="en"?"Language":"Idioma";document.querySelector(".print").textContent=lang==="en"?"Print / Save PDF":"Imprimir / Guardar PDF";document.getElementById("business").textContent=tr(catalog.businessName,lang);document.getElementById("tagline").textContent=tr(catalog.tagline,lang);document.getElementById("footer").textContent=lang==="en"?"Menu created with Menu Leve":"Menu criado com Menu Leve";const rate=catalog.currencySettings;document.getElementById("notice").textContent=rate.exchangeRateMznPerUsd?(lang==="en"?"USD amounts are estimates based on the configured rate ("+(rate.rateLabel||rate.exchangeRateMznPerUsd)+"); not a live conversion.":"Os valores em USD são estimativas baseadas na taxa configurada ("+(rate.rateLabel||rate.exchangeRateMznPerUsd)+"); não são actualizados em tempo real."): "";const main=document.getElementById("menu");main.replaceChildren();for(const category of catalog.categories){const dishes=catalog.products.filter(p=>p.available&&p.categoryId===category.id);if(!dishes.length)continue;const section=document.createElement("section"),heading=document.createElement("h2"),items=document.createElement("div");heading.textContent=tr(category.name,lang);items.className="items";for(const dish of dishes){const card=document.createElement("article"),body=document.createElement("div"),name=document.createElement("h3"),desc=document.createElement("p"),amount=document.createElement("p");card.className="item";if(dish.image){const image=document.createElement("img");image.src=dish.image;image.alt=tr(dish.name,lang);card.append(image)}else{const placeholder=document.createElement("span");placeholder.className="placeholder";placeholder.setAttribute("aria-hidden","true");placeholder.textContent=dish.symbol;card.append(placeholder)}name.textContent=tr(dish.name,lang);desc.className="description";desc.textContent=tr(dish.description,lang);amount.className="price";amount.textContent=price(dish.price,lang);body.append(name,desc,amount);card.append(body);items.append(card)}section.append(heading,items);main.append(section)}}
document.getElementById("language").addEventListener("change",render);render();
</script></body></html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}
