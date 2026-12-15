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

async function checkCombinedEdits(page, folder) {
  const { createHash } = await import("node:crypto");
  const { decodeModuleText, parseModule } = await import("../src/js/module.js");
  const { verifySaveRoundTrip } = await import("../src/js/save.js");
  const hash = buffer => createHash("sha256").update(buffer).digest("hex");
  const firstId = await page.locator("#save-version-select option").filter({hasText:"A.sav"}).first().getAttribute("value");
  const original = hash(await readFile(resolve(folder,"sg00.sav")));
  const byAction = action => page.locator('[data-on-click="' + action + '"]');
  await byAction("playerInventory").click();
  await page.locator("#add-item").click();
  const item = page.locator("#add-item-dialog");
  await item.locator("[name=search]").fill("itm_bread");
  await item.locator("[type=submit]").click();
  await page.locator(".inventory-action-preview [data-on-click=inventoryApplyPreview]").click();
  await byAction("playerArmy").click();
  const roster = page.locator("#roster-dialog");
  await byAction("addSoldiers").click();
  await roster.locator("[name=search]").fill("trp_swadian_militia");
  await roster.locator("[name=amount]").fill("10");
  await roster.locator("[type=submit]").click();
  await byAction("promoteSoldiers").click();
  await roster.locator("[name=target]").selectOption("40");
  await roster.locator("[name=amount]").fill("4");
  await roster.locator("[type=submit]").click();
  await page.locator('[data-kingdom-section="nobility"]').first().click();
  await page.locator(".kingdom-nobility-table .relationship-grid-row").filter({hasText:"trp_kingdom_1_lord"}).locator("button").first().click();
  await page.locator('[data-show="kingdomNobilityActive"] [data-on-click=kingdomSelectTerritory]').first().click();
  assert.equal(await page.locator('[data-text="selectedKingdomTerritory.name"]').innerText(), "Praven");
  const download = page.waitForEvent("download");
  await page.locator("#export-save").click();
  const bytes = await readFile(await (await download).path());
  await page.locator("#save-version-select").selectOption("library");
  await page.locator('#switch-dialog [value="discard"]').click();
  await page.locator("#saved-game-list article").filter({hasText:"B.sav"}).getByText("Modified").click();
  await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
  await byAction("playerInventory").click();
  await page.locator(".inventory-heading").getByText(/3 occupied records/).waitFor();
  await byAction("playerArmy").click();
  await byAction("promoteSoldiers").click();
  assert.match(await roster.locator("output").innerText(), /6 → 5/);
  await page.keyboard.press("Escape");
  const saved = await page.evaluate(async first => {
    const read = request => new Promise((resolve,reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open("mb-warband-save-editor"));
    const get = id => read(db.transaction("save-assets").objectStore("save-assets").get(id));
    const a = await get(first);
    const b = await get(document.querySelector("#save-version-select").value.split("|")[0]);
    db.close();
    const digest = async bytes => [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))]
      .map(n => n.toString(16).padStart(2,"0")).join("");
    return [await digest(a.originalBytes), !!a.modifiedBytes, await digest(b.originalBytes), await digest(b.modifiedBytes)];
  }, firstId.split("|")[0]);
  assert.deepEqual(saved,[original,false,original,hash(bytes)]);
  const files = new Map();
  for (const name of REQUIRED_MODULE_FILES) files.set(name, decodeModuleText(name,await readFile(resolve(folder,name))));
  const module = parseModule(files).module;
  const check = verifySaveRoundTrip(bytes,module);
  assert.equal(check.equal,true);
  const game = check.parsed.game;
  assert.deepEqual(game.parties.items[0].stacks.map(row => [row.troop_id,row.num_troops]),[[0,1],[36,6],[40,4]]);
  assert.equal(game.troops[0].inventory.inventory_items[0].item_kind_id,121);
}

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
    await checkCombinedEdits(page, folder);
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

test("Turkish offline controls handle a long module name, keyboard focus and narrow light/dark dialogs", async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const page = await browser.newPage({offline:true, locale:"tr-TR", colorScheme:"light", viewport:{width:760,height:640}});
    const folder = resolve("tests/fixtures/native_sav_and_module");
    const label = "ÇokUzunModülAdı".repeat(10);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.evaluate(name => Object.defineProperty(File.prototype,"webkitRelativePath",{
      get() { return name + "/" + this.name; }, configurable: true,
    }) && true, label);
    await page.locator("#module-files-manual").setInputFiles(REQUIRED_MODULE_FILES.map(name => resolve(folder,name)));
    await page.locator("#store-module:not(:disabled)").waitFor();
    assert.match(await page.locator("#upload-module-name").innerText(), new RegExp(label));
    assert.ok(await page.locator(".module-library").first().evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.locator("#save-file").setInputFiles(resolve(folder,"sg00.sav"));
    await page.locator("#add-save-entry").click();
    await page.locator(".statusbar").getByText(/Save parsed/).waitFor();
    await page.locator("[data-on-click=playerArmy]").click();
    const button = page.locator("[data-on-click=addSoldiers]");
    assert.equal(await button.innerText(),"Asker ekle");
    for (const colorScheme of ["light","dark"]) {
      await page.emulateMedia({colorScheme});
      await page.waitForFunction(dark => document.body.classList.contains("dark") === dark, colorScheme === "dark");
      await button.press("Enter");
      const dialog = page.locator("#roster-dialog[open]");
      await dialog.waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.name),"search");
      await page.setViewportSize({width:390,height:620});
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth));
      await page.keyboard.type("militia");
      await page.keyboard.press("Escape");
      assert.equal(await button.evaluate(el => document.activeElement === el), true);
      await page.setViewportSize({width:760,height:640});
    }
    await page.locator("[data-on-click=playerInventory]").click();
    await page.locator("#add-item").press("Enter");
    const add = page.locator("#add-item-dialog[open]");
    await add.locator("[name=search]").fill("yiyecek");
    await add.locator("[name=item]").selectOption("121");
    assert.match(await add.locator("code").innerText(), /Yiyecek/);
    assert.equal(await add.locator("[name=modifier] option:checked").innerText(), "Sade");
    await add.locator("[type=submit]").click();
    const preview = page.locator(".inventory-action-preview");
    assert.match(await preview.innerText(), /Eşya/);
    assert.match(await preview.innerText(), /Boş/);
    await preview.locator("[data-on-click=inventoryApplyPreview]").click();
    await page.getByText(/alan güncellendi/).waitFor();
  } finally { await browser.close(); }
});
