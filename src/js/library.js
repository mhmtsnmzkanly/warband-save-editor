const DATABASE_NAME = "mb-warband-save-editor";
const DATABASE_VERSION = 3;
const STORE_NAME = "saves";
const ASSET_STORE = "save-assets";

let databasePromise;

export function openSaveLibrary() {
  if (databasePromise) return databasePromise;
  if (!globalThis.indexedDB) return Promise.reject(new Error("This browser does not provide IndexedDB storage for local saves."));
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = (event) => {
      const database = request.result;
      const transaction = request.transaction;
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME, { keyPath: "id" });
      if (!database.objectStoreNames.contains(ASSET_STORE)) database.createObjectStore(ASSET_STORE, { keyPath: "id" });
      for (const name of [modules, contents]) {
        if (!database.objectStoreNames.contains(name)) database.createObjectStore(name, { keyPath: "id" });
      }
      if (event.oldVersion === 1) {
        const saves = transaction.objectStore(STORE_NAME);
        const assets = transaction.objectStore(ASSET_STORE);
        const cursorRequest = saves.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const record = cursor.value;
          assets.put({ id: record.id, originalBytes: record.originalBytes, modifiedBytes: record.modifiedBytes ?? null, moduleFiles: record.moduleFiles ?? {}, metadataText: record.metadataText ?? null });
          record.hasModifiedSave = Boolean(record.modifiedBytes);
          delete record.originalBytes;
          delete record.modifiedBytes;
          delete record.moduleFiles;
          delete record.metadataText;
          cursor.update(record);
          cursor.continue();
        };
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databasePromise = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open the local save library."));
    request.onblocked = () => reject(new Error("The local save library is busy in another tab. Close other editor tabs and retry."));
  });
  databasePromise.catch(() => { databasePromise = null; });
  return databasePromise;
}

function transactionResult(transaction, result) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => {
      try { resolve(typeof result === "function" ? result() : result); }
      catch (error) { reject(error); }
    };
    transaction.onerror = () => reject(transaction.error ?? new Error("Local save storage failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local save storage was interrupted."));
  });
}

const modules = "modules";
const contents = "module-assets";

function normalizedFiles(files, metadataText) {
  const result = {};
  for (const [path, text] of Object.entries(files ?? {})) {
    const leaf = path.replaceAll("\\", "/").split("/").pop().toLowerCase();
    const name = leaf.endsWith(".wmmx") ? "selected.wmmx" : leaf;
    if (!name || Object.hasOwn(result, name) || name === "__proto__" || typeof text !== "string") {
      throw new Error("Invalid or duplicate module file.");
    }
    result[name] = text;
  }
  if (metadataText != null) {
    if (result["selected.wmmx"] != null && result["selected.wmmx"] !== metadataText) throw new Error("Conflicting module metadata.");
    result["selected.wmmx"] = metadataText;
  }
  return result;
}

function sameFiles(left, right) {
  return Object.keys(left).length === Object.keys(right).length &&
    Object.keys(left).every(key => left[key] === right[key]);
}

// Hash one file at a time. The identity excludes folder names and parser versions.
async function contentId(files) {
  const encoder = new TextEncoder();
  const digest = async text => {
    const hash = await crypto.subtle.digest("SHA-256", encoder.encode(text));
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
  };
  const manifest = [];
  for (const name of Object.keys(files).sort()) manifest.push([name, await digest(files[name])]);
  return digest(JSON.stringify(manifest));
}

export async function storeModule(name, files, metadataText = null) {
  const normalized = normalizedFiles(files, metadataText);
  if (!Object.keys(normalized).length) return null;
  const id = await contentId(normalized);
  const db = await openSaveLibrary();
  const tx = db.transaction([modules, contents], "readwrite");
  const info = tx.objectStore(modules);
  const assets = tx.objectStore(contents);
  const current = info.get(id);
  current.onsuccess = () => {
    if (!current.result) {
      info.add({ id, name, createdAt: Date.now(), hasMetadata: Object.hasOwn(normalized, "selected.wmmx") });
      assets.add({ id, files: normalized });
    } else {
      const check = assets.get(id);
      check.onsuccess = () => {
        if (!check.result) assets.add({ id, files: normalized });
        else if (!sameFiles(normalized, check.result.files)) tx.abort();
      };
    }
  };
  return transactionResult(tx, id);
}

