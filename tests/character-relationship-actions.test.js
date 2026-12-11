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
import { createCharacterResolver } from "../src/js/game/resolvers/characters.js";
import { createRelationshipResolver } from "../src/js/game/resolvers/relationships.js";
import { createGameActionRegistry } from "../src/js/game/actions/registry.js";
import { createActionPlan } from "../src/js/game/actions/planner.js";
import { executeActionPlan } from "../src/js/game/actions/executor.js";
import { registerCharacterRelationshipActions, evaluateCharacterPairWriteEligibility } from "../src/js/game/actions/character-relationships.js";

const fixtureDir = "tests/fixtures/native_sav_and_module";
const fixtureBytes = new Uint8Array(await readFile(join(fixtureDir, "sg00.sav")));
const fixtureHash = createHash("sha256").update(fixtureBytes).digest("hex");
const moduleTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixtureDir, name)))));
const nativeModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, moduleTexts[index]]))).module;
const originalGame = parseSavedGame(fixtureBytes, nativeModule).game;
const bigDiffBytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
const bigDiffDir = "big-diff-module";
const bigDiffTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(bigDiffDir, name)))));
const bigDiffModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, bigDiffTexts[index]]))).module;
const bigDiffGame = parseSavedGame(bigDiffBytes, bigDiffModule).game;
const clone = (value) => structuredClone(value);
const sourceIndex = nativeModule.entities.troops.findIndex(({ id }) => id === "trp_npc1");
const targetIndex = nativeModule.entities.troops.findIndex(({ id }) => id === "trp_npc2");

