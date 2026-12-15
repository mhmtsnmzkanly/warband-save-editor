import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fingerprintModuleFiles } from "../src/js/module-fingerprint.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, serializeSavedGame } from "../src/js/save.js";
import { parseWmmx } from "../src/js/wmmx.js";
import { compareSaveModels, compareControlPaths, loadComparisonInputs } from "../tools/compare-saves.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtureDir = path.join(root, "tests/fixtures/native_sav_and_module");
const savePath = path.join(fixtureDir, "sg00.sav");
const moduleFiles = ["module.ini", "factions.txt", "info_pages.txt", "item_kinds1.txt", "map_icons.txt", "menus.txt", "meshes.txt", "particle_systems.txt", "parties.txt", "party_templates.txt", "quests.txt", "scenes.txt", "strings.txt", "tableau_materials.txt", "troops.txt", "variables.txt"];
const compiledModule = parseModule(new Map(await Promise.all(moduleFiles.map(async (name) => [name, await readFile(path.join(fixtureDir, name), "utf8")])))).module;
compiledModule.metadata = parseWmmx(await readFile(path.join(root, "tests/fixtures/native_sav_and_module/Native.wmmx"), "utf8"), compiledModule.entities);
const nativeBytes = await readFile(savePath);
const nativeGame = parseSavedGame(nativeBytes, compiledModule).game;
const cloneGame = () => structuredClone(nativeGame);
const float32 = (value) => {
  const buffer = new ArrayBuffer(4), view = new DataView(buffer);
  view.setFloat32(0, value, true);
  return { value: view.getFloat32(0, true), bits: view.getUint32(0, true) };
};

test("comparison of the same parsed save reports no semantic or party-index noise", () => {
  const report = compareSaveModels({ beforeGame: nativeGame, afterGame: cloneGame(), module: compiledModule });
  assert.deepEqual(report.counts, { allDifferences: 0, filteredDifferences: 0 });
  assert.equal(report.differences.length, 0);
});

test("comparison preserves BigInt and Float32 bit changes and attaches symbols and relation direction", () => {
  const after = cloneGame();
  after.global_variables[3] += 123456789012345678n;
  after.troops[0].slots[7] += 1n;
  after.factions[0].relations[1] = float32(0.25);
  const report = compareSaveModels({ beforeGame: nativeGame, afterGame: after, module: compiledModule });
  const variable = report.differences.find((entry) => entry.path === "global_variables[3]");
  assert.equal(variable.symbolicId, compiledModule.variables[3].id);
  assert.equal(variable.valueType, "bigint");
  assert.equal(variable.after.$bigint, (nativeGame.global_variables[3] + 123456789012345678n).toString());
  const slot = report.differences.find((entry) => entry.path === "troops[0].slots[7]");
  assert.equal(slot.symbolicId, "trp_player");
  assert.equal(slot.slot.slotIndex, 7);
  assert.ok(slot.slot.slotName);
  const relation = report.differences.find((entry) => entry.path === "factions[0].relations[1]");
  assert.equal(relation.valueType, "float32");
  assert.match(relation.afterBits, /^0x[0-9a-f]{8}$/);
  assert.equal(relation.relationTarget.symbolicId, compiledModule.entities.factions[1].id);
});

test("conditional saved names report decoded text and raw encoded bytes", () => {
  const after = cloneGame();
  const encoded = new TextEncoder().encode("Edited kingdom");
  after.factions[1].name = { ...after.factions[1].name, value: "Edited kingdom", rawBytes: encoded, byteLength: encoded.length };
  const report = compareSaveModels({ beforeGame: nativeGame, afterGame: after, module: compiledModule });
  const diff = report.differences.find((entry) => entry.path === "factions[1].name");
  assert.equal(diff.before, nativeGame.factions[1].name.value);
  assert.equal(diff.after, "Edited kingdom");
  assert.equal(diff.valueType, "string");
  assert.ok(diff.beforeRawBytes);
  assert.equal(diff.afterRawBytes, [...encoded].map((byte) => byte.toString(16).padStart(2, "0")).join(""));
});

