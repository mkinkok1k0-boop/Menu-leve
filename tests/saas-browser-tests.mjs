import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";

// fileURLToPath is required on Windows: URL#pathname yields "/C:/..." and
// resolve() would then produce "C:\\C:\\...".
const root = resolve(process.env.MENU_LEVE_ROOT || fileURLToPath(new URL("../", import.meta.url)));
const previewDir = resolve(root, "previews");
const externalBaseUrl = process.env.MENU_LEVE_TEST_URL?.replace(/\/$/, "");
const errors = [];
let vite;
let browser;
let session;
let tempProfile;
let nextId = 1;
const pending = new Map();

async function cdp(method, params = {}) {
  const id = nextId++;
  const response = new Promise((resolvePromise, reject) => pending.set(id, { resolve: resolvePromise, reject }));
  session.send(JSON.stringify({ id, method, params }));
  const message = await response;
  if (message.error) throw new Error(`${method}: ${message.error.message}`);
  return message.result;
}

async function evaluate(expression) {
  const result = await cdp("Runtime.evaluate", {
    expression, awaitPromise: true, returnByValue: true, userGesture: true
  });
  if (result.exceptionDetails) {
    throw new Error(result.result?.description || result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result?.value;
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
  await waitFor("!document.querySelector('.loading-state')", `page scripts for ${url}`, 12000).catch(() => {});
  await delay(200);
}

async function test(name, callback) {
  await callback();
  console.log(`PASS ${name}`);
}

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const candidates = process.platform === "win32"
    ? [
      resolve(process.env.PROGRAMFILES || "C:\\Program Files", "Google/Chrome/Application/chrome.exe"),
      resolve(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Google/Chrome/Application/chrome.exe"),
      resolve(process.env.LOCALAPPDATA || "", "Google/Chrome/Application/chrome.exe"),
      resolve(process.env.PROGRAMFILES || "C:\\Program Files", "Microsoft/Edge/Application/msedge.exe")
    ]
    : process.platform === "darwin"
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
      : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((candidate) => existsSync(candidate)) || "";
}

async function startChrome() {
  const chromePath = findChrome();
  if (!chromePath) throw new Error("Chrome not found; set CHROME_BIN to a local Chrome executable.");
  tempProfile = await mkdtemp(resolve(tmpdir(), "menu-leve-saas-chrome-"));
  browser = spawn(chromePath, [
    "--headless=new", "--disable-background-networking", "--disable-sync", "--disable-extensions",
    "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0",
    `--user-data-dir=${tempProfile}`, "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  browser.stderr.setEncoding("utf8");
  browser.stderr.on("data", (chunk) => { stderr = `${stderr}${chunk}`.slice(-6000); });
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
  session = new WebSocket(target.webSocketDebuggerUrl);
  session.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id).resolve(message);
      pending.delete(message.id);
    } else if (message.method === "Runtime.exceptionThrown") {
      errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      errors.push(`${message.params.entry.text} ${message.params.entry.url || ""}`);
    } else if (message.method === "Network.responseReceived" && message.params.response.status >= 400) {
      errors.push(`HTTP ${message.params.response.status} ${message.params.response.url}`);
    }
  });
  await new Promise((resolvePromise, reject) => {
    session.addEventListener("open", resolvePromise, { once: true });
    session.addEventListener("error", reject, { once: true });
  });
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  await cdp("Network.enable");
}

async function screenshot(name, width, height, mobile = false, fullPage = true) {
  await cdp("Page.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height
  });
  await delay(150);
  const dimensions = await evaluate("({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight})");
  assert.ok(dimensions.width <= width, `${name} horizontal overflow: ${dimensions.width}px > ${width}px`);
  const result = await cdp("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: fullPage,
    clip: { x: 0, y: 0, width, height: fullPage ? Math.max(height, dimensions.height) : height, scale: 1 }
  });
  await writeFile(resolve(previewDir, name), Buffer.from(result.data, "base64"));
}

