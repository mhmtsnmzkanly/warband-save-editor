import { validateObservedCopies } from "../src/js/game/items/observed.js";
import { createSaveWorkerModuleData } from "../src/js/save-worker-module-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { EditorSession } from "../src/js/editor.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { createGameActionRegistry } from "../src/js/game/actions/registry.js";
import { createActionPlan } from "../src/js/game/actions/planner.js";
import { executeActionPlan } from "../src/js/game/actions/executor.js";
import { inventoryAccess, registerInventoryActions } from "../src/js/game/actions/inventory.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { allRecordSchemas, savedGameSchema } from "../src/js/records.js";
import { parseSavedGame, serializeSavedGame, verifySaveRoundTrip } from "../src/js/save.js";

const fixture = "tests/fixtures/native_sav_and_module";
const [bytes, ...moduleTexts] = await Promise.all([
  readFile(join(fixture, "sg00.sav")),
  ...REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join(fixture, name)))),
]);
const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, moduleTexts[index]]))).module;
const original = verifySaveRoundTrip(new Uint8Array(bytes), module).parsed.game;
const clone = (value) => structuredClone(value);

function setup(source = clone(original), activeModule = module) {
  const evaluation = gameProfileRegistry.evaluate({ profileId: "native", game: source, module: activeModule, metadata: activeModule.metadata ?? null });
  const context = createResolverContext({ game: source, module: activeModule, metadata: activeModule.metadata ?? null, profileEvaluation: evaluation });
  const editor = new EditorSession({ game: source, schema: savedGameSchema, schemas: allRecordSchemas, module: activeModule });
  const actions = registerInventoryActions(createGameActionRegistry());
  return { game: source, evaluation, context, editor, actions };
}
const plan = (env, actionId, params) => createActionPlan(env.actions, { actionId, params, context: env.context, editor: env.editor, profileEvaluation: env.evaluation });
const execute = (env, actionId, params) => {
  const actionPlan = plan(env, actionId, params);
  assert.equal(actionPlan.applicable, true, actionPlan.failures.join("; "));
  return executeActionPlan({ plan: actionPlan, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });
};
const player = (env) => env.game.troops[module.entities.troops.findIndex(({ id }) => id === "trp_player")];

test("inventory action plans preserve model and require explicit valid source and destination slots", () => {
  const env = setup();
  const before = serializeSavedGame(env.game, module);
  const move = plan(env, "inventory.moveItem", { sourceSlot: 7, targetSlot: 9 });
  assert.equal(move.applicable, true, move.failures.join("; "));
  assert.ok(move.warnings.some((warning) => /Conditional Native/.test(warning)));
  assert.equal(move.changes.length, 5);
  assert.deepEqual(serializeSavedGame(env.game, module), before);
  assert.equal(env.editor.canUndo, false);
  assert.equal(plan(env, "inventory.moveItem", { sourceSlot: 7, targetSlot: "" }).applicable, false);
  assert.equal(plan(env, "inventory.moveItem", { sourceSlot: 7, targetSlot: 8 }).applicable, false, "occupied destinations are never overwritten");
  assert.equal(plan(env, "inventory.moveItem", { sourceSlot: 96, targetSlot: 9 }).applicable, false);
});

test("move transfers all item bytes, reparses, and undo restores original fixture bytes", () => {
  const env = setup();
  const beforeBytes = serializeSavedGame(env.game, module);
  const beforeRecord = clone(player(env).inventory.inventory_items[7]);
  execute(env, "inventory.moveItem", { sourceSlot: 7, targetSlot: 9 });
  assert.equal(player(env).inventory.inventory_items[7].item_kind_id, -1);
  assert.deepEqual(player(env).inventory.inventory_items[9], beforeRecord);
  const editedBytes = serializeSavedGame(env.game, module);
  const reparsed = parseSavedGame(editedBytes, module).game;
  assert.deepEqual(reparsed.troops[0].inventory.inventory_items[9], beforeRecord);
  assert.equal(reparsed.troops[0].inventory.inventory_items[7].item_kind_id, -1);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, module), beforeBytes);
  assert.equal(env.editor.redo(), true);
  assert.deepEqual(serializeSavedGame(env.game, module), editedBytes);
});

