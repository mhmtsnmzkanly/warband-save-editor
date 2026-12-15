import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { REQUIRED_MODULE_FILES } from "../src/js/module.js";

test("v2 Native migration survives interruption and failed writes, then shares one copy with a new save", async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const page = await browser.newPage({ offline: true });
    await page.goto(pathToFileURL(resolve("README.md")).href);
    const folder = resolve("tests/fixtures/native_sav_and_module");
    const files = {};
    for (const name of REQUIRED_MODULE_FILES) files[name] = await readFile(resolve(folder, name), "utf8");
    const source = await readFile("src/js/library.js", "utf8");
    await page.evaluate(async ({ source, files }) => {
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      window.lib = await import(url);
      URL.revokeObjectURL(url);
      window.files = files;
      const open = indexedDB.open("mb-warband-save-editor", 2);
      open.onupgradeneeded = () => {
        const saves = open.result.createObjectStore("saves", { keyPath: "id" });
        const assets = open.result.createObjectStore("save-assets", { keyPath: "id" });
        for (const id of ["a", "b"]) {
          saves.add({ id, moduleName: "Native " + id });
          assets.add({ id, moduleFiles: files, originalBytes: new Uint8Array([1]).buffer, modifiedBytes: new Uint8Array([2]).buffer });
        }
      };
      await new Promise((resolve, reject) => {
        open.onsuccess = () => { open.result.close(); resolve(); };
        open.onerror = () => reject(open.error);
      });
      window.rows = async store => {
        const db = await lib.openSaveLibrary();
        const request = db.transaction(store).objectStore(store).getAll();
        return new Promise((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      };
    }, { source, files });
    assert.deepEqual(await page.evaluate(async () => {
      await lib.migrateLegacyRecord("a");
      return (await rows("save-assets")).map(row => Boolean(row.moduleFiles));
    }), [false, true]);
    assert.equal(await page.evaluate(async () => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === "save-assets") return this.transaction.abort();
        return put.apply(this, args);
      };
      try { await lib.migrateLegacySaves(); return false; }
      catch { return true; }
      finally { IDBObjectStore.prototype.put = put; }
    }), true);
    assert.deepEqual(await page.evaluate(async () => [
      Boolean((await rows("save-assets"))[1].moduleFiles),
      Object.hasOwn((await rows("saves"))[1], "moduleId"),
    ]), [true, false]);
    assert.deepEqual(await page.evaluate(async () => {
      await lib.migrateLegacySaves();
      await lib.migrateLegacySaves();
      await lib.putSaveRecord({ id: "c", originalBytes: new Uint8Array([3]).buffer, moduleName: "Renamed", moduleFiles: files });
      return [(await rows("module-assets")).length, (await lib.listModules()).length,
        new Set((await lib.listSaveRecords()).map(row => row.moduleId)).size,
        (await rows("save-assets")).some(row => "moduleFiles" in row)];
    }), [1, 1, 1, false]);
    assert.deepEqual(await page.evaluate(async () => {
      await lib.deleteSaveRecord("a");
      const record = await lib.getSaveRecord("b");
      const other = await lib.storeModule(record.moduleName, { ...files, "module.ini": "different" });
      const labeled = await lib.storeModule("Native", { ...files, "a.wmmx": "<labels/>" });
      const renamed = await lib.storeModule("Renamed", { ...files, "b.wmmx": "<labels/>" });
      return [new Uint8Array(record.originalBytes)[0], new Uint8Array(record.modifiedBytes)[0],
        other !== record.moduleId, labeled === renamed, (await lib.listModules()).length,
        (await lib.getSaveRecord("c")).moduleId === record.moduleId];
    }), [1, 2, true, true, 3, true]);
    assert.deepEqual(await page.evaluate(async () => {
      const original = (await lib.getSaveRecord("b")).moduleId;
      const replacement = (await lib.listModules()).find(row => row.id !== original).id;
      let rejected = false;
      try { await lib.changeModuleBindings({ previousId: original, targetId: null, saveIds: ["b"], remove: true }); }
      catch { rejected = true; }
      await lib.changeModuleBindings({ previousId: original, targetId: replacement, saveIds: ["b"] });
      await lib.changeModuleBindings({ previousId: original, targetId: null, saveIds: ["c"], remove: true });
      return [rejected, (await lib.getSaveRecord("b")).moduleId === replacement, (await lib.getSaveRecord("c")).moduleId,
        (await rows("module-assets")).length];
    }), [true, true, null, 2]);
  } finally { await browser.close(); }
});

