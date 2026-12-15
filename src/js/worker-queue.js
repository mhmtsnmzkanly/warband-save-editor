// Start one worker at a time. A cancelled queued operation must release its
// buffers immediately, even if the active operation has not finished.
export function createWorkerQueue() {
  const pending = [];
  let busy = false;
  async function drain() {
    if (busy) return;
    busy = true;
    try {
      while (pending.length) {
        const job = pending.shift();
        job.signal?.removeEventListener("abort", job.cancel);
        try {
          job.signal?.throwIfAborted();
          job.resolve(await job.run());
        } catch (error) { job.reject(error); }
      }
    } finally { busy = false; }
  }
  return (run, signal) => new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const job = { run, resolve, reject, signal };
    job.cancel = () => {
      const index = pending.indexOf(job);
      if (index >= 0) pending.splice(index, 1);
      reject(signal.reason);
    };
    signal?.addEventListener("abort", job.cancel, { once: true });
    pending.push(job);
    void drain();
  });
}
