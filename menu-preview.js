import sampleData from "./catalog.json";
import { normalizeCatalog } from "./lib/menu-domain.js";
import { renderMenuPreview } from "./lib/menu-preview.js";

const root = document.getElementById("public-menu-root");
const catalog = normalizeCatalog(sampleData);
const languageSelect = document.createElement("select");
languageSelect.setAttribute("aria-label", "Preview language");
languageSelect.innerHTML = '<option value="en">English</option><option value="pt">Português</option>';
const header = document.querySelector(".preview-site-header");
const languageLabel = document.createElement("label");
languageLabel.className = "language-picker";
languageLabel.append(languageSelect);
header.append(languageLabel);
const backLink = header.querySelector(".text-link");
function renderSelectedLanguage() {
  const language = languageSelect.value;
  document.documentElement.lang = language;
  languageSelect.setAttribute("aria-label", language === "en" ? "Preview language" : "Idioma da pré-visualização");
  backLink.textContent = language === "en" ? "Back to menu maker ↗" : "Voltar ao criador de menus ↗";
  renderMenuPreview(root, catalog, language);
}
renderSelectedLanguage();
languageSelect.addEventListener("change", renderSelectedLanguage);
