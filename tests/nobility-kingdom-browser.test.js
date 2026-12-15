import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame } from "../src/js/save.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const screenshotDir = resolve("test-results/screenshots/wp-04.3");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function openNative(page) {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(fixtureDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(files);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(join(fixtureDir, "sg00.sav"));
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
}

test("WP-04.3 character management actions and kingdom saved-name edit work in browser", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  const pageErrors = [], consoleErrors = [];
  let outputPath;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await openNative(page);

    await page.locator("nav[aria-label='Character management']").getByRole("button", { name: "All Characters" }).click();
    const lord = page.locator(".character-browser-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_npc1$/ }) });
    await lord.waitFor(); await lord.locator(".relationship-character-select").click();
    const gold = page.locator(".character-write-section form[data-action-id='character.setGold'] input[name='value']");
    assert.equal(await gold.isEnabled(), true, await page.locator("[data-character-edit-reason='gold']").innerText());
    const beforeGold = Number(await gold.inputValue());
    const characterDetails = page.locator(".character-management-detail");
    await characterDetails.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshotDir, "character-details-light-1280x720.png") });
    await characterDetails.screenshot({ path: join(screenshotDir, "noble-character-details-light-panel.png") });
    await gold.fill(String(beforeGold + 321));
    await page.locator(".character-write-section form[data-action-id='character.setGold'] button[type='submit']").click();
    await page.locator(".character-write-section .character-action-preview").waitFor();
    await page.locator(".character-write-section .character-action-preview").screenshot({ path: join(screenshotDir, "character-action-preview-light-1280x720.png") });
    await page.locator(".character-write-section .character-action-preview").getByRole("button", { name: "Cancel" }).click();
    assert.equal(await page.locator(".character-write-section .character-action-preview").isVisible(), false);

    await gold.fill(String(beforeGold + 321));
    await page.locator(".character-write-section form[data-action-id='character.setGold'] button[type='submit']").click();
    await page.locator(".character-write-section .character-action-preview").getByRole("button", { name: "Apply to editor session" }).click();
    await page.getByText(/Applied 1 field change as one undoable edit/).waitFor();
    assert.equal(await gold.inputValue(), String(beforeGold + 321));
    await page.locator("#undo-action").click(); assert.equal(await gold.inputValue(), String(beforeGold));
    await page.locator("#redo-action").click(); assert.equal(await gold.inputValue(), String(beforeGold + 321));

    await page.locator("[data-ui-action='openSettings']").click();
    await page.locator("#theme-setting").selectOption("dark");
    await page.locator("[data-ui-action='closeSettings']").click();
    await page.screenshot({ path: join(screenshotDir, "character-details-dark-1280x720.png") });
    await characterDetails.screenshot({ path: join(screenshotDir, "noble-character-details-dark-panel.png") });
    await page.locator("[data-ui-action='openSettings']").click();
    await page.locator("#theme-setting").selectOption("light");
    await page.locator("[data-ui-action='closeSettings']").click();

    await page.locator("nav[aria-label='Kingdom management']").getByRole("button", { name: "All Kingdoms" }).click();
    const kingdomRow = page.locator(".kingdom-table .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^fac_kingdom_1$/ }) });
    await kingdomRow.waitFor(); await kingdomRow.locator(".relationship-character-select").click();
    await page.locator(".kingdom-disabled-actions").screenshot({ path: join(screenshotDir, "marshal-ruler-actions-unavailable-1280x720.png") });
    const name = page.locator(".kingdom-management-actions input[name='name']");
    assert.equal(await name.isEnabled(), true);
    const savedName = await name.inputValue();
    await name.fill(`${savedName} II`);
    await page.locator(".kingdom-management-actions button[type='submit']").click();
    await page.locator(".kingdom-management-actions .character-action-preview").waitFor();
    assert.doesNotMatch(await page.locator("body").innerText(), /FOR_MISSING_KEY|MODULE_HANDLER_FAILED/);
    await page.locator(".kingdom-management-actions").screenshot({ path: join(screenshotDir, "kingdom-name-preview-panel.png") });
    await page.screenshot({ path: join(screenshotDir, "kingdom-name-action-1280x720.png") });
    await page.locator(".kingdom-management-actions .character-action-preview").getByRole("button", { name: "Apply to editor session" }).click();
    await page.getByRole('status').getByText(/Updated 2 saved faction fields/).waitFor();
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();

    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    outputPath = join(tmpdir(), `wp043-${Date.now()}-${download.suggestedFilename()}`);
    await download.saveAs(outputPath);
    const moduleTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (file) => decodeModuleText(file, await readFile(join(fixtureDir, file)))));
    const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((file, index) => [file, moduleTexts[index]]))).module;
    const reopened = parseSavedGame(new Uint8Array(await readFile(outputPath)), module).game;
    const kingdomIndex = module.entities.factions.find((entry) => entry.id === "fac_kingdom_1").index;
    const troopIndex = module.entities.troops.find((entry) => entry.id === "trp_npc1").index;
    assert.equal(reopened.factions[kingdomIndex].name.value, `${savedName} II`);
    assert.equal(reopened.factions[kingdomIndex].renamed.value, true);
    assert.equal(reopened.troops[troopIndex].inventory.gold, beforeGold + 321);

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.screenshot({ path: join(screenshotDir, "kingdom-actions-1024x768.png"), fullPage: true });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.screenshot({ path: join(screenshotDir, "kingdom-actions-1920x1080.png"), fullPage: true });
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
  } finally {
    await browser.close();
    if (outputPath) await unlink(outputPath).catch(() => {});
  }
});
