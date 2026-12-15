import workerSource from "virtual:warbender-save-worker";

function runWorkerTask(task, bytes = null, signal = null, extraTransfers = []) {
  const objectUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
  const worker = new Worker(objectUrl);
  return new Promise((resolve, reject) => {
    const dispose = () => { signal?.removeEventListener("abort", onAbort); worker.terminate(); URL.revokeObjectURL(objectUrl); };
    const onAbort = () => { dispose(); reject(new DOMException("Background operation was cancelled.", "AbortError")); };
    if (signal?.aborted) { onAbort(); return; }
    worker.addEventListener("message", ({ data }) => { dispose(); resolve(data); }, { once: true });
    worker.addEventListener("error", (event) => {
      dispose();
      reject(new Error(`Save worker failed: ${event.message || "unknown worker error"}`));
    }, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      if (bytes) worker.postMessage({ id: 1, buffer: bytes.buffer, ...task }, [bytes.buffer, ...extraTransfers]);
      else worker.postMessage({ id: 1, ...task }, extraTransfers);
    }
    catch (error) { dispose(); reject(error); }
  });
}

export function processSaveInWorker(bytes, moduleData = null, signal) {
  return runWorkerTask(moduleData ? { type: "open", moduleData } : { type: "open-raw" }, bytes, signal);
}

export function exportSaveInWorker(bytes, { moduleData, edits, initialValidation, signal }) {
  return runWorkerTask({ type: "export", moduleData, edits, initialValidation }, bytes, signal);
}

export function exportRawSaveInWorker(bytes, { interpretation, edits, signal }) {
  return runWorkerTask({ type: "export-raw", interpretation, edits }, bytes, signal);
}

export function parseModuleInWorker(files, { signal } = {}) {
  return runWorkerTask({ type: "parse-module", files }, null, signal);
}

export function fingerprintModuleInWorker(files, { signal } = {}) {
  return runWorkerTask({ type: "fingerprint-module", files }, null, signal);
}

export function compareSavesInWorker(beforeBytes, afterBytes, { moduleData, filters = {}, signal }) {
  return runWorkerTask({ type: "compare-saves", moduleData, filters, beforeBuffer: beforeBytes.buffer, afterBuffer: afterBytes.buffer }, null, signal, [beforeBytes.buffer, afterBytes.buffer]);
}
