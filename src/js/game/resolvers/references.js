import { compiledRows } from "../../module-dictionary.js";
import { allowsIndependentFields } from "../profiles/capabilities.js";
const NAMESPACE = Object.freeze({
  troops: { moduleKey: "troops", save: (game) => game?.troops },
  parties: { moduleKey: "parties", save: (game) => game?.parties?.items },
  factions: { moduleKey: "factions", save: (game) => game?.factions },
  item_kinds: { moduleKey: "item_kinds", save: (game) => game?.item_kinds },
  variables: { moduleKey: "variables", save: (game) => game?.global_variables },
});
const symbolIndexCache = new WeakMap();

export const RESOLUTION_STATUS = Object.freeze({
  RESOLVED: "RESOLVED", CONDITIONAL: "CONDITIONAL", UNAVAILABLE: "UNAVAILABLE",
  INVALID_REFERENCE: "INVALID_REFERENCE", UNSUPPORTED: "UNSUPPORTED", UNKNOWN: "UNKNOWN",
});

export function unwrapStoredValue(value) {
  if (value && typeof value === "object" && !Array.isArray(value) && Object.hasOwn(value, "value")) return value.value;
  return value;
}

export function getResolverSnapshot(context) {
  const snapshot = context?.snapshot;
  return snapshot && snapshot.game && snapshot.module ? snapshot : null;
}

export function findModuleIndex(module, namespace, symbol) {
  const spec = NAMESPACE[namespace];
  if (!module || typeof module !== "object" || !spec || typeof symbol !== "string") return -1;
  const rows = compiledRows(module, namespace === "variables" ? namespace : spec.moduleKey);
  if (!Array.isArray(rows)) return -1;
  let namespaceLookups = symbolIndexCache.get(module);
  if (!namespaceLookups) { namespaceLookups = new Map(); symbolIndexCache.set(module, namespaceLookups); }
  let lookup = namespaceLookups.get(namespace);
  if (!lookup) {
    lookup = new Map();
    for (const row of rows) if (typeof row?.id === "string" && Number.isSafeInteger(row.index) && row.index >= 0 && !lookup.has(row.id)) lookup.set(row.id, row.index);
    namespaceLookups.set(namespace, lookup);
  }
  return lookup.get(symbol) ?? -1;
}

export function resolveSymbolicReference(context, namespace, symbol, { saveRequired = true } = {}) {
  const snapshot = getResolverSnapshot(context);
  if (!snapshot) return { status: RESOLUTION_STATUS.UNAVAILABLE, namespace, symbol, index: null, value: undefined, reason: "Resolver context is unavailable or has been replaced." };
  const spec = NAMESPACE[namespace];
  if (!spec) return { status: RESOLUTION_STATUS.UNSUPPORTED, namespace, symbol, index: null, value: undefined, reason: `Unsupported reference namespace '${namespace}'.` };
  const index = findModuleIndex(snapshot.module, namespace, symbol);
  if (index < 0) return { status: RESOLUTION_STATUS.INVALID_REFERENCE, namespace, symbol, index: null, value: undefined, reason: `Symbol '${symbol}' is missing from module namespace '${namespace}'.` };
  const rows = namespace === "variables" ? snapshot.game.global_variables : spec.save(snapshot.game);
  if (!saveRequired) return { status: RESOLUTION_STATUS.RESOLVED, namespace, symbol, index, value: snapshot.module.entities?.[spec.moduleKey]?.[index] ?? snapshot.module.variables?.[index] };
  if (!Array.isArray(rows)) return { status: RESOLUTION_STATUS.UNAVAILABLE, namespace, symbol, index, value: undefined, reason: `Save collection for '${namespace}' is unavailable.` };
  if (index >= rows.length) return { status: RESOLUTION_STATUS.INVALID_REFERENCE, namespace, symbol, index, value: undefined, reason: `Symbol index ${index} is outside save namespace '${namespace}' (length ${rows.length}).` };
  const value = rows[index];
  if (namespace === "parties" && (!value || value.present === false)) return { status: RESOLUTION_STATUS.UNAVAILABLE, namespace, symbol, index, value, reason: `Save party record ${index} is absent.` };
  return { status: RESOLUTION_STATUS.RESOLVED, namespace, symbol, index, value };
}

