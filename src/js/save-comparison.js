const DIRECT_ARRAYS = Object.freeze({
  factions: "factions", info_pages: "info_pages", quests: "quests", scenes: "scenes",
  party_templates: "party_templates", troops: "troops", item_kinds: "item_kinds",
  global_variables: "variables",
});
const OMIT_STRING_METADATA = new Set(["originalValue", "prefixOffset", "byteLength", "encoding"]);
const floatValue = (value) => value && typeof value === "object" && Number.isInteger(value.bits) && Object.hasOwn(value, "value");
const stringValue = (value) => value && typeof value === "object" && Object.hasOwn(value, "rawBytes") && Object.hasOwn(value, "value");
const boolValue = (value) => value && typeof value === "object" && typeof value.value === "boolean" && Number.isInteger(value.raw);
const hexBytes = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
export const encodeValue = (value) => {
  if (typeof value === "bigint") return { $bigint: value.toString() };
  if (value instanceof Uint8Array) return { $bytes: hexBytes(value) };
  if (Array.isArray(value)) return value.map(encodeValue);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, encodeValue(entry)]));
  return value;
};
const plain = (value) => value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Uint8Array);

function entityDescriptor(namespace, index, module) {
  if (namespace === "variables") {
    const entity = module.variables?.[index];
    return { namespace: "global_variables", index, ...(entity ? { symbol: entity.id } : {}) };
  }
  const entity = module.entities?.[namespace]?.[index];
  return { namespace, index, ...(entity ? { symbol: entity.id } : {}) };
}

function slotEvidence(pathname, entity, metadata, module, slotValue) {
  if (!entity || !Number.isSafeInteger(slotValue)) return {};
  const namespace = entity.namespace === "global_variables" ? null : entity.namespace;
  const singular = ({ troops: "troop", factions: "faction", parties: "party", item_kinds: "item", party_templates: "party_template", quests: "quest", scenes: "scene" })[namespace];
  const moduleEntity = namespace && module.entities?.[namespace]?.[entity.index];
  if (!singular || !moduleEntity || !metadata?.getSlotAt) return { slotIndex: slotValue };
  const slot = metadata.getSlotAt(singular, moduleEntity, slotValue, Number.MAX_SAFE_INTEGER);
  return { slotIndex: slotValue, ...(slot?.name ? { slotName: slot.name } : {}), ...(slot?.type ? { slotType: slot.type } : {}) };
}

function differenceRecord(pathname, before, after, changeType, entity, module, metadata, extra = {}) {
  const slotMatch = /(?:^|\.)slots\[(\d+)\]$/.exec(pathname);
  const slot = slotMatch ? slotEvidence(pathname, entity, metadata, module, Number(slotMatch[1])) : {};
  const troopSlotCandidate = entity?.namespace === "troops" && slot.slotIndex !== undefined && slot.slotIndex < 165;
  return {
    path: pathname,
    ...(entity ? {
      entityNamespace: entity.namespace, entityIndex: entity.index,
      ...(entity.symbol ? { symbolicId: entity.symbol } : {}),
      ...(entity.dynamicId !== undefined ? { dynamicEntityId: entity.dynamicId } : {}),
      ...(entity.identityConfidence ? { identityConfidence: entity.identityConfidence } : {}),
    } : {}),
    ...((entity?.namespace === "factions" && /\.relations\[(\d+)\]$/.test(pathname)) ? (() => {
      const targetIndex = Number(pathname.match(/\.relations\[(\d+)\]$/)[1]);
      const target = module.entities?.factions?.[targetIndex];
      return { relationTarget: { namespace: "factions", index: targetIndex, ...(target ? { symbolicId: target.id } : {}) } };
    })() : {}),
    ...(slot.slotIndex !== undefined ? { slot } : {}),
    ...(troopSlotCandidate ? { fieldClassification: "possible-troop-pair-relation-or-overlapping-slot" } : {}),
    valueType: inferType(before, after), changeType,
    before: before === undefined ? { $undefined: true } : encodeValue(before),
    after: after === undefined ? { $undefined: true } : encodeValue(after),
    evidence: ["SCHEMA_VERIFIED"],
    ...extra,
  };
}

