import { BinaryReader, BinaryWriter, compareBytes } from "./binary.js";
import { savedGameSchema, allRecordSchemas } from "./records.js";
import { processSections } from "./schema.js";
import { verifySaveRoundTrip } from "./save.js";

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

export async function readSaveSections(bytes, module, checkpoint) {
  const reader = new BinaryReader(bytes);
  const game = {};
  await processSections(savedGameSchema, reader, game, context(module), checkpoint.bind(null, "read"), false);
  if (game.header.magic_number !== 0x52445257) throw new Error("Unexpected save magic");
  reader.expectEnd();
  return game;
}

export async function writeSaveSections(game, module, checkpoint) {
  const writer = new BinaryWriter();
  await processSections(savedGameSchema, writer, game, { ...context(module), gameVersion: game.header.game_version }, checkpoint.bind(null, "write"), true);
  return writer.finish();
}

export async function verifySaveSections(bytes, module, checkpoint) {
  const game = await readSaveSections(bytes, module, checkpoint);
  const output = await writeSaveSections(game, module, checkpoint);
  const difference = compareBytes(bytes, output);
  // Allocate detailed field ranges only when diagnostics need them.
  if (!difference.equal) {
    const diagnostic = verifySaveRoundTrip(bytes, module);
    if (diagnostic.equal) throw new Error(`Section serialization diverged at byte ${difference.offset}.`);
    return diagnostic;
  }
  return { equal: true, parsed: { game } };
}
