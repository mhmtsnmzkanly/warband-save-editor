import { observedBagEvidence } from "../items/observed.js";
import { planBagAddition } from "../items/addition.js";
import { translate } from "../../i18n.js";
import { createPlayerResolver } from "../resolvers/player.js";
import { unwrapStoredValue } from "../resolvers/references.js";
import { createItemCatalog, itemModifierAllowed } from "../items/catalog.js";

const ITEM_FIELDS = Object.freeze(["item_kind_id", "hit_points", "_1", "modifier"]);
const EQUIPMENT_FIELDS = Object.freeze({ weapon_1: "item_0", weapon_2: "item_1", weapon_3: "item_2", weapon_4: "item_3", head: "head", body: "body", foot: "foot", gloves: "gloves", horse: "horse", food: "food" });
const ARMOR_SLOT = Object.freeze({ head: "head-armor", body: "body-armor", foot: "foot-armor", gloves: "gloves", horse: "horses", food: "food" });
const WEAPON_CATEGORIES = new Set(["one-handed-weapons", "two-handed-weapons", "polearms", "bows", "crossbows", "throwing-weapons", "ammunition", "shields", "firearms"]);
const slotNumber = (value) => value === null || value === undefined || (typeof value === "string" && !/^\d+$/.test(value.trim())) ? NaN : Number(value);

const raw = (value) => unwrapStoredValue(value);
function playerIndex(context) {
  const result = createPlayerResolver(context).getIdentity();
  return result.value && ["RESOLVED", "CONDITIONAL"].includes(result.status) ? result.value.troopIndex : null;
}
function itemAt(editor, path) {
  const record = Object.fromEntries(ITEM_FIELDS.map((field) => [field, raw(editor.get([...path, field]))]));
  return record;
}
function isEmpty(item) { return item && item.item_kind_id === -1; }
function isOccupied(item, catalog) { return item && Number.isSafeInteger(item.item_kind_id) && item.item_kind_id >= 0 && catalog.getByIndex(item.item_kind_id); }
function copyChanges(from, to, editor) {
  return ITEM_FIELDS.map((field) => ({ path: [...to, field], value: raw(editor.get([...from, field])) }));
}
function replaceChanges(aPath, bPath, editor) {
  return [...copyChanges(aPath, bPath, editor), ...copyChanges(bPath, aPath, editor)];
}
export function inventoryAccess({ context, editor, profileEvaluation, paths = [] }) {
  if (!editor) return { failures: ["Open an editable save first."] };
  const profile = profileEvaluation?.profile;
  const compatibility = profileEvaluation?.compatibility;
  if (profile?.id !== "native" || !compatibility || ["MISMATCH", "UNKNOWN"].includes(compatibility.state)) return { failures: [`Native inventory actions are disabled because profile compatibility is ${compatibility?.state ?? "UNKNOWN"}.`] };
  if (!context?.active || !context.matchesGame?.(editor.game)) return { failures: ["The active resolver context does not reference this editor session."] };
  const identity = createPlayerResolver(context).getIdentity();
  if (!identity.value || !["RESOLVED", "CONDITIONAL"].includes(identity.status)) return { failures: [identity.issues?.[0] ?? "Player identity is not verified."] };
  const cap = profileEvaluation.capabilities?.get("inventory.existing-record-edits");
  if (!cap?.enabled || cap.status !== "EDIT_PIPELINE_VERIFIED" || !["ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"].every((evidence) => cap.evidence.includes(evidence))) return { failures: ["Existing inventory record edits have no verified write evidence for this profile."] };
  const matched = new Set(compatibility.matchedDependencies ?? []);
  for (const dependency of ["table:item_kinds", "table:troops", "symbol:troops:trp_player", "symbol:parties:p_main_party", "structure:troops", "structure:player-main-party"]) if (!matched.has(dependency)) return { failures: [`Required profile evidence '${dependency}' did not match.`] };
  for (const path of paths) if (editor.get(path) === undefined || !editor.schemaAt(path)) return { failures: [`Required save path '${path.join(".")}' is unavailable or has no schema.`] };
  return { warnings: compatibility.state === "PARTIAL_MATCH" ? [...(compatibility.warnings ?? []), "Conditional Native inventory edit: module table order matches, but save/module provenance and script equivalence are not confirmed."] : [] };
}
function action(id, title, description, parameters, plan, limitations = []) {
  return { id, title, description, parameters, capabilities: ["inventory.existing-record-edits"], profileRequirements: ["native", "player.identity", "table:item_kinds"], preconditions: ["verified player identity", "matching item table", "existing item record paths"], limitations, plan };
}

