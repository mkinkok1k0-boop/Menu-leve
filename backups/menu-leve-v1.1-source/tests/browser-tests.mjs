import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(process.env.MENU_LEVE_ROOT || fileURLToPath(new URL("../", import.meta.url)));
const previewDir = resolve(root, "previews");
const mime = {
  ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};
const errors = [];
let browser;
let server;
let session;
let tempProfile;
let targetId;
let nextId = 1;
const pending = new Map();

function check(condition, message) {
  assert.ok(condition, message);
}

async function cdp(method, params = {}) {
  const id = nextId++;
  const response = new Promise((resolvePromise, rejectPromise) => {
    pending.set(id, { resolve: resolvePromise, reject: rejectPromise });
  });
  session.send(JSON.stringify({ id, method, params }));
  const result = await response;
  if (result.error) throw new Error(`${method}: ${result.error.message}`);
  return result.result;
}

function evaluate(expression) {
  return cdp("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  }).then((result) => {
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    }
    return result.result?.value;
  });
}

async function waitFor(expression, message, timeout = 10000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (await evaluate(expression)) return;
    await delay(100);
  }
  throw new Error(`Timed out: ${message}`);
}

async function navigate(url) {
  await cdp("Page.navigate", { url });
  await waitFor("document.readyState === 'complete'", `navigation to ${url}`);
  await delay(300);
}

async function saveScreenshot(name, width, height, mobile = false, fullPage = true) {
  await cdp("Page.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height
  });
  await delay(200);
  const dimensions = await evaluate("({width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight})");
  check(dimensions.width <= width, `${name} overflows horizontally: ${dimensions.width}px > ${width}px`);
  const result = await cdp("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: fullPage,
    clip: { x: 0, y: 0, width, height: fullPage ? Math.max(height, dimensions.height) : height, scale: 1 }
  });
  await writeFile(resolve(previewDir, name), Buffer.from(result.data, "base64"));
}

async function test(name, callback) {
  await callback();
  console.log(`PASS ${name}`);
}

async function startServer() {
  await mkdir(previewDir, { recursive: true });
  server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      if (pathname.endsWith("/favicon.ico")) {
        response.writeHead(204).end();
        return;
      }
      const requested = resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
      if (requested !== root && !requested.startsWith(`${root}${sep}`)) {
        response.writeHead(403).end("Forbidden");
        return;
      }
      const contents = await readFile(requested);
      response.writeHead(200, { "content-type": mime[extname(requested)] || "application/octet-stream" });
      response.end(contents);
    } catch {
      response.writeHead(404).end("Not found");
    }
  });
  await new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function startChrome() {
  const chromePath = process.env.CHROME_BIN || "/usr/bin/google-chrome";
  if (!existsSync(chromePath)) throw new Error(`Chrome not found at ${chromePath}; set CHROME_BIN to a local Chrome executable.`);
  tempProfile = await mkdtemp(resolve(tmpdir(), "menu-leve-chrome-"));
  browser = spawn(chromePath, [
    "--headless=new", "--disable-background-networking", "--disable-sync", "--disable-extensions",
    "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0",
    `--user-data-dir=${tempProfile}`, "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  browser.stderr.setEncoding("utf8");
  browser.stderr.on("data", (chunk) => { stderr = `${stderr}${chunk}`.slice(-6000); });
  browser.once("exit", (code) => {
    if (code !== null && code !== 0) errors.push(`Chrome exited with ${code}: ${stderr}`);
  });
  const portFile = resolve(tempProfile, "DevToolsActivePort");
  const until = Date.now() + 12000;
  while (Date.now() < until && !existsSync(portFile)) {
    if (browser.exitCode !== null) throw new Error(`Chrome failed to start: ${stderr}`);
    await delay(100);
  }
  if (!existsSync(portFile)) throw new Error(`Chrome did not start its debugging endpoint: ${stderr}`);
  const port = Number((await readFile(portFile, "utf8")).split("\n")[0]);
  const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
  if (!response.ok) throw new Error(`Could not create Chrome tab (${response.status})`);
  const target = await response.json();
  targetId = target.id;
  session = new WebSocket(target.webSocketDebuggerUrl);
  session.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const callbacks = pending.get(message.id);
      pending.delete(message.id);
      callbacks.resolve(message);
    } else if (message.method === "Runtime.exceptionThrown") {
      errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      errors.push(message.params.entry.text);
    }
  });
  await new Promise((resolvePromise, reject) => {
    session.addEventListener("open", resolvePromise, { once: true });
    session.addEventListener("error", reject, { once: true });
  });
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
}

