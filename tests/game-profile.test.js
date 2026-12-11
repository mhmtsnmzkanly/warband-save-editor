import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseWmmx } from "../src/js/wmmx.js";
import { verifySaveRoundTrip } from "../src/js/save.js";
import { createProfileRegistry } from "../src/js/game/profiles/registry.js";
import { CAPABILITY_STATUSES } from "../src/js/game/profiles/capabilities.js";
import { fingerprintIds, sha256Hex } from "../src/js/game/profiles/compatibility.js";
import { gameProfileRegistry, nativeProfile } from "../src/js/game/profiles/index.js";

const nativeDir = "tests/fixtures/native_sav_and_module";
const bigDiffDir = "big-diff-module";
async function readModule(directory, metadataText = null) {
  const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(directory, name)))));
  const parsed = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, texts[index]])), { metadataText });
  assert.equal(parsed.ok, true);
  return parsed.module;
}
const nativeWmmxText = await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8");
const nativeModule = await readModule(nativeDir, nativeWmmxText);
const nativeSave = new Uint8Array(await readFile(join(nativeDir, "sg00.sav")));
const nativeGame = verifySaveRoundTrip(nativeSave, nativeModule).parsed.game;
const bigDiffModule = await readModule(bigDiffDir);
const bigDiffSave = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
const bigDiffGame = verifySaveRoundTrip(bigDiffSave, bigDiffModule).parsed.game;

test("profile registry validates, stores immutable definitions and rejects duplicate IDs", () => {
  const registry = createProfileRegistry({ evaluateCompatibility: () => ({ state: "UNKNOWN", matchedDependencies: [] }) });
  const definition = { id: "test", title: "Test", version: "1", source: { version: "1" }, identities: {}, slots: {}, enums: {}, referenceTables: {}, compatibility: { gameVersions: [], moduleVersions: [], moduleNames: [], metadataNames: [], metadataVersions: [] }, capabilities: [] };
  const stored = registry.register(definition);
  assert.equal(registry.get("test"), stored);
  assert.deepEqual(registry.list().map(({ id }) => id), ["test"]);
  assert.throws(() => registry.register(definition), /already registered/);
  assert.throws(() => registry.register({ ...definition, id: "bad space" }), /Invalid profile/);
  assert.deepEqual(registry.validate({ id: "invalid" }).length > 0, true);
  assert.equal(registry.evaluate({ profileId: "missing" }).compatibility.state, "UNKNOWN");
  assert.throws(() => { stored.source.version = "2"; }, TypeError);
});

test("Native profile contains source-verified identities, slot/global definitions and bounded evidence", () => {
  assert.equal(nativeProfile.identities.troops.player.id, "trp_player");
  assert.equal(nativeProfile.identities.parties.mainParty.id, "p_main_party");
  assert.equal(nativeProfile.identities.factions.playerFaction.id, "fac_player_faction");
  assert.equal(nativeProfile.identities.factions.playerSupportersFaction.id, "fac_player_supporters_faction");
  assert.equal(nativeProfile.identities.variables.playerHonor.id, "player_honor");
  assert.equal(nativeProfile.identities.variables.playerRightToRule.id, "player_right_to_rule");
  assert.equal(nativeProfile.identities.variables.playersKingdom.id, "players_kingdom");
  assert.equal(nativeProfile.slots.troop.relationsReservedStart.value, 165);
  assert.equal(nativeProfile.slots.enterprise.daysUntilComplete.value, 139);
  assert.equal(nativeProfile.enums.factionState.sfs_active.value, 0);
  assert.equal(Object.isFrozen(nativeProfile.slots.troop), true);
  assert.ok(nativeProfile.capabilities.length >= 30);
  assert.ok(nativeProfile.capabilities.every(({ evidence }) => !evidence.includes("IN_GAME_VERIFIED")));
  assert.equal(nativeProfile.capabilities.find(({ id }) => id === "inventory.usable-capacity").status, CAPABILITY_STATUSES.NEEDS_RESEARCH);
});