function setup(game = clone(originalGame), module = nativeModule, profileId = "native") {
  const evaluation = gameProfileRegistry.evaluate({ profileId, game, module, metadata: module.metadata ?? null });
  const context = createResolverContext({ game, module, metadata: module.metadata ?? null, profileEvaluation: evaluation });
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const actions = registerCharacterRelationshipActions(createGameActionRegistry());
  return { game, module, evaluation, context, editor, actions };
}
function plan(env, actionId, source = sourceIndex, target = targetIndex, value = 20) {
  return createActionPlan(env.actions, { actionId, params: { source, target, value: String(value) }, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
}
function apply(env, candidate) {
  return executeActionPlan({ plan: candidate, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });
}
const relationPaths = (a = sourceIndex, b = targetIndex) => [["troops", a, "slots", b], ["troops", b, "slots", a]];

test("Native pair write eligibility requires supported non-player characters, matching troop fingerprint and both present slots", () => {
  const env = setup();
  const eligible = evaluateCharacterPairWriteEligibility({ source: sourceIndex, target: targetIndex, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
  assert.equal(env.evaluation.compatibility.state, "PARTIAL_MATCH");
  assert.equal(eligible.enabled, true);
  assert.equal(eligible.sourceValue, 14n);
  assert.equal(eligible.targetValue, 14n);
  assert.equal(eligible.pairKey, `${sourceIndex}:${targetIndex}`);
  const pair = createRelationshipResolver(env.context).getCharacterRelation(sourceIndex, targetIndex).value;
  assert.equal(pair.sourceToTarget.value, 14);
  assert.equal(pair.targetToSource.value, 14);
  const player = nativeModule.entities.troops.findIndex(({ id }) => id === "trp_player");
  assert.equal(evaluateCharacterPairWriteEligibility({ source: player, target: targetIndex, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  assert.equal(evaluateCharacterPairWriteEligibility({ source: sourceIndex, target: sourceIndex, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  const farmer = nativeModule.entities.troops.findIndex(({ id }) => id === "trp_farmer");
  assert.equal(evaluateCharacterPairWriteEligibility({ source: sourceIndex, target: farmer, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  const system = nativeModule.entities.troops.findIndex(({ id }) => id === "trp_chests");
  assert.equal(evaluateCharacterPairWriteEligibility({ source: sourceIndex, target: system, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  assert.equal(evaluateCharacterPairWriteEligibility({ source: "bad:namespace", target: targetIndex, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }).enabled, false);
  const short = setup(); short.game.troops[sourceIndex].slots.length = targetIndex;
  assert.equal(plan(short, "relationship.character.setMutual").applicable, false);
  const targetShort = setup(); targetShort.game.troops[targetIndex].slots.length = sourceIndex;
  const missingTargetSlot = evaluateCharacterPairWriteEligibility({ source: sourceIndex, target: targetIndex, context: targetShort.context, editor: targetShort.editor, profileEvaluation: targetShort.evaluation });
  assert.equal(missingTargetSlot.enabled, false);
  assert.match(missingTargetSlot.reason, /slot.*absent/i);
  const reservedId = 160;
  assert.ok(nativeModule.entities.troops[reservedId]);
  const reserved = evaluateCharacterPairWriteEligibility({ source: sourceIndex, target: reservedId, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
  assert.equal(reserved.enabled, false);
  assert.match(reserved.reason, /reservation start/i);
});

test("Set and normalize plans are read-only, symmetric, explicit and keep direct zero distinct from Native meet semantics", () => {
  const env = setup();
  const beforeSource = env.game.troops[sourceIndex].slots[targetIndex];
  const beforeTarget = env.game.troops[targetIndex].slots[sourceIndex];
  const candidate = plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, 0);
  assert.equal(candidate.applicable, true);
  assert.deepEqual(candidate.changes.map(({ path }) => path), relationPaths().map((path) => path.map(String)).sort((a, b) => Number(a[1]) - Number(b[1])));
  assert.equal(candidate.changes.every(({ value }) => value === 0n), true);
  assert.equal(candidate.details.previous.sourceToTarget, beforeSource);
  assert.equal(candidate.details.previous.targetToSource, beforeTarget);
  assert.equal(candidate.details.next.sourceToTarget, 0n);
  assert.equal(candidate.details.symmetry, "SYMMETRIC");
  assert.ok(candidate.warnings.some((warning) => /does not run Native's gameplay script/.test(warning)));
  assert.ok(candidate.warnings.some((warning) => /direct value of 0 is preserved/.test(warning)));
  assert.equal(env.game.troops[sourceIndex].slots[targetIndex], beforeSource);
  assert.equal(env.editor.canUndo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);

  env.game.troops[targetIndex].slots[sourceIndex] = -8n;
  assert.equal(plan(env, "relationship.character.addMutual", sourceIndex, targetIndex, 1).applicable, false, "asymmetric add cannot choose one direction implicitly");
  assert.equal(plan(env, "relationship.character.subtractMutual", sourceIndex, targetIndex, 1).applicable, false);
  assert.equal(plan(env, "relationship.character.normalizePair", sourceIndex, targetIndex, -12).applicable, true, "normalization requires an explicit value");
  assert.equal(plan(env, "relationship.character.normalizePair", sourceIndex, targetIndex, -101).applicable, false);
  assert.equal(plan(env, "relationship.character.normalizePair", sourceIndex, targetIndex, "1.5").applicable, false);
  assert.equal(plan(env, "relationship.character.normalizePair", sourceIndex, targetIndex, 0).applicable, true);
  env.game.troops[targetIndex].slots[sourceIndex] = beforeTarget;
});

test("Mutual Add/Subtract only work on symmetric pairs and reject no-op, overflow and out-of-range values", () => {
  const env = setup();
  assert.equal(plan(env, "relationship.character.addMutual", sourceIndex, targetIndex, 5).changes[0].value, 19n);
  assert.equal(plan(env, "relationship.character.subtractMutual", sourceIndex, targetIndex, 5).changes[0].value, 9n);
  assert.equal(plan(env, "relationship.character.addMutual", sourceIndex, targetIndex, -1).applicable, false);
  assert.equal(plan(env, "relationship.character.addMutual", sourceIndex, targetIndex, "9223372036854775807").applicable, false);
  assert.equal(plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, -100).applicable, true);
  assert.equal(plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, 100).applicable, true);
  assert.equal(plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, 101).applicable, false);
  assert.equal(plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, "9007199254740993").applicable, false);
  assert.equal(plan(env, "relationship.character.addMutual", sourceIndex, targetIndex, 0).applicable, false);
});

test("Pair writes affect only the two exact int64 slot elements, reparse, undo and redo atomically", () => {
  const env = setup();
  const sourceSlots = [...env.game.troops[sourceIndex].slots];
  const targetSlots = [...env.game.troops[targetIndex].slots];
  const unrelatedSlots = [...env.game.troops[targetIndex + 1].slots];
  const beforeBytes = serializeSavedGame(env.game, nativeModule);
  const candidate = plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, 31);
  assert.equal(candidate.applicable, true);
  apply(env, candidate);
  assert.deepEqual(env.editor.dirtyPaths.sort(), relationPaths().map((path) => path.join(".")).sort());
  const afterBytes = serializeSavedGame(env.game, nativeModule);
  assert.equal(verifySaveRoundTrip(afterBytes, nativeModule).equal, true);
  const reparsed = parseSavedGame(afterBytes, nativeModule).game;
  assert.equal(reparsed.troops[sourceIndex].slots[targetIndex], 31n);
  assert.equal(reparsed.troops[targetIndex].slots[sourceIndex], 31n);
  for (let i = 0; i < sourceSlots.length; i += 1) if (i !== targetIndex) assert.equal(reparsed.troops[sourceIndex].slots[i], sourceSlots[i], `source other slot ${i}`);
  for (let i = 0; i < targetSlots.length; i += 1) if (i !== sourceIndex) assert.equal(reparsed.troops[targetIndex].slots[i], targetSlots[i], `target other slot ${i}`);
  assert.deepEqual(reparsed.troops[targetIndex + 1].slots, unrelatedSlots);
  const ranges = parseSavedGame(fixtureBytes, nativeModule).context.fieldRanges;
  const slotRangeA = ranges.find(({ path }) => path === `troops.${sourceIndex}.slots`);
  const slotRangeB = ranges.find(({ path }) => path === `troops.${targetIndex}.slots`);
  const allowed = [slotRangeA.start + 4 + targetIndex * 8, slotRangeB.start + 4 + sourceIndex * 8].map((start) => [start, start + 8]);
  const offsets = [];
  for (let i = 0; i < beforeBytes.length; i += 1) if (beforeBytes[i] !== afterBytes[i]) offsets.push(i);
  assert.ok(offsets.length > 0);
  assert.ok(offsets.every((offset) => allowed.some(([start, end]) => offset >= start && offset < end)), "all changed bytes belong to exactly the two pair slots");
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, nativeModule), beforeBytes);
  assert.equal(env.editor.redo(), true);
  assert.deepEqual(serializeSavedGame(env.game, nativeModule), afterBytes);
  assert.equal(createHash("sha256").update(fixtureBytes).digest("hex"), fixtureHash);
});

test("Pair plan is canonical across argument order and stale, foreign, profile-incompatible plans are rejected", () => {
  const env = setup();
  const forward = plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, 25);
  const reverse = plan(env, "relationship.character.setMutual", targetIndex, sourceIndex, 25);
  assert.equal(forward.targetEntityId, reverse.targetEntityId);
  assert.deepEqual(forward.changes.map(({ path, value }) => [path, value]), reverse.changes.map(({ path, value }) => [path, value]));
  const stale = plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, 26);
  apply(env, forward);
  assert.throws(() => apply(env, stale), /stale/);
  const foreign = setup();
  assert.throws(() => executeActionPlan({ plan: reverse, registry: foreign.actions, editor: foreign.editor, context: foreign.context, profileEvaluation: foreign.evaluation }), /different save session/);
  const bad = setup(clone(bigDiffGame), bigDiffModule);
  assert.equal(plan(bad, "relationship.character.setMutual", sourceIndex, targetIndex, 30).applicable, false);
  const unknown = setup(clone(originalGame), nativeModule, "not-a-profile");
  assert.equal(plan(unknown, "relationship.character.setMutual").applicable, false);
});

test("Pair action rolls the first slot back if the second write fails; resolver and original fixture stay unchanged", () => {
  const env = setup();
  let second = env.game.troops[targetIndex].slots[sourceIndex];
  Object.defineProperty(env.game.troops[targetIndex].slots, sourceIndex, { configurable: true, enumerable: true,
    get() { return second; }, set(value) { if (value === 44n) throw new Error("second relation commit failure"); second = value; } });
  const oldFirst = env.game.troops[sourceIndex].slots[targetIndex];
  const revision = env.editor.revision;
  const candidate = plan(env, "relationship.character.setMutual", sourceIndex, targetIndex, 44);
  assert.throws(() => apply(env, candidate), /second relation commit failure/);
  assert.equal(env.game.troops[sourceIndex].slots[targetIndex], oldFirst);
  assert.equal(second, 14n);
  assert.equal(env.editor.revision, revision);
  assert.equal(env.editor.canUndo, false);
  assert.equal(env.editor.canRedo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
  assert.equal(createRelationshipResolver(env.context).getCharacterRelation(sourceIndex, targetIndex).value.sourceToTarget.value, 14);
  assert.equal(createHash("sha256").update(fixtureBytes).digest("hex"), fixtureHash);
});
