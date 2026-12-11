import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, serializeSavedGame } from "../src/js/save.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { createGameActionRegistry } from "../src/js/game/actions/registry.js";
import { registerPlayerRelationshipActions } from "../src/js/game/actions/relationships.js";
import { registerCharacterRelationshipActions } from "../src/js/game/actions/character-relationships.js";
import { registerFactionSettlementActions } from "../src/js/game/actions/faction-settlement.js";
import { createCompositeActionPlan, executeCompositeActionPlan } from "../src/js/game/actions/composite.js";

const dir = "tests/fixtures/native_sav_and_module";
const originalBytes = new Uint8Array(await readFile(join(dir, "sg00.sav")));
const originalHash = createHash("sha256").update(originalBytes).digest("hex");
const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(dir, name)))));
const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, texts[index]]))).module;
const originalGame = parseSavedGame(originalBytes, module).game;
const clone = (value) => structuredClone(value);

function setup(game = clone(originalGame)) {
  const evaluation = gameProfileRegistry.evaluate({ profileId: "native", game, module, metadata: module.metadata ?? null });
  const context = createResolverContext({ game, module, metadata: module.metadata ?? null, profileEvaluation: evaluation });
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const actions = registerFactionSettlementActions(registerCharacterRelationshipActions(registerPlayerRelationshipActions(createGameActionRegistry())));
  return { game, evaluation, context, editor, actions };
}
function composite(env, requests) { return createCompositeActionPlan(env.actions, { requests, context: env.context, editor: env.editor, profileEvaluation: env.evaluation }); }
function execute(env, plan) { return executeCompositeActionPlan({ plan, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation }); }
function eligiblePlayerTargets(env, count = 2) {
  const result = [];
  for (let index = 0; index < module.entities.troops.length && result.length < count; index += 1) {
    const plan = composite(env, [{ actionId: "relationship.player.setBase", params: { target: index, value: "25" } }]);
    if (plan.applicable) result.push(index);
  }
  assert.equal(result.length, count, "fixture supplies enough independently eligible player relation targets");
  return result;
}
function eligibleCharacterPair(env) {
  const candidates = [];
  for (let i = 0; i < module.entities.troops.length; i += 1) {
    const plan = composite(env, [{ actionId: "relationship.character.setMutual", params: { source: i, target: i + 1, value: "25" } }]);
    if (plan.applicable) candidates.push([i, i + 1]);
    if (candidates.length === 1) return candidates[0];
  }
  assert.fail("fixture supplies at least two supported NPC pairs");
}
function eligibleFactionPair(env) {
  for (let source = 0; source < module.entities.factions.length; source += 1) for (let target = source + 1; target < module.entities.factions.length; target += 1) {
    const plan = composite(env, [{ actionId: "relationship.faction.setMutual", params: { source, target, value: "0.25" } }]);
    if (plan.applicable) return [source, target];
  }
  assert.fail("fixture supplies a writable faction pair");
}
function eligibleSettlement(env) {
  for (const definition of module.entities.parties) {
    const plan = composite(env, [{ actionId: "relationship.settlement.setBase", params: { settlement: definition.index, value: "20" } }]);
    if (plan.applicable) return definition.index;
  }
  assert.fail("fixture supplies a writable town or village");
}

test("composite player relation edits plan read-only and commit/undo/redo as one byte-exact history step", () => {
  const env = setup(), targets = eligiblePlayerTargets(env);
  const before = serializeSavedGame(env.game, module);
  const plan = composite(env, targets.map((target) => ({ actionId: "relationship.player.setBase", params: { target, value: "25" } })));
  assert.equal(plan.applicable, true);
  assert.equal(plan.applicableCount, 2);
  assert.equal(plan.changes.length, 2);
  assert.equal(env.editor.canUndo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
  const afterPlan = serializeSavedGame(env.game, module);
  assert.deepEqual(afterPlan, before);
  const applied = execute(env, plan);
  assert.equal(applied.applied, true);
  assert.equal(applied.targetCount, 2);
  const after = serializeSavedGame(env.game, module);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, module), before);
  assert.equal(env.editor.canUndo, false, "both paths were one undo item");
  assert.equal(env.editor.redo(), true);
  assert.deepEqual(serializeSavedGame(env.game, module), after);
  assert.equal(createHash("sha256").update(originalBytes).digest("hex"), originalHash);
});

