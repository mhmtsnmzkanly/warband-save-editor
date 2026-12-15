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

test("worker cache shares table data while keeping session metadata separate and evicting by size", async () => {
  const { createModuleAnalysisCache, estimateModuleBytes } = await import("../src/js/module-analysis-cache.js");
  const rows = [{ flags: 16n, name: "player" }];
  const result = { troops: rows, entities: { troops: rows } };
  const bytes = await estimateModuleBytes(result, () => {});
  const cache = createModuleAnalysisCache({ maxBytes: bytes });
  assert.equal(cache.set("a", result, bytes), true);
  const first = cache.get("a");
  first.metadata = "local";
  assert.equal(cache.get("a").metadata, undefined);
  assert.equal(cache.get("a").troops, rows);
  assert.equal(cache.set("oversized", result, bytes + 1), false);
  cache.set("b", result, bytes);
  assert.equal(cache.get("a"), null);
  assert.equal(cache.byteLength, bytes);
});

test("module parser resumes required and optional tables and can stop between batches", async () => {
  const { parseModuleCooperatively } = await import("../src/js/module.js");
  const files = new Map();
  for (const name of REQUIRED_MODULE_FILES) files.set(name, decodeModuleText(name, await readFile("tests/fixtures/native_sav_and_module/" + name)));
  files.set("scripts.txt","scriptsfile version 1\n33\n" + Array.from({length:33},(_,i) => `example_${i} -1\n0\n`).join(""));
  const last = new Map();
  const parsed = await parseModuleCooperatively(files, async (phase, file, done, total) => {
    assert.equal(phase,"module");
    if (done === undefined) return;
    const previous = last.get(file) ?? 0;
    assert.ok(done > previous && done <= total && done - previous <= 16, file);
    last.set(file,done);
  });
  for (const name of files.keys()) {
    if (name === "module.ini") continue;
    const count = parsed.module[name].length;
    if (count) assert.equal(last.get(name), count, name);
  }
  assert.equal(last.get("scripts.txt"),33);
  assert.equal(last.get("item_kinds1.txt"),620);
  assert.equal(parsed.module["scripts.txt"][32].id,"example_32");
  await assert.rejects(parseModuleCooperatively(files, (_,file,done) => {
    if (file === "item_kinds1.txt" && done === 16) throw Error("cancel items");
  }), /cancel items/);
  assert.equal(parsed.module.entities.troops[36].id,"trp_swadian_militia");
  await assert.rejects(parseModuleCooperatively(files, (_,file,done) => {
    if (file === "troops.txt" && done === 16) throw Error("cancel");
  }), /cancel/);
});

test("validation phase is visible even after a recent write event", () => {
  const events = [];
  const tick = createCheckpoint(event => events.push(event.phase), {now: () => 0});
  tick("write","troops",1,2);
  tick("write","troops",2,2);
  tick("validate");
  assert.deepEqual(events,["write","validate"]);
});

test("offline raw search verifies both fixtures and rejects ambiguous and over-budget layouts", async () => {
  const { readRawSections, writeSaveSections } = await import("../src/js/cooperative-save.js");
  const { createAmbiguousLayoutSave, createCandidateCappedSave } = await import("./helpers/synthetic-save.js");
  const noPause = () => {};
  const ambiguous = await readRawSections(createAmbiguousLayoutSave(), noPause);
  assert.equal(ambiguous.reason, "multiple-valid-interpretations");
  assert.equal(ambiguous.validInterpretations, 2);
  const capped = await readRawSections(createCandidateCappedSave(), noPause);
  assert.equal(capped.reason, "candidate-limit-exceeded");
  assert.equal(capped.candidatesTried, 0);
  for (const path of ["native_sav_and_module/sg00.sav", "sg00-big-diff-module.sav"]) {
    const bytes = new Uint8Array(await readFile("tests/fixtures/" + path));
    const counts = new Set();
    const result = await readRawSections(bytes, (phase, section, done) => {
      if (section === "layouts") counts.add(done);
    });
    assert.equal(result.status, "parsed-raw");
    assert.equal(counts.size, result.candidatesTried);
    const module = { entities: {}, settings: { dont_load_regular_troop_inventories: result.troopInventorySetting } };
    const layout = { inferredFactionCount: result.inferredFactionCount, playerStackCount: result.playerStackCount };
    const copy = await writeSaveSections(result.game, module, noPause, layout);
    assert.deepEqual(copy, bytes);
  }
});

test("progress translates module filenames and reports actual completed rows", async () => {
  const { createOperationProgress } = await import("../src/js/operation-progress.js");
  const { translate } = await import("../src/js/i18n.js");
  const { SUPPORTED_OPTIONAL_MODULE_FILES } = await import("../src/js/module.js");
  const label = {}, cancel = {addEventListener() {}};
  const panel = {querySelector: selector => selector === "output" ? label : cancel};
  for (const language of ["en", "tr"]) {
    const job = createOperationProgress(panel, key => translate(key,language))("module");
    for (const section of [...REQUIRED_MODULE_FILES,...SUPPORTED_OPTIONAL_MODULE_FILES]) {
      job.update({ phase:"module", section, done:16, total:120 });
      assert.doesNotMatch(label.textContent,/\.txt|\.ini|progress\./);
      assert.match(label.textContent,/16 \/ 120/);
    }
    job.update({ phase:"module",section:"item_kinds1.txt",done:32,total:620 });
    assert.match(label.textContent,language === "tr" ? /Eşyalar/ : /Item kinds/);
  }
});
