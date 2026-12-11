import test from "node:test";
import assert from "node:assert/strict";
import { EditorSession } from "../src/js/editor.js";
import { array, enumValue, flagsValue, record, reference, value } from "../src/js/schema.js";
import { validateGameModel } from "../src/js/validation.js";
import { parseWmmx } from "../src/js/wmmx.js";
import { recordSchemas } from "../src/js/records.js";

test("editor applies validated commands and tracks undo, redo, dirty paths and reset", () => {
  const troopSchema = record([{ name: "level", type: value("int32") }, { name: "name", type: value("string") }]);
  const rootSchema = record([{ name: "header", type: record([{ name: "magic_number", type: value("int32") }]) },
    { name: "troops", type: array(troopSchema) },
    { name: "factions", type: array(value("int32")) }, { name: "item_kinds", type: array(value("int32")) }]);
  const game = {
    header: { magic_number: 0x52445257 },
    troops: [{ level: 7, name: { value: "Old", originalValue: "Old", rawBytes: new Uint8Array([79, 108, 100]), byteLength: 3, encoding: "windows-1252" } }],
    factions: [], item_kinds: [],
  };
  const module = { entities: { troops: [{}], factions: [], item_kinds: [] }, settings: {} };
  const editor = new EditorSession({ game, schema: rootSchema, schemas: { Root: rootSchema }, module });
  const events = [];
  editor.subscribe((event) => events.push(event.type));

  editor.apply(["troops", 0, "level"], "11");
  editor.apply(["troops", 0, "name"], "New name");
  assert.equal(game.troops[0].level, 11);
  assert.equal(game.troops[0].name.value, "New name");
  assert.deepEqual(editor.dirtyPaths.sort(), ["troops.0.level", "troops.0.name"]);
  assert.deepEqual(editor.pendingEdits, [
    { path: ["troops", "0", "level"], value: 11 },
    { path: ["troops", "0", "name"], value: "New name" },
  ]);
  assert.deepEqual(editor.validate(), []);
  assert.throws(() => editor.apply(["troops", 0, "level"], "99999999999"), /integer between/);

  assert.equal(editor.undo(), true);
  assert.equal(game.troops[0].name.value, "Old");
  assert.equal(editor.isDirty, true);
  assert.equal(editor.undo(), true);
  assert.equal(editor.isDirty, false);
  assert.equal(editor.redo(), true);
  assert.equal(editor.isDirty, true);
  assert.equal(editor.resetField(["troops", 0, "level"]), true);
  assert.equal(game.troops[0].level, 7);
  assert.equal(editor.dirtyPaths.includes("troops.0.level"), false);
  assert.deepEqual(events, ["change", "change", "undo", "undo", "redo", "reset"]);
});

test("batch edits validate atomically and undo or redo all selected records as one command", () => {
  const schema = record([{ name: "troops", type: array(record([{ name: "level", type: value("int32") }])) }]);
  const game = { troops: [{ level: 4 }, { level: 7 }] };
  const editor = new EditorSession({ game, schema, schemas: {}, module: { entities: {}, settings: {} } });
  const events = [];
  editor.subscribe((event) => events.push(event));
  assert.throws(() => editor.applyBatch([
    { path: ["troops", 0, "level"], value: "20" },
    { path: ["troops", 1, "level"], value: "99999999999" },
  ]), /troops\.1\.level.*integer between/);
  assert.deepEqual(game.troops.map(({ level }) => level), [4, 7], "invalid batch must not partially edit an earlier record");
  assert.deepEqual(editor.dirtyPaths, []);
  editor.applyBatch([
    { path: ["troops", 0, "level"], value: "20" },
    { path: ["troops", 1, "level"], value: "20" },
  ]);
  assert.deepEqual(game.troops.map(({ level }) => level), [20, 20]);
  assert.equal(editor.canUndo, true);
  assert.equal(events.length, 1, "one batch is one history command and one notification");
  assert.deepEqual(events[0].paths, ["troops.0.level", "troops.1.level"]);
  editor.undo();
  assert.deepEqual(game.troops.map(({ level }) => level), [4, 7]);
  editor.redo();
  assert.deepEqual(game.troops.map(({ level }) => level), [20, 20]);
});

