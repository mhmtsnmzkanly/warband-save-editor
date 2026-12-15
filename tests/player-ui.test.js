import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir } from "node:fs/promises";
import { REQUIRED_MODULE_FILES } from "../src/js/module.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const nativeSave = join(fixtureDir, "sg00.sav");
const bigDiffDir = resolve("big-diff-module");
const bigDiffSave = resolve("tests/fixtures/sg00-big-diff-module.sav");
const screenshotDir = resolve("test-results/screenshots/wp-02.3");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };
async function assertViewport(page, width, height) {
  assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth })), { width, height, scrollWidth: width }, "management screens should not create horizontal overflow");
}

async function loadModuleAndSave(page, moduleDir, savePath) {
  const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(moduleDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(moduleFiles);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(savePath);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-on-click="playerCharacter"]') !== null);
}

test("Player management screens render resolver data, filters, fallback, raw links and theme screenshots", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  const pageErrors = [];
  const consoleErrors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(page, fixtureDir, nativeSave);

    await page.getByRole("button", { name: "Character", exact: true }).click();
    try { await page.getByRole("heading", { name: "LunaGPT6" }).waitFor(); }
    catch (error) { throw new Error(`${error.message}\n${await page.locator("body").innerText()}\n${pageErrors.join("\n")}`); }
    assert.equal(await page.locator(".stat-summary").count(), 4);
    assert.match(await page.locator(".compatibility-badge").textContent(), /PARTIAL MATCH/i);
    assert.equal(await page.locator(".attribute-card").count(), 4);
    assert.equal(await page.locator(".skill-table-row").count(), 43);
    assert.equal(await page.locator(".proficiency-row").count(), 7);
    assert.match(await page.locator(".player-screen:not([hidden]) .player-content").innerText(), /Stored value 0/);
    assert.deepEqual(await page.locator(".development-row").allTextContents().then((rows) => rows.slice(0, 2)), ["Troop level1", "Header level1"]);
    await page.screenshot({ path: join(screenshotDir, "character-light-1280x720.png"), fullPage: true });
    await assertViewport(page, 1280, 720);

    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#theme-setting").selectOption("dark");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    assert.equal(await page.locator("body").evaluate((body) => body.classList.contains("dark")), true);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.screenshot({ path: join(screenshotDir, "character-dark-1920x1080.png"), fullPage: true, animations: "disabled" });
    await assertViewport(page, 1920, 1080);

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole("button", { name: "Inventory & Equipment" }).click();
    await page.locator(".inventory-heading .eyebrow").getByText("Inventory & Equipment").waitFor();
    assert.equal(await page.locator(".equipment-slot").count(), 10);
    assert.ok(await page.locator(".equipment-slot").filter({ hasText: /Hunting[_ ]Crossbow/i }).count());
    await page.locator("#player-inventory-search").fill("smoked fish");
    await page.locator(".inventory-row-main strong").filter({ hasText: /smoked fish/i }).waitFor();
    assert.equal(await page.locator(".inventory-row").count(), 1);
    await page.locator("#player-inventory-search").fill("itm_smoked_fish");
    assert.equal(await page.locator(".inventory-row").count(), 1, "symbolic IDs are searchable");
    await page.locator("#player-inventory-search").fill("");
    await page.locator("#player-inventory-sort").selectOption("name");
    const sortedNames = await page.locator(".inventory-row-main strong").allTextContents();
    assert.match(sortedNames[0], /^Smoked Fish/i, `name sort order: ${JSON.stringify(sortedNames)}; selected ${await page.locator("#player-inventory-sort").inputValue()}`);
    assert.match(sortedNames[1], /^The Book/i);
    await page.locator("#player-inventory-sort").selectOption("slot");
    await page.locator(".show-empty-toggle input").click();
    assert.ok(await page.locator(".inventory-row").count() >= 90);
    await page.screenshot({ path: join(screenshotDir, "inventory-dark-1280x720.png"), fullPage: true });
    await assertViewport(page, 1280, 720);

    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#theme-setting").selectOption("light");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.locator("#player-inventory-search").fill("");
    await page.locator(".show-empty-toggle input").uncheck();
    await page.screenshot({ path: join(screenshotDir, "inventory-light-1024x768.png"), fullPage: true });
    await assertViewport(page, 1024, 768);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: join(screenshotDir, "inventory-light-1280x720.png"), fullPage: true });
    await assertViewport(page, 1280, 720);

    await page.getByRole("button", { name: "Character", exact: true }).click();
    await page.getByRole("button", { name: "Open raw troop record" }).click();
    await page.getByText("PROPERTIES", { exact: true }).waitFor();
    assert.ok(await page.locator(".property-fields").innerText().then((text) => text.includes("LunaGPT6") || text.includes("Player")));
    await page.screenshot({ path: join(screenshotDir, "raw-data-editor-1280x720.png"), fullPage: true });
    await page.locator(".property-group > summary").filter({ hasText: /^inventory\b/i }).click();
    await page.waitForFunction(() => [...document.querySelectorAll(".property-input")].some((element) => {
      try { return JSON.parse(element.dataset.editorPath ?? "[]").join(".") === "troops.0.inventory.gold"; } catch { return false; }
    }));
    const goldIndex = await page.locator(".property-input").evaluateAll((elements) => elements.findIndex((element) => {
      try { return JSON.parse(element.dataset.editorPath ?? "[]").join(".") === "troops.0.inventory.gold"; } catch { return false; }
    }));
    assert.notEqual(goldIndex, -1, "raw troop inspector exposes the same canonical gold field");
    await page.locator(".property-input").nth(goldIndex).fill("321");
    await page.getByRole("button", { name: "Character", exact: true }).click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("321", { exact: true }).waitFor();
    await page.locator("#undo-action").click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("280", { exact: true }).waitFor();
    await page.locator("#redo-action").click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("321", { exact: true }).waitFor();

    const unavailable = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    unavailable.setDefaultTimeout(15000);
    unavailable.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    unavailable.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await unavailable.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(unavailable, bigDiffDir, bigDiffSave);
    await unavailable.getByRole("button", { name: "Character", exact: true }).click();
    await unavailable.getByRole("heading", { name: "Player identity unavailable" }).waitFor();
    await unavailable.screenshot({ path: join(screenshotDir, "profile-unavailable-1280x720.png"), fullPage: true });
    await unavailable.getByRole("button", { name: "Open raw data" }).click();
    await unavailable.locator('[data-category-id="troops"]').click();
    await unavailable.locator(".data-row").first().waitFor();
    await unavailable.screenshot({ path: join(screenshotDir, "mismatch-raw-data-1280x720.png"), fullPage: true });
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    await unavailable.close();
  } finally {
    await browser.close();
  }
});