async function selectFile(selector, contents, name) {
  const script = `(() => {
    const file = new File([${JSON.stringify(contents)}], ${JSON.stringify(name)}, {type:"application/json"});
    const transfer = new DataTransfer(); transfer.items.add(file);
    const input = document.querySelector(${JSON.stringify(selector)});
    input.files = transfer.files; input.dispatchEvent(new Event("change", {bubbles:true}));
  })()`;
  await evaluate(script);
}

try {
  await mkdir(previewDir, { recursive: true });
  let baseUrl = externalBaseUrl;
  if (!baseUrl) {
    vite = await createViteServer({
      configFile: resolve(root, "vite.config.js"),
      root,
      server: { host: "127.0.0.1", port: 0, strictPort: false },
      logLevel: "error"
    });
    await vite.listen();
    const address = vite.httpServer.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  }
  await startChrome();
  await cdp("Page.setDeviceMetricsOverride", {
    width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false, screenWidth: 1440, screenHeight: 1000
  });
  await navigate(`${baseUrl}/`);

  await test("English landing page loads with no ordering or food-payment interface", async () => {
    const result = await evaluate(`({
      lang:document.documentElement.lang,
      title:document.title,
      auth:document.getElementById("auth-config-status").textContent,
      buttons:[...document.querySelectorAll("button")].map(x=>x.textContent).join(" "),
      oldIds:!!document.querySelector("#cart,#open-cart,#whatsapp-order")
    })`);
    assert.equal(result.lang, "en");
    assert.match(result.title, /menu maker/i);
    assert.match(result.auth, /not configured/i);
    assert.equal(result.oldIds, false);
    assert.doesNotMatch(result.buttons, /order|checkout|cart|whatsapp/i);
    assert.equal(await evaluate("document.getElementById('create-menu').disabled"), true);
  });

  await test("interface language switches to Portuguese and back", async () => {
    await evaluate(`document.getElementById("ui-language").value="pt"; document.getElementById("ui-language").dispatchEvent(new Event("change",{bubbles:true}))`);
    assert.equal(await evaluate("document.documentElement.lang"), "pt");
    assert.equal(await evaluate("document.querySelector('[data-i18n=navMenus]').textContent"), "Os meus menus");
    assert.equal(await evaluate("document.querySelector('.preview-dish strong').textContent"), "Tigela do amanhecer");
    assert.equal(await evaluate("document.querySelector('[name=exchangeRate]').placeholder"), "Deixe vazio para mostrar apenas MZN");
    await evaluate(`document.getElementById("ui-language").value="en"; document.getElementById("ui-language").dispatchEvent(new Event("change",{bubbles:true}))`);
    assert.equal(await evaluate("document.querySelector('[data-i18n=navMenus]').textContent"), "My menus");
  });

  await test("local sample editor edits bilingual content and renders exact dual-currency prices", async () => {
    await evaluate(`document.getElementById("local-demo").click()`);
    await evaluate(`document.getElementById("add-dish").click()`);
    const values = {
      businessEn: "Green Table", businessPt: "Mesa Verde",
      taglineEn: "Fresh every day", taglinePt: "Fresco todos os dias",
      exchangeRate: "64.1", rateLabel: "Test rate only"
    };
    for (const [name, value] of Object.entries(values)) {
      await evaluate(`(() => {const input=document.querySelector('[name="${name}"]'); input.value=${JSON.stringify(value)}; input.dispatchEvent(new Event("input",{bubbles:true}));})()`);
    }
    const rateLabelValidation = await evaluate(`(() => {
      const input=document.querySelector('[name="rateLabel"]');
      const previous=input.value;
      input.value="";
      try { window.MENU_LEVE_APP.collectEditor(); return "accepted"; }
      catch (error) { return error.message; }
      finally { input.value=previous; }
    })()`);
    assert.equal(rateLabelValidation, "Add the date or source label for the configured exchange rate.");
    const itemFields = {
      "dish-name-en": "Market rice", "dish-name-pt": "Arroz do mercado",
      "dish-description-en": "Rice and vegetables", "dish-description-pt": "Arroz e legumes",
      "dish-price": "250"
    };
    for (const [name, value] of Object.entries(itemFields)) {
      await evaluate(`(() => {const cards=document.querySelectorAll(".dish-editor"); const input=cards[cards.length-1].querySelector('[name="${name}"]'); input.value=${JSON.stringify(value)}; input.dispatchEvent(new Event("input",{bubbles:true}));})()`);
    }
    for (const [name, value] of Object.entries({ "category-en": "Rice & plates", "category-pt": "Arroz e pratos" })) {
      await evaluate(`(() => {const input=document.querySelector(".category-editor [name='${name}']"); input.value=${JSON.stringify(value)}; input.dispatchEvent(new Event("input",{bubbles:true}));})()`);
    }
    await evaluate(`document.getElementById("ui-language").value="pt"; document.getElementById("ui-language").dispatchEvent(new Event("change",{bubbles:true}))`);
    assert.equal(await evaluate("document.querySelector('.category-editor [name=category-pt]').value"), "Arroz e pratos");
    assert.equal(await evaluate("document.querySelector('.dish-editor:last-child [name=dish-name-en]').value"), "Market rice");
    assert.equal(await evaluate("document.querySelector('.editor-section summary').textContent.includes('Detalhes do menu')"), true);
    await evaluate(`document.getElementById("ui-language").value="en"; document.getElementById("ui-language").dispatchEvent(new Event("change",{bubbles:true}))`);
    await evaluate(`document.getElementById("preview-language").value="pt"; document.getElementById("preview-language").dispatchEvent(new Event("change",{bubbles:true}))`);
    const portuguese = await evaluate(`({
      business:document.querySelector(".menu-preview-header h2").textContent,
      item:[...document.querySelectorAll(".preview-item")].find(node=>node.textContent.includes("Arroz do mercado"))?.querySelector("strong").textContent,
      price:[...document.querySelectorAll(".preview-item")].find(node=>node.textContent.includes("Arroz do mercado"))?.querySelector(".preview-price").textContent,
      disclosure:document.querySelector(".menu-preview .preview-disclosure")?.textContent
    })`);
    assert.equal(portuguese.business, "Mesa Verde");
    assert.equal(portuguese.item, "Arroz do mercado");
    assert.equal(portuguese.price, "250 MT · $3.90 USD");
    assert.equal(await evaluate("document.querySelector('.preview-category h3').textContent"), "Arroz e pratos");
    assert.match(portuguese.disclosure, /taxa configurada/i);

    await evaluate(`document.getElementById("preview-language").value="en"; document.getElementById("preview-language").dispatchEvent(new Event("change",{bubbles:true}))`);
    assert.equal(await evaluate(`[...document.querySelectorAll(".preview-item")].find(node=>node.textContent.includes("Market rice"))?.querySelector("strong").textContent`), "Market rice");
    await evaluate(`document.querySelector('[name="displayBothCurrencies"]').checked=false; document.querySelector('[name="displayBothCurrencies"]').dispatchEvent(new Event("change",{bubbles:true})); document.querySelector('[name="primaryCurrency"]').value="USD"; document.querySelector('[name="primaryCurrency"]').dispatchEvent(new Event("change",{bubbles:true}))`);
    assert.equal(await evaluate(`[...document.querySelectorAll(".preview-item")].find(node=>node.textContent.includes("Market rice"))?.querySelector(".preview-price").textContent`), "$3.90 USD");
    await evaluate(`document.querySelector('[name="displayBothCurrencies"]').checked=true; document.querySelector('[name="displayBothCurrencies"]').dispatchEvent(new Event("change",{bubbles:true})); document.querySelector('[name="primaryCurrency"]').value="MZN"; document.querySelector('[name="primaryCurrency"]').dispatchEvent(new Event("change",{bubbles:true}))`);
    assert.equal(await evaluate(`[...document.querySelectorAll(".preview-item")].find(node=>node.textContent.includes("Market rice"))?.querySelector(".preview-price").textContent`), "250 MT · $3.90 USD");
    assert.equal(await evaluate("document.getElementById('save-project').disabled"), true);
    assert.match(await evaluate("document.getElementById('save-project').textContent"), /sign in/i);

    const dishOrder = await evaluate(`(() => {
      const list=document.getElementById("dish-list"), before=[...list.querySelectorAll(".dish-editor")].map(node=>node.dataset.id);
      list.querySelector(".dish-editor:last-child [data-action=up]").click();
      const moved=[...list.querySelectorAll(".dish-editor")].map(node=>node.dataset.id);
      list.querySelector(".dish-editor:nth-last-child(2) [data-action=down]").click();
      const restored=[...list.querySelectorAll(".dish-editor")].map(node=>node.dataset.id);
      return {before,moved,restored};
    })()`);
    assert.equal(dishOrder.moved.at(-2), dishOrder.before.at(-1));
    assert.deepEqual(dishOrder.restored, dishOrder.before);

    await evaluate(`(async()=>{
      const canvas=document.createElement("canvas"); canvas.width=32; canvas.height=32;
      const context=canvas.getContext("2d"); context.fillStyle="#355b45"; context.fillRect(0,0,32,32);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      const file=new File([blob],"dish.png",{type:"image/png"});
      const transfer=new DataTransfer(); transfer.items.add(file);
      const input=document.querySelector(".dish-editor:last-child input[type=file]");
      input.files=transfer.files; input.dispatchEvent(new Event("change",{bubbles:true}));
    })()`);
    await waitFor("window.MENU_LEVE_APP.state.catalog.products.at(-1).image.startsWith('data:image/webp;base64,')", "compressed dish photo");
    await waitFor("document.querySelector('.dish-editor:last-child img.dish-thumbnail')?.naturalWidth > 0", "dish thumbnail render");
    assert.ok(await evaluate("document.querySelector('.dish-editor:last-child img.dish-thumbnail')?.naturalWidth > 0"));
  });

  await test("catalogue JSON import/export retains translations and rate settings; standalone export is portable", async () => {
    const json = await evaluate(`(async()=>{
      const original=URL.createObjectURL;
      URL.createObjectURL=(blob)=>{window.__catalogBlob=blob.text(); return "blob:catalog";};
      HTMLAnchorElement.prototype.click=function(){};
      window.MENU_LEVE_APP.exportCatalog();
      const output=await window.__catalogBlob; URL.createObjectURL=original; return output;
    })()`);
    const exported = JSON.parse(json);
    assert.deepEqual(exported.businessName, { en: "Green Table", pt: "Mesa Verde" });
    assert.deepEqual(exported.currencySettings, {
      exchangeRateMznPerUsd: 64.1, rateLabel: "Test rate only",
      displayBothCurrencies: true, primaryCurrency: "MZN"
    });
    assert.deepEqual(exported.products.at(-1).name, { en: "Market rice", pt: "Arroz do mercado" });

    const html = await evaluate(`(async()=>{
      const original=URL.createObjectURL;
      URL.createObjectURL=(blob)=>{window.__htmlBlob=blob.text(); return "blob:html";};
      window.MENU_LEVE_APP.exportHtml();
      const output=await window.__htmlBlob; URL.createObjectURL=original; return output;
    })()`);
    assert.match(html, /Print \/ Save PDF/);
    assert.match(html, /USD amounts are estimates/);
    assert.doesNotMatch(html, /whatsapp|checkout|shopping cart/i);

    await selectFile("#import-catalog", JSON.stringify(exported), "bilingual.json");
    await waitFor("document.querySelector('.dish-editor:last-child [name=\"dish-name-pt\"]')?.value === 'Arroz do mercado'", "catalogue re-import");
    const state = await evaluate(`({
      rate:document.querySelector('[name="exchangeRate"]').value,
      label:document.querySelector('[name="rateLabel"]').value,
      both:document.querySelector('[name="displayBothCurrencies"]').checked,
      language:document.querySelector('.dish-editor:last-child [name="dish-name-pt"]')?.value
    })`);
    assert.equal(state.rate, "64.1");
    assert.equal(state.label, "Test rate only");
    assert.equal(state.both, true);
    assert.equal(state.language, "Arroz do mercado");

    const legacy = {
      businessName: "Legacy Café", tagline: "Old menu",
      categories: ["Todos", "Pratos"],
      products: [{ id: "legacy", name: "Arroz do dia", description: "", price: 250, category: "Pratos" }]
    };
    await selectFile("#import-catalog", JSON.stringify(legacy), "legacy.json");
    await waitFor("document.querySelector('[name=\"dish-name-en\"]')?.value === 'Arroz do dia'", "legacy catalogue import");
    const fallback = await evaluate(`({
      english:document.querySelector('[name="dish-name-en"]').value,
      portuguese:document.querySelector('[name="dish-name-pt"]').value
    })`);
    assert.equal(fallback.english, "Arroz do dia");
    assert.equal(fallback.portuguese, "Arroz do dia");
    assert.equal(await evaluate("window.MENU_LEVE_APP.collectEditor().currencySettings.exchangeRateMznPerUsd"), null);
  });

  await test("example catalogue preview switches languages and has no order workflow", async () => {
    await navigate(`${baseUrl}/menu-preview.html`);
    const result = await evaluate(`({
      business:document.querySelector(".menu-preview-header h2").textContent,
      item:document.querySelector(".preview-item-details strong").textContent,
      price:document.querySelector(".preview-price").textContent,
      select:document.querySelector(".preview-site-header select")?.value,
      order:!!document.querySelector("#cart,#checkout,#whatsapp-order")
    })`);
    assert.equal(result.business, "Green Bowl Café");
    assert.equal(result.item, "Sunrise bowl");
    assert.equal(result.price, "350 MT · $5.46 USD");
    assert.equal(result.select, "en");
    assert.equal(result.order, false);
    await evaluate(`document.querySelector(".preview-site-header select").value="pt"; document.querySelector(".preview-site-header select").dispatchEvent(new Event("change",{bubbles:true}))`);
    assert.equal(await evaluate("document.querySelector('.preview-item-details strong').textContent"), "Tigela do amanhecer");
    assert.equal(await evaluate("document.querySelector('.preview-site-header .text-link').textContent"), "Voltar ao criador de menus ↗");
  });

  await test("desktop/mobile layout stays within viewport and captures genuine current previews", async () => {
    await navigate(`${baseUrl}/`);
    await screenshot("cover.png", 1440, 1000);
    await screenshot("saas-home-desktop.png", 1440, 1000);
    await evaluate(`document.querySelector('.nav-button[data-page="pricing"]').click()`);
    await screenshot("pricing-desktop.png", 1440, 1000);
    await navigate(`${baseUrl}/`);
    await evaluate(`document.getElementById("local-demo").click()`);
    await screenshot("editor-desktop.png", 1440, 1100);
    await navigate(`${baseUrl}/menu-preview.html`);
    await screenshot("menu-desktop.png", 1440, 1000);
    await screenshot("menu-mobile.png", 390, 844, true);
    await evaluate(`document.querySelector(".preview-site-header select").value="pt"; document.querySelector(".preview-site-header select").dispatchEvent(new Event("change",{bubbles:true}))`);
    await screenshot("menu-mobile-pt.png", 390, 844, true);
    await navigate(`${baseUrl}/`);
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const keyboardFocus = await evaluate(`({
      element:document.activeElement.tagName,
      outline:getComputedStyle(document.activeElement).outlineStyle,
      width:getComputedStyle(document.activeElement).outlineWidth
    })`);
    assert.equal(keyboardFocus.element, "A");
    assert.equal(keyboardFocus.outline, "solid");
    assert.equal(keyboardFocus.width, "3px");
  });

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
  if (vite) await vite.close();
  if (tempProfile) {
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        await rm(tempProfile, { recursive: true, force: true });
        break;
      } catch (error) {
        if (!["ENOTEMPTY", "EBUSY"].includes(error.code)) throw error;
        await delay(200);
      }
    }
  }
}
