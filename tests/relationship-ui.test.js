import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir, unlink } from "node:fs/promises";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame } from "../src/js/save.js";

const nativeDir = resolve("tests/fixtures/native_sav_and_module");
const nativeSave = join(nativeDir, "sg00.sav");
const bigDiffDir = resolve("big-diff-module");
const bigDiffSave = resolve("tests/fixtures/sg00-big-diff-module.sav");
const screenshotDir = resolve("test-results/screenshots/wp-03.2");
const actionScreenshotDir = resolve("test-results/screenshots/wp-03.3");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function loadModuleAndSave(page, moduleDir, savePath) {
  const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(moduleDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(moduleFiles);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(savePath);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
}

async function assertNoHorizontalOverflow(page, width, height) {
  assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth })), { width, height, scrollWidth: width });
}

test("Player Relationships renders character, faction and settlement data with safe fallback and fresh state", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  await mkdir(actionScreenshotDir, { recursive: true });
  const pageErrors = [], consoleErrors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(page, nativeDir, nativeSave);

    await page.getByRole("button", { name: "Relationships", exact: true }).click();
    await page.getByRole("heading", { name: "Player Relationships" }).waitFor();
    await page.locator(".relationship-compatibility-badge").getByText("PARTIAL MATCH", { exact: true }).waitFor();
    assert.ok(await page.locator(".relationship-tab-panel:visible .relationship-grid-row").count() > 0, "supported character targets should be listed");
    const initialCharacterCount = await page.locator(".relationship-tab-panel:visible .relationship-grid-row").count();
    const firstSymbol = await page.locator(".relationship-tab-panel:visible .relationship-grid-row code").first().textContent();
    assert.notEqual(firstSymbol, "trp_player", "the player must not be listed as their own relation target");
    assert.match(await page.locator(".relationship-summary-heading").first().innerText(), /effective relation values/i);
    await page.screenshot({ path: join(screenshotDir, "characters-light-1280x720.png"), fullPage: true });
    await assertNoHorizontalOverflow(page, 1280, 720);

    await page.locator(".relationship-tab-panel:visible .relationship-grid-row").first().locator(".relationship-character-select").click();
    await page.locator(".relationship-detail:visible").getByText("Relationship breakdown").waitFor();
    assert.ok(await page.locator(".relationship-detail:visible").innerText().then((text) => text.includes("Base") && text.includes("Effective")));
    await page.screenshot({ path: join(screenshotDir, "character-details-light.png"), fullPage: true });
    await page.locator(".relationship-detail:visible").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(actionScreenshotDir, "relationship-details-light-1280x720.png"), fullPage: true });
    assert.equal(await page.locator("#relationship-base-draft").isEnabled(), true, "a verified character target has base-write controls");
    const baseBefore = Number(await page.locator("#relationship-base-draft").inputValue());
    assert.ok(Number.isFinite(baseBefore), "base value is available in the editor control");
    assert.match(await page.locator(".relationship-detail:visible .relationship-detail-values").innerText(), new RegExp(`Base\\s*\\n\\s*${baseBefore}`), "the detail breakdown must visibly print the stored base value");
    await page.getByRole("button", { name: "+1", exact: true }).click();
    await page.locator(".relationship-action-preview").getByText("Review base relation change").waitFor();
    assert.match(await page.locator(".relationship-action-preview").innerText(), /Direct base-relation edit only/i);
    await page.locator(".relationship-action-preview .preview-buttons").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(actionScreenshotDir, "base-relation-preview-light-1280x720.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancel", exact: true }).last().click();
    assert.equal(await page.locator(".relationship-action-preview").isVisible(), false, "cancel leaves the session unchanged");
    await page.locator("#relationship-base-draft").fill("101");
    await page.getByRole("button", { name: "Preview value" }).click();
    assert.match(await page.locator(".relationship-action-message").innerText(), /between -100 and 100/i);
    await page.locator(".relationship-action-message").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(actionScreenshotDir, "invalid-relationship-value-1280x720.png"), fullPage: true });
    await page.locator("#relationship-base-draft").fill(String(baseBefore + 3));
    await page.getByRole("button", { name: "Preview value" }).click();
    await page.screenshot({ path: join(actionScreenshotDir, "base-relation-edit-light-1280x720.png"), fullPage: true });
    await page.getByRole("button", { name: "Apply base edit" }).click();
    await page.waitForFunction((after) => document.querySelector("#relationship-base-draft")?.value === String(after), baseBefore + 3);
    const baseAfter = Number(await page.locator("#relationship-base-draft").inputValue());
    assert.equal(baseAfter, baseBefore + 3, "applied base relation is reflected in details");
    await page.locator("#undo-action").click();
    await page.waitForFunction((before) => document.querySelector("#relationship-base-draft")?.value === String(before), baseBefore);
    await page.locator("#redo-action").click();
    await page.waitForFunction((after) => document.querySelector("#relationship-base-draft")?.value === String(after), baseAfter);
    const symbol = (await page.locator(".relationship-detail:visible code").first().textContent()).trim();
    const exportPath = join(actionScreenshotDir, `relationship-export-${process.pid}.sav`);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    await download.saveAs(exportPath);
    const exportedBytes = new Uint8Array(await readFile(exportPath));
    await unlink(exportPath);
    const exportModuleTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(nativeDir, name)))));
    const exportModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, exportModuleTexts[index]]))).module;
    const exportedGame = parseSavedGame(exportedBytes, exportModule).game;
    const exportedTarget = exportModule.entities.troops.findIndex((entry) => entry.id === symbol);
    assert.ok(exportedTarget >= 0, `selected target ${symbol} resolves in the module`);
    assert.equal(exportedGame.troops[exportedTarget].slots[22], BigInt(baseAfter), "worker export contains the edited relation slot");
    await page.locator("#undo-action").click();
    await page.locator("#relationship-character-search").fill("trp_town_1_merchant");
    const unsupportedRow = page.locator(".relationship-tab-panel:visible .relationship-grid-row").first();
    await unsupportedRow.waitFor();
    await unsupportedRow.locator(".relationship-character-select").click();
    assert.equal(await page.locator("#relationship-base-draft").isEnabled(), false, "targets without the required slot remain read-only");
    assert.match(await page.locator("[data-relationship-write-reason]").innerText(), /slot is absent/i);
    await page.locator(".relationship-detail:visible").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(actionScreenshotDir, "unsupported-relationship-target-1280x720.png"), fullPage: true });
    await page.locator("#relationship-character-search").fill("");
    await page.locator(".relationship-tab-panel:visible .relationship-grid-row").first().locator(".relationship-character-select").click();
    await page.locator("#relationship-role-filter").selectOption("lords");
    await page.waitForTimeout(100);
    const lordCount = await page.locator(".relationship-tab-panel:visible .relationship-grid-row").count();
    assert.ok(lordCount <= initialCharacterCount);
    if (lordCount) assert.match(await page.locator(".relationship-tab-panel:visible .relationship-grid-body").innerText(), /Lord|Ruler/i);
    await page.screenshot({ path: join(screenshotDir, "character-filter-light.png"), fullPage: true });
    await page.locator("#relationship-role-filter").selectOption("all");
    const firstName = (await page.locator(".relationship-tab-panel:visible .relationship-grid-row").first().innerText()).split("\n")[0];
    await page.locator("#relationship-character-search").fill(firstName.slice(0, 4));
    assert.ok(await page.locator(".relationship-tab-panel:visible .relationship-grid-row").count() <= initialCharacterCount);
    await page.locator("#relationship-character-search").fill("");
    await page.locator("#relationship-sort").selectOption("highest");
    assert.ok(await page.locator(".relationship-tab-panel:visible .relationship-grid-row").count() > 0);
    await page.locator("#relationship-status-filter").selectOption("unknown");
    assert.ok(await page.locator(".relationship-tab-panel:visible .relationship-grid-row").count() > 0, "unknown relationships remain visible as their own state");
    await page.screenshot({ path: join(screenshotDir, "unknown-relationship-state.png"), fullPage: true });
    await page.locator("#relationship-status-filter").selectOption("all");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#theme-setting").selectOption("dark");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.screenshot({ path: join(screenshotDir, "characters-dark-1280x720.png"), fullPage: true });
    await page.locator(".relationship-detail:visible").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(actionScreenshotDir, "relationship-details-dark-1280x720.png"), fullPage: true });
    await assertNoHorizontalOverflow(page, 1280, 720);

    await page.getByRole("button", { name: "Factions", exact: true }).click();
    await page.getByRole("heading", { name: "Faction relations", level: 2 }).waitFor();
    assert.ok(await page.locator(".relationship-player-factions").innerText().then((text) => text.includes("Player faction") && text.includes("Player supporters faction")));
    assert.match(await page.locator(".relationship-tab-panel:visible").innerText(), /not a complete war\/peace state/i);
    assert.ok(await page.locator(".faction-data-grid .relationship-grid-row").count() > 0);
    await page.screenshot({ path: join(screenshotDir, "factions-dark.png"), fullPage: true });
    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#theme-setting").selectOption("light");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.screenshot({ path: join(screenshotDir, "factions-light.png"), fullPage: true });
    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#theme-setting").selectOption("dark");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.locator(".faction-data-grid .relationship-grid-row").first().locator(".relationship-character-select").click();
    assert.match(await page.locator(".relationship-detail:visible").innerText(), /Stored relation values/i);

    await page.getByRole("button", { name: "Settlements", exact: true }).click();
    await page.getByRole("heading", { name: "Settlement relations", level: 2 }).waitFor();
    const settlementCount = await page.locator(".settlement-data-grid .relationship-grid-row").count();
    assert.ok(settlementCount > 0, "profile-resolved settlements should be listed");
    await page.locator("#relationship-settlement-type").selectOption("town");
    assert.ok(await page.locator(".settlement-data-grid .relationship-grid-row").count() <= settlementCount);
    await page.locator("#relationship-settlement-type").selectOption("all");
    await page.locator("#relationship-settlement-sort").selectOption("relation-high");
    await page.screenshot({ path: join(screenshotDir, "settlements-dark.png"), fullPage: true });
    await page.locator(".settlement-data-grid .relationship-grid-row").first().locator(".relationship-character-select").click();
    assert.match(await page.locator(".relationship-detail:visible").innerText(), /not the relationship to the settlement owner/i);
    await page.setViewportSize({ width: 1024, height: 768 });
    await assertNoHorizontalOverflow(page, 1024, 768);
    await page.screenshot({ path: join(screenshotDir, "settlements-1024x768.png"), fullPage: true });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await assertNoHorizontalOverflow(page, 1920, 1080);
    await page.screenshot({ path: join(screenshotDir, "settlements-1920x1080.png"), fullPage: true });

    await page.getByRole("button", { name: "Characters", exact: true }).click();
    assert.match(await page.locator(".status-right").innerText(), /^No changes/, "view-only relationship navigation must not dirty the save");
    const beforeHonorRows = await page.locator(".relationship-grid-body").first().innerText();
    await page.getByRole("button", { name: "Character", exact: true }).click();
    await page.locator('button[data-action-id="player.addHonor"]').click();
    await page.getByRole("button", { name: "Relationships", exact: true }).click();
    const afterHonorRows = await page.locator(".relationship-grid-body").first().innerText();
    assert.notEqual(afterHonorRows, beforeHonorRows, "honor edits must refresh resolver-derived relation values");
    await page.locator("#undo-action").click();
    await page.waitForFunction((before) => document.querySelector(".relationship-grid-body")?.innerText === before, beforeHonorRows);
    await page.locator("#redo-action").click();
    await page.waitForFunction((after) => document.querySelector(".relationship-grid-body")?.innerText === after, afterHonorRows);

    await page.getByRole("button", { name: "Character", exact: true }).click();
    await page.locator("[data-category-id='troops']").click();
    await page.locator(".data-row").first().waitFor();
    await page.getByRole("button", { name: "Relationships", exact: true }).click();
    assert.ok(await page.locator(".relationship-tab-panel:visible .relationship-grid-row").count() > 0);

    const mismatch = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    mismatch.setDefaultTimeout(15000);
    mismatch.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    mismatch.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await mismatch.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(mismatch, bigDiffDir, bigDiffSave);
    await mismatch.getByRole("button", { name: "Relationships", exact: true }).click();
    await mismatch.getByRole("heading", { name: "Relationships unavailable" }).waitFor();
    await mismatch.screenshot({ path: join(actionScreenshotDir, "profile-mismatch-1280x720.png"), fullPage: true });
    await mismatch.screenshot({ path: join(screenshotDir, "profile-unavailable-1280x720.png"), fullPage: true });
    await mismatch.getByRole("button", { name: "Open raw data" }).click();
    await mismatch.locator("[data-category-id='troops']").click();
    await mismatch.locator(".data-row").first().waitFor();
    await mismatch.close();

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
  } finally {
    await browser.close();
  }
});
