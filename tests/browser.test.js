import test from "node:test";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES, SUPPORTED_OPTIONAL_MODULE_FILES } from "../src/js/module.js";
import { parseSaveHeader, parseSavedGame } from "../src/js/save.js";
import { createAmbiguousLayoutSave, createCandidateCappedSave, createSyntheticSave } from "./helpers/synthetic-save.js";

const moduleDir = process.env.WARBENDER_MODULE_DIR || resolve("big-diff-module");
const hasModule = REQUIRED_MODULE_FILES.every((name) => existsSync(resolve(moduleDir, name)));
const savePath = resolve("tests/fixtures/sg00-big-diff-module.sav");
const nativeModuleDir = resolve("tests/fixtures/native_sav_and_module");
const nativeSavePath = resolve(nativeModuleDir, "sg00.sav");
const hasNativeModule = REQUIRED_MODULE_FILES.every((name) => existsSync(resolve(nativeModuleDir, name)));
const chromiumLaunchOptions = () => ({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

test("standalone HTML opens via file://, mounts Lime UI and reads the selected save header", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    await page.context().setOffline(true);
    page.setDefaultTimeout(5000);
    const pageErrors = [];
    const consoleErrors = [];
    const networkRequests = [];
    page.on("request", (request) => networkRequests.push(request.url()));
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    try {
      await page.getByRole("heading", { name: "M&B Warband Save Editor" }).waitFor();
    } catch (error) {
      throw new Error(`${error.message}\nBODY: ${await page.locator("body").innerText()}\nPAGE: ${pageErrors.join("; ")}\nCONSOLE: ${consoleErrors.join("; ")}`);
    }
    await page.getByRole("button", { name: /Troops/ }).waitFor();
    await page.getByText("No game record selected").waitFor();
    await page.getByText("Select a parsed game record to inspect its fields.").waitFor();
    const leftSplitter = page.getByRole("separator", { name: "Resize data categories panel" });
    await leftSplitter.focus(); await page.keyboard.press("ArrowRight");
    assert.equal(await leftSplitter.getAttribute("aria-valuenow"), "240");
    assert.equal(await page.evaluate(() => localStorage.getItem("warbender-panel-widths")), '{"left":240,"right":320}');
    const rightSplitter = page.getByRole("separator", { name: "Resize properties panel" });
    await rightSplitter.focus(); await page.keyboard.press("ArrowLeft");
    assert.equal(await rightSplitter.getAttribute("aria-valuenow"), "330");
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("heading", { name: "Settings" }).waitFor();
    await page.locator("#theme-setting").selectOption("dark");
    assert.equal(await page.locator("body").evaluate((body) => body.classList.contains("dark")), true);
    await page.getByRole("button", { name: "Reset panel widths" }).click();
    assert.equal(await leftSplitter.getAttribute("aria-valuenow"), "230");
    await page.locator("#theme-setting").selectOption("system");
    await page.locator("#settings-dialog button[data-ui-action='closeSettings']").click();
    await page.getByRole("button", { name: "About" }).click();
    await page.getByText("Version 0.1.0 · Client-side Warband save editor").waitFor();
    await page.locator("#about-dialog").getByText("Save files are read and edited in this browser. The original file is never overwritten.").waitFor();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.evaluate(() => { window.showDirectoryPicker = undefined; });
    await page.getByRole("button", { name: "WMMX", exact: true }).click();
    await page.locator("#module-constants-file").setInputFiles({ name: "module_constants.py", mimeType: "text/plain", buffer: Buffer.from("slot_troop_rank = 0x10\nrank_next = slot_troop_rank + 1\nunsafe = __import__('os').getcwd()") });
    await page.getByText("Generated 2 XML fragment(s); 1 unsupported line(s).").waitFor();
    assert.match(await page.locator("#wmmx-fragment-output").textContent(), /<slot index="16" name="troop_rank" \/>/);
    assert.match(await page.locator("#wmmx-fragment-output").textContent(), /<option name="rank_next" value="17" \/>/);
    assert.match(await page.locator("#wmmx-generator-warnings").textContent(), /unsafe/);
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)) })));
    await page.locator("#module-files-manual").setInputFiles(moduleFiles);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(savePath);
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.getByRole("heading", { name: "sg00-big-diff-module.sav" }).waitFor({ timeout: 30000 });
    await page.getByText("WRDR (0x52445257)").waitFor();
    await page.getByText("1174", { exact: true }).waitFor();
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(networkRequests.filter((url) => /^https?:/i.test(url)), [], "standalone app must not request network resources");
    assert.equal(new URL(page.url()).protocol, "file:");
  } finally {
    await browser.close();
  }
});

test("save can be parsed and exported raw before attaching its module", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ acceptDownloads: true }); page.setDefaultTimeout(20000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#save-file").setInputFiles(savePath);
    const add = page.getByRole("button", { name: "Add Save to Library" });
    await page.waitForFunction(() => document.querySelector("#add-save-entry")?.disabled === false);
    await add.click();
    await page.getByRole("heading", { name: "sg00-big-diff-module.sav" }).waitFor({ timeout: 30000 });
    try { await page.locator(".statusbar").getByText(/Save parsed; round-trip is byte-exact/).waitFor(); }
    catch (error) { throw new Error(`${error.message}\nSTATUS: ${await page.locator(".statusbar").innerText()}\nBODY: ${await page.locator("body").innerText()}`); }
    await page.locator('[data-category-id="game_data"]').click();
    await page.locator('[data-key="game_data:0"]').click();
    const gameTime = page.getByRole("textbox", { name: "game_time" });
    await gameTime.waitFor();
    const originalGameTime = Number(await gameTime.inputValue());
    await gameTime.fill(String(originalGameTime + 1)); await gameTime.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();
    assert.equal(await page.locator("#export-save").isDisabled(), false);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const rawDownload = await downloadPromise;
    const rawOutput = await readFile(await rawDownload.path());
    assert.notDeepEqual(rawOutput, await readFile(savePath), "raw edit must change the exported copy");
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, await readFile(resolve(moduleDir, name), "utf8")]));
    const module = parseModule(new Map(moduleFiles)).module;
    const parsedExport = parseSavedGame(rawOutput, module);
    assert.equal(Number(parsedExport.game.game_time), originalGameTime + 1, "edited raw field must survive complete-module reparse");

    const uploadModuleFiles = moduleFiles.map(([name, text]) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) }));
    await page.getByRole("button", { name: "Attach / Select Module" }).click();
    await page.locator("#module-files-manual").setInputFiles(uploadModuleFiles);
    await page.locator("#switch-dialog button[value=discard]").click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    assert.equal(await page.locator("#export-save").isDisabled(), false);
    assert.deepEqual(errors, []);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    assert.equal(await page.locator("#export-save").isDisabled(), false, "attached module persists with this browser-library entry");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("ambiguous module-less layouts remain opaque and cannot be exported", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(15000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    const { bytes } = createSyntheticSave();
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#save-file").setInputFiles({ name: "ambiguous.sav", mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save body layout is ambiguous; exact bytes are preserved/).waitFor();
    await page.getByRole("heading", { name: "ambiguous.sav" }).waitFor();
    assert.equal(await page.locator("#export-save").isDisabled(), true);
    assert.equal(await page.locator(".status-right").innerText(), "Read-only");
    const storedBytes = await page.evaluate(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open("mb-warband-save-editor");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const original = await new Promise((resolve, reject) => {
        const transaction = database.transaction("save-assets", "readonly");
        const request = transaction.objectStore("save-assets").getAll();
        request.onsuccess = () => resolve(request.result[0]?.originalBytes);
        request.onerror = () => reject(request.error);
      });
      database.close();
      return original ? [...new Uint8Array(original)] : null;
    });
    assert.deepEqual(storedBytes, [...bytes], "ambiguous save bytes must be retained exactly in the browser library");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("byte-ambiguous module-less save stays opaque and retains its exact original bytes", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(15000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    const bytes = createAmbiguousLayoutSave();
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#save-file").setInputFiles({ name: "ambiguous-boundaries.sav", mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save body layout is ambiguous; exact bytes are preserved/).waitFor();
    await page.getByRole("heading", { name: "ambiguous-boundaries.sav" }).waitFor();
    assert.equal(await page.locator("#export-save").isDisabled(), true);
    const storedBytes = await page.evaluate(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open("mb-warband-save-editor");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const original = await new Promise((resolve, reject) => {
        const transaction = database.transaction("save-assets", "readonly");
        const request = transaction.objectStore("save-assets").getAll();
        request.onsuccess = () => resolve(request.result[0]?.originalBytes);
        request.onerror = () => reject(request.error);
      });
      database.close();
      return original ? [...new Uint8Array(original)] : null;
    });
    assert.deepEqual(storedBytes, [...bytes], "ambiguous record boundaries must not alter the stored save");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("candidate-capped module-less save stays opaque and retains its exact original bytes", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(15000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    const bytes = createCandidateCappedSave();
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#save-file").setInputFiles({ name: "candidate-limit.sav", mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save body layout is ambiguous; exact bytes are preserved/).waitFor();
    await page.locator('[data-text="parseMessage"]').getByText(/Module-independent parsing found no unique layout/).waitFor();
    await page.getByRole("heading", { name: "candidate-limit.sav" }).waitFor();
    assert.equal(await page.locator("#export-save").isDisabled(), true);
    const storedBytes = await page.evaluate(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open("mb-warband-save-editor");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const original = await new Promise((resolve, reject) => {
        const transaction = database.transaction("save-assets", "readonly");
        const request = transaction.objectStore("save-assets").getAll();
        request.onsuccess = () => resolve(request.result[0]?.originalBytes);
        request.onerror = () => reject(request.error);
      });
      database.close();
      return original ? [...new Uint8Array(original)] : null;
    });
    assert.deepEqual(storedBytes, [...bytes], "candidate-limit fallback must keep the source bytes unchanged");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("malformed module-less body reports a safe parse error and keeps the original bytes", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(15000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    const { bytes } = createSyntheticSave();
    const malformedBytes = bytes.slice(0, parseSaveHeader(bytes).bytesRead + 1);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#save-file").setInputFiles({ name: "truncated-body.sav", mimeType: "application/octet-stream", buffer: Buffer.from(malformedBytes) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.getByText(/Could not safely parse this save|Save body layout is ambiguous/).waitFor();
    await page.getByRole("heading", { name: "truncated-body.sav" }).waitFor();
    assert.equal(await page.locator("#export-save").isDisabled(), true);
    const storedBytes = await page.evaluate(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open("mb-warband-save-editor");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const original = await new Promise((resolve, reject) => {
        const transaction = database.transaction("save-assets", "readonly");
        const request = transaction.objectStore("save-assets").getAll();
        request.onsuccess = () => resolve(request.result.find((record) => record.originalBytes)?.originalBytes);
        request.onerror = () => reject(request.error);
      });
      database.close();
      return original ? [...new Uint8Array(original)] : null;
    });
    assert.deepEqual(storedBytes, [...malformedBytes], "malformed input must remain unchanged in the browser library");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("save filenames are rendered as text and cannot inject markup", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const payload = '<img src=x onerror="window.__saveHeaderXss = true">';
    await page.locator("#save-file").setInputFiles({ name: payload, mimeType: "application/octet-stream", buffer: Buffer.from("tiny") });
    assert.equal(await page.locator("#upload-save-name").textContent(), `${payload} (4 bytes)`);
    assert.equal(await page.locator("#app img").count(), 0);
    assert.equal(await page.evaluate(() => window.__saveHeaderXss ?? false), false);
  } finally {
    await browser.close();
  }
});

test("module tables are usable without a bundled Native WMMX fallback", { skip: !hasModule }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    await page.context().setOffline(true);
    const errors = [];
    const externalRequests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => { if (/^https?:/i.test(request.url())) externalRequests.push(request.url()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const entries = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, bytes: await readFile(resolve(moduleDir, name)),
    })));
    await page.locator("#module-files-manual").setInputFiles(entries.map(({ name, bytes }) => ({
      name, mimeType: "text/plain", buffer: bytes,
    })));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Use Native Metadata" }).count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
  } finally { await browser.close(); }
});

