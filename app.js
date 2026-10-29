import { createClient } from "@supabase/supabase-js";
import sampleData from "./catalog.json";
import {
  buildStandaloneMenu,
  formatPrice,
  localized,
  normalizeCatalog,
  translationPair
} from "./lib/menu-domain.js";
import { renderMenuPreview } from "./lib/menu-preview.js";

const COPY = {
  en: {
    navMenus: "My menus", navPlans: "Plans", navAccount: "Account", signOut: "Sign out",
    heroEyebrow: "YOUR MENU, MADE YOUR WAY", heroTitle: "A clear menu.\nA simple editor.",
    heroText: "Create a bilingual digital menu, save your work, and export a standalone page ready to print or share.",
    getStarted: "Get started", viewExample: "View example menu ↗", freeTrialLine: "Your first menu is free. No card required.",
    previewLabel: "BILINGUAL MENU PREVIEW", sampleRateNote: "Illustrative exchange rate only — not current.",
    ratePlaceholder: "Leave blank for MZN only",
    authEyebrow: "SAVE YOUR WORK ONLINE", authTitle: "Sign in to your workspace.",
    authNeedsConfig: "Cloud sign-in is not configured yet. Follow the owner setup guide before using online accounts.",
    authReady: "Use an identity provider or request a secure one-time email link.",
    continueGoogle: "Continue with Google", continueFacebook: "Continue with Facebook",
    emailLabel: "Or get a sign-in link by email", sendLink: "Send link",
    authPrivacy: "Your projects are private to your account. Menu Leve does not collect food orders or customer payments.",
    emailSent: "If this address can sign in, a one-time link has been sent. Check your inbox.",
    authError: "Sign-in could not start: {message}", emailError: "Could not send the sign-in link: {message}",
    signedOut: "You are signed out.", oauthMissing: "This sign-in provider is not enabled in the Supabase project.",
    workspaceEyebrow: "YOUR WORKSPACE", myMenus: "My menus", createMenu: "+ Create menu",
    savedMenus: "Saved menus",
    noAccessCreate: "No menu creation access remains. Review the available plans.",
    freeAvailable: "1 free menu remaining", freeUsed: "Free menu used",
    creditsAvailable: "{count} one-time menu credit(s)", subscriptionActive: "Subscription active until {date}",
    subscriptionEnds: "Subscription ends {date}", subscriptionEnded: "Subscription ended {date}",
    subscriptionCancelled: "Subscription cancelled — access until {date}",
    subscriptionPending: "Subscription payment pending", subscriptionPastDue: "Subscription payment needs attention",
    subscriptionSuspended: "Subscription suspended", noSubscription: "No subscription record",
    menuCount: "{count} saved menu(s)", emptyProjects: "No saved menus yet. Create your free menu to get started.",
    projectUpdated: "Updated {date}", openProject: "Open and edit", deleteProject: "Delete",
    createError: "Could not create a menu: {message}", loadError: "Could not load your workspace: {message}",
    deleteProjectConfirm: "Delete this menu? Its free or paid creation credit will not be restored.",
    projectDeleted: "Menu deleted. Your original menu entitlement remains used.",
    projectDeleteError: "Could not delete this menu: {message}",
    exampleEyebrow: "START WITH A SAMPLE", exampleTitle: "See how a finished menu looks.",
    exampleText: "Open the fictional sample, then create your own private project when ready.",
    openExample: "Open example menu ↗", backToMenus: "← My menus", saved: "Saved",
    saving: "Saving…", unsaved: "Unsaved changes", saveFailed: "Save failed",
    saveProject: "Save changes", menuTitle: "Menu title", exportJson: "Export JSON",
    importJson: "Import JSON", exportHtml: "Export menu HTML", printPdf: "Print / Save PDF",
    businessSettings: "Menu details", businessNameEn: "Business/menu name · English",
    businessNamePt: "Business/menu name · Portuguese", taglineEn: "Description · English",
    taglinePt: "Description · Portuguese", currencySettings: "Price display",
    rateField: "MZN per 1 USD", rateLabelField: "Rate date or label",
    rateLabelRequired: "Add the date or source label for the configured exchange rate.",
    primaryCurrency: "Primary currency", showBoth: "Show both MZN and USD when configured",
    rateDisclosure: "USD values are estimates from the rate you enter; no live conversion is fetched.",
    categoriesAndDishes: "Categories and dishes", addCategory: "+ Category",
    dishes: "Dishes", addDish: "+ Add dish", livePreview: "Live preview",
    previewLanguage: "Preview language", previewHelp: "Preview changes are saved to your project when you save.",
    categoryName: "Category name", categoryEnglish: "English category", categoryPortuguese: "Portuguese category",
    dishNameEn: "Dish name · English", dishNamePt: "Dish name · Portuguese",
    dishDescriptionEn: "Description · English", dishDescriptionPt: "Description · Portuguese",
    dishPrice: "Price (MZN)", dishCategory: "Category", dishPhoto: "Dish photo (optional)",
    uploadPhoto: "Choose a dish photo", changePhoto: "Change photo", removePhoto: "Remove photo",
    available: "Show on menu", moveUp: "Move up", moveDown: "Move down", remove: "Remove",
    noCategories: "Add a category to organise your dishes.", noDishes: "No dishes yet. Add your first dish.",
    deleteCategoryConfirm: "Remove this category? Dishes in it will need another category.",
    itemImageHelp: "Dish photo only (not ingredient uploads). JPEG, PNG or WebP; compressed locally.",
    imageError: "Could not process that image. Use a JPEG, PNG or WebP image under 10 MB.",
    imageTooLarge: "That image is too large after compression. Choose a smaller image (limit 350 KB per dish).",
    validationError: "Check the menu name, categories and whole-number MZN prices before saving.",
    importError: "Could not import catalogue: {message}", imported: "Catalogue imported. Save your project to keep these changes online.",
    exportDone: "Catalogue JSON downloaded.", htmlDone: "Standalone HTML menu downloaded.",
    printOpened: "A print-ready menu opened in a new tab. Choose “Save to PDF” in the browser's print dialog.",
    exportError: "Could not export this menu: {message}", localDraft: "LOCAL SAMPLE — changes are not saved online. Sign in to create a cloud project.",
    localDraftCreate: "Try the editor locally", localSaveBlocked: "Sign in to save online",
    localDraftReady: "Local sample opened. Sign in to save a menu to your account.",
    noService: "Online accounts, cloud saving and billing require the owner to configure the service.",
    plansEyebrow: "ACCESS THAT FITS YOUR WORK", plansTitle: "Simple menu pricing.",
    freePlan: "FREE TRIAL", freePlanText: "One menu project, with full editing and export.",
    fullEditor: "Bilingual menu editor", saveCloud: "Save and reopen online",
    exportIncluded: "HTML, print/PDF and JSON export", oneLifetime: "One free menu per account, once.",
    oncePlan: "ONE-TIME MENU", perMenu: "per extra menu", oncePlanText: "Buy one additional project. Edit and export it permanently.",
    oneMore: "One permanent menu credit", noRepeat: "No repurchase to edit that menu",
    keepData: "Your project remains yours", paymentsUnavailable: "Purchases not enabled",
    buyOneTime: "Buy one-time menu", checkoutProcessing: "Opening secure checkout…",
    checkoutReturn: "Verifying your payment…", checkoutSuccess: "Payment confirmed. Your menu credit is ready.",
    checkoutPending: "Your payment is awaiting provider confirmation.", checkoutCancelled: "Checkout cancelled. No payment was recorded.",
    checkoutError: "Could not complete checkout: {message}",
    subscriptionPlan: "MULTI-MENU", monthly: "/ month · proposed",
    subscriptionText: "Create multiple menus while your subscription is active.",
    multipleMenus: "Create multiple projects while active",
    keepExisting: "Keep editing and exporting existing menus if it ends",
    buyMore: "One-time menu credits stay independent", draftNotLive: "Draft price · not for sale",
    billingDisclosure: "Payments are not configured. No purchase or subscription can be made. The $5.99/month figure is a draft, not an approved offer. There is no automatic conversion from a one-time purchase to a subscription.",
    accountEyebrow: "YOUR ACCOUNT", accountTitle: "Account and access",
    signedInAs: "Signed in as", manageSubscription: "Manage subscription",
    deleteAccount: "Delete my account and menus",
    deleteExplain: "Account deletion removes your private menus, profile and unused menu access. Billing records required for financial audit are anonymised. Contact support before deleting if you have an active subscription; payment management is not enabled yet.",
    confirmDelete: "Delete your account?", confirmDeleteText: "Your saved menu projects will be permanently deleted. This cannot be undone.",
    cancel: "Cancel", accountDeleted: "Account and private menus deleted.",
    accountDeleteError: "Could not delete your account: {message}",
    footerPurpose: "A menu-making tool. No food orders or restaurant payments.",
    footerExample: "Example menu", networkError: "The service could not be reached. Try again.",
    menuPrefix: "Menu", removeImage: "Remove image"
  },
  pt: {
    navMenus: "Os meus menus", navPlans: "Planos", navAccount: "Conta", signOut: "Sair",
    heroEyebrow: "O SEU MENU, À SUA MANEIRA", heroTitle: "Um menu claro.\nUm editor simples.",
    heroText: "Crie um menu digital bilingue, guarde o seu trabalho e exporte uma página independente pronta para imprimir ou partilhar.",
    getStarted: "Começar", viewExample: "Ver menu de exemplo ↗", freeTrialLine: "O primeiro menu é grátis. Sem cartão.",
    previewLabel: "PRÉ-VISUALIZAÇÃO BILINGUE", sampleRateNote: "Taxa de câmbio ilustrativa — não é actual.",
    ratePlaceholder: "Deixe vazio para mostrar apenas MZN",
    authEyebrow: "GUARDE O SEU TRABALHO ONLINE", authTitle: "Entre no seu espaço de trabalho.",
    authNeedsConfig: "O acesso online ainda não está configurado. O responsável deve seguir o guia de configuração antes de usar contas.",
    authReady: "Entre por um fornecedor de identidade ou receba um link seguro de utilização única por email.",
    continueGoogle: "Continuar com Google", continueFacebook: "Continuar com Facebook",
    emailLabel: "Ou receba um link de acesso por email", sendLink: "Enviar link",
    authPrivacy: "Os seus projectos são privados da sua conta. O Menu Leve não recolhe pedidos de comida nem pagamentos de clientes.",
    emailSent: "Se este endereço puder entrar, foi enviado um link de utilização única. Verifique o email.",
    authError: "Não foi possível iniciar sessão: {message}", emailError: "Não foi possível enviar o link: {message}",
    signedOut: "Sessão terminada.", oauthMissing: "Este fornecedor de acesso não está activo no projecto Supabase.",
    workspaceEyebrow: "O SEU ESPAÇO", myMenus: "Os meus menus", createMenu: "+ Criar menu",
    savedMenus: "Menus guardados",
    noAccessCreate: "Já não há acesso para criar menus. Consulte os planos disponíveis.",
    freeAvailable: "1 menu grátis disponível", freeUsed: "Menu grátis utilizado",
    creditsAvailable: "{count} crédito(s) de menu avulso", subscriptionActive: "Subscrição activa até {date}",
    subscriptionEnds: "Subscrição termina em {date}", subscriptionEnded: "Subscrição terminou em {date}",
    subscriptionCancelled: "Subscrição cancelada — acesso até {date}",
    subscriptionPending: "Pagamento da subscrição pendente", subscriptionPastDue: "Pagamento da subscrição requer atenção",
    subscriptionSuspended: "Subscrição suspensa", noSubscription: "Sem registo de subscrição",
    menuCount: "{count} menu(s) guardado(s)", emptyProjects: "Ainda não há menus guardados. Crie o primeiro menu grátis.",
    projectUpdated: "Actualizado em {date}", openProject: "Abrir e editar", deleteProject: "Eliminar",
    createError: "Não foi possível criar o menu: {message}", loadError: "Não foi possível carregar o espaço: {message}",
    deleteProjectConfirm: "Eliminar este menu? O crédito de criação, grátis ou pago, não será reposto.",
    projectDeleted: "Menu eliminado. O direito de criação continua utilizado.",
    projectDeleteError: "Não foi possível eliminar este menu: {message}",
    exampleEyebrow: "COMECE POR UM EXEMPLO", exampleTitle: "Veja como fica um menu terminado.",
    exampleText: "Abra o exemplo fictício e crie depois o seu próprio projecto privado.",
    openExample: "Abrir menu de exemplo ↗", backToMenus: "← Os meus menus", saved: "Guardado",
    saving: "A guardar…", unsaved: "Alterações por guardar", saveFailed: "Erro ao guardar",
    saveProject: "Guardar alterações", menuTitle: "Título do menu", exportJson: "Exportar JSON",
    importJson: "Importar JSON", exportHtml: "Exportar menu HTML", printPdf: "Imprimir / Guardar PDF",
    businessSettings: "Detalhes do menu", businessNameEn: "Nome do estabelecimento/menu · Inglês",
    businessNamePt: "Nome do estabelecimento/menu · Português", taglineEn: "Descrição · Inglês",
    taglinePt: "Descrição · Português", currencySettings: "Apresentação dos preços",
    rateField: "MZN por 1 USD", rateLabelField: "Data ou identificação da taxa",
    rateLabelRequired: "Indique a data ou fonte da taxa de câmbio configurada.",
    primaryCurrency: "Moeda principal", showBoth: "Mostrar MZN e USD quando configurados",
    rateDisclosure: "Os valores em USD são estimativas baseadas na taxa introduzida; não há conversão em tempo real.",
    categoriesAndDishes: "Categorias e pratos", addCategory: "+ Categoria",
    dishes: "Pratos", addDish: "+ Adicionar prato", livePreview: "Pré-visualização",
    previewLanguage: "Idioma da pré-visualização", previewHelp: "A pré-visualização é guardada no projecto quando guardar.",
    categoryName: "Nome da categoria", categoryEnglish: "Categoria em inglês", categoryPortuguese: "Categoria em português",
    dishNameEn: "Nome do prato · Inglês", dishNamePt: "Nome do prato · Português",
    dishDescriptionEn: "Descrição · Inglês", dishDescriptionPt: "Descrição · Português",
    dishPrice: "Preço (MZN)", dishCategory: "Categoria", dishPhoto: "Fotografia do prato (opcional)",
    uploadPhoto: "Escolher fotografia do prato", changePhoto: "Mudar fotografia", removePhoto: "Remover fotografia",
    available: "Mostrar no menu", moveUp: "Mover para cima", moveDown: "Mover para baixo", remove: "Remover",
    noCategories: "Adicione uma categoria para organizar os pratos.", noDishes: "Ainda não há pratos. Adicione o primeiro.",
    deleteCategoryConfirm: "Remover esta categoria? Os pratos nela terão de passar para outra categoria.",
    itemImageHelp: "Fotografia do prato, não dos ingredientes. JPEG, PNG ou WebP; comprimida localmente.",
    imageError: "Não foi possível processar a imagem. Use JPEG, PNG ou WebP com menos de 10 MB.",
    imageTooLarge: "A imagem continua grande depois de comprimida. Escolha uma menor (limite 350 KB por prato).",
    importError: "Não foi possível importar o catálogo: {message}", imported: "Catálogo importado. Guarde o projecto para manter as alterações online.",
    exportDone: "Catálogo JSON descarregado.", htmlDone: "Menu HTML independente descarregado.",
    printOpened: "O menu pronto para impressão abriu noutro separador. Escolha «Guardar como PDF» na janela de impressão.",
    exportError: "Não foi possível exportar o menu: {message}", localDraft: "EXEMPLO LOCAL — as alterações não são guardadas online. Entre para criar um projecto na nuvem.",
    localDraftCreate: "Experimentar editor localmente", localSaveBlocked: "Entre para guardar online",
    localDraftReady: "Exemplo local aberto. Entre para guardar o menu na sua conta.",
    noService: "Contas online, gravação na nuvem e pagamentos exigem configuração do responsável.",
    plansEyebrow: "ACESSO AO SEU RITMO", plansTitle: "Preços simples para menus.",
    freePlan: "TESTE GRÁTIS", freePlanText: "Um projecto de menu, totalmente editável e exportável.",
    fullEditor: "Editor de menus bilingue", saveCloud: "Guardar e voltar a abrir online",
    exportIncluded: "Exportação HTML, impressão/PDF e JSON", oneLifetime: "Um menu grátis por conta, uma única vez.",
    oncePlan: "MENU AVULSO", perMenu: "por menu adicional", oncePlanText: "Compre um projecto adicional. Edite e exporte-o permanentemente.",
    oneMore: "Um crédito permanente para menu", noRepeat: "Não precisa de voltar a pagar para editar esse menu",
    keepData: "O projecto continua seu", paymentsUnavailable: "Compras indisponíveis",
    subscriptionPlan: "VÁRIOS MENUS", monthly: "/ mês · proposta",
    subscriptionText: "Crie vários menus enquanto a subscrição estiver activa.",
    multipleMenus: "Crie vários projectos enquanto activa",
    keepExisting: "Continue a editar e exportar os menus existentes se terminar",
    buyMore: "Créditos avulsos mantêm-se independentes", draftNotLive: "Preço em rascunho · não está à venda",
    billingDisclosure: "Pagamentos ainda não estão configurados. Não é possível comprar nem subscrever. O valor $5,99/mês é um rascunho, não uma oferta aprovada. Uma compra avulsa nunca se transforma automaticamente em subscrição.",
    accountEyebrow: "A SUA CONTA", accountTitle: "Conta e acessos",
    signedInAs: "Sessão iniciada como", manageSubscription: "Gerir subscrição",
    deleteAccount: "Eliminar a minha conta e menus",
    deleteExplain: "A eliminação remove os menus privados, o perfil e os acessos não utilizados. Registos necessários para auditoria financeira são anonimizados. Contacte o suporte antes de eliminar a conta se tiver uma subscrição activa; a gestão de pagamentos ainda não está disponível.",
    confirmDelete: "Eliminar a sua conta?", confirmDeleteText: "Os menus guardados serão eliminados permanentemente. Esta acção não pode ser desfeita.",
    cancel: "Cancelar", accountDeleted: "Conta e menus privados eliminados.",
    accountDeleteError: "Não foi possível eliminar a conta: {message}",
    footerPurpose: "Ferramenta para criar menus. Sem pedidos de comida nem pagamentos a restaurantes.",
    footerExample: "Menu de exemplo", networkError: "Não foi possível contactar o serviço. Tente novamente.",
    menuPrefix: "Menu", removeImage: "Remover imagem"
  }
};

