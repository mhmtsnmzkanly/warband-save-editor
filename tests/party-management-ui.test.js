import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile } from "node:fs/promises";
import { REQUIRED_MODULE_FILES } from "../src/js/module.js";

const fixtureDir = resolve("tests/fixtures/native_sav_and_module");
const launchOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] };

test("Player Army view previews and applies an existing stack edit as one undoable change", async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(30000);
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.stack || error.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href, { waitUntil: "domcontentloaded" });
    const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => ({ name, mimeType: "text/plain", buffer: await readFile(join(fixtureDir, name)) })));
    await page.locator("#module-files-manual").setInputFiles(files);
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(join(fixtureDir, "sg00.sav"));
    await page.locator("#add-save-entry").click();
    await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
    await page.locator('nav[aria-label="Player management"] button[data-on-click="playerArmy"]').click();
    const screen = page.locator('.army-screen[data-show="playerSectionArmy"]');
    await screen.waitFor({ state: "visible" });
    await screen.locator(".relationship-grid-row").first().waitFor();
    assert.equal(await screen.locator(".player-screen-heading h1").innerText(), "LunaGPT6");
    assert.match(await screen.innerText(), /saved troop stacks/i);
    assert.equal(await screen.locator(".relationship-grid-row").count(), 1);
    assert.equal(await page.locator("#undo-action").isDisabled(), true);
    const count = screen.locator('form[data-stack-field="wounded"] input');
    const originalCount = Number(await count.inputValue());
    await count.fill(String(originalCount + 1));
    await screen.locator('form[data-stack-field="wounded"] button').click();
    await screen.getByText(/Review stack change/).waitFor();
    assert.match(await screen.locator(".preview-card").innerText(), new RegExp(`${originalCount} → ${originalCount + 1}`));
    await screen.getByRole("button", { name: "Apply change" }).click();
    assert.equal(await count.inputValue(), String(originalCount + 1));
    assert.equal(await page.locator("#undo-action").isDisabled(), false);
    await page.locator("#undo-action").click();
    assert.equal(await count.inputValue(), String(originalCount));
    await page.locator('nav[aria-label="Player management"] button[data-on-click="playerEnterprises"]').click();
    const enterprises = page.locator('.enterprise-screen[data-show="playerSectionEnterprises"]');
    await enterprises.waitFor({ state: "visible" });
    await enterprises.locator(".relationship-grid-row").first().waitFor();
    assert.match(await enterprises.innerText(), /candidate only/i);
    assert.match(await enterprises.innerText(), /not inferred/i);
    await page.locator('nav[aria-label="Player management"] button[data-on-click="playerQuests"]').click();
    const quests = page.locator('.quest-screen[data-show="playerSectionQuests"]');
    await quests.waitFor({ state: "visible" });
    await quests.locator(".relationship-grid-row").first().waitFor();
    assert.match(await quests.innerText(), /lifecycle state is unknown/i);
    assert.match(await quests.innerText(), /index-paired candidates/i);
    assert.equal(pageErrors.length, 0, pageErrors.join("\n"));
  } finally { await browser.close(); }
});
