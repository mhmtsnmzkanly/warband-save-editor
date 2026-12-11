import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { createGameActionRegistry } from "../src/js/game/actions/registry.js";
import { createActionPlan } from "../src/js/game/actions/planner.js";
import { executeActionPlan } from "../src/js/game/actions/executor.js";
import { registerFactionSettlementActions, evaluateFactionPairWriteEligibility, evaluateSettlementRelationWriteEligibility } from "../src/js/game/actions/faction-settlement.js";

const fixtureDir = "tests/fixtures/native_sav_and_module";
const fixtureBytes = new Uint8Array(await readFile(join(fixtureDir, "sg00.sav")));
const fixtureHash = createHash("sha256").update(fixtureBytes).digest("hex");
const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
const nativeModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, texts[i]]))).module;
const nativeGame = parseSavedGame(fixtureBytes, nativeModule).game;
const bigDiffBytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
const bigDir = "big-diff-module";
const bigTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(bigDir, name)))));
const bigModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, bigTexts[i]]))).module;
const bigGame = parseSavedGame(bigDiffBytes, bigModule).game;
const clone = (value) => structuredClone(value);

function setup(game = clone(nativeGame), module = nativeModule, profileId = "native") {
  const evaluation = gameProfileRegistry.evaluate({ profileId, game, module, metadata: module.metadata ?? null });
  const context = createResolverContext({ game, module, metadata: module.metadata ?? null, profileEvaluation: evaluation });
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const actions = registerFactionSettlementActions(createGameActionRegistry());
  return { game, module, evaluation, context, editor, actions };
}
function plan(env, actionId, params) { return createActionPlan(env.actions, { actionId, params, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }); }
function apply(env, actionPlan) { return executeActionPlan({ plan: actionPlan, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation }); }
function factionPair(env) {
  const indices = env.module.entities.factions.map((row) => row.index).filter((index) => !["fac_player_faction", "fac_player_supporters_faction"].includes(env.module.entities.factions[index]?.id));
  for (const source of indices) for (const target of indices) if (source !== target && evaluateFactionPairWriteEligibility({ source, target, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled) return [source, target];
  throw new Error("Native fixture has no writable faction pair");
}
function settlement(env, kinds = ["town", "village"]) {
  for (const definition of env.module.entities.parties) {
    if (!kinds.includes(definition.id.startsWith("p_town") ? "town" : definition.id.startsWith("p_village") ? "village" : definition.id.startsWith("p_castle") ? "castle" : "other")) continue;
    const result = evaluateSettlementRelationWriteEligibility({ settlement: definition.index, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
    if (result.enabled) return result.index;
  }
  throw new Error("Native fixture has no eligible settlement of requested type");
}

test("faction pair direct edits require Native faction fingerprint and both finite Float32 entries", () => {
  const env = setup(), [source, target] = factionPair(env);
  assert.equal(env.evaluation.compatibility.state, "PARTIAL_MATCH");
  assert.equal(evaluateFactionPairWriteEligibility({ source, target, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, true);
  assert.equal(evaluateFactionPairWriteEligibility({ source, target: source, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  assert.equal(evaluateFactionPairWriteEligibility({ source: -1, target, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  const path = ["factions", source, "relations", target];
  for (const bad of [NaN, Infinity, -Infinity, 1.01, -1.01, "1e999", "not a number"]) assert.equal(plan(env, "relationship.faction.setMutual", { source, target, value: bad }).applicable, false, String(bad));
  const missing = setup(); missing.game.factions[source].relations.length = target;
  assert.equal(plan(missing, "relationship.faction.setMutual", { source, target, value: 0.25 }).applicable, false);
  assert.equal(editorPathFloat(env, path), true);
});

function editorPathFloat(env, path) { return env.editor.schemaAt(path)?.codec === "float32"; }

test("faction pair plans use Float32 rounding, reject asymmetric add, and update two entries atomically", () => {
  const env = setup(), [source, target] = factionPair(env);
  const aPath = ["factions", source, "relations", target], bPath = ["factions", target, "relations", source];
  const oldA = env.editor.get(aPath), oldB = env.editor.get(bPath);
  const before = serializeSavedGame(env.game, nativeModule);
  let candidate = plan(env, "relationship.faction.setMutual", { source, target, value: "0.123456789" });
  assert.equal(candidate.applicable, true);
  assert.equal(candidate.changes[0].value, Math.fround(0.123456789));
  assert.equal(env.editor.get(aPath), oldA, "planning is read-only");
  assert.equal(env.editor.canUndo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
  const stalePlan = plan(env, "relationship.faction.setMutual", { source, target, value: "0.2" });
  const untouchedColor = env.game.factions[source].color;
  env.editor.applyAtomicBatch([{ path: ["factions", source, "color"], value: untouchedColor + 1 }], { label: "stale plan test" });
  assert.throws(() => apply(env, stalePlan), /stale/i);
  env.editor.undo();
  assert.deepEqual(env.editor.dirtyPaths, []);
  candidate = plan(env, "relationship.faction.setMutual", { source, target, value: "0.123456789" });
  apply(env, candidate);
  assert.equal(env.editor.get(aPath).value, Math.fround(0.123456789));
  assert.equal(env.editor.get(bPath).value, Math.fround(0.123456789));
  const after = serializeSavedGame(env.game, nativeModule);
  assert.equal(verifySaveRoundTrip(after, nativeModule).equal, true);
  const reparsed = parseSavedGame(after, nativeModule).game;
  assert.equal(reparsed.factions[source].relations[target].value, Math.fround(0.123456789));
  assert.equal(reparsed.factions[target].relations[source].value, Math.fround(0.123456789));
  const originalRanges = parseSavedGame(fixtureBytes, nativeModule).context.fieldRanges;
  const rangeA = originalRanges.find(({ path }) => path === `factions.${source}.relations`);
  const rangeB = originalRanges.find(({ path }) => path === `factions.${target}.relations`);
  const allowedBytes = [[rangeA.start + target * 4, rangeA.start + target * 4 + 4], [rangeB.start + source * 4, rangeB.start + source * 4 + 4]];
  const changedOffsets = [];
  for (let offset = 0; offset < before.length; offset += 1) if (before[offset] !== after[offset]) changedOffsets.push(offset);
  assert.ok(changedOffsets.length > 0);
  assert.ok(changedOffsets.every((offset) => allowedBytes.some(([start, end]) => offset >= start && offset < end)), "faction edit changes only the two matrix Float32 values");
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, nativeModule), before);
  assert.equal(env.editor.redo(), true);
  assert.deepEqual(serializeSavedGame(env.game, nativeModule), after);

  env.game.factions[target].relations[source] = { ...env.game.factions[target].relations[source], value: -0.25 };
  assert.equal(plan(env, "relationship.faction.addMutual", { source, target, value: 0.1 }).applicable, false);
  assert.equal(plan(env, "relationship.faction.normalizePair", { source, target, value: 0.2 }).applicable, true);
  env.game.factions[target].relations[source] = { ...env.game.factions[target].relations[source], value: env.game.factions[source].relations[target].value };
  assert.equal(plan(env, "relationship.faction.addMutual", { source, target, value: 0.1 }).changes[0].value, Math.fround(env.game.factions[source].relations[target].value + 0.1));
  assert.equal(plan(env, "relationship.faction.subtractMutual", { source, target, value: 0.1 }).applicable, true);
});

test("settlement edits support present towns/villages only and preserve all other slots", () => {
  const env = setup(), index = settlement(env), record = env.game.parties.items[index];
  const path = ["parties", "items", index, "slots", 26];
  const slotsBefore = [...record.slots], before = serializeSavedGame(env.game, nativeModule);
  const nextValue = String(Number(record.slots[26] === 0n ? 1n : 0n));
  const candidate = plan(env, "relationship.settlement.setBase", { settlement: index, value: nextValue });
  assert.equal(candidate.applicable, true);
  assert.equal(env.editor.get(path), slotsBefore[26]);
  apply(env, candidate);
  assert.equal(env.editor.get(path), BigInt(nextValue));
  const serialized = serializeSavedGame(env.game, nativeModule);
  const slotRange = parseSavedGame(fixtureBytes, nativeModule).context.fieldRanges.find(({ path: fieldPath }) => fieldPath === `parties.${index}.slots`);
  assert.ok(slotRange, "fixture field map records the target party slots");
  const exactBeforeBytes = serializeSavedGame(clone(nativeGame), nativeModule);
  const changedBytes = [];
  for (let offset = 0; offset < exactBeforeBytes.length; offset += 1) if (exactBeforeBytes[offset] !== serialized[offset]) changedBytes.push(offset);
  const expectedByteStart = slotRange.start + 4 + 26 * 8;
  assert.ok(changedBytes.length > 0);
  assert.ok(changedBytes.every((offset) => offset >= expectedByteStart && offset < expectedByteStart + 8), "settlement edit changes only relation slot 26 bytes");
  const reparsed = parseSavedGame(serialized, nativeModule).game;
  assert.equal(reparsed.parties.items[index].slots[26], BigInt(nextValue));
  for (let slot = 0; slot < slotsBefore.length; slot += 1) if (slot !== 26) assert.equal(reparsed.parties.items[index].slots[slot], slotsBefore[slot], `slot ${slot}`);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, nativeModule), before);
  assert.equal(env.editor.redo(), true);
  assert.equal(env.editor.get(path), BigInt(nextValue));
  assert.equal(plan(env, "relationship.settlement.setBase", { settlement: index, value: "100" }).applicable, false);
  assert.equal(plan(env, "relationship.settlement.setBase", { settlement: index, value: "-101" }).applicable, false);
  assert.equal(plan(env, "relationship.settlement.addBase", { settlement: index, value: "-1" }).applicable, false);
  assert.equal(plan(env, "relationship.settlement.addBase", { settlement: index, value: "4" }).changes[0].value, BigInt(nextValue) + 4n);
  assert.equal(plan(env, "relationship.settlement.subtractBase", { settlement: index, value: "1" }).changes[0].value, BigInt(nextValue) - 1n);
});

test("settlement castles, absent/mobile parties, and short slot arrays are not writable", () => {
  const env = setup();
  const castle = env.module.entities.parties.find((row) => row.id.startsWith("p_castle"));
  if (castle) assert.equal(evaluateSettlementRelationWriteEligibility({ settlement: castle.index, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  const mobile = env.module.entities.parties.find((row) => !row.id.startsWith("p_town") && !row.id.startsWith("p_village") && !row.id.startsWith("p_castle"));
  if (mobile) assert.equal(evaluateSettlementRelationWriteEligibility({ settlement: mobile.index, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  const envShort = setup(), index = settlement(envShort);
  envShort.game.parties.items[index].slots.length = 26;
  assert.equal(plan(envShort, "relationship.settlement.setBase", { settlement: index, value: "10" }).applicable, false);
  const absent = setup(); absent.game.parties.items[index].present = false;
  assert.equal(plan(absent, "relationship.settlement.setBase", { settlement: index, value: "10" }).applicable, false);
});

test("Big Diff, mismatched and unknown profiles cannot use Native faction or settlement actions", () => {
  const bad = setup(clone(bigGame), bigModule), [source, target] = factionPair(setup());
  assert.equal(bad.evaluation.compatibility.state, "MISMATCH");
  assert.equal(plan(bad, "relationship.faction.setMutual", { source, target, value: 0.2 }).applicable, false);
  assert.equal(plan(bad, "relationship.settlement.setBase", { settlement: 21, value: "20" }).applicable, false);
  const unknown = setup(clone(nativeGame), nativeModule, "unknown-profile");
  assert.equal(plan(unknown, "relationship.faction.setMutual", { source, target, value: 0.2 }).applicable, false);
});

test("two-entry faction commit failure rolls back without dirty paths or history; fixture stays unchanged", () => {
  const env = setup(), [source, target] = factionPair(setup());
  const candidate = plan(env, "relationship.faction.setMutual", { source, target, value: 0.2 });
  const targetRelations = env.game.factions[target].relations;
  let current = targetRelations[source];
  Object.defineProperty(targetRelations, source, { configurable: true, enumerable: true, get: () => current, set: (value) => { if (value?.value === Math.fround(0.2)) throw new Error("second faction write failed"); current = value; } });
  assert.throws(() => apply(env, candidate), /second faction write failed/);
  assert.equal(env.editor.canUndo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
  assert.equal(env.editor.get(["factions", source, "relations", target]).value, nativeGame.factions[source].relations[target].value);
  assert.equal(createHash("sha256").update(fixtureBytes).digest("hex"), fixtureHash);
});