const state = {
  language: "en",
  client: null,
  user: null,
  projects: [],
  summary: null,
  currentProject: null,
  catalog: null,
  localDraft: false,
  saveTimer: null,
  saved: true,
  checkoutProcessing: false
};
const elements = Object.fromEntries([
  "auth-config-status", "auth-message", "google-sign-in", "facebook-sign-in",
  "email-sign-in", "sign-in-email", "sign-out", "project-list", "account-project-list", "account-summary",
  "dashboard-message", "create-menu", "project-name", "catalog-editor", "preview-language",
  "menu-preview", "category-list", "dish-list", "save-status", "save-indicator",
  "export-catalog", "import-catalog", "export-html", "print-menu", "add-category",
  "add-dish", "toast", "ui-language", "account-email", "account-entitlements",
  "account-message", "delete-dialog", "confirm-delete-account", "delete-account",
  "manage-subscription", "save-project"
].map((id) => [id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), document.getElementById(id)]));

const config = {
  url: import.meta.env.VITE_SUPABASE_URL?.trim() || "",
  key: import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || "",
  subscriptionPrice: Number(import.meta.env.VITE_SUBSCRIPTION_DRAFT_PRICE || "5.99"),
  oneTimeCheckoutEnabled: import.meta.env.VITE_ONE_TIME_CHECKOUT_ENABLED === "true",
  facebookOAuthEnabled: import.meta.env.VITE_ENABLE_FACEBOOK_OAUTH === "true"
};
const supabaseReady = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.url) &&
  config.key.length > 20 && !config.key.includes("placeholder");
