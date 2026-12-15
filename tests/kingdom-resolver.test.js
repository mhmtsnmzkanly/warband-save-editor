import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext, createResolverContextManager } from "../src/js/game/resolvers/context.js";
import { createKingdomResolver } from "../src/js/game/resolvers/kingdoms.js";
import { createCharacterResolver } from "../src/js/game/resolvers/characters.js";
import { createSettlementResolver } from "../src/js/game/resolvers/settlements.js";
import { findModuleIndex } from "../src/js/game/resolvers/references.js";

const dir = "tests/fixtures/native_sav_and_module";
const saveBytes = new Uint8Array(await readFile(`${dir}/sg00.sav`));
const metadataText = await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8");
const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`${dir}/${name}`))));
const nativeModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, texts[index]])), { metadataText }).module;
const nativeGame = verifySaveRoundTrip(saveBytes, nativeModule).parsed.game;
const evaluation = (game = nativeGame, module = nativeModule) => gameProfileRegistry.evaluate({ profileId: "native", game, module, metadata: module.metadata });
const context = (game = nativeGame, module = nativeModule, profileEvaluation = evaluation(game, module)) => createResolverContext({ game, module, metadata: module.metadata, profileEvaluation });
const clone = (value) => structuredClone(value);

test("Native troop table exposes source faction separately from saved current faction", () => {
  const player = nativeModule.entities.troops[findModuleIndex(nativeModule, "troops", "trp_player")];
  const lord = nativeModule.entities.troops[findModuleIndex(nativeModule, "troops", "trp_kingdom_1_lord")];
  assert.equal(player.staticFactionIndex, findModuleIndex(nativeModule, "factions", "fac_player_faction"));
  assert.equal(lord.staticFactionIndex, findModuleIndex(nativeModule, "factions", "fac_kingdom_1"));
  const resolved = createCharacterResolver(context()).getCharacter(lord.index).value;
  assert.equal(resolved.staticIdentity.moduleFaction.value.symbol, "fac_kingdom_1");
  assert.equal(resolved.currentFaction.value.symbol, "fac_kingdom_1");
  assert.notEqual(resolved.staticIdentity.moduleFaction.sourceType, "save");
  assert.match(resolved.currentFaction.interpretation, /not establish/i);
});

test("Native kingdom classification uses symbolic boundaries and keeps player factions distinct", () => {
  const resolver = createKingdomResolver(context());
  const kingdoms = resolver.listKingdoms();
  assert.equal(kingdoms.status, "CONDITIONAL");
  assert.equal(kingdoms.value.length, 7); // supporters faction + six NPC kingdom rows
  assert.equal(kingdoms.value.filter((row) => row.classification === "npc-kingdom").length, 6);
  assert.equal(resolver.classifyFaction("fac_player_faction").value.classification, "player-faction");
  assert.equal(resolver.classifyFaction("fac_player_supporters_faction").value.classification, "player-supporters-faction");
  assert.equal(resolver.classifyFaction("fac_kingdom_1").value.state.value, "active");
  assert.equal(resolver.classifyFaction("fac_player_supporters_faction").value.state.value, "inactive");
  assert.equal(resolver.classifyFaction("fac_commoners").value.isKingdomFamily, false);
});

test("Native rulers and unassigned marshals are resolved through faction slots", () => {
  const resolver = createKingdomResolver(context());
  const ruler = resolver.getRuler("fac_kingdom_1");
  assert.equal(ruler.value.reference.index, 210);
  assert.equal(ruler.value.reference.symbol, "trp_kingdom_1_lord");
  assert.equal(ruler.status, "CONDITIONAL");
  const marshal = resolver.getMarshal("fac_kingdom_1");
  assert.equal(marshal.status, "UNKNOWN");
  assert.equal(marshal.value.assigned, false);
  assert.equal(resolver.getRuler("fac_player_supporters_faction").value.reference.symbol, "trp_player");
});

test("missing, invalid and sentinel leader and marshal values remain distinct", () => {
  const game = clone(nativeGame);
  const faction = findModuleIndex(nativeModule, "factions", "fac_kingdom_1");
  const resolver = createKingdomResolver(context(game));
  const profile = evaluation().profile;
  game.factions[faction].slots[profile.slots.faction.leader.value] = -1n;
  assert.equal(resolver.getRuler(faction).status, "UNKNOWN");
  game.factions[faction].slots[profile.slots.faction.leader.value] = 99999n;
  assert.equal(resolver.getRuler(faction).status, "INVALID_REFERENCE");
  game.factions[faction].slots.length = profile.slots.faction.leader.value;
  assert.equal(resolver.getRuler(faction).status, "UNAVAILABLE");
  game.factions[faction].slots.length = profile.slots.faction.marshal.value;
  assert.equal(resolver.getMarshal(faction).status, "UNAVAILABLE");
});

