const COPY = {
  en: {
    skip: "Skip to menu", home: "Home", topnote: "DIGITAL MENU · MOZAMBIQUE",
    eyebrow: "MADE WITH CARE, SERVED WITH FLAVOUR", explore: "Explore the menu",
    art: "GOOD · SIMPLE · LOCAL", notice: "Choose with care", menu: "Our menu",
    search: "Search the menu", searchPlaceholder: "Search…", filter: "Filter by category",
    all: "All", availableOne: "item available", availableMany: "items available",
    empty: "No items found. Try a different search.", add: "Add {name} to order",
    how: "How to order", choose: "Choose.", chooseText: "Add your favourites.",
    order: "Order.", orderText: "Confirm on WhatsApp.", back: "Back to menu ↑",
    itemsOne: "item in order", itemsMany: "items in order", viewOrder: "View order",
    yourChoice: "YOUR SELECTION", yourOrder: "Your order", close: "Close",
    total: "Estimated total", checkout: "Continue to WhatsApp",
    copy: "Copy order message", decrease: "Decrease {name}", increase: "Increase {name}",
    added: "Added to order", whatsappHelp: "WhatsApp will open with your order summary. Confirm availability, collection/delivery and payment directly with the restaurant.",
    configureHelp: "Demo: set the restaurant WhatsApp number in catalog.json to enable direct sending.",
    copyHelp: "Message ready to copy. To send directly with WhatsApp, set the restaurant number in catalog.json.",
    copied: "Message copied", copyUnavailable: "Automatic copying is unavailable in this browser",
    manualCopy: "Copy this message manually:\n{message}",
    orderIntro: "Hello! I would like to place this order with {name}:",
    totalLine: "Estimated total: {total}",
    confirm: "Could you confirm availability, collection/delivery and payment?",
    usdDisclosure: "USD amounts are estimates based on the exchange rate configured by the restaurant ({rate}); this is not a live conversion.",
    noRateDisclosure: "USD estimates are unavailable until the restaurant configures an MZN-per-USD exchange rate.",
    mznOnlyDisclosure: "Prices are displayed in MZN only; USD estimates are turned off in this menu.",
    failedTitle: "Menu could not be loaded",
    invalidCatalog: "catalog.json is missing required fields. Check the file.",
    fetchError: "Could not load catalog.json ({status}).",
    loadError: "Could not load menu: {message}"
  },
  pt: {
    skip: "Saltar para o menu", home: "Início", topnote: "MENU DIGITAL · MOÇAMBIQUE",
    eyebrow: "FEITO COM CUIDADO, SERVIDO COM SABOR", explore: "Explorar o menu",
    art: "BOM · SIMPLES · LOCAL", notice: "Escolha com calma", menu: "O nosso menu",
    search: "Pesquisar no menu", searchPlaceholder: "Pesquisar…", filter: "Filtrar por categoria",
    all: "Todos", availableOne: "opção disponível", availableMany: "opções disponíveis",
    empty: "Não encontrámos opções. Tente outra pesquisa.", add: "Adicionar {name} ao pedido",
    how: "Como encomendar", choose: "Escolha.", chooseText: "Adicione os seus favoritos.",
    order: "Encomende.", orderText: "Confirme pelo WhatsApp.", back: "Voltar ao menu ↑",
    itemsOne: "item no pedido", itemsMany: "itens no pedido", viewOrder: "Ver pedido",
    yourChoice: "A SUA ESCOLHA", yourOrder: "O seu pedido", close: "Fechar",
    total: "Total estimado", checkout: "Continuar para o WhatsApp",
    copy: "Copiar mensagem do pedido", decrease: "Diminuir {name}", increase: "Aumentar {name}",
    added: "Adicionado ao pedido", whatsappHelp: "O WhatsApp abrirá com o resumo do pedido. Confirme a disponibilidade, o levantamento/entrega e o pagamento directamente com o estabelecimento.",
    configureHelp: "Demonstração: configure o número WhatsApp do estabelecimento em catalog.json para activar o envio directo.",
    copyHelp: "Mensagem pronta para copiar. Para enviar directamente pelo WhatsApp, configure o número do estabelecimento em catalog.json.",
    copied: "Mensagem copiada", copyUnavailable: "A cópia automática não está disponível neste navegador",
    manualCopy: "Copie manualmente esta mensagem:\n{message}",
    orderIntro: "Olá! Gostaria de fazer este pedido para {name}:",
    totalLine: "Total estimado: {total}",
    confirm: "Podem confirmar a disponibilidade, o levantamento/entrega e o pagamento?",
    usdDisclosure: "Os valores em USD são estimativas baseadas na taxa MZN por USD configurada pelo estabelecimento ({rate}); não é uma conversão em tempo real.",
    noRateDisclosure: "As estimativas em USD ficam disponíveis depois de o estabelecimento configurar a taxa de câmbio MZN por USD.",
    mznOnlyDisclosure: "Os preços são apresentados apenas em MZN; as estimativas em USD estão desactivadas neste menu.",
    failedTitle: "Não foi possível carregar o menu",
    invalidCatalog: "catalog.json não tem os campos necessários. Verifique o ficheiro.",
    fetchError: "Não foi possível carregar catalog.json ({status}).",
    loadError: "Não foi possível carregar o menu: {message}"
  }
};