function inferType(before, after) {
  const value = before === undefined ? after : before;
  if (typeof value === "bigint") return "bigint";
  if (floatValue(value)) return "float32";
  if (stringValue(value)) return "string";
  if (boolValue(value)) return "boolean";
  if (value instanceof Uint8Array) return "bytes";
  if (typeof value === "number") return Number.isInteger(value) ? "number (serialized integer width is schema-defined)" : "number";
  if (typeof value === "string") return "string";
  if (typeof value === "boolean") return "boolean";
  return Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
}

function pushValueDiffs(before, after, pathname, entity, module, metadata, differences) {
  if (Object.is(before, after)) return;
  if (before === undefined || after === undefined) {
    differences.push(differenceRecord(pathname, before, after, before === undefined ? "added" : "removed", entity, module, metadata));
    return;
  }
  if (floatValue(before) && floatValue(after)) {
    if (before.bits !== after.bits) differences.push(differenceRecord(pathname, before, after, "changed", entity, module, metadata, {
      beforeValue: before.value, afterValue: after.value,
      beforeBits: `0x${before.bits.toString(16).padStart(8, "0")}`,
      afterBits: `0x${after.bits.toString(16).padStart(8, "0")}`,
    }));
    return;
  }
  if (stringValue(before) && stringValue(after)) {
    const beforeHex = hexBytes(before.rawBytes), afterHex = hexBytes(after.rawBytes);
    if (beforeHex !== afterHex) differences.push(differenceRecord(pathname, before.value, after.value, "changed", entity, module, metadata, {
      beforeRawBytes: beforeHex, afterRawBytes: afterHex,
      ...(before.value === after.value ? { decodedTextEqual: true } : {}),
    }));
    return;
  }
  if (boolValue(before) && boolValue(after)) {
    if (before.raw !== after.raw) differences.push(differenceRecord(pathname, before.value, after.value, "changed", entity, module, metadata, { beforeRaw: before.raw, afterRaw: after.raw }));
    return;
  }
  if (before instanceof Uint8Array && after instanceof Uint8Array) {
    if (before.length !== after.length || before.some((byte, index) => byte !== after[index])) {
      differences.push(differenceRecord(pathname, before, after, "changed", entity, module, metadata));
    }
    return;
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const length = Math.max(before.length, after.length);
    for (let index = 0; index < length; index += 1) {
      pushValueDiffs(before[index], after[index], `${pathname}[${index}]`, entity, module, metadata, differences);
    }
    if (before.length !== after.length) differences.push(differenceRecord(`${pathname}.length`, before.length, after.length, "changed", entity, module, metadata));
    return;
  }
  if (plain(before) && plain(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of keys) {
      if (OMIT_STRING_METADATA.has(key)) continue;
      // A wrapper's payload is represented once at its canonical field path.
      if ((floatValue(before) && floatValue(after)) || (stringValue(before) && stringValue(after)) || (boolValue(before) && boolValue(after))) return;
      pushValueDiffs(before[key], after[key], pathname ? `${pathname}.${key}` : key, entity, module, metadata, differences);
    }
    return;
  }
  differences.push(differenceRecord(pathname, before, after, "changed", entity, module, metadata));
}

function compareStaticEntityArray(before, after, namespace, module, metadata, differences, pathNamespace = namespace) {
  const length = Math.max(before?.length ?? 0, after?.length ?? 0);
  for (let index = 0; index < length; index += 1) {
    const entity = entityDescriptor(namespace, index, module);
    pushValueDiffs(before?.[index], after?.[index], `${pathNamespace}[${index}]`, entity, module, metadata, differences);
  }
}

function partyId(record) {
  // party_id is the static template/type (for example pt_looters), not a
  // unique dynamic-party identity. Party.id is the save's dynamic party ID.
  return record?.present && Number.isSafeInteger(record.id) ? record.id : null;
}

function uniqueDynamicParties(rows, startIndex) {
  const grouped = new Map();
  rows.slice(startIndex).forEach((record, offset) => {
    const id = partyId(record);
    if (!id) return;
    const matches = grouped.get(id) ?? [];
    matches.push({ record, index: startIndex + offset }); grouped.set(id, matches);
  });
  return grouped;
}