export function resolveIndexedReference(context, namespace, index, { allowSentinel = false } = {}) {
  const snapshot = getResolverSnapshot(context);
  if (!snapshot) return { status: RESOLUTION_STATUS.UNAVAILABLE, namespace, index, value: undefined, reason: "Resolver context is unavailable or has been replaced." };
  if (!Number.isSafeInteger(index)) return { status: RESOLUTION_STATUS.INVALID_REFERENCE, namespace, index, value: undefined, reason: "Entity index must be a safe integer." };
  if (allowSentinel && index === -1) return { status: RESOLUTION_STATUS.UNKNOWN, namespace, index, value: undefined, reason: "The index is a caller-defined sentinel, not an entity reference." };
  if (index < 0) return { status: RESOLUTION_STATUS.INVALID_REFERENCE, namespace, index, value: undefined, reason: "Negative entity index is not valid in this namespace." };
  const spec = NAMESPACE[namespace];
  if (!spec) return { status: RESOLUTION_STATUS.UNSUPPORTED, namespace, index, value: undefined, reason: `Unsupported reference namespace '${namespace}'.` };
  const moduleRows = namespace === "variables" ? snapshot.module.variables : snapshot.module.entities?.[spec.moduleKey];
  if (!Array.isArray(moduleRows)) return { status: RESOLUTION_STATUS.UNAVAILABLE, namespace, index, value: undefined, reason: `Module namespace '${namespace}' is unavailable.` };
  if (index >= moduleRows.length) return { status: RESOLUTION_STATUS.INVALID_REFERENCE, namespace, index, value: undefined, reason: `Index ${index} is outside module namespace '${namespace}' (length ${moduleRows.length}).` };
  const saveRows = namespace === "variables" ? snapshot.game.global_variables : spec.save(snapshot.game);
  if (!Array.isArray(saveRows)) return { status: RESOLUTION_STATUS.UNAVAILABLE, namespace, index, value: undefined, reason: `Save namespace '${namespace}' is unavailable.` };
  if (index >= saveRows.length) return { status: RESOLUTION_STATUS.INVALID_REFERENCE, namespace, index, value: undefined, reason: `Index ${index} is outside save namespace '${namespace}' (length ${saveRows.length}).` };
  const value = saveRows[index];
  if (namespace === "parties" && (!value || value.present === false)) return { status: RESOLUTION_STATUS.UNAVAILABLE, namespace, index, value, symbol: moduleRows[index]?.id, reason: `Save party record ${index} is absent.` };
  return { status: RESOLUTION_STATUS.RESOLVED, namespace, index, value, symbol: moduleRows[index]?.id, definition: moduleRows[index] };
}

export function readSlot(slots, index) {
  if (!Array.isArray(slots)) return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: "Slot array is unavailable." };
  if (!Number.isSafeInteger(index) || index < 0) return { status: RESOLUTION_STATUS.INVALID_REFERENCE, value: undefined, reason: "Slot index must be a non-negative safe integer." };
  if (index >= slots.length) return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: `Slot ${index} is outside the existing slot array (length ${slots.length}); the array was not extended.` };
  if (slots[index] === undefined) return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: `Slot ${index} has no stored value.` };
  return { status: RESOLUTION_STATUS.RESOLVED, value: slots[index] };
}

export function resolveGlobalVariable(context, symbol) {
  return resolveSymbolicReference(context, "variables", symbol);
}

export function resolveSlotFromProfile(context, entity, entityNamespace, slotName, { capabilityId } = {}) {
  const snapshot = getResolverSnapshot(context);
  if (!snapshot) return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: "Resolver context is unavailable or has been replaced." };
  if (!snapshot.profileEvaluation || snapshot.profileEvaluation.profile?.id !== "native") return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: "Native slot semantics require an evaluated Native profile." };
  if (!allowsIndependentFields(snapshot.profileEvaluation.compatibility)) return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: `Native slot semantics are disabled for ${snapshot.profileEvaluation.compatibility.state} compatibility.` };
  const capability = capabilityId ? snapshot.profileEvaluation.capabilities?.get(capabilityId) : null;
  if (!capabilityId || !capability?.enabled) return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: capability?.reason ?? "A matching enabled capability is required to interpret a Native slot." };
  const slot = snapshot.profileEvaluation.profile.slots?.[entityNamespace]?.[slotName];
  if (!slot || !Number.isSafeInteger(slot.value)) return { status: RESOLUTION_STATUS.UNAVAILABLE, value: undefined, reason: `Profile slot '${entityNamespace}.${slotName}' is unavailable.` };
  return readSlot(entity?.slots, slot.value);
}
