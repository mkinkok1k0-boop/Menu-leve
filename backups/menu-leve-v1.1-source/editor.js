const COPY = {
  en: {
    preview: "View menu ↗", eyebrow: "LOCAL TOOL · NO ACCOUNT", title: "Edit your menu.",
    intro: "Fill in your details and download a new catalog.json. Nothing is uploaded.",
    business: "The business", nameEn: "Business name · English", namePt: "Business name · Portuguese",
    whatsapp: "WhatsApp number with international calling code", whatsappHelp: "Leave blank to disable direct sending.",
    rate: "MZN per 1 USD", rateHelp: "Set a rate yourself. USD is an estimate, not live; leave blank to show MZN only.",
    taglineEn: "Short tagline · English", taglinePt: "Short tagline · Portuguese", rateLabel: "Rate date or label",
    both: "Show MZN and USD where a rate is set", primary: "Primary currency if showing one",
    disclosure: "USD amounts are estimates based on the rate you configure. The demo rate is illustrative, not live or current. Replace it before use.",
    products: "Products and prices", productsNote: "Enter the source price in whole MZN. Add English and Portuguese text; a missing translation falls back to the other language.",
    addProduct: "+ Add product", importTitle: "Continue an existing menu",
    importNote: "Choose a current or older-format catalog.json file. It is read only in this browser.",
    importButton: "Import catalog.json", status: "When ready, download the file and replace the menu's catalog.json.",
    download: "Download catalog.json ↓", privacy: "This editor runs on your device. It does not upload or store your data on a server.",
    footer: "Menu Leve · local editing tool included",
    productEn: "Product name · English", productPt: "Product name · Portuguese",
    descriptionEn: "Description · English", descriptionPt: "Description · Portuguese",
    price: "Price (MZN)", categoryEn: "Category · English", categoryPt: "Category · Portuguese",
    available: "Available", remove: "Remove product", namePlaceholder: "Product name",
    descriptionPlaceholder: "Short description", categoryPlaceholder: "Main plates", pricePlaceholder: "0",
    errorBusiness: "Enter a business name in at least one language and add at least one product.",
    errorProduct: "Each product needs a name and category in at least one language, and a whole-number MZN price of zero or more.",
    errorPhone: "Check the international WhatsApp number, or leave the field blank.",
    errorRate: "Enter a positive MZN-per-USD rate when USD is the primary currency.",
    importError: "The file needs a business name and a list of products.",
    imported: "Menu imported: {count} products. Edit it and download the file when ready.",
    importFailed: "Could not import menu: {message}",
    downloaded: "File prepared. Replace the menu's catalog.json with this download.",
    validationFailed: "Could not prepare the catalogue: {message}"
  },
  pt: {
    preview: "Ver menu ↗", eyebrow: "FERRAMENTA LOCAL · SEM REGISTO", title: "Edite o seu menu.",
    intro: "Preencha os dados e descarregue um novo catalog.json. Nada é enviado.",
    business: "O estabelecimento", nameEn: "Nome do estabelecimento · Inglês", namePt: "Nome do estabelecimento · Português",
    whatsapp: "Número WhatsApp com indicativo internacional", whatsappHelp: "Deixe vazio para desactivar o envio directo.",
    rate: "MZN por 1 USD", rateHelp: "Configure a taxa manualmente. O USD é uma estimativa, não é actualizado em tempo real; deixe vazio para mostrar só MZN.",
    taglineEn: "Frase curta · Inglês", taglinePt: "Frase curta · Português", rateLabel: "Data ou identificação da taxa",
    both: "Mostrar MZN e USD quando houver taxa configurada", primary: "Moeda principal quando mostrar apenas uma",
    disclosure: "Os valores em USD são estimativas baseadas na taxa configurada. A taxa da demonstração é ilustrativa, não é actual nem em tempo real. Substitua-a antes de usar.",
    products: "Produtos e preços", productsNote: "Introduza o preço-base em MZN inteiros. Adicione texto em inglês e português; se faltar uma tradução, será usada a outra língua.",
    addProduct: "+ Adicionar produto", importTitle: "Continuar um menu existente",
    importNote: "Escolha um ficheiro catalog.json actual ou de formato antigo. É lido apenas neste navegador.",
    importButton: "Importar catalog.json", status: "Quando terminar, descarregue o ficheiro e substitua o catalog.json do menu.",
    download: "Descarregar catalog.json ↓", privacy: "O editor funciona no seu dispositivo e não envia nem guarda dados num servidor.",
    footer: "Menu Leve · ferramenta de edição local incluída",
    productEn: "Nome do produto · Inglês", productPt: "Nome do produto · Português",
    descriptionEn: "Descrição · Inglês", descriptionPt: "Descrição · Português",
    price: "Preço (MZN)", categoryEn: "Categoria · Inglês", categoryPt: "Categoria · Português",
    available: "Disponível", remove: "Remover produto", namePlaceholder: "Nome do produto",
    descriptionPlaceholder: "Descrição curta", categoryPlaceholder: "Pratos principais", pricePlaceholder: "0",
    errorBusiness: "Indique o nome do estabelecimento em pelo menos uma língua e adicione pelo menos um produto.",
    errorProduct: "Cada produto precisa de nome e categoria em pelo menos uma língua e preço inteiro em MZN igual ou superior a zero.",
    errorPhone: "Confirme o número WhatsApp internacional ou deixe o campo vazio.",
    errorRate: "Indique uma taxa MZN por USD positiva quando USD for a moeda principal.",
    importError: "O ficheiro precisa de ter o nome do estabelecimento e uma lista de produtos.",
    imported: "Menu importado: {count} produtos. Edite e descarregue o ficheiro quando terminar.",
    importFailed: "Não foi possível importar o menu: {message}",
    downloaded: "Ficheiro preparado. Substitua o catalog.json do menu pelo ficheiro descarregado.",
    validationFailed: "Não foi possível preparar o catálogo: {message}"
  }
};

