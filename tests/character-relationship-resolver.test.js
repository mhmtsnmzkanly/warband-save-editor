import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext, createResolverContextManager } from "../src/js/game/resolvers/context.js";
import { createCharacterResolver } from "../src/js/game/resolvers/characters.js";
import { createRelationshipResolver } from "../src/js/game/resolvers/relationships.js";
import { findModuleIndex } from "../src/js/game/resolvers/references.js";
import { savedGameSchema, allRecordSchemas } from "../src/js/records.js";
import { serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const nativeDir = "tests/fixtures/native_sav_and_module";
const bytes = new Uint8Array(await readFile(`${nativeDir}/sg00.sav`));
const metadataText = await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8");
const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`${nativeDir}/${name}`))));
const nativeModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, texts[index]])), { metadataText }).module;
const nativeGame = verifySaveRoundTrip(bytes, nativeModule).parsed.game;
const bigDiffDir = "big-diff-module";
const bigDiffTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`${bigDiffDir}/${name}`))));
const bigDiffModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, bigDiffTexts[index]]))).module;
const bigDiffGame = verifySaveRoundTrip(new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav")), bigDiffModule).parsed.game;
const evaluation = (game = nativeGame, module = nativeModule, metadata = module.metadata, profileId = "native") => gameProfileRegistry.evaluate({ profileId, game, module, metadata });
const context = (game = nativeGame, module = nativeModule, result = evaluation(game, module), metadata = module.metadata) => createResolverContext({ game, module, metadata, profileEvaluation: result });
const clone = (value) => structuredClone(value);

test("Native character resolver separates static group identity from current occupation and returns multi-role tags", () => {
  const resolver = createCharacterResolver(context());
  const player = resolver.getCharacter(0).value;
  const companion = resolver.getCharacter(194).value;
  const lord = resolver.getCharacter(210).value;
  const lady = resolver.getCharacter(342).value;
  assert.equal(player.displayName, "LunaGPT6");
  assert.ok(player.roleTags.includes("player"));
  assert.ok(!player.roleTags.includes("lord-vassal"));
  assert.ok(companion.staticIdentity.groups.includes("$trp_npcs"));
  assert.equal(companion.currentOccupation.value, "inactive");
  assert.ok(companion.roleTags.includes("companion"));
  assert.ok(lord.roleTags.includes("lord-vassal"));
  assert.ok(lord.roleTags.includes("ruler"));
  assert.equal(lord.currentFaction.value.symbol, "fac_kingdom_1");
  assert.ok(lady.roleTags.includes("lady"));
  assert.notEqual(lady.staticIdentity.groups[0], "lady");
  assert.equal(lord.compatibility, "PARTIAL_MATCH");
});

test("character query filters by role, name, occupation, faction and resolution without a matrix scan", () => {
  const resolver = createCharacterResolver(context());
  assert.ok(resolver.query({ role: "companion" }).value.some((record) => record.symbolicId === "trp_npc1"));
  assert.equal(resolver.query({ staticIdentity: "$trp_npcs" }).value[0].symbolicId, "trp_npc1");
  assert.ok(resolver.query({ name: "harlaus" }).value.some((record) => record.reference.index === 210));
  assert.ok(resolver.query({ occupation: "kingdom-hero" }).value.length > 0);
  assert.ok(resolver.query({ factionIndex: 15 }).value.some((record) => record.reference.index === 210));
  assert.ok(resolver.query({ staticIdentity: "$trp_kingdom_lords" }).value.length > 0);
});

test("Native player, pairwise, faction and settlement relations keep direction, paths and conditional profile status", () => {
  const resolver = createRelationshipResolver(context());
  const playerRelation = resolver.getPlayerRelation(210);
  assert.equal(playerRelation.status, "CONDITIONAL");
  assert.equal(playerRelation.value.baseRelation.value, 0);
  assert.equal(playerRelation.value.components.honor.value, 0);
  assert.equal(playerRelation.value.effectiveRelation.value, 0);
  assert.match(playerRelation.value.baseRelation.sourcePath, /troops\.210\.slots\[22\]/);
  const special = resolver.getCharacterRelation(0, 210);
  assert.equal(special.value.source.symbol, "trp_player");
  const pair = resolver.getCharacterRelation(210, 211);
  assert.equal(pair.value.sourceToTarget.value, 0);
  assert.equal(pair.value.targetToSource.value, 0);
  assert.equal(pair.value.status, "SYMMETRIC");
  const faction = resolver.getFactionRelation(15, 16);
  assert.equal(faction.value.symmetry, "SYMMETRIC");
  assert.equal(typeof faction.value.sourceToTarget.value, "number");
  const settlement = resolver.getSettlementRelation(21);
  assert.equal(settlement.value.settlement.kind, "town");
  assert.equal(settlement.value.playerRelation.value, 0);
});

test("negative non-integral honor and clamp boundaries remain unresolved instead of guessing engine arithmetic", () => {
  const game = clone(nativeGame);
  const honorIndex = findModuleIndex(nativeModule, "variables", "player_honor");
  game.global_variables[honorIndex] = -1n;
  game.troops[210].slots[52] = 7n; // lrep_upstanding
  const result = createRelationshipResolver(context(game)).getPlayerRelation(210);
  assert.equal(result.value.components.honor.status, "UNKNOWN");
  assert.equal(result.value.effectiveRelation.status, "UNKNOWN");
  game.global_variables[honorIndex] = 0n;
  game.troops[210].slots[22] = 101n;
  const boundary = createRelationshipResolver(context(game)).getPlayerRelation(210);
  assert.equal(boundary.value.effectiveRelation.status, "UNKNOWN");
});

test("asymmetric pair and faction relations are reported independently and never repaired", () => {
  const game = clone(nativeGame);
  game.troops[210].slots[211] = 17n;
  game.troops[211].slots[210] = 9n;
  game.factions[15].relations[16] = { value: 0.25, raw: new Uint8Array([0, 0, 128, 62]) };
  const beforeA = game.troops[210].slots[211], beforeB = game.troops[211].slots[210];
  const resolver = createRelationshipResolver(context(game));
  const pair = resolver.getCharacterRelation(210, 211);
  const faction = resolver.getFactionRelation(15, 16);
  assert.equal(pair.value.status, "ASYMMETRIC");
  assert.deepEqual([pair.value.sourceToTarget.value, pair.value.targetToSource.value], [17, 9]);
  assert.equal(faction.value.symmetry, "ASYMMETRIC");
  assert.deepEqual([game.troops[210].slots[211], game.troops[211].slots[210]], [beforeA, beforeB]);
});

test("missing and reserved pair slots are not treated as zero or expanded", () => {
  const game = clone(nativeGame);
  game.troops[210].slots.length = 210;
  const short = createRelationshipResolver(context(game)).getCharacterRelation(210, 211);
  assert.equal(short.status, "UNAVAILABLE");
  assert.equal(game.troops[210].slots.length, 210);
  assert.equal(createRelationshipResolver(context()).getCharacterRelation(210, 160).status, "UNSUPPORTED");
  assert.equal(createRelationshipResolver(context()).getCharacterRelation(210, 99999).status, "INVALID_REFERENCE");
});

test("faction leader link remains conditional and relation value uses the player special case when needed", () => {
  const resolver = createRelationshipResolver(context());
  const relationship = resolver.getRulerRelation(212);
  assert.equal(relationship.status, "CONDITIONAL");
  assert.ok(relationship.value || relationship.issues.length);
  const player = resolver.getRulerRelation(0);
  assert.notEqual(player.status, "RESOLVED");
});

test("Big Diff and unknown profile cannot apply Native semantic relationship rules", () => {
  const mismatch = createRelationshipResolver(context(bigDiffGame, bigDiffModule, evaluation(bigDiffGame, bigDiffModule, null))).getCharacterRelation(210, 211);
  assert.equal(mismatch.status, "UNAVAILABLE");
  const unknown = createRelationshipResolver(context(nativeGame, nativeModule, null, null)).getPlayerRelation(210);
  assert.equal(unknown.status, "UNAVAILABLE");
});

test("resolvers are read-only, follow live EditorSession undo/redo, and preserve round-trip bytes", () => {
  const game = clone(nativeGame);
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module: nativeModule });
  const resolver = createRelationshipResolver(context(game));
  const before = serializeSavedGame(game, nativeModule);
  const initial = resolver.getPlayerRelation(210).value.baseRelation.value;
  resolver.getCharacterRelation(210, 211); resolver.getFactionRelation(15, 16);
  assert.equal(editor.isDirty, false); assert.equal(editor.canUndo, false);
  assert.deepEqual(serializeSavedGame(game, nativeModule), before);
  editor.apply(["troops", "210", "slots", "22"], 13n);
  assert.equal(resolver.getPlayerRelation(210).value.baseRelation.value, 13);
  assert.equal(editor.undo(), true);
  assert.equal(resolver.getPlayerRelation(210).value.baseRelation.value, initial);
  assert.equal(editor.redo(), true);
  assert.equal(resolver.getPlayerRelation(210).value.baseRelation.value, 13);
  assert.equal(editor.undo(), true);
  assert.deepEqual(serializeSavedGame(game, nativeModule), before);
});

test("old character and relationship resolvers return unavailable after save context replacement", () => {
  const manager = createResolverContextManager();
  const first = manager.activate({ game: nativeGame, module: nativeModule, profileEvaluation: evaluation() });
  const characters = createCharacterResolver(first), relations = createRelationshipResolver(first);
  assert.equal(characters.getCharacter(210).status, "CONDITIONAL");
  manager.activate({ game: clone(nativeGame), module: nativeModule, profileEvaluation: evaluation() });
  assert.equal(characters.getCharacter(210).status, "UNAVAILABLE");
  assert.equal(relations.getFactionRelation(15, 16).status, "UNAVAILABLE");
});
