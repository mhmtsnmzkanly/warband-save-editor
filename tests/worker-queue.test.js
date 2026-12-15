import test from "node:test";
import assert from "node:assert/strict";
import { createWorkerQueue } from "../src/js/worker-queue.js";

test("queued workers never overlap, skip cancelled work and recover from errors", async () => {
  const schedule = createWorkerQueue();
  const started = [];
  let release;
  const active = schedule(() => new Promise(resolve => { started.push(1); release = resolve; }));
  const controller = new AbortController();
  const waiting = schedule(() => started.push(2), controller.signal);
  const failed = schedule(() => { started.push(3); throw Error("test worker"); });
  const last = schedule(() => started.push(4));
  controller.abort();
  await assert.rejects(waiting, {name:"AbortError"});
  await assert.rejects(schedule(() => started.push(5), controller.signal), {name:"AbortError"});
  assert.deepEqual(started,[1]);
  release();
  await active;
  await assert.rejects(failed, /test worker/);
  await last;
  assert.deepEqual(started,[1,3,4]);
});