function comparePartyArrays(before, after, module, metadata, differences) {
  const beforeRows = before?.items ?? [], afterRows = after?.items ?? [];
  const staticCount = module.entities?.parties?.length ?? 0;
  for (let index = 0; index < staticCount; index += 1) {
    const entity = entityDescriptor("parties", index, module);
    pushValueDiffs(beforeRows[index], afterRows[index], `parties.items[${index}]`, entity, module, metadata, differences);
  }

  const beforeDynamic = uniqueDynamicParties(beforeRows, staticCount);
  const afterDynamic = uniqueDynamicParties(afterRows, staticCount);
  const ids = new Set([...beforeDynamic.keys(), ...afterDynamic.keys()]);
  const pairedBefore = new Set(), pairedAfter = new Set();
  for (const id of ids) {
    const left = beforeDynamic.get(id) ?? [], right = afterDynamic.get(id) ?? [];
    if (left.length === 1 && right.length === 1) {
      pairedBefore.add(left[0].index); pairedAfter.add(right[0].index);
      const entity = { namespace: "parties", index: null, dynamicId: id, identityConfidence: "unique-dynamic-party-id" };
      pushValueDiffs(left[0].record, right[0].record, `parties.dynamic[id=${id}]`, entity, module, metadata, differences);
    } else {
      differences.push(differenceRecord(`parties.dynamic[id=${id}]`, left.map((entry) => entry.record), right.map((entry) => entry.record), "ambiguous-identity", {
        namespace: "parties", index: null, dynamicId: id, identityConfidence: "duplicate-dynamic-party-id",
      }, module, metadata, { warning: "Duplicate dynamic party instance IDs cannot be paired safely." }));
      left.forEach((entry) => pairedBefore.add(entry.index)); right.forEach((entry) => pairedAfter.add(entry.index));
    }
  }

  beforeRows.slice(staticCount).forEach((record, offset) => {
    const index = staticCount + offset;
    if (pairedBefore.has(index) || !record?.present) return;
    const id = partyId(record);
    differences.push(differenceRecord(`parties.dynamic[unmatched-before:id=${id ?? "unknown"}]`, record, undefined, "removed", {
      namespace: "parties", index: null, ...(id !== null ? { dynamicId: id } : {}), identityConfidence: "unmatched-dynamic-party",
    }, module, metadata, { warning: "No stable unique dynamic party instance ID is available; this record was not paired by array index." }));
  });
  afterRows.slice(staticCount).forEach((record, offset) => {
    const index = staticCount + offset;
    if (pairedAfter.has(index) || !record?.present) return;
    const id = partyId(record);
    differences.push(differenceRecord(`parties.dynamic[unmatched-after:id=${id ?? "unknown"}]`, undefined, record, "added", {
      namespace: "parties", index: null, ...(id !== null ? { dynamicId: id } : {}), identityConfidence: "unmatched-dynamic-party",
    }, module, metadata, { warning: "No stable unique dynamic party instance ID is available; this record was not paired by array index." }));
  });
  if (before?.dynamicItemCount !== after?.dynamicItemCount) {
    differences.push(differenceRecord("parties.dynamicItemCount", before?.dynamicItemCount, after?.dynamicItemCount, "changed", { namespace: "parties", index: null }, module, metadata));
  }
}

function profileSummary(result) {
  return {
    state: result.compatibility.state,
    summary: result.compatibility.summary,
    warnings: [...result.compatibility.warnings],
    matchedDependencies: [...result.compatibility.matchedDependencies],
    mismatchedEvidence: result.compatibility.mismatched,
  };
}

