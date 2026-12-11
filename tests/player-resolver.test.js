import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext, createResolverContextManager } from "../src/js/game/resolvers/context.js";
import { RESOLUTION_STATUS, readSlot, resolveGlobalVariable, resolveIndexedReference, resolveSlotFromProfile, resolveSymbolicReference } from "../src/js/game/resolvers/references.js";
import { createPlayerResolver } from "../src/js/game/resolvers/player.js";
import { createInventoryResolver } from "../src/js/game/resolvers/inventory.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const nativeDir = "tests/fixtures/native_sav_and_module";
const nativeSaveBytes = new Uint8Array(await readFile(join(nativeDir, "sg00.sav")));
const nativeMetadata = await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8");
const nativeTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(nativeDir, name)))));
const nativeModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, nativeTexts[index]])), { metadataText: nativeMetadata }).module;
const nativeGame = verifySaveRoundTrip(nativeSaveBytes, nativeModule).parsed.game;
const bigDiffDir = "big-diff-module";
const bigDiffTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(bigDiffDir, name)))));
const bigDiffModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, bigDiffTexts[index]]))).module;
const bigDiffGame = verifySaveRoundTrip(new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav")), bigDiffModule).parsed.game;
const makeEvaluation = (game = nativeGame, module = nativeModule, metadata = module.metadata, profileId = "native") => gameProfileRegistry.evaluate({ profileId, game, module, metadata });
const makeContext = (game = nativeGame, module = nativeModule, evaluation = makeEvaluation(game, module), metadata = module.metadata) => createResolverContext({ game, module, metadata, profileEvaluation: evaluation });
const playerResolver = (context) => createPlayerResolver(context);
const inventoryResolver = (context) => createInventoryResolver(context);
const clone = (value) => structuredClone(value);

test("Native player identity resolves from symbols, save records, stack membership and name precedence", () => {
  const resolver = playerResolver(makeContext());
  const result = resolver.getIdentity();
  assert.equal(result.status, "CONDITIONAL");
  assert.deepEqual(result.value, { troopIndex: 0, symbolicId: "trp_player", displayName: "LunaGPT6", party: { index: 0, symbolicId: "p_main_party" } });
  assert.equal(result.sources.displayName[0].source, "parties.items[p_main_party].name");
  assert.equal(result.sources.stackCheck.matched, true);
  assert.equal(result.compatibility, "PARTIAL_MATCH");
  const renamed = clone(nativeGame);
  renamed.troops[0].renamed = { value: true, raw: 1 };
  renamed.troops[0].name = { value: "Troop Override" };
  const override = playerResolver(makeContext(renamed)).getIdentity();
  assert.equal(override.value.displayName, "Troop Override");
  assert.equal(override.sources.displayName[0].source, "troop.name");
});

test("player character returns stored stats, packed skills, reputation and cautious political data", () => {
  const result = playerResolver(makeContext()).getCharacter();
  assert.equal(result.status, "CONDITIONAL");
  assert.equal(result.value.gold.value, 280);
  assert.deepEqual(Object.fromEntries(Object.entries(result.value.attributes).map(([key, field]) => [key, field.value])), { strength: 9, agility: 7, intelligence: 9, charisma: 9 });
  assert.equal(result.value.points.attribute.value, 0);
  assert.equal(result.value.points.skill.value, 0);
  assert.equal(result.value.points.proficiency.value, 0);
  assert.equal(result.value.development.troopLevel.value, 1);
  assert.equal(result.value.development.headerLevel.value, 1);
  assert.equal(result.value.development.experience.value, 207);
  assert.equal(result.value.development.storedHealth.value, 48);
  assert.ok(result.value.development.skills.some(({ id, value }) => id === "skl_leadership" && value > 0));
  assert.ok(result.value.development.proficiencies.some(({ id }) => id === "wpt_firearm"));
  assert.equal(result.value.reputation.renown.value, 100n);
  assert.equal(result.value.reputation.honor.value, 3n);
  assert.equal(result.value.reputation.rightToRule.value, 0n);
  assert.equal(result.value.political.playersKingdom.value, 0n);
  assert.match(result.value.political.playersKingdom.interpretation, /not interpreted as independent ruler/);
  assert.equal(result.value.political.storedTroopFaction.value.symbol, "fac_player_faction");
});

test("skill/proficiency resolvers retain reserved and raw source fields", () => {
  const resolver = playerResolver(makeContext());
  const skills = resolver.getSkills();
  const proficiencies = resolver.getProficiencies();
  assert.ok(skills.value.some(({ field, reserved, value }) => field === "reserved_1" && reserved && value !== undefined));
  assert.ok(proficiencies.value.some(({ id, value }) => id === "wpt_firearm" && typeof value === "number"));
  assert.ok(skills.value.every(({ sourcePath }) => sourcePath?.startsWith("troops.0.skills.")));
});

test("inventory separates -1 empty sentinel from itm_no_item and preserves all raw item fields", () => {
  const context = makeContext();
  const inventory = inventoryResolver(context).getInventory();
  assert.equal(inventory.status, "CONDITIONAL");
  assert.equal(inventory.value.serializedSlotCount, 96);
  assert.equal(inventory.value.occupiedCount, 2);
  assert.equal(inventory.value.usableCapacity.status, "UNKNOWN");
  assert.equal(inventory.value.slots[0].empty, true);
  assert.equal(inventory.value.slots[0].itemKindIndex, -1);
  assert.equal(inventory.value.slots[7].symbolicId, "itm_smoked_fish");
  assert.equal(inventory.value.slots[8].symbolicId, "itm_book_wound_treatment_reference");
  assert.ok(Object.hasOwn(inventory.value.slots[7], "itemField1Raw"));
  const noItemClone = clone(nativeGame);
  noItemClone.troops[0].inventory.inventory_items[0].item_kind_id = 0;
  const noItem = inventoryResolver(makeContext(noItemClone)).getInventory().value.slots[0];
  assert.equal(noItem.empty, false);
  assert.equal(noItem.symbolicId, "itm_no_item");
  assert.equal(noItem.displayName, "INVALID_ITEM");
});

test("equipment maps all ten save fields, keeps modifiers, and reports food-slot configuration", () => {
  const equipment = inventoryResolver(makeContext()).getEquipment();
  assert.equal(equipment.status, "CONDITIONAL");
  assert.deepEqual(equipment.value.slotOrder, ["weapon_1", "weapon_2", "weapon_3", "weapon_4", "head", "body", "gloves", "foot", "horse", "food"]);
  assert.equal(equipment.value.slots.weapon_1.symbolicId, "itm_hunting_crossbow");
  assert.equal(equipment.value.slots.weapon_1.modifier.symbol, "imod_plain");
  assert.equal(equipment.value.slots.weapon_3.modifier.symbol, "imod_rusty");
  assert.equal(equipment.value.slots.weapon_4.modifier.symbol, "imod_battered");
  assert.equal(equipment.value.slots.food.activation.configuredDisabled, true);
  assert.equal(equipment.value.slots.food.activation.sourcePath, "module.ini.disable_food_slot");
  assert.equal(Object.keys(equipment.value.slots).length, 10);
});

test("reference helpers enforce namespace, bounds, optional party presence, slots and BigInt", () => {
  const context = makeContext();
  assert.equal(resolveSymbolicReference(context, "troops", "trp_player").index, 0);
  assert.equal(resolveSymbolicReference(context, "factions", "fac_player_faction").index, 13);
  assert.equal(resolveSymbolicReference(context, "parties", "p_main_party").index, 0);
  assert.equal(resolveSymbolicReference(context, "variables", "player_honor").value, 3n);
  assert.equal(resolveSymbolicReference(context, "item_kinds", "itm_no_item").index, 0);
  assert.equal(resolveIndexedReference(context, "factions", 99).status, RESOLUTION_STATUS.INVALID_REFERENCE);
  assert.equal(resolveGlobalVariable(context, "missing_variable").status, RESOLUTION_STATUS.INVALID_REFERENCE);
  assert.deepEqual(readSlot([1n], 0), { status: "RESOLVED", value: 1n });
  assert.equal(readSlot([1n], 3).status, "UNAVAILABLE");
  assert.equal(resolveSlotFromProfile(context, { slots: [1n] }, "troop", "renown", { capabilityId: "player.renown" }).status, "UNAVAILABLE");
  const absentGame = clone(nativeGame); absentGame.parties.items[0].present = false;
  assert.equal(resolveIndexedReference(makeContext(absentGame), "parties", 0).status, "UNAVAILABLE");
});

test("identity refuses missing symbols, absent parties, missing player stack and profile mismatch", () => {
  const resolver = playerResolver(makeContext());
  const missingTroops = { ...nativeModule, entities: { ...nativeModule.entities, troops: nativeModule.entities.troops.filter(({ id }) => id !== "trp_player") } };
  const missingRef = resolveSymbolicReference(makeContext(nativeGame, missingTroops, makeEvaluation(nativeGame, missingTroops)), "troops", "trp_player");
  assert.equal(missingRef.status, RESOLUTION_STATUS.INVALID_REFERENCE);
  const missingParties = { ...nativeModule, entities: { ...nativeModule.entities, parties: nativeModule.entities.parties.filter(({ id }) => id !== "p_main_party") } };
  assert.equal(resolveSymbolicReference(makeContext(nativeGame, missingParties, makeEvaluation(nativeGame, missingParties)), "parties", "p_main_party").status, RESOLUTION_STATUS.INVALID_REFERENCE);
  const absentGame = clone(nativeGame); absentGame.parties.items[0].present = false;
  assert.equal(playerResolver(makeContext(absentGame)).getIdentity().status, "UNAVAILABLE");
  const noStackGame = clone(nativeGame); noStackGame.parties.items[0].stacks = [];
  assert.equal(playerResolver(makeContext(noStackGame)).getIdentity().status, "INVALID_REFERENCE");
  assert.equal(resolver.getIdentity().status, "CONDITIONAL");
  assert.equal(playerResolver(makeContext(nativeGame, nativeModule, makeEvaluation(nativeGame, nativeModule, null, "unknown-profile"))).getIdentity().status, "UNAVAILABLE");
  const mismatchedModule = { ...nativeModule, entities: { ...nativeModule.entities, troops: [...nativeModule.entities.troops].reverse() } };
  const mismatchEvaluation = makeEvaluation(nativeGame, mismatchedModule);
  assert.equal(mismatchEvaluation.compatibility.state, "MISMATCH");
  assert.equal(playerResolver(makeContext(nativeGame, mismatchedModule, mismatchEvaluation)).getIdentity().status, "UNAVAILABLE");
  assert.equal(resolveSlotFromProfile(makeContext(nativeGame, mismatchedModule, mismatchEvaluation), nativeGame.troops[0], "troop", "renown", { capabilityId: "player.renown" }).status, "UNAVAILABLE");
  const bigDiffEvaluation = makeEvaluation(bigDiffGame, bigDiffModule, null);
  assert.equal(bigDiffEvaluation.compatibility.state, "MISMATCH");
  assert.equal(playerResolver(makeContext(bigDiffGame, bigDiffModule, bigDiffEvaluation, null)).getIdentity().status, "UNAVAILABLE");
});

test("missing WMMX remains a partial profile result and still records source limitations", () => {
  const evaluation = makeEvaluation(nativeGame, nativeModule, null);
  assert.equal(evaluation.compatibility.state, "PARTIAL_MATCH");
  assert.ok(evaluation.compatibility.warnings.some((warning) => warning.includes("WMMX metadata is absent")));
  const identity = playerResolver(makeContext(nativeGame, nativeModule, evaluation, null)).getIdentity();
  assert.equal(identity.status, "CONDITIONAL");
  assert.ok(identity.limitations.some((warning) => warning.includes("WMMX metadata is absent")));
});

test("missing inventory, short slots, missing globals and invalid items remain explicit", () => {
  const noInventory = clone(nativeGame); delete noInventory.troops[0].inventory;
  const noInventoryContext = makeContext(noInventory);
  assert.equal(inventoryResolver(noInventoryContext).getInventory().status, "UNAVAILABLE");
  assert.equal(playerResolver(noInventoryContext).getCharacter().value.gold.status, "UNAVAILABLE");

  const shortSlots = clone(nativeGame); shortSlots.troops[0].slots = [1n];
  const reputation = playerResolver(makeContext(shortSlots)).getReputation();
  assert.equal(reputation.value.renown.status, "UNAVAILABLE");
  assert.match(reputation.value.renown.resolutionReason, /outside/);
  assert.equal(shortSlots.troops[0].slots.length, 1);

  const invalidItem = clone(nativeGame); invalidItem.troops[0].inventory.inventory_items[0].item_kind_id = 9999;
  const bad = inventoryResolver(makeContext(invalidItem)).getInventory().value.slots[0];
  assert.equal(bad.status, "INVALID_REFERENCE");
  assert.equal(bad.empty, false);
  assert.equal(bad.symbolicId, undefined);

  const missingVariableModule = { ...nativeModule, variables: nativeModule.variables.filter(({ id }) => id !== "player_honor") };
  const missingVariable = resolveGlobalVariable(makeContext(nativeGame, missingVariableModule, makeEvaluation(nativeGame, missingVariableModule)), "player_honor");
  assert.equal(missingVariable.status, "INVALID_REFERENCE");
});

test("header and troop levels remain separate and mismatches are reported", () => {
  const changed = clone(nativeGame); changed.header.player_level = 9;
  const result = playerResolver(makeContext(changed)).getCharacter();
  assert.equal(result.value.development.troopLevel.value, 1);
  assert.equal(result.value.development.headerLevel.value, 9);
  assert.ok(result.issues.some((issue) => issue.includes("differ")));
});

test("resolvers are read-only and follow EditorSession edits, undo and redo without byte drift", () => {
  const game = clone(nativeGame);
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module: nativeModule });
  const context = makeContext(game);
  const player = playerResolver(context), inventory = inventoryResolver(context);
  const before = serializeSavedGame(game, nativeModule);
  assert.throws(() => { context.snapshot.game.troops[0].inventory.gold = 999; }, /read-only/);
  assert.throws(() => context.snapshot.game.troops.push({}), /read-only/);
  assert.equal(context.snapshot.profileEvaluation.capabilities.set, undefined);
  player.getCharacter(); player.getSkills(); player.getProficiencies(); player.getReputation(); player.getPoliticalStatus(); inventory.getInventory(); inventory.getEquipment();
  assert.equal(editor.isDirty, false); assert.equal(editor.canUndo, false);
  assert.deepEqual(serializeSavedGame(game, nativeModule), before);
  editor.apply(["troops", "0", "inventory", "gold"], 321);
  assert.equal(player.getCharacter().value.gold.value, 321);
  assert.equal(editor.isDirty, true); assert.equal(editor.canUndo, true);
  assert.equal(editor.undo(), true); assert.equal(player.getCharacter().value.gold.value, 280);
  assert.equal(editor.redo(), true); assert.equal(player.getCharacter().value.gold.value, 321);
});

test("context replacement invalidates old resolvers and never carries prior save data", () => {
  const manager = createResolverContextManager();
  const first = manager.activate({ game: nativeGame, module: nativeModule, profileEvaluation: makeEvaluation() });
  const oldResolver = playerResolver(first);
  assert.equal(oldResolver.getIdentity().value.displayName, "LunaGPT6");
  const nextGame = clone(nativeGame); nextGame.troops[0].inventory.gold = 999;
  const second = manager.activate({ game: nextGame, module: nativeModule, profileEvaluation: makeEvaluation(nextGame) });
  assert.equal(first.active, false);
  assert.equal(oldResolver.getCharacter().status, "UNAVAILABLE");
  assert.equal(playerResolver(second).getCharacter().value.gold.value, 999);
  manager.clear(); assert.equal(second.active, false);
});
