import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir, writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, serializeSavedGame } from "../src/js/save.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const savePath = join(fixtureDir, "sg00.sav");
const screenshotDir = resolve("test-results/screenshots/wp-03.4");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function loadNative(page, saveFile = savePath) {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(fixtureDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(files);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(saveFile);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
}

test("Character browser and pairwise relationship management support safe preview, apply, undo/redo and export", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  const pageErrors = [], consoleErrors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadNative(page);
    await page.locator("nav[aria-label='Character management']").getByRole("button", { name: "All Characters" }).click();
    await page.getByRole("heading", { name: "Character Management" }).waitFor();
    await page.locator(".character-browser-grid .relationship-grid-row").first().waitFor();
    assert.ok(await page.locator(".character-browser-grid .relationship-grid-row").count() > 100);
    await page.screenshot({ path: join(screenshotDir, "character-browser-light-1280x720.png"), fullPage: true });
    const lordRow = page.locator(".character-browser-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_kingdom_1_lord$/ }) });
    await lordRow.locator(".relationship-character-select").click();
    const skillForm = page.locator('form[data-action-id="character.setSkill"]');
    await skillForm.waitFor();
    await skillForm.locator('select[name="skill"]').selectOption("leadership");
    await skillForm.locator('input[name="value"]').fill("4");
    await skillForm.getByRole("button", { name: "Preview skill" }).click();
    const skillPreview = page.locator('[data-show="characterActionPreview"]');
    await skillPreview.waitFor();
    assert.match(await skillPreview.innerText(), /leadership/i);
    await skillPreview.getByRole("button", { name: "Cancel" }).click();

    await page.locator("nav[aria-label='Character management']").getByRole("button", { name: "Character Relationships" }).click();
    await page.locator("nav[aria-label='Character management views']").getByRole("button", { name: "Relationships" }).click();
    await page.locator("#character-source-select").selectOption("troop:194");
    await page.locator("#character-target-search").fill("trp_npc2");
    await page.locator(".character-pair-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_npc2$/ }) }).waitFor();
    const target = page.locator(".character-pair-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_npc2$/ }) });
    await target.locator(".relationship-character-select").click();
    await page.locator(".character-pair-edit").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshotDir, "symmetric-relationship-details-light-1280x720.png"), fullPage: true });
    assert.match(await page.locator(".character-pair-edit").innerText(), /Direct relationship edit/i);
    assert.equal(await page.locator("[data-character-pair-control][data-operation='setMutual']").isEnabled(), true, await page.locator("[data-character-pair-write-reason]").innerText());
    await page.locator("[data-model='characterPairDraft']").fill("23");
    await page.getByRole("button", { name: "Preview value" }).last().click();
    await page.locator(".character-pair-edit .character-pair-action-preview").waitFor();
    assert.match(await page.locator(".character-pair-edit .character-pair-action-preview").innerText(), /14[\s\S]*14[\s\S]*23[\s\S]*23/);
    await page.screenshot({ path: join(screenshotDir, "mutual-relationship-preview-light-1280x720.png"), fullPage: true });
    await page.locator(".character-pair-edit .character-pair-action-preview").getByRole("button", { name: "Cancel" }).click();
    assert.equal(await page.locator(".character-pair-edit .character-pair-action-preview").isVisible(), false);

    await page.locator("[data-model='characterPairDraft']").fill("23");
    await page.getByRole("button", { name: "Preview value" }).last().click();
    await page.locator(".character-pair-edit .character-pair-action-preview").getByRole("button", { name: "Apply both values" }).click();
    await page.locator(".character-pair-edit .character-pair-action-message").getByText(/one undoable editor change/).waitFor();
    assert.equal(await target.innerText().then((value) => /23/.test(value)), true);
    await page.locator("#undo-action").click();
    assert.equal(await target.innerText().then((value) => /14/.test(value)), true);
    await page.locator("#redo-action").click();
    assert.equal(await target.innerText().then((value) => /23/.test(value)), true);

    await page.locator("[data-model='characterPairDraft']").fill("101");
    await page.getByRole("button", { name: "Preview value" }).last().click();
    await page.locator(".character-pair-edit .character-pair-action-message").getByText(/between -100 and 100/i).waitFor();
    await page.screenshot({ path: join(screenshotDir, "invalid-mutual-value-1280x720.png"), fullPage: true });
    assert.equal(await page.locator("[data-character-pair-control][data-operation='setMutual']").isEnabled(), true, "the editor action can form a plan, which validates invalid text and rejects it before mutation");

    const unsupportedPair = page.locator(".character-pair-grid .relationship-grid-row").filter({ hasText: "Unavailable" }).first();
    if (await unsupportedPair.count()) {
      await unsupportedPair.locator(".relationship-character-select").click();
      assert.match(await page.locator(".character-pair-edit").innerText(), /unavailable|unsupported|slot/i);
      await page.screenshot({ path: join(screenshotDir, "unsupported-relationship-target-1280x720.png"), fullPage: true });
      await page.locator("#character-target-search").fill("trp_npc2");
      await page.locator(".character-pair-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_npc2$/ }) }).locator(".relationship-character-select").click();
    }

    await page.locator("[data-model='characterPairDraft']").fill("24");
    await page.getByRole("button", { name: "Preview value" }).last().click();
    await page.locator(".character-pair-edit .character-pair-action-preview").getByRole("button", { name: "Apply both values" }).click();
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    const outputPath = join(tmpdir(), `wp034-${Date.now()}-${download.suggestedFilename()}`);
    await download.saveAs(outputPath);
    const exported = new Uint8Array(await readFile(outputPath));
    const moduleTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
    const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, moduleTexts[i]]))).module;
    const reopened = parseSavedGame(exported, module).game;
    assert.equal(reopened.troops[194].slots[195], 24n);
    assert.equal(reopened.troops[195].slots[194], 24n);
    assert.equal(pageErrors.length, 0, pageErrors.join("\n"));
    assert.equal(consoleErrors.length, 0, consoleErrors.join("\n"));

    await page.locator("[data-ui-action='openSettings']").click();
    await page.locator("#theme-setting").selectOption("dark");
    await page.locator("[data-ui-action='closeSettings']").click();
    await page.screenshot({ path: join(screenshotDir, "mutual-relationship-dark-1280x720.png"), fullPage: true });
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.screenshot({ path: join(screenshotDir, "character-relationships-1024x768.png"), fullPage: true });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.screenshot({ path: join(screenshotDir, "character-relationships-1920x1080.png"), fullPage: true });
  } finally { await browser.close(); }
});