if (supabaseReady) {
  state.client = createClient(config.url, config.key, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
}

function t(key, values = {}) {
  return (COPY[state.language][key] || COPY.en[key] || key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function makeId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => elements.toast.classList.remove("visible"), 2500);
}

function renderStaticTranslations() {
  document.documentElement.lang = state.language;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-text-en][data-text-pt]").forEach((element) => {
    element.textContent = element.dataset[state.language === "pt" ? "textPt" : "textEn"];
  });
  const price = Number.isFinite(config.subscriptionPrice) && config.subscriptionPrice > 0
    ? config.subscriptionPrice : 5.99;
  document.getElementById("subscription-price").textContent =
    `$${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2 }).format(price)}`;
}

function showPage(page) {
  const allowed = new Set(["home", "auth", "dashboard", "editor", "pricing", "account"]);
  const requested = allowed.has(page) ? page : "home";
  const target = requested === "auth" ? "home" : requested;
  document.querySelectorAll(".page").forEach((section) => {
    const active = section.id === `page-${target}`;
    section.hidden = !active;
    section.classList.toggle("page-active", active);
  });
  document.querySelectorAll(".nav-button").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.page === target ? "page" : "false");
  });
  if (requested === "auth") {
    if (state.user) showPage("dashboard");
    else window.setTimeout(() => document.getElementById("auth-title").scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }
  if (target === "dashboard" && state.user) loadWorkspace();
  if (target === "account" && state.user) renderAccount();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setAuthUi() {
  elements.signOut.hidden = !state.user;
  document.getElementById("google-sign-in").disabled = !state.client;
  elements.facebookSignIn.hidden = !config.facebookOAuthEnabled;
  elements.facebookSignIn.disabled = !state.client || !config.facebookOAuthEnabled;
  elements.emailSignIn.querySelector("button").disabled = !state.client;
  const oneTimeButton = document.getElementById("buy-one-time-menu");
  oneTimeButton.disabled = !state.client || !state.user || !config.oneTimeCheckoutEnabled;
  oneTimeButton.textContent = config.oneTimeCheckoutEnabled ? t("buyOneTime") : t("paymentsUnavailable");
  elements.createMenu.disabled = !canCreateMenu();
  elements.createMenu.title = state.user && !canCreateMenu() ? t("noAccessCreate") : "";
  elements.authConfigStatus.textContent = state.client ? t("authReady") : t("authNeedsConfig");
}

function canCreateMenu() {
  if (!state.client || !state.user || !state.summary) return false;
  const subscription = state.summary.subscription;
  const activeSubscription = subscription?.status === "active" &&
    (!subscription.current_period_end || new Date(subscription.current_period_end) > new Date());
  return state.summary.free_menu_available || state.summary.paid_menu_credits > 0 || activeSubscription;
}

function sampleCatalog() {
  return normalizeCatalog(sampleData);
}

function newBlankMenu() {
  const catalog = sampleCatalog();
  catalog.businessName = { en: "Untitled menu", pt: "Menu sem título" };
  catalog.tagline = { en: "", pt: "" };
  catalog.categories = [{ id: makeId("category"), name: { en: "Main plates", pt: "Pratos principais" } }];
  catalog.products = [];
  catalog.currencySettings = {
    exchangeRateMznPerUsd: null, rateLabel: "", displayBothCurrencies: false, primaryCurrency: "MZN"
  };
  return catalog;
}

function localDemo() {
  state.currentProject = { id: null, name: "Example menu — local draft" };
  state.catalog = sampleCatalog();
  state.localDraft = true;
  state.saved = false;
  renderEditor();
  showPage("editor");
  setStatus(elements.dashboardMessage, t("localDraftReady"));
}

async function handleAuthState(session) {
  state.user = session?.user || null;
  setAuthUi();
  if (state.user) {
    await processCheckoutReturn();
    showPage("dashboard");
    await loadWorkspace();
  } else {
    state.projects = [];
    state.summary = null;
    state.currentProject = null;
    state.catalog = null;
    state.localDraft = false;
    if (window.location.hash.includes("access_token")) {
      setStatus(elements.authMessage, t("authError", { message: "This link has expired or was already used." }), true);
    }
  }
}

async function signInProvider(provider) {
  if (!state.client) return;
  setStatus(elements.authMessage, "");
  const { error } = await state.client.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/` }
  });
  if (error) setStatus(elements.authMessage, t("authError", { message: error.message }), true);
}

async function sendMagicLink(event) {
  event.preventDefault();
  if (!state.client) return;
  const email = elements.signInEmail.value.trim();
  const { error } = await state.client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}/` }
  });
  if (error) setStatus(elements.authMessage, t("emailError", { message: error.message }), true);
  else setStatus(elements.authMessage, t("emailSent"));
}