export async function listModules() {
  const db = await openSaveLibrary();
  const tx = db.transaction(modules);
  const request = tx.objectStore(modules).getAll();
  return transactionResult(tx, () => request.result.sort((a, b) => (b.lastUsed ?? b.createdAt) - (a.lastUsed ?? a.createdAt)));
}

export async function getModuleFiles(id) {
  const db = await openSaveLibrary();
  const tx = db.transaction(contents);
  const request = tx.objectStore(contents).get(id);
  const files = await transactionResult(tx, () => request.result?.files);
  if (!files || await contentId(files) !== id) throw new Error("Missing or damaged module. Select the matching folder again.");
  return files;
}

export async function putSaveRecord(record) {
  if (!record || typeof record.id !== "string" || !record.id) throw new TypeError("A save record needs a stable ID.");
  const { originalBytes, modifiedBytes, moduleFiles, metadataText, ...metadata } = record;
  const moduleId = await storeModule(record.moduleName, moduleFiles, metadataText);
  const database = await openSaveLibrary();
  const transaction = database.transaction([STORE_NAME, ASSET_STORE, modules], "readwrite");
  if (moduleId) {
    const store = transaction.objectStore(modules);
    const request = store.get(moduleId);
    request.onsuccess = () => {
      if (!request.result) transaction.abort();
      else store.put({ ...request.result, lastUsed: Date.now() });
    };
  }
  transaction.objectStore(STORE_NAME).put({ ...metadata, moduleId, hasModifiedSave: Boolean(modifiedBytes) });
  transaction.objectStore(ASSET_STORE).put({ id: record.id, originalBytes, modifiedBytes: modifiedBytes ?? null });
  await transactionResult(transaction);
  record.moduleId = moduleId;
}

// Exports change only the modified version. Never restore a deleted record or
// overwrite a module binding changed by another tab.
export async function saveModifiedVersion(id, changes) {
  const db = await openSaveLibrary();
  const tx = db.transaction([STORE_NAME, ASSET_STORE], "readwrite");
  const saves = tx.objectStore(STORE_NAME);
  const assets = tx.objectStore(ASSET_STORE);
  const info = saves.get(id);
  const data = assets.get(id);
  data.onsuccess = () => {
    if (!info.result || !data.result) return tx.abort();
    saves.put({ ...info.result, hasModifiedSave: true, modifiedFileName: changes.modifiedFileName, updatedAt: changes.updatedAt });
    assets.put({ ...data.result, modifiedBytes: changes.modifiedBytes });
  };
  return transactionResult(tx);
}

// A missing moduleId marks legacy rows. Verify the persisted content and the
// current source in the same transaction that replaces the embedded copy.
export async function migrateLegacyRecord(id) {
  const db = await openSaveLibrary();
  const read = db.transaction(ASSET_STORE);
  const request = read.objectStore(ASSET_STORE).get(id);
  const source = await transactionResult(read, () => request.result);
  if (!source) return;
  const files = normalizedFiles(source.moduleFiles, source.metadataText);
  const lookup = db.transaction(STORE_NAME);
  const info = lookup.objectStore(STORE_NAME).get(id);
  const record = await transactionResult(lookup, () => info.result);
  if (!record || Object.hasOwn(record, "moduleId")) return;
  const moduleId = await storeModule(record.moduleName, files);
  const tx = db.transaction([STORE_NAME, ASSET_STORE, contents], "readwrite");
  const saves = tx.objectStore(STORE_NAME);
  const assets = tx.objectStore(ASSET_STORE);
  const current = saves.get(id);
  const stored = moduleId ? tx.objectStore(contents).get(moduleId) : null;
  const data = assets.get(id);
  data.onsuccess = () => {
    if (!current.result || Object.hasOwn(current.result, "moduleId") || !data.result) return;
    if (stored && (!stored.result || !sameFiles(files, stored.result.files))) return tx.abort();
    const { moduleFiles, metadataText, ...bytes } = data.result;
    if (!sameFiles(files, normalizedFiles(moduleFiles, metadataText))) return tx.abort();
    saves.put({ ...current.result, moduleId });
    assets.put(bytes);
  };
  return transactionResult(tx);
}