test("module entity names are rendered as text and cannot inject markup", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const payload = "<svg/onload=window.__moduleEntityXss=1>";
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, bytes: Buffer.from(await readFile(resolve(moduleDir, name))),
    })));
    const troops = moduleFiles.find((entry) => entry.name === "troops.txt");
    const source = Buffer.from("trp_player Player Player 0", "ascii");
    const index = troops.bytes.indexOf(source);
    assert.notEqual(index, -1, "fixture includes the expected first Native-compatible troop row");
    const replacement = Buffer.from(`trp_player ${payload} Player 0`, "ascii");
    troops.bytes = Buffer.concat([troops.bytes.subarray(0, index), replacement, troops.bytes.subarray(index + source.length)]);
    await page.locator("#module-files-manual").setInputFiles(moduleFiles.map(({ name, bytes }) => ({ name, mimeType: "text/plain", buffer: bytes })));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(savePath);
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.locator('[data-category-id="troops"]').click();
    const row = page.locator('.data-row[data-item-id="troops:0"]');
    await row.getByText(payload, { exact: true }).waitFor();
    assert.equal(await page.locator("#app svg").count(), 0);
    assert.equal(await page.evaluate(() => window.__moduleEntityXss ?? false), false);
  } finally { await browser.close(); }
});

test("optional UTF-8 WMMX metadata can be selected and used after loading a module", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(10000);
    await page.context().setOffline(true);
    const pageErrors = [];
    const externalRequests = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("request", (request) => { if (/^https?:/i.test(request.url())) externalRequests.push(request.url()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#module-files-manual").setInputFiles(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)),
    }))));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    const metadataButton = page.getByRole("button", { name: "Select WMMX Metadata" });
    await metadataButton.waitFor({ state: "visible" });
    const wmmx = '<?xml version="1.0" encoding="UTF-8"?><module xmlns="https://int19h.org/WarBender/wmmx.xsd" name="Módulo" version="0"><slots of="troop"><slot index="0" name="health" /></slots></module>';
    await page.locator("#module-metadata-file").setInputFiles({ name: "custom.wmmx", mimeType: "application/xml", buffer: Buffer.from(wmmx, "utf8") });
    await page.locator(".statusbar").getByText("WMMX metadata ready: custom.wmmx.").waitFor();
    await page.getByRole("button", { name: "Replace WMMX Metadata" }).waitFor({ state: "visible" });
    await page.locator("#save-file").setInputFiles({ name: "matching.sav", mimeType: "application/octet-stream", buffer: await readFile(savePath) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: /Troops/ }).click();
    await page.locator('.data-row[data-item-id="troops:0"]').click();
    await page.locator(".property-fields .property-group > summary").filter({ hasText: /^slots \(/ }).click();
    await page.locator(".property-fields").getByText("health · int64").waitFor();
    await page.getByRole("button", { name: "Tools" }).click();
    await page.locator("#module-intelligence-panel summary").click();
    const wmmxDownloadsPromise = new Promise((resolveDownloads) => {
      const downloads = [];
      const onDownload = (download) => {
        downloads.push(download);
        if (downloads.length === 2) { page.off("download", onDownload); resolveDownloads(downloads); }
      };
      page.on("download", onDownload);
    });
    await page.locator("[data-ui-action='exportModuleWmmx']").click();
    const [wmmxDownload, lossDownload] = await wmmxDownloadsPromise;
    assert.equal(wmmxDownload.suggestedFilename(), "warbender-module-metadata.wmmx");
    assert.equal(lossDownload.suggestedFilename(), "warbender-module-metadata-loss-report.json");
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(externalRequests, []);
  } finally { await browser.close(); }
});

test("oversized saves are rejected before the browser reads file bytes", { skip: !hasModule }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#module-files-manual").setInputFiles(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)),
    }))));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.evaluate(() => {
      const file = new File(["tiny placeholder"], "oversized.sav", { type: "application/octet-stream" });
      Object.defineProperty(file, "size", { configurable: true, value: 128 * 1024 * 1024 + 1 });
      Object.defineProperty(File.prototype, "arrayBuffer", { configurable: true, value() { throw new Error("Oversized save bytes must not be read"); } });
      const transfer = new DataTransfer(); transfer.items.add(file);
      const input = document.querySelector("#save-file"); input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/larger than 128 MiB are rejected before reading/).waitFor();
  } finally { await browser.close(); }
});

for (const browserType of [firefox, webkit]) {
  test(`${browserType.name()} loads the matching save locally via file://`, { skip: !hasModule || !existsSync(savePath) }, async () => {
    const browser = await browserType.launch({ headless: true });
    try {
      const page = await browser.newPage();
      await page.context().setOffline(true);
      const pageErrors = [];
      const networkRequests = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      page.on("request", (request) => networkRequests.push(request.url()));
      await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
      const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
        name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)),
      })));
      await page.locator("#module-files-manual").setInputFiles(moduleFiles);
      await page.locator(".statusbar").getByText(/Module ready/).waitFor();
      await page.locator("#save-file").setInputFiles({
        name: "sg00-big-diff-module.sav", mimeType: "application/octet-stream", buffer: await readFile(savePath),
      });
      await page.getByRole("button", { name: "Add Save to Library" }).click();
      await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
      await page.locator('[data-category-id="game_data"]').click();
      await page.locator('.data-row[data-key="game_data:0"]').click();
      await page.getByRole("textbox", { name: "game_time" }).waitFor();
    assert.equal(await page.locator("textarea[aria-label='game_log']").count(), 1, "the upstream multiline game log editor uses a multiline control");
      assert.deepEqual(pageErrors, []);
      assert.deepEqual(networkRequests.filter((url) => /^https?:/i.test(url)), []);
      assert.equal(new URL(page.url()).protocol, "file:");
    } finally { await browser.close(); }
  });
}

