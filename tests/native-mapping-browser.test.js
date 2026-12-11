import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { readFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const moduleDir = resolve("tests/fixtures/native_sav_and_module");
const savePath = resolve(moduleDir, "sg00.sav");
const hasNativeFixture = existsSync(savePath) && REQUIRED_MODULE_FILES.every((name) => existsSync(resolve(moduleDir, name)));
const outputPath = "/tmp/warbender-native-mapping-worker-export.sav";

test("Native player edits use EditorSession and browser worker export preserves unrelated bytes", { skip: !hasNativeFixture }, async () => {
  const launchOptions = {
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  };
  const originalBytes = new Uint8Array(await readFile(savePath));
  const originalDigest = await import("node:crypto").then(({ createHash }) => createHash("sha256").update(originalBytes).digest("hex"));
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(15000);
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const moduleFiles = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({
      name, mimeType: "text/plain", buffer: await readFile(resolve(moduleDir, name)),
    })));
    await page.locator("#module-files-manual").setInputFiles(moduleFiles);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(savePath);
    await page.getByRole("button", { name: "Add Save to Library" }).click();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.locator('[data-category-id="troops"]').click();
    await page.locator('.data-row[data-item-id="troops:0"]').click();

    const inventory = page.locator(".property-group").filter({ has: page.locator("summary", { hasText: /^inventory$/ }) });
    await inventory.locator("summary").click();
    const gold = page.locator('.property-fields input[aria-label="gold"]');
    await gold.waitFor();
    assert.equal(await gold.inputValue(), "280");
    await gold.fill("321"); await gold.press("Tab");
    await page.getByText("1 changed field(s)").waitFor();
    await page.locator("#undo-action").click();
    assert.equal(await gold.inputValue(), "280");
    await page.locator("#redo-action").click();
    assert.equal(await gold.inputValue(), "321");

    const attributes = page.locator(".property-group").filter({ has: page.locator("summary", { hasText: /^attributes$/ }) });
    await attributes.locator("summary").click();
    const strength = page.locator('.property-fields input[aria-label="strength"]');
    await strength.waitFor();
    assert.equal(await strength.inputValue(), "9");
    await strength.fill("12"); await strength.press("Tab");
    await page.getByText("2 changed field(s)").waitFor();

    const downloadPromise = page.waitForEvent("download", { timeout: 20000 });
    await page.locator("#export-save").click();
    const download = await downloadPromise;
    await download.saveAs(outputPath);
    const outputBytes = new Uint8Array(await readFile(outputPath));
    const moduleText = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(resolve(moduleDir, name)))));
    const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, moduleText[i]]))).module;
    const originalModel = parseSavedGame(originalBytes, module);
    const exportedModel = parseSavedGame(outputBytes, module);
    assert.equal(verifySaveRoundTrip(outputBytes, module).equal, true);
    assert.equal(exportedModel.game.troops[0].inventory.gold, 321);
    assert.equal(exportedModel.game.troops[0].attributes.strength, 12);
    assert.equal(exportedModel.game.troops[0].attributes.agility, originalModel.game.troops[0].attributes.agility);
    assert.equal(exportedModel.game.troops[0].inventory.experience, originalModel.game.troops[0].inventory.experience);

    const expectedPaths = new Set(["troops.0.inventory.gold", "troops.0.attributes.strength"]);
    for (let offset = 0; offset < originalBytes.length; offset += 1) {
      if (originalBytes[offset] === outputBytes[offset]) continue;
      const field = originalModel.context.fieldRanges
        .filter(({ start, end }) => offset >= start && offset < end)
        .sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
      assert.ok(field, `export changed unmapped byte ${offset}`);
      assert.ok(expectedPaths.has(field.path), `export changed byte ${offset} in unrelated field ${field.path}`);
    }
    assert.equal((await import("node:crypto")).createHash("sha256").update(await readFile(savePath)).digest("hex"), originalDigest);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await unlink(outputPath).catch(() => {});
  }
});