async function startCheckout(productType) {
  if (!state.client || !state.user || !config.oneTimeCheckoutEnabled || productType !== "one_time_menu") return;
  setStatus(elements.dashboardMessage, t("checkoutProcessing"));
  const { data, error } = await state.client.functions.invoke("create-checkout", {
    body: { product_type: productType }
  });
  if (error || !data?.checkout_url) {
    const message = error?.message || data?.error || "Checkout is not available yet.";
    setStatus(elements.dashboardMessage, t("checkoutError", { message }), true);
    return;
  }
  window.location.assign(data.checkout_url);
}

async function processCheckoutReturn() {
  const currentUrl = new URL(window.location.href);
  const flow = currentUrl.searchParams.get("checkout");
  if (!flow) return;
  if (flow === "cancelled") {
    setStatus(elements.dashboardMessage, t("checkoutCancelled"));
    currentUrl.searchParams.delete("checkout");
    currentUrl.searchParams.delete("token");
    currentUrl.searchParams.delete("PayerID");
    window.history.replaceState({}, document.title, `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
    return;
  }
  if (flow !== "paypal-return" || !state.user || !state.client || state.checkoutProcessing) return;
  const orderId = currentUrl.searchParams.get("token");
  if (!orderId) {
    setStatus(elements.dashboardMessage, t("checkoutError", { message: "The payment return did not include an order reference." }), true);
    return;
  }
  state.checkoutProcessing = true;
  setStatus(elements.dashboardMessage, t("checkoutReturn"));
  try {
    const { data, error } = await state.client.functions.invoke("capture-checkout", {
      body: { order_id: orderId }
    });
    if (error || data?.status !== "completed") {
      const message = error?.message || data?.error || "The provider has not confirmed this payment.";
      setStatus(elements.dashboardMessage, t("checkoutError", { message }), true);
      return;
    }
    currentUrl.searchParams.delete("checkout");
    currentUrl.searchParams.delete("token");
    currentUrl.searchParams.delete("PayerID");
    window.history.replaceState({}, document.title, `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
    setStatus(elements.dashboardMessage, t("checkoutSuccess"));
    await loadWorkspace();
  } finally {
    state.checkoutProcessing = false;
  }
}

function renderSummary() {
  if (!state.summary) return;
  elements.createMenu.disabled = !canCreateMenu();
  elements.createMenu.title = canCreateMenu() ? "" : t("noAccessCreate");
  elements.accountSummary.replaceChildren();
  const tiles = [];
  tiles.push(makeElement("div", "summary-card", t("menuCount", { count: state.projects.length })));
  if (state.summary.free_menu_available) tiles.push(makeElement("div", "summary-card", t("freeAvailable")));
  else tiles.push(makeElement("div", "summary-card muted-card", t("freeUsed")));
  if (state.summary.paid_menu_credits) tiles.push(makeElement("div", "summary-card", t("creditsAvailable", { count: state.summary.paid_menu_credits })));
  tiles.push(makeElement("div", "summary-card", subscriptionLabel(state.summary.subscription)));
  elements.accountSummary.append(...tiles);
}

function subscriptionLabel(subscription) {
  if (!subscription) return t("noSubscription");
  const date = subscription.current_period_end
    ? new Intl.DateTimeFormat(state.language === "pt" ? "pt-MZ" : "en-US", { dateStyle: "medium" })
      .format(new Date(subscription.current_period_end))
    : "—";
  if (subscription.status === "active") {
    return t(subscription.cancel_at_period_end ? "subscriptionEnds" : "subscriptionActive", { date });
  }
  if (subscription.status === "cancelled") return t("subscriptionCancelled", { date });
  if (subscription.status === "expired") return t("subscriptionEnded", { date });
  if (subscription.status === "past_due") return t("subscriptionPastDue");
  if (subscription.status === "pending") return t("subscriptionPending");
  if (subscription.status === "suspended") return t("subscriptionSuspended");
  return t("noSubscription");
}

async function loadWorkspace() {
  if (!state.user || !state.client) return;
  setStatus(elements.dashboardMessage, "");
  const [projectsResult, summaryResult] = await Promise.all([
    state.client.from("menu_projects")
      .select("id,name,entitlement_type,created_at,updated_at")
      .order("updated_at", { ascending: false }),
    state.client.rpc("get_menu_account_summary")
  ]);
  if (projectsResult.error || summaryResult.error) {
    const error = projectsResult.error || summaryResult.error;
    setStatus(elements.dashboardMessage, t("loadError", { message: error.message }), true);
    return;
  }
  state.projects = projectsResult.data || [];
  state.summary = summaryResult.data;
  renderSummary();
  renderProjects();
}

function renderProjects() {
  for (const container of [elements.projectList, elements.accountProjectList]) container.replaceChildren();
  if (state.projects.length === 0) {
    elements.projectList.append(makeElement("p", "empty-state", t("emptyProjects")));
    elements.accountProjectList.append(makeElement("p", "empty-state", t("emptyProjects")));
    return;
  }
  for (const project of state.projects) {
    const card = makeElement("article", "project-card");
    const detail = makeElement("div", "project-detail");
    detail.append(makeElement("h2", "", project.name));
    const updated = new Intl.DateTimeFormat(state.language === "pt" ? "pt-MZ" : "en-US", { dateStyle: "medium" })
      .format(new Date(project.updated_at));
    detail.append(makeElement("p", "muted", t("projectUpdated", { date: updated })));
    detail.append(makeElement("span", "entitlement-pill", project.entitlement_type === "subscription"
      ? t("subscriptionPlan") : project.entitlement_type === "one_time" ? t("oncePlan") : t("freePlan")));
    const actions = makeElement("div", "project-actions");
    const open = makeElement("button", "secondary-button", t("openProject"));
    open.type = "button";
    open.addEventListener("click", () => openProject(project.id));
    const remove = makeElement("button", "text-button danger-text", t("deleteProject"));
    remove.type = "button";
    remove.addEventListener("click", () => deleteProject(project));
    actions.append(open, remove);
    card.append(detail, actions);
    elements.projectList.append(card);
    const accountCard = card.cloneNode(true);
    const accountOpen = accountCard.querySelector(".project-actions button");
    const accountRemove = accountCard.querySelector(".project-actions .danger-text");
    accountOpen.addEventListener("click", () => openProject(project.id));
    accountRemove.addEventListener("click", () => deleteProject(project));
    elements.accountProjectList.append(accountCard);
  }
}

async function createMenu() {
  if (!state.user || !state.client) return;
  const content = newBlankMenu();
  setStatus(elements.dashboardMessage, t("saving"));
  const { data, error } = await state.client.rpc("create_menu_project", {
    p_name: localized(content.businessName, state.language),
    p_content: content
  });
  if (error) {
    setStatus(elements.dashboardMessage, t("createError", { message: error.message }), true);
    return;
  }
  await openProject(data.id);
  await loadWorkspace();
}

async function openProject(id) {
  if (!state.user || !state.client) return;
  const { data, error } = await state.client.from("menu_projects")
    .select("id,name,content").eq("id", id).single();
  if (error) {
    setStatus(elements.dashboardMessage, t("loadError", { message: error.message }), true);
    return;
  }
  try {
    state.currentProject = { id: data.id, name: data.name };
    state.catalog = normalizeCatalog(data.content);
    state.localDraft = false;
    state.saved = true;
    renderEditor();
    showPage("editor");
  } catch (parseError) {
    setStatus(elements.dashboardMessage, t("loadError", { message: parseError.message }), true);
  }
}

function collectEditor() {
  if (!state.catalog) return null;
  const form = elements.catalogEditor;
  const value = (name) => form.elements.namedItem(name)?.value.trim() || "";
  const categoryNodes = [...elements.categoryList.querySelectorAll(".category-editor")];
  const categories = categoryNodes.map((node) => ({
    id: node.dataset.id,
    name: {
      en: node.querySelector('[name="category-en"]').value.trim(),
      pt: node.querySelector('[name="category-pt"]').value.trim()
    }
  }));
  const products = [...elements.dishList.querySelectorAll(".dish-editor")].map((node) => {
    const categoryId = node.querySelector('[name="dish-category"]').value;
    return {
      id: node.dataset.id,
      name: { en: node.querySelector('[name="dish-name-en"]').value.trim(), pt: node.querySelector('[name="dish-name-pt"]').value.trim() },
      description: { en: node.querySelector('[name="dish-description-en"]').value.trim(), pt: node.querySelector('[name="dish-description-pt"]').value.trim() },
      price: Number(node.querySelector('[name="dish-price"]').value),
      categoryId,
      category: categories.find((category) => category.id === categoryId)?.name || { en: "", pt: "" },
      available: node.querySelector('[name="dish-available"]').checked,
      image: node.dataset.image || "",
      symbol: "◉"
    };
  });
  const rawRate = value("exchangeRate");
  const rate = rawRate ? Number(rawRate) : null;
  if (rawRate && (!Number.isFinite(rate) || rate <= 0)) throw new Error(t("validationError"));
  if (rate && !value("rateLabel")) throw new Error(t("rateLabelRequired"));
  const catalog = normalizeCatalog({
    schemaVersion: 2,
    businessName: { en: value("businessEn"), pt: value("businessPt") },
    tagline: { en: value("taglineEn"), pt: value("taglinePt") },
    currencySettings: {
      exchangeRateMznPerUsd: Number.isFinite(rate) && rate > 0 ? rate : null,
      rateLabel: value("rateLabel"),
      displayBothCurrencies: form.elements.namedItem("displayBothCurrencies").checked,
      primaryCurrency: value("primaryCurrency")
    },
    categories,
    products
  });
  if (!localized(catalog.businessName, "en")) throw new Error(t("validationError"));
  return catalog;
}

function renderEditor() {
  if (!state.catalog || !state.currentProject) return;
  elements.projectName.value = state.currentProject.name;
  const form = elements.catalogEditor;
  form.elements.namedItem("businessEn").value = state.catalog.businessName.en;
  form.elements.namedItem("businessPt").value = state.catalog.businessName.pt;
  form.elements.namedItem("taglineEn").value = state.catalog.tagline.en;
  form.elements.namedItem("taglinePt").value = state.catalog.tagline.pt;
  form.elements.namedItem("exchangeRate").value = state.catalog.currencySettings.exchangeRateMznPerUsd ?? "";
  form.elements.namedItem("rateLabel").value = state.catalog.currencySettings.rateLabel;
  form.elements.namedItem("primaryCurrency").value = state.catalog.currencySettings.primaryCurrency;
  form.elements.namedItem("displayBothCurrencies").checked = state.catalog.currencySettings.displayBothCurrencies;
  renderCategoriesAndDishes();
  updatePreview();
  elements.saveProject.disabled = state.localDraft;
  elements.saveProject.textContent = state.localDraft ? t("localSaveBlocked") : t("saveProject");
  elements.saveProject.title = state.localDraft ? t("localDraft") : "";
  document.querySelector(".save-state").hidden = state.localDraft;
  if (state.localDraft) setStatus(elements.dashboardMessage, t("localDraft"));
  updateSaveIndicator(state.saved);
}

function createLabelInput(labelKey, name, value, type = "text") {
  const label = makeElement("label", "editor-field");
  label.append(makeElement("span", "", t(labelKey)));
  const input = document.createElement("input");
  input.name = name;
  input.type = type;
  input.value = value ?? "";
  if (type === "number") {
    input.min = "0";
    input.step = "1";
    input.inputMode = "numeric";
  } else {
    input.maxLength = 160;
  }
  label.append(input);
  return label;
}

function createMoveButton(action, label, disabled) {
  const button = makeElement("button", "icon-action", action === "up" ? "↑" : "↓");
  button.type = "button";
  button.dataset.action = action;
  button.setAttribute("aria-label", label);
  button.disabled = disabled;
  return button;
}

function renderCategoriesAndDishes() {
  elements.categoryList.replaceChildren();
  if (!state.catalog.categories.length) elements.categoryList.append(makeElement("p", "muted", t("noCategories")));
  state.catalog.categories.forEach((category, index) => {
    const card = makeElement("article", "category-editor");
    card.dataset.id = category.id;
    const labels = makeElement("div", "category-fields");
    labels.append(
      createLabelInput("categoryEnglish", "category-en", category.name.en),
      createLabelInput("categoryPortuguese", "category-pt", category.name.pt)
    );
    const controls = makeElement("div", "reorder-controls");
    controls.append(
      createMoveButton("up", t("moveUp"), index === 0),
      createMoveButton("down", t("moveDown"), index === state.catalog.categories.length - 1)
    );
    const remove = makeElement("button", "text-button danger-text", t("remove"));
    remove.type = "button";
    remove.dataset.action = "remove-category";
    remove.setAttribute("aria-label", t("remove"));
    controls.append(remove);
    card.append(labels, controls);
    elements.categoryList.append(card);
  });

  elements.dishList.replaceChildren();
  if (!state.catalog.products.length) elements.dishList.append(makeElement("p", "muted", t("noDishes")));
  state.catalog.products.forEach((product, index) => {
    const card = makeElement("article", "dish-editor");
    card.dataset.id = product.id;
    card.dataset.image = product.image || "";
    const fields = makeElement("div", "dish-fields");
    fields.append(
      createLabelInput("dishNameEn", "dish-name-en", product.name.en),
      createLabelInput("dishNamePt", "dish-name-pt", product.name.pt),
      createLabelInput("dishDescriptionEn", "dish-description-en", product.description.en),
      createLabelInput("dishDescriptionPt", "dish-description-pt", product.description.pt),
      createLabelInput("dishPrice", "dish-price", product.price, "number")
    );
    const categoryLabel = makeElement("label", "editor-field");
    categoryLabel.append(makeElement("span", "", t("dishCategory")));
    const select = document.createElement("select");
    select.name = "dish-category";
    for (const category of state.catalog.categories) {
      const option = document.createElement("option");
      option.value = category.id;
      option.textContent = localized(category.name, state.language) || t("categoryName");
      select.append(option);
    }
    select.value = product.categoryId;
    categoryLabel.append(select);
    fields.append(categoryLabel);
    const imageField = makeElement("div", "photo-field");
    const uploadLabel = makeElement("label", "secondary-button photo-button", product.image ? t("changePhoto") : t("uploadPhoto"));
    const upload = document.createElement("input");
    upload.type = "file";
    upload.accept = "image/jpeg,image/png,image/webp";
    upload.dataset.action = "dish-image";
    upload.setAttribute("aria-label", t("dishPhoto"));
    uploadLabel.append(upload);
    imageField.append(uploadLabel);
    if (product.image) {
      const thumbnail = document.createElement("img");
      thumbnail.className = "dish-thumbnail";
      thumbnail.src = product.image;
      thumbnail.alt = localized(product.name, state.language);
      imageField.append(thumbnail);
      const removeImage = makeElement("button", "text-button", t("removeImage"));
      removeImage.type = "button";
      removeImage.dataset.action = "remove-image";
      imageField.append(removeImage);
    }
    fields.append(imageField);
    const footer = makeElement("div", "dish-row-footer");
    const availability = makeElement("label", "checkbox-label");
    const checkbox = document.createElement("input");
    checkbox.name = "dish-available";
    checkbox.type = "checkbox";
    checkbox.checked = product.available;
    availability.append(checkbox, makeElement("span", "", t("available")));
    const controls = makeElement("div", "reorder-controls");
    controls.append(
      createMoveButton("up", t("moveUp"), index === 0),
      createMoveButton("down", t("moveDown"), index === state.catalog.products.length - 1)
    );
    const remove = makeElement("button", "text-button danger-text", t("remove"));
    remove.type = "button";
    remove.dataset.action = "remove-dish";
    controls.append(remove);
    footer.append(availability, controls);
    card.append(fields, footer);
    elements.dishList.append(card);
  });
}

function updatePreview() {
  try {
    const next = collectEditor();
    state.catalog = next;
    renderMenuPreview(elements.menuPreview, next, elements.previewLanguage.value);
    markUnsaved();
  } catch (error) {
    setStatus(elements.dashboardMessage, error.message, true);
  }
}

function updateSaveIndicator(saved) {
  state.saved = saved;
  elements.saveStatus.textContent = t(saved ? "saved" : "unsaved");
  elements.saveIndicator.classList.toggle("is-saved", saved);
  elements.saveIndicator.classList.toggle("is-unsaved", !saved);
}

function markUnsaved() {
  if (state.localDraft || !state.currentProject) return;
  updateSaveIndicator(false);
}

async function saveProject() {
  if (state.localDraft || !state.user || !state.client || !state.currentProject) return;
  try {
    state.catalog = collectEditor();
    const name = elements.projectName.value.trim();
    if (!name || name.length > 100) throw new Error(t("validationError"));
    setStatus(elements.saveStatus, t("saving"));
    const { data, error } = await state.client.from("menu_projects")
      .update({ name, content: state.catalog })
      .eq("id", state.currentProject.id)
      .select("id,name,updated_at")
      .single();
    if (error) throw error;
    state.currentProject.name = data.name;
    updateSaveIndicator(true);
    await loadWorkspace();
  } catch (error) {
    setStatus(elements.saveStatus, `${t("saveFailed")}: ${error.message}`, true);
  }
}

function scheduleSave() {
  if (state.localDraft) return;
  markUnsaved();
  window.clearTimeout(state.saveTimer);
  state.saveTimer = window.setTimeout(saveProject, 1600);
}

function downloadBlob(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeFilename(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "menu";
}

function exportCatalog() {
  try {
    const catalog = collectEditor();
    downloadBlob(`${JSON.stringify(catalog, null, 2)}\n`, "application/json", `${safeFilename(elements.projectName.value)}.json`);
    showToast(t("exportDone"));
  } catch (error) {
    showToast(t("exportError", { message: error.message }));
  }
}

function exportHtml() {
  try {
    const catalog = collectEditor();
    downloadBlob(buildStandaloneMenu(catalog), "text/html;charset=utf-8", `${safeFilename(elements.projectName.value)}.html`);
    showToast(t("htmlDone"));
  } catch (error) {
    showToast(t("exportError", { message: error.message }));
  }
}

function printMenu() {
  try {
    const catalog = collectEditor();
    const url = URL.createObjectURL(new Blob([buildStandaloneMenu(catalog)], { type: "text/html" }));
    const tab = window.open(url, "_blank", "noopener");
    if (!tab) throw new Error("Allow pop-ups to open the print view.");
    showToast(t("printOpened"));
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    showToast(t("exportError", { message: error.message }));
  }
}

async function compressImage(file) {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error(t("imageError"));
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error(t("imageError"));
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error(t("imageError"))), "image/webp", 0.78);
  });
  if (blob.size > 350 * 1024) throw new Error(t("imageTooLarge"));
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(t("imageError")));
    reader.readAsDataURL(blob);
  });
  return dataUrl;
}