test("matching Big Diff module/save exercise warnings, grouped reference edits, undo/redo and verified export", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  const outputPath = "/tmp/warbender-browser-export-test.sav";
  const extensionExportPath = "/tmp/warbender-extension-export-test.json";
  const changedGlobal = "9007199254740993";
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.context().setOffline(true);
    page.setDefaultTimeout(15000);
    const errors = [];
    const externalRequests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => { if (/^https?:/i.test(request.url())) externalRequests.push(request.url()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => { window.showDirectoryPicker = undefined; });
    const moduleChooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Select Module Folder", exact: true }).click();
    const moduleChooser = await moduleChooserPromise;
    await moduleChooser.setFiles(REQUIRED_MODULE_FILES.map((name) => resolve(moduleDir, name)));
    try { await page.locator(".statusbar").getByText(/Module ready/).waitFor(); }
    catch (error) { throw new Error(`${error.message}\nBODY: ${await page.locator("body").innerText()}`); }
    await page.locator("#save-file").setInputFiles(savePath);
    await page.evaluate(() => {
      window.__saveTimerDelay = null;
      const started = performance.now();
      setTimeout(() => { window.__saveTimerDelay = performance.now() - started; }, 50);
    });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    const timerDelay = await page.evaluate(() => window.__saveTimerDelay);
    assert.ok(Number.isFinite(timerDelay) && timerDelay < 500, `UI timer was delayed ${timerDelay} ms during save parsing`);
    await page.getByRole("button", { name: "Tools" }).click();
    const moduleInspector = page.locator("#module-intelligence-panel");
    await moduleInspector.locator("summary").click();
    await page.locator("#module-dictionary-section").selectOption("references");
    const referenceRows = page.locator("#module-dictionary-output");
    await page.waitForFunction(() => document.querySelector("#module-dictionary-output")?.textContent.includes("opcode.menu.typedId"));
    const visibleReferences = JSON.parse(await referenceRows.textContent());
    assert.ok(visibleReferences.some((row) => row.id === "troop.staticFactionIndex" && row.recordType === "relation-summary"));
    assert.ok(visibleReferences.some((row) => row.id === "opcode.menu.typedId" && row.recordType === "relation-summary" && row.resolvedCandidates > 0));
    assert.ok(visibleReferences.some((row) => row.recordType === "resolved-example" && row.relation === "opcode.menu.typedId" && row.rawToken && row.source.tokenSpan));
    assert.ok(visibleReferences.some((row) => row.id === "opcode.script.typedId" && row.notCheckedMissingTable > 0));
    assert.ok(visibleReferences.some((row) => row.recordType === "missing-table-example" && row.relation === "opcode.script.typedId"));
    const roleConflictSummary = visibleReferences.find((row) => row.recordType === "role-conflict-summary");
    if (roleConflictSummary?.observed > 0) {
      assert.ok(visibleReferences.some((row) => row.recordType === "role-conflict" && row.expectedNamespace && row.source?.tokenSpan));
    }
    await page.locator("#module-dictionary-section").selectOption("entities");
    await page.locator("#module-dictionary-search").fill("trp_player");
    const rawPlayerLink = page.locator("#module-dictionary-raw-links").getByRole("button", { name: /Open raw troops record trp_player at index/ });
    await rawPlayerLink.waitFor();
    assert.match(await page.locator("#module-dictionary-raw-links").textContent(), /do not assert that module and save identities match/);
    await rawPlayerLink.click();
    assert.match(await page.locator(".property-titlebar h3").textContent(), /Player/i, "MISMATCH profile still permits explicitly unverified raw same-index navigation");
    await page.getByRole("button", { name: "Close tools" }).click();
    await page.getByRole("button", { name: /Factions/ }).click();
    await page.locator(".data-row").first().click();
    const factionColor = page.locator('.property-fields input[type="color"][aria-label="color"]');
    await factionColor.waitFor();
    const originalColor = await factionColor.inputValue();
    await factionColor.fill("#12ab34"); await factionColor.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();
    assert.equal(await factionColor.inputValue(), "#12ab34");
    await page.locator("#undo-action").click();
    assert.equal(await factionColor.inputValue(), originalColor, "ARGB color editor participates in shared undo history");
    await page.locator('.data-row[data-item-id="factions:0"]').click();
    await page.locator('.data-row[data-item-id="factions:1"]').click({ modifiers: ["Control"] });
    await page.getByRole("button", { name: "Open selected (2)" }).click();
    const factionGroup = page.locator(".record-window");
    const sharedRelation = factionGroup.locator(".shared-properties").getByRole("spinbutton", { name: "relations[0] · 2 selected records" });
    await sharedRelation.waitFor();
    await sharedRelation.fill("0.25"); await sharedRelation.press("Tab");
    for (let index = 0; index < 2; index += 1) {
      const row = factionGroup.locator(".grouped-record").nth(index);
      await row.locator(".property-group > summary").filter({ hasText: /^relations \(/ }).click();
      assert.equal(await row.getByRole("spinbutton", { name: "[0]" }).inputValue(), "0.25");
    }
    await factionGroup.getByRole("button", { name: /Show next 16 shared entries/ }).click();
    await factionGroup.locator(".shared-properties").getByRole("spinbutton", { name: "relations[16] · 2 selected records" }).waitFor();
    await page.locator("#undo-action").click();
    await factionGroup.getByRole("button", { name: "Show No Faction in data list" }).click();
    assert.equal(await page.locator(".property-fields h3").textContent(), "No Faction");
    await factionGroup.locator("[data-ui-action='closeInspectorWindow']").click();
    await page.getByRole("button", { name: "Diagnostics" }).click();
    const diagnosticText = await page.locator("#diagnostics-output").textContent();
    const moduleName = (await readFile(resolve(moduleDir, "module.ini"), "utf8")).match(/^module_name\s*=\s*([^\r\n#]+)/m)?.[1].trim() ?? "Selected module";
    assert.ok(diagnosticText.includes(`Module ready: ${moduleName}`), diagnosticText);
    assert.match(diagnosticText, /Save parsed and byte-round-tripped/);
    assert.doesNotMatch(diagnosticText, /Michael|Borcha/, "diagnostics must not include save field values");
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    await page.getByRole("button", { name: "Validation", exact: true }).click();
    await page.getByRole("heading", { name: "Validation report" }).waitFor();
    assert.match(await page.locator("#validation-summary").textContent(), /existing warning\(s\)/);
    assert.match(await page.locator("#validation-summary").textContent(), /extension finding\(s\)/);
    assert.ok(await page.locator("#validation-issues code").filter({ hasText: "SavedGame.parties.22.attached_party_ids.0" }).count());
    assert.match(await page.locator("#validation-issues").first().textContent(), /Existing warning|New blocking issue/);
    await page.locator("#validation-dialog [data-ui-action='closeValidation']").click();
    await page.getByRole("button", { name: /Parties/ }).click();
    await page.locator(".data-row").first().click();
    const behavior = page.getByRole("combobox", { name: "current_behavior" });
    await behavior.waitFor();
    await page.getByRole("checkbox", { name: "pf_limit_members · flags" }).waitFor();
    assert.equal(await behavior.locator("option").filter({ hasText: "ai_bhvr_hold (0)" }).count(), 1);
    await behavior.selectOption("1");
    await page.getByRole("button", { name: "Diagnostics" }).click();
    const behaviorLog = await page.locator("#diagnostics-output").textContent();
    assert.match(behaviorLog, /change: parties\.items\.0\.current_behavior/);
    assert.doesNotMatch(behaviorLog, /Edit failed at/, behaviorLog);
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    assert.equal(await page.locator("#undo-action").isEnabled(), true);
    await page.locator("#undo-action").click();
    assert.equal(await behavior.inputValue(), "0");
    await page.locator('.data-row[data-item-id="parties:0"]').click();
    await page.locator('.data-row[data-item-id="parties:1"]').click({ modifiers: ["Control"] });
    const openSelected = page.getByRole("button", { name: "Open selected (2)" });
    await openSelected.waitFor(); await openSelected.click();
    const groupedWindow = page.locator(".record-window");
    await groupedWindow.locator(".grouped-record").nth(1).waitFor();
    const mixedPartyFlag = groupedWindow.locator(".shared-properties").getByRole("checkbox", { name: "pf_limit_members · flags" });
    assert.equal(await mixedPartyFlag.evaluate((input) => input.indeterminate), true);
    await mixedPartyFlag.click();
    assert.equal(await groupedWindow.locator(".grouped-record").nth(0).getByRole("checkbox", { name: "pf_limit_members · flags" }).isChecked(), true);
    assert.equal(await groupedWindow.locator(".grouped-record").nth(1).getByRole("checkbox", { name: "pf_limit_members · flags" }).isChecked(), true);
    await page.locator("#undo-action").click();
    assert.equal(await groupedWindow.locator(".shared-properties").getByRole("checkbox", { name: "pf_limit_members · flags" }).evaluate((input) => input.indeterminate), true);
    const sharedMorale = groupedWindow.locator(".shared-properties").getByRole("spinbutton", { name: /morale/ });
    assert.equal(await sharedMorale.getAttribute("placeholder"), "Mixed values");
    await sharedMorale.fill("0.5"); await sharedMorale.press("Tab");
    assert.equal(await groupedWindow.locator(".grouped-record").nth(0).getByRole("spinbutton", { name: "morale" }).inputValue(), "0.5");
    assert.equal(await groupedWindow.locator(".grouped-record").nth(1).getByRole("spinbutton", { name: "morale" }).inputValue(), "0.5");
    await page.locator("#undo-action").click();
    assert.notEqual(await groupedWindow.locator(".grouped-record").nth(0).getByRole("spinbutton", { name: "morale" }).inputValue(), "0.5");
    assert.notEqual(await groupedWindow.locator(".grouped-record").nth(1).getByRole("spinbutton", { name: "morale" }).inputValue(), "0.5");
    const sharedMenu = groupedWindow.locator(".shared-properties").getByRole("combobox", { name: /menu_id/ });
    await sharedMenu.fill("");
    const menuSuggestions = sharedMenu.locator("xpath=..").locator("[role='listbox'] [data-ref-option]");
    const beforeMenus = await Promise.all([0, 1].map((index) => groupedWindow.locator(".grouped-record").nth(index).locator("[data-editor-control='entity-reference'][aria-label='menu_id']").getAttribute("data-entity-reference-value")));
    const menuValues = await menuSuggestions.evaluateAll((options) => options.map((option) => option.dataset.refValue));
    const nextMenu = menuValues.find((value) => beforeMenus.some((before) => before !== value));
    assert.ok(nextMenu != null, "module menu definitions provide a selectable shared reference");
    await groupedWindow.locator(".shared-properties").locator(`[data-ref-value='${nextMenu}']`).click();
    assert.deepEqual(await Promise.all([0, 1].map((index) => groupedWindow.locator(".grouped-record").nth(index).locator("[data-editor-control='entity-reference'][aria-label='menu_id']").getAttribute("data-entity-reference-value"))), [nextMenu, nextMenu]);
    await page.locator("#undo-action").click();
    assert.deepEqual(await Promise.all([0, 1].map((index) => groupedWindow.locator(".grouped-record").nth(index).locator("[data-editor-control='entity-reference'][aria-label='menu_id']").getAttribute("data-entity-reference-value"))), beforeMenus);
    const groupedBehavior = groupedWindow.locator(".grouped-record").first().getByRole("combobox", { name: "current_behavior" });
    await groupedBehavior.selectOption("1");
    await page.locator("#undo-action").click();
    assert.equal(await groupedBehavior.inputValue(), "0", "grouped inspector edits use the shared undo history");
    await groupedWindow.evaluate((dialog) => {
      const transfer = new DataTransfer(); transfer.setData("application/x-warbender-record", "parties:2");
      dialog.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    });
    await groupedWindow.locator(".grouped-record").nth(2).waitFor();
    await groupedWindow.getByRole("button", { name: /Remove .* from this window/ }).first().click();
    assert.equal(await groupedWindow.locator(".grouped-record").count(), 2);
    await groupedWindow.locator("[data-ui-action='closeInspectorWindow']").click();
    await page.getByRole("button", { name: /Troops/ }).click();
    await page.locator('.data-row[data-item-id="troops:0"]').click();
    await page.locator('.data-row[data-item-id="troops:1"]').click({ modifiers: ["Control"] });
    await page.getByRole("button", { name: "Open selected (2)" }).click();
    const troopGroup = page.locator(".record-window");
    for (let index = 0; index < 2; index += 1) {
      await troopGroup.locator(".grouped-record").nth(index).locator(".property-group > summary").filter({ hasText: /^attributes$/ }).click();
    }
    const strengthFields = [0, 1].map((index) => troopGroup.locator(".grouped-record").nth(index).getByRole("spinbutton", { name: "strength" }));
    const beforeStrengths = await Promise.all(strengthFields.map((field) => field.inputValue()));
    const sharedStrength = troopGroup.locator(".shared-properties").getByRole("spinbutton", { name: "attributes.strength · 2 selected records" });
    await sharedStrength.fill(String(Number(beforeStrengths[0]) + 1)); await sharedStrength.press("Tab");
    assert.deepEqual(await Promise.all(strengthFields.map((field) => field.inputValue())), [String(Number(beforeStrengths[0]) + 1), String(Number(beforeStrengths[0]) + 1)]);
    await page.locator("#undo-action").click();
    assert.deepEqual(await Promise.all(strengthFields.map((field) => field.inputValue())), beforeStrengths, "one Undo restores shared nested record fields");
    await troopGroup.locator("[data-ui-action='closeInspectorWindow']").click();
    const extensionCategory = page.locator('[data-category-id="troop-analysis"]');
    await extensionCategory.waitFor();
    assert.match(await extensionCategory.textContent(), /1,079/);
    await extensionCategory.click();
    await page.locator('.data-row[data-item-id="troop-analysis:0"]').click();
    await page.getByRole("spinbutton", { name: "level" }).waitFor();
    await page.getByRole("button", { name: "Tools" }).click();
    await page.getByText("1,079 troop records are available for analysis.").waitFor();
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.getByText(/"troopRecords": 1079/).waitFor();
    const exporterDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download", exact: true }).click();
    const exporterDownload = await exporterDownloadPromise.catch(async (error) => {
      throw new Error(`${error.message}\nEXPORTER OUTPUT: ${await page.locator(".tool-output").textContent()}`);
    });
    await exporterDownload.saveAs(extensionExportPath);
    const exportedTroops = JSON.parse(await readFile(extensionExportPath, "utf8"));
    assert.equal(exportedTroops.length, 1079);
    assert.equal(exportedTroops[0].id, "trp_player");
    await page.getByRole("button", { name: "Close tools" }).click();
    await page.locator('[data-category-id="game_data"]').click();
    await page.locator('.data-row[data-key="game_data:0"]').click();
    assert.equal(await page.locator(".property-titlebar h3").textContent(), "Saved Game State");
    await page.getByRole("textbox", { name: "game_time" }).waitFor();
    assert.ok(await page.locator(".property-fields [data-editor-path]").count() < 100, "closed root collections should not eagerly populate their controls");
    const seed = page.getByRole("spinbutton", { name: "random_seed" });
    const originalSeed = Number(await seed.inputValue());
    await seed.fill(String(originalSeed + 1)); await seed.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();
    await page.locator("#undo-action").click();
    await page.getByText(/No changes · validated/).waitFor();
    const gameLog = page.locator("textarea[aria-label='game_log']");
    await gameLog.waitFor();
    const originalGameLog = await gameLog.inputValue();
    await gameLog.fill(`${originalGameLog}\nMultiline browser edit`); await gameLog.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();
    await page.locator("#undo-action").click();
    assert.equal(await gameLog.inputValue(), originalGameLog, "undo restores the original multiline log exactly");
    await page.getByRole("button", { name: /Troops/ }).click();
    assert.ok(await page.locator(".data-row").count() < 100, "large category should only render its visible window and overscan");
    await page.waitForFunction(() => document.querySelector(".data-row")?.dataset.key === "troops:0");
    const search = page.getByRole("searchbox", { name: "Search" });
    await search.fill("Borcha");
    await page.waitForFunction(() => document.querySelectorAll(".data-row").length > 0);
    assert.ok((await page.locator(".row-name").allTextContents()).every((name) => name.toLocaleLowerCase().includes("borcha")));
    await search.fill("");
    await page.locator("#sort-mode").selectOption("name");
    const orderedNames = await page.locator(".row-name").allTextContents();
    assert.ok(orderedNames.every((name, index) => index === 0 || orderedNames[index - 1].localeCompare(name, undefined, { sensitivity: "base", numeric: true }) <= 0));
    await page.locator("#sort-mode").selectOption("id");
    await page.waitForFunction(() => document.querySelector(".data-row")?.dataset.key === "troops:0");
    await page.locator(".data-row").first().click();
    const heroFlag = page.getByRole("checkbox", { name: "tf_hero · flags" });
    await heroFlag.waitFor();
    const hadHeroFlag = await heroFlag.isChecked();
    await heroFlag.click();
    await page.getByText("1 changed field(s)").waitFor();
    await page.locator("#undo-action").click();
    assert.equal(await page.getByRole("checkbox", { name: "tf_hero · flags" }).isChecked(), hadHeroFlag);
    await page.locator(".property-group summary").filter({ hasText: /^inventory$/ }).click();
    await page.locator(".property-group summary").filter({ hasText: /^inventory_items \(96\)$/ }).click();
    await page.locator(".property-group summary").filter({ hasText: /^\[2\]$/ }).click();
    const modifier = page.getByRole("combobox", { name: "modifier" });
    assert.equal(await modifier.inputValue(), "18");
    assert.equal(await modifier.locator("option").filter({ hasText: "imod_heavy (18)" }).count(), 1);
    await modifier.selectOption("17");
    await page.getByText("1 changed field(s)").waitFor();
    await page.locator("#undo-action").click();
    assert.equal(await page.getByRole("combobox", { name: "modifier" }).inputValue(), "18");
    await page.locator('[data-ui-action="pinInspectorRecord"]').click();
    await page.locator('.data-row[data-key="troops:1"]').click();
    const secondTitle = await page.locator(".property-titlebar h3").textContent();
    await page.locator('[data-ui-action="pinInspectorRecord"]').click();
    assert.equal(await page.locator(".property-tab").count(), 2);
    await page.locator('.property-tab[data-property-tab="troops:0"]').click();
    assert.equal(await page.locator(".property-titlebar h3").textContent(), await page.locator('.property-tab[data-property-tab="troops:0"]').textContent());
    await page.locator('.property-tab[data-property-tab="troops:1"]').click();
    await page.locator(`.property-tab-wrap:has([data-property-tab="troops:1"]) .property-tab-close`).click();
    assert.equal(await page.locator(".property-tab").count(), 1);
    await page.locator('.property-tab[data-property-tab="troops:0"]').click();
    const level = page.getByRole("spinbutton", { name: "level" });
    await level.waitFor();
    const originalLevel = Number(await level.inputValue());
    const changedLevel = originalLevel + 1;
    await level.fill(String(changedLevel));
    await level.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();
    assert.equal(await page.getByRole("button", { name: "Open Save" }).count(), 0, "editor header does not expose save upload controls");

    assert.equal(await page.locator("#undo-action").isEnabled(), true);
    await page.locator("#undo-action").click();
    await page.waitForFunction(() => document.querySelector(".status-right")?.textContent.startsWith("No changes · validated"), null, { timeout: 5000 })
      .catch(async (error) => { throw new Error(`${error.message}; right=${await page.locator(".status-right").textContent()}, undoDisabled=${await page.locator("#undo-action").isDisabled()}`); });
    assert.equal(await page.locator("#redo-action").isEnabled(), true);
    await page.locator("#redo-action").click();
    await page.getByText("1 changed field(s)").waitFor();
    await page.getByRole("button", { name: /Parties/ }).click();
    await page.locator('.data-row[data-item-id="parties:0"]').click();
    await page.locator('.data-row[data-item-id="parties:1"]').click({ modifiers: ["Control"] });
    await page.getByRole("button", { name: "Open selected (2)" }).click();
    const exportGroup = page.locator(".record-window");
    const exportMorale = exportGroup.locator(".shared-properties").getByRole("spinbutton", { name: /morale/ });
    await exportMorale.fill("0.5"); await exportMorale.press("Tab");
    await exportGroup.locator("[data-ui-action='closeInspectorWindow']").click();
    await page.getByRole("button", { name: /Factions/ }).click();
    await page.locator(".data-row").first().click();
    await page.locator('.property-fields input[type="color"][aria-label="color"]').fill("#12ab34");
    await page.locator('.property-fields input[type="color"][aria-label="color"]').press("Tab");
    await page.getByRole("button", { name: /Troops/ }).click();
    await page.waitForFunction(() => document.querySelector('.data-row[data-key="troops:0"]'));
    await page.locator('.data-row[data-key="troops:0"]').click();
    await page.locator('[data-category-id="global_variables"]').click();
    await page.locator('.data-row[data-item-id="global_variables:0"]').click();
    const globalValue = page.locator('.property-fields [data-editor-path]').first();
    await globalValue.waitFor();
    assert.equal(await globalValue.getAttribute("type"), "text", "64-bit global variables use a text control rather than a lossy Number input");
    const originalGlobal = await globalValue.inputValue();
    await globalValue.fill(changedGlobal); await globalValue.press("Tab");
    assert.equal(await globalValue.inputValue(), changedGlobal);
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();
    assert.equal(await globalValue.inputValue(), changedGlobal, "64-bit edits round-trip through command history without precision loss");
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    await download.saveAs(outputPath);
    const output = new Uint8Array(await readFile(outputPath));
    const { parseModule } = await import("../src/js/module.js");
    const moduleFiles = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [
      name, decodeModuleText(name, await readFile(resolve(moduleDir, name))),
    ])));
    const { parseSavedGame, verifySaveRoundTrip } = await import("../src/js/save.js");
    const module = parseModule(moduleFiles).module;
    const originalGame = parseSavedGame(await readFile(savePath), module).game;
    assert.equal(verifySaveRoundTrip(output, module).equal, true);
    const exportedGame = parseSavedGame(output, module).game;
    assert.equal(exportedGame.global_variables[0], 9007199254740993n, "export preserves an edited 64-bit value above Number.MAX_SAFE_INTEGER");
    assert.equal(exportedGame.troops[0].level, changedLevel);
    assert.equal(exportedGame.parties.items[0].morale.value, 0.5);
    assert.equal(exportedGame.parties.items[1].morale.value, 0.5);
    const originalArgb = originalGame.factions[0].color >>> 0;
    const expectedArgb = ((originalArgb & 0xff000000) | 0x12ab34) >>> 0;
    assert.equal(exportedGame.factions[0].color, expectedArgb >= 0x80000000 ? expectedArgb - 0x100000000 : expectedArgb);
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#reset-action").click();
    await page.getByText(/No changes · validated/).waitFor();
    assert.equal(await globalValue.inputValue(), originalGlobal, "Reset restores the original 64-bit global value");
    await page.locator('[data-category-id="troops"]').click();
    await page.locator('.data-row[data-item-id="troops:0"]').click();
    assert.equal(await page.getByRole("spinbutton", { name: "level" }).inputValue(), String(originalLevel));
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, [], "full Big Diff inspection and edit/export flow must require no external network");
  } finally {
    try { await unlink(outputPath); } catch { /* The download may have failed before writing. */ }
    try { await unlink(extensionExportPath); } catch { /* The extension download may have failed before writing. */ }
    await browser.close();
  }
});

