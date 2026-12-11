const DEFAULT_MAX_ENTRIES = 2;
const DEFAULT_MAX_BYTES = 64 * 1024 * 1024;

/** Best-effort bounded in-memory cache; structured-clone failures are cache misses. */
export function createModuleAnalysisCache({ maxEntries = DEFAULT_MAX_ENTRIES, maxBytes = DEFAULT_MAX_BYTES } = {}) {
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1 || !Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new TypeError("Invalid module analysis cache limits.");
  const entries = new Map();
  let bytes = 0;
  const clone = (value) => structuredClone(value);
  return Object.freeze({
    get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      try {
        entries.delete(key); entries.set(key, entry);
        return clone(entry.value);
      } catch {
        entries.delete(key); bytes -= entry.bytes;
        return null;
      }
    },
    set(key, value) {
      if (typeof key !== "string" || !key) return false;
      let copy, size;
      try {
        copy = clone(value);
        size = new TextEncoder().encode(JSON.stringify(copy, (_name, item) => typeof item === "bigint" ? { $type: "bigint", value: item.toString() } : item)).length;
      } catch { return false; }
      if (size > maxBytes) return false;
      if (entries.has(key)) { bytes -= entries.get(key).bytes; entries.delete(key); }
      entries.set(key, { value: copy, bytes: size }); bytes += size;
      while (entries.size > maxEntries || bytes > maxBytes) {
        const oldestKey = entries.keys().next().value;
        bytes -= entries.get(oldestKey).bytes; entries.delete(oldestKey);
      }
      return true;
    },
    clear() { entries.clear(); bytes = 0; },
    get size() { return entries.size; },
    get byteLength() { return bytes; },
  });
}