test("editor preserves bool and floating point serializer metadata on edits", () => {
  const schema = record([{ name: "enabled", type: value("bool") }, { name: "weight", type: value("float32") }]);
  const game = { enabled: { value: false, raw: 7 }, weight: { value: 1, bits: 0x3f800000 } };
  const editor = new EditorSession({ game, schema, schemas: {}, module: { entities: {}, settings: {} } });
  assert.throws(() => editor.apply("enabled", "false"), /Choose true or false/);
  assert.equal(game.enabled.value, false, "invalid boolean inputs must not be truthiness-coerced");
  editor.apply("enabled", true);
  editor.apply("weight", "2.5");
  assert.deepEqual(game.enabled, { value: true, raw: 1 });
  assert.equal(game.weight.value, 2.5);
  assert.equal(game.weight.bits, 0x40200000);
  assert.throws(() => editor.apply("weight", "3.5e38"), /finite float32 range/);
});

test("string edits reject characters the save's legacy encoding cannot preserve", () => {
  const schema = record([{ name: "name", type: value("string") }]);
  const game = { name: { value: "Name", originalValue: "Name", rawBytes: new Uint8Array([78, 97, 109, 101]), byteLength: 4, encoding: "windows-1252" } };
  const editor = new EditorSession({ game, schema, schemas: {}, module: { entities: {}, settings: {} } });
  assert.throws(() => editor.apply("name", "Náme 😀"), /not supported by windows-1252/);
  editor.apply("name", "Náme");
  assert.equal(game.name.value, "Náme");
});

test("editor distinguishes pre-existing validation warnings from errors introduced by edits", () => {
  const schema = record([{ name: "header", type: record([{ name: "magic_number", type: value("int32") }]) }, { name: "current_menu_id", type: reference("int32", "menus") }]);
  const game = { header: { magic_number: 0x52445257 }, current_menu_id: 0 };
  const module = { entities: { menus: [] }, settings: {} };
  const initialValidation = validateGameModel(game, module);
  const editor = new EditorSession({ game, schema, schemas: {}, module, initialValidation });
  assert.deepEqual(editor.validate(), initialValidation, "the parser's initial validation result should be reused");
  assert.strictEqual(editor.validate(), editor.validate(), "cached validation results are reused across queries");
  assert.equal(Object.isFrozen(editor.validate()), true, "callers cannot mutate cached validation state");
  assert.match(editor.validationWarnings()[0].message, /Reference 0/);
  assert.deepEqual(editor.validateChanges(), []);
  editor.apply("current_menu_id", "5");
  const postEditValidation = editor.validate();
  assert.notStrictEqual(postEditValidation, initialValidation, "edits invalidate the cached validation result");
  assert.strictEqual(editor.validate(), postEditValidation, "warning and blocking checks share one post-edit result");
  assert.match(editor.validateChanges()[0].message, /Reference 5/);
  assert.deepEqual(editor.validationWarnings(), [], "fixing a baseline reference removes its warning");
  assert.equal(editor.undo(), true);
  assert.deepEqual(editor.validateChanges(), []);
  assert.match(editor.validationWarnings()[0].message, /Reference 0/);
  editor.apply("current_menu_id", "-1");
  assert.deepEqual(editor.validationWarnings(), [], "the upstream null-reference sentinel clears a baseline issue");
  assert.deepEqual(editor.validateChanges(), []);
});

test("editor rejects undeclared enum values and new flag bits while retaining unknown baseline bits", () => {
  const schema = record([
    { name: "header", type: record([{ name: "magic_number", type: value("int32") }]) },
    { name: "behavior", type: enumValue("int32", { options: [{ name: "idle", value: 0 }, { name: "travel", value: 1 }] }) },
    { name: "flags", type: flagsValue("int32", { options: [{ name: "enabled", value: 1 }, { name: "visible", value: 2 }] }) },
  ]);
  const game = { header: { magic_number: 0x52445257 }, behavior: 0, flags: 8 };
  const editor = new EditorSession({ game, schema, schemas: {}, module: { entities: {}, settings: {} } });
  assert.throws(() => editor.apply("behavior", 9), /declared by this enum/);
  assert.throws(() => editor.apply("flags", 12), /New flag bits/);
  editor.apply("flags", 9);
  assert.equal(game.flags, 9);
});