test("defeated and unknown faction states are not inferred from territory count", () => {
  const game = clone(nativeGame), faction = findModuleIndex(nativeModule, "factions", "fac_kingdom_1");
  const profile = evaluation().profile;
  game.factions[faction].slots[profile.slots.faction.state.value] = 1n;
  let resolver = createKingdomResolver(context(game));
  assert.equal(resolver.classifyFaction(faction).value.classification, "defeated-kingdom");
  assert.equal(resolver.classifyFaction(faction).value.state.value, "defeated");
  game.factions[faction].slots[profile.slots.faction.state.value] = 99n;
  resolver = createKingdomResolver(context(game));
  assert.equal(resolver.classifyFaction(faction).value.state.status, "UNKNOWN");
  assert.equal(resolver.classifyFaction(faction).value.classification, "npc-kingdom");
});

test("membership remains candidate-only and does not infer political membership from static identity", () => {
  const resolver = createKingdomResolver(context());
  const kingdomIndex = findModuleIndex(nativeModule, "factions", "fac_kingdom_1");
  const members = resolver.getMembers(kingdomIndex);
  assert.deepEqual(members.value.confirmed, []);
  assert.ok(members.value.candidates.some((entry) => entry.character.symbolicId === "trp_kingdom_1_lord"));
  assert.match(members.value.coverage, /not proof/i);
  const player = resolver.getPlayerPoliticalStatus();
  assert.equal(player.value.status, "UNKNOWN");
  assert.equal(player.value.playersKingdom.rawValue, 0);
  assert.equal(player.value.storedTroopFaction.value.symbol, "fac_player_faction");
});

test("settlement resolver shares present Native center ownership candidates without asserting ownership semantics", () => {
  const resolver = createSettlementResolver(context());
  const all = resolver.listSettlements();
  assert.equal(all.status, "CONDITIONAL");
  assert.equal(all.value.settlements.length, 180);
  assert.equal(new Set(all.value.settlements.map((row) => row.reference.index)).size, 180);
  assert.equal(all.value.settlements.filter((row) => row.staticKind === "town").length, 22);
  assert.equal(all.value.settlements.filter((row) => row.staticKind === "castle").length, 48);
  assert.equal(all.value.settlements.filter((row) => row.staticKind === "village").length, 110);
  assert.equal(all.value.playerOwned.length, resolver.getPlayerOwned().value.length);
  const town = all.value.settlements.find((row) => row.staticKind === "town");
  assert.equal(resolver.getSettlement(town.reference.index).value.reference.index, town.reference.index);
  assert.ok(resolver.getOwnedByCharacter(town.owner.value?.index ?? 0).value);
  assert.match(all.value.unsupported.garrison, /WP-06/);
  assert.match(all.value.coverage, /outside this resolver/);
});

test("territory query separates current faction association from owner and bound center", () => {
  const resolver = createKingdomResolver(context());
  const result = resolver.getTerritories("fac_kingdom_1");
  assert.equal(result.status, "CONDITIONAL");
  assert.equal(result.value.counts.towns + result.value.counts.castles + result.value.counts.villages, result.value.counts.total);
  assert.ok(result.value.towns.length > 0);
  const village = result.value.villages[0];
  assert.equal(village.staticKind, "village");
  assert.ok(village.owner);
  assert.ok(village.boundCenter);
  assert.ok(result.value.towns.every((town) => town.owner.sourcePath !== town.faction.sourcePath));
});

test("territory classification preserves static/dynamic conflicts and excludes absent centers", () => {
  const game = clone(nativeGame), profile = evaluation().profile;
  const castleIndex = findModuleIndex(nativeModule, "parties", "p_castle_1");
  const factionIndex = game.parties.items[castleIndex].faction_id;
  game.parties.items[castleIndex].slots[profile.slots.party.type.value] = 3n;
  const absentIndex = findModuleIndex(nativeModule, "parties", "p_town_1");
  game.parties.items[absentIndex].present = false;
  const result = createKingdomResolver(context(game)).getTerritories(factionIndex);
  assert.ok(result.value.conflicts.some((entry) => entry.index === castleIndex && entry.staticKind === "castle" && entry.dynamicKind === "town"));
  assert.ok(!result.value.castles.some((entry) => entry.reference.index === absentIndex));
  assert.ok(result.value.absent.some((entry) => entry.index === absentIndex));
});

