import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compareBytes } from "../src/js/binary.js";
import { MAX_SAVE_FILE_BYTES, parseSaveHeader, parseSavedGameWithoutModule, validateSaveFileSize, writeSaveHeader } from "../src/js/save.js";
import { parseSavedGame, serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";
import { parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { createSaveWorkerModuleData } from "../src/js/save-worker-module-data.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { createAmbiguousLayoutSave, createCandidateCappedSave } from "./helpers/synthetic-save.js";

test("save file size preflight rejects oversized input without changing the supported boundary", () => {
  assert.equal(validateSaveFileSize(10_434_111), 10_434_111);
  assert.equal(validateSaveFileSize(MAX_SAVE_FILE_BYTES), MAX_SAVE_FILE_BYTES);
  assert.throws(() => validateSaveFileSize(MAX_SAVE_FILE_BYTES + 1), /rejected before reading/);
  assert.throws(() => validateSaveFileSize(Number.NaN), /invalid file size/);
});

test("Big Diff save header parses and serializes byte-for-byte", async () => {
  const bytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
  const { header, bytesRead } = parseSaveHeader(bytes);
  assert.equal(header.magic_number >>> 0, 0x52445257);
  assert.equal(header.game_version, 1174);
  assert.equal(header.savegame_name.value, "Michael");
  assert.equal(header.player_name.value, "Michael");
  assert.equal(header.player_level, 28);
  const output = writeSaveHeader(header);
  assert.equal(compareBytes(bytes.subarray(0, bytesRead), output).equal, true);
});

test("save worker module snapshot keeps required bounds while avoiding large menu payload cloning", async () => {
  const moduleFiles = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, await readFile(`big-diff-module/${name}`, "utf8")])));
  const module = parseModule(moduleFiles).module;
  const beforeMenus = module.entities.menus;
  const withoutWmmx = createSaveWorkerModuleData(module);
  assert.equal(withoutWmmx.entities.menus.length, beforeMenus.length);
  assert.equal(withoutWmmx.entities.menus[0], undefined);
  assert.equal(module.entities.menus, beforeMenus);
  assert.equal(withoutWmmx.entities.troops[0].flags, module.entities.troops[0].flags);
  const bytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
  assert.equal(verifySaveRoundTrip(bytes, withoutWmmx).equal, true);

  const withWmmx = createSaveWorkerModuleData(module, "<metadata />");
  assert.equal(withWmmx.entities.menus, beforeMenus);
  assert.equal(withWmmx.metadataText, "<metadata />");
});

test("module-independent parser accepts only unique bounded byte-exact Native and Big Diff interpretations", async () => {
  const fixtures = [
    { savePath: "tests/fixtures/native_sav_and_module/sg00.sav", modulePath: "tests/fixtures/native_sav_and_module" },
    { savePath: "tests/fixtures/sg00-big-diff-module.sav", modulePath: "big-diff-module" },
  ];
  for (const { savePath, modulePath } of fixtures) {
    const moduleFiles = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, await readFile(`${modulePath}/${name}`, "utf8")])));
    const module = parseModule(moduleFiles).module;
    const path = savePath;
    const bytes = new Uint8Array(await readFile(path));
    const original = bytes.slice();
    const result = parseSavedGameWithoutModule(bytes);
    assert.equal(result.status, "parsed-raw", `${path}: ${result.reason}`);
    assert.ok(result.candidatesTried > 0 && result.candidatesTried <= 256);
    assert.ok(result.game.factions.every((faction) => faction.relations.length === result.inferredFactionCount));
    assert.ok(Number.isSafeInteger(result.playerStackCount));
    assert.equal(result.troopInventorySetting, Number(module.settings.dont_load_regular_troop_inventories));
    const moduleParsed = parseSavedGame(bytes, module);
    assert.equal(result.context.fieldRanges.length, moduleParsed.context.fieldRanges.length, `${path}: field-range count`);
    for (let index = 0; index < result.context.fieldRanges.length; index += 1) {
      const rawRange = result.context.fieldRanges[index];
      const moduleRange = moduleParsed.context.fieldRanges[index];
      assert.deepEqual(rawRange, moduleRange, `${path}: field range ${index} (${rawRange.path})`);
    }
    const capped = parseSavedGameWithoutModule(bytes, { maxCandidates: 1 });
    assert.equal(capped.status, "opaque");
    assert.equal(capped.reason, "candidate-limit-exceeded");
    assert.equal(compareBytes(bytes, original).equal, true, "candidate parsing must not mutate source bytes");
  }
});