async function handleDishImage(input) {
  const card = input.closest(".dish-editor");
  if (!card) return;
  try {
    state.catalog = collectEditor();
    const product = state.catalog.products.find((dish) => dish.id === card.dataset.id);
    if (!product) throw new Error(t("imageError"));
    product.image = await compressImage(input.files[0]);
    renderEditor();
    scheduleSave();
  } catch (error) {
    showToast(error.message || t("imageError"));
  }
}

function mutateItems(container, collection, event) {
  const button = event.target.closest("[data-action]");
  if (!button) return false;
  const node = button.closest(collection === "products" ? ".dish-editor" : ".category-editor");
  if (!node) return false;
  state.catalog = collectEditor();
  const items = state.catalog[collection];
  const index = items.findIndex((item) => item.id === node.dataset.id);
  if (index < 0) return false;
  const action = button.dataset.action;
  if (action === "up" && index > 0) [items[index - 1], items[index]] = [items[index], items[index - 1]];
  else if (action === "down" && index < items.length - 1) [items[index + 1], items[index]] = [items[index], items[index + 1]];
  else if (action === "remove-dish") items.splice(index, 1);
  else if (action === "remove-category") {
    if (state.catalog.products.some((product) => product.categoryId === items[index].id) &&
        !window.confirm(t("deleteCategoryConfirm"))) return true;
    items.splice(index, 1);
    for (const product of state.catalog.products) {
      if (product.categoryId === node.dataset.id) {
        product.categoryId = items[0]?.id || "";
        product.category = items[0]?.name || { en: "", pt: "" };
      }
    }
    if (state.catalog.products.length && items.length === 0) {
      state.catalog.categories.push({ id: makeId("category"), name: { en: "Main plates", pt: "Pratos principais" } });
      for (const product of state.catalog.products) {
        product.categoryId = state.catalog.categories[0].id;
        product.category = state.catalog.categories[0].name;
      }
    }
  } else return false;
  renderEditor();
  scheduleSave();
  return true;
}