test("faction relationships preserve both raw directions and do not infer war from sign", () => {
  const game = clone(nativeGame);
  const first = findModuleIndex(nativeModule, "factions", "fac_kingdom_1"), second = findModuleIndex(nativeModule, "factions", "fac_kingdom_2");
  game.factions[first].relations[second] = { value: -0.75, raw: new Uint8Array([0, 0, 64, 191]) };
  game.factions[second].relations[first] = { value: 0.25, raw: new Uint8Array([0, 0, 128, 62]) };
  const relationship = createKingdomResolver(context(game)).getRelationships(first).value.find((entry) => entry.target.index === second);
  assert.equal(relationship.relation.symmetry, "ASYMMETRIC");
  assert.equal(relationship.relation.sourceToTarget.value, -0.75);
  assert.equal(relationship.relation.targetToSource.value, 0.25);
  assert.match(relationship.relation.interpretation, /not converted to engine scale or interpreted as war\/peace/);
});

test("ruler, member, territory and faction relationship summaries preserve conditional evidence", () => {
  const resolver = createKingdomResolver(context());
  const rulerRelation = resolver.getRulerRelationship(212);
  assert.equal(rulerRelation.status, "CONDITIONAL");
  assert.ok(rulerRelation.value.factionMembership);
  assert.ok(/not a complete political loyalty/.test(rulerRelation.value.interpretation));
  const relationships = resolver.getRelationships("fac_kingdom_1");
  assert.equal(relationships.value.length, 6);
  assert.ok(relationships.value.every((entry) => entry.relation.interpretation.includes("not converted")));
});

test("unknown profile and mismatched Big Diff do not expose Native kingdom semantics", async () => {
  const bigDir = "big-diff-module";
  const bigTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`${bigDir}/${name}`))));
  const bigModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, bigTexts[index]]))).module;
  const bigGame = verifySaveRoundTrip(new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav")), bigModule).parsed.game;
  const mismatch = createKingdomResolver(context(bigGame, bigModule));
  assert.equal(mismatch.listKingdoms().status, "UNAVAILABLE");
  const unknownContext = createResolverContext({ game: nativeGame, module: nativeModule, profileEvaluation: null });
  assert.equal(createKingdomResolver(unknownContext).listKingdoms().status, "UNAVAILABLE");
});

test("resolver is read-only, reflects edits and undo/redo, and old context is invalidated", () => {
  const game = clone(nativeGame), before = serializeSavedGame(game, nativeModule);
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module: nativeModule });
  const resolver = createKingdomResolver(context(game));
  const factionIndex = findModuleIndex(nativeModule, "factions", "fac_kingdom_1");
  const stateSlot = evaluation().profile.slots.faction.state.value;
  assert.equal(resolver.classifyFaction(factionIndex).value.state.value, "active");
  assert.equal(editor.isDirty, false); assert.equal(editor.canUndo, false);
  editor.apply(["factions", String(factionIndex), "slots", String(stateSlot)], 2n);
  assert.equal(resolver.classifyFaction(factionIndex).value.state.value, "inactive");
  editor.undo(); assert.equal(resolver.classifyFaction(factionIndex).value.state.value, "active");
  editor.redo(); assert.equal(resolver.classifyFaction(factionIndex).value.state.value, "inactive");
  editor.undo(); assert.deepEqual(serializeSavedGame(game, nativeModule), before);
  const manager = createResolverContextManager();
  const first = manager.activate({ game, module: nativeModule, profileEvaluation: evaluation(game, nativeModule) });
  const oldResolver = createKingdomResolver(first);
  manager.activate({ game: clone(nativeGame), module: nativeModule, profileEvaluation: evaluation() });
  assert.equal(oldResolver.listKingdoms().status, "UNAVAILABLE");
});

test("Native truce and provocation timers are directional and offset by kingdoms_begin", () => {
  const game = clone(nativeGame);
  const [start,a,b] = ["fac_player_supporters_faction","fac_kingdom_1","fac_kingdom_2"].map(id => findModuleIndex(nativeModule,"factions",id));
  game.factions[a].slots[120+b-start] = 12n;
  game.factions[b].slots[120+a-start] = 8n;
  game.factions[a].slots[130+b-start] = 3n;
  game.factions[b].slots[130+a-start] = -1n;
  const pair = createKingdomResolver(context(game)).getRelationships(a).value.find(row => row.target.index === b);
  assert.deepEqual(pair.outgoing, { truce: 12, provocation: 3 });
  assert.deepEqual(pair.incoming, { truce: 8, provocation: null });
});
