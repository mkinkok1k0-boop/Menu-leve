import assert from "node:assert/strict";
import test from "node:test";
import {
  buildStandaloneMenu,
  formatPrice,
  localized,
  normalizeCatalog,
  translationPair
} from "../lib/menu-domain.js";

const bilingualMenu = {
  businessName: { en: "Green Table", pt: "Mesa Verde" },
  tagline: { en: "Fresh daily", pt: "Fresco todos os dias" },
  currencySettings: {
    exchangeRateMznPerUsd: 64.1,
    rateLabel: "Test rate only",
    displayBothCurrencies: true,
    primaryCurrency: "MZN"
  },
  categories: [{ id: "mains", name: { en: "Main plates", pt: "Pratos principais" } }],
  products: [{
    id: "rice",
    name: { en: "Market rice", pt: "Arroz do mercado" },
    description: { en: "Rice and vegetables", pt: "Arroz e legumes" },
    price: 250,
    categoryId: "mains",
    available: true
  }]
};

test("translation pairs and localization fall back safely", () => {
  assert.deepEqual(translationPair("Arroz"), { en: "Arroz", pt: "Arroz" });
  assert.deepEqual(translationPair({ en: "", pt: "Arroz" }), { en: "", pt: "Arroz" });
  assert.equal(localized({ en: "", pt: "Arroz" }, "en"), "Arroz");
});

test("legacy catalogue fields load and are normalised into the current schema", () => {
  const legacy = normalizeCatalog({
    businessName: "Legacy Café",
    tagline: "Since yesterday",
    categories: ["Todos", "Pratos"],
    products: [{
      id: "legacy-rice", name: "Arroz do dia", description: "Arroz e legumes",
      price: 250, category: "Pratos"
    }]
  });
  assert.deepEqual(legacy.businessName, { en: "Legacy Café", pt: "Legacy Café" });
  assert.equal(legacy.products[0].name.en, "Arroz do dia");
  assert.equal(legacy.products[0].name.pt, "Arroz do dia");
  assert.equal(legacy.categories.length, 1);
  assert.equal(legacy.products[0].categoryId, legacy.categories[0].id);
  assert.equal(legacy.currencySettings.exchangeRateMznPerUsd, null);
});

test("price conversion is exact, configurable, and falls back to MZN", () => {
  const settings = bilingualMenu.currencySettings;
  assert.equal(formatPrice(250, settings), "250 MT · $3.90 USD");
  assert.equal(formatPrice(350, settings), "350 MT · $5.46 USD");
  assert.equal(formatPrice(2675, { ...settings, exchangeRateMznPerUsd: 1000 }), "2,675 MT · $2.68 USD");
  assert.equal(formatPrice(250, { ...settings, displayBothCurrencies: false, primaryCurrency: "USD" }), "$3.90 USD");
  assert.equal(formatPrice(250, { ...settings, exchangeRateMznPerUsd: null, primaryCurrency: "USD" }), "250 MT");
});

test("standalone HTML is bilingual, printable, and escapes embedded catalogue markup", () => {
  const malicious = structuredClone(bilingualMenu);
  malicious.businessName.en = "</title><script>window.compromised=true</script>";
  malicious.products[0].name.en = "<img src=x onerror=alert(1)>";
  const html = buildStandaloneMenu(malicious);
  assert.match(html, /Print \/ Save PDF/);
  assert.match(html, /window\.print\(\)/);
  assert.match(html, /USD amounts are estimates/);
  assert.match(html, /\\u003cscript\\u003e/);
  assert.match(html, /\\u003cimg src=x onerror=alert\(1\)\\u003e/);
});
