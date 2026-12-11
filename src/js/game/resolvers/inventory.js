import { gameEnums } from "../../enums.js";
import { RESOLUTION_STATUS, getResolverSnapshot, resolveIndexedReference, unwrapStoredValue } from "./references.js";
import { createPlayerResolver } from "./player.js";

const { RESOLVED, CONDITIONAL, UNAVAILABLE, INVALID_REFERENCE, UNKNOWN } = RESOLUTION_STATUS;
const EQUIPMENT_FIELDS = Object.freeze([
  ["weapon_1", "item_0"], ["weapon_2", "item_1"], ["weapon_3", "item_2"], ["weapon_4", "item_3"],
  ["head", "head"], ["body", "body"], ["gloves", "gloves"], ["foot", "foot"], ["horse", "horse"], ["food", "food"],
]);
const modifierByValue = new Map(gameEnums.ItemModifier.map(({ name, value }) => [value, name]));
function capability(snapshot, id) { return snapshot?.profileEvaluation?.capabilities?.get(id) ?? null; }
function identityState(context) { return createPlayerResolver(context).getIdentity(); }
function wrappedStatus(snapshot, capabilityId, status) {
  const capabilityInfo = capability(snapshot, capabilityId);
  if (!capabilityInfo?.enabled) return { status: UNAVAILABLE, capabilityStatus: capabilityInfo?.status ?? "UNKNOWN", reason: capabilityInfo?.reason ?? "Capability is unavailable." };
  if (status === RESOLVED && snapshot.profileEvaluation.compatibility.state === "PARTIAL_MATCH") return { status: CONDITIONAL, capabilityStatus: capabilityInfo.status, reason: "The Native profile match is partial." };
  return { status, capabilityStatus: capabilityInfo.status };
}

function resolveItem(context, item, slotIndex, path, capabilityId) {
  const snapshot = getResolverSnapshot(context);
  if (!snapshot) return { status: UNAVAILABLE, slotIndex, path, reason: "Resolver context is unavailable or was replaced." };
  const itemIndex = unwrapStoredValue(item?.item_kind_id);
  const base = {
    slotIndex, path, itemKindIndex: itemIndex, modifierRaw: unwrapStoredValue(item?.modifier),
    hitPointsRaw: unwrapStoredValue(item?.hit_points), itemField1Raw: unwrapStoredValue(item?._1),
    sourcePath: path, sourceType: "save",
  };
  if (!item || typeof item !== "object" || !Number.isSafeInteger(itemIndex)) return { ...base, status: UNAVAILABLE, empty: false, reason: "Serialized item record or item kind index is unavailable." };

  // -1 is an observed Native save sentinel, not the compiled itm_no_item row (index 0).
  if (itemIndex === -1) return { ...base, ...wrappedStatus(snapshot, capabilityId, RESOLVED), status: wrappedStatus(snapshot, capabilityId, RESOLVED).status, empty: true, occupied: false, symbolicId: null, displayName: null, modifier: { value: base.modifierRaw, symbol: modifierByValue.get(base.modifierRaw) ?? null } };
  const reference = resolveIndexedReference(context, "item_kinds", itemIndex);
  if (reference.status !== RESOLVED) return { ...base, status: reference.status === UNAVAILABLE ? UNAVAILABLE : INVALID_REFERENCE, empty: false, occupied: false, symbolicId: undefined, displayName: undefined, reason: reference.reason };
  const capabilityResult = wrappedStatus(snapshot, capabilityId, RESOLVED);
  const modifier = modifierByValue.has(base.modifierRaw) ? modifierByValue.get(base.modifierRaw) : null;
  return {
    ...base, ...capabilityResult, status: capabilityResult.status, empty: false, occupied: true,
    symbolicId: reference.symbol, displayName: reference.definition?.name ?? null,
    itemDefinition: { namespace: "item_kinds", index: itemIndex },
    modifier: { value: base.modifierRaw, symbol: modifier },
    limitations: ["Item._1 is exposed as raw data only; it is not interpreted as quantity.", "Hit points remain raw because meaning depends on item kind."],
  };
}