test("one standalone module survives a browser restart and serves two offline saves", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const profile = await mkdtemp(resolve(tmpdir(), "warband-storage-"));
  const url = pathToFileURL(resolve("dist/index.html")).href;
  const folder = resolve("tests/fixtures/native_sav_and_module");
  const launch = () => chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH, offline: true, args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  let context;
  try {
    context = await launch();
    let page = context.pages()[0];
    await page.goto(url);
    await page.locator("#module-files-manual").setInputFiles(REQUIRED_MODULE_FILES.map(name => resolve(folder, name)));
    await page.locator("#store-module").click();
    await page.locator(".statusbar").getByText("Module saved in this browser.").waitFor();
    const id = await page.locator("#stored-module").inputValue();
    assert.match(id, /^[a-f0-9]{64}$/);
    await context.close();
    context = await launch();
    page = context.pages()[0];
    await page.goto(url);
    const select = page.locator("#stored-module");
    for (const name of ["A.sav", "B.sav"]) {
      await page.waitForFunction(id => [...document.querySelector("#stored-module").options].some(o => o.value === id), id);
      assert.equal(await select.inputValue(), "");
      await select.selectOption(id);
      await page.waitForFunction(() => !document.querySelector("#stored-module").disabled);
      await page.locator("#save-file").setInputFiles({ name, mimeType: "application/octet-stream", buffer: await readFile(resolve(folder, "sg00.sav")) });
      await page.locator("#add-save-entry").click();
      await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
      await page.locator('[data-on-click="playerCharacter"]').click();
      await page.locator(".stat-summary").filter({ hasText: "Gold" }).getByText("280", { exact: true }).waitFor();
      await page.locator("#save-version-select").selectOption("library");
      await select.waitFor();
    }
    assert.equal(await page.locator("#saved-game-list article").count(), 2);
    assert.equal(await select.locator("option").count(), 2);
    await page.reload();
    await page.locator("#saved-game-list article").filter({ hasText: "B.sav" }).getByText("Original").click();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    assert.equal(await page.locator('h1[data-text="fileName"]').textContent(), "B.sav");
    await page.locator("#save-version-select").selectOption("library");
    await page.locator("#manage-modules").click();
    await page.locator("#module-dialog[open]").waitFor();
    assert.equal(await page.locator("#module-linked li").count(), 2);
    assert.equal(await page.locator("#module-confirm").isDisabled(), true);
    await page.locator("#module-cancel").click();
    const first = page.locator("#saved-game-list article").filter({ hasText: "A.sav" });
    await first.getByText("Change module").click();
    await page.locator("#module-target").selectOption("none");
    await page.locator("#module-confirm").click();
    await page.locator(".statusbar").getByText("Module bindings updated.").waitFor();
    await page.waitForFunction(() => !document.querySelector("#module-confirm").disabled);
    assert.doesNotMatch(await first.innerText(), new RegExp(id.slice(0, 12)));
    await first.getByText("Change module").click();
    await page.locator("#module-target").selectOption(id);
    await page.locator("#module-confirm").click();
    await first.getByText(new RegExp(id.slice(0, 12))).waitFor();
    await page.locator("#manage-modules").click();
    await page.locator("#module-target").selectOption("none");
    await page.locator("#module-confirm").click();
    await page.locator("#manage-modules").waitFor({ state: "hidden" });
    assert.equal(await select.locator("option").count(), 1);
    assert.equal(await page.locator("#saved-game-list article").count(), 2);
  } finally {
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test("attaching WMMX creates a new version and leaves the previous module available", async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const page = await browser.newPage({ offline: true });
    const folder = resolve("tests/fixtures/native_sav_and_module");
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator("#module-files-manual").setInputFiles(REQUIRED_MODULE_FILES.map(name => resolve(folder, name)));
    await page.locator(".statusbar").getByText(/Module ready/).waitFor();
    await page.locator("#save-file").setInputFiles(resolve(folder, "sg00.sav"));
    await page.locator("#add-save-entry").click();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.locator("#module-metadata-file").setInputFiles(resolve(folder, "Native.wmmx"));
    await page.waitForFunction(() => document.querySelector("#select-module-metadata").textContent.includes("Replace"));
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.reload();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.locator("#save-version-select").selectOption("library");
    await page.locator("#stored-module option").filter({ hasText: "WMMX" }).waitFor({ state: "attached" });
    assert.equal(await page.locator("#stored-module option").count(), 3);
    await page.locator("#saved-game-list button").filter({ hasText: "Change module" }).click();
    await page.locator("#module-dialog[open]").waitFor();
    assert.match(await page.locator("#module-source option:checked").innerText(), /WMMX/);
  } finally { await browser.close(); }
});