test("Native reference fixture is partial because module.ini and WMMX identities differ", () => {
  const result = gameProfileRegistry.evaluate({ profileId: "native", game: nativeGame, module: nativeModule, metadata: nativeModule.metadata });
  assert.equal(result.compatibility.state, "PARTIAL_MATCH");
  assert.ok(result.compatibility.matched.some(({ kind, table }) => kind === "table" && table === "troops"));
  assert.ok(result.compatibility.mismatched.some(({ kind, actual }) => kind === "module-name" && actual === "Calradia"));
  assert.ok(result.compatibility.warnings.some((warning) => warning.includes("Calradia")));
  assert.equal(result.capabilities.get("player.gold").enabled, true);
  assert.equal(result.capabilities.get("inventory.usable-capacity").enabled, false);
  assert.equal(result.capabilities.get("player.gold").status, "EDIT_PIPELINE_VERIFIED");
});

test("complete reference labels and matching versions produce MATCHED_REFERENCE", () => {
  const matchingModule = { ...nativeModule, settings: { ...nativeModule.settings, module_name: "Native" } };
  const result = gameProfileRegistry.evaluate({ profileId: "native", game: nativeGame, module: matchingModule, metadata: nativeModule.metadata });
  assert.equal(result.compatibility.state, "MATCHED_REFERENCE");
  assert.equal(result.compatibility.mismatched.length, 0);
  assert.ok(result.compatibility.summary.includes("not proof"));
});

test("Big Diff and same-version different modules never pass Native identity checks", () => {
  const result = gameProfileRegistry.evaluate({ profileId: "native", game: bigDiffGame, module: bigDiffModule, metadata: null });
  assert.equal(result.compatibility.state, "MISMATCH");
  assert.equal(bigDiffGame.header.module_version, nativeGame.header.module_version);
  assert.ok(result.compatibility.mismatched.some(({ kind, table }) => kind === "table" && table === "troops"));
  assert.equal(result.capabilities.get("player.gold").enabled, false);
});

test("compatibility rejects altered ID order even when table counts are unchanged", () => {
  const altered = { ...nativeModule, entities: { ...nativeModule.entities, troops: [...nativeModule.entities.troops] } };
  [altered.entities.troops[0], altered.entities.troops[1]] = [altered.entities.troops[1], altered.entities.troops[0]];
  const result = gameProfileRegistry.evaluate({ profileId: "native", game: nativeGame, module: altered, metadata: nativeModule.metadata });
  assert.equal(altered.entities.troops.length, nativeModule.entities.troops.length);
  assert.equal(result.compatibility.state, "MISMATCH");
  assert.ok(result.compatibility.mismatched.some(({ kind, table, actualCount }) => kind === "table" && table === "troops" && actualCount === 1072));
});

test("missing identity, missing metadata and module name/version conflicts are separately reported", () => {
  const missingSymbol = { ...nativeModule, entities: { ...nativeModule.entities, troops: nativeModule.entities.troops.filter(({ id }) => id !== "trp_player") } };
  const missing = gameProfileRegistry.evaluate({ profileId: "native", game: nativeGame, module: missingSymbol, metadata: null });
  assert.equal(missing.compatibility.state, "MISMATCH");
  assert.ok(missing.compatibility.warnings.some((warning) => warning.includes("WMMX metadata is absent")));
  const noMetadata = gameProfileRegistry.evaluate({ profileId: "native", game: nativeGame, module: nativeModule, metadata: null });
  assert.equal(noMetadata.compatibility.state, "PARTIAL_MATCH");
  const wrongVersionModule = { ...nativeModule, settings: { ...nativeModule.settings, module_name: "Native" } };
  const wrongVersionGame = { ...nativeGame, header: { ...nativeGame.header, module_version: 55 } };
  const wrongVersion = gameProfileRegistry.evaluate({ profileId: "native", game: wrongVersionGame, module: wrongVersionModule, metadata: nativeModule.metadata });
  assert.equal(wrongVersion.compatibility.state, "MISMATCH");
  assert.ok(wrongVersion.compatibility.mismatched.some(({ kind }) => kind === "module-version"));
});

test("ID sequence fingerprints are standard SHA-256 in Node", () => {
  assert.equal(sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(fingerprintIds(["a", "b"]), sha256Hex("a\nb"));
});
