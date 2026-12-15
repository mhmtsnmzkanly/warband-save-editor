import { gameEnums } from "../../enums.js";

const TYPES = Object.freeze({
  1: ["horses", "Horses"], 2: ["one-handed-weapons", "One-handed weapons"],
  3: ["two-handed-weapons", "Two-handed weapons"], 4: ["polearms", "Polearms"],
  5: ["ammunition", "Ammunition"], 6: ["ammunition", "Ammunition"],
  7: ["shields", "Shields"], 8: ["bows", "Bows"], 9: ["crossbows", "Crossbows"],
  10: ["throwing-weapons", "Throwing weapons"], 11: ["trade-goods", "Trade goods"],
  12: ["head-armor", "Head armor"], 13: ["body-armor", "Body armor"],
  14: ["foot-armor", "Foot armor"], 15: ["gloves", "Gloves"],
  16: ["firearms", "Firearms"], 17: ["firearms", "Firearms"], 18: ["ammunition", "Ammunition"],
  19: ["other", "Other"], 20: ["books", "Books"],
});
const TYPE_MASK = 0x3fn;
const FOOD_FLAG = 0x80000n;
const MODIFIERS = Object.freeze(gameEnums.ItemModifier.map((entry) => Object.freeze({ ...entry })));
const DAMAGE_TYPES = Object.freeze(["cut", "pierce", "blunt", "unknown"]);

function decodeDamage(raw) {
  if (!Number.isSafeInteger(raw) || raw < 0) return Object.freeze({ raw, amount: null, type: "unknown" });
  const encoded = raw & 0x3ff;
  const kind = (encoded >> 8) & 0x3;
  return Object.freeze({ raw: encoded, amount: encoded & 0xff, type: DAMAGE_TYPES[kind] });
}

export function classifyItem(definition) {
  if (!definition || typeof definition.flags !== "bigint") return Object.freeze({ id: "unknown", title: "Unknown", known: false });
  const typeCode = Number(definition.flags & TYPE_MASK);
  if (typeCode === 11 && (definition.flags & FOOD_FLAG) !== 0n) return Object.freeze({ id: "food", title: "Food", known: true });
  const type = TYPES[typeCode];
  return type ? Object.freeze({ id: type[0], title: type[1], known: true }) : Object.freeze({ id: "unknown", title: "Unknown", known: false });
}

export function getItemModifiers(definition) {
  if (!definition || typeof definition.allowedModifierMask !== "bigint") return Object.freeze([]);
  return Object.freeze(MODIFIERS.filter(({ value }) => value === 0 || (definition.allowedModifierMask & (1n << BigInt(value))) !== 0n));
}

export function createItemCatalog(module, { categoryLabel } = {}) {
  const items = module?.entities?.item_kinds;
  if (!Array.isArray(items)) return Object.freeze({ available: false, items: Object.freeze([]), reason: "The selected module has no parsed item-kind table." });
  const rows = items.map((item) => Object.freeze({
    ...item,
    meshVariations: Object.freeze(item.meshVariations.map((variation) => Object.freeze({ ...variation }))),
    merchandiseFactions: Object.freeze([...item.merchandiseFactions]),
    displayName: String(item.name ?? item.id ?? "Unnamed item").replaceAll("_", " "),
    category: classifyItem(item),
    thrust: decodeDamage(item.thrustDamage), swing: decodeDamage(item.swingDamage),
    modifiers: getItemModifiers(item),
    systemItem: item.id === "itm_no_item",
    systemStatus: item.id === "itm_no_item" ? "SOURCE_IDENTIFIED" : "UNKNOWN",
  }));
  const labels = new Map();
  if (categoryLabel) for (const { category } of rows) {
    if (!labels.has(category.id)) labels.set(category.id, categoryLabel(category.id));
  }
  const byId = new Map(rows.map((item) => [item.id, item]));
  const byIndex = new Map(rows.map((item) => [item.index, item]));
  return Object.freeze({
    available: true, count: rows.length, items: Object.freeze(rows),
    getById(id) { return byId.get(id) ?? null; },
    getByIndex(index) { return byIndex.get(index) ?? null; },
    search({ query = "", category = "all", sort = "name", includeSystem = false } = {}) {
      const needle = String(query).trim().toLocaleLowerCase();
      const result = rows.filter((item) => (includeSystem || !item.systemItem)
        && (category === "all" || item.category.id === category)
        && (!needle || `${item.displayName} ${item.id} ${item.index} ${item.category.title} ${labels.get(item.category.id) ?? ""}`.toLocaleLowerCase().includes(needle)));
      if (sort === "index") result.sort((a, b) => a.index - b.index);
      else if (sort === "price") result.sort((a, b) => a.value - b.value || a.index - b.index);
      else result.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
      return Object.freeze(result);
    },
  });
}

export const ITEM_CATEGORY_OPTIONS = Object.freeze([
  "one-handed-weapons", "two-handed-weapons", "polearms", "bows", "crossbows", "throwing-weapons", "ammunition",
  "shields", "head-armor", "body-armor", "gloves", "foot-armor", "horses", "food", "trade-goods", "books", "other", "unknown",
].map((id) => Object.freeze({ id, title: id.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join(" ") })));

export function itemModifierAllowed(definition, modifierValue) {
  if (!Number.isInteger(modifierValue) || modifierValue < 0 || modifierValue > 255) return false;
  if (modifierValue === 0) return true;
  return Boolean(definition && typeof definition.allowedModifierMask === "bigint" && (definition.allowedModifierMask & (1n << BigInt(modifierValue))) !== 0n);
}
