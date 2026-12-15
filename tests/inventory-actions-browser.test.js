import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir } from "node:fs/promises";
import { REQUIRED_MODULE_FILES, decodeModuleText, parseModule } from "../src/js/module.js";
import { parseSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const nativeDir = resolve("tests/fixtures/native_sav_and_module");
const savePath = join(nativeDir, "sg00.sav");
const bigDiffDir = resolve("big-diff-module");
const bigDiffSave = resolve("tests/fixtures/sg00-big-diff-module.sav");
const screenshots = resolve("test-results/screenshots/wp-02.5");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function loadFixture(page, moduleDir = nativeDir, selectedSave = savePath) {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(moduleDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(files);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(selectedSave);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
}

test("Inventory UI searches catalog, previews and applies transfers, supports Undo and exports a reparsable file", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshots, { recursive: true });
  const pageErrors = [], consoleErrors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadFixture(page);
    await page.getByRole("button", { name: "Inventory & Equipment" }).click();
    await page.getByRole("heading", { name: "Item Catalog" }).waitFor();
    const rowForSlot = (slot) => page.locator(".inventory-row").filter({ has: page.locator(".inventory-slot-index").getByText(`Slot ${slot}`, { exact: true }) });
    assert.match(await page.locator(".inventory-heading").innerText(), /2 occupied records/);
    await page.screenshot({ path: join(screenshots, "equipment-light-1280x720.png"), fullPage: true });
    await page.screenshot({ path: join(screenshots, "inventory-catalog-light-1280x720.png"), fullPage: true });
    assert.equal(await page.locator("[data-inventory-action]").first().isDisabled(), false, await page.locator(".inventory-write-status").innerText());

    const category = page.locator(".catalog-controls select").first();
    await category.selectOption("bows");
    await page.locator(".catalog-row").first().waitFor();
    assert.ok(await page.locator(".catalog-row").count() > 0);
    await page.locator(".catalog-controls input").fill("hunting_bow");
    await page.locator(".catalog-row").filter({ hasText: "itm_hunting_bow" }).click();
    await page.locator(".catalog-detail").getByText(/Allowed modifiers/).waitFor();
    await page.locator(".player-management").evaluate((element) => { element.scrollTop = 430; });
    await page.waitForTimeout(100);
    await page.screenshot({ path: join(screenshots, "item-catalog-details-light.png"), fullPage: true });
    await page.locator(".catalog-controls input").fill("");
    await category.selectOption("all");
    await page.locator("#player-inventory-search").fill("");

    await rowForSlot(7).getByRole("button", { name: "Select" }).click();
    await page.getByLabel("Destination serialized slot").fill("8");
    await page.screenshot({ path: join(screenshots, "modifier-selection-light.png"), fullPage: true });
    await page.getByRole("button", { name: "Move", exact: true }).click();
    await page.getByText(/destination must be an empty serialized slot/i).waitFor();
    await page.screenshot({ path: join(screenshots, "inventory-action-failure-light.png"), fullPage: true });
    await page.getByLabel("Destination serialized slot").fill("9");
    await page.getByRole("button", { name: "Move", exact: true }).click();
    await page.getByText("Preview — no save data changed").waitFor();
    assert.match(await page.locator(".inventory-action-preview").innerText(), /Smoked Fish/);
    await page.locator(".inventory-action-preview").screenshot({ path: join(screenshots, "inventory-transfer-preview-light.png") });
    await page.getByRole("button", { name: "Cancel" }).click();
    assert.match(await rowForSlot(7).innerText(), /Smoked Fish/);

    await page.getByRole("button", { name: "Move", exact: true }).click();
    await page.getByRole("button", { name: "Apply" }).click();
    await rowForSlot(9).getByText(/Smoked Fish/).waitFor();
    await page.locator(".show-empty-toggle input").check();
    assert.match(await rowForSlot(7).innerText(), /Empty slot/);
    await page.locator("#undo-action").click();
    await rowForSlot(7).getByText(/Smoked Fish/).waitFor();
    await page.locator("#redo-action").click();
    await rowForSlot(9).getByText(/Smoked Fish/).waitFor();

    const downloadPromise = page.waitForEvent("download", { timeout: 20000 });
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    const exported = new Uint8Array(await readFile(await download.path()));
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, decodeModuleText(name, await readFile(join(nativeDir, name)))]));
    const parsedModule = parseModule(new Map(moduleFiles)).module;
    const reparsed = parseSavedGame(exported, parsedModule).game;
    assert.equal(reparsed.troops[0].inventory.inventory_items[7].item_kind_id, -1);
    assert.equal(parsedModule.entities.item_kinds[reparsed.troops[0].inventory.inventory_items[9].item_kind_id].id, "itm_smoked_fish");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#theme-setting").selectOption("dark");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.screenshot({ path: join(screenshots, "inventory-dark-1280x720.png"), fullPage: true });
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.screenshot({ path: join(screenshots, "inventory-dark-1024x768.png"), fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1024);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.screenshot({ path: join(screenshots, "inventory-dark-1920x1080.png"), fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1920);

    await page.close();
    const mismatch = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    mismatch.setDefaultTimeout(15000);
    mismatch.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    mismatch.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await mismatch.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadFixture(mismatch, bigDiffDir, bigDiffSave);
    await mismatch.getByRole("button", { name: "Inventory & Equipment" }).click();
    await mismatch.getByRole("heading", { name: "Inventory unavailable" }).waitFor();
    await mismatch.screenshot({ path: join(screenshots, "profile-disabled-light-1280x720.png"), fullPage: true });
    assert.equal(await mismatch.locator("[data-inventory-action]").count(), 7);
    assert.ok(await mismatch.locator("[data-inventory-action]").evaluateAll((buttons) => buttons.every((button) => button.disabled)), "mismatched profile disables Native action controls");
    await mismatch.locator("#add-item").click();
    const modIds = (await readFile(join(bigDiffDir, "item_kinds1.txt"), "utf8")).split(/\r?\n/).map(line => line.trim().split(/\s+/)[0]).filter(token => token.startsWith("itm_"));
    const displayed = [];
    const modal = mismatch.locator("#add-item-dialog[open]");
    await modal.waitFor();
    do {
      displayed.push(...await modal.locator("select[name=item] option").evaluateAll(nodes => nodes.map(o => o.textContent.split(" · ")[2])));
      if (await modal.locator("[data-next]").isDisabled()) break;
      await modal.locator("[data-next]").click();
    } while (displayed.length <= modIds.length);
    assert.deepEqual(displayed, modIds);
    const search = modal.locator("input[name=search]");
    await search.fill(modIds[1]);
    await modal.locator("select[name=item]").selectOption("1");
    assert.ok(await modal.locator("button[type=submit]").isDisabled());
    await modal.locator("input[name=verified]").check();
    await search.fill("itm_white_gambeson1");
    await modal.locator("select[name=item]").selectOption("292");
    await modal.locator("input[name=count]").fill("2");
    assert.equal(await modal.locator("select[name=slot]").inputValue(), "12");
    await modal.locator("button[type=submit]").click();
    const review = mismatch.locator(".inventory-action-preview");
    await review.waitFor();
    assert.match(await review.innerText(), /itm_white_gambeson1/);
    await review.locator("[data-on-click=inventoryApplyPreview]").click();
    await mismatch.locator("#undo-action").click();
    await mismatch.locator("#redo-action").click();
    const pending = mismatch.waitForEvent("download", { timeout: 45000 });
    await mismatch.locator("#export-save").click();
    const copy = new Uint8Array(await readFile(await (await pending).path()));
    await mismatch.locator("[data-on-click=playerArmy]").click();
    await mismatch.locator("[data-on-click=browseSoldiers]").click();
    const soldiers = mismatch.locator("#roster-dialog");
    await soldiers.locator("[data-next]").click();
    assert.match(await soldiers.locator("small").innerText(), /^81–/);
    assert.ok(await soldiers.locator("[type=submit]").isDisabled());
    await soldiers.locator("[data-close]").click();
    await mismatch.close();
    const files = new Map();
    for (const name of REQUIRED_MODULE_FILES) files.set(name, decodeModuleText(name, await readFile(join(bigDiffDir,name))));
    const bag = parseSavedGame(copy,parseModule(files).module).game.troops[0].inventory.inventory_items;
    assert.deepEqual(bag.slice(12,14).map(row => row.item_kind_id),[292,292]);
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
  } finally { await browser.close(); }
});

