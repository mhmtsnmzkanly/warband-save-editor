import { BinaryReader, BinaryWriter, compareBytes } from "./binary.js";
import { savedGameSchema, allRecordSchemas } from "./records.js";
import { processSections } from "./schema.js";
import { moduleIndependentPrefixSchema, moduleIndependentSuffixSchema, rawLayouts, verifySaveRoundTrip } from "./save.js";

export function createCheckpoint(report, { now = () => performance.now(), rest = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  let started = now();
  let lastReport = -Infinity, lastPhase;
  return (phase, section, done, total) => {
    const time = now();
    if (!section?.startsWith("_") && (time - lastReport >= 125 || phase !== lastPhase)) {
      report({ phase, section, done, total });
      lastReport = time;
      lastPhase = phase;
    }
    const work = time - started;
    if (work < 8) return;
    return rest(Math.min(50, Math.ceil(work))).then(() => { started = now(); });
  };
}

const context = module => ({ module, schemas: allRecordSchemas, encoding: "windows-1252" });

export async function readSaveSections(bytes, module, checkpoint, layout = {}) {
  const reader = new BinaryReader(bytes);
  const game = {};
  await processSections(savedGameSchema, reader, game, { ...context(module), ...layout }, checkpoint.bind(null, "read"), false);
  if (game.header.magic_number !== 0x52445257) throw new Error("Unexpected save magic");
  reader.expectEnd();
  return game;
}

export async function writeSaveSections(game, module, checkpoint, layout = {}) {
  const writer = new BinaryWriter();
  await processSections(savedGameSchema, writer, game, { ...context(module), ...layout, gameVersion: game.header.game_version }, checkpoint.bind(null, "write"), true);
  return writer.finish();
}

export async function verifySaveSections(bytes, module, checkpoint, layout = {}) {
  const game = await readSaveSections(bytes, module, checkpoint, layout);
  const output = await writeSaveSections(game, module, checkpoint, layout);
  const difference = compareBytes(bytes, output);
  // Allocate detailed field ranges only when diagnostics need them.
  if (!difference.equal) {
    const diagnostic = verifySaveRoundTrip(bytes, module, layout);
    if (diagnostic.equal) throw new Error(`Section serialization diverged at byte ${difference.offset}.`);
    return diagnostic;
  }
  return { equal: true, parsed: { game } };
}

// The first layout-dependent field immediately follows parties. Reuse the
// prefix for each candidate, and still reserialize the entire successful read.
export async function readRawSections(bytes, checkpoint) {
  const prefix = {};
  const reader = new BinaryReader(bytes);
  const initial = context({ settings: { dont_load_regular_troop_inventories: 1 } });
  await processSections(moduleIndependentPrefixSchema, reader, prefix, initial, checkpoint.bind(null, "read"), false);
  if (prefix.header.magic_number !== 0x52445257) throw new Error("Unexpected save magic");
  const offset = reader.offset;
  const search = rawLayouts({ game: prefix, bytesRead: offset });
  let step = search.next();
  while (!step.done) {
    const { module, layout, done, total } = step.value;
    const report = () => checkpoint("validate", "layouts", done, total);
    await report();
    const game = { ...prefix };
    let parsed;
    try {
      const candidate = new BinaryReader(bytes);
      candidate.offset = offset;
      const ctx = { ...context(module), ...layout, gameVersion: prefix.header.game_version };
      await processSections(moduleIndependentSuffixSchema, candidate, game, ctx, report, false);
      candidate.expectEnd();
      const output = await writeSaveSections(game, module, report, layout);
      if (compareBytes(bytes, output).equal) parsed = { game };
    } catch (error) {
      if (error.name === "AbortError") throw error;
    }
    step = search.next(parsed);
  }
  return step.value;
}