export function matchesFilters(diff, filters, module) {
  const only = filters.only ? new Set(filters.only.split(",").map((part) => part.trim().toLowerCase()).filter(Boolean)) : null;
  if (only && !only.has(diff.entityNamespace ?? diff.path.split(/[.[]/, 1)[0])) return false;
  if (filters.troop && !(diff.entityNamespace === "troops" && (String(diff.entityIndex) === filters.troop || diff.symbolicId === filters.troop))) return false;
  if (filters.kingdom && !(diff.entityNamespace === "factions" && (String(diff.entityIndex) === filters.kingdom || diff.symbolicId === filters.kingdom))) return false;
  if (filters.slot) {
    const slot = String(diff.slot?.slotIndex ?? "");
    if (slot !== filters.slot && diff.slot?.slotName !== filters.slot) return false;
  }
  if (filters.variable && !(diff.entityNamespace === "global_variables" && (String(diff.entityIndex) === filters.variable || diff.symbolicId === filters.variable))) return false;
  if (filters.relationsOnly && !(/\.relations\[/.test(diff.path) || /relation/i.test(diff.slot?.slotName ?? "") || diff.fieldClassification === "possible-troop-pair-relation-or-overlapping-slot")) return false;
  if (filters.inventoryOnly && !/\.inventory\.|\.equipped_items\./.test(diff.path)) return false;
  if (filters.partyOnly && diff.entityNamespace !== "parties") return false;
  if (filters.factionOnly && diff.entityNamespace !== "factions") return false;
  if (filters.troopOnly && diff.entityNamespace !== "troops") return false;
  return true;
}

export function compareSaveModels({ beforeGame, afterGame, module, beforeProfile, afterProfile, filters = {} }) {
  if (!beforeGame || !afterGame || !module?.entities) throw new TypeError("Two parsed save models and a parsed compiled module are required.");
  const differences = [];
  const beforeKeys = new Set(Object.keys(beforeGame));
  const afterKeys = new Set(Object.keys(afterGame));
  for (const key of new Set([...beforeKeys, ...afterKeys])) {
    if (key === "parties") {
      comparePartyArrays(beforeGame.parties, afterGame.parties, module, module.metadata, differences);
      continue;
    }
    const namespace = DIRECT_ARRAYS[key];
    if (namespace) {
      compareStaticEntityArray(beforeGame[key], afterGame[key], namespace, module, module.metadata, differences, key);
      continue;
    }
    pushValueDiffs(beforeGame[key], afterGame[key], key, null, module, module.metadata, differences);
  }
  const warnings = [];
  if (beforeGame.header.game_version !== afterGame.header.game_version) warnings.push("Save game versions differ; positional schema comparison may be incomplete.");
  if (beforeGame.header.module_version !== afterGame.header.module_version) warnings.push("Save module versions differ; conditional fields may differ.");
  for (const [label, result] of [["before", beforeProfile], ["after", afterProfile]]) {
    if (result?.compatibility?.state === "MISMATCH" || result?.compatibility?.state === "UNKNOWN") warnings.push(`${label} save has ${result.compatibility.state} Native profile compatibility; symbolic entity interpretation is not safe.`);
  }
  const filtered = differences.filter((difference) => matchesFilters(difference, filters, module));
  return {
    schemaVersion: 1,
    compatibility: {
      before: beforeProfile ? profileSummary(beforeProfile) : null,
      after: afterProfile ? profileSummary(afterProfile) : null,
      sameGameVersion: beforeGame.header.game_version === afterGame.header.game_version,
      sameModuleVersion: beforeGame.header.module_version === afterGame.header.module_version,
      moduleSettingsName: module.settings?.module_name ?? null,
      warnings,
    },
    counts: { allDifferences: differences.length, filteredDifferences: filtered.length },
    filters: { ...filters },
    differences,
    ...(Object.keys(filters).length ? { filteredDifferences: filtered } : {}),
    evidence: ["SCHEMA_VERIFIED"],
    limitations: [
      "A single supplied compiled module is used to interpret both saves; this does not prove save provenance.",
      "Static module entities are paired by their compiled table index and symbol. Dynamic parties require a unique party_id; otherwise they are reported unmatched, never paired by array index.",
      "Numeric integer width is defined by the save schema; reports preserve BigInt exactly and Float32 raw bits.",
      "--relations-only includes troop slots below Native's reserved relation start as candidates; those slots can overlap unrelated Native mechanics and require source/profile interpretation.",
      "Observed differences can include natural campaign time/AI/RNG effects and are not attributed to a political action automatically.",
    ],
  };
}

