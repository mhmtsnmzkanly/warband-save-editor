import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir, unlink } from "node:fs/promises";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const screenshotDir = resolve("test-results/screenshots/wp-03.5");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };
async function loadModuleAndSave(page, moduleDir = fixtureDir, savePath = join(fixtureDir, "sg00.sav")) {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(moduleDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(files);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(savePath);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
  await page.getByRole("button", { name: "Relationships", exact: true }).click();
  await page.getByRole("heading", { name: "Player Relationships" }).waitFor();
}
async function noOverflow(page, width, height) {
  assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth })), { width, height, scrollWidth: width });
}

test("Faction and settlement relation controls preview, apply, undo/redo and export from Native relationships UI", async () => {
  const browser = await chromium.launch(launchOptions), errors = [];
  await mkdir(screenshotDir, { recursive: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(page);

    await page.getByRole("button", { name: "Factions", exact: true }).click();
    await page.locator(".faction-data-grid .relationship-grid-row").first().locator(".relationship-character-select").click();
    await page.locator(".faction-direct-edit").waitFor();
    await page.locator(".faction-pair-readout").waitFor({ state: "visible" });
    assert.match(await page.locator(".faction-pair-readout").innerText(), /SYMMETRIC[\s\S]*Stored forward[\s\S]*Stored reverse/);
    await page.locator(".faction-direct-edit select").nth(0).selectOption("1");
    await page.locator(".faction-direct-edit select").nth(1).selectOption("2");
    await page.locator(".faction-direct-edit input").fill("0.123456789");
    const setFaction = page.locator(".faction-direct-edit button[type=submit]");
    await setFaction.waitFor();
    assert.equal(await setFaction.isEnabled(), true);
    await setFaction.click();
    await page.locator(".faction-action-preview").waitFor({ state: "visible" });
    await page.screenshot({ path: join(screenshotDir, "faction-pair-preview-light-1280x720.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancel", exact: true }).last().click();
    assert.equal(await page.locator(".faction-action-preview").isVisible(), false);
    await setFaction.click();
    await page.getByRole("button", { name: "Apply edit", exact: true }).last().click();
    await page.waitForTimeout(250);
    assert.match(await page.evaluate(() => document.querySelector(".faction-action-message")?.textContent ?? `missing editor; paragraphs=${[...document.querySelectorAll(".faction-direct-edit p")].map((p) => p.outerHTML).join(" | ")}; raw=${document.querySelector(".faction-layout aside")?.getAttribute("data-show")}`), /Updated both stored faction relation entries/);
    await page.screenshot({ path: join(screenshotDir, "faction-details-light-1280x720.png"), fullPage: true });
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();
    await page.locator("body").evaluate((node) => node.classList.add("dark"));
    await page.screenshot({ path: join(screenshotDir, "faction-details-dark-1280x720.png"), fullPage: true });
    await page.locator("body").evaluate((node) => node.classList.remove("dark"));
    await page.locator(".faction-direct-edit select").nth(0).selectOption("13");
    await page.locator(".faction-direct-edit select").nth(1).selectOption("1");
    await page.locator(".faction-direct-edit input").fill("0.3333");
    await setFaction.click();
    await page.locator(".faction-action-preview").waitFor({ state: "visible" });
    await page.screenshot({ path: join(screenshotDir, "player-faction-record-limits-1280x720.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancel", exact: true }).last().click();

    await page.getByRole("button", { name: "Settlements", exact: true }).click();
    await page.locator("#relationship-settlement-type").selectOption("village");
    const selectedVillageSymbol = (await page.locator(".settlement-data-grid .relationship-grid-row").first().locator("code").textContent()).trim();
    await page.locator(".settlement-data-grid .relationship-grid-row").first().locator(".relationship-character-select").click();
    await page.locator(".settlement-direct-edit").waitFor();
    const setSettlement = page.locator(".settlement-direct-edit button[type=submit]");
    assert.equal(await setSettlement.isEnabled(), true);
    await page.locator(".settlement-direct-edit input").fill("17");
    await setSettlement.click();
    await page.locator(".settlement-action-preview").waitFor({ state: "visible" });
    await page.screenshot({ path: join(screenshotDir, "settlement-preview-light-1280x720.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancel", exact: true }).last().click();
    await page.locator(".settlement-direct-edit button[data-operation=addBase]").click();
    await page.getByRole("button", { name: "Apply edit", exact: true }).last().click();
    await page.waitForTimeout(250);
    assert.match(await page.evaluate(() => [...document.querySelectorAll(".settlement-direct-edit p")].map((p) => p.textContent).join(" ")), /Updated the settlement relation/);
    await page.screenshot({ path: join(screenshotDir, "settlement-details-light-1280x720.png"), fullPage: true });
    await page.locator("body").evaluate((node) => node.classList.add("dark"));
    await page.screenshot({ path: join(screenshotDir, "settlement-details-dark-1280x720.png"), fullPage: true });
    await page.locator("body").evaluate((node) => node.classList.remove("dark"));
    await page.locator("#undo-action").click();
    await page.locator("#redo-action").click();

    await page.locator("#relationship-settlement-type").selectOption("castle");
    await page.locator(".settlement-data-grid .relationship-grid-row").first().locator(".relationship-character-select").click();
    assert.equal(await setSettlement.isEnabled(), false);
    assert.match(await page.locator("[data-settlement-write-reason]").textContent(), /Castle relation writing is disabled/);
    await page.screenshot({ path: join(screenshotDir, "settlement-castle-disabled-1280x720.png"), fullPage: true });

    for (const [width, height] of [[1024, 768], [1280, 720], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await noOverflow(page, width, height);
      await page.screenshot({ path: join(screenshotDir, `settlement-castle-${width}x${height}.png`), fullPage: true });
    }

    const exportPath = join(screenshotDir, `faction-settlement-export-${process.pid}.sav`);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    await download.saveAs(exportPath);
    const bytes = new Uint8Array(await readFile(exportPath));
    await unlink(exportPath);
    const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
    const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, texts[i]]))).module;
    assert.equal(verifySaveRoundTrip(bytes, module).equal, true);
    const parsed = parseSavedGame(bytes, module).game;
    assert.equal(parsed.factions[1].relations[2].value, Math.fround(0.123456789));
    assert.equal(parsed.factions[2].relations[1].value, Math.fround(0.123456789));
    const villageIndex = module.entities.parties.find((row) => row.id === selectedVillageSymbol).index;
    const original = parseSavedGame(await readFile(join(fixtureDir, "sg00.sav")), module).game;
    assert.equal(parsed.parties.items[villageIndex].slots[26], original.parties.items[villageIndex].slots[26] + 5n);
    assert.ok(errors.length === 0, errors.join("\n"));
    await page.close();
  } finally { await browser.close(); }
});

test("Big Diff faction and settlement relationship actions stay unavailable", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await loadModuleAndSave(page, resolve("big-diff-module"), resolve("tests/fixtures/sg00-big-diff-module.sav"));
    await page.locator(".relationship-compatibility-badge").getByText("MISMATCH", { exact: true }).waitFor();
    await page.screenshot({ path: join(screenshotDir, "profile-mismatch-1280x720.png"), fullPage: true });
    assert.equal(await page.locator("[data-faction-write-control]:enabled").count(), 0);
    assert.equal(await page.locator("[data-settlement-write-control]:enabled").count(), 0);
    await page.close();
  } finally { await browser.close(); }
});