function addCategory() {
  state.catalog = collectEditor();
  state.catalog.categories.push({
    id: makeId("category"),
    name: { en: "New category", pt: "Nova categoria" }
  });
  renderEditor();
  scheduleSave();
}

function addDish() {
  state.catalog = collectEditor();
  if (!state.catalog.categories.length) {
    state.catalog.categories.push({ id: makeId("category"), name: { en: "Main plates", pt: "Pratos principais" } });
  }
  const category = state.catalog.categories[0];
  state.catalog.products.push({
    id: makeId("dish"),
    name: { en: "", pt: "" },
    description: { en: "", pt: "" },
    price: 0,
    categoryId: category.id,
    category: category.name,
    available: true,
    image: "",
    symbol: "◉"
  });
  renderEditor();
  scheduleSave();
}

async function importFile(file) {
  try {
    const input = JSON.parse(await file.text());
    const imported = normalizeCatalog(input);
    state.catalog = imported;
    state.currentProject.name = localized(imported.businessName, state.language).slice(0, 100) || t("menuPrefix");
    elements.projectName.value = state.currentProject.name;
    renderEditor();
    scheduleSave();
    showToast(t("imported"));
  } catch (error) {
    showToast(t("importError", { message: error.message }));
  } finally {
    elements.importCatalog.value = "";
  }
}