test("static party presence is symbolic while dynamic party records pair by instance ID, not array position", () => {
  const after = cloneGame();
  const staticCount = compiledModule.entities.parties.length;
  const active = after.parties.items.map((party, index) => ({ party, index })).filter(({ party, index }) => index >= staticCount && party.present);
  assert.ok(active.length > 1);
  const [first, second] = active;
  [after.parties.items[first.index], after.parties.items[second.index]] = [after.parties.items[second.index], after.parties.items[first.index]];
  assert.equal(compareSaveModels({ beforeGame: nativeGame, afterGame: after, module: compiledModule }).counts.allDifferences, 0);
  const newName = "Renamed campaign party", newNameBytes = new TextEncoder().encode(newName);
  after.parties.items[first.index].name = { ...after.parties.items[first.index].name, value: newName, rawBytes: newNameBytes, byteLength: newNameBytes.length };
  const changed = compareSaveModels({ beforeGame: nativeGame, afterGame: after, module: compiledModule });
  assert.ok(changed.differences.some((entry) => entry.path.startsWith("parties.dynamic[id=") && entry.path.endsWith(".name")));

  const staticAfter = cloneGame();
  const townIndex = compiledModule.entities.parties.find((party) => party.id.startsWith("p_town_")).index;
  staticAfter.parties.items[townIndex] = { present: false, originalPresent: false, presenceRaw: 0 };
  const absent = compareSaveModels({ beforeGame: nativeGame, afterGame: staticAfter, module: compiledModule });
  assert.ok(absent.differences.some((entry) => entry.path === `parties.items[${townIndex}].present` && entry.symbolicId === compiledModule.entities.parties[townIndex].id));
});

test("namespace and relation filters retain a full unfiltered diff", () => {
  const after = cloneGame();
  after.troops[0].inventory.gold += 1;
  after.global_variables[4] += 1n;
  after.factions[0].relations[1] = float32(0.5);
  const report = compareSaveModels({ beforeGame: nativeGame, afterGame: after, module: compiledModule, filters: { only: "factions" } });
  assert.ok(report.counts.allDifferences > report.counts.filteredDifferences);
  assert.ok(report.filteredDifferences.every((entry) => entry.entityNamespace === "factions"));
  assert.equal(report.differences.length, report.counts.allDifferences);
});

test("CLI input loader reports compatibility and verifies original save hashes remain unchanged", async () => {
  const beforeHash = createHash("sha256").update(await readFile(savePath)).digest("hex");
  const report = await loadComparisonInputs({ beforePath: savePath, afterPath: savePath, modulePath: fixtureDir });
  const afterHash = createHash("sha256").update(await readFile(savePath)).digest("hex");
  assert.equal(report.counts.allDifferences, 0);
  assert.equal(report.sources.before.sha256, beforeHash);
  assert.equal(report.sources.after.sha256, beforeHash);
  assert.equal(afterHash, beforeHash);
  assert.equal(report.compatibility.before.state, "PARTIAL_MATCH");
  assert.ok(report.sources.idFingerprints.troops);
  const files = new Map();
  for (const name of REQUIRED_MODULE_FILES) files.set(name,decodeModuleText(name,await readFile(path.join(fixtureDir,name))));
  assert.equal(report.sources.requiredModuleFingerprint, fingerprintModuleFiles(files));
  const metadata = await readFile(path.join(fixtureDir, "Native.wmmx"));
  assert.equal(report.sources.metadataSha256, createHash("sha256").update(metadata).digest("hex"));
});

test("Big Diff saves retain a hard Native MISMATCH warning instead of receiving symbolic compatibility", async () => {
  const bigDiffPath = path.join(root, "tests/fixtures/sg00-big-diff-module.sav");
  const beforeHash = createHash("sha256").update(await readFile(bigDiffPath)).digest("hex");
  const report = await loadComparisonInputs({ beforePath: bigDiffPath, afterPath: bigDiffPath, modulePath: fixtureDir });
  const afterHash = createHash("sha256").update(await readFile(bigDiffPath)).digest("hex");
  assert.equal(report.compatibility.before.state, "MISMATCH");
  assert.ok(report.compatibility.warnings.some((warning) => warning.includes("symbolic entity interpretation is not safe")));
  assert.equal(report.sources.before.sha256, beforeHash);
  assert.equal(afterHash, beforeHash);
});

