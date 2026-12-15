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
        return entry.shared ? { ...entry.value } : clone(entry.value);
      } catch {
        entries.delete(key); bytes -= entry.bytes;
        return null;
      }
    },
    // Worker tables are shared read-only. Each consumer gets its own shell
    // for runtime dictionary functions and WMMX metadata.
    set(key, value, workerBytes = null) {
      if (typeof key !== "string" || !key) return false;
      let copy, size;
      const shared = workerBytes !== null;
      if (shared) {
        if (!Number.isSafeInteger(workerBytes) || workerBytes < 1) return false;
        size = workerBytes;
        copy = { ...value };
      } else try {
        copy = clone(value);
        size = new TextEncoder().encode(JSON.stringify(copy, (_name, item) => typeof item === "bigint" ? { $type: "bigint", value: item.toString() } : item)).length;
      } catch { return false; }
      if (size > maxBytes) return false;
      if (entries.has(key)) { bytes -= entries.get(key).bytes; entries.delete(key); }
      entries.set(key, { value: copy, bytes: size, shared }); bytes += size;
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

// Account for repeated object references only once, without creating a JSON
// string or a second full buffer. This is a cache budget, not a heap reading.
export async function estimateModuleBytes(root, checkpoint) {
  const seen = new WeakSet();
  const queue = [root];
  let bytes = 0;
  let processed = 0;
  while (queue.length && bytes <= DEFAULT_MAX_BYTES) {
    const value = queue.pop();
    if (typeof value === "string") bytes += 16 + value.length * 2;
    else if (value === null || typeof value !== "object") bytes += 8;
    else if (!seen.has(value)) {
      seen.add(value);
      bytes += 32;
      if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) bytes += value.byteLength;
      else if (value instanceof Map) {
        for (const [key, item] of value) queue.push(key, item);
      } else if (value instanceof Set || Array.isArray(value)) {
        for (const item of value) queue.push(item);
      } else {
        for (const key of Object.keys(value)) {
          bytes += 8;
          queue.push(value[key]);
        }
      }
    }
    if ((++processed & 4095) === 0) {
      const pause = checkpoint("module");
      if (pause) await pause;
    }
  }
  return bytes;
}