test("Native module and save open through the standalone browser UI", { skip: !hasNativeModule || !existsSync(nativeSavePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(nativeModuleDir, name)),
    })));
    await page.locator("#module-files-manual").setInputFiles(moduleFiles);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(nativeSavePath);
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    await page.waitForFunction(() => document.querySelector('h1[data-text="fileName"]')?.textContent === "sg00.sav");
    await page.locator('[data-category-id="troops"]').click();
    await page.locator('.data-row[data-item-id="troops:0"]').waitFor();
    assert.ok(await page.locator('.data-row[data-item-id^="troops:"]').count() < 100, "Native troop list is virtualized");
    const diagnostics = page.locator("#diagnostics-output");
    await page.getByRole("button", { name: "Diagnostics" }).click();
    assert.match(await diagnostics.textContent(), /Save parsed and byte-round-tripped/);
    const summary = JSON.parse(await page.locator("#diagnostics-summary").textContent());
    assert.equal(summary.save.parsed, true);
    assert.equal(summary.save.compatibility, "PARTIAL_MATCH");
    assert.ok(summary.module.fileCounts.parsed >= REQUIRED_MODULE_FILES.length);
    assert.deepEqual(summary.module.unknownOpcodeIds, []);
    assert.match(summary.module.unknownOpcodeInterpretation, /not classified as custom/);
    assert.ok(summary.module.opcodeArityMismatchCount >= 0);
    assert.ok(summary.module.opcodeArityMismatchCount <= summary.module.operationCount);
    assert.equal(summary.module.opcodeArityMismatches.reduce((sum, row) => sum + row.operationCount, 0), summary.module.opcodeArityMismatchCount);
    assert.ok(summary.module.opcodeArityMismatches.every((row) => !Object.hasOwn(row, "operands") && Object.keys(row.observedOperandCounts).length > 0));
    assert.ok(summary.module.slotAnalysisCounts.sourceVerifiedDestinationClobberCount > 0);
    assert.ok(summary.module.sourceVerifiedDestinationClobbers.length > 0);
    assert.ok(summary.module.sourceVerifiedDestinationClobbers.every((row) => row.count > 0 && row.signatureSource.moduleSystem === "Warband Module System 1.171" && Number.isSafeInteger(row.signatureSource.line)));
    assert.ok(summary.module.referenceCandidates.some((row) => row.id === "opcode.script.typedId" && row.notCheckedMissingTable > 0));
    assert.ok(Number.isSafeInteger(summary.module.referenceRoleConflictCount));
    assert.equal(summary.privacy.includes("local file paths"), true);
    assert.equal(Object.hasOwn(summary, "fileName"), false);
    const reportDownloadPromise = page.waitForEvent("download");
    await page.locator("[data-ui-action='downloadDiagnosticReport']").click();
    const reportDownload = await reportDownloadPromise;
    assert.equal(reportDownload.suggestedFilename(), "warbender-technical-report.json");
    const report = JSON.parse(await readFile(await reportDownload.path(), "utf8"));
    assert.equal(report.save.editorSessionAvailable, true);
    assert.equal(JSON.stringify(report).includes("encoded-party-0"), false, "technical report excludes opcode operand payloads");
    assert.equal(JSON.stringify(report).includes(nativeSavePath), false, "technical report excludes local save paths");
    await page.locator("#diagnostics-dialog [data-ui-action='closeDiagnostics']").click();
    await page.getByRole("button", { name: "Tools" }).click();
    const inspector = page.locator("#module-intelligence-panel");
    await inspector.locator("summary").click();
    await page.locator("#module-intelligence-status").getByText(/SHA-256/).waitFor();
    await page.locator("#module-dictionary-section").selectOption("entities");
    await page.locator("#module-dictionary-search").fill("trp_player");
    const rawEntityLink = page.locator("#module-dictionary-raw-links").getByRole("button", { name: /Open raw troops record trp_player at index/ });
    await rawEntityLink.waitFor();
    await rawEntityLink.click();
    assert.match(await page.locator(".property-titlebar h3").textContent(), /Player/i, "dictionary entity deep link opens the corresponding raw save troop record");
    await page.locator("#module-override-key").fill("troop.fixture.slot.0");
    await page.locator("#module-override-label").fill("Fixture label");
    await page.locator("[data-ui-action='applyModuleOverride']").click();
    assert.match(await page.locator("#module-override-diff").textContent(), /Generated target:/, "metadata override is accepted after raw navigation");
    await page.locator("#module-dictionary-search").fill("");
    await page.locator("#module-dictionary-section").selectOption("overrides");
    assert.match(await page.locator("#module-dictionary-output").textContent(), /Fixture label/);
    await page.locator("[data-ui-action='undoModuleOverride']").click();
    assert.doesNotMatch(await page.locator("#module-dictionary-output").textContent(), /Fixture label/);
    await page.locator("[data-ui-action='redoModuleOverride']").click();
    assert.match(await page.locator("#module-dictionary-output").textContent(), /Fixture label/);
    const dictionaryDownloadPromise = page.waitForEvent("download");
    await page.locator("[data-ui-action='exportModuleDictionary']").click();
    const dictionaryDownload = await dictionaryDownloadPromise;
    assert.equal(dictionaryDownload.suggestedFilename(), "warbender-module-dictionary.json");
    await page.locator("#module-dictionary-file").setInputFiles({ name: "roundtrip.json", mimeType: "application/json", buffer: await readFile(await dictionaryDownload.path()) });
    await page.locator("#module-intelligence-status").getByText(/inspection only/).waitFor();
    await page.locator("#module-dictionary-section").selectOption("entities");
    await page.locator("#module-dictionary-search").fill("trp_player");
    assert.equal(await page.locator("#module-dictionary-raw-links button").count(), 0, "inspection-only imported dictionaries cannot create raw entity navigation links");
    await page.locator("[data-ui-action='clearModuleAnalysisCache']").click();
    assert.match(await page.locator("#module-intelligence-status").textContent(), /cache cleared/);
    await page.locator("[data-ui-action='reanalyzeModule']").click();
    await page.locator("#module-intelligence-status").getByText(/Module analysis refreshed/).waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("browser save comparison runs in a worker and exports the full filtered report", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(20000);
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => requests.push(request.url()));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#module-files-manual").setInputFiles(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)),
    }))));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(savePath);
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    await page.getByRole("button", { name: "Tools" }).click();
    await page.locator("#save-comparison-panel").locator("summary").click();
    await page.locator("#comparison-before-file").setInputFiles(savePath);
    await page.locator("#comparison-after-file").setInputFiles(savePath);
    await page.locator("[data-ui-action='runSaveComparison']").click();
    await page.waitForFunction(() => !document.querySelector("#save-comparison-status")?.textContent.includes("Reading selected files"));
    assert.match(await page.locator("#save-comparison-status").textContent(), /0 total difference\(s\); 0 match/);
    const preview = JSON.parse(await page.locator("#save-comparison-output").textContent());
    assert.equal(preview.counts.allDifferences, 0);
    assert.equal(preview.preview.length, 0);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("[data-ui-action='downloadSaveComparison']").click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), "warbender-save-comparison.json");
    const report = JSON.parse(await readFile(await download.path(), "utf8"));
    assert.equal(report.counts.allDifferences, 0);
    assert.equal(report.differences.length, 0);
    assert.equal(typeof report.sources.moduleFingerprint, "string");
    assert.equal(JSON.stringify(report).includes("sg00-big-diff-module.sav"), false, "browser report does not add source filenames");
    assert.deepEqual(errors, []);
    assert.ok(requests.every((url) => !/^https?:/i.test(url)), "comparison remains local with no network requests");
  } finally { await browser.close(); }
});

