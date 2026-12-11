import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { EditorSession } from "../src/js/editor.js";
import { compareBytes } from "../src/js/binary.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { gameEnums } from "../src/js/enums.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { parseSavedGame, serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";
import { validateGameModel } from "../src/js/validation.js";

const fixtureDir = "tests/fixtures/native_sav_and_module";
const [saveBuffer, metadataText, ...moduleText] = await Promise.all([
  readFile(join(fixtureDir, "sg00.sav")),
  readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8"),
  ...REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))),
]);
const saveBytes = new Uint8Array(saveBuffer);
const moduleFiles = new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, moduleText[i]]));
const parsedModule = parseModule(moduleFiles, { metadataText });
assert.equal(parsedModule.ok, true, JSON.stringify(parsedModule.errors));
const module = parsedModule.module;
const roundTrip = verifySaveRoundTrip(saveBytes, module);
assert.equal(roundTrip.equal, true, JSON.stringify(roundTrip.difference));
const game = roundTrip.parsed.game;
const indexOf = (entities, id) => entities.findIndex((entity) => entity.id === id);
const playerIndex = indexOf(module.entities.troops, "trp_player");
const playerPartyIndex = indexOf(module.entities.parties, "p_main_party");
const player = game.troops[playerIndex];
const playerParty = game.parties.items[playerPartyIndex];
const globalIndex = (id) => module.variables.findIndex((variable) => variable.id === id);
const globalValue = (id) => game.global_variables[globalIndex(id)];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("Native mapping fixture has stable bytes, source identities, and explicit WMMX mismatch evidence", () => {
  assert.equal(saveBytes.length, 3_052_790);
  assert.equal(sha256(saveBytes), "bc1dcf30539d5455981c51cd0f39d7fc042c549e44e7e284b945441f037259c8");
  assert.equal(game.header.game_version, 1174);
  assert.equal(game.header.module_version, 0);
  assert.equal(module.settings.module_name, "Calradia");
  assert.equal(module.metadata.moduleName, "Native");
  assert.equal(module.metadata.version, 0);
  assert.notEqual(module.metadata.moduleName, module.settings.module_name);
  assert.equal(module.entities.troops.length, 1072);
  assert.equal(module.entities.factions.length, 34);
  assert.equal(module.entities.parties.length, 240);
  assert.equal(module.variables.length, 1259);
  assert.equal(playerIndex, 0, "this fixture's player index comes from the trp_player symbol");
  assert.equal(playerPartyIndex, 0, "this fixture's player-party index comes from p_main_party");
  assert.equal(module.entities.factions[13].id, "fac_player_faction");
  assert.equal(module.entities.factions[14].id, "fac_player_supporters_faction");
  assert.deepEqual(module.entities.factions.slice(15, 21).map(({ id }) => id), [
    "fac_kingdom_1", "fac_kingdom_2", "fac_kingdom_3", "fac_kingdom_4", "fac_kingdom_5", "fac_kingdom_6",
  ]);
});

test("player identity, core fields, globals, and main-party membership cross-check", () => {
  assert.ok(playerIndex >= 0);
  assert.equal(playerParty.present, true);
  assert.ok(playerParty.stacks.some((stack) => stack.troop_id === playerIndex));
  assert.equal(game.header.player_name.value, playerParty.name.value);
  assert.equal(player.level, game.header.player_level);
  assert.equal(player.inventory.gold, 280);
  assert.equal(player.inventory.experience, 207);
  assert.equal(player.attributes.strength, 9);
  assert.equal(player.attributes.agility, 7);
  assert.equal(player.attributes.intelligence, 9);
  assert.equal(player.attributes.charisma, 9);
  assert.equal(player.attribute_points, 0);
  assert.equal(player.skill_points, 0);
  assert.equal(player.proficiency_points, 0);
  assert.equal(player.slots.length, 256);
  assert.equal(player.slots[7], 100n);
  assert.equal(globalIndex("players_kingdom"), 415);
  assert.equal(globalValue("players_kingdom"), 0n);
  assert.equal(globalIndex("player_honor"), 308);
  assert.equal(globalValue("player_honor"), 3n);
  assert.equal(globalIndex("player_right_to_rule"), 159);
  assert.equal(globalValue("player_right_to_rule"), 0n);
  assert.equal(player.inventory.faction_id, 13);
  assert.equal(player.inventory.faction_id, indexOf(module.entities.factions, "fac_player_faction"));
  assert.ok(Object.values(player.skills).some((value) => Number(value) > 0));
  assert.ok(Object.values(player.proficiencies).some((value) => value.value > 0));
  assert.equal(validateGameModel(game, module).filter(({ path }) => !path.startsWith("SavedGame.")).length, 0);
});