async function deleteProject(project) {
  if (!window.confirm(t("deleteProjectConfirm"))) return;
  const { error } = await state.client.from("menu_projects").delete().eq("id", project.id);
  if (error) setStatus(elements.dashboardMessage, t("projectDeleteError", { message: error.message }), true);
  else {
    setStatus(elements.dashboardMessage, t("projectDeleted"));
    await loadWorkspace();
  }
}

async function deleteAccount() {
  if (!state.client) return;
  setStatus(elements.accountMessage, t("saving"));
  const { error } = await state.client.functions.invoke("delete-account", { method: "POST" });
  if (error) {
    setStatus(elements.accountMessage, t("accountDeleteError", { message: error.message }), true);
    return;
  }
  await state.client.auth.signOut({ scope: "local" });
  state.user = null;
  state.projects = [];
  state.summary = null;
  setStatus(elements.authMessage, t("accountDeleted"));
  showPage("home");
}

function renderAccount() {
  if (!state.user) return;
  elements.accountEmail.textContent = state.user.email || state.user.id;
  if (state.summary) {
    const free = state.summary.free_menu_available ? t("freeAvailable") : t("freeUsed");
    const credits = t("creditsAvailable", { count: state.summary.paid_menu_credits });
    elements.accountEntitlements.replaceChildren(
      makeElement("div", "summary-card", free),
      makeElement("div", "summary-card", credits),
      makeElement("div", "summary-card", subscriptionLabel(state.summary.subscription))
    );
  }
  elements.manageSubscription.disabled = true;
}