const form = document.getElementById("menu-form");
const rows = document.getElementById("product-rows");
const statusMessage = document.getElementById("editor-status");
const editorLanguage = document.getElementById("editor-language");
let language = "en";
let rowCount = 0;

function t(key, values = {}) {
  return (COPY[language][key] || COPY.en[key] || key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

function translatedValue(value) {
  if (typeof value === "string") return { en: value, pt: value };
  return { en: String(value?.en || value?.pt || ""), pt: String(value?.pt || value?.en || "") };
}

function applyLanguage() {
  language = editorLanguage.value === "pt" ? "pt" : "en";
  document.documentElement.lang = language;
  document.title = language === "en" ? "Edit menu — Menu Leve" : "Editar menu — Menu Leve";
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll("[data-editor-key]").forEach((element) => {
    element.textContent = t(element.dataset.editorKey);
  });
  document.querySelectorAll("[data-editor-placeholder]").forEach((element) => {
    element.placeholder = t(element.dataset.editorPlaceholder);
  });
  document.querySelectorAll("[data-editor-aria]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.editorAria));
  });
}

function addField(row, { labelKey, name, value, placeholderKey, type = "text", multiline = false, maxLength = 180 }) {
  const label = document.createElement("label");
  const labelText = document.createElement("span");
  labelText.dataset.editorKey = labelKey;
  labelText.textContent = t(labelKey);
  const control = document.createElement(multiline ? "textarea" : "input");
  control.name = name;
  control.dataset.editorPlaceholder = placeholderKey;
  control.placeholder = t(placeholderKey);
  control.value = value || "";
  control.maxLength = maxLength;
  if (type === "number") {
    control.type = "number";
    control.min = "0";
    control.step = "1";
    control.inputMode = "numeric";
  }
  label.append(labelText, control);
  row.append(label);
}

function addProductRow(product = {}) {
  rowCount += 1;
  const row = document.createElement("div");
  row.className = "product-row";
  const name = translatedValue(product.name);
  const description = translatedValue(product.description);
  const category = translatedValue(product.category || product.categoryName || "");
  addField(row, { labelKey: "productEn", name: "nameEn", value: name.en, placeholderKey: "namePlaceholder", maxLength: 80 });
  addField(row, { labelKey: "productPt", name: "namePt", value: name.pt, placeholderKey: "namePlaceholder", maxLength: 80 });
  addField(row, { labelKey: "descriptionEn", name: "descriptionEn", value: description.en, placeholderKey: "descriptionPlaceholder", multiline: true });
  addField(row, { labelKey: "descriptionPt", name: "descriptionPt", value: description.pt, placeholderKey: "descriptionPlaceholder", multiline: true });
  addField(row, { labelKey: "price", name: "price", value: product.price ?? "", placeholderKey: "pricePlaceholder", type: "number" });
  addField(row, { labelKey: "categoryEn", name: "categoryEn", value: category.en, placeholderKey: "categoryPlaceholder", maxLength: 50 });
  addField(row, { labelKey: "categoryPt", name: "categoryPt", value: category.pt, placeholderKey: "categoryPlaceholder", maxLength: 50 });
  const availableLabel = document.createElement("label");
  availableLabel.className = "available-field";
  const available = document.createElement("input");
  available.name = "available";
  available.type = "checkbox";
  available.checked = product.available !== false;
  const availableText = document.createElement("span");
  availableText.dataset.editorKey = "available";
  availableText.textContent = t("available");
  availableLabel.append(available, availableText);
  row.append(availableLabel);
  const remove = document.createElement("button");
  remove.className = "remove-button";
  remove.type = "button";
  remove.dataset.editorAria = "remove";
  remove.textContent = "×";
  remove.setAttribute("aria-label", t("remove"));
  remove.addEventListener("click", () => {
    row.remove();
    if (rows.children.length === 0) addProductRow();
  });
  row.append(remove);
  rows.append(row);
}

function readProducts() {
  return [...rows.children].map((row, index) => {
    const fields = Object.fromEntries([...row.querySelectorAll("[name]")].map((field) => [field.name, field]));
    return {
      id: `menu-item-${index + 1}`,
      name: { en: fields.nameEn.value.trim(), pt: fields.namePt.value.trim() },
      description: { en: fields.descriptionEn.value.trim(), pt: fields.descriptionPt.value.trim() },
      price: Number(fields.price.value),
      category: { en: fields.categoryEn.value.trim(), pt: fields.categoryPt.value.trim() },
      available: fields.available.checked
    };
  });
}

function slug(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "category";
}

function buildCatalog() {
  const products = readProducts();
  const businessName = {
    en: document.getElementById("business-name-en").value.trim(),
    pt: document.getElementById("business-name-pt").value.trim()
  };
  if ((!businessName.en && !businessName.pt) || products.length === 0) throw new Error(t("errorBusiness"));
  if (products.some((product) =>
    (!product.name.en && !product.name.pt) || (!product.category.en && !product.category.pt) ||
    (!product.description.en && !product.description.pt) ||
    !Number.isSafeInteger(product.price) || product.price < 0
  )) throw new Error(t("errorProduct"));

  const phoneField = document.getElementById("whatsapp-number");
  const whatsappNumber = phoneField.value.replace(/\D/g, "");
  if (phoneField.value.trim() && (whatsappNumber.length < 9 || whatsappNumber.length > 15)) {
    throw new Error(t("errorPhone"));
  }
  const rateValue = document.getElementById("exchange-rate").value.trim();
  const rate = rateValue ? Number(rateValue) : null;
  const primaryCurrency = document.getElementById("primary-currency").value;
  if (primaryCurrency === "USD" && (!Number.isFinite(rate) || rate <= 0)) throw new Error(t("errorRate"));

  const categoryIds = new Map();
  const categories = [];
  for (const product of products) {
    if (!product.category.en) product.category.en = product.category.pt;
    if (!product.category.pt) product.category.pt = product.category.en;
    const key = `${product.category.en.toLocaleLowerCase()}|${product.category.pt.toLocaleLowerCase()}`;
    if (!categoryIds.has(key)) {
      let id = slug(product.category.en);
      let suffix = 2;
      while (categories.some((category) => category.id === id)) id = `${slug(product.category.en)}-${suffix++}`;
      categoryIds.set(key, id);
      categories.push({ id, name: product.category });
    }
    product.categoryId = categoryIds.get(key);
  }

  return {
    schemaVersion: 2,
    businessName: {
      en: businessName.en || businessName.pt,
      pt: businessName.pt || businessName.en
    },
    tagline: {
      en: document.getElementById("tagline-en").value.trim(),
      pt: document.getElementById("tagline-pt").value.trim()
    },
    whatsappNumber,
    notice: "",
    currencySettings: {
      exchangeRateMznPerUsd: rate,
      rateLabel: document.getElementById("rate-label").value.trim(),
      displayBothCurrencies: document.getElementById("display-both").checked,
      primaryCurrency
    },
    categories,
    products: products.map((product, index) => ({
      ...product,
      symbol: String(index + 1).padStart(2, "0")
    }))
  };
}

async function importCatalog(file) {
  try {
    const catalog = JSON.parse(await file.text());
    if (!catalog || !(catalog.businessName || catalog.business?.name) || !Array.isArray(catalog.products)) {
      throw new Error(t("importError"));
    }
    const businessName = translatedValue(catalog.businessName || catalog.business.name);
    const tagline = translatedValue(catalog.tagline || "");
    document.getElementById("business-name-en").value = businessName.en;
    document.getElementById("business-name-pt").value = businessName.pt;
    document.getElementById("tagline-en").value = tagline.en;
    document.getElementById("tagline-pt").value = tagline.pt;
    document.getElementById("whatsapp-number").value = catalog.whatsappNumber || catalog.phone || catalog.business?.whatsappNumber || "";
    const settings = catalog.currencySettings || {};
    document.getElementById("exchange-rate").value = Number.isFinite(Number(settings.exchangeRateMznPerUsd)) && Number(settings.exchangeRateMznPerUsd) > 0
      ? settings.exchangeRateMznPerUsd : "";
    document.getElementById("rate-label").value = settings.rateLabel || "";
    document.getElementById("display-both").checked = settings.displayBothCurrencies !== false;
    document.getElementById("primary-currency").value = settings.primaryCurrency === "USD" ? "USD" : "MZN";
    const categoryMap = new Map((catalog.categories || []).filter((category) => category && typeof category === "object")
      .map((category) => [String(category.id), category.name]));
    rows.replaceChildren();
    for (const product of catalog.products) {
      const category = product.category || product.categoryName || categoryMap.get(String(product.categoryId || "")) || "";
      addProductRow({ ...product, category });
    }
    if (rows.children.length === 0) addProductRow();
    statusMessage.textContent = t("imported", { count: catalog.products.length });
  } catch (error) {
    statusMessage.textContent = t("importFailed", { message: error.message });
  }
}

document.getElementById("add-product").addEventListener("click", () => addProductRow());
document.getElementById("import-file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) importCatalog(file);
});
editorLanguage.addEventListener("change", applyLanguage);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const catalog = buildCatalog();
    const blob = new Blob([`${JSON.stringify(catalog, null, 2)}\n`], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalog.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusMessage.textContent = t("downloaded");
  } catch (error) {
    statusMessage.textContent = t("validationFailed", { message: error.message });
  }
});

applyLanguage();
addProductRow();