test("uploaded save and module survive reload; original and modified copies remain independently selectable", { skip: !hasNativeModule || !existsSync(nativeSavePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(10000);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#save-file").setInputFiles(nativeSavePath);
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(nativeModuleDir, name)),
    })));
    await page.locator("#module-files-manual").setInputFiles(moduleFiles);
    await page.waitForFunction(() => document.querySelector("#add-save-entry")?.disabled === false);
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.waitForFunction(() => new URL(location.href).searchParams.has("save"));
    const saveId = new URL(page.url()).searchParams.get("save");
    assert.match(saveId, /^[0-9a-f-]{36}$/i);
    await page.locator(".statusbar").getByText(/Save parsed;/).waitFor();
    await page.waitForFunction(() => document.querySelector('h1[data-text="fileName"]')?.textContent === "sg00.sav");
    assert.equal(await page.locator("#save-version-select").inputValue(), `${saveId}|original`);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".statusbar").getByText(/Save parsed;/).waitFor();
    await page.waitForFunction(() => document.querySelector('h1[data-text="fileName"]')?.textContent === "sg00.sav");
    assert.equal(await page.locator("#save-version-select").inputValue(), `${saveId}|original`);
    await page.locator('[data-category-id="troops"]').click();
    await page.locator('.data-row[data-item-id="troops:0"]').waitFor();

    await page.locator('[data-category-id="game_data"]').click();
    await page.locator('[data-key="game_data:0"]').click();
    let gameTime = page.getByRole("textbox", { name: "game_time" });
    await gameTime.waitFor();
    const originalGameTime = Number(await gameTime.inputValue());
    await gameTime.fill(String(originalGameTime + 1)); await gameTime.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();

    const downloadPromise = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    assert.ok(download, `expected a verified modified save download; status=${await page.locator(".statusbar").textContent()}`);
    await page.waitForFunction((id) => [...document.querySelector("#save-version-select").options].some((option) => option.value === `${id}|modified`), saveId);
    await page.locator("#save-version-select").selectOption(`${saveId}|modified`);
    await page.locator("#switch-dialog button[value=discard]").click();
    await page.locator(".statusbar").getByText(/Loading saved game from this browser/).waitFor();
    await page.locator(".statusbar").getByText(/Save parsed;/).waitFor();
    await page.waitForFunction(() => document.querySelector('h1[data-text="fileName"]')?.textContent === "sg00-edited.sav");
    await page.locator('[data-category-id="game_data"]').click();
    await page.locator('[data-key="game_data:0"]').waitFor({ state: "visible" });
    await page.locator('[data-key="game_data:0"]').click();
    gameTime = page.getByRole("textbox", { name: "game_time" });
    await gameTime.waitFor();
    assert.equal(Number(await gameTime.inputValue()), originalGameTime + 1);
    assert.equal(new URL(page.url()).searchParams.get("version"), "modified");
    await page.locator("#save-version-select").selectOption(`${saveId}|original`);
    await page.locator(".statusbar").getByText(/Loading saved game from this browser/).waitFor();
    await page.locator(".statusbar").getByText(/Save parsed;/).waitFor();
    await page.waitForFunction(() => document.querySelector('h1[data-text="fileName"]')?.textContent === "sg00.sav");
    await page.locator('[data-category-id="game_data"]').click();
    await page.locator('[data-key="game_data:0"]').waitFor({ state: "visible" });
    await page.locator('[data-key="game_data:0"]').click();
    gameTime = page.getByRole("textbox", { name: "game_time" });
    await gameTime.waitFor();
    assert.equal(Number(await gameTime.inputValue()), originalGameTime, "the original save remains unchanged");

    await page.locator("#save-version-select").selectOption("library");
    await page.getByRole("heading", { name: "M&B Warband Save Editor" }).waitFor();
    await page.locator("#save-file").setInputFiles(nativeSavePath);
    await page.locator("#module-files-manual").setInputFiles(moduleFiles);
    await page.waitForFunction(() => document.querySelector("#add-save-entry")?.disabled === false);
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.waitForFunction((previousId) => {
      const ids = [...document.querySelectorAll("#save-version-select option")].map((option) => option.value.split("|")[0]);
      return ids.filter((id) => id && id !== "library" && id !== previousId).length >= 1;
    }, saveId);
    assert.equal(await page.locator("#save-version-select option").filter({ hasText: "Original" }).count(), 2, "the library accepts multiple independent saves");
  } finally { await browser.close(); }
});

