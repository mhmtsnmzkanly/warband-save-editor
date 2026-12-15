import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { createGameActionRegistry } from "../src/js/game/actions/registry.js";
import { createActionPlan } from "../src/js/game/actions/planner.js";
import { executeActionPlan } from "../src/js/game/actions/executor.js";
import { registerPlayerActions } from "../src/js/game/actions/player.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const fixture = "tests/fixtures/native_sav_and_module";
const [saveBytes, metadata, ...texts] = await Promise.all([
  readFile(join(fixture, "sg00.sav")), readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8"),
  ...REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixture, name)))),
]);
const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, texts[i]])), { metadataText: metadata }).module;
const originalGame = verifySaveRoundTrip(new Uint8Array(saveBytes), module).parsed.game;
const bigDiffDir = "big-diff-module";
const [bigSave, ...bigTexts] = await Promise.all([
  readFile("tests/fixtures/sg00-big-diff-module.sav"),
  ...REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(bigDiffDir, name)))),
]);
const bigModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, bigTexts[i]]))).module;
const bigGame = verifySaveRoundTrip(new Uint8Array(bigSave), bigModule).parsed.game;
const clone = (value) => structuredClone(value);
function setup(game = clone(originalGame), activeModule = module) {
  const evaluation = gameProfileRegistry.evaluate({ profileId: "native", game, module: activeModule, metadata: activeModule.metadata ?? null });
  const context = createResolverContext({ game, module: activeModule, metadata: activeModule.metadata ?? null, profileEvaluation: evaluation });
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module: activeModule });
  const actions = registerPlayerActions(createGameActionRegistry());
  return { game, evaluation, context, editor, actions };
}
const plan = (env, actionId, params) => createActionPlan(env.actions, { actionId, params, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
const execute = (env, actionId, params) => executeActionPlan({ plan: plan(env, actionId, params), registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });

test("Game Action registry is namespaced, immutable and rejects invalid or duplicate IDs", () => {
  const registry = createGameActionRegistry();
  const definition = { id: "sample.change", title: "Change", description: "Change a value.", parameters: [], capabilities: [], profileRequirements: [], limitations: [], plan: () => ({ changes: [{ path: "value", value: 1 }] }) };
  const registered = registry.register(definition);
  assert.equal(registry.get(registered.id), registered);
  assert.equal(registry.list().length, 1);
  assert.ok(Object.isFrozen(registered));
  assert.throws(() => registry.register(definition), /already registered/);
  assert.throws(() => registry.register({ ...definition, id: "bad" }), /namespaced ID/);
  assert.equal(registry.get("missing.action"), null);
});

test("Native action plans are read-only, explain conditional profile evidence and execute through one undo step", () => {
  const env = setup();
  const beforeBytes = serializeSavedGame(env.game, module);
  const candidate = plan(env, "player.addGold", { value: "700" });
  assert.equal(candidate.applicable, true);
  assert.equal(candidate.targetEntityId, "troops:trp_player");
  assert.deepEqual(candidate.changes[0].path, ["troops", "0", "inventory", "gold"]);
  assert.equal(candidate.changes[0].before, 280);
  assert.equal(candidate.changes[0].value, 980);
  assert.ok(candidate.warnings.some((warning) => /Conditional Native/.test(warning)));
  assert.equal(env.game.troops[0].inventory.gold, 280);
  assert.equal(env.editor.canUndo, false);
  assert.deepEqual(env.editor.dirtyPaths, []);
  const result = executeActionPlan({ plan: candidate, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });
  assert.equal(result.applied, true);
  assert.equal(env.game.troops[0].inventory.gold, 980);
  assert.equal(env.editor.canUndo, true);
  assert.equal(env.editor.undo(), true);
  assert.equal(env.game.troops[0].inventory.gold, 280);
  assert.deepEqual(serializeSavedGame(env.game, module), beforeBytes);
  assert.equal(env.editor.redo(), true);
  assert.equal(env.game.troops[0].inventory.gold, 980);
});

test("Gold set/add/subtract enforce uint32 bounds without wrapping", () => {
  const env = setup();
  execute(env, "player.addGold", { value: "4294967015" });
  assert.equal(env.game.troops[0].inventory.gold, 4294967295);
  assert.throws(() => plan(env, "player.addGold", { value: 1 }), /between 0 and 4294967295/);
  assert.throws(() => plan(env, "player.subtractGold", { value: 4294967296 }), /between 0 and 4294967295/);
  assert.throws(() => plan(env, "player.setGold", { value: "1.5" }), /whole number/);
  assert.throws(() => plan(env, "player.setGold", { value: "-1" }), /between 0 and 4294967295/);
  assert.throws(() => plan(env, "player.addGold", { value: "-1" }), /adjustment amount must be zero or positive/);
});

test("Attributes and available points support controlled scalar and bulk edits", () => {
  const env = setup();
  execute(env, "player.setAttribute", { attribute: "strength", value: "12" });
  assert.equal(env.game.troops[0].attributes.strength, 12);
  const bulk = plan(env, "player.setAttributes", { strength: 15, agility: 11, intelligence: 12, charisma: 13 });
  assert.equal(bulk.changes.length, 4);
  assert.equal(env.game.troops[0].attributes.agility, 7, "planning does not change model");
  executeActionPlan({ plan: bulk, registry: env.actions, editor: env.editor, context: env.context });
  assert.deepEqual(env.game.troops[0].attributes, { strength: 15, agility: 11, intelligence: 12, charisma: 13 });
  assert.equal(env.editor.undo(), true);
  assert.equal(env.game.troops[0].attributes.strength, 12);
  assert.equal(env.editor.undo(), true);
  assert.equal(env.game.troops[0].attributes.strength, 9);
  const points = plan(env, "player.setAvailablePoints", { attributePoints: 4, skillPoints: 5, proficiencyPoints: 6 });
  assert.equal(points.changes.length, 3);
  executeActionPlan({ plan: points, registry: env.actions, editor: env.editor, context: env.context });
  assert.deepEqual([env.game.troops[0].attribute_points, env.game.troops[0].skill_points, env.game.troops[0].proficiency_points], [4, 5, 6]);
  const invalid = plan(env, "player.setAttributes", { strength: 8, agility: 2147483648, intelligence: 8, charisma: 8 });
  assert.equal(invalid.applicable, false);
  assert.throws(() => executeActionPlan({ plan: invalid, registry: env.actions, editor: env.editor, context: env.context }), /int32/);
  assert.equal(env.game.troops[0].attributes.strength, 9, "an invalid batch does not change earlier targets");
});

test("Reputation actions preserve BigInt, permit signed honor and resolve profile symbols", () => {
  const env = setup();
  execute(env, "player.addRenown", { value: "9007199254740993" });
  execute(env, "player.setHonor", { value: "-7" });
  execute(env, "player.subtractHonor", { value: "1" });
  execute(env, "player.addRightToRule", { value: "12" });
  const honorIndex = module.variables.findIndex(({ id }) => id === "player_honor");
  const ruleIndex = module.variables.findIndex(({ id }) => id === "player_right_to_rule");
  assert.equal(env.game.troops[0].slots[7], 9007199254741093n);
  assert.equal(env.game.global_variables[honorIndex], -8n);
  assert.equal(env.game.global_variables[ruleIndex], 12n);
  assert.throws(() => plan(env, "player.setRenown", { value: "9223372036854775808" }), /int64 range/);
  assert.throws(() => plan(env, "player.addHonor", { value: "9223372036854775816" }), /int64 range/);
  assert.throws(() => plan(env, "player.addHonor", { value: "-1" }), /adjustment amount must be zero or positive/);
  const bulk = plan(env, "player.setReputation", { renown: "101", honor: "-2", rightToRule: "5" });
  assert.equal(bulk.changes.length, 3);
  assert.ok(bulk.warnings.some((warning) => /calculated character relations/.test(warning)));
});

test("Plans reject stale revisions, other sessions, Big Diff, MISMATCH and UNKNOWN profiles", () => {
  const env = setup();
  const stale = plan(env, "player.setGold", { value: 300 });
  execute(env, "player.setGold", { value: 301 });
  assert.throws(() => executeActionPlan({ plan: stale, registry: env.actions, editor: env.editor, context: env.context }), /stale/);
  const externallyStale = plan(env, "player.setGold", { value: 350 });
  env.game.troops[0].inventory.gold = 302;
  assert.throws(() => executeActionPlan({ plan: externallyStale, registry: env.actions, editor: env.editor, context: env.context }), /no longer matches/);
  const foreign = setup();
  assert.throws(() => executeActionPlan({ plan: plan(env, "player.setGold", { value: 400 }), registry: env.actions, editor: foreign.editor, context: foreign.context }), /different save session/);
  const bad = setup(clone(bigGame), bigModule);
  const rejected = plan(bad, "player.setGold", { value: 999 });
  assert.equal(rejected.applicable, false);
  assert.match(rejected.failures.join(" "), /MISMATCH/);
  const unknown = setup();
  unknown.evaluation = gameProfileRegistry.evaluate({ profileId: "not-known", game: unknown.game, module });
  const unknownPlan = createActionPlan(unknown.actions, { actionId: "player.setGold", params: { value: 1 }, editor: unknown.editor, context: createResolverContext({ game: unknown.game, module, profileEvaluation: unknown.evaluation }) });
  assert.equal(unknownPlan.applicable, false);
  assert.match(unknownPlan.failures.join(" "), /UNKNOWN/);
});

test("Executor separates observer failures after commit and EditorSession rolls back internal commit failures", () => {
  const env = setup();
  env.editor.subscribe(() => { throw new Error("observer broke"); });
  const result = execute(env, "player.setGold", { value: 300 });
  assert.equal(result.applied, true);
  assert.equal(result.observerErrors.length, 1);
  assert.equal(env.game.troops[0].inventory.gold, 300);
  const schema = { kind: "record", fields: [{ name: "first", type: { kind: "value", codec: "int32" } }, { name: "second", type: { kind: "value", codec: "int32" } }] };
  const game = { first: 1, second: 2 };
  Object.defineProperty(game, "second", { enumerable: true, configurable: true, get() { return 2; }, set() { throw new Error("commit setter failed"); } });
  const editor = new EditorSession({ game, schema, schemas: {}, module: { entities: {}, settings: {} } });
  assert.throws(() => editor.applyAtomicBatch([{ path: "first", value: 10 }, { path: "second", value: 20 }]), /commit setter failed/);
  assert.equal(game.first, 1);
  assert.equal(editor.canUndo, false);
  assert.equal(editor.canRedo, false);
  assert.deepEqual(editor.dirtyPaths, []);
  assert.equal(editor.revision, 0);
});


test("one changed item ID keeps independent Native actions but blocks item mappings", () => {
  const items = [...module.entities.item_kinds];
  items[1] = { ...items[1], id: "itm_changed_fixture" };
  const altered = { ...module, entities: { ...module.entities, item_kinds: items } };
  const env = setup(clone(originalGame), altered);
  const { compatibility, capabilities } = env.evaluation;
  console.log("item-only compatibility", capabilities.size, [...capabilities.values()].filter(c => c.enabled).length);
  assert.equal(compatibility.state, "MISMATCH");
  assert.ok(compatibility.mismatched.some(entry => entry.table === "item_kinds"));
  assert.equal(capabilities.get("inventory.existing-record-edits").enabled, false);
  assert.equal(capabilities.get("enterprises.candidate-reading").enabled, false);
  assert.equal(capabilities.get("player.gold").enabled, true);
  const preview = plan(env, "player.setGold", { value: 450 });
  assert.equal(preview.applicable, true, preview.failures.join(" "));
  assert.ok(preview.warnings.some(text => /item/i.test(text)));
  assert.equal(execute(env, "player.setGold", { value: 450 }).applied, true);
  assert.deepEqual(env.editor.dirtyPaths, ["troops.0.inventory.gold"]);
  assert.equal(env.editor.undo(), true);
  assert.equal(env.game.troops[0].inventory.gold, 280);
  assert.equal(env.editor.redo(), true);
  const output = serializeSavedGame(env.game, altered);
  const reopened = verifySaveRoundTrip(output, altered);
  assert.equal(reopened.equal, true);
  assert.equal(reopened.parsed.game.troops[0].inventory.gold, 450);
  const invalid = clone(originalGame);
  invalid.parties.items[0].stacks = [];
  assert.equal(plan(setup(invalid, altered), "player.setGold", { value: 450 }).applicable, false);
  const noGold = clone(originalGame);
  delete noGold.troops[0].inventory.gold;
  assert.equal(plan(setup(noGold, altered), "player.setGold", { value: 450 }).applicable, false);
});
