import { BinaryReader, BinaryWriter } from "./binary.js";
import { readRecord, writeRecord, record } from "./schema.js";
import { saveHeaderSchema } from "./header.js";
import { allRecordSchemas, savedGameSchema } from "./records.js";
import { compareBytes } from "./binary.js";

export { saveHeaderSchema };

export const MAX_SAVE_FILE_BYTES = 128 * 1024 * 1024;

export function validateSaveFileSize(size) {
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError("The selected save reports an invalid file size.");
  if (size > MAX_SAVE_FILE_BYTES) {
    throw new RangeError(`Save files larger than ${MAX_SAVE_FILE_BYTES / 1024 / 1024} MiB are rejected before reading to protect browser memory.`);
  }
  return size;
}

export function parseSaveHeader(bytes, options = {}) {
  const reader = new BinaryReader(bytes, options);
  const header = readRecord(saveHeaderSchema, reader, { encoding: options.encoding ?? "windows-1252" });
  if (header.magic_number !== 0x52445257) {
    throw new Error(`Unexpected save magic 0x${(header.magic_number >>> 0).toString(16).toUpperCase()}`);
  }
  return { header, bytesRead: reader.offset };
}

export function writeSaveHeader(header, options = {}) {
  const writer = new BinaryWriter(options);
  writeRecord(saveHeaderSchema, writer, header, { encoding: options.encoding ?? "windows-1252" });
  return writer.finish();
}

export function parseSavedGame(bytes, module, options = {}) {
  if (!module) throw new TypeError("A parsed module is required to decode conditional save fields safely");
  const reader = new BinaryReader(bytes, options);
  const context = {
    module,
    schemas: allRecordSchemas,
    encoding: options.encoding ?? "windows-1252",
    fieldRanges: [],
    ...(Number.isSafeInteger(options.inferredFactionCount) ? { inferredFactionCount: options.inferredFactionCount } : {}),
    ...(Number.isSafeInteger(options.playerStackCount) ? { playerStackCount: options.playerStackCount } : {}),
  };
  const game = readRecord(savedGameSchema, reader, context);
  if (game.header.magic_number !== 0x52445257) {
    throw new Error(`Unexpected save magic 0x${(game.header.magic_number >>> 0).toString(16).toUpperCase()}`);
  }
  reader.expectEnd();
  return { game, context, bytesRead: reader.offset };
}

export function serializeSavedGame(game, module, options = {}) {
  if (!module) throw new TypeError("A parsed module is required to serialize conditional save fields safely");
  const writer = new BinaryWriter(options);
  writeRecord(savedGameSchema, writer, game, {
    module,
    schemas: allRecordSchemas,
    encoding: options.encoding ?? "windows-1252",
    gameVersion: game.header.game_version,
    ...(Number.isSafeInteger(options.inferredFactionCount) ? { inferredFactionCount: options.inferredFactionCount } : {}),
    ...(Number.isSafeInteger(options.playerStackCount) ? { playerStackCount: options.playerStackCount } : {}),
  });
  return writer.finish();
}

export function verifySaveRoundTrip(bytes, module, options = {}) {
  const parsed = parseSavedGame(bytes, module, options);
  const serialized = serializeSavedGame(parsed.game, module, options);
  const difference = compareBytes(bytes, serialized);
  if (difference.equal) return { equal: true, parsed, serialized };
  const matches = parsed.context.fieldRanges
    .filter(({ start, end }) => difference.offset >= start && difference.offset < end)
    .sort((a, b) => (a.end - a.start) - (b.end - b.start));
  return {
    equal: false,
    parsed,
    serialized,
    difference: { ...difference, fieldPath: matches[0]?.path ?? "<unmapped>" },
  };
}

const playerStackFieldIndex = savedGameSchema.fields.findIndex(({ name }) => name === "player_party_troop_stacks");
const moduleIndependentPrefixSchema = record(savedGameSchema.fields.slice(0, playerStackFieldIndex));
export const MAX_MODULE_INDEPENDENT_PARSE_CANDIDATES = 256;

function parseModuleIndependentPrefix(bytes, options = {}) {
  const reader = new BinaryReader(bytes, options);
  const context = {
    schemas: allRecordSchemas,
    encoding: options.encoding ?? "windows-1252",
    fieldRanges: [],
    module: { settings: { dont_load_regular_troop_inventories: 1 } },
  };
  const game = readRecord(moduleIndependentPrefixSchema, reader, context);
  if (game.header.magic_number !== 0x52445257) {
    throw new Error(`Unexpected save magic 0x${(game.header.magic_number >>> 0).toString(16).toUpperCase()}`);
  }
  return { game, context, bytesRead: reader.offset };
}

/**
 * Decode a save without module files only when bounded structural candidates
 * produce one unique, byte-exact schema interpretation. References remain raw
 * indices and no semantic validation is implied by this operation.
 */
export function parseSavedGameWithoutModule(bytes, options = {}) {
  const prefix = parseModuleIndependentPrefix(bytes, options);
  const playerParty = prefix.game.parties?.items?.[0];
  if (!playerParty?.present || !Array.isArray(playerParty.stacks)) {
    return { status: "opaque", reason: "player-party-stack-count-unavailable", prefix, candidatesTried: 0 };
  }
  const playerStackCountLimit = playerParty.stacks.length;
  const candidateCount = 2 * (playerStackCountLimit + 1);
  const candidateLimit = Number.isSafeInteger(options.maxCandidates)
    ? Math.max(1, Math.min(MAX_MODULE_INDEPENDENT_PARSE_CANDIDATES, options.maxCandidates))
    : MAX_MODULE_INDEPENDENT_PARSE_CANDIDATES;
  if (candidateCount > candidateLimit) {
    return { status: "opaque", reason: "candidate-limit-exceeded", prefix, candidatesTried: 0, candidateCount };
  }

  const unique = new Map();
  let candidatesTried = 0;
  for (const troopInventorySetting of [0, 1]) {
    const module = { entities: {}, settings: { dont_load_regular_troop_inventories: troopInventorySetting } };
    for (let playerStackCount = 0; playerStackCount <= playerStackCountLimit; playerStackCount += 1) {
      candidatesTried += 1;
      try {
        const check = verifySaveRoundTrip(bytes, module, {
          ...options,
          inferredFactionCount: prefix.game.factions.length,
          playerStackCount,
        });
        if (!check.equal) continue;
        const signature = JSON.stringify({ troopInventorySetting, playerStackCount, fieldRanges: check.parsed.context.fieldRanges });
        if (!unique.has(signature)) unique.set(signature, { game: check.parsed.game, context: check.parsed.context, troopInventorySetting, playerStackCount });
        if (unique.size > 1) {
          return { status: "opaque", reason: "multiple-valid-interpretations", prefix, candidatesTried, validInterpretations: unique.size };
        }
      } catch { /* Invalid candidate framing is rejected; input bytes remain untouched. */ }
    }
  }
  if (unique.size !== 1) {
    return {
      status: "opaque",
      reason: unique.size ? "multiple-valid-interpretations" : "no-valid-interpretation",
      prefix,
      candidatesTried,
      validInterpretations: unique.size,
    };
  }
  const interpretation = unique.values().next().value;
  return {
    status: "parsed-raw",
    ...interpretation,
    prefix,
    candidatesTried,
    inferredFactionCount: prefix.game.factions.length,
  };
}
