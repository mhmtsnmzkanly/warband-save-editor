import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createCheckpoint, verifySaveSections } from "../src/js/cooperative-save.js";
import { parseModule, decodeModuleText, REQUIRED_MODULE_FILES } from "../src/js/module.js";

test("checkpoint sleeps after eight milliseconds and limits progress events", async () => {
  let clock = 0;
  const events = [], rests = [];
  const tick = createCheckpoint(event => events.push(event), {
    now: () => clock,
    rest: async ms => { clock += ms; rests.push(ms); },
  });
  for (let i = 0; i < 80; i++) {
    clock++;
    await tick("read", "troops", i + 1, 80);
  }
  assert.deepEqual(rests, Array(10).fill(8));
  assert.equal(events.length, 2);
});

for (const [folder, path] of [
  ["tests/fixtures/native_sav_and_module", "tests/fixtures/native_sav_and_module/sg00.sav"],
  ["big-diff-module", "tests/fixtures/sg00-big-diff-module.sav"],
]) test(`cooperative read and write preserve every byte of ${path}`, async () => {
  const files = new Map();
  for (const name of REQUIRED_MODULE_FILES) files.set(name, decodeModuleText(name, await readFile(folder + "/" + name)));
  const { module } = parseModule(files);
  const bytes = new Uint8Array(await readFile(path));
  const counts = {};
  const result = await verifySaveSections(bytes, module, async (phase, section, done, total) => {
    if (section === "troops") {
      assert.ok(done > (counts[phase] ?? 0) && done <= total);
      counts[phase] = done;
    }
  });
  assert.equal(result.equal, true);
  assert.equal(counts.read, result.parsed.game.troops.length);
  assert.equal(counts.write, counts.read);
});