function playerInventory(context) {
  const identity = identityState(context);
  if (!identity.value) return { snapshot: null, identity, inventory: null, troopIndex: null };
  const snapshot = getResolverSnapshot(context), troopIndex = identity.value.troopIndex;
  return { snapshot, identity, inventory: snapshot.game.troops[troopIndex]?.inventory, troopIndex };
}

export function createInventoryResolver(context) {
  function getInventory() {
    const { snapshot, identity, inventory, troopIndex } = playerInventory(context);
    if (!snapshot) return { status: identity.status ?? UNAVAILABLE, value: undefined, issues: identity.issues ?? ["Resolver context is unavailable."] };
    const cap = capability(snapshot, "inventory.inventory-reading");
    if (!cap?.enabled) return { status: UNAVAILABLE, value: undefined, issues: [cap?.reason ?? "Inventory reading capability is unavailable."] };
    const entries = inventory?.inventory_items;
    if (!Array.isArray(entries)) return { status: UNAVAILABLE, value: undefined, issues: ["Player inventory_items data is unavailable."] };
    const slots = entries.map((item, index) => resolveItem(context, item, index, `troops.${troopIndex}.inventory.inventory_items.${index}`, "inventory.inventory-reading"));
    return {
      status: snapshot.profileEvaluation.compatibility.state === "MATCHED_REFERENCE" ? RESOLVED : CONDITIONAL,
      value: {
        slots, serializedSlotCount: entries.length, occupiedCount: slots.filter(({ occupied }) => occupied === true).length,
        usableCapacity: { status: UNKNOWN, value: undefined, sourcePath: null, reason: "Serialized inventory slot count is not usable capacity; item amount/capacity mechanics remain unresolved." },
      }, issues: slots.filter(({ status }) => status === INVALID_REFERENCE).map(({ slotIndex, reason }) => `Inventory slot ${slotIndex}: ${reason}`),
    };
  }

  function getEquipment() {
    const { snapshot, identity, inventory, troopIndex } = playerInventory(context);
    if (!snapshot) return { status: identity.status ?? UNAVAILABLE, value: undefined, issues: identity.issues ?? ["Resolver context is unavailable."] };
    const cap = capability(snapshot, "inventory.equipment-reading");
    if (!cap?.enabled) return { status: UNAVAILABLE, value: undefined, issues: [cap?.reason ?? "Equipment reading capability is unavailable."] };
    const equipment = inventory?.equipped_items;
    if (!equipment || typeof equipment !== "object") return { status: UNAVAILABLE, value: undefined, issues: ["Player equipped_items data is unavailable."] };
    const settings = snapshot.module.settings ?? {};
    const rawFoodSetting = settings.disable_food_slot;
    const parsedFoodSetting = rawFoodSetting === undefined ? null : Number(rawFoodSetting);
    const foodDisabled = Number.isFinite(parsedFoodSetting) ? parsedFoodSetting !== 0 : null;
    const slots = Object.fromEntries(EQUIPMENT_FIELDS.map(([slotId, field]) => {
      const path = `troops.${troopIndex}.inventory.equipped_items.${field}`;
      const resolved = resolveItem(context, equipment[field], field, path, "inventory.equipment-reading");
      return [slotId, {
        ...resolved, field,
        activation: slotId === "food" ? { status: foodDisabled === null ? UNKNOWN : CONDITIONAL, configuredDisabled: foodDisabled, moduleSetting: "disable_food_slot", rawValue: rawFoodSetting ?? null, sourcePath: "module.ini.disable_food_slot", reason: foodDisabled === null ? "Food slot setting is absent or unreadable." : "Configuration is recorded; engine use is not asserted." } : { status: CONDITIONAL, configuredDisabled: null, reason: "Save field exists; in-game slot use is not runtime-verified." },
      }];
    }));
    return {
      status: snapshot.profileEvaluation.compatibility.state === "MATCHED_REFERENCE" ? RESOLVED : CONDITIONAL,
      value: { slots, slotOrder: EQUIPMENT_FIELDS.map(([id]) => id), foodSlotConfiguration: { rawValue: rawFoodSetting ?? null, disabled: foodDisabled } },
      issues: Object.values(slots).filter(({ status }) => status === INVALID_REFERENCE).map(({ field, reason }) => `Equipment field ${field}: ${reason}`),
    };
  }

  return Object.freeze({ getInventory, getEquipment });
}