test("swap and remove preserve untouched raw Item fields and use a single undo entry", () => {
  const env = setup();
  const originalA = clone(player(env).inventory.inventory_items[7]);
  const originalB = clone(player(env).inventory.inventory_items[8]);
  execute(env, "inventory.swapItems", { sourceSlot: 7, targetSlot: 8 });
  assert.deepEqual(player(env).inventory.inventory_items[7], originalB);
  assert.deepEqual(player(env).inventory.inventory_items[8], originalA);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(player(env).inventory.inventory_items[7], originalA);
  assert.deepEqual(player(env).inventory.inventory_items[8], originalB);
  execute(env, "inventory.removeItem", { slot: 7 });
  assert.equal(player(env).inventory.inventory_items[7].item_kind_id, -1);
  for (const field of ["hit_points", "_1", "modifier"]) assert.deepEqual(player(env).inventory.inventory_items[7][field], originalA[field]);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(player(env).inventory.inventory_items[7], originalA);
});

test("equipment transfer uses explicit destination, preserves full records, and rejects disabled food or incompatible gear", () => {
  const env = setup();
  const before = serializeSavedGame(env.game, module);
  const unequippedRecord = clone(player(env).inventory.equipped_items.item_0);
  execute(env, "inventory.removeItem", { slot: 7 });
  execute(env, "equipment.unequipToInventory", { equipmentSlot: "weapon_1", inventorySlot: 7 });
  assert.deepEqual(player(env).inventory.inventory_items[7], unequippedRecord);
  assert.equal(player(env).inventory.equipped_items.item_0.item_kind_id, -1);
  execute(env, "equipment.equipFromInventory", { equipmentSlot: "weapon_1", inventorySlot: 7 });
  assert.deepEqual(player(env).inventory.equipped_items.item_0, unequippedRecord);
  assert.equal(player(env).inventory.inventory_items[7].item_kind_id, -1);
  assert.equal(env.editor.undo(), true);
  assert.equal(player(env).inventory.inventory_items[7].item_kind_id, unequippedRecord.item_kind_id);
  assert.equal(plan(env, "equipment.equipFromInventory", { equipmentSlot: "food", inventorySlot: 8 }).applicable, false, "module disables food slot and the selected book is not food");
  while (env.editor.canUndo) assert.equal(env.editor.undo(), true);
  assert.deepEqual(serializeSavedGame(env.game, module), before);
});

test("equipment replacement returns the previous item to the explicitly selected inventory record", () => {
  const game = clone(original);
  const existingEquipment = clone(game.troops[0].inventory.equipped_items.item_2);
  game.troops[0].inventory.inventory_items[9] = clone(game.troops[0].inventory.equipped_items.item_0);
  const env = setup(game);
  const incoming = clone(player(env).inventory.inventory_items[9]);
  const planValue = plan(env, "equipment.replaceItem", { equipmentSlot: "weapon_3", inventorySlot: 9 });
  assert.equal(planValue.applicable, true, planValue.failures.join("; "));
  executeActionPlan({ plan: planValue, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });
  assert.deepEqual(player(env).inventory.equipped_items.item_2, incoming);
  assert.deepEqual(player(env).inventory.inventory_items[9], existingEquipment);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(player(env).inventory.equipped_items.item_2, existingEquipment);
});

test("modifier action changes only modifier and enforces the compiled allowlist", () => {
  const env = setup();
  const forbidden = plan(env, "inventory.setModifier", { slot: 7, modifier: 18 });
  assert.equal(forbidden.applicable, false);
  const equipmentRecord = clone(player(env).inventory.equipped_items.item_2);
  assert.equal(equipmentRecord.modifier, 2, "fixture weapon record carries a non-plain modifier");
  const equipmentChange = plan(env, "equipment.setModifier", { equipmentSlot: "weapon_3", modifier: 0 });
  assert.equal(equipmentChange.applicable, true, equipmentChange.failures.join("; "));
  executeActionPlan({ plan: equipmentChange, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });
  assert.equal(player(env).inventory.equipped_items.item_2.modifier, 0);
  assert.deepEqual(player(env).inventory.equipped_items.item_2.hit_points, equipmentRecord.hit_points);
  assert.deepEqual(player(env).inventory.equipped_items.item_2._1, equipmentRecord._1);
  assert.equal(env.editor.undo(), true);
  assert.equal(player(env).inventory.equipped_items.item_2.modifier, equipmentRecord.modifier);
  const current = player(env).inventory.inventory_items[7].modifier;
  const plain = plan(env, "inventory.setModifier", { slot: 7, modifier: 0 });
  if (current !== 0) {
    assert.equal(plain.applicable, true, plain.failures.join("; "));
    executeActionPlan({ plan: plain, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation });
    assert.equal(player(env).inventory.inventory_items[7].modifier, 0);
    assert.equal(env.editor.undo(), true);
    assert.equal(player(env).inventory.inventory_items[7].modifier, current);
  }
});