test("header parser rejects bad magic and truncated headers", () => {
  assert.throws(() => parseSaveHeader(new Uint8Array(32)), /Unexpected save magic/);
  const bytes = new Uint8Array(14);
  new DataView(bytes.buffer).setUint32(0, 0x52445257, true);
  assert.throws(() => parseSaveHeader(bytes), /Need|Invalid string/);
});

test("complete root schema serializes, parses and verifies a synthetic minimal save", () => {
  const module = { entities: { factions: [], troops: [] }, settings: { dont_load_regular_troop_inventories: "1" } };
  const context = { module, schemas: allRecordSchemas, gameVersion: 1174, recordStack: [] };
  const game = makeRecord(savedGameSchema, context);
  game.header.magic_number = 0x52445257;
  game.header.game_version = 1174;
  const bytes = serializeSavedGame(game, module);
  const parsed = parseSavedGame(bytes, module);
  assert.equal(parsed.game.header.game_version, 1174);
  assert.equal(parsed.game.parties.items.length, 1);
  assert.equal(parsed.game.parties.items[0].present, true);
  assert.equal(verifySaveRoundTrip(bytes, module).equal, true);
  const unresolved = parseSavedGameWithoutModule(bytes);
  assert.equal(unresolved.status, "opaque", "both conditional inventory modes are structurally valid when there are no troop records");
  assert.equal(unresolved.reason, "multiple-valid-interpretations");
});

test("module-independent parser detects the inventory-present setting from record framing", () => {
  const module = { entities: { factions: [], troops: [] }, settings: { dont_load_regular_troop_inventories: "0" } };
  const context = { module, schemas: allRecordSchemas, gameVersion: 1174, recordStack: [] };
  const game = makeRecord(savedGameSchema, context);
  game.header.magic_number = 0x52445257;
  game.header.game_version = 1174;
  game.troops = [makeRecord(allRecordSchemas.Troop, context)];
  module.entities.troops = [{ flags: 0n }];
  const bytes = serializeSavedGame(game, module);
  const parsed = parseSavedGameWithoutModule(bytes);
  assert.equal(parsed.status, "parsed-raw", parsed.reason);
  assert.equal(parsed.troopInventorySetting, 0);
  assert.ok(Object.hasOwn(parsed.game.troops[0], "inventory"));
  assert.equal(verifySaveRoundTrip(bytes, module).equal, true);
});

test("module-independent parser round-trips synthetic saves across schema-version boundaries", () => {
  const module = { entities: { factions: [], troops: [{ flags: 0n }] }, settings: { dont_load_regular_troop_inventories: "0" } };
  for (const gameVersion of [899, 900, 999, 1000, 1019, 1020, 1136, 1137, 1161, 1162, 1174]) {
    const context = { module, schemas: allRecordSchemas, gameVersion, recordStack: [] };
    const game = makeRecord(savedGameSchema, context);
    game.header.magic_number = 0x52445257;
    game.header.game_version = gameVersion;
    game.troops = [makeRecord(allRecordSchemas.Troop, context)];
    const bytes = serializeSavedGame(game, module);
    const parsed = parseSavedGameWithoutModule(bytes);
    assert.equal(parsed.status, "parsed-raw", `version ${gameVersion}: ${parsed.reason}`);
    assert.equal(parsed.game.header.game_version, gameVersion);
    assert.equal(parsed.troopInventorySetting, 0);
    assert.equal(verifySaveRoundTrip(bytes, { entities: {}, settings: { dont_load_regular_troop_inventories: 0 } }, { inferredFactionCount: 0, playerStackCount: 0 }).equal, true);
  }
});

