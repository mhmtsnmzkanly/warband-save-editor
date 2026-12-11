/**
 * Build the module payload needed by save parsing/validation workers.
 * The UI keeps complete compiled definitions; a save worker needs collection
 * lengths for reference checks, and troop flags for dynamic player-stack
 * counts. Menu records can be very large, so omit their payload when WMMX is
 * absent (menu records have no save-side slots or conditional field rules).
 */
export function createSaveWorkerModuleData(module, metadataText = null) {
  if (!module?.entities || !module?.settings) throw new TypeError("A parsed module is required for save worker data.");
  const entities = { ...module.entities };
  if (metadataText == null && Array.isArray(entities.menus)) entities.menus = new Array(entities.menus.length);
  return { entities, settings: module.settings, metadataText, fingerprint: module.fingerprint ?? null };
}