test("stale inventory plans and invalid item references are rejected without edits", () => {
  const env = setup();
  const stale = plan(env, "inventory.removeItem", { slot: 7 });
  env.editor.apply(["troops", 0, "inventory", "gold"], 281);
  assert.throws(() => executeActionPlan({ plan: stale, registry: env.actions, editor: env.editor, context: env.context, profileEvaluation: env.evaluation }), /stale/);
  assert.equal(player(env).inventory.inventory_items[7].item_kind_id, original.troops[0].inventory.inventory_items[7].item_kind_id);
  const invalidGame = clone(original);
  invalidGame.troops[0].inventory.inventory_items[7].item_kind_id = 9999;
  const invalid = setup(invalidGame);
  assert.equal(plan(invalid, "inventory.removeItem", { slot: 7 }).applicable, false);
  assert.equal(plan(invalid, "inventory.setModifier", { slot: 7, modifier: 0 }).applicable, false);
});

test("Big Diff profile cannot use Native inventory actions including bag addition", async () => {
  const env = setup();
  const bigSave = await readFile("tests/fixtures/sg00-big-diff-module.sav");
  const bigTexts = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(join("big-diff-module", name)))));
  const bigModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, index) => [name, bigTexts[index]]))).module;
  const bigGame = verifySaveRoundTrip(new Uint8Array(bigSave), bigModule).parsed.game;
  const mismatch = setup(bigGame, bigModule);
  assert.equal(plan(mismatch, "inventory.addItem", { itemIndex: 1, count: 1 }).applicable, false);
  assert.equal(mismatch.actions.get("equipment.spawnItem"), null);
  assert.equal(plan(mismatch, "inventory.removeItem", { slot: 0 }).applicable, false);
  assert.ok(plan(env, "inventory.moveItem", { sourceSlot: 7, targetSlot: 9 }).applicable);
});

test("bag addition follows observed Native records across categories, undo, redo and reparse", async () => {
  const { createItemCatalog } = await import("../src/js/game/items/catalog.js");
  const { itemRecordDefaults } = await import("../src/js/game/items/addition.js");
  const catalog = createItemCatalog(module);
  const samples = new Map();
  for (const troop of original.troops) {
    for (const row of troop.inventory?.inventory_items ?? []) {
      const item = catalog.getByIndex(row.item_kind_id);
      if (!item || row.modifier !== 0) continue;
      const fields = itemRecordDefaults(item, 0);
      if (fields.error) continue;
      assert.equal(row._1, 0);
      assert.equal(fields.hit_points, row.hit_points, item.id);
      samples.set(item.category.id, item);
    }
  }
  const env = setup();
  const slots = player(env).inventory.inventory_items;
  const before = clone(slots);
  const categories = ["food", "trade-goods", "body-armor", "one-handed-weapons", "shields", "ammunition", "horses", "books"];
  const expected = [];
  for (const category of categories) {
    const item = samples.get(category);
    assert.ok(item, category);
    const params = { itemIndex: item.index, count: 1 };
    const candidate = plan(env, "inventory.addItem", params);
    assert.equal(candidate.applicable, true, candidate.failures.join(" "));
    const [slot] = candidate.details.targets;
    assert.equal(slots[slot].item_kind_id, -1);
    assert.equal(execute(env, "inventory.addItem", params).applied, true);
    assert.equal(env.editor.undo(), true);
    assert.deepEqual(slots[slot], before[slot]);
    assert.equal(env.editor.redo(), true);
    expected.push([slot, item.index]);
  }
  const checked = verifySaveRoundTrip(serializeSavedGame(env.game, module), module);
  assert.equal(checked.equal, true);
  for (const [slot, id] of expected) assert.equal(checked.parsed.game.troops[0].inventory.inventory_items[slot].item_kind_id, id);
  assert.deepEqual(slots[7], before[7]);
  assert.deepEqual(slots[8], before[8]);
});