test("Native inventory and equipment references resolve without assigning meaning to Item._1", () => {
  const items = player.inventory.inventory_items;
  const occupied = items.map((item, index) => ({ item, index })).filter(({ item }) => item.item_kind_id !== -1);
  assert.equal(items.length, 96);
  assert.equal(occupied.length, 2);
  assert.deepEqual(occupied.map(({ index, item }) => [index, module.entities.item_kinds[item.item_kind_id]?.id]), [
    [7, "itm_smoked_fish"], [8, "itm_book_wound_treatment_reference"],
  ]);
  assert.equal(module.entities.item_kinds[0].id, "itm_no_item");
  assert.ok(items.every((item) => item.item_kind_id === -1 || module.entities.item_kinds[item.item_kind_id]));
  assert.ok(items.every((item) => Object.hasOwn(item, "_1")));
  assert.ok(Object.values(player.inventory.equipped_items).every((item) =>
    item.item_kind_id === -1 || module.entities.item_kinds[item.item_kind_id]));
  assert.equal(Object.keys(player.inventory.equipped_items).length, 10);
  assert.ok(Object.values(player.inventory.equipped_items).every((item) =>
    gameEnums.ItemModifier.some((entry) => entry.value === item.modifier)));
  assert.equal(player.inventory.inventory_items.filter(({ item_kind_id }) => item_kind_id === -1).length, 94);
});

test("relationship and party scans report current data without repairing asymmetric or short records", () => {
  const presentParties = game.parties.items.filter((party) => party.present);
  const absentCount = game.parties.items.length - presentParties.length;
  assert.equal(game.parties.items.length, 480);
  assert.equal(presentParties.length, 453);
  assert.equal(absentCount, 27);
  assert.equal(playerParty.stacks.length, 1);

  const factionAsymmetries = [];
  for (let from = 0; from < game.factions.length; from += 1) {
    for (let to = from + 1; to < game.factions.length; to += 1) {
      const forward = game.factions[from].relations[to].value;
      const reverse = game.factions[to].relations[from].value;
      if (forward !== reverse) factionAsymmetries.push({ from, to, forward, reverse });
    }
  }
  assert.equal(factionAsymmetries.length, 0, "this fixture happens to have matching factions rows; that is not a universal symmetry rule");

  const troopAsymmetries = [];
  let comparableTroopPairs = 0;
  const relationReservedStart = 165;
  const nativeHeroGroupEnd = 462;
  for (let from = relationReservedStart; from <= nativeHeroGroupEnd; from += 1) {
    for (let to = from + 1; to <= nativeHeroGroupEnd; to += 1) {
      const forward = game.troops[from]?.slots[to];
      const reverse = game.troops[to]?.slots[from];
      if (forward === undefined || reverse === undefined) continue;
      comparableTroopPairs += 1;
      if (forward !== reverse) troopAsymmetries.push({ from, to, forward, reverse });
    }
  }
  assert.ok(comparableTroopPairs > 0);
  assert.equal(troopAsymmetries.length, 0, "the fixture's comparable Native hero relation slots are symmetric");

  const centerGroups = [
    { pattern: /^p_town_\d+$/, type: 3 },
    { pattern: /^p_castle_\d+$/, type: 2 },
    { pattern: /^p_village_\d+$/, type: 4 },
  ];
  const centerRows = centerGroups.flatMap(({ pattern, type }) => module.entities.parties
    .filter(({ id }) => pattern.test(id)).map(({ index, id }) => ({ index, id, type })));
  assert.equal(centerRows.length, 180);
  let ownerless = 0;
  let invalidOwners = 0;
  let ownerFactionMismatches = 0;
  let invalidVillageBounds = 0;
  let enterpriseCandidates = 0;
  for (const center of centerRows) {
    const record = game.parties.items[center.index];
    assert.equal(record.present, true, `${center.id} must resolve to a present save party`);
    assert.equal(record.slots[0], BigInt(center.type), `${center.id} party type must match its Native symbol group`);
    const owner = Number(record.slots[7]);
    if (owner === -1) ownerless += 1;
    else if (!game.troops[owner]) invalidOwners += 1;
    else if (game.troops[owner].inventory?.faction_id != null && record.faction_id != null && game.troops[owner].inventory.faction_id !== record.faction_id) ownerFactionMismatches += 1;
    if (center.type === 4) {
      const boundCenter = Number(record.slots[120]);
      if (boundCenter < 0 || game.parties.items[boundCenter]?.present !== true) invalidVillageBounds += 1;
    }
    if (center.type !== 4 && Array.from({ length: 6 }, (_, offset) => record.slots[137 + offset]).some((value) => value !== 0n)) enterpriseCandidates += 1;
  }
  assert.equal(ownerless, 6);
  assert.equal(invalidOwners, 0);
  assert.equal(ownerFactionMismatches, 0);
  assert.equal(invalidVillageBounds, 0);
  assert.equal(enterpriseCandidates, 0, "no nonzero enterprise slots were found; this does not establish a zero sentinel");

  const nativeRelationReservedStart = 165;
  assert.ok(playerIndex < nativeRelationReservedStart);
  assert.ok(player.slots.length < module.entities.troops.length, "short slot records must remain short");
  assert.throws(() => {
    const editor = new EditorSession({ game: structuredClone(game), schema: savedGameSchema, schemas: allRecordSchemas, module });
    editor.apply(["troops", playerIndex, "slots", 300], 1n);
  }, /Unknown editable path/);
  assert.equal(player.slots.length, 256, "an attempted out-of-range access must not expand the source record");
});

