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

