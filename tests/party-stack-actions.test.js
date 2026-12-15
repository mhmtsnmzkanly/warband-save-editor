import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { createGameActionRegistry } from "../src/js/game/actions/registry.js";
import { createActionPlan } from "../src/js/game/actions/planner.js";
import { executeActionPlan } from "../src/js/game/actions/executor.js";
import { registerPartyStackActions } from "../src/js/game/actions/party-stacks.js";

const dir = "tests/fixtures/native_sav_and_module";
const bytes = new Uint8Array(await readFile(`${dir}/sg00.sav`));
const metadata = await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8");
const decoded = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`${dir}/${name}`))));
const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, decoded[i]])), { metadataText: metadata }).module;
const original = verifySaveRoundTrip(bytes, module).parsed.game;
const setup = (game = structuredClone(original), activeModule = module) => {
  const evaluation = gameProfileRegistry.evaluate({ profileId: "native", game, module: activeModule, metadata: activeModule.metadata });
  const context = createResolverContext({ game, module: activeModule, metadata: activeModule.metadata, profileEvaluation: evaluation });
  const editor = new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas, module: activeModule });
  const actions = registerPartyStackActions(createGameActionRegistry());
  return { game, evaluation, context, editor, actions, module: activeModule };
};
const findStack = (env) => {
  for (let party = 0; party < env.game.parties.items.length; party += 1) {
    const row = env.game.parties.items[party];
    if (!row.present) continue;
    for (let stack = 0; stack < (row.stacks ?? []).length; stack += 1) {
      const troopIndex = Number(row.stacks[stack].troop_id);
      const troop = env.module.entities.troops[troopIndex];
      if (troop?.id && !(Number(troop.flags) & 16)) return { party, stack, troopIndex };
    }
  }
  throw new Error("Fixture has no existing non-hero party stack.");
};
const plan = (env, actionId, params) => createActionPlan(env.actions, { actionId, params, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
const apply = (env, candidate) => executeActionPlan({ plan: candidate, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });

test("existing non-hero stack count edit changes one field and round-trips with undo/redo", () => {
  const env = setup(), target = findStack(env), path = ["parties", "items", target.party, "stacks", target.stack, "num_troops"];
  const before = serializeSavedGame(env.game, env.module), value = env.editor.get(path);
  const candidate = plan(env, "party.stack.setCount", { party: target.party, stack: target.stack, value: value + 1 });
  assert.equal(candidate.applicable, true);
  assert.equal(candidate.changes.length, 1);
  assert.deepEqual(candidate.changes[0].path.map(String), path.map(String));
  apply(env, candidate);
  const after = serializeSavedGame(env.game, env.module);
  assert.equal(verifySaveRoundTrip(after, env.module).equal, true);
  assert.equal(env.editor.get(path), value + 1);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, env.module), before);
  assert.equal(env.editor.redo(), true);
  assert.deepEqual(serializeSavedGame(env.game, env.module), after);
});

test("stack wounded writes stay within total and hero count edits remain blocked", () => {
  const env = setup(), target = findStack(env), row = env.game.parties.items[target.party].stacks[target.stack];
  assert.equal(plan(env, "party.stack.setWounded", { party: target.party, stack: target.stack, value: row.num_troops + 1 }).applicable, false);
  assert.equal(plan(env, "party.stack.setCount", { party: target.party, stack: target.stack, value: -1 }).applicable, false);
  const heroStack = env.game.parties.items.flatMap((party, partyIndex) => (party.present ? (party.stacks ?? []).map((stack, stackIndex) => ({ partyIndex, stackIndex, stack })) : [])).find(({ stack }) => Number(env.module.entities.troops[Number(stack.troop_id)]?.flags) & 16);
  if (heroStack) assert.equal(plan(env, "party.stack.setCount", { party: heroStack.partyIndex, stack: heroStack.stackIndex, value: heroStack.stack.num_troops + 1 }).applicable, false);
});

test("absent parties and module mismatch cannot produce stack edits", async () => {
  const env = setup();
  const absent = env.game.parties.items.findIndex((row) => !row.present);
  assert.equal(plan(env, "party.stack.setCount", { party: absent, stack: 0, value: 1 }).applicable, false);
  const bigBytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
  const bigTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`big-diff-module/${name}`))));
  const bigModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, bigTexts[i]]))).module;
  const bigGame = verifySaveRoundTrip(bigBytes, bigModule).parsed.game;
  const mismatch = setup(bigGame, bigModule), target = findStack(mismatch);
  assert.equal(plan(mismatch, "party.stack.setCount", { party: target.party, stack: target.stack, value: 1 }).applicable, false);
});

import { planRoster, soldierCatalog } from "../src/js/game/actions/roster.js";

