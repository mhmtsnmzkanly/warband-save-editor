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
  } finally { await browser.close(); }
});
