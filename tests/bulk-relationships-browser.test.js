import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir, unlink } from "node:fs/promises";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const screenshotDir = resolve("test-results/screenshots/wp-03.6");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };
async function openNative(page, moduleDir = fixtureDir, savePath = join(fixtureDir, "sg00.sav")) {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(moduleDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(files);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(savePath);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
}

test("bulk relationship UI previews and commits player, faction and settlement edits in one undo step each", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await openNative(page);
    await page.getByRole("button", { name: "Relationships", exact: true }).click();

    const playerChecks = page.locator('.bulk-row-toggle[data-bulk-kind="player"]');
    assert.ok(await playerChecks.count() >= 2);
    const playerToolbar = page.locator('.bulk-toolbar[data-bulk-kind="player"]');
    assert.equal(await playerToolbar.locator('[data-model="bulkOperation"] option[value="normalize"]').isDisabled(), true, "pair normalization is not offered for player base relations");
    await playerToolbar.getByRole("button", { name: "Select visible rows" }).click();
    const visibleSelectionCount = Number(await playerToolbar.locator(".bulk-selection-count strong").innerText());
    assert.ok(visibleSelectionCount > 0, "visible rows selection should select only rendered viewport rows");
    await playerToolbar.getByRole("button", { name: "Clear" }).click();
    await playerToolbar.getByRole("button", { name: "Select all filtered results" }).click();
    const filteredSelectionCount = Number(await playerToolbar.locator(".bulk-selection-count strong").innerText());
    assert.equal(filteredSelectionCount, await page.locator(".relationship-grid-body .bulk-row-toggle[data-bulk-kind=player]").count());
    await playerToolbar.getByRole("button", { name: "Clear" }).click();
    await playerChecks.nth(0).click();
    await playerChecks.nth(1).click();
    await playerToolbar.locator('[data-model="bulkOperation"]').selectOption("set");
    await playerToolbar.locator('[data-model="bulkValue"]').fill("25");
    await playerToolbar.getByRole("button", { name: "Preview bulk action" }).click();
    await page.locator(".bulk-action-review").waitFor({ state: "visible" });
    assert.equal(await page.locator(".bulk-review-counts").innerText().then((text) => /2 selected/.test(text)), true);
    await page.locator(".bulk-action-review").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshotDir, "player-bulk-preview-1280x720.png") });
    await page.locator(".bulk-action-review").getByRole("button", { name: "Cancel" }).click();
    await playerToolbar.locator('[data-model="bulkValue"]').fill("26");
    await playerToolbar.getByRole("button", { name: "Preview bulk action" }).click();
    assert.equal(await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).isEnabled(), true, await page.locator(".bulk-action-review").innerText());
    await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).click();
    await page.locator("#bulk-action-status").getByText(/Applied 2 target\(s\).*one undoable edit/).waitFor();
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();

    await page.getByRole("button", { name: "Factions", exact: true }).click();
    const factionToolbar = page.locator('.bulk-toolbar[data-bulk-kind="faction"]');
    const factionChecks = page.locator('.bulk-row-toggle[data-bulk-kind="faction"]');
    await factionChecks.nth(1).click();
    await factionChecks.nth(2).click();
    await factionToolbar.locator('[data-model="bulkValue"]').fill("0.25");
    await factionToolbar.getByRole("button", { name: "Preview bulk action" }).click();
    await page.locator(".bulk-action-review").waitFor({ state: "visible" });
    assert.match(await page.locator(".bulk-action-review").innerText(), /Float32 faction values/);
    await page.locator(".bulk-action-review").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshotDir, "faction-bulk-preview-1280x720.png") });
    assert.equal(await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).isEnabled(), true, await page.locator(".bulk-action-review").innerText());
    await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).click();
    await page.locator("#bulk-action-status").getByText(/Applied 2 target\(s\).*one undoable edit/).waitFor();
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();

    await page.getByRole("button", { name: "Settlements", exact: true }).click();
    await page.locator("#relationship-settlement-type").selectOption("village");
    const settlementToolbar = page.locator('.bulk-toolbar[data-bulk-kind="settlement"]');
    const settlementChecks = page.locator('.bulk-row-toggle[data-bulk-kind="settlement"]');
    assert.ok(await settlementChecks.count() >= 2);
    await settlementChecks.nth(0).click();
    await settlementChecks.nth(1).click();
    await settlementToolbar.locator('[data-model="bulkValue"]').fill("18");
    await settlementToolbar.getByRole("button", { name: "Preview bulk action" }).click();
    await page.locator(".bulk-action-review").waitFor({ state: "visible" });
    assert.match(await page.locator(".bulk-action-review").innerText(), /center relation/);
    await page.locator(".bulk-action-review").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshotDir, "settlement-bulk-preview-1280x720.png") });
    assert.equal(await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).isEnabled(), true, await page.locator(".bulk-action-review").innerText());
    await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).click();
    await page.locator("#bulk-action-status").getByText(/Applied 2 target\(s\).*one undoable edit/).waitFor();
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();

    const exportPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await exportPromise;
    const exportPath = join(screenshotDir, `bulk-export-${process.pid}.sav`);
    await download.saveAs(exportPath);
    const bytes = new Uint8Array(await readFile(exportPath));
    await unlink(exportPath);
    const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
    const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, texts[index]]))).module;
    assert.equal(verifySaveRoundTrip(bytes, module).equal, true);
    parseSavedGame(bytes, module);
    await page.locator(".relationships-screen").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshotDir, "bulk-relationships-light-1280x720.png") });
    for (const width of [1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: width === 1024 ? 768 : width === 1280 ? 720 : 1080 });
      const metrics = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
      assert.equal(metrics.document, metrics.viewport, `no horizontal overflow at ${width}px`);
    }
    assert.deepEqual(pageErrors, []);
    await page.close();
  } finally { await browser.close(); }
});