test("manual module-file picker remains available when Chrome blocks a protected folder", { skip: !hasNativeModule }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      window.showDirectoryPicker = async () => { throw new DOMException("Folder contains protected system files", "SecurityError"); };
    });
    await page.getByRole("button", { name: "Select Module Folder", exact: true }).click();
    await page.locator(".statusbar").getByText(/Folder access was blocked by the browser/).waitFor();
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(nativeModuleDir, name)),
    })));
    const chooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Select Module Files" }).click();
    const chooser = await chooserPromise;
    assert.equal(chooser.isMultiple(), true);
    await chooser.setFiles(moduleFiles);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("independent property windows share validated edits and can be managed", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await page.locator("#module-files-manual").setInputFiles(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)),
    }))));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles({ name: "matching.sav", mimeType: "application/octet-stream", buffer: await readFile(savePath) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    await page.locator('[data-category-id="troops"]').click();
    await page.locator('.data-row[data-key="troops:0"]').click();
    await page.getByRole("button", { name: /Open .* in window/ }).click();
    const firstWindow = page.locator('dialog.record-window[data-record-id="troops:0"]');
    const firstLevel = firstWindow.getByRole("spinbutton", { name: "level" });
    await firstLevel.waitFor();
    const original = Number(await firstLevel.inputValue());
    await firstLevel.fill(String(original + 1)); await firstLevel.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();
    await firstWindow.getByRole("button", { name: "Revert level to original value" }).click();
    await page.waitForFunction((value) => Number(document.querySelector('dialog.record-window[data-record-id="troops:0"] [aria-label="level"]')?.value) === value, original);
    await page.getByText(/No changes · validated/).waitFor();
    await page.keyboard.press("Control+Z");
    await page.waitForFunction((value) => Number(document.querySelector('dialog.record-window[data-record-id="troops:0"] [aria-label="level"]')?.value) === value, original + 1);
    await page.keyboard.press("Control+Y");
    await page.waitForFunction((value) => Number(document.querySelector('dialog.record-window[data-record-id="troops:0"] [aria-label="level"]')?.value) === value, original);
    await page.locator('.data-row[data-key="troops:1"]').click();
    await page.getByRole("button", { name: /Open .* in window/ }).click();
    assert.equal(await page.locator("dialog.record-window").count(), 2);
    await page.getByRole("button", { name: "Windows", exact: true }).click();
    await page.getByRole("heading", { name: "Property Windows" }).waitFor();
    assert.equal(await page.locator("#inspector-window-list .tool-entry").count(), 2);
    await page.getByRole("button", { name: "New empty window" }).click();
    const emptyWindow = page.locator('dialog.record-window[data-record-id^="empty:"]');
    await emptyWindow.getByText("Drag a record from the data list into this window.").waitFor();
    await page.locator("#windows-dialog [data-ui-action='closeWindowManager']").click();
    await emptyWindow.evaluate((dialog) => {
      const transfer = new DataTransfer(); transfer.setData("application/x-warbender-record", "troops:2");
      dialog.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    });
    await emptyWindow.getByRole("spinbutton", { name: "level" }).waitFor();
    await emptyWindow.locator("[data-ui-action='closeInspectorWindow']").click();
    await page.waitForFunction(() => document.querySelectorAll("dialog.record-window").length === 2);
    assert.equal(await page.locator("dialog.record-window").count(), 2);
    await page.getByRole("button", { name: "Windows", exact: true }).click();
    await page.getByRole("button", { name: "Tile horizontal" }).click();
    await page.locator("#windows-dialog [data-ui-action='closeWindowManager']").click();
    await firstWindow.getByRole("button", { name: /Close .* window/ }).click();
    await page.waitForFunction(() => document.querySelectorAll("dialog.record-window").length === 1);
    assert.equal(await page.locator("dialog.record-window").count(), 1);
    await page.getByRole("button", { name: "Windows", exact: true }).click();
    await page.getByRole("button", { name: "Close all" }).click();
    await page.waitForFunction(() => document.querySelectorAll("dialog.record-window").length === 0);
    assert.equal(await page.locator("dialog.record-window").count(), 0);
  } finally { await browser.close(); }
});