test("Add item covers every Native ID and previews two empty slots before applying", async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 860, height: 650 } });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await loadFixture(page);
    await page.getByRole("button", { name: "Inventory & Equipment" }).click();
    await page.locator("#add-item").click();
    await page.locator("#add-item-dialog[open]").waitFor({ timeout: 2500 });
    const dialog = page.locator("#add-item-dialog");
    const ids = [];
    do {
      ids.push(...await dialog.locator("select[name=item] option").evaluateAll(nodes => nodes.map(o => o.textContent.split(" · ")[2])));
      if (await dialog.locator("[data-next]").isDisabled()) break;
      await dialog.locator("[data-next]").click();
    } while (ids.length < 1000);
    const files = new Map();
    for (const name of REQUIRED_MODULE_FILES) files.set(name, decodeModuleText(name, await readFile(join(nativeDir, name))));
    const nativeModule = parseModule(files).module;
    assert.deepEqual(ids, nativeModule.entities.item_kinds.map(row => row.id));
    await dialog.locator("input[name=search]").fill("itm_bread");
    await dialog.locator("[name=count]").fill("29");
    assert.equal(await dialog.locator("button[type=submit]").isDisabled(), true);
    await dialog.locator("[name=count]").fill("2");
    await dialog.locator("[name=slot]").selectOption("9");
    await dialog.locator("button[type=submit]").click();
    const preview = page.locator(".inventory-action-preview");
    await preview.waitFor();
    assert.match(await preview.innerText(), /#9/);
    assert.match(await preview.innerText(), /#0/);
    assert.equal(await page.locator("#undo-action").isDisabled(), true);
    await preview.locator("[data-on-click=inventoryApplyPreview]").click();
    await page.locator(".inventory-heading").getByText(/4 occupied records/).waitFor();
    await page.locator("#undo-action").click();
    await page.locator(".inventory-heading").getByText(/2 occupied records/).waitFor();
    await page.locator("#redo-action").click();
    await page.locator(".inventory-heading").getByText(/4 occupied records/).waitFor();
    const download = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const checked = verifySaveRoundTrip(await readFile(await (await download).path()), nativeModule);
    assert.equal(checked.equal, true);
    for (const slot of [0, 9]) assert.equal(checked.parsed.game.troops[0].inventory.inventory_items[slot].item_kind_id, 121);
  } finally { await browser.close(); }
});