test("character management can select multiple pair targets and incompatible profiles keep bulk writing disabled", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await openNative(page);
    await page.getByRole("button", { name: "All Characters", exact: true }).click();
    await page.locator(".character-management-screen .relationship-tabs button[data-management-tab=relationships]").click();
    const nativeTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
    const nativeModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, nativeTexts[index]]))).module;
    const npc1Index = nativeModule.entities.troops.find(({ id }) => id === "trp_npc1").index;
    await page.locator("#character-source-select").selectOption(`troop:${npc1Index}`);
    const candidates = page.locator(".character-pair-grid .relationship-grid-row");
    const availableIds = await candidates.evaluateAll((rows) => rows.filter((row) => [...row.querySelectorAll(".resolution-pill")].some((pill) => pill.textContent.trim() === "Available")).map((row) => row.querySelector(".bulk-row-toggle")?.dataset.rowId).filter(Boolean));
    assert.ok(availableIds.length >= 2, `expected two exact Available rows; got ${availableIds.length}`);
    await page.locator(`.bulk-row-toggle[data-bulk-kind="character"][data-row-id="${availableIds[0]}"]`).click();
    await page.locator(`.bulk-row-toggle[data-bulk-kind="character"][data-row-id="${availableIds[1]}"]`).click();
    const toolbar = page.locator('.bulk-toolbar[data-bulk-kind="character"]');
    await toolbar.locator('[data-model="bulkValue"]').fill("23");
    await toolbar.getByRole("button", { name: "Preview bulk action" }).click();
    await page.locator(".bulk-action-review").waitFor({ state: "visible" });
    await page.locator(".bulk-action-review").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshotDir, "character-pair-bulk-preview-1280x720.png") });
    assert.equal(await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).isEnabled(), true, await page.locator(".bulk-action-review").innerText());
    await page.locator(".bulk-action-review").getByRole("button", { name: "Apply all changes" }).click();
    await page.locator("#bulk-action-status").getByText(/Applied 2 target\(s\).*one undoable edit/).waitFor();
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();

    await page.close();
    const mismatchPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await mismatchPage.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await openNative(mismatchPage, resolve("big-diff-module"), resolve("tests/fixtures/sg00-big-diff-module.sav"));
    await mismatchPage.getByRole("button", { name: "Relationships", exact: true }).click();
    await mismatchPage.locator(".relationship-compatibility-badge").getByText("MISMATCH", { exact: true }).waitFor();
    const playerBulk = mismatchPage.locator('.bulk-toolbar[data-bulk-kind="player"] [data-bulk-control]');
    assert.ok(await playerBulk.evaluateAll((controls) => controls.every((control) => control.disabled)));
    await mismatchPage.locator(".relationships-screen").scrollIntoViewIfNeeded();
    await mismatchPage.screenshot({ path: join(screenshotDir, "bulk-mismatch-disabled-1280x720.png") });
    await mismatchPage.close();
  } finally { await browser.close(); }
});