const additionParameters = [
  { name: "itemIndex", type: "integer", required: true }, { name: "count", type: "integer", required: true },
  { name: "modifier", type: "integer" }, { name: "slot", type: "integer" },
];

function planAddition({ params: input, context, editor, profileEvaluation }, copyObserved = false) {
  const observed = copyObserved ? observedBagEvidence(editor.game, context.snapshot.module, editor.dirtyPaths) : null;
  if (copyObserved && !observed) return { failures: [translate("add.blocked", input.locale)] };
  const permission = copyObserved ? { warnings: [translate("add.observed", input.locale)] }
    : inventoryAccess({ context, editor, profileEvaluation });
  if (permission.failures) return permission;
  const i = copyObserved ? 0 : playerIndex(context);
  const itemIndex = slotNumber(input.itemIndex);
  const definition = context.snapshot.module.entities.item_kinds?.[itemIndex];
  if (!Number.isSafeInteger(itemIndex) || itemIndex < 0 || definition?.index !== itemIndex) return { failures: [translate("add.unknown", input.locale)] };
  const example = observed?.get(itemIndex);
  if (observed && (!example || slotNumber(input.modifier ?? 0) !== 0)) return { failures: [translate("add.unobserved", input.locale)] };
  const troop = editor.game.troops[i];
  const addition = planBagAddition(troop, definition, {
    count: slotNumber(input.count), modifier: slotNumber(input.modifier ?? 0),
    slot: input.slot == null || input.slot === "" ? null : slotNumber(input.slot),
  });
  if (addition.error) return { failures: [translate("add." + addition.error, input.locale, addition)] };
  const changes = addition.targets.flatMap(index => Object.entries(addition.fields).flatMap(([key, value]) => {
    const path = ["troops", i, "inventory", "inventory_items", index, key];
    return editor.get(path) === value ? [] : [{ path, value }];
  }));
  return { targetEntityId: `troops:trp_player:inventory:${definition.id}`, changes, warnings: permission.warnings, details: { targets: addition.targets, example } };
}