test("Army dialog adds ten militia and promotes four to the selected branch offline", async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ offline: true, acceptDownloads: true });
    page.setDefaultTimeout(20000);
    page.on("pageerror", error => console.error(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await loadFixture(page);
    await page.locator("[data-on-click=playerArmy]").click();
    await page.locator("[data-on-click=addSoldiers]").click();
    const dialog = page.locator("#roster-dialog");
    await dialog.locator("[data-next]").click();
    assert.match(await dialog.locator("small").innerText(), /^81–/);
    await dialog.locator("[name=search]").fill("swadian_militia");
    assert.ok(await dialog.locator("[data-prev]").isDisabled());
    await dialog.locator("[name=level]").selectOption("9");
    await dialog.locator("[name=faction]").selectOption("15");
    await dialog.locator("[name=amount]").fill("10");
    assert.match(await dialog.locator("output").innerText(), /0 → 10/);
    await dialog.locator("[type=submit]").click();
    await page.locator("[data-on-click=promoteSoldiers]").click();
    await dialog.locator("[name=target]").selectOption("40");
    await dialog.locator("[name=amount]").fill("4");
    assert.match(await dialog.locator("output").innerText(), /10 → 6/);
    await dialog.locator("[type=submit]").click();
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();
    const download = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const bytes = await readFile(await (await download).path());
    const files = new Map();
    for (const name of REQUIRED_MODULE_FILES) files.set(name, decodeModuleText(name, await readFile(join(nativeDir, name))));
    const checked = verifySaveRoundTrip(bytes, parseModule(files).module);
    assert.equal(checked.equal, true);
    assert.deepEqual(checked.parsed.game.parties.items[0].stacks.map(s => [s.troop_id,s.num_troops]), [[0,1],[36,6],[40,4]]);
  } finally { await browser.close(); }
});