test("Troop level and header player_level serialize as distinct fields", () => {
  const editedGame = structuredClone(game);
  const session = new EditorSession({ game: editedGame, schema: savedGameSchema, schemas: allRecordSchemas, module });
  session.apply(["troops", playerIndex, "level"], player.level + 1);
  const reopened = parseSavedGame(serializeSavedGame(editedGame, module), module).game;
  assert.equal(reopened.troops[playerIndex].level, player.level + 1);
  assert.equal(reopened.header.player_level, game.header.player_level);
});

test("controlled Native field edits serialize, reparse, undo and redo through EditorSession", () => {
  const editedGame = structuredClone(game);
  const session = new EditorSession({ game: editedGame, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const edits = [
    { path: ["troops", playerIndex, "inventory", "gold"], value: player.inventory.gold + 41 },
    { path: ["troops", playerIndex, "attributes", "strength"], value: player.attributes.strength + 1 },
    { path: ["troops", playerIndex, "attribute_points"], value: player.attribute_points + 1 },
    { path: ["troops", playerIndex, "skill_points"], value: player.skill_points + 1 },
    { path: ["troops", playerIndex, "proficiency_points"], value: player.proficiency_points + 1 },
    { path: ["troops", playerIndex, "slots", 7], value: player.slots[7] + 1n },
    { path: ["global_variables", globalIndex("player_honor")], value: globalValue("player_honor") + 1n },
    { path: ["global_variables", globalIndex("player_right_to_rule")], value: globalValue("player_right_to_rule") + 1n },
  ];
  for (const edit of edits) session.apply(edit.path, edit.value);
  assert.equal(session.validateChanges().length, 0);
  assert.equal(session.canUndo, true);

  const output = serializeSavedGame(editedGame, module);
  const reopened = parseSavedGame(output, module).game;
  assert.equal(reopened.troops[playerIndex].inventory.gold, player.inventory.gold + 41);
  assert.equal(reopened.troops[playerIndex].attributes.strength, player.attributes.strength + 1);
  assert.equal(reopened.troops[playerIndex].attribute_points, player.attribute_points + 1);
  assert.equal(reopened.troops[playerIndex].skill_points, player.skill_points + 1);
  assert.equal(reopened.troops[playerIndex].proficiency_points, player.proficiency_points + 1);
  assert.equal(reopened.troops[playerIndex].slots[7], player.slots[7] + 1n);
  assert.equal(reopened.global_variables[globalIndex("player_honor")], globalValue("player_honor") + 1n);
  assert.equal(reopened.global_variables[globalIndex("player_right_to_rule")], globalValue("player_right_to_rule") + 1n);
  for (let i = 0; i < player.slots.length; i += 1) {
    if (i !== 7) assert.equal(reopened.troops[playerIndex].slots[i], player.slots[i], `unrelated troop slot ${i} changed`);
  }
  const editedGlobalIndexes = new Set([globalIndex("player_honor"), globalIndex("player_right_to_rule")]);
  for (let i = 0; i < game.global_variables.length; i += 1) {
    if (!editedGlobalIndexes.has(i)) assert.equal(reopened.global_variables[i], game.global_variables[i], `unrelated global variable ${i} changed`);
  }
  assert.equal(verifySaveRoundTrip(output, module).equal, true);

  const ranges = roundTrip.parsed.context.fieldRanges;
  const allowedPaths = new Set(edits.map(({ path }) => {
    if (path[0] === "global_variables") return "global_variables";
    const last = path.at(-1);
    const isArrayItem = Number.isInteger(last);
    return (isArrayItem ? path.slice(0, -1) : path).map(String).join(".");
  }));
  for (let offset = 0; offset < saveBytes.length; offset += 1) {
    if (saveBytes[offset] === output[offset]) continue;
    const containing = ranges.filter(({ start, end }) => offset >= start && offset < end)
      .sort((a, b) => (a.end - a.start) - (b.end - b.start));
    assert.ok(containing.length > 0, `changed byte ${offset} has no schema field mapping`);
    const leaf = containing[0];
    assert.ok(allowedPaths.has(leaf.path), `unexpected changed byte ${offset} in ${leaf.path}`);
  }

  for (let i = 0; i < edits.length; i += 1) assert.equal(session.undo(), true);
  assert.equal(compareBytes(saveBytes, serializeSavedGame(editedGame, module)).equal, true);
  for (let i = 0; i < edits.length; i += 1) assert.equal(session.redo(), true);
  assert.equal(compareBytes(output, serializeSavedGame(editedGame, module)).equal, true);
});