export async function migrateLegacySaves({ signal } = {}) {
  for (const record of await listSaveRecords()) {
    if (signal?.aborted) return;
    if (Object.hasOwn(record, "moduleId")) continue;
    await migrateLegacyRecord(record.id);
    await new Promise(resolve => setTimeout(resolve, 30));
  }
}

export async function getSaveRecord(id) {
  const database = await openSaveLibrary();
  const transaction = database.transaction([STORE_NAME, ASSET_STORE], "readonly");
  const metadataRequest = transaction.objectStore(STORE_NAME).get(String(id));
  const assetsRequest = transaction.objectStore(ASSET_STORE).get(String(id));
  const record = await transactionResult(transaction, () => {
    if (!metadataRequest.result) return undefined;
    const assets = assetsRequest.result;
    if (!assets?.originalBytes) throw new Error("The stored save is missing its original bytes. Remove it and upload it again.");
    return { ...metadataRequest.result, originalBytes: assets.originalBytes, modifiedBytes: assets.modifiedBytes ?? null, moduleFiles: assets.moduleFiles ?? {}, metadataText: assets.metadataText ?? null };
  });
  if (record?.moduleId) {
    record.moduleFiles = await getModuleFiles(record.moduleId);
    record.metadataText = record.moduleFiles["selected.wmmx"] ?? null;
  }
  return record;
}

export async function listSaveRecords() {
  const database = await openSaveLibrary();
  const transaction = database.transaction(STORE_NAME, "readonly");
  const request = transaction.objectStore(STORE_NAME).getAll();
  return transactionResult(transaction, () => request.result.sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0)));
}

export async function deleteSaveRecord(id) {
  const database = await openSaveLibrary();
  const transaction = database.transaction([STORE_NAME, ASSET_STORE], "readwrite");
  transaction.objectStore(STORE_NAME).delete(String(id));
  transaction.objectStore(ASSET_STORE).delete(String(id));
  return transactionResult(transaction);
}

export function cloneBytes(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);
}

// The entries shown at confirmation must still match the rows being changed.
// A concurrent binding or deletion cancels the entire operation.
export async function changeModuleBindings({ previousId, targetId, saveIds, remove = false }) {
  if (previousId === targetId || (remove && !previousId) || (!remove && saveIds.length !== 1)) {
    throw new Error("Choose a different module version.");
  }
  if (targetId) await getModuleFiles(targetId);
  const db = await openSaveLibrary();
  const tx = db.transaction([STORE_NAME, modules, contents], "readwrite");
  const saves = tx.objectStore(STORE_NAME);
  const info = tx.objectStore(modules);
  const assets = tx.objectStore(contents);
  const next = targetId && info.get(targetId);
  const stored = targetId && assets.count(targetId);
  const all = saves.getAll();
  all.onsuccess = () => {
    if (targetId && (!next.result || !stored.result)) return tx.abort();
    const ids = new Set(saveIds);
    const affected = all.result.filter(row => row.moduleId === previousId && (remove || ids.has(row.id)));
    if (affected.length !== ids.size || affected.some(row => !ids.has(row.id))) return tx.abort();
    const updatedAt = Date.now();
    for (const row of affected) {
      saves.put({ ...row, moduleId: targetId, moduleName: targetId ? next.result.name : "No module selected", updatedAt });
    }
    if (targetId) info.put({ ...next.result, lastUsed: updatedAt });
    if (remove) {
      info.delete(previousId);
      assets.delete(previousId);
    }
  };
  return transactionResult(tx);
}
