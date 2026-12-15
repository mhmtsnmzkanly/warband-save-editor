const EMPTY_TYPES = Object.freeze(Object.create(null));

/**
 * Common read-only metadata contract consumed by validation and presentation.
 * Sources may be parsed module data, a verified profile, WMMX, or a later
 * generated dictionary. This adapter deliberately grants no write capability.
 */
export function createMetadataProvider(source = null) {
  return Object.freeze({
    source: source ? "wmmx" : "none",
    moduleName: source?.moduleName ?? null,
    version: source?.version ?? null,
    types: source?.types ?? EMPTY_TYPES,
    groups: source?.groups ?? EMPTY_TYPES,
    slotSets: source?.slotSets ?? Object.freeze([]),
    getSlotsFor(entityType, entity, count = 0) {
      return source?.getSlotsFor(entityType, entity, count) ?? new Map();
    },
    getSlotAt(entityType, entity, index, count = 0) {
      return source?.getSlotAt(entityType, entity, index, count);
    },
  });
}

/** Create the versioned in-memory dictionary envelope without changing legacy WMMX APIs. */
export function createModuleDictionary({ entities = {}, metadata = null, moduleName = null, generatedDictionary = null } = {}) {
  return Object.freeze({
    format: "warbender-module-dictionary",
    formatVersion: 1,
    module: Object.freeze({ name: moduleName ?? metadata?.moduleName ?? null }),
    entities,
    generated: generatedDictionary,
    sources: Object.freeze(metadata ? [{ kind: "imported-wmmx", name: metadata.moduleName, version: metadata.version }] : []),
    metadataProvider: createMetadataProvider(metadata),
  });
}


// Only compiled rows can supply identity and ordering. Dictionaries contribute
// explanations, even when their declared fingerprint matches the active files.
export function compiledRows(module, namespace) {
  return namespace === "variables" ? module?.variables : module?.entities?.[namespace];
}

export function inspectModuleSources({ module, evaluation, dictionary, imported = false }) {
  const conflicts = [...(dictionary?.conflicts ?? [])];
  for (const entry of evaluation?.compatibility?.mismatched ?? []) {
    conflicts.push({ source: "profile", ...entry });
  }
  let identity = "unverified";
  const fingerprint = module?.fingerprint;
  if (imported && /^[a-f0-9]{64}$/.test(fingerprint ?? "")) {
    identity = dictionary?.module?.fingerprint === fingerprint ? "matched" : "mismatch";
    if (identity !== "matched") conflicts.push({ source: "json", kind: "fingerprint", expected: fingerprint, actual: dictionary?.module?.fingerprint ?? null });
    for (const namespace of Object.keys(module.entities ?? {})) {
      const rows = compiledRows(module, namespace);
      if (!Array.isArray(rows) || !rows.some(row => typeof row?.id === "string")) continue;
      const supplied = dictionary?.entities?.[namespace];
      const index = rows.findIndex((row, i) => row?.id !== supplied?.[i]?.id || row?.index !== supplied?.[i]?.index);
      if (index < 0 && supplied?.length === rows.length) continue;
      identity = "mismatch";
      conflicts.push({ source: "json", kind: "entity-order", namespace, firstDifference: index < 0 ? rows.length : index,
        expectedCount: rows.length, actualCount: supplied?.length ?? 0 });
    }
  }
  return Object.freeze({ identity, conflicts, metadata: module?.dictionary?.metadataProvider ?? createMetadataProvider(module?.metadata),
    profile: evaluation?.profile ?? null, generated: module?.unifiedDictionary ?? null, inspected: dictionary });
}