export function registerInventoryActions(registry) {
  const params = [{ name: "sourceSlot", type: "integer", required: true }, { name: "targetSlot", type: "integer", required: true }];
  const specs = [
    action("inventory.addItem", "Add item", "Place one record per item in verified empty bag slots.", additionParameters, planAddition),
    {
      id: "inventory.copyObserved", title: "Copy observed item", description: "Copy a plain merchandise record to an empty player bag slot.",
      parameters: additionParameters, capabilities: [], profileRequirements: ["Diplomacy_4.litdum 1.7"],
      limitations: ["Plain merchandise with matching saved examples only."],
      plan: args => planAddition(args, true),
    },
    action("inventory.moveItem", "Move inventory item", "Move an existing item record to a selected empty serialized slot.", params, ({ params: input, context, editor, profileEvaluation }) => {
      const i = playerIndex(context), source = slotNumber(input.sourceSlot), target = slotNumber(input.targetSlot);
      if (i === null || !Number.isInteger(source) || !Number.isInteger(target) || source < 0 || target < 0 || source >= 96 || target >= 96 || source === target) return { failures: ["Choose two different serialized inventory slots from 0 to 95."] };
      const a = ["troops", i, "inventory", "inventory_items", source], b = ["troops", i, "inventory", "inventory_items", target];
      const catalog = createItemCatalog(context.snapshot.module), from = itemAt(editor, a), to = itemAt(editor, b);
      if (!isOccupied(from, catalog)) return { failures: ["The source slot is empty or contains an invalid item reference."] };
      if (!isEmpty(to)) return { failures: ["The selected destination must be an empty serialized slot."] };
      const paths = [...ITEM_FIELDS.map((field) => [...a, field]), ...ITEM_FIELDS.map((field) => [...b, field])];
      const permission = inventoryAccess({ context, editor, profileEvaluation, paths });
      return { targetEntityId: `troops:trp_player:inventory:${source}`, changes: permission.failures ? [] : [...copyChanges(a, b, editor), { path: [...a, "item_kind_id"], value: -1 }], failures: permission.failures ?? [], warnings: permission.warnings ?? [] };
    }, ["Uses a user-selected empty serialized record; engine usable capacity remains unknown."]),
    action("inventory.swapItems", "Swap inventory items", "Swap two existing item records without interpreting amount or hit points.", params, ({ params: input, context, editor, profileEvaluation }) => {
      const i = playerIndex(context), source = slotNumber(input.sourceSlot), target = slotNumber(input.targetSlot);
      if (i === null || !Number.isInteger(source) || !Number.isInteger(target) || source < 0 || target < 0 || source >= 96 || target >= 96 || source === target) return { failures: ["Choose two different serialized inventory slots from 0 to 95."] };
      const a = ["troops", i, "inventory", "inventory_items", source], b = ["troops", i, "inventory", "inventory_items", target];
      const catalog = createItemCatalog(context.snapshot.module);
      if (!isOccupied(itemAt(editor, a), catalog) || !isOccupied(itemAt(editor, b), catalog)) return { failures: ["Both selected slots must contain valid item records."] };
      const paths = [...ITEM_FIELDS.map((field) => [...a, field]), ...ITEM_FIELDS.map((field) => [...b, field])];
      const permission = inventoryAccess({ context, editor, profileEvaluation, paths });
      return { targetEntityId: `troops:trp_player:inventory:${source}-${target}`, changes: permission.failures ? [] : replaceChanges(a, b, editor), failures: permission.failures ?? [], warnings: permission.warnings ?? [] };
    }, ["Moves complete serialized item records and preserves raw _1/hit_points values."]),
    action("inventory.removeItem", "Remove inventory item", "Mark a selected existing inventory record as empty.", [{ name: "slot", type: "integer", required: true }], ({ params: input, context, editor, profileEvaluation }) => {
      const i = playerIndex(context), slot = slotNumber(input.slot);
      if (i === null || !Number.isInteger(slot) || slot < 0 || slot >= 96) return { failures: ["Choose a serialized inventory slot from 0 to 95."] };
      const itemPath = ["troops", i, "inventory", "inventory_items", slot], item = itemAt(editor, itemPath), catalog = createItemCatalog(context.snapshot.module);
      if (!isOccupied(item, catalog)) return { failures: ["The selected record is empty or its item reference is invalid."] };
      const path = [...itemPath, "item_kind_id"], permission = inventoryAccess({ context, editor, profileEvaluation, paths: [path] });
      return { targetEntityId: `troops:trp_player:inventory:${slot}`, changes: permission.failures ? [] : [{ path, value: -1 }], failures: permission.failures ?? [], warnings: permission.warnings ?? ["Raw hit_points, _1 and modifier bytes are retained in the now-empty record."] };
    }, ["Only the observed -1 empty sentinel is written; the remaining raw record fields are left intact."]),
    action("inventory.setModifier", "Change item modifier", "Change only the modifier byte on a selected inventory item.", [{ name: "slot", type: "integer", required: true }, { name: "modifier", type: "integer", required: true }], ({ params: input, context, editor, profileEvaluation }) => {
      const i = playerIndex(context), slot = slotNumber(input.slot), modifier = slotNumber(input.modifier);
      if (i === null || !Number.isInteger(slot) || slot < 0 || slot >= 96) return { failures: ["Choose a serialized inventory slot from 0 to 95."] };
      const catalog = createItemCatalog(context.snapshot.module), path = ["troops", i, "inventory", "inventory_items", slot], item = itemAt(editor, path), definition = catalog.getByIndex(item.item_kind_id);
      if (!definition) return { failures: ["The selected record does not reference a valid item definition."] };
      if (!itemModifierAllowed(definition, modifier)) return { failures: ["This modifier is not allowed by the selected module's item modifier bitmask."] };
      const fieldPath = [...path, "modifier"], permission = inventoryAccess({ context, editor, profileEvaluation, paths: [fieldPath] });
      return { targetEntityId: `troops:trp_player:inventory:${slot}`, changes: permission.failures ? [] : [{ path: fieldPath, value: modifier }], failures: permission.failures ?? [], warnings: permission.warnings ?? [] };
    }, ["Modifier bitmask comes from the selected compiled item table; gameplay effects are not verified."]),
  ];
  for (const spec of specs) registry.register(spec);

  const transfer = (id, title, direction) => registry.register(action(id, title, direction === "equip" ? "Transfer a selected inventory record to a compatible empty equipment slot." : "Transfer a selected equipment record to a user-selected empty inventory record.", [{ name: "equipmentSlot", type: "enum", values: Object.keys(EQUIPMENT_FIELDS), required: true }, { name: "inventorySlot", type: "integer", required: true }], ({ params: input, context, editor, profileEvaluation }) => {
    const i = playerIndex(context), field = EQUIPMENT_FIELDS[input.equipmentSlot], slot = slotNumber(input.inventorySlot);
    if (i === null || !field || !Number.isInteger(slot) || slot < 0 || slot >= 96) return { failures: ["Choose an equipment slot and serialized inventory slot from 0 to 95."] };
    if (input.equipmentSlot === "food" && context.snapshot.module.settings?.disable_food_slot === "1") return { failures: ["The selected module disables the food equipment slot."] };
    const inventoryPath = ["troops", i, "inventory", "inventory_items", slot], equipmentPath = ["troops", i, "inventory", "equipped_items", field];
    const inv = itemAt(editor, inventoryPath), equipped = itemAt(editor, equipmentPath), catalog = createItemCatalog(context.snapshot.module);
    if (direction === "equip") {
      const definition = catalog.getByIndex(inv.item_kind_id);
      if (!definition) return { failures: ["The inventory record does not reference a valid item."] };
      if (!isEmpty(equipped)) return { failures: ["The equipment slot is occupied. Unequip or explicitly swap its current item first."] };
      const expected = ARMOR_SLOT[input.equipmentSlot];
      const compatible = expected ? definition.category.id === expected : WEAPON_CATEGORIES.has(definition.category.id);
      if (!compatible) return { failures: [`${definition.category.title} is not structurally compatible with ${input.equipmentSlot.replaceAll("_", " ")}.`] };
      if (definition.systemItem) return { failures: ["System/placeholder items are not enabled for equipment transfers."] };
    } else {
      if (!isOccupied(equipped, catalog)) return { failures: ["The selected equipment slot is empty or invalid."] };
      if (!isEmpty(inv)) return { failures: ["Choose an explicitly selected empty serialized inventory record; capacity is not inferred."] };
    }
    const paths = [...ITEM_FIELDS.map((key) => [...inventoryPath, key]), ...ITEM_FIELDS.map((key) => [...equipmentPath, key])];
    const permission = inventoryAccess({ context, editor, profileEvaluation, paths });
    const changes = direction === "equip" ? [...copyChanges(inventoryPath, equipmentPath, editor), { path: [...inventoryPath, "item_kind_id"], value: -1 }]
      : [...copyChanges(equipmentPath, inventoryPath, editor), { path: [...equipmentPath, "item_kind_id"], value: -1 }];
    return { targetEntityId: `troops:trp_player:equipment:${input.equipmentSlot}`, changes: permission.failures ? [] : changes, failures: permission.failures ?? [], warnings: [...(permission.warnings ?? []), "Equipment slot schema and item-type mapping are structural checks; runtime use is not IN_GAME_VERIFIED."] };
  }));
  transfer("equipment.equipFromInventory", "Equip existing item", "equip");
  transfer("equipment.unequipToInventory", "Unequip to selected slot", "unequip");
  registry.register(action("equipment.replaceItem", "Swap equipment with inventory item", "Exchange an equipped item with an item in the selected inventory slot.", [{ name: "equipmentSlot", type: "enum", values: Object.keys(EQUIPMENT_FIELDS), required: true }, { name: "inventorySlot", type: "integer", required: true }], ({ params: input, context, editor, profileEvaluation }) => {
    const i = playerIndex(context), field = EQUIPMENT_FIELDS[input.equipmentSlot], slot = slotNumber(input.inventorySlot);
    if (i === null || !field || !Number.isInteger(slot) || slot < 0 || slot >= 96) return { failures: ["Choose an equipment slot and serialized inventory slot from 0 to 95."] };
    const inventoryPath = ["troops", i, "inventory", "inventory_items", slot], equipmentPath = ["troops", i, "inventory", "equipped_items", field];
    const inventoryItem = itemAt(editor, inventoryPath), equippedItem = itemAt(editor, equipmentPath), catalog = createItemCatalog(context.snapshot.module);
    const definition = catalog.getByIndex(inventoryItem.item_kind_id);
    if (!definition || !isOccupied(equippedItem, catalog)) return { failures: ["Both inventory and equipment records must contain valid items."] };
    const expected = ARMOR_SLOT[input.equipmentSlot], compatible = expected ? definition.category.id === expected : WEAPON_CATEGORIES.has(definition.category.id);
    if (!compatible || definition.systemItem) return { failures: ["The selected item is a system item or is incompatible with this equipment slot."] };
    const paths = [...ITEM_FIELDS.map((key) => [...inventoryPath, key]), ...ITEM_FIELDS.map((key) => [...equipmentPath, key])];
    const permission = inventoryAccess({ context, editor, profileEvaluation, paths });
    return { targetEntityId: `troops:trp_player:equipment:${input.equipmentSlot}`, changes: permission.failures ? [] : replaceChanges(inventoryPath, equipmentPath, editor), failures: permission.failures ?? [], warnings: [...(permission.warnings ?? []), "The previous equipment record is moved back into the selected inventory slot; no item is discarded."] };
  }, ["The previous equipped item is preserved by a full record swap."]));
  registry.register(action("equipment.clearSlot", "Clear equipment slot", "Mark the selected equipment record as empty.", [{ name: "equipmentSlot", type: "enum", values: Object.keys(EQUIPMENT_FIELDS), required: true }], ({ params: input, context, editor, profileEvaluation }) => {
    const i = playerIndex(context), field = EQUIPMENT_FIELDS[input.equipmentSlot];
    if (i === null || !field) return { failures: ["Choose a valid equipment slot."] };
    const path = ["troops", i, "inventory", "equipped_items", field], item = itemAt(editor, path), catalog = createItemCatalog(context.snapshot.module);
    if (!isOccupied(item, catalog)) return { failures: ["The selected equipment slot is empty or invalid."] };
    const fieldPath = [...path, "item_kind_id"], permission = inventoryAccess({ context, editor, profileEvaluation, paths: [fieldPath] });
    return { targetEntityId: `troops:trp_player:equipment:${input.equipmentSlot}`, changes: permission.failures ? [] : [{ path: fieldPath, value: -1 }], failures: permission.failures ?? [], warnings: [...(permission.warnings ?? []), "Raw hit_points, _1 and modifier bytes are retained in the now-empty record."] };
  }));
  registry.register(action("equipment.setModifier", "Change equipment modifier", "Change only the modifier byte of an equipped item.", [{ name: "equipmentSlot", type: "enum", values: Object.keys(EQUIPMENT_FIELDS), required: true }, { name: "modifier", type: "integer", required: true }], ({ params: input, context, editor, profileEvaluation }) => {
    const i = playerIndex(context), field = EQUIPMENT_FIELDS[input.equipmentSlot], modifier = slotNumber(input.modifier);
    if (i === null || !field) return { failures: ["Choose a valid equipment slot."] };
    const path = ["troops", i, "inventory", "equipped_items", field], item = itemAt(editor, path), catalog = createItemCatalog(context.snapshot.module), definition = catalog.getByIndex(item.item_kind_id);
    if (!definition) return { failures: ["The selected equipment slot does not reference a valid item."] };
    if (!itemModifierAllowed(definition, modifier)) return { failures: ["This modifier is not allowed by the selected module's item modifier bitmask."] };
    const fieldPath = [...path, "modifier"], permission = inventoryAccess({ context, editor, profileEvaluation, paths: [fieldPath] });
    return { targetEntityId: `troops:trp_player:equipment:${input.equipmentSlot}`, changes: permission.failures ? [] : [{ path: fieldPath, value: modifier }], failures: permission.failures ?? [], warnings: permission.warnings ?? [] };
  }));
  return registry;
}