test("Native roster branches, capacity, healthy transfers and protected rows", () => {
  const env = setup();
  const change = (amount, target, source) => planRoster(env.game, module, env.evaluation, { amount, target, source });
  const catalog = soldierCatalog(module);
  assert.deepEqual(catalog.find(t => t.index === 36).upgrades, [37, 40]);
  for (const id of [0, 34, -1, 9999]) assert.throws(() => change(1, id), /target/);
  assert.throws(() => change(58, 36), /capacity/);
  const added = change(10, 36);
  assert.equal(added.limit, 58);
  assert.equal(env.game.parties.items[0].stacks.length, 1);
  env.game.parties.items[0].stacks = added.stacks;
  env.game.player_party_troop_stacks = added.supplements;
  assert.equal(change(2, 36).stacks[1].num_troops, 12);
  assert.throws(() => change(4, 38, 36), /branch/);
  assert.deepEqual(change(4, 40, 36).stacks.map(s => s.num_troops), [1, 6, 4]);
  const full = change(10, 37, 36);
  assert.deepEqual(full.stacks.map(s => s.troop_id), [0, 37]);
  assert.equal(full.supplements.length, 1);
  added.stacks[1].num_wounded_troops = 7;
  assert.throws(() => change(4, 37, 36), /healthy/);
  added.supplements[0].experience.value = 1;
  assert.throws(() => change(3, 37, 36), /experience/);
});

test("roster pairs survive undo, redo, replay and byte-level reset", () => {
  const env = setup();
  const { editor, game, evaluation } = env;
  const change = (amount, target, source) => {
    const result = planRoster(game, module, evaluation, { amount, target, source });
    editor.applyPlayerRoster(result.stacks, result.supplements);
  };
  change(10, 36);
  change(2, 40);
  change(4, 40, 36);
  const output = serializeSavedGame(game, module);
  const check = verifySaveRoundTrip(output, module);
  assert.equal(check.equal, true);
  assert.deepEqual(check.parsed.game.parties.items[0].stacks.map(s => s.num_troops), [1,6,6]);
  assert.equal(check.parsed.game.player_party_troop_stacks.length, 2);
  editor.undo();
  assert.equal(game.parties.items[0].stacks[1].num_troops, 10);
  editor.redo();
  assert.deepEqual(serializeSavedGame(game, module), output);
  const replay = setup();
  assert.equal(editor.pendingEdits.length, 1);
  replay.editor.applyPlayerRoster(...editor.pendingEdits[0].value);
  assert.deepEqual(serializeSavedGame(replay.game, module), output);
  assert.throws(() => editor.applyPlayerRoster(game.parties.items[0].stacks, []));
  assert.deepEqual(serializeSavedGame(game, module), output);
  const next = setup(check.parsed.game);
  next.editor.apply(["parties","items",0,"stacks",1,"num_troops"], 5);
  const full = planRoster(next.game, module, next.evaluation, { amount: 5, source: 36, target: 40 });
  next.editor.applyPlayerRoster(full.stacks, full.supplements);
  assert.equal(next.editor.pendingEdits.length, 1);
  next.editor.undo();
  assert.equal(next.editor.isDirty, true);
  next.editor.undo();
  assert.equal(next.editor.isDirty, false);
  editor.resetSession();
  assert.deepEqual(serializeSavedGame(game, module), bytes);
});

test("partial and full promotions preserve a companion and a wounded prisoner of the target type", () => {
  const game = structuredClone(original);
  const hero = module.entities.troops.find(t => t.id === "trp_npc1").index;
  const companion = { troop_id: hero, num_troops: 1, num_wounded_troops: 0, flags: 0 };
  const prisoner = { troop_id: 40, num_troops: 3, num_wounded_troops: 1, flags: 1 };
  game.parties.items[0].stacks.push(companion, prisoner);
  const aux = { experience: { value: 0, bits: 0 }, num_upgradeable: 0, troop_dnas: Array(32).fill(27) };
  game.player_party_troop_stacks.push(aux);
  const before = serializeSavedGame(game, module);
  const { evaluation, editor } = setup(game);
  const change = (amount, target, source) => {
    const result = planRoster(game, module, evaluation, { amount, target, source });
    editor.applyPlayerRoster(result.stacks, result.supplements);
  };
  assert.throws(() => change(1, hero), /target/);
  change(10, 36);
  change(4, 40, 36);
  assert.deepEqual(game.parties.items[0].stacks.map(s => s.num_troops), [1,1,6,4,3]);
  assert.deepEqual(game.player_party_troop_stacks.at(-1), aux);
  change(6, 40, 36);
  const check = verifySaveRoundTrip(serializeSavedGame(game, module), module);
  assert.ok(check.equal);
  const saved = check.parsed.game;
  const rows = saved.parties.items[0].stacks;
  assert.deepEqual(rows.map(s => s.num_troops), [1,1,10,3]);
  assert.deepEqual(rows[1], companion);
  assert.deepEqual(rows.at(-1), prisoner);
  assert.deepEqual(saved.player_party_troop_stacks.at(-1), aux);
  editor.resetSession();
  assert.deepEqual(serializeSavedGame(game, module), before);
});