test("invalid save bytes are rejected by the production parser without changing the input", async () => {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "warbender-save-diff-invalid-"));
  const invalidPath = path.join(temporaryDirectory, "invalid.sav");
  const invalidBytes = Buffer.from("not a Warband save");
  try {
    await writeFile(invalidPath, invalidBytes);
    await assert.rejects(loadComparisonInputs({ beforePath: invalidPath, afterPath: invalidPath, modulePath: fixtureDir }), /Invalid length|Unexpected save magic/);
    assert.deepEqual(await readFile(invalidPath), invalidBytes);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test("CLI writes a JSON report to a new path and refuses to overwrite source saves", async () => {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "warbender-save-diff-"));
  const outputPath = path.join(temporaryDirectory, "report.json");
  try {
    const args = ["tools/compare-saves.mjs", "--before", savePath, "--after", savePath, "--module", fixtureDir];
    const result = spawnSync(process.execPath, [...args, "--output", outputPath], { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(await readFile(outputPath, "utf8"));
    assert.equal(report.counts.allDifferences, 0);
    const overwrite = spawnSync(process.execPath, [...args, "--output", savePath], { cwd: root, encoding: "utf8" });
    assert.notEqual(overwrite.status, 0);
    assert.match(overwrite.stderr, /must not overwrite either source save/);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test("comparison CLI honors WMMX encoding and rejects invalid encoded input", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "warbender-metadata-"));
  const metadataPath = path.join(directory, "custom.wmmx");
  const options = { beforePath:savePath, afterPath:savePath, modulePath:fixtureDir, metadataPath };
  try {
    const xml = await readFile(path.join(fixtureDir, "Native.wmmx"), "utf8");
    const bytes = Buffer.from("\ufeff" + xml.replace(/encoding="utf-8"/i, 'encoding="UTF-16"'), "utf16le");
    await writeFile(metadataPath,bytes);
    const report = await loadComparisonInputs(options);
    assert.equal(report.sources.metadataSha256, createHash("sha256").update(bytes).digest("hex"));
    assert.equal(report.counts.allDifferences,0);
    await writeFile(metadataPath, bytes.subarray(0,bytes.length-1));
    await assert.rejects(loadComparisonInputs(options), /encoded data|encoding/i);
  } finally {
    await rm(directory, { recursive:true, force:true });
  }
});

test("control comparison retains both full reports and separates shared movement from action-only paths", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "warbender-control-"));
  const afterPath = path.join(dir, "action.sav"), controlPath = path.join(dir, "control.sav");
  try {
    const game = cloneGame();
    game.global_variables[0] += 1n;
    game.factions[1].relations[2] = float32(-0.75);
    await writeFile(afterPath, serializeSavedGame(game,compiledModule));
    game.factions[1].relations[2] = nativeGame.factions[1].relations[2];
    game.global_variables[0] += 2n;
    game.global_variables[1] += 1n;
    const bytes = serializeSavedGame(game,compiledModule);
    await writeFile(controlPath,bytes);
    const report = await loadComparisonInputs({ beforePath:savePath, afterPath, controlPath, modulePath:fixtureDir });
    assert.equal(report.sources.control.sha256,createHash("sha256").update(bytes).digest("hex"));
    assert.equal(report.differences.length,2);
    assert.equal(report.control.differences.length,2);
    assert.deepEqual(report.control.overlap, {
      actionOnly:["factions[1].relations[2]"], controlOnly:["global_variables[1]"], both:["global_variables[0]"], uncertain:[],
    });
  } finally { await rm(dir,{ recursive:true, force:true }); }
});

test("ambiguous dynamic identities are never attributed to one branch", () => {
  const row = {path:"parties.dynamic[id=7]",identityConfidence:"duplicate-dynamic-party-id"};
  const result = compareControlPaths({differences:[row]}, {differences:[]});
  assert.deepEqual(result.uncertain,[row.path]);
  assert.deepEqual(result.actionOnly,[]);
});
