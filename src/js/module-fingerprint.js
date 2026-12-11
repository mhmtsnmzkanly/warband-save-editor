import { sha256Hex } from "./game/profiles/compatibility.js";

export const MODULE_ANALYSIS_VERSIONS = Object.freeze({
  parser: "compiled-module-v20",
  analyzer: "mie-09.10",
  dictionary: "warbender-module-dictionary-v32",
});

/** Hash normalized root filenames and decoded text so ordering and names matter. */
export function fingerprintModuleFiles(files) {
  const entries = files instanceof Map ? [...files] : Object.entries(files ?? {});
  const normalized = entries.map(([name, content]) => {
    const fileName = String(name).replaceAll("\\", "/").split("/").at(-1).toLowerCase();
    if (!fileName || typeof content !== "string") throw new TypeError("Module fingerprints require named decoded text files.");
    return [fileName, content.length, sha256Hex(content)];
  }).sort(([a], [b]) => a.localeCompare(b));
  for (let index = 1; index < normalized.length; index += 1) if (normalized[index - 1][0] === normalized[index][0]) throw new Error(`Duplicate normalized module file '${normalized[index][0]}'.`);
  return sha256Hex(JSON.stringify({ pipeline: MODULE_ANALYSIS_VERSIONS, files: normalized }));
}

/** Cache keys include every versioned input that can change analysis output. */
export function createModuleAnalysisCacheKey({ fingerprint, profileVersion = null, engineRegistryVersion = null, wmmxFingerprint = null, overrideFingerprint = null, options = {} } = {}) {
  if (!/^[a-f0-9]{64}$/.test(fingerprint ?? "")) throw new TypeError("A SHA-256 module fingerprint is required.");
  return sha256Hex(JSON.stringify({
    fingerprint,
    ...MODULE_ANALYSIS_VERSIONS,
    profileVersion,
    engineRegistryVersion,
    wmmxFingerprint,
    overrideFingerprint,
    options,
  }));
}