const state = { catalog: null, language: "en", category: "all", search: "", cart: new Map() };
const elements = Object.fromEntries([
  "business-name", "tagline", "footer-name", "demo-notice", "categories", "search",
  "result-count", "product-list", "cart-bar", "cart-count", "cart-label",
  "cart-total", "open-cart", "cart-dialog", "close-cart", "cart-items",
  "dialog-total", "order-help", "checkout", "copy-order", "toast",
  "language-select", "currency-note"
].map((id) => [id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), document.getElementById(id)]));
let toastTimer;
let orderMessage = "";

function t(key, values = {}) {
  return (COPY[state.language][key] || COPY.en[key] || key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

function localized(value) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  const preferred = value[state.language];
  const fallback = value[state.language === "en" ? "pt" : "en"];
  return String(preferred || fallback || "");
}

function translationPair(value) {
  if (typeof value === "string") return { en: value, pt: value };
  return { en: String(value?.en || value?.pt || ""), pt: String(value?.pt || value?.en || "") };
}

function formatMzn(value) {
  const locale = state.language === "pt" ? "pt-MZ" : "en-US";
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)} MT`;
}

function formatUsd(value) {
  return `${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value)} USD`;
}

function formatPrice(value) {
  const settings = state.catalog.currencySettings;
  const rate = settings.exchangeRateMznPerUsd;
  const mzn = formatMzn(value);
  const usd = Number.isFinite(rate) && rate > 0 ? formatUsd(Math.round((value / rate + Number.EPSILON) * 100) / 100) : "";
  if (settings.displayBothCurrencies && usd) return `${mzn} · ${usd}`;
  if (settings.primaryCurrency === "USD" && usd) return usd;
  return mzn;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("visible"), 2400);
}

function applyLanguage() {
  document.documentElement.lang = state.language;
  document.title = `${localized(state.catalog.businessName)} — ${state.language === "en" ? "Digital menu" : "Menu digital"}`;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    element.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.i18nAria));
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
  });
  elements.businessName.textContent = localized(state.catalog.businessName);
  elements.tagline.textContent = localized(state.catalog.tagline);
  elements.footerName.textContent = localized(state.catalog.businessName);
  elements.demoNotice.textContent = localized(state.catalog.notice);
  elements.demoNotice.hidden = !localized(state.catalog.notice);
  const { exchangeRateMznPerUsd: rate, rateLabel, displayBothCurrencies, primaryCurrency } = state.catalog.currencySettings;
  elements.currencyNote.textContent = rate
    ? (displayBothCurrencies || primaryCurrency === "USD"
      ? t("usdDisclosure", { rate: rateLabel || String(rate) })
      : t("mznOnlyDisclosure"))
    : t("noRateDisclosure");
  renderCategories();
  renderProducts();
  renderCart();
}

function visibleProducts() {
  const query = state.search.trim().toLocaleLowerCase(state.language);
  return state.catalog.products.filter((product) => {
    const matchesCategory = state.category === "all" || product.categoryId === state.category;
    const searchable = `${localized(product.name)} ${localized(product.description)} ${localized(product.category)}`;
    const matchesSearch = !query || searchable.toLocaleLowerCase(state.language).includes(query);
    return product.available && matchesCategory && matchesSearch;
  });
}

function renderCategories() {
  elements.categories.replaceChildren();
  const all = makeElement("button", "category-button", t("all"));
  all.type = "button";
  all.setAttribute("aria-pressed", String(state.category === "all"));
  all.addEventListener("click", () => {
    state.category = "all";
    renderCategories();
    renderProducts();
  });
  elements.categories.append(all);
  for (const category of state.catalog.categories) {
    const button = makeElement("button", "category-button", localized(category.name));
    button.type = "button";
    button.setAttribute("aria-pressed", String(state.category === category.id));
    button.addEventListener("click", () => {
      state.category = category.id;
      renderCategories();
      renderProducts();
    });
    elements.categories.append(button);
  }
}

function renderProducts() {
  const products = visibleProducts();
  elements.productList.replaceChildren();
  elements.resultCount.textContent = `${products.length} ${products.length === 1 ? t("availableOne") : t("availableMany")}`;
  if (products.length === 0) {
    elements.productList.append(makeElement("p", "empty-state", t("empty")));
    return;
  }
  for (const product of products) {
    const card = makeElement("article", "product-card");
    const art = makeElement("div", "product-art", product.symbol);
    art.setAttribute("aria-hidden", "true");
    const info = makeElement("div", "product-info");
    const name = localized(product.name);
    info.append(makeElement("h3", "", name));
    info.append(makeElement("p", "", localized(product.description)));
    info.append(makeElement("span", "product-price", formatPrice(product.price)));
    const add = makeElement("button", "add-button", "+");
    add.type = "button";
    add.setAttribute("aria-label", t("add", { name }));
    add.addEventListener("click", () => changeQuantity(product.id, 1));
    card.append(art, info, add);
    elements.productList.append(card);
  }
}

function cartEntries() {
  return [...state.cart.entries()]
    .map(([id, quantity]) => ({ product: state.catalog.products.find((item) => item.id === id), quantity }))
    .filter((entry) => entry.product);
}

function cartTotal() {
  return cartEntries().reduce((total, entry) => total + entry.product.price * entry.quantity, 0);
}

function changeQuantity(id, change) {
  const next = (state.cart.get(id) || 0) + change;
  if (next > 0) state.cart.set(id, next);
  else state.cart.delete(id);
  renderCart();
  if (change > 0) showToast(t("added"));
}

function renderCart() {
  if (!state.catalog) return;
  const entries = cartEntries();
  const count = entries.reduce((total, entry) => total + entry.quantity, 0);
  elements.cartBar.hidden = count === 0;
  elements.cartCount.textContent = String(count);
  elements.cartLabel.textContent = count === 1 ? t("itemsOne") : t("itemsMany");
  elements.cartTotal.textContent = formatPrice(cartTotal());
  elements.dialogTotal.textContent = formatPrice(cartTotal());
  elements.cartItems.replaceChildren();
  for (const { product, quantity } of entries) {
    const line = makeElement("div", "cart-line");
    const info = makeElement("div");
    const name = localized(product.name);
    info.append(makeElement("h3", "", name));
    info.append(makeElement("span", "cart-line-price", `${quantity} × ${formatPrice(product.price)} · ${formatPrice(quantity * product.price)}`));
    const controls = makeElement("div", "quantity-controls");
    const decrease = makeElement("button", "", "−");
    decrease.type = "button";
    decrease.setAttribute("aria-label", t("decrease", { name }));
    decrease.addEventListener("click", () => changeQuantity(product.id, -1));
    const amount = makeElement("span", "", String(quantity));
    const increase = makeElement("button", "", "+");
    increase.type = "button";
    increase.setAttribute("aria-label", t("increase", { name }));
    increase.addEventListener("click", () => changeQuantity(product.id, 1));
    controls.append(decrease, amount, increase);
    line.append(info, controls);
    elements.cartItems.append(line);
  }
  const hasPhone = Boolean(state.catalog.whatsappNumber);
  elements.orderHelp.textContent = hasPhone ? t("whatsappHelp") : t("configureHelp");
  elements.checkout.textContent = `${hasPhone ? t("checkout") : (state.language === "en" ? "View order message" : "Ver mensagem do pedido")} ↗`;
}

function buildOrderMessage() {
  const lines = cartEntries().map(({ product, quantity }) =>
    `• ${quantity} × ${localized(product.name)} — ${formatPrice(quantity * product.price)}`
  );
  const business = localized(state.catalog.businessName);
  const rate = state.catalog.currencySettings;
  const disclosure = rate.exchangeRateMznPerUsd && (rate.displayBothCurrencies || rate.primaryCurrency === "USD")
    ? t("usdDisclosure", { rate: rate.rateLabel || String(rate.exchangeRateMznPerUsd) })
    : "";
  return [
    t("orderIntro", { name: business }),
    "",
    ...lines,
    "",
    t("totalLine", { total: formatPrice(cartTotal()) }),
    disclosure,
    "",
    t("confirm")
  ].filter((line, index, all) => line || (index > 0 && all[index - 1] !== "")).join("\n");
}

async function copyOrder() {
  try {
    await navigator.clipboard.writeText(orderMessage);
    showToast(t("copied"));
  } catch {
    elements.orderHelp.textContent = t("manualCopy", { message: orderMessage });
    elements.orderHelp.style.whiteSpace = "pre-line";
    showToast(t("copyUnavailable"));
  }
}

function beginCheckout() {
  if (state.cart.size === 0) return;
  orderMessage = buildOrderMessage();
  const phone = state.catalog.whatsappNumber.replace(/\D/g, "");
  if (phone) {
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(orderMessage)}`, "_blank", "noopener,noreferrer");
  } else {
    elements.copyOrder.hidden = false;
    elements.orderHelp.textContent = t("copyHelp");
  }
}