test("WMMX typed slots render safe controls and use command history", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ acceptDownloads: true }); page.setDefaultTimeout(15000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const fileEntries = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)) })));
    fileEntries.push({ name: "Native.wmmx", mimeType: "application/xml", buffer: Buffer.from(`<module xmlns="https://int19h.org/WarBender/wmmx.xsd" name="Native" version="0"><enum name="test_rank"><option name="none" value="0"/><option name="one" value="1"/></enum><flags name="test_flags"><option name="flag_a" value="1"/><option name="flag_b" value="2"/></flags><slots of="troop"><slot index="0" name="enabled" type="bool"/><slot index="1" name="rank" type="test_rank"/><slot index="2" name="target" type="troop"/><slot index="3" name="traits" type="test_flags"/><slot index="4" name="item_modifier" type="imod"/><slot index="5" name="banner_color" type="color"/></slots></module>`) });
    fileEntries.push({ name: "unused-large.bin", mimeType: "application/octet-stream", buffer: Buffer.from("must not be read") });
    await page.evaluate(() => {
      const original = File.prototype.arrayBuffer;
      Object.defineProperty(File.prototype, "arrayBuffer", { configurable: true, value() {
        if (this.name === "unused-large.bin") throw new Error("Unneeded module file was read");
        return original.call(this);
      } });
    });
    await page.locator("#module-files-manual").setInputFiles(fileEntries);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    const save = await readFile(savePath);
    await page.locator("#save-file").setInputFiles({ name: "sg00-big-diff-module.sav", mimeType: "application/octet-stream", buffer: save });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    try { await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor(); }
    catch (error) { throw new Error(`${error.message}\nSTATUS: ${await page.locator(".statusbar").innerText()}\nBODY: ${await page.locator("body").innerText()}`); }
    await page.getByRole("button", { name: /Troops/ }).click();
    await page.locator(".data-row").first().click();
    await page.locator(".property-group summary").filter({ hasText: /^slots \(/ }).first().click();
    const enabled = page.getByRole("checkbox", { name: "enabled · bool" });
    try { await enabled.waitFor(); } catch (error) { throw new Error(`${error.message}\nBODY: ${await page.locator("body").innerText()}`); }
    const initial = await enabled.isChecked();
    await enabled.click();
    await page.waitForTimeout(50);
    assert.equal(await page.getByRole("checkbox", { name: "enabled · bool" }).isChecked(), !initial);
    const itemModifier = page.getByRole("combobox", { name: "item_modifier · imod" });
    await itemModifier.selectOption("17");
    assert.equal(await itemModifier.inputValue(), "17");
    const bannerColor = page.locator('input[type="color"][aria-label="banner_color · color"]');
    await bannerColor.evaluate((input) => { input.value = "#123456"; input.dispatchEvent(new Event("change", { bubbles: true })); });
    assert.equal(await page.locator('input[type="color"][aria-label="banner_color · color"]').inputValue(), "#123456");
    assert.equal(await page.locator("#undo-action").isEnabled(), true);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    const outputPath = "/tmp/warbender-wmmx-worker-export.sav";
    try {
      await download.saveAs(outputPath);
      const output = new Uint8Array(await readFile(outputPath));
      const { parseModule } = await import("../src/js/module.js");
      const moduleFiles = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [
        name, decodeModuleText(name, await readFile(resolve(moduleDir, name))),
      ])));
      moduleFiles.set("native.wmmx", `<module xmlns="https://int19h.org/WarBender/wmmx.xsd" name="Native" version="0"><enum name="test_rank"><option name="none" value="0"/><option name="one" value="1"/></enum><flags name="test_flags"><option name="flag_a" value="1"/><option name="flag_b" value="2"/></flags><slots of="troop"><slot index="0" name="enabled" type="bool"/><slot index="1" name="rank" type="test_rank"/><slot index="2" name="target" type="troop"/><slot index="3" name="traits" type="test_flags"/><slot index="4" name="item_modifier" type="imod"/><slot index="5" name="banner_color" type="color"/></slots></module>`);
      const module = parseModule(moduleFiles).module;
      const { parseSavedGame, verifySaveRoundTrip } = await import("../src/js/save.js");
      assert.equal(verifySaveRoundTrip(output, module).equal, true);
      const reopened = parseSavedGame(output, module).game;
      assert.equal(reopened.troops[0].slots[0], !initial ? 1n : 0n);
      assert.equal(reopened.troops[0].slots[4], 17n, "imod enum selection must serialize through its raw Int64 slot");
      assert.equal(reopened.troops[0].slots[5], 0x123456n, "color picker preserves the slot's alpha byte while editing RGB");
    } finally { try { await unlink(outputPath); } catch { /* Download may fail before writing. */ } }
    await page.keyboard.press("Control+Z");
    await page.keyboard.press("Control+Z");
    await page.keyboard.press("Control+Z");
    await page.waitForFunction((expected) => document.querySelector('[aria-label="enabled · bool"]')?.checked === expected, initial);
    await page.getByRole("combobox", { name: "rank · test_rank" }).waitFor();
    const target = page.getByRole("combobox", { name: "target · troop" });
    await target.waitFor();
    const originalTarget = await target.getAttribute("data-entity-reference-value");
    await target.fill("trp_");
    const suggestions = target.locator("xpath=..").locator("[role='listbox'] [data-ref-option]");
    await suggestions.first().waitFor();
    const suggestionValues = await suggestions.evaluateAll((options) => options.map((option) => option.dataset.refValue));
    assert.ok(suggestionValues.length > 0 && suggestionValues.length <= 50, "reference search is bounded to 50 suggestions");
    const replacementTarget = suggestionValues.find((value) => value !== originalTarget);
    assert.ok(replacementTarget != null, "module data has another matching troop reference");
    await target.locator("xpath=..").locator(`[role='listbox'] [data-ref-value='${replacementTarget}']`).click();
    assert.equal(await target.getAttribute("data-entity-reference-value"), replacementTarget);
    await page.keyboard.press("Control+Z");
    await page.waitForFunction((expected) => document.querySelector('[aria-label="target · troop"]')?.dataset.entityReferenceValue === expected, originalTarget);
    await page.getByRole("checkbox", { name: "flag_a · test_flags" }).waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("large entity-reference searches yield to the UI and return bounded late matches", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(20000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    // Keep a large enough catalog to exercise chunked late-result search while
    // leaving room for the full serial suite's slower shared-browser runs.
    const menuCount = 25_000;
    const menuLines = ["menusfile version 1", String(menuCount)];
    for (let index = 0; index < menuCount; index += 1) menuLines.push(`menu_test_${String(index).padStart(6, "0")} 0 none none 0 0`, "");
    const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: name === "menus.txt" ? Buffer.from(`${menuLines.join("\n")}\n`, "ascii") : await readFile(resolve(moduleDir, name)),
    })));
    await page.locator("#module-files-manual").setInputFiles(files);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles({ name: "sg00-big-diff-module.sav", mimeType: "application/octet-stream", buffer: await readFile(savePath) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    await page.locator('[data-category-id="game_data"]').click();
    await page.locator('.data-row[data-item-id="game_data:0"]').click();
    const reference = page.getByRole("combobox", { name: "current_menu_id" }); await reference.waitFor();
    await page.evaluate(() => { window.__searchHeartbeat = 0; window.__searchHeartbeatTimer = setInterval(() => { window.__searchHeartbeat += 1; }, 1); });
    await reference.fill("menu_test_024999");
    const results = reference.locator("xpath=..").locator("[role='listbox']");
    await results.waitFor();
    await page.waitForFunction(() => document.querySelector(".entity-reference-results[aria-busy='true']") !== null);
    const wanted = page.getByRole("option", { name: /menu_test_024999/ }); await wanted.waitFor();
    const resultCount = await results.locator("[data-ref-option]").count();
    const heartbeat = await page.evaluate(() => window.__searchHeartbeat);
    assert.ok(resultCount <= 50, `search rendered ${resultCount} options`);
    assert.ok(heartbeat > 0, "timer callbacks ran while the large entity list was being searched");
    await reference.fill("menu_test_024998");
    await page.waitForFunction(() => document.querySelector(".entity-reference-results[aria-busy='true']") !== null);
    await reference.fill("menu_test_000001");
    await page.waitForFunction(() => {
      const list = document.querySelector(".entity-reference-results");
      return list && !list.hasAttribute("aria-busy") && list.querySelector("[data-ref-option]");
    });
    assert.deepEqual(await results.locator("[data-ref-option]").evaluateAll((options) => options.map((option) => option.dataset.refValue)), ["1"]);
    await page.waitForTimeout(50);
    assert.deepEqual(await results.locator("[data-ref-option]").evaluateAll((options) => options.map((option) => option.dataset.refValue)), ["1"], "stale cancelled results never replace the current query");
    assert.deepEqual(errors, []);
    await page.evaluate(() => clearInterval(window.__searchHeartbeatTimer));
  } finally { await browser.close(); }
});

test("empty optional map-event records can be created and undone in the inspector", { skip: !hasModule || !existsSync(savePath) }, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(15000);
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)) })));
    await page.locator("#module-files-manual").setInputFiles(files);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles({ name: "sg00-big-diff-module.sav", mimeType: "application/octet-stream", buffer: await readFile(savePath) });
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed; \d+ existing warning/).waitFor();
    await page.getByRole("button", { name: /Map Events/ }).click();
    const emptyRow = page.locator(".data-row").filter({ hasText: /Empty/ }).first();
    const emptyRowId = await emptyRow.getAttribute("data-item-id");
    await emptyRow.click();
    const create = page.getByRole("button", { name: /Create record for/ }); await create.waitFor(); await create.click();
    const eventText = page.getByRole("textbox", { name: "text" });
    await eventText.waitFor();
    assert.doesNotMatch(await page.locator(`[data-item-id='${emptyRowId}']`).innerText(), /Empty/, "row label updates when the optional record is created");
    await eventText.fill("Created in browser"); await eventText.press("Tab");
    assert.equal(await eventText.inputValue(), "Created in browser");
    await page.locator("#undo-action").click();
    assert.equal(await eventText.inputValue(), "");
    await page.locator("#undo-action").click();
    await page.getByRole("button", { name: /Create record for/ }).waitFor();
    assert.match(await page.locator(`[data-item-id='${emptyRowId}']`).innerText(), /Empty/, "undo restores the original list label");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("offline licenses expose both upstream repositories and license links", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ offline: true });
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.getByText("Licenses", { exact: true }).click();
    const links = page.locator(".licenses[open] a:visible");
    assert.deepEqual(await links.evaluateAll(nodes => nodes.map(a => [a.textContent, a.href])), [
      ["WarBender repository", "https://github.com/int19h/WarBender"],
      ["license", "https://github.com/int19h/WarBender/blob/master/LICENSE"],
      ["Lime CSR JS repository", "https://github.com/mhmtsnmzkanly/lime-csr-js"],
      ["license", "https://github.com/mhmtsnmzkanly/lime-csr-js/blob/main/LICENCE.md"],
    ]);
  } finally { await browser.close(); }
});

async function dropSave(page, name, path = nativeSavePath) {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "drop-source";
    document.body.append(input);
  });
  await page.locator("#drop-source").setInputFiles({ name, mimeType: "application/octet-stream", buffer: await readFile(path) });
  await page.evaluate(() => {
    const input = document.querySelector("#drop-source");
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(input.files[0]);
    document.dispatchEvent(new DragEvent("drop", { dataTransfer }));
    input.remove();
  });
}

for (const [screen, selector, panel] of [
  ["Character", '[data-on-click="playerCharacter"]', ".player-management"],
  ["All Kingdoms", '.category[data-kingdom-section="all"]', ".kingdom-management"],
  ["drop", null, null],
]) {
  test(`library transition from ${screen}`, async () => {
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      const page = await browser.newPage({ offline: true });
      await page.goto(pathToFileURL(resolve("dist/index.html")).href);
      await page.locator("#module-files-manual").setInputFiles(REQUIRED_MODULE_FILES.map(name => resolve(nativeModuleDir, name)));
      await page.locator(".statusbar").getByText(/Module ready/).waitFor();
      await page.locator("#save-file").setInputFiles(nativeSavePath);
      await page.locator("#add-save-entry").click();
      await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
      const select = page.locator("#save-version-select");
      const original = await select.inputValue();
      if (selector) {
        await page.locator(selector).click();
        await page.locator(panel).waitFor();
        await select.selectOption("library");
        assert.equal(await page.locator(panel).isVisible(), false);
        await page.locator("#saved-game-list article").waitFor();
        await page.locator("#add-save-entry").waitFor();
      } else {
        const fingerprint = () => page.evaluate(async id => {
          const read = request => new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          const db = await read(indexedDB.open("mb-warband-save-editor"));
          const record = await read(db.transaction("save-assets").objectStore("save-assets").get(id));
          db.close();
          return Promise.all([record.originalBytes, record.modifiedBytes].map(async bytes =>
            [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]));
        }, original.split("|")[0]);
        const editAndExport = async delta => {
          await page.locator('[data-category-id="game_data"]').click();
          await page.locator('[data-key="game_data:0"]').click();
          const field = page.getByRole("textbox", { name: "game_time" });
          await field.fill(String(Number(await field.inputValue()) + delta));
          await field.press("Tab");
          await page.getByText("1 changed field(s)").waitFor();
          const download = page.waitForEvent("download");
          await page.locator("#export-save").click();
          return await download;
        };
        const changed = await editAndExport(1);
        const before = await fingerprint();
        assert.notDeepEqual(before[0], before[1]);
        await page.reload();
        await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
        await dropSave(page, "B.sav", await changed.path());
        await page.waitForFunction(() => document.querySelector('h1[data-text="fileName"]').textContent === "B.sav");
        assert.notEqual(await select.inputValue(), original);
        const id = new URL(page.url()).searchParams.get("save");
        assert.ok(id);
        assert.equal(await select.inputValue(), id + "|original");
        await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
        assert.equal((await editAndExport(2)).suggestedFilename(), "B-edited.sav");
        await page.reload();
        await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
        assert.equal(await select.inputValue(), id + "|original");
        assert.deepEqual(await fingerprint(), before);
      }
    } finally { await browser.close(); }
  });
}