function legacyCatalog() {
  return {
    businessName: "Legacy Café",
    tagline: "A familiar menu",
    whatsappNumber: "258841234567",
    notice: "",
    categories: ["Todos", "Pratos", "Bebidas"],
    products: [{
      id: "legacy-rice", name: "Arroz do dia", description: "Arroz e legumes.",
      price: 250, category: "Pratos", symbol: "01"
    }]
  };
}

try {
  const baseUrl = await startServer();
  await startChrome();
  await cdp("Page.setDeviceMetricsOverride", {
    width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false, screenWidth: 1440, screenHeight: 1000
  });
  await navigate(`${baseUrl}/`);

  await test("English is default; bilingual demo and exact MZN/USD conversion render", async () => {
    const result = await evaluate(`({
      language: document.documentElement.lang,
      selector: document.getElementById("language-select").value,
      item: document.querySelector(".product-card h3")?.textContent,
      price: document.querySelector(".product-price")?.textContent,
      disclosure: document.getElementById("currency-note").textContent,
      count: document.querySelectorAll(".product-card").length
    })`);
    assert.equal(result.language, "en");
    assert.equal(result.selector, "en");
    assert.equal(result.item, "Sunrise bowl");
    assert.equal(result.price, "350 MT · $5.46 USD");
    assert.equal(await evaluate("formatPrice(250)"), "250 MT · $3.90 USD");
    assert.equal(result.count, 7);
    check(result.disclosure.includes("Illustrative demo rate only"), "the configured demo rate must be disclosed");
  });

  await test("language switching translates content and retains search, filter, and cart", async () => {
    await evaluate(`document.querySelector(".add-button").click(); document.getElementById("search").value="rice"; document.getElementById("search").dispatchEvent(new Event("input",{bubbles:true})); document.querySelectorAll(".category-button")[2].click();`);
    const selectedCategory = await evaluate("state.category");
    check(selectedCategory !== "all", "category should be selected");
    await evaluate(`document.getElementById("language-select").value="pt"; document.getElementById("language-select").dispatchEvent(new Event("change",{bubbles:true}));`);
    const result = await evaluate(`({
      language: document.documentElement.lang,
      selectedCategory: state.category,
      count: document.getElementById("cart-count").textContent,
      search: document.getElementById("search").value,
      results: document.querySelectorAll(".product-card").length,
      item: document.querySelector(".product-card h3")?.textContent,
      category: document.querySelector(".category-button[aria-pressed='true']")?.textContent,
      total: document.getElementById("cart-total").textContent
    })`);
    assert.equal(result.language, "pt");
    assert.equal(result.selectedCategory, selectedCategory);
    assert.equal(result.count, "1");
    assert.equal(result.search, "rice");
    assert.equal(result.results, 0);
    await evaluate(`document.getElementById("search").value=""; document.getElementById("search").dispatchEvent(new Event("input",{bubbles:true}));`);
    const localizedResult = await evaluate(`({item:document.querySelector(".product-card h3")?.textContent,category:document.querySelector(".category-button[aria-pressed='true']")?.textContent})`);
    assert.equal(localizedResult.item, "Arroz do mercado");
    assert.equal(localizedResult.category, "Pratos principais");
    assert.equal(result.total, "350 MT · $5.46 USD");
  });

  await test("Portuguese search, empty state, dual and primary-currency modes behave correctly", async () => {
    await evaluate(`document.getElementById("search").value="frango"; document.getElementById("search").dispatchEvent(new Event("input",{bubbles:true}));`);
    assert.equal(await evaluate("document.querySelector('.product-card h3')?.textContent"), "Frango grelhado com limão");
    await evaluate(`document.getElementById("search").value="xyz-no-result"; document.getElementById("search").dispatchEvent(new Event("input",{bubbles:true}));`);
    assert.equal(await evaluate("document.querySelector('.empty-state')?.textContent"), "Não encontrámos opções. Tente outra pesquisa.");
    await evaluate(`document.getElementById("search").value=""; document.getElementById("search").dispatchEvent(new Event("input",{bubbles:true})); state.category="all"; state.catalog.currencySettings.displayBothCurrencies=false; state.catalog.currencySettings.primaryCurrency="MZN"; applyLanguage();`);
    assert.equal(await evaluate("document.querySelector('.product-price')?.textContent"), "350 MT");
    check((await evaluate("document.getElementById('currency-note').textContent")).includes("desactivadas"), "single-currency mode should not claim the rate is missing");
    await evaluate(`state.catalog.currencySettings.primaryCurrency="USD"; applyLanguage();`);
    assert.equal(await evaluate("document.querySelector('.product-price')?.textContent"), "$5.46 USD");
    await evaluate(`state.catalog.currencySettings.exchangeRateMznPerUsd=null; applyLanguage();`);
    assert.equal(await evaluate("document.querySelector('.product-price')?.textContent"), "350 MT");
    check((await evaluate("document.getElementById('currency-note').textContent")).includes("taxa de câmbio"), "missing-rate disclosure should explain how to enable estimates");
    await evaluate(`state.catalog.currencySettings.exchangeRateMznPerUsd=64.1; state.catalog.currencySettings.displayBothCurrencies=true; state.catalog.currencySettings.primaryCurrency="MZN"; applyLanguage();`);
  });

  await test("cart quantities, exact totals, and localized WhatsApp message use both currencies", async () => {
    await evaluate(`document.getElementById("language-select").value="en"; document.getElementById("language-select").dispatchEvent(new Event("change",{bubbles:true})); state.category="all"; state.search=""; document.getElementById("search").value=""; renderCategories(); renderProducts();`);
    await evaluate(`const item=state.catalog.products.find(p=>p.id==="sunrise-bowl"); changeQuantity(item.id,1);`);
    assert.equal(await evaluate("document.getElementById('cart-total').textContent"), "700 MT · $10.92 USD");
    await evaluate(`state.catalog.whatsappNumber="+258 (84) 123 4567"; window.__openedOrder=""; window.open=(url)=>{window.__openedOrder=url; return null}; beginCheckout();`);
    check((await evaluate("window.__openedOrder")).startsWith("https://wa.me/258841234567?text="), "WhatsApp phone formatting should normalize to digits");
    const order = await evaluate("decodeURIComponent(window.__openedOrder.split('?text=')[1])");
    check(order.includes("Hello! I would like to place this order with Green Bowl Café:"), "order should use the English business name");
    check(order.includes("2 × Sunrise bowl — 700 MT · $10.92 USD"), "order should include line total in both currencies");
    check(order.includes("Estimated total: 700 MT · $10.92 USD"), "order should include the matching total");
    check(order.includes("not a live conversion"), "order should disclose the configured estimate");
    await evaluate(`document.getElementById("language-select").value="pt"; document.getElementById("language-select").dispatchEvent(new Event("change",{bubbles:true}));`);
    assert.equal(await evaluate("document.getElementById('cart-count').textContent"), "2");
    check((await evaluate("document.querySelector('.cart-line h3').textContent")) === "Tigela do amanhecer", "cart content should switch to Portuguese without losing quantities");
    check((await evaluate("document.getElementById('order-help').textContent")).includes("O WhatsApp abrirá"), "order instructions should switch to Portuguese");
    const localizedOrder = await evaluate("buildOrderMessage()");
    check(localizedOrder.includes("Olá! Gostaria de fazer este pedido para Café Tigela Verde:"), "WhatsApp message should use the Portuguese business name");
    check(localizedOrder.includes("Total estimado: 700 MT · $10.92 USD"), "Portuguese WhatsApp message should preserve both-currency total");
  });

  await test("legacy catalogue loads into the menu with safe language fallback", async () => {
    const legacy = JSON.stringify(legacyCatalog()).replaceAll("<", "\\u003c");
    const script = `(() => { const original=window.fetch.bind(window); let used=false; window.fetch=(input,init)=>{ if(!used && String(input).includes("catalog.json")){used=true;return Promise.resolve(new Response(${JSON.stringify(legacy)},{status:200,headers:{"content-type":"application/json"}}));} return original(input,init); }; })();`;
    const { identifier } = await cdp("Page.addScriptToEvaluateOnNewDocument", { source: script });
    await navigate(`${baseUrl}/`);
    const result = await evaluate(`({name:document.getElementById("business-name").textContent, product:document.querySelector(".product-card h3")?.textContent, price:document.querySelector(".product-price")?.textContent, categories:document.querySelectorAll(".category-button").length})`);
    assert.equal(result.name, "Legacy Café");
    assert.equal(result.product, "Arroz do dia");
    assert.equal(result.price, "250 MT");
    assert.equal(result.categories, 3);
    await evaluate(`document.getElementById("language-select").value="pt"; document.getElementById("language-select").dispatchEvent(new Event("change",{bubbles:true}));`);
    assert.equal(await evaluate("document.querySelector('.product-card h3')?.textContent"), "Arroz do dia");
    assert.equal(await evaluate("document.querySelector('.category-button:nth-child(2)')?.textContent"), "Pratos");
    await cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    await navigate(`${baseUrl}/`);
  });

  await test("editor preserves bilingual data on language switch and exports/imports exact currency settings", async () => {
    await navigate(`${baseUrl}/editor.html`);
    await evaluate(`Object.assign(document.getElementById("business-name-en"),{value:"Green Table"}); Object.assign(document.getElementById("business-name-pt"),{value:"Mesa Verde"}); Object.assign(document.getElementById("tagline-en"),{value:"Fresh every day"}); Object.assign(document.getElementById("tagline-pt"),{value:"Fresco todos os dias"}); Object.assign(document.getElementById("exchange-rate"),{value:"64.1"}); Object.assign(document.getElementById("rate-label"),{value:"Test rate · illustrative only"});`);
    await evaluate(`const values={nameEn:"Sunrise bowl",namePt:"Tigela do amanhecer",descriptionEn:"Fruit and yoghurt",descriptionPt:"Fruta e iogurte",price:"250",categoryEn:"Bowls",categoryPt:"Tigelas"}; for(const [name,value] of Object.entries(values)){document.querySelector('[name="'+name+'"]').value=value;} document.querySelector('[name="available"]').checked=true;`);
    await evaluate(`document.getElementById("editor-language").value="pt"; document.getElementById("editor-language").dispatchEvent(new Event("change",{bubbles:true}));`);
    const editor = await evaluate(`({lang:document.documentElement.lang,name:document.querySelector('[name="nameEn"]').value,business:document.getElementById("business-name-pt").value,title:document.querySelector("[data-i18n=products]").textContent})`);
    assert.equal(editor.lang, "pt");
    assert.equal(editor.name, "Sunrise bowl");
    assert.equal(editor.business, "Mesa Verde");
    assert.equal(editor.title, "Produtos e preços");
    await evaluate(`window.__downloadJson=null; const originalClick=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){if(this.download){fetch(this.href).then(r=>r.text()).then(text=>window.__downloadJson=text);return;}return originalClick.call(this)}; document.getElementById("menu-form").requestSubmit();`);
    await waitFor("Boolean(window.__downloadJson)", "catalogue export");
    const exported = JSON.parse(await evaluate("window.__downloadJson"));
    assert.deepEqual(exported.businessName, { en: "Green Table", pt: "Mesa Verde" });
    assert.deepEqual(exported.currencySettings, {
      exchangeRateMznPerUsd: 64.1, rateLabel: "Test rate · illustrative only",
      displayBothCurrencies: true, primaryCurrency: "MZN"
    });
    assert.deepEqual(exported.products[0].name, { en: "Sunrise bowl", pt: "Tigela do amanhecer" });
    assert.deepEqual(exported.products[0].category, { en: "Bowls", pt: "Tigelas" });
    await evaluate(`(()=>{const file=new File([window.__downloadJson],"catalog.json",{type:"application/json"}); const transfer=new DataTransfer(); transfer.items.add(file); const input=document.getElementById("import-file"); input.files=transfer.files; input.dispatchEvent(new Event("change",{bubbles:true}));})()`);
    await waitFor("document.querySelector('[name=\"namePt\"]')?.value === 'Tigela do amanhecer'", "editor re-import");
    const reopened = await evaluate(`({rate:document.getElementById("exchange-rate").value,label:document.getElementById("rate-label").value,primary:document.getElementById("primary-currency").value,both:document.getElementById("display-both").checked,price:document.querySelector('[name="price"]').value})`);
    assert.equal(reopened.rate, "64.1");
    assert.equal(reopened.label, "Test rate · illustrative only");
    assert.equal(reopened.primary, "MZN");
    assert.equal(reopened.both, true);
    assert.equal(reopened.price, "250");
  });

  await test("editor imports the previous single-language catalogue and validates USD primary rate", async () => {
    const legacy = JSON.stringify(legacyCatalog()).replaceAll("<", "\\u003c");
    await evaluate(`(()=>{const file=new File([${JSON.stringify(legacy)}],"legacy.json",{type:"application/json"}); const transfer=new DataTransfer(); transfer.items.add(file); const input=document.getElementById("import-file"); input.files=transfer.files; input.dispatchEvent(new Event("change",{bubbles:true}));})()`);
    await waitFor("document.querySelector('[name=\"nameEn\"]')?.value === 'Arroz do dia'", "legacy editor import");
    const imported = await evaluate(`({nameEn:document.querySelector('[name="nameEn"]').value,namePt:document.querySelector('[name="namePt"]').value,catEn:document.querySelector('[name="categoryEn"]').value,catPt:document.querySelector('[name="categoryPt"]').value,rate:document.getElementById("exchange-rate").value})`);
    assert.equal(imported.nameEn, "Arroz do dia");
    assert.equal(imported.namePt, "Arroz do dia");
    assert.equal(imported.catEn, "Pratos");
    assert.equal(imported.catPt, "Pratos");
    assert.equal(imported.rate, "");
    await evaluate(`document.getElementById("primary-currency").value="USD"; document.getElementById("menu-form").requestSubmit();`);
    check((await evaluate("document.getElementById('editor-status').textContent")).includes("taxa MZN por USD"), "USD-only export must require an exchange rate");
  });

  await test("editor also opens directly from the local file system", async () => {
    await navigate(pathToFileURL(resolve(root, "editor.html")).href);
    assert.equal(await evaluate("document.title"), "Edit menu — Menu Leve");
    assert.equal(await evaluate("document.querySelectorAll('.product-row').length"), 1);
    assert.equal(await evaluate("document.getElementById('editor-language').value"), "en");
  });

  if (process.env.MENU_LEVE_SKIP_SCREENSHOTS !== "1") {
    await navigate(`${baseUrl}/`);
    await evaluate(`document.getElementById("language-select").value="en"; document.getElementById("language-select").dispatchEvent(new Event("change",{bubbles:true}));`);
    await saveScreenshot("menu-desktop.png", 1440, 1000);
    await evaluate(`document.getElementById("language-select").value="pt"; document.getElementById("language-select").dispatchEvent(new Event("change",{bubbles:true}));`);
    await saveScreenshot("menu-mobile.png", 390, 844, true);
    await evaluate(`document.getElementById("language-select").value="en"; document.getElementById("language-select").dispatchEvent(new Event("change",{bubbles:true})); const p=state.catalog.products[0]; changeQuantity(p.id,2); document.getElementById("open-cart").click();`);
    await saveScreenshot("menu-order.png", 1440, 1000, false, false);
    await navigate(`${baseUrl}/editor.html`);
    await evaluate(`document.getElementById("business-name-en").value="Green Table"; document.getElementById("business-name-pt").value="Mesa Verde"; document.getElementById("exchange-rate").value="64.1"; document.getElementById("rate-label").value="Illustrative demo rate only — not current"; for(const [name,value] of Object.entries({nameEn:"Sunrise bowl",namePt:"Tigela do amanhecer",descriptionEn:"Fruit and yoghurt",descriptionPt:"Fruta e iogurte",price:"350",categoryEn:"Bowls",categoryPt:"Tigelas"})){document.querySelector('[name="'+name+'"]').value=value;}`);
    await saveScreenshot("editor-desktop.png", 1440, 1100);
    await navigate(`${baseUrl}/previews/cover.svg`);
    await saveScreenshot("cover.png", 1200, 800);
    console.log("Updated genuine browser screenshots in previews/.");
  }

  if (errors.length) throw new Error(`Browser console/runtime errors:\n${errors.join("\n")}`);
  console.log("PASS no browser console/runtime errors");
} catch (error) {
  console.error(error);
  if (errors.length) console.error(`Browser errors:\n${errors.join("\n")}`);
  process.exitCode = 1;
} finally {
  if (session?.readyState === WebSocket.OPEN) session.close();
  if (browser && browser.exitCode === null) {
    browser.kill("SIGTERM");
    await Promise.race([new Promise((resolvePromise) => browser.once("exit", resolvePromise)), delay(3000)]);
  }
  if (server) await new Promise((resolvePromise) => server.close(resolvePromise));
  if (tempProfile) {
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        await rm(tempProfile, { recursive: true, force: true });
        break;
      } catch (error) {
        if (error.code !== "ENOTEMPTY" && error.code !== "EBUSY") throw error;
        await delay(200);
      }
    }
  }
}