test("duplicate entity and reversed pair requests are deduplicated; conflicting values reject all targets", () => {
  const env = setup(), [target] = eligiblePlayerTargets(env, 1);
  const duplicate = composite(env, [
    { actionId: "relationship.player.addBase", params: { target, value: "5" } },
    { actionId: "relationship.player.addBase", params: { target, value: "5" } },
  ]);
  assert.equal(duplicate.applicable, true);
  assert.equal(duplicate.changes.length, 1);
  assert.equal(duplicate.duplicateTargets.length, 1);
  assert.equal(duplicate.noOpCount, 1, "the repeated relative plan is not accumulated twice");
  const before = env.game.troops[target].slots[22];
  execute(env, duplicate);
  assert.equal(env.game.troops[target].slots[22], before + 5n);
  env.editor.undo();

  const conflict = composite(env, [
    { actionId: "relationship.player.setBase", params: { target, value: "20" } },
    { actionId: "relationship.player.setBase", params: { target, value: "21" } },
  ]);
  assert.equal(conflict.applicable, false);
  assert.ok(conflict.failures.some((message) => /conflicting values/i.test(message)));
  assert.equal(env.editor.canUndo, false);

  const [a, b] = eligibleCharacterPair(env);
  const reversed = composite(env, [
    { actionId: "relationship.character.setMutual", params: { source: a, target: b, value: "24" } },
    { actionId: "relationship.character.setMutual", params: { source: b, target: a, value: "24" } },
  ]);
  assert.equal(reversed.applicable, true, reversed.failures.join(" | "));
  assert.equal(reversed.changes.length, 2);
  assert.equal(reversed.duplicateTargets.length, 1);
});

test("faction reversed pairs deduplicate and mixed domain plans keep each action's own validation", () => {
  const env = setup(), [source, target] = eligibleFactionPair(env), settlement = eligibleSettlement(env);
  const plan = composite(env, [
    { actionId: "relationship.faction.setMutual", params: { source, target, value: "0.375" } },
    { actionId: "relationship.faction.setMutual", params: { source: target, target: source, value: "0.375" } },
    { actionId: "relationship.settlement.setBase", params: { settlement, value: "16" } },
  ]);
  assert.equal(plan.applicable, true);
  assert.equal(plan.duplicateTargets.length, 1);
  assert.equal(plan.changes.length, 3, "two Float32 matrix elements and one center relation slot");
  const original = serializeSavedGame(env.game, module);
  execute(env, plan);
  const output = serializeSavedGame(env.game, module);
  assert.notDeepEqual(output, original);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, module), original);
  assert.equal(env.editor.canUndo, false);
});

test("invalid targets use all-or-nothing planning, and save revision/session mismatches reject stale plans", () => {
  const env = setup(), [target] = eligiblePlayerTargets(env, 1);
  const farmer = module.entities.troops.findIndex(({ id }) => id === "trp_farmer");
  const invalid = composite(env, [
    { actionId: "relationship.player.setBase", params: { target, value: "20" } },
    { actionId: "relationship.player.setBase", params: { target: farmer, value: "20" } },
  ]);
  assert.equal(invalid.applicable, false);
  assert.equal(invalid.invalidCount, 1);
  assert.ok(invalid.failures.some((message) => /soldier|supported character/i.test(message)));
  assert.equal(env.editor.canUndo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);

  const stale = composite(env, [{ actionId: "relationship.player.setBase", params: { target, value: "20" } }]);
  env.editor.apply(["troops", String(target), "slots", "22"], env.game.troops[target].slots[22] + 1n);
  assert.throws(() => execute(env, stale), /stale/i);
  const another = setup();
  assert.throws(() => execute(another, stale), /different save session/i);
});

test("a mid-commit failure rolls back the composite and leaves history and dirty paths unchanged", () => {
  const env = setup(), targets = eligiblePlayerTargets(env), plan = composite(env, targets.map((target) => ({ actionId: "relationship.player.setBase", params: { target, value: "33" } })));
  const before = serializeSavedGame(env.game, module);
  const [first, second] = targets;
  const slotList = env.game.troops[second].slots;
  const targetPath = plan.changes.find((change) => Number(change.path[1]) === second);
  const relationSlot = Number(targetPath.path[3]);
  const original = Object.getOwnPropertyDescriptor(slotList, String(relationSlot));
  Object.defineProperty(slotList, String(relationSlot), { configurable: true, enumerable: true, get: () => original.value, set: () => { throw new Error("injected bulk mutation failure"); } });
  assert.throws(() => execute(env, plan), /injected bulk mutation failure/);
  Object.defineProperty(slotList, String(relationSlot), original);
  assert.deepEqual(serializeSavedGame(env.game, module), before);
  assert.equal(env.editor.canUndo, false);
  assert.equal(env.editor.canRedo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
});
