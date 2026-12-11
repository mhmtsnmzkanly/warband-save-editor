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
import { registerPlayerRelationshipActions } from "../src/js/game/actions/relationships.js";

const nativeDir = "tests/fixtures/native_sav_and_module";
const nativeBytes = new Uint8Array(await readFile(join(nativeDir, "sg00.sav")));
const texts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(nativeDir, name)))));
const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, texts[index]]))).module;
const originalParsed = parseSavedGame(nativeBytes, module);
const originalGame = originalParsed.game;
const originalHash = createHash("sha256").update(nativeBytes).digest("hex");
const bigDir = "big-diff-module";
const bigBytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
const bigTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(bigDir, name)))));
const bigModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, bigTexts[index]]))).module;
const bigGame = parseSavedGame(bigBytes, bigModule).game;
const clone = (value) => structuredClone(value);

function setup(game = clone(originalGame), activeModule = module) {
  const evaluation = gameProfileRegistry.evaluate({ profileId: "native", game, module: activeModule, metadata: activeModule.metadata ?? null });
  const context = createResolverContext({ game, module: activeModule, metadata: activeModule.metadata ?? null, profileEvaluation: evaluation });
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module: activeModule });
  const actions = registerPlayerRelationshipActions(createGameActionRegistry());
  return { game, evaluation, context, editor, actions };
}
function plan(env, actionId, target, value) {
  return createActionPlan(env.actions, { actionId, params: { target, value: String(value) }, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
}
function apply(env, candidate) {
  return executeActionPlan({ plan: candidate, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });
}
const targetIndex = module.entities.troops.findIndex(({ id }) => id === "trp_npc1");
const slot = 22;

test("Native source write target set is selectively eligible; Player, soldier and system troops are rejected", async () => {
  const env = setup();
  assert.ok(targetIndex > 0);
  const { evaluatePlayerRelationWriteEligibility } = await import("../src/js/game/actions/relationships.js");
  const check = (index) => evaluatePlayerRelationWriteEligibility({ targetTroop: index, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
  assert.equal(check(targetIndex).enabled, true, "Native NPC companion is a supported target");
  assert.equal(check(0).enabled, false, "player self relation is excluded");
  const farmer = module.entities.troops.findIndex(({ id }) => id === "trp_farmer");
  assert.equal(check(farmer).enabled, false, "Native soldier range is excluded");
  const system = module.entities.troops.findIndex(({ id }) => id === "trp_chests");
  assert.equal(check(system).enabled, false, "system troop group is excluded");
  assert.equal(check(-1).enabled, false);
  assert.equal(check(module.entities.troops.length + 1).enabled, false);
});

test("Set/Add/Subtract base plans are read-only, bounded, BigInt-safe and explicitly direct edits", () => {
  const env = setup();
  const base = env.game.troops[targetIndex].slots[slot];
  const candidate = plan(env, "relationship.player.setBase", targetIndex, 18);
  assert.equal(candidate.applicable, true);
  assert.deepEqual(candidate.changes[0].path, ["troops", String(targetIndex), "slots", String(slot)]);
  assert.equal(candidate.changes[0].before, base);
  assert.equal(candidate.changes[0].value, 18n);
  assert.equal(candidate.details.baseRelation.after, 18n);
  assert.equal(candidate.details.target.symbol, "trp_npc1");
  assert.ok(candidate.details.honorContribution.status);
  assert.equal(candidate.details.effectiveAfter.status, "UNKNOWN");
  assert.ok(candidate.warnings.some((item) => /Direct base-relation edit only/.test(item)));
  assert.equal(env.game.troops[targetIndex].slots[slot], base, "planning must not mutate the save");
  assert.equal(env.editor.canUndo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
  assert.equal(plan(env, "relationship.player.addBase", targetIndex, 5).changes[0].value, base + 5n);
  assert.equal(plan(env, "relationship.player.subtractBase", targetIndex, 5).changes[0].value, base - 5n);
  assert.equal(plan(env, "relationship.player.setBase", targetIndex, -100).applicable, true);
  assert.equal(plan(env, "relationship.player.setBase", targetIndex, 100).applicable, true);
  for (const invalid of [-101, 101, "1.5", "9007199254740993.5"]) {
    assert.equal(plan(env, "relationship.player.setBase", targetIndex, invalid).applicable, false);
  }
  assert.equal(plan(env, "relationship.player.addBase", targetIndex, -1).applicable, false);
  assert.equal(plan(env, "relationship.player.addBase", targetIndex, "9223372036854775807").applicable, false, "int64 overflow is rejected");
  assert.equal(plan(env, "relationship.player.setBase", targetIndex, base).applicable, false, "no-op does not create history");
  assert.equal(plan(env, "relationship.player.setEffective", targetIndex, 50).applicable, false);
});

test("Direct base edit changes only the target relation slot, reparses, undoes byte-exactly and redoes", () => {
  const env = setup();
  const originalTargetSlots = [...env.game.troops[targetIndex].slots];
  const unrelatedTroopSlots = [...env.game.troops[targetIndex + 1].slots];
  const before = serializeSavedGame(env.game, module);
  const candidate = plan(env, "relationship.player.setBase", targetIndex, 27);
  apply(env, candidate);
  assert.equal(env.editor.canUndo, true);
  assert.deepEqual(env.editor.dirtyPaths, [`troops.${targetIndex}.slots.${slot}`]);
  const after = serializeSavedGame(env.game, module);
  assert.equal(verifySaveRoundTrip(after, module).equal, true);
  const reopened = parseSavedGame(after, module).game;
  assert.equal(reopened.troops[targetIndex].slots[slot], 27n);
  for (let i = 0; i < originalTargetSlots.length; i += 1) if (i !== slot) assert.equal(reopened.troops[targetIndex].slots[i], originalTargetSlots[i], `other target slot ${i} was preserved`);
  assert.deepEqual(reopened.troops[targetIndex + 1].slots, unrelatedTroopSlots, "neighbor troop slots are unchanged");
  const ranges = originalParsed.context.fieldRanges;
  const changedOffsets = [];
  for (let offset = 0; offset < before.length; offset += 1) {
    if (before[offset] === after[offset]) continue;
    const range = ranges.filter(({ start, end }) => offset >= start && offset < end).sort((a, b) => a.end - a.start - (b.end - b.start))[0];
    assert.ok(range, `byte ${offset} has a parsed schema range`);
    changedOffsets.push(offset);
  }
  const slotRange = ranges.find(({ path }) => path === `troops.${targetIndex}.slots`);
  assert.ok(slotRange);
  assert.equal(slotRange.end - slotRange.start, 4 + originalTargetSlots.length * 8, "slot range begins with a four-byte collection count followed by int64 values");
  const exactSlotStart = slotRange.start + 4 + slot * 8;
  assert.ok(changedOffsets.length > 0);
  assert.ok(changedOffsets.every((offset) => offset >= exactSlotStart && offset < exactSlotStart + 8), "every changed byte lies in the exact slot 22 element");
  assert.equal(env.editor.undo(), true);
  assert.equal(env.game.troops[targetIndex].slots[slot], originalTargetSlots[slot]);
  assert.deepEqual(serializeSavedGame(env.game, module), before, "undo returns to byte-exact source data");
  assert.equal(env.editor.redo(), true);
  assert.deepEqual(serializeSavedGame(env.game, module), after, "redo restores the edited output");
  assert.equal(createHash("sha256").update(nativeBytes).digest("hex"), originalHash, "fixture file remains unchanged");
});

test("Resolver reflects action, undo and redo while action rejects stale plans and foreign save sessions", () => {
  const env = setup();
  const relation = () => createRelationshipResolver(env.context).getPlayerRelation(targetIndex).value.baseRelation.value;
  const old = relation();
  const stale = plan(env, "relationship.player.setBase", targetIndex, 10);
  const current = plan(env, "relationship.player.setBase", targetIndex, 12);
  apply(env, current);
  assert.equal(relation(), 12);
  assert.throws(() => apply(env, stale), /stale/);
  env.editor.undo(); assert.equal(relation(), Number(old));
  env.editor.redo(); assert.equal(relation(), 12);
  const other = setup();
  assert.throws(() => executeActionPlan({ plan: plan(env, "relationship.player.setBase", targetIndex, 15), registry: other.actions, editor: other.editor, context: other.context, profileEvaluation: other.evaluation }), /different save session/);
});

test("Native MISMATCH/UNKNOWN and Big Diff, missing relation slots and invalid roles never write", async () => {
  const bad = setup(clone(bigGame), bigModule);
  assert.equal(plan(bad, "relationship.player.setBase", 1, 10).applicable, false);
  const env = setup();
  const unknownEvaluation = gameProfileRegistry.evaluate({ profileId: "unknown-profile", game: env.game, module });
  const unknownContext = createResolverContext({ game: env.game, module, profileEvaluation: unknownEvaluation });
  const unknownEditor = new EditorSession({ game: env.game, schema: savedGameSchema, schemas: allRecordSchemas, module });
  const unknownActions = registerPlayerRelationshipActions(createGameActionRegistry());
  assert.equal(createActionPlan(unknownActions, { actionId: "relationship.player.setBase", params: { target: targetIndex, value: 10 }, context: unknownContext, editor: unknownEditor, profileEvaluation: unknownEvaluation }).applicable, false);
  const short = setup(); short.game.troops[targetIndex].slots.length = slot;
  assert.equal(plan(short, "relationship.player.setBase", targetIndex, 10).applicable, false);
  const soldier = module.entities.troops.findIndex(({ id }) => id === "trp_farmer");
  assert.equal(plan(env, "relationship.player.setBase", soldier, 10).applicable, false);
});

test("Failed commit rolls back relation value, revision, history and dirty state", () => {
  const env = setup();
  let stored = env.game.troops[targetIndex].slots[slot];
  Object.defineProperty(env.game.troops[targetIndex].slots, slot, {
    configurable: true, enumerable: true,
    get() { return stored; },
    set(value) { if (value === 44n) throw new Error("relation commit failure"); stored = value; },
  });
  const beforeRevision = env.editor.revision;
  const candidate = plan(env, "relationship.player.setBase", targetIndex, 44);
  assert.throws(() => apply(env, candidate), /relation commit failure/);
  assert.equal(stored, 0n);
  assert.equal(env.editor.revision, beforeRevision);
  assert.equal(env.editor.canUndo, false);
  assert.equal(env.editor.canRedo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
});
