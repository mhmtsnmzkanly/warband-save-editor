import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { EditorSession } from "../src/js/editor.js";
import { compareBytes } from "../src/js/binary.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { parseSavedGame, serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";
import { validateGameModel } from "../src/js/validation.js";

const moduleDir = process.env.WARBENDER_MODULE_DIR ?? "big-diff-module";
let fixture;
try {
  const [save, ...moduleTexts] = await Promise.all([
    readFile("tests/fixtures/sg00-big-diff-module.sav"),
    ...REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(moduleDir, name)))),
  ]);
  fixture = { save: new Uint8Array(save), files: new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, moduleTexts[i]])) };
} catch { /* This fixture is supplied outside source control; skip on other checkouts. */ }

let nativeFixture;
try {
  const [save, metadataText, ...moduleTexts] = await Promise.all([
    readFile("tests/fixtures/native_sav_and_module/sg00.sav"),
    readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8"),
    ...REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join("tests/fixtures/native_sav_and_module", name)))),
  ]);
  nativeFixture = {
    save: new Uint8Array(save),
    metadataText,
    files: new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, moduleTexts[i]])),
  };
} catch { /* User-supplied Native fixture is optional in source distributions. */ }

test("Big Diff save round-trips with its supplied module definitions", { skip: !fixture }, () => {
  const result = parseModule(fixture.files);
  assert.equal(result.ok, true);
  const check = verifySaveRoundTrip(fixture.save, result.module);
  assert.equal(check.equal, true, check.difference && JSON.stringify(check.difference));
  assert.equal(check.parsed.bytesRead, fixture.save.length);
  assert.equal(check.parsed.game.header.game_version, 1174);
  assert.equal(check.parsed.game.troops.length, 1079);
  assert.equal(check.parsed.game.parties.items.length, 1024);
  const issues = validateGameModel(check.parsed.game, result.module);
  assert.equal(issues.some((item) => !item.path.startsWith("SavedGame.")), false, JSON.stringify(issues.slice(0, 5)));
  assert.ok(issues.length > 0, "the save contains existing dangling dynamic-party references that should be preserved as warnings");
  const invalid = structuredClone(check.parsed.game);
  invalid.current_menu_id = result.module.entities.menus.length;
  assert.ok(validateGameModel(invalid, result.module).some((error) => error.path === "SavedGame.current_menu_id"));
});

test("controlled edit changes only its field bytes and edited save reopens", { skip: !fixture }, () => {
  const module = parseModule(fixture.files).module;
  const verified = verifySaveRoundTrip(fixture.save, module);
  assert.equal(verified.equal, true);
  const game = verified.parsed.game;
  const before = structuredClone(game);
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  assert.ok(editor.validationWarnings().length > 0);
  assert.deepEqual(editor.validateChanges(), []);
  editor.apply(["header", "player_level"], game.header.player_level + 1);
  assert.equal(game.header.player_level, before.header.player_level + 1);

  const output = serializeSavedGame(game, module);
  const reopened = parseSavedGame(output, module);
  assert.equal(reopened.game.header.player_level, before.header.player_level + 1);
  assert.deepEqual(editor.validateChanges(), []);
  const field = verified.parsed.context.fieldRanges.find((range) => range.path === "header.player_level");
  assert.ok(field, "player_level has a recorded schema byte range");
  let changedBytes = 0;
  for (let i = 0; i < fixture.save.length; i += 1) {
    if (fixture.save[i] !== output[i]) {
      changedBytes += 1;
      assert.ok(i >= field.start && i < field.end, `unexpected changed byte at ${i}`);
    }
  }
  assert.ok(changedBytes > 0);

  const difference = compareBytes(output, serializeSavedGame(reopened.game, module));
  assert.equal(difference.equal, true);
  assert.equal(editor.undo(), true);
  assert.equal(editor.isDirty, false);
  assert.equal(compareBytes(fixture.save, serializeSavedGame(game, module)).equal, true);
});

