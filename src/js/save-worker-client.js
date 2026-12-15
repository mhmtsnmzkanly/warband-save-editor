import { createWorkerQueue } from "./worker-queue.js";
import workerSource from "virtual:warbender-save-worker";

const scheduleWorker = createWorkerQueue();
function runWorkerTask(task, bytes = null, signal = null, extraTransfers = [], onProgress) {
  return scheduleWorker(() => startWorker(task, bytes, signal, extraTransfers, onProgress), signal);
}

function startWorker(task, bytes, signal, extraTransfers, onProgress) {
  const objectUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
  const worker = new Worker(objectUrl);
  return new Promise((resolve, reject) => {
    const dispose = () => { signal?.removeEventListener("abort", onAbort); worker.terminate(); URL.revokeObjectURL(objectUrl); };
    const onAbort = () => { dispose(); reject(new DOMException("Background operation was cancelled.", "AbortError")); };
    if (signal?.aborted) { onAbort(); return; }
    worker.addEventListener("message", ({ data }) => {
      if (signal?.aborted) return;
      if (data.progress) { onProgress?.(data.progress); return; }
      dispose();
      resolve(data);
    });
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

export function processSaveInWorker(bytes, moduleData = null, signal, onProgress) {
  return runWorkerTask(moduleData ? { type: "open", moduleData } : { type: "open-raw" }, bytes, signal, [], onProgress);
}

export function exportSaveInWorker(bytes, { moduleData, edits, initialValidation, signal, onProgress }) {
  return runWorkerTask({ type: "export", moduleData, edits, initialValidation }, bytes, signal, [], onProgress);
}

export function exportRawSaveInWorker(bytes, { interpretation, edits, signal, onProgress }) {
  return runWorkerTask({ type: "export-raw", interpretation, edits }, bytes, signal, [], onProgress);
}

export function parseModuleInWorker(files, { signal, onProgress } = {}) {
  return runWorkerTask({ type: "parse-module", files }, null, signal, [], onProgress);
}

export function fingerprintModuleInWorker(files, { signal } = {}) {
  return runWorkerTask({ type: "fingerprint-module", files }, null, signal);
}

export function compareSavesInWorker(beforeBytes, afterBytes, { moduleData, filters = {}, signal }) {
  return runWorkerTask({ type: "compare-saves", moduleData, filters, beforeBuffer: beforeBytes.buffer, afterBuffer: afterBytes.buffer }, null, signal, [beforeBytes.buffer, afterBytes.buffer]);
}