function normalizeCatalog(catalog) {
  if (!catalog || !(catalog.businessName || catalog.business?.name) ||
      !Array.isArray(catalog.products) || !Array.isArray(catalog.categories)) {
    throw new Error(t("invalidCatalog"));
  }
  const rawCategories = catalog.categories.filter((category) => {
    return !(typeof category === "string" && category.toLocaleLowerCase() === "todos");
  });
  const categories = rawCategories.map((category, index) => typeof category === "string"
    ? { id: `legacy-${index}`, name: { en: category, pt: category }, legacyName: category }
    : { id: String(category.id || `category-${index + 1}`), name: translationPair(category.name) });
  const products = catalog.products.filter((product) =>
    product && typeof product.id === "string" && Number.isFinite(Number(product.price)) &&
    Number(product.price) >= 0
  ).map((product) => {
    const oldCategory = typeof product.category === "string" ? product.category : "";
    const category = typeof product.category === "object" && product.category
      ? translationPair(product.category)
      : translationPair(product.categoryName || oldCategory);
    const matchingCategory = categories.find((item) =>
      item.id === String(product.categoryId || "") || item.legacyName === oldCategory ||
      (localized(item.name) && (item.name.en === category.en || item.name.pt === category.pt))
    );
    let resolvedCategory = matchingCategory;
    if (!resolvedCategory) {
      resolvedCategory = { id: `category-${categories.length + 1}`, name: category };
      categories.push(resolvedCategory);
    }
    return {
      id: product.id,
      name: translationPair(product.name),
      description: translationPair(product.description),
      price: Number(product.price),
      categoryId: String(product.categoryId || resolvedCategory.id),
      category: translationPair(product.category || category),
      symbol: String(product.symbol || "◉"),
      available: product.available !== false
    };
  });
  const rawSettings = catalog.currencySettings || {};
  const rawRate = Number(rawSettings.exchangeRateMznPerUsd);
  const rate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : null;
  return {
    businessName: translationPair(catalog.businessName || catalog.business?.name),
    tagline: translationPair(catalog.tagline),
    whatsappNumber: String(catalog.whatsappNumber || catalog.phone || catalog.business?.whatsappNumber || "").replace(/\D/g, ""),
    notice: translationPair(catalog.notice || ""),
    categories,
    products,
    currencySettings: {
      exchangeRateMznPerUsd: rate,
      rateLabel: String(rawSettings.rateLabel || ""),
      displayBothCurrencies: rawSettings.displayBothCurrencies !== false,
      primaryCurrency: rawSettings.primaryCurrency === "USD" ? "USD" : "MZN"
    }
  };
}

async function start() {
  elements.languageSelect.addEventListener("change", () => {
    state.language = elements.languageSelect.value === "pt" ? "pt" : "en";
    applyLanguage();
  });
  try {
    const response = await fetch("./catalog.json");
    if (!response.ok) throw new Error(t("fetchError", { status: response.status }));
    state.catalog = normalizeCatalog(await response.json());
    applyLanguage();
  } catch (error) {
    document.getElementById("menu-heading").textContent = t("failedTitle");
    elements.productList.replaceChildren(makeElement("p", "empty-state", t("loadError", { message: error.message })));
  }
}

elements.search.addEventListener("input", (event) => {
  state.search = event.target.value;
  renderProducts();
});
elements.openCart.addEventListener("click", () => elements.cartDialog.showModal());
elements.closeCart.addEventListener("click", () => elements.cartDialog.close());
elements.cartDialog.addEventListener("click", (event) => {
  if (event.target === elements.cartDialog) elements.cartDialog.close();
});
elements.checkout.addEventListener("click", beginCheckout);
elements.copyOrder.addEventListener("click", copyOrder);

start();
