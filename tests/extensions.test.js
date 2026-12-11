import test from "node:test";
import assert from "node:assert/strict";
import { EditorSession } from "../src/js/editor.js";
import { ExtensionRegistry } from "../src/js/extensions.js";
import { array, record, value } from "../src/js/schema.js";

test("extension registry keeps modules opt-in, queries read-only, and edits routed through EditorSession", async () => {
  const troop = record([{ name: "name", type: value("string") }, { name: "level", type: value("int32") }]);
  const schema = record([{ name: "troops", type: array(troop) }]);
  const game = { troops: [{ name: { value: "Test troop", originalValue: "Test troop", rawBytes: new Uint8Array([84, 101, 115, 116, 32, 116, 114, 111, 111, 112]), byteLength: 10, encoding: "windows-1252" }, level: 3 }] };
  const module = { entities: {}, settings: {} };
  const editor = new EditorSession({ game, schema, schemas: {}, module });
  const extensions = new ExtensionRegistry({ getGame: () => game, getModule: () => module, editor: () => editor, reservedCategoryIds: ["reserved-category"] });
  let eventCount = 0;
  const registryEvents = [];
  extensions.on("registry:changed", (event) => registryEvents.push(event));
  extensions.register({
    id: "example-tool", title: "Example Tool", version: "1.0.0",
    activate(api) {
      api.registerTool({ id: "troop-count", title: "Count Troops", execute: () => api.game.getEntities("troops").length });
      api.registerPanel({ id: "example-panel", title: "Example Panel", render() {} });
      api.registerCategory({ id: "example-category", title: "Example Category", path: "troops" });
      api.registerValidator({ id: "safe-read", title: "Safe Read", validate(readonlyGame) {
        assert.throws(() => readonlyGame.troops.push({}), /read-only/);
        return [];
      } });
      api.registerExporter({ id: "summary-json", title: "Summary JSON", export(readonlyGame) { return JSON.stringify({ troops: readonlyGame.troops.length }); } });
      api.on("game:opened", () => { eventCount += 1; });
      api.editor.apply(["troops", 0, "level"], 4);
    },
  });

  assert.equal(extensions.tools.length, 0, "registered code stays inactive until explicitly activated");
  const api = extensions.activate("example-tool");
  assert.equal(api.editor.isDirty, true);
  assert.equal(game.troops[0].level, 4);
  assert.throws(() => { api.game.getEntities("troops")[0].level = 88; }, /read-only/);
  extensions.emit("game:opened", { fileName: "private.sav" });
  assert.equal(eventCount, 1);
  assert.equal(await extensions.executeTool("troop-count"), 1);
  assert.deepEqual(await extensions.runValidators(), []);
  assert.equal(await extensions.exportWith("summary-json"), '{"troops":1}');
  assert.equal(extensions.panels.length, 1);
  assert.equal(extensions.categories.length, 1);
  assert.deepEqual(registryEvents.filter(({ kind }) => kind === "Category").map(({ action, id }) => [action, id]), [["register", "example-category"]]);
  assert.throws(() => api.registerCategory({ id: "reserved-category", title: "Reserved", path: "troops" }), /reserved by the application/);
  assert.throws(() => api.registerCategory({ id: "unsafe-path", title: "Unsafe", path: "__proto__.polluted" }), /safe game-data path/);

  assert.equal(extensions.deactivate("example-tool"), true);
  assert.equal(extensions.tools.length, 0);
  assert.equal(extensions.panels.length, 0);
  assert.equal(extensions.categories.length, 0);
  assert.deepEqual(registryEvents.filter(({ kind }) => kind === "Category").map(({ action, id }) => [action, id]), [["register", "example-category"], ["unregister", "example-category"]]);
  extensions.emit("game:opened", {});
  assert.equal(eventCount, 1, "event listeners are cleaned up on deactivation");
  await assert.rejects(() => extensions.executeTool("troop-count"), /Unknown tool/);
});

test("extension validators return reportable warnings and blocking errors", async () => {
  const game = { troops: [] };
  const module = {};
  const extensions = new ExtensionRegistry({ getGame: () => game, getModule: () => module });
  extensions.register({
    id: "validation-fixture", title: "Validation Fixture", activate(api) {
      api.registerValidator({ id: "warning-check", title: "Warning Check", validate: () => ["Review this save"] });
      api.registerValidator({ id: "blocking-check", title: "Blocking Check", validate: () => [{ severity: "error", message: "Unsafe value" }] });
    },
  });
  extensions.activate("validation-fixture");
  assert.deepEqual(await extensions.runValidators(), [
    { validatorId: "warning-check", severity: "warning", message: "Review this save" },
    { severity: "error", message: "Unsafe value", validatorId: "blocking-check" },
  ]);
});

test("read-only extension views support frozen worker models without proxy invariant failures", () => {
  const game = Object.freeze({ troops: Object.freeze([Object.freeze({ level: 7 })]) });
  const extensions = new ExtensionRegistry({ getGame: () => game, getModule: () => Object.freeze({}) });
  let api;
  extensions.register({ id: "frozen-view", title: "Frozen View", activate(value) { api = value; } });
  api = extensions.activate("frozen-view");
  const troops = api.game.getEntities("troops");
  assert.equal(troops.length, 1);
  assert.deepEqual(troops.map((troop) => troop.level), [7]);
  assert.deepEqual(Object.keys(troops[0]), ["level"]);
  assert.throws(() => { troops[0].level = 8; }, /read-only/);
  assert.throws(() => troops.push({ level: 8 }), /read-only/);
});