elements.uiLanguage.addEventListener("change", () => {
  state.language = elements.uiLanguage.value === "pt" ? "pt" : "en";
  renderStaticTranslations();
  setAuthUi();
  if (state.user) {
    renderSummary();
    renderProjects();
    renderAccount();
  }
  if (state.currentProject) {
    renderEditor();
    elements.previewLanguage.value = state.language;
  }
});
document.querySelectorAll(".nav-button").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));
document.querySelectorAll('[data-page]:not(.nav-button)').forEach((button) =>
  button.addEventListener("click", () => showPage(button.dataset.page))
);
document.getElementById("google-sign-in").addEventListener("click", () => signInProvider("google"));
document.getElementById("facebook-sign-in").addEventListener("click", () => signInProvider("facebook"));
document.getElementById("buy-one-time-menu").addEventListener("click", () => startCheckout("one_time_menu"));
elements.emailSignIn.addEventListener("submit", sendMagicLink);
elements.signOut.addEventListener("click", async () => {
  const { error } = await state.client.auth.signOut();
  if (error) setStatus(elements.authMessage, t("authError", { message: error.message }), true);
  else {
    state.user = null;
    state.currentProject = null;
    state.catalog = null;
    state.localDraft = false;
    setAuthUi();
    showPage("home");
  }
});
elements.createMenu.addEventListener("click", createMenu);
document.getElementById("back-to-projects").addEventListener("click", () => showPage("dashboard"));
elements.saveProject.addEventListener("click", saveProject);
elements.exportCatalog.addEventListener("click", exportCatalog);
elements.exportHtml.addEventListener("click", exportHtml);
elements.printMenu.addEventListener("click", printMenu);
elements.importCatalog.addEventListener("change", (event) => {
  if (event.target.files[0]) importFile(event.target.files[0]);
});
elements.previewLanguage.addEventListener("change", updatePreview);
elements.catalogEditor.addEventListener("input", (event) => {
  if (event.target.matches("input[type=file]")) return;
  updatePreview();
  scheduleSave();
});
elements.catalogEditor.addEventListener("change", (event) => {
  if (event.target.matches("input[type=file]")) handleDishImage(event.target);
  else {
    updatePreview();
    scheduleSave();
  }
});
elements.categoryList.addEventListener("click", (event) => mutateItems(elements.categoryList, "categories", event));
elements.dishList.addEventListener("click", (event) => mutateItems(elements.dishList, "products", event));
elements.addCategory.addEventListener("click", addCategory);
elements.addDish.addEventListener("click", addDish);
elements.projectName.addEventListener("input", scheduleSave);
elements.deleteAccount.addEventListener("click", () => elements.deleteDialog.showModal());
elements.confirmDeleteAccount.addEventListener("click", (event) => {
  event.preventDefault();
  elements.deleteDialog.close();
  deleteAccount();
});
document.getElementById("local-demo").addEventListener("click", localDemo);
document.getElementById("delete-dialog").addEventListener("click", (event) => {
  if (event.target === elements.deleteDialog) elements.deleteDialog.close();
});

window.MENU_LEVE_APP = {
  get state() { return state; },
  loadWorkspace,
  createMenu,
  openProject,
  collectEditor,
  saveProject,
  exportCatalog,
  exportHtml,
  showPage
};

renderStaticTranslations();
elements.authConfigStatus.textContent = state.client ? t("authReady") : t("authNeedsConfig");
document.getElementById("google-sign-in").disabled = !state.client;
elements.facebookSignIn.hidden = !config.facebookOAuthEnabled;
elements.facebookSignIn.disabled = !state.client || !config.facebookOAuthEnabled;
elements.emailSignIn.querySelector("button").disabled = !state.client;
document.getElementById("buy-one-time-menu").disabled = true;
document.getElementById("create-menu").disabled = true;
document.getElementById("subscription-price").textContent =
  `$${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2 }).format(
    Number.isFinite(config.subscriptionPrice) && config.subscriptionPrice > 0 ? config.subscriptionPrice : 5.99
  )}`;
document.getElementById("local-demo").textContent = t("localDraftCreate");

if (state.client) {
  state.client.auth.onAuthStateChange((_event, session) => {
    handleAuthState(session).catch((error) => setStatus(elements.dashboardMessage, t("loadError", { message: error.message }), true));
  });
  state.client.auth.getSession().then(({ data, error }) => {
    if (error) setStatus(elements.authMessage, t("authError", { message: error.message }), true);
    else handleAuthState(data.session);
  }).catch((error) => setStatus(elements.authMessage, t("authError", { message: error.message }), true));
} else {
  setAuthUi();
  setStatus(elements.authMessage, t("noService"));
}
