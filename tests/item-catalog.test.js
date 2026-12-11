import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { classifyItem, createItemCatalog, getItemModifiers, itemModifierAllowed } from "../src/js/game/items/catalog.js";

async function loadModule(directory = "tests/fixtures/native_sav_and_module") {
  const files = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, decodeModuleText(name, await readFile(join(directory, name)))]));
  return parseModule(new Map(files)).module;
}

test("compiled item table parses static metadata with lossless 64-bit flags and modifier masks", async () => {
  const module = await loadModule();
  const table = module.entities.item_kinds;
  assert.equal(table.length, 620);
  const item = table.find(({ id }) => id === "itm_tutorial_arrows");
  assert.equal(item.index, 4);
  assert.equal(item.flags, 5n);
  assert.equal(item.capabilities, 2147483648n);
  assert.equal(item.allowedModifierMask, 4398046511112n);
  assert.equal(item.weight, 3);
  assert.equal(item.maxAmmo, 20);
  assert.equal(item.meshVariations.length, 3);
});

test("catalog search, category, ordering and modifier bitmask use compiled item metadata", async () => {
  const catalog = createItemCatalog(await loadModule());
  assert.equal(catalog.count, 620);
  assert.equal(catalog.getById("itm_no_item").systemItem, true);
  assert.equal(catalog.search({ query: "itm_smoked_fish" })[0].category.id, "food");
  assert.equal(catalog.search({ query: "hunting_bow", category: "bows" })[0].id, "itm_hunting_bow");
  assert.equal(catalog.search({ sort: "index" })[0].index, 1, "system placeholders are excluded by default");
  assert.deepEqual(catalog.search({ sort: "price" }).slice(0, 4).map(({ value }) => value), [0, 0, 0, 0]);
  const sword = catalog.getById("itm_arena_sword");
  assert.ok(getItemModifiers(sword).some(({ name }) => name === "imod_tempered"));
  assert.equal(itemModifierAllowed(sword, 14), true);
  assert.equal(itemModifierAllowed(sword, 30), false);
  assert.equal(classifyItem({ flags: 63n }).id, "unknown");
});

test("Big Diff module item table uses the same parser without Native identity assumptions", async () => {
  const module = await loadModule("big-diff-module");
  assert.ok(module.entities.item_kinds.length > 620);
  assert.equal(module.entities.item_kinds[0].index, 0);
  assert.equal(typeof module.entities.item_kinds[0].flags, "bigint");
});