test("MapTrackFlags are edited as a source-defined bit mask, including combined flags", () => {
  const flagsType = recordSchemas.MapTrack.fields.find((field) => field.name === "flags").type;
  assert.equal(flagsType.flags, true);
  assert.equal(flagsType.enum, undefined);
  const schema = record([{ name: "flags", type: flagsType }]);
  const game = { flags: 0 };
  const editor = new EditorSession({ game, schema, schemas: {}, module: { entities: {}, settings: {} } });
  editor.apply("flags", "48");
  assert.equal(game.flags, 48, "both battleground and spotted bits can be active together");
  assert.throws(() => editor.apply("flags", "49"), /New flag bits/);
});

test("editor validates WMMX enum, flag, and entity-reference slot edits", () => {
  const ns = "https://int19h.org/WarBender/wmmx.xsd";
  const metadata = parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><enum name="rank"><option name="none" value="0"/><option name="one" value="1"/></enum><flags name="traits"><option name="strong" value="1"/><option name="swift" value="2"/></flags><slots of="troop"><slot index="0" type="rank"/><slot index="1" type="traits"/><slot index="2" type="troop"/><slot index="3" type="party"/></slots></module>`);
  const troopSchema = record([{ name: "id", type: value("string") }, { name: "slots", type: array(value("int64")) }]);
  const partySchema = record([{ name: "slots", type: array(value("int64")) }]);
  const schema = record([{ name: "troops", type: array(troopSchema) }, { name: "parties", type: array(partySchema) }]);
  const game = { troops: [{ id: "trp_test", slots: [0n, 8n, 0n, 0n] }], parties: { items: [{ present: true, id: 0, slots: [] }] } };
  const module = { entities: { troops: [{ index: 0, id: "trp_test", name: "Test troop" }], parties: [] }, settings: {}, metadata };
  const editor = new EditorSession({ game, schema, schemas: {}, module });
  editor.apply(["troops", 0, "slots", 0], "1");
  assert.throws(() => editor.apply(["troops", 0, "slots", 0], "9"), /declared by WMMX enum/);
  editor.apply(["troops", 0, "slots", 1], "9");
  assert.equal(game.troops[0].slots[1], 9n, "unknown baseline flag bits remain preserved");
  assert.throws(() => editor.apply(["troops", 0, "slots", 1], "13"), /New flag bits are not declared by WMMX/);
  assert.throws(() => editor.apply(["troops", 0, "slots", 2], "1"), /outside troop range/);
  editor.apply(["troops", 0, "slots", 3], "0");
  assert.throws(() => editor.apply(["troops", 0, "slots", 3], "1"), /outside party range/);
});

test("existing invalid WMMX enum and entity references are baseline warnings that clear after repair", () => {
  const ns = "https://int19h.org/WarBender/wmmx.xsd";
  const metadata = parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><enum name="rank"><option name="none" value="0"/><option name="one" value="1"/></enum><slots of="troop"><slot index="0" type="rank"/><slot index="1" type="troop"/></slots></module>`);
  const schema = record([{ name: "troops", type: array(record([{ name: "id", type: value("string") }, { name: "slots", type: array(value("int64")) }])) }, { name: "parties", type: array(record([{ name: "slots", type: array(value("int64")) }])) }]);
  const game = { troops: [{ id: "trp_test", slots: [9n, 1n] }], parties: { items: [] } };
  const module = { entities: { troops: [{ index: 0, id: "trp_test" }] }, settings: {}, metadata };
  const editor = new EditorSession({ game, schema, schemas: {}, module });
  assert.ok(editor.validationWarnings().some((issue) => issue.path === "SavedGame.troops.0.slots.0"));
  assert.ok(editor.validationWarnings().some((issue) => issue.path === "SavedGame.troops.0.slots.1"));
  editor.apply(["troops", 0, "slots", 0], "1");
  editor.apply(["troops", 0, "slots", 1], "0");
  assert.equal(editor.validationWarnings().some((issue) => issue.path.startsWith("SavedGame.troops.0.slots.")), false);
  assert.deepEqual(editor.validateChanges(), []);
});
