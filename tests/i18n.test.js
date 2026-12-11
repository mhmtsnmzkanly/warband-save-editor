import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dictionaries, translate } from "../src/js/i18n.js";

test("English UI dictionary covers every marked template label and attribute", async () => {
  const template = await readFile(new URL("../src/index.template.html", import.meta.url), "utf8");
  const keys = new Set([...template.matchAll(/data-i18n(?:-[\w-]+)?="([^"]+)"/g)].map((match) => match[1]));
  assert.ok(keys.size > 60, `expected the main UI text to use the catalog, found ${keys.size} keys`);
  for (const key of keys) assert.ok(dictionaries.en[key], `missing English UI text for ${key}`);
});

test("translation supports locale fallback and safe placeholder substitution", () => {
  assert.equal(translate("panel.openSelectedCount", "en", { count: 12 }), "Open selected (12)");
  assert.equal(translate("panel.chooseSave", "tr"), "Choose a save file");
  assert.equal(translate("unknown.translation.key"), "unknown.translation.key");
  assert.equal(translate("panel.openSelectedCount", "en", { count: "<img>" }), "Open selected (<img>)");
});
