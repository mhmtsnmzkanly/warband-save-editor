import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir } from "node:fs/promises";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { verifySaveRoundTrip } from "../src/js/save.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const bigDiffDir = resolve("big-diff-module");
const bigDiffSave = resolve("tests/fixtures/sg00-big-diff-module.sav");
const screenshots = resolve("test-results/screenshots/wp-02.4");
const nativeModuleTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
const nativeModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, nativeModuleTexts[index]])), { metadataText: await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8") }).module;
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function loadModuleAndSave(page, folder, savePath) {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(folder, name)) })));
  await page.locator("#module-files-manual").setInputFiles(files);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(savePath);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
}
async function noHorizontalOverflow(page, width) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
}

test("Player actions edit through Game Actions with preview, undo/redo, profile fallback and screenshots", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshots, { recursive: true });
  const pageErrors = [], consoleErrors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(page, fixtureDir, join(fixtureDir, "sg00.sav"));
    await page.getByRole("button", { name: "Character", exact: true }).click();
    await page.locator(".player-actions-panel").waitFor();
    await page.getByText("Actions available", { exact: true }).waitFor();
    await page.screenshot({ path: join(screenshots, "character-normal-light-1280x720.png"), fullPage: true });
    await noHorizontalOverflow(page, 1280);

    const goldSet = page.locator('form[data-on-submit="playerSubmitGold"]');
    await goldSet.locator("input[name=value]").fill("450");
    await page.screenshot({ path: join(screenshots, "character-editing-light-1280x720.png"), fullPage: true });
    await goldSet.getByRole("button", { name: "Set" }).click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("450", { exact: true }).waitFor();
    await page.getByRole("button", { name: "+1,000" }).click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("1,450", { exact: true }).waitFor();
    await page.locator("#undo-action").click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("450", { exact: true }).waitFor();
    await page.locator("#redo-action").click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("1,450", { exact: true }).waitFor();

    const attributeInputs = Object.fromEntries(["strength", "agility", "intelligence", "charisma"].map((key) => [key, page.locator(`[data-model="attributeDrafts.${key}"]`)]));
    for (const [key, value] of Object.entries({ strength: "14", agility: "12", intelligence: "13", charisma: "10" })) await attributeInputs[key].fill(value);
    await page.getByRole("button", { name: "Review all four changes" }).click();
    await page.locator(".action-preview").waitFor();
    assert.equal(await page.locator(".action-preview-row").count(), 4);
    await page.locator(".action-preview").evaluate((preview) => preview.closest(".player-management").scrollTo({ top: preview.offsetTop - 55, behavior: "instant" }));
    await page.screenshot({ path: join(screenshots, "character-bulk-preview-light-1280x720.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancel" }).click();
    assert.match((await page.locator(".attribute-card").allTextContents()).join(" "), /9/);
    await page.getByRole("button", { name: "Review all four changes" }).click();
    await page.getByRole("button", { name: "Apply changes" }).click();
    await page.locator(".attribute-card").filter({ hasText: "Strength" }).getByText("14", { exact: true }).waitFor();
    await page.locator("#undo-action").click();
    await page.locator(".attribute-card").filter({ hasText: "Strength" }).getByText("9", { exact: true }).waitFor();
    await page.locator("#redo-action").click();
    await page.locator(".attribute-card").filter({ hasText: "Strength" }).getByText("14", { exact: true }).waitFor();

    const goldInput = goldSet.locator("input[name=value]");
    await goldInput.fill("4294967295");
    await goldSet.getByRole("button", { name: "Set" }).click();
    await page.getByRole("button", { name: "+1,000" }).click();
    await page.waitForTimeout(100);
    const feedback = await page.locator(".action-feedback.error").textContent();
    assert.match(feedback ?? "", /gold must stay between 0/i, `unexpected action feedback: ${feedback}`);
    await page.locator(".player-management").evaluate((panel) => { panel.scrollTop = 0; });
    await page.screenshot({ path: join(screenshots, "character-invalid-input-light-1280x720.png"), fullPage: true });
    await goldInput.fill("1450");
    await page.setViewportSize({ width: 1024, height: 768 });
    await noHorizontalOverflow(page, 1024);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await noHorizontalOverflow(page, 1920);
    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#theme-setting").selectOption("dark");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.locator(".player-management").evaluate((panel) => { panel.scrollTop = 0; });
    await page.screenshot({ path: join(screenshots, "character-dark-1920x1080.png"), fullPage: true, animations: "disabled" });
    const downloadWait = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await downloadWait;
    const exported = new Uint8Array(await readFile(await download.path()));
    const reparsed = verifySaveRoundTrip(exported, nativeModule);
    assert.equal(reparsed.equal, true, "worker-exported action edits retain a byte-exact serializer round-trip");
    assert.equal(reparsed.parsed.game.troops[0].inventory.gold, 4294967295);
    assert.deepEqual(reparsed.parsed.game.troops[0].attributes, { strength: 14, agility: 12, intelligence: 13, charisma: 10 });
    await page.locator("#save-file").setInputFiles(join(fixtureDir, "sg00.sav"));
    await page.locator("#switch-dialog button[value=discard]").click();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.getByRole("button", { name: "Character", exact: true }).click();
    await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("280", { exact: true }).waitFor();
    await page.locator(".attribute-card").filter({ hasText: "Strength" }).getByText("9", { exact: true }).waitFor();

    const unavailable = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    unavailable.setDefaultTimeout(20000);
    unavailable.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    unavailable.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await unavailable.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(unavailable, bigDiffDir, bigDiffSave);
    await unavailable.getByRole("button", { name: "Character", exact: true }).click();
    await unavailable.getByRole("heading", { name: "Player identity unavailable" }).waitFor();
    await unavailable.locator(".player-unavailable .action-disabled-reason").getByText(/MISMATCH|not verified|unavailable/i).waitFor();
    await unavailable.screenshot({ path: join(screenshots, "character-actions-disabled-1280x720.png"), fullPage: true });
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    await unavailable.close();
  } finally { await browser.close(); }
});
