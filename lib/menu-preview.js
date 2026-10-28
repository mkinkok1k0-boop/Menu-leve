import { formatPrice, localized } from "./menu-domain.js";

function element(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

export function renderMenuPreview(container, catalog, language = "en") {
  container.replaceChildren();
  const header = element("header", "menu-preview-header");
  header.append(element("p", "eyebrow", "MENU"));
  header.append(element("h2", "", localized(catalog.businessName, language)));
  if (localized(catalog.tagline, language)) header.append(element("p", "muted", localized(catalog.tagline, language)));
  container.append(header);
  if (catalog.currencySettings.exchangeRateMznPerUsd &&
      (catalog.currencySettings.displayBothCurrencies || catalog.currencySettings.primaryCurrency === "USD")) {
    const note = element("p", "preview-disclosure", language === "en"
      ? `USD estimates based on configured rate: ${catalog.currencySettings.rateLabel || catalog.currencySettings.exchangeRateMznPerUsd}.`
      : `Estimativas em USD com base na taxa configurada: ${catalog.currencySettings.rateLabel || catalog.currencySettings.exchangeRateMznPerUsd}.`);
    container.append(note);
  }
  for (const category of catalog.categories) {
    const dishes = catalog.products.filter((product) => product.available && product.categoryId === category.id);
    if (!dishes.length) continue;
    const section = element("section", "preview-category");
    section.append(element("h3", "", localized(category.name, language)));
    for (const product of dishes) {
      const row = element("article", "preview-item");
      if (product.image) {
        const image = document.createElement("img");
        image.src = product.image;
        image.alt = localized(product.name, language);
        row.append(image);
      } else {
        row.append(element("span", "dish-symbol", product.symbol || "◉"));
      }
      const detail = element("div", "preview-item-details");
      detail.append(element("strong", "", localized(product.name, language)));
      detail.append(element("p", "muted", localized(product.description, language)));
      row.append(detail, element("span", "preview-price", formatPrice(product.price, catalog.currencySettings, language)));
      section.append(row);
    }
    container.append(section);
  }
  if (!catalog.products.some((product) => product.available)) {
    container.append(element("p", "muted", language === "en" ? "Add a dish to preview your menu." : "Adicione um prato para pré-visualizar o menu."));
  }
}
