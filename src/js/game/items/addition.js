import { classifyItem, itemModifierAllowed } from "./catalog.js";

// The lower 30 Native bag slots are independent of the skill bonus. Never
// infer usable capacity from the 96 serialized entries or touch unknown bytes.
export function availableBagSlots(troop) {
  const slots = troop?.inventory?.inventory_items;
  if (!Array.isArray(slots) || slots.length !== 96) return [];
  return slots.slice(0, 30).flatMap((row, index) =>
    row.item_kind_id === -1 && row._1 === 0 ? [index] : []);
}

export function itemRecordDefaults(definition, modifier) {
  if (!definition || definition.id === "itm_no_item") return { error: "placeholder" };
  const category = classifyItem(definition);
  if (!category.known || category.id === "other" || category.id === "firearms") return { error: "unknown" };
  if (/^itm_(tutorial_|arena_|practice_|quest_)/.test(definition.id) || (definition.flags & 0x1000n) !== 0n) return { error: "special" };
  if (!itemModifierAllowed(definition, modifier)) return { error: "modifier" };
  const durable = ["horses", "shields"].includes(category.id);
  if (durable && modifier !== 0) return { error: "durability" };
  if (durable && (!Number.isSafeInteger(definition.hitPoints) || definition.hitPoints <= 0 || definition.hitPoints > 65535)) return { error: "unknown" };
  return { item_kind_id: definition.index, modifier, hit_points: durable ? definition.hitPoints : 0 };
}

export function planBagAddition(troop, definition, { count, modifier, slot }) {
  const fields = itemRecordDefaults(definition, modifier);
  if (fields.error) return fields;
  if (!Number.isSafeInteger(count) || count < 1) return { error: "count" };
  const free = availableBagSlots(troop);
  if (count > free.length) return { error: "space", needed: count - free.length };
  if (slot != null && !free.includes(slot)) return { error: "occupied" };
  const targets = slot == null ? free : [slot, ...free.filter(index => index !== slot)];
  return { fields, targets: targets.slice(0, count) };
}