test("Asymmetric pair normalization is explicit; ruler links stay conditional and player pairs use the player-specific action", async () => {
  const baseBytes = new Uint8Array(await readFile(savePath));
  const moduleTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
  const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, moduleTexts[i]]))).module;
  const syntheticGame = parseSavedGame(baseBytes, module).game;
  syntheticGame.troops[194].slots[195] = 30n;
  syntheticGame.troops[195].slots[194] = -6n;
  const syntheticPath = join(tmpdir(), `wp034-asymmetric-${Date.now()}.sav`);
  await writeFile(syntheticPath, serializeSavedGame(syntheticGame, module));
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(20000);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadNative(page, syntheticPath);
    await page.locator("nav[aria-label='Character management']").getByRole("button", { name: "Character Relationships" }).click();
    await page.locator("nav[aria-label='Character management views']").getByRole("button", { name: "Relationships" }).click();
    await page.locator("#character-source-select").selectOption("troop:194");
    await page.locator("#character-target-search").fill("trp_npc2");
    const pair = page.locator(".character-pair-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_npc2$/ }) });
    await pair.waitFor(); await pair.locator(".relationship-character-select").click();
    assert.match(await pair.innerText(), /Asymmetric/);
    assert.match(await page.locator(".character-pair-layout").innerText(), /30[\s\S]*-6/);
    assert.equal(await page.locator("[data-character-pair-control][data-operation='addMutual']").first().isDisabled(), true);
    assert.equal(await page.locator("[data-character-pair-control][data-operation='subtractMutual']").first().isDisabled(), true);
    assert.equal(await page.locator("[data-character-pair-control][data-operation='normalizePair']").isEnabled(), true);
    await page.screenshot({ path: join(screenshotDir, "asymmetric-relationship-details-1280x720.png"), fullPage: true });
    await page.locator("[data-model='characterPairDraft']").fill("11");
    await page.getByRole("button", { name: "Normalize to entered value" }).click();
    assert.match(await page.locator(".character-pair-edit .character-pair-action-preview").innerText(), /30[\s\S]*-6[\s\S]*11[\s\S]*11/);
    await page.locator(".character-pair-edit .character-pair-action-preview").getByRole("button", { name: "Apply both values" }).click();
    assert.match(await pair.innerText(), /Symmetric/);

    await page.locator("#character-source-select").selectOption("troop:216");
    await page.locator("#character-target-search").fill("trp_kingdom_1_lord");
    const ruler = page.locator(".character-pair-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_kingdom_1_lord$/ }) });
    await ruler.waitFor(); await ruler.locator(".relationship-character-select").click();
    const rulerText = await page.locator(".character-pair-layout").innerText();
    assert.match(rulerText, /Ruler relationship/i);
    assert.match(rulerText, /candidate/i);
    await page.screenshot({ path: join(screenshotDir, "conditional-ruler-relationship-1280x720.png"), fullPage: true });

    await page.locator("#character-source-select").selectOption("troop:0");
    await page.locator("#character-target-search").fill("trp_npc1");
    const playerTarget = page.locator(".character-pair-grid .relationship-grid-row").filter({ has: page.locator("code").filter({ hasText: /^trp_npc1$/ }) });
    await playerTarget.waitFor(); await playerTarget.locator(".relationship-character-select").click();
    assert.match(await page.locator(".character-pair-edit").innerText(), /player uses the existing player base-relation action/i);
    assert.equal(await page.locator("[data-character-pair-control][data-operation='normalizePair']").isDisabled(), true);
    await page.locator("[data-model='characterPairDraft']").fill("19");
    await page.getByRole("button", { name: "Preview value" }).last().click();
    assert.match(await page.locator(".character-pair-edit .character-pair-action-preview").innerText(), /troops\.194\.slots\.22/);
  } finally {
    await browser.close();
    await unlink(syntheticPath).catch(() => {});
  }
});
