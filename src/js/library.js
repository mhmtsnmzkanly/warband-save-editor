const DATABASE_NAME = "mb-warband-save-editor";
const DATABASE_VERSION = 2;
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
    request.onsuccess = () => resolve(request.result);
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

export async function putSaveRecord(record) {
  if (!record || typeof record.id !== "string" || !record.id) throw new TypeError("A save record needs a stable ID.");
  const database = await openSaveLibrary();
  const transaction = database.transaction([STORE_NAME, ASSET_STORE], "readwrite");
  const { originalBytes, modifiedBytes, moduleFiles, metadataText, ...metadata } = record;
  transaction.objectStore(STORE_NAME).put({ ...metadata, hasModifiedSave: Boolean(modifiedBytes) });
  transaction.objectStore(ASSET_STORE).put({
    id: record.id,
    originalBytes: cloneBytes(originalBytes),
    modifiedBytes: modifiedBytes ? cloneBytes(modifiedBytes) : null,
    moduleFiles: moduleFiles ?? {},
    metadataText: metadataText ?? null,
  });
  return transactionResult(transaction);
}

export async function getSaveRecord(id) {
  const database = await openSaveLibrary();
  const transaction = database.transaction([STORE_NAME, ASSET_STORE], "readonly");
  const metadataRequest = transaction.objectStore(STORE_NAME).get(String(id));
  const assetsRequest = transaction.objectStore(ASSET_STORE).get(String(id));
  return transactionResult(transaction, () => {
    if (!metadataRequest.result) return undefined;
    const assets = assetsRequest.result;
    if (!assets?.originalBytes) throw new Error("The stored save is missing its original bytes. Remove it and upload it again.");
    return { ...metadataRequest.result, originalBytes: assets.originalBytes, modifiedBytes: assets.modifiedBytes ?? null, moduleFiles: assets.moduleFiles ?? {}, metadataText: assets.metadataText ?? null };
  });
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