test("multiple records are atomic and reject invalid modifiers, occupied slots and capacity overflow", () => {
  const env = setup();
  const itemIndex = module.entities.item_kinds.find(row => row.id === "itm_bread").index;
  const add = overrides => plan(env, "inventory.addItem", { count: 2, itemIndex, ...overrides });
  for (const invalid of [{ modifier: 255 }, { count: 29 }, { count: 0 }, { slot: 7 }, { slot: 31 }, { itemIndex: 0 }]) {
    assert.equal(add(invalid).applicable, false);
  }
  assert.deepEqual(env.editor.dirtyPaths, []);
  assert.deepEqual(add({ slot: 9 }).details.targets, [9, 0]);
  assert.equal(execute(env, "inventory.addItem", { count: 2, itemIndex, slot: 9 }).applied, true);
  assert.equal(player(env).inventory.inventory_items[0].hit_points, 0);
  assert.equal(player(env).inventory.inventory_items[0].modifier, 0);
  assert.equal(env.editor.undo(), true);
  assert.deepEqual(player(env).inventory.inventory_items, original.troops[0].inventory.inventory_items);
});

test("inventory access does not require an occupied slot for the first addition", () => {
  const game = clone(original);
  for (const row of game.troops[0].inventory.inventory_items) Object.assign(row, {item_kind_id:-1, hit_points:0, modifier:0, _1:0});
  const env = setup(game);
  const permission = inventoryAccess({context:env.context,editor:env.editor,profileEvaluation:env.evaluation});
  assert.equal(permission.failures, undefined);
  execute(env, "inventory.addItem", {itemIndex:121,count:1});
  assert.equal(player(env).inventory.inventory_items[0].item_kind_id,121);
  env.editor.undo();
  assert.ok(player(env).inventory.inventory_items.every(row => row.item_kind_id === -1));
});

test("Diplomacy bag copy requires exact item and troop signatures and a plain saved merchandise example", async () => {
  const data = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
  const files = new Map();
  for (const name of REQUIRED_MODULE_FILES) files.set(name, decodeModuleText(name, await readFile(join("big-diff-module", name))));
  const mod = parseModule(files).module;
  const game = parseSavedGame(data, mod).game;
  const env = setup(game, mod);
  const itemIndex = mod.entities.item_kinds.find(d => d.id === "itm_white_gambeson1").index;
  const action = "inventory.copyObserved";
  const params = { itemIndex, count: 2 };
  const candidate = plan(env,action,params);
  assert.equal(candidate.applicable,true,candidate.failures.join(" "));
  assert.deepEqual(candidate.details.targets,[12,13]);
  const {troop,slot} = candidate.details.example;
  const example = game.troops[troop].inventory.inventory_items[slot];
  const bag = game.troops[0].inventory.inventory_items;
  const original = structuredClone(bag.slice(12,14));
  const hp = example.hit_points;
  example.hit_points++;
  assert.equal(plan(env,action,params).applicable,false);
  example.hit_points = hp;
  for (const invalid of [{modifier:1},{slot:14},{itemIndex:1},{count:16}]) {
    assert.equal(plan(env,action,{...params,...invalid}).applicable,false);
  }
  const definition = mod.entities.item_kinds[itemIndex];
  const altered = {...mod, entities:{...mod.entities,item_kinds:mod.entities.item_kinds.with(itemIndex,{...definition,id:"itm_wrong"})}};
  assert.equal(plan(setup(game,altered),action,params).applicable,false);
  const name = game.header.player_name.value;
  game.header.player_name.value = "Other";
  assert.equal(plan(env,action,params).applicable,false);
  game.header.player_name.value = name;
  execute(env,action,params);
  for (const target of [12,13]) assert.deepEqual(bag[target],example);
  const after = serializeSavedGame(game,mod);
  env.editor.undo();
  assert.deepEqual(serializeSavedGame(game,mod),data);
  env.editor.redo();
  assert.deepEqual(serializeSavedGame(game,mod),after);
  const worker = createSaveWorkerModuleData(mod,null,{ observed:true });
  const edits = env.editor.pendingEdits;
  assert.equal(edits.filter(e => e.guard && e.path.at(-1) === "item_kind_id").length,2);
  validateObservedCopies(env.editor,worker,edits);
  assert.throws(() => validateObservedCopies(env.editor,altered,edits), /saved example/);
  bag[13].modifier = 1;
  assert.throws(() => validateObservedCopies(env.editor,worker,edits), /destination/);
  bag[13].modifier = 0;
  const reopened = parseSavedGame(after,mod).game;
  for (const target of [12,13]) assert.deepEqual(reopened.troops[0].inventory.inventory_items[target],example);
  reopened.troops[0].inventory.inventory_items.splice(12,2,...original);
  assert.deepEqual(serializeSavedGame(reopened,mod),data);
});
