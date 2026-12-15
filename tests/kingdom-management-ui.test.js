import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, mkdir } from "node:fs/promises";
import { REQUIRED_MODULE_FILES } from "../src/js/module.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const screenshotDir = resolve("test-results/screenshots/wp-04.2");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function openNative(page, save = join(fixtureDir, "sg00.sav")) {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(fixtureDir, name)) })));
  await page.locator("#module-files-manual").setInputFiles(files);
  await page.locator(".statusbar").getByText(/Module ready/).waitFor();
  await page.locator("#save-file").setInputFiles(save);
  await page.locator("#add-save-entry").click();
  await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
}

async function kingdomView(page, label) {
  const section = { "All Kingdoms": "all", Nobility: "nobility", Territories: "territories", "Properties & Settlements": "properties", Diplomacy: "diplomacy" }[label];
  await page.locator(`button[data-kingdom-section="${section}"]`).first().click();
  await page.locator(".kingdom-management").waitFor({ state: "visible" });
}

test("Kingdom management is read-only, resolver-backed, navigable and safe on incompatible profiles", async () => {
  const browser = await chromium.launch(launchOptions);
  await mkdir(screenshotDir, { recursive: true });
  const pageErrors = [], consoleErrors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(30000);
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await openNative(page);
    await kingdomView(page, "All Kingdoms");
    await page.locator(".kingdom-table .relationship-grid-row").first().waitFor();
    assert.equal(await page.locator(".kingdom-table .relationship-grid-row").count(), 7, await page.locator(".kingdom-table").innerText());
    assert.equal(await page.locator("#undo-action").isDisabled(), true, "opening and querying kingdom views must not create an edit history entry");
    await page.locator(".kingdom-filter-bar input[type=search]").fill("Kingdom of Nords");
    assert.equal(await page.locator(".kingdom-table .relationship-grid-row").count(), 1);
    await page.locator(".kingdom-filter-bar input[type=search]").fill("");
    await page.locator('[data-model="kingdomStateFilter"]').selectOption("inactive");
    assert.equal(await page.locator(".kingdom-table .relationship-grid-row").count(), 1);
    await page.locator('[data-model="kingdomStateFilter"]').selectOption("all");
    assert.match(await page.locator(".kingdom-management").innerText(), /PARTIAL_MATCH/i);
    assert.match(await page.locator(".kingdom-management").innerText(), /Unknown confirmed counts/i);
    await page.screenshot({ path: join(screenshotDir, "all-kingdoms-light.png") });
    await page.screenshot({ path: join(screenshotDir, "kingdom-overview.png") });
    await page.locator(".kingdom-table .relationship-grid-row").filter({ hasText: "fac_player_supporters_faction" }).waitFor();
    const inactiveSupporter = page.locator(".kingdom-table .relationship-grid-row").filter({ hasText: "fac_player_supporters_faction" });
    assert.match(await inactiveSupporter.innerText(), /inactive/i);
    await inactiveSupporter.locator(".relationship-character-select").click();
    await page.screenshot({ path: join(screenshotDir, "inactive-kingdom.png") });
    await page.locator(".kingdom-detail-panel:visible").screenshot({ path: join(screenshotDir, "player-political-unknown.png") });
    await page.locator(".kingdom-table .relationship-grid-row").filter({ hasText: "fac_kingdom_1" }).locator(".relationship-character-select").click();
    await page.locator(".kingdom-detail-tabs").getByRole("button", { name: "Nobles" }).click();
    await page.locator(".kingdom-detail-panel:visible .relationship-grid-row").first().waitFor();
    assert.match(await page.locator(".kingdom-detail-panel:visible").innerText(), /Candidate/i);
    await page.screenshot({ path: join(screenshotDir, "kingdom-overview-and-nobles.png") });

    await kingdomView(page, "Nobility");
    await page.locator(".kingdom-nobility-table .relationship-grid-row").first().waitFor();
    assert.ok(await page.locator(".kingdom-nobility-table .relationship-grid-row").count() > 50);
    assert.equal(await page.locator(".kingdom-nobility-table .relationship-grid-row").filter({ hasText: /system troop|regular soldier/i }).count(), 0);
    assert.match(await page.locator(".kingdom-management").innerText(), /Save faction candidate/i);
    await page.locator(".kingdom-nobility-table .relationship-grid-row").first().locator(".relationship-character-select").click();
    const nobilityView = page.locator('.kingdom-view[data-show="kingdomNobilityActive"]');
    await nobilityView.locator(".kingdom-filter-menu summary").click();
    assert.ok(await nobilityView.locator(".kingdom-filter-options button[data-kingdom-id]").count() >= 6);
    await nobilityView.locator(".kingdom-filter-options button").first().click();
    await page.locator(".kingdom-nobility-table .relationship-grid-row").first().waitFor();
    await page.screenshot({ path: join(screenshotDir, "nobility-membership-candidate.png") });
    await page.screenshot({ path: join(screenshotDir, "ruler-relationship-details.png") });
    const nobleManagement = page.locator('.kingdom-view[data-show="kingdomNobilityActive"] .kingdom-link-row').getByRole("button", { name: "Open Character Management" });
    await nobleManagement.click();
    await page.locator(".workspace").evaluate((el) => el.classList.contains("player-mode")).then((value) => assert.equal(value, true));
    await kingdomView(page, "Territories");
    await page.locator('.kingdom-view[data-show="kingdomTerritoriesActive"] .kingdom-territory-table .relationship-grid-row').first().waitFor();
    assert.ok(await page.locator('.kingdom-view[data-show="kingdomTerritoriesActive"] .kingdom-territory-table .relationship-grid-row').count() > 100);
    await page.screenshot({ path: join(screenshotDir, "territories.png") });
    await kingdomView(page, "Properties & Settlements");
    assert.equal(await page.locator('[data-model="kingdomTerritoryOwnerFilter"]').inputValue(), "player");
    assert.match(await page.locator(".kingdom-screen-heading h1").innerText(), /Properties & Settlements/);
    assert.match(await page.locator('.kingdom-view[data-show="kingdomTerritoriesActive"] .relationship-summary-heading').innerText(), /saved owner-link candidate/i);
    await kingdomView(page, "Diplomacy");
    assert.match(await page.locator(".kingdom-management").innerText(), /Raw Float32 values are unscaled/i);
    await page.locator('[data-show="kingdomDiplomacyActive"] [data-on-click=inspectWar]').first().click();
    assert.match(await page.locator("#war-dialog").innerText(), /Truce.*Provocation/s);
    assert.match(await page.locator("#war-dialog").innerText(), /unchanged/);
    await page.keyboard.press("Escape");
    await page.screenshot({ path: join(screenshotDir, "diplomacy.png") });
    await page.locator(".kingdom-management").evaluate((el) => el.closest("body").classList.add("dark"));
    await kingdomView(page, "All Kingdoms");
    await page.screenshot({ path: join(screenshotDir, "all-kingdoms-dark.png") });
    await page.setViewportSize({ width: 1024, height: 768 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: join(screenshotDir, "kingdom-1024x768.png") });
    await page.setViewportSize({ width: 1920, height: 1080 });
    assert.equal(await page.locator(".kingdom-screen-heading h1").isVisible(), true);
    await page.screenshot({ path: join(screenshotDir, "kingdom-1920x1080.png") });

    const fallbackPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    fallbackPage.setDefaultTimeout(20000);
    fallbackPage.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    fallbackPage.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    await fallbackPage.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    await openNative(fallbackPage, resolve("tests/fixtures/sg00-big-diff-module.sav"));
    await kingdomView(fallbackPage, "All Kingdoms");
    assert.match(await fallbackPage.locator(".kingdom-management").innerText(), /unavailable/i);
    assert.equal(await fallbackPage.locator(".kingdom-management .relationship-unavailable").isVisible(), true);
    assert.equal(await fallbackPage.locator(".kingdom-management .relationship-unavailable").getByRole("button", { name: "Open raw data" }).isVisible(), true);
    assert.equal(await fallbackPage.locator(".kingdom-table .relationship-grid-row").count(), 0);
    await fallbackPage.screenshot({ path: join(screenshotDir, "unavailable-profile.png") });
    assert.equal(pageErrors.length, 0, pageErrors.join("\n"));
    assert.equal(consoleErrors.length, 0, consoleErrors.join("\n"));
  } finally { await browser.close(); }
});