test("module-independent parser keeps two byte-exact but differently bounded layouts opaque", () => {
  const bytes = createAmbiguousLayoutSave();
  const original = bytes.slice();
  const setting0 = verifySaveRoundTrip(bytes, { entities: {}, settings: { dont_load_regular_troop_inventories: 0 } }, { inferredFactionCount: 0, playerStackCount: 0 });
  const setting1 = verifySaveRoundTrip(bytes, { entities: {}, settings: { dont_load_regular_troop_inventories: 1 } }, { inferredFactionCount: 0, playerStackCount: 0 });
  assert.equal(setting0.equal, true);
  assert.equal(setting1.equal, true);
  assert.notDeepEqual(setting0.parsed.context.fieldRanges, setting1.parsed.context.fieldRanges, "the valid candidates must disagree on record boundaries");
  assert.notEqual(setting0.parsed.context.fieldRanges.find(({ path }) => path === "troops.0.inventory")?.start,
    setting1.parsed.context.fieldRanges.find(({ path }) => path === "item_kinds")?.start);

  const unresolved = parseSavedGameWithoutModule(bytes);
  assert.equal(unresolved.status, "opaque");
  assert.equal(unresolved.reason, "multiple-valid-interpretations");
  assert.equal(unresolved.validInterpretations, 2);
  assert.equal(compareBytes(bytes, original).equal, true, "candidate parsing must not mutate the ambiguous input");
});

test("module-independent parser rejects a save requiring more than 256 layout candidates", () => {
  const bytes = createCandidateCappedSave();
  const original = bytes.slice();
  const unresolved = parseSavedGameWithoutModule(bytes);
  assert.equal(unresolved.status, "opaque");
  assert.equal(unresolved.reason, "candidate-limit-exceeded");
  assert.equal(unresolved.candidateCount, 258);
  assert.equal(unresolved.candidatesTried, 0, "candidate budget is checked before trying full layouts");
  assert.equal(compareBytes(bytes, original).equal, true);
});

function makeRecord(schema, context) {
  const data = {};
  context.recordStack.push(data);
  try {
    for (const field of schema.fields) {
      if (field.versions && !field.versions.some(([min, max = Infinity]) => context.gameVersion >= min && context.gameVersion <= max)) continue;
      if (field.when && !field.when(data, context)) continue;
      data[field.name] = makeValue(field.type, field.name, context, data);
    }
  } finally { context.recordStack.pop(); }
  return data;
}

function makeValue(type, name, context, owner) {
  if (type.kind === "value") {
    if (type.codec === "string") return { value: "", originalValue: "", rawBytes: new Uint8Array(), byteLength: 0, encoding: "windows-1252" };
    if (type.codec === "bool") return { value: false, raw: 0 };
    if (type.codec === "float32") return { value: 0, bits: 0 };
    if (type.codec === "float64") return { value: 0, bits: 0n };
    if (type.codec === "int64" || type.codec === "uint64") return 0n;
    return 0;
  }
  if (type.kind === "bits") return 0n;
  if (type.kind === "nullable") return makeValue(type.inner, name, context, owner);
  if (type.kind === "record") return makeRecord(type, context);
  if (type.kind === "recordRef") {
    const target = context.schemas[type.name];
    if (target.kind === "optionalRecord") {
      const value = makeRecord({ fields: target.fields }, context);
      return { ...value, present: true, originalPresent: true, presenceRaw: 1 };
    }
    return makeRecord(target, context);
  }
  if (type.kind === "optionalRecord") {
    const value = makeRecord({ fields: type.fields }, context);
    return { ...value, present: true, originalPresent: true, presenceRaw: 1 };
  }
  if (type.kind === "array") {
    if (type.dynamicCount && name === "parties") {
      const party = makeValue(type.item, "party", context, owner);
      return { items: [party], dynamicItemCount: 1 };
    }
    const length = typeof type.length === "number" ? type.length : type.getLength ? type.getLength(context, owner) : 0;
    return type.dynamicCount
      ? { items: Array.from({ length }, (_, i) => makeValue(type.item, String(i), context, owner)), dynamicItemCount: length }
      : Array.from({ length }, (_, i) => makeValue(type.item, String(i), context, owner));
  }
  throw new Error(`Unhandled schema type ${type.kind}`);
}

test("compact worker tables preserve absent records, and comparison retains source labels", () => {
  const entities = {
    factions: [{ id: "fac_a" }, { id: "fac_b", present: false }],
    troops: [{ flags: 16n, id: "trp_a" }, null],
    sourceNotes: "not used by codecs",
  };
  const module = { entities, settings: {} };
  const compact = createSaveWorkerModuleData(module);
  assert.equal(compact.entities.factions.length, 2);
  assert.equal(compact.entities.factions[0], undefined);
  assert.equal(compact.entities.factions[1].present, false);
  assert.equal(compact.entities.troops[0].flags, 16n);
  assert.equal(compact.entities.troops[1], undefined);
  assert.equal(compact.entities.sourceNotes, undefined);
  assert.deepEqual(createSaveWorkerModuleData(module, null, { comparison: true }).entities, entities);
});