test("dirty navigation preserves Native gold on cancel and write failure, then saves only Modified", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ offline: true, locale: "tr-TR" });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("dialog", dialog => dialog.dismiss());
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    const files = REQUIRED_MODULE_FILES.map(name => resolve(nativeModuleDir, name));
    const select = page.locator("#save-version-select");
    const parsed = page.locator(".statusbar").getByText(/Save parsed/);
    const character = page.locator('[data-on-click="playerCharacter"]');
    const gold = value => page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText(String(value), { exact: true });
    const choose = async value => page.locator(`#switch-dialog button[value="${value}"]`).click({ timeout: 5000 });
    await page.locator("#module-files-manual").setInputFiles(files);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(nativeSavePath);
    await page.locator("#add-save-entry").click();
    await parsed.waitFor();
    const a = await select.inputValue();
    const bFile = { name: "B.sav", mimeType: "application/octet-stream", buffer: await readFile(nativeSavePath) };
    await page.locator("#save-file").setInputFiles(bFile);
    await page.waitForFunction(a => document.querySelector("#save-version-select").value !== a, a);
    await parsed.waitFor();
    const b = await select.inputValue();
    const bUrl = page.url();
    await character.click();
    await gold(280).waitFor();
    const form = page.locator('form[data-on-submit="playerSubmitGold"]');
    await form.locator("input[name=value]").fill("450");
    await form.getByRole("button", { name: "Set" }).click();
    await gold(450).waitFor();
    await select.selectOption(a);
    await choose("cancel");
    assert.equal(await select.inputValue(), b);
    await page.goBack();
    await choose("cancel");
    await page.waitForURL(bUrl);
    await page.locator("#module-files-manual").setInputFiles(files);
    await choose("cancel");
    await dropSave(page, "C.sav");
    await page.getByRole("button", { name: "Kaydet ve geç" }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "İptal");
    await page.keyboard.press("Escape");
    await page.locator("#switch-dialog").waitFor({ state: "hidden" });
    await gold(450).waitFor();
    await page.evaluate(() => {
      const original = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (...args) {
        if (args[1] === "readwrite") {
          IDBDatabase.prototype.transaction = original;
          throw new DOMException("Quota test", "QuotaExceededError");
        }
        return original.apply(this, args);
      };
    });
    await select.selectOption(a);
    await choose("save");
    await page.locator(".statusbar").getByText(/Quota test/).waitFor();
    assert.equal(await select.inputValue(), b);
    assert.equal(page.url(), bUrl);
    await gold(450).waitFor();
    assert.equal(await select.locator('option[value$="|modified"]').count(), 0);
    await page.goBack();
    await choose("save");
    await page.waitForFunction(a => document.querySelector("#save-version-select").value === a, a);
    await parsed.waitFor();
    await page.goForward();
    await page.waitForURL(bUrl);
    await parsed.waitFor();
    await character.click();
    await gold(280).waitFor();
    await select.selectOption(b.replace("original", "modified"));
    await page.waitForURL(/version=modified/);
    await parsed.waitFor();
    await character.click();
    await gold(450).waitFor();
    await form.locator("input[name=value]").fill("500");
    await form.getByRole("button", { name: "Set" }).click();
    await gold(500).waitFor();
    await select.selectOption("library");
    await choose("discard");
    await page.locator("#add-save-entry").waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("late open and export responses cannot replace a newer save or its status", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ offline: true });
    const downloads = [], errors = [];
    page.on("download", file => downloads.push(file.suggestedFilename()));
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      const send = Worker.prototype.postMessage;
      const listen = Worker.prototype.addEventListener;
      Worker.prototype.postMessage = function (task, ...args) {
        this.taskType = task.type;
        send.call(this, task, ...args);
      };
      Worker.prototype.addEventListener = function (type, callback, options) {
        if (type !== "message") return listen.call(this, type, callback, options);
        listen.call(this, type, event => {
          if (event.data.progress || this.taskType !== window.holdTask) return callback.call(this, event);
          window.holdTask = null;
          window.releaseTask = () => {
            delete window.releaseTask;
            callback.call(this, event);
          };
        }, options);
      };
    });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    const select = page.locator("#save-version-select");
    const parsed = page.locator(".statusbar").getByText(/Save parsed/);
    const waitForFile = async name => {
      await page.waitForFunction(name => document.querySelector('h1[data-text="fileName"]').textContent === name, name);
      await parsed.waitFor();
      return select.inputValue();
    };
    await page.locator("#module-files-manual").setInputFiles(REQUIRED_MODULE_FILES.map(name => resolve(nativeModuleDir, name)));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(nativeSavePath);
    await page.locator("#add-save-entry").click();
    const a = await waitForFile("sg00.sav");
    await dropSave(page, "B.sav");
    const b = await waitForFile("B.sav");
    await dropSave(page, "C.sav");
    const c = await waitForFile("C.sav");
    await page.evaluate(() => { window.holdTask = "open"; });
    await select.selectOption(a);
    await page.waitForFunction(() => window.releaseTask !== undefined);
    await select.selectOption(b);
    await select.selectOption(c);
    await waitForFile("C.sav");
    await page.evaluate(() => window.releaseTask());
    assert.equal(await select.inputValue(), c);
    assert.equal(new URL(page.url()).searchParams.get("save"), c.split("|")[0]);
    await page.evaluate(() => { window.holdTask = "export"; });
    await page.locator("#export-save").click();
    await page.waitForFunction(() => window.releaseTask !== undefined);
    await select.selectOption(b);
    await waitForFile("B.sav");
    await page.evaluate(() => window.releaseTask());
    await page.waitForFunction(() => !document.querySelector("#export-save").disabled);
    assert.equal(await select.inputValue(), b);
    assert.equal(await select.locator('option[value$="|modified"]').count(), 0);
    assert.deepEqual(downloads, []);
    assert.deepEqual(errors, []);
    assert.ok(await parsed.isVisible(), await page.locator(".statusbar").innerText());
  } finally { await browser.close(); }
});

for (const [label, folder, save] of [["Native", nativeModuleDir, nativeSavePath], ["Big Diff", moduleDir, savePath]]) {
test(`real worker progress can be cancelled without replacing the active ${label} editor`, async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ offline: true });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator("#module-files-manual").setInputFiles(REQUIRED_MODULE_FILES.map(name => resolve(folder, name)));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(save);
    await page.locator("#add-save-entry").click();
    await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
    const original = page.url();
    if (label === "Native") await page.locator('[data-on-click="playerCharacter"]').click();
    const gold = page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("280", { exact: true });
    if (label === "Native") await gold.waitFor();
    await page.evaluate(() => {
      const panel = document.querySelector("#operation-progress");
      const observer = new MutationObserver(() => {
        const text = panel.querySelector("output").textContent;
        if (panel.hidden || !/Reading save.*\d+ \/ \d+/.test(text)) return;
        observer.disconnect();
        const begin = performance.now();
        panel.querySelector("button").click();
        requestAnimationFrame(() => {
          window.cancelResult = { text, hidden: panel.hidden, ms: performance.now() - begin };
        });
      });
      observer.observe(panel, { subtree: true, childList: true });
    });
    await dropSave(page, "cancelled.sav", save);
    await page.waitForFunction(() => window.cancelResult);
    const result = await page.evaluate(() => window.cancelResult);
    console.log(label, "cancellation", result);
    assert.ok(result.ms < 500 && result.hidden);
    await page.locator(".statusbar").getByText(/Operation cancelled/).waitFor();
    assert.equal(page.url(), original);
    assert.equal(await page.locator('#save-version-select option[value$="|original"]').count(), 1);
    if (label === "Big Diff") {
      assert.equal(await page.locator('h1[data-text="fileName"]').textContent(), "sg00-big-diff-module.sav");
      await page.locator('[data-category-id="game_data"]').click();
      await page.locator('[data-key="game_data:0"]').click();
      await page.getByRole("textbox", {name:"game_time"}).waitFor();
      return;
    }
    await gold.waitFor();
    await page.getByRole("button", { name: "+1,000" }).click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("1,280", { exact: true }).waitFor();
  } finally { await browser.close(); }
});
}

test("one changed item ID warns without blocking verified Native gold edits", async () => {
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const page = await browser.newPage({ offline: true });
    const files = [];
    for (const name of REQUIRED_MODULE_FILES) {
      const buffer = await readFile(resolve(nativeModuleDir, name));
      if (name === "item_kinds1.txt") {
        const offset = buffer.indexOf("itm_no_item");
        assert.ok(offset >= 0);
        buffer.write("itm_changed", offset);
      }
      files.push({ name, mimeType: "text/plain", buffer });
    }
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator("#module-files-manual").setInputFiles(files);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(nativeSavePath);
    await page.locator("#add-save-entry").click();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.locator('[data-on-click="playerCharacter"]').click();
    assert.match(await page.locator(".player-management").innerText(), /MISMATCH.*Item IDs differ/);
    const form = page.locator('form[data-on-submit="playerSubmitGold"]');
    await form.locator("input[name=value]").fill("450");
    await form.getByRole("button", { name: "Set" }).click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("450", { exact: true }).waitFor();
    const download = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const output = await readFile(await (await download).path());
    const before = await readFile(nativeSavePath);
    assert.equal(output.length, before.length);
    const changed = [];
    for (let i = 0; i < output.length; i++) if (output[i] !== before[i]) changed.push(i);
    assert.equal(changed.length, 1);
    assert.equal(before.readUInt32LE(changed[0]), 280);
    assert.equal(output.readUInt32LE(changed[0]), 450);
  } finally { await browser.close(); }
});