test("optional map event records can be created through EditorSession and replayed into a serialized save", { skip: !fixture }, () => {
  const module = parseModule(fixture.files).module;
  const original = parseSavedGame(fixture.save, module).game;
  const eventIndex = original.map_events.items.findIndex((event) => event.present === false);
  assert.ok(eventIndex >= 0, "fixture provides an empty optional map event record");
  const editor = new EditorSession({ game: original, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const path = ["map_events", "items", eventIndex];
  assert.equal(editor.setOptionalRecordPresent(path, true), true);
  assert.equal(editor.get(path).present, true);
  assert.equal(editor.get([...path, "text"]).value, "");
  const [edit] = editor.pendingEdits;
  assert.deepEqual(edit.path, path.map(String));

  const replay = new EditorSession({ game: parseSavedGame(fixture.save, module).game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const malformed = { ...edit.value }; delete malformed.text;
  assert.throws(() => replay.apply(edit.path, malformed), /Missing schema field: text/);
  assert.equal(replay.isDirty, false, "a malformed optional record must not partially edit the model");
  replay.apply(edit.path, edit.value);
  const output = serializeSavedGame(replay.game, module);
  const reopened = parseSavedGame(output, module).game;
  assert.equal(reopened.map_events.items[eventIndex].present, true);
  assert.equal(verifySaveRoundTrip(output, module).equal, true);
  assert.equal(editor.undo(), true);
  assert.equal(editor.get(path).present, false);
  assert.equal(editor.redo(), true);
  assert.equal(editor.get(path).present, true);

  const partyIndex = original.parties.items.findIndex((party) => party.present === false);
  assert.ok(partyIndex >= 0, "fixture provides an empty optional party record");
  const partyEditor = new EditorSession({ game: parseSavedGame(fixture.save, module).game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const partyPath = ["parties", "items", partyIndex];
  partyEditor.setOptionalRecordPresent(partyPath, true);
  assert.equal(partyEditor.get([...partyPath, "notes"]).length, 16, "fixed nested arrays receive schema-sized defaults");
  const partyOutput = serializeSavedGame(partyEditor.game, module);
  const partyReopened = parseSavedGame(partyOutput, module).game;
  assert.equal(partyReopened.parties.items[partyIndex].present, true);
  assert.equal(verifySaveRoundTrip(partyOutput, module).equal, true);
});

test("real-save parser rejects truncation, trailing bytes and attacker-sized collection counts", { skip: !fixture }, () => {
  const module = parseModule(fixture.files).module;
  assert.throws(() => parseSavedGame(fixture.save.subarray(0, fixture.save.length - 1), module), /Need \d+ bytes|Unexpected end|truncated|bounds/i);
  const withTrailing = new Uint8Array(fixture.save.length + 1); withTrailing.set(fixture.save);
  assert.throws(() => parseSavedGame(withTrailing, module), /trailing|remaining|end/i);
  const parsed = parseSavedGame(fixture.save, module);
  const range = parsed.context.fieldRanges.find((field) => field.path === "global_variables");
  assert.ok(range);
  const bomb = fixture.save.slice();
  new DataView(bomb.buffer).setInt32(range.start, 0x7fffffff, true);
  assert.throws(() => parseSavedGame(bomb, module), /Invalid schema collection length/);
});

test("matching Big Diff tables satisfy module counts and reveal only existing party-reference warnings", { skip: !fixture }, () => {
  const module = parseModule(fixture.files).module;
  const result = verifySaveRoundTrip(fixture.save, module);
  assert.equal(result.equal, true);
  assert.equal(result.parsed.bytesRead, fixture.save.length);
  const issues = validateGameModel(result.parsed.game, module);
  assert.deepEqual(issues.filter((item) => !item.path.startsWith("SavedGame.")), []);
  assert.ok(issues.some((item) => /parties range/.test(item.message)));
  const wrongModule = { ...module, entities: { ...module.entities, troops: module.entities.troops.slice(0, -1) } };
  assert.ok(validateGameModel(result.parsed.game, wrongModule).some((item) => item.path === "troops"));
});

test("supplied Native save round-trips with its module tables and Native metadata fixture", { skip: !nativeFixture }, () => {
  const result = parseModule(nativeFixture.files, { metadataText: nativeFixture.metadataText });
  assert.equal(result.ok, true);
  const check = verifySaveRoundTrip(nativeFixture.save, result.module);
  assert.equal(check.equal, true, check.difference && JSON.stringify(check.difference));
  assert.equal(check.parsed.bytesRead, nativeFixture.save.length);
  assert.equal(check.parsed.game.header.game_version, 1174);
  assert.equal(check.parsed.game.troops.length, 1072);
  assert.equal(check.parsed.game.parties.items.length, 480);
  assert.equal(Object.keys(result.module.metadata.types).length, 35);
  const issues = validateGameModel(check.parsed.game, result.module);
  assert.equal(issues.some((item) => !item.path.startsWith("SavedGame.")), false, JSON.stringify(issues.slice(0, 5)));
  assert.ok(issues.length > 0, "pre-existing Native slot/reference warnings must be retained as baseline findings");
});

test("controlled Native save edit reopens and changes only the edited field bytes", { skip: !nativeFixture }, () => {
  const module = parseModule(nativeFixture.files, { metadataText: nativeFixture.metadataText }).module;
  const verified = verifySaveRoundTrip(nativeFixture.save, module);
  assert.equal(verified.equal, true);
  const game = verified.parsed.game;
  const originalLevel = game.header.player_level;
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  assert.deepEqual(editor.validateChanges(), []);
  editor.apply(["header", "player_level"], originalLevel + 1);

  const output = serializeSavedGame(game, module);
  const reopened = parseSavedGame(output, module);
  assert.equal(reopened.game.header.player_level, originalLevel + 1);
  const field = verified.parsed.context.fieldRanges.find((range) => range.path === "header.player_level");
  assert.ok(field);
  for (let i = 0; i < nativeFixture.save.length; i += 1) {
    if (nativeFixture.save[i] !== output[i]) assert.ok(i >= field.start && i < field.end, `unexpected Native save byte change at ${i}`);
  }
  assert.equal(verifySaveRoundTrip(output, module).equal, true);
  assert.equal(editor.undo(), true);
  assert.equal(compareBytes(nativeFixture.save, serializeSavedGame(game, module)).equal, true);
});
