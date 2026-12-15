/**
 * A module-backed codec needs troop flags for dynamic stack lengths and
 * collection bounds plus presence flags for validation. WMMX and comparison
 * also resolve names and identities, so retain complete definitions there.
 */
export function createSaveWorkerModuleData(module, metadataText = null, { comparison = false, observed = false } = {}) {
  if (!module?.entities || !module?.settings) throw new TypeError("A parsed module is required for save worker data.");
  const entities = {};
  for (const [name, rows] of Object.entries(module.entities)) {
    if (comparison || metadataText != null) {
      entities[name] = rows;
      continue;
    }
    if (!Array.isArray(rows)) continue;
    const bounds = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (observed && name === "item_kinds" && row) {
        const { index, id, flags, allowedModifierMask, hitPoints, present } = row;
        bounds[i] = { index, id, flags, allowedModifierMask, hitPoints, present };
      } else if (observed && row && (name === "troops" || name === "parties")) {
        bounds[i] = { id: row.id, flags: row.flags, present: row.present };
      } else if (name === "troops" && row) bounds[i] = { flags: row.flags, present: row.present };
      else if (row?.present === false) bounds[i] = { present: false };
    }
    entities[name] = bounds;
  }
  return { entities, settings: module.settings, metadataText, fingerprint: module.fingerprint ?? null };
}
