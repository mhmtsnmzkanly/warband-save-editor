const MAX_MODULE_ENTITIES = 2_000_000;
import { parseWmmx } from "./wmmx.js";
import { createModuleDictionary } from "./module-dictionary.js";
import { analyzeModuleOpcodes, buildModuleOperationIR } from "./module-opcodes.js";
import { analyzeModuleSlots } from "./module-slot-analysis.js";
import { analyzeModuleCalls } from "./module-call-analysis.js";
import { analyzeModuleGroups } from "./module-group-analysis.js";
import { analyzeModuleReferences } from "./module-reference-analysis.js";
import { createGeneratedModuleDictionary } from "./module-dictionary-io.js";

export const REQUIRED_MODULE_FILES = Object.freeze([
  "module.ini", "factions.txt", "info_pages.txt", "item_kinds1.txt", "map_icons.txt",
  "menus.txt", "meshes.txt", "particle_systems.txt", "parties.txt", "party_templates.txt",
  "quests.txt", "scenes.txt", "strings.txt", "tableau_materials.txt", "troops.txt", "variables.txt",
]);

export const SUPPORTED_OPTIONAL_MODULE_FILES = Object.freeze([
  "scripts.txt", "simple_triggers.txt", "triggers.txt", "conversation.txt", "mission_templates.txt", "skills.txt", "sounds.txt", "presentations.txt", "scene_props.txt", "music.txt", "postfx.txt", "actions.txt", "skins.txt", "dialog_states.txt", "quick_strings.txt", "variable_uses.txt", "tag_uses.txt",
]);

const REQUIRED_TABLE_COUNT_ROW = Object.freeze({
  "factions.txt": 2, "info_pages.txt": 2, "item_kinds1.txt": 2, "map_icons.txt": 2,
  "menus.txt": 2, "meshes.txt": 1, "particle_systems.txt": 2, "parties.txt": 2,
  "party_templates.txt": 2, "quests.txt": 2, "scenes.txt": 2, "strings.txt": 2,
  "tableau_materials.txt": 1, "troops.txt": 2,
});

// Optional formats with an explicit table-level record count. Multi-section
// formats (for example sounds.txt) and line-per-record indexes are excluded.
const OPTIONAL_TABLE_COUNT_ROW = Object.freeze({
  "scripts.txt": 2, "simple_triggers.txt": 2, "triggers.txt": 2,
  "conversation.txt": 2, "mission_templates.txt": 2, "skills.txt": 1,
  "presentations.txt": 2, "scene_props.txt": 2, "music.txt": 1, "skins.txt": 2,
  "postfx.txt": 2, "actions.txt": 1, "quick_strings.txt": 1,
});

// Module tables are small text metadata compared with the models/assets often
// present beside them. Bound bytes read into browser memory before decoding.
export const MAX_MODULE_TEXT_BYTES = 64 * 1024 * 1024;

export function decodeModuleText(fileName, bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const isWmmx = String(fileName).toLowerCase().endsWith(".wmmx");
  let encoding = null;
  if (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) encoding = "utf-8";
  else if (data[0] === 0xff && data[1] === 0xfe) encoding = "utf-16le";
  else if (data[0] === 0xfe && data[1] === 0xff) encoding = "utf-16be";
  // The original module tables are read with File.OpenText (UTF-8 by default,
  // BOM-aware, and replacement fallback for invalid byte sequences).
  if (!isWmmx) return new TextDecoder(encoding ?? "utf-8").decode(data);
  if (!encoding) {
    const prefix = new TextDecoder("windows-1252").decode(data.subarray(0, 512));
    encoding = prefix.match(/<\?xml\s[^?]*\bencoding\s*=\s*["']([^"']+)["']/i)?.[1] ?? "utf-8";
  }
  return new TextDecoder(encoding, { fatal: true }).decode(data);
}

export function selectModuleFiles(files) {
  const required = new Set(REQUIRED_MODULE_FILES);
  const optional = new Set(SUPPORTED_OPTIONAL_MODULE_FILES);
  const selected = [];
  const seen = new Set();
  let totalBytes = 0;
  for (const file of files) {
    const name = String(file.name ?? "").toLowerCase();
    const isMetadata = name.endsWith(".wmmx");
    if (!required.has(name) && !optional.has(name) && !isMetadata) continue;
    const relativePath = String(file.webkitRelativePath ?? "");
    // A selected directory contributes only its root module tables. Ignore
    // nested backups and unrelated subdirectories, even when names collide.
    if (relativePath && relativePath.split("/").filter(Boolean).length > 2) continue;
    if (seen.has(name)) throw new Error(`More than one module file named '${file.name}' was selected.`);
    seen.add(name);
    if (!Number.isSafeInteger(file.size) || file.size < 0) throw new RangeError(`Invalid size reported for module file '${file.name}'.`);
    totalBytes += file.size;
    if (totalBytes > MAX_MODULE_TEXT_BYTES) {
      throw new RangeError(`Required module text files exceed the ${MAX_MODULE_TEXT_BYTES / 1024 / 1024} MiB browser memory limit. Select a smaller module folder or select its required files individually.`);
    }
    selected.push(file);
  }
  return selected;
}

// File System Access API path: resolve only the required root filenames. Do
// not enumerate even the root directory; optional WMMX metadata is selected
// separately by the user when it is needed.
export async function readModuleDirectory(directoryHandle) {
  if (!directoryHandle || typeof directoryHandle.getFileHandle !== "function") {
    throw new TypeError("A browser directory handle is required.");
  }
  const files = [];
  for (const name of [...REQUIRED_MODULE_FILES, ...SUPPORTED_OPTIONAL_MODULE_FILES]) {
    try {
      const handle = await directoryHandle.getFileHandle(name);
      files.push(await handle.getFile());
    } catch (error) {
      if (error?.name !== "NotFoundError") throw error;
    }
  }
  return files;
}

export class ModuleFormatError extends Error {
  constructor(fileName, line, message) {
    super(`${message} in ${fileName} at line ${line}`);
    this.name = "ModuleFormatError";
    this.fileName = fileName;
    this.line = line;
  }
}

function splitTextLines(text) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  // StreamReader.ReadLine() does not return a phantom line after a final newline.
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

class LineReader {
  constructor(fileName, text) {
    this.fileName = fileName;
    this.lines = splitTextLines(text);
    this.index = 0;
  }
  get line() { return this.index; }
  fail(message) { throw new ModuleFormatError(this.fileName, this.line, message); }
  readLine({ optional = false } = {}) {
    if (this.index >= this.lines.length) {
      if (optional) return null;
      this.fail("Unexpected end of file");
    }
    return this.lines[this.index++];
  }
  expected(value) {
    if (this.readLine().trim() !== value) this.fail(`Expected '${value}'`);
  }
  readFields(count, { exact = false } = {}) {
    const text = this.readLine();
    const fields = text.split(" ").filter(Boolean);
    if (exact ? fields.length !== count : fields.length < count) {
      this.fail(`Expected ${exact ? "exactly" : "at least"} ${count} fields, got ${fields.length}`);
    }
    this.lastFieldSpans = sourceTokenSpans(text, fields);
    return fields;
  }
  integer(token) {
    if (!/^-?\d+$/.test(token)) this.fail(`Expected an integer, got '${token}'`);
    const value = Number(token);
    if (!Number.isSafeInteger(value)) this.fail(`Integer is outside the safe range: '${token}'`);
    return value;
  }
  readCount() {
    const count = this.integer(this.readFields(1, { exact: true })[0]);
    if (count < 0 || count > MAX_MODULE_ENTITIES) this.fail(`Unreasonable entity count ${count}`);
    return count;
  }
  skip(count = 1) { for (let i = 0; i < count; i += 1) this.readLine(); }
}

function sourceTokenSpans(text, fields = String(text).split(" ").filter(Boolean)) {
  let cursor = 0;
  return fields.map((field) => {
    const start = text.indexOf(field, cursor);
    if (start < 0) return null;
    cursor = start + field.length;
    return { startColumn: start + 1, endColumn: cursor + 1 };
  });
}

function finishSteps(iterator) {
  let step;
  do { step = iterator.next(); } while (!step.done);
  return step.value;
}

function* countedSteps(fileName, text, header, parseRow) {
  const reader = new LineReader(fileName, text);
  if (header) reader.expected(header);
  const count = reader.readCount();
  const entities = [];
  for (let index = 0; index < count; index += 1) {
    entities.push(parseRow(reader, index));
    if ((index + 1) % 16 === 0 || index + 1 === count) yield [fileName, index + 1, count];
  }
  return entities;
}

function* parseFactions(text) {
  const fileName = "factions.txt", reader = new LineReader(fileName, text);
  reader.expected("factionsfile version 1");
  const count = reader.readCount(), factions = [];
  let row = count ? readNextNonemptyLine(reader) : null;
  if (count && !row) reader.fail("Missing first faction record");
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const tokens = tokenizeSourceLine(row.text, fileName, row.line);
    let headerStart = 0;
    if (index > 0) {
      const rankCount = moduleInteger(tokens[0]?.raw, fileName, row.line, "faction rank count");
      if (rankCount < 0 || rankCount > MAX_MODULE_ENTITIES || tokens.length < rankCount + 5) {
        throw new ModuleFormatError(fileName, row.line, `Malformed faction rank prefix (${rankCount})`);
      }
      factions[index - 1].ranks = tokens.slice(1, rankCount + 1).map(({ raw }) => raw);
      factions[index - 1].rankCountTokenSpan = { startColumn: tokens[0].column, endColumn: tokens[0].column + tokens[0].raw.length };
      factions[index - 1].ranksTokenSpans = tokens.slice(1, rankCount + 1).map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
      factions[index - 1].ranksSource = { file: fileName, line: row.line, column: tokens[0].column };
      headerStart = rankCount + 1;
    }
    if (tokens.length !== headerStart + 4) throw new ModuleFormatError(fileName, row.line, "Expected faction ID, name, flags, and color");
    const fields = tokens.slice(headerStart);
    const flags = moduleInteger(fields[2].raw, fileName, row.line, "faction flags");
    const color = moduleInteger(fields[3].raw, fileName, row.line, "faction color");
    const relation = readNextNonemptyLine(reader);
    if (!relation) reader.fail(`Missing faction ${index} relation row`);
    const relationTokens = tokenizeSourceLine(relation.text, fileName, relation.line);
    if (relationTokens.length !== count) throw new ModuleFormatError(fileName, relation.line, `Expected ${count} faction relations, got ${relationTokens.length}`);
    const rawRelations = relationTokens.map(({ raw }) => raw);
    const relationTokenSpans = relationTokens.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
    const relations = rawRelations.map((raw) => {
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new ModuleFormatError(fileName, relation.line, `Invalid faction relation '${raw}'`);
      return value;
    });
    factions.push({
      index, id: fields[0].raw, name: fields[1].raw, flags, color, relations, rawRelations,
      rawHeaderFields: fields.map(({ raw }) => raw),
      rawHeaderTokenSpans: fields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
      relationTokenSpans,
      ranks: [], source: { file: fileName, line: row.line, column: fields[0].column },
      relationSource: { file: fileName, line: relation.line, column: relationTokens[0].column },
    });
    row = index + 1 < count ? readNextNonemptyLine(reader) : null;
    if (index + 1 < count && !row) reader.fail("Unexpected end of file before next faction");
  }
  if (count) yield [fileName, count, count];
  if (count) {
    const ranksRow = readNextNonemptyLine(reader);
    if (!ranksRow) reader.fail("Missing trailing faction rank list");
    const tokens = tokenizeSourceLine(ranksRow.text, fileName, ranksRow.line);
    const rankCount = moduleInteger(tokens[0]?.raw, fileName, ranksRow.line, "faction rank count");
    if (rankCount < 0 || rankCount > MAX_MODULE_ENTITIES || tokens.length !== rankCount + 1) {
      throw new ModuleFormatError(fileName, ranksRow.line, `Malformed trailing faction rank list (${rankCount})`);
    }
    factions.at(-1).ranks = tokens.slice(1).map(({ raw }) => raw);
    factions.at(-1).rankCountTokenSpan = { startColumn: tokens[0].column, endColumn: tokens[0].column + tokens[0].raw.length };
    factions.at(-1).ranksTokenSpans = tokens.slice(1).map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
    factions.at(-1).ranksSource = { file: fileName, line: ranksRow.line, column: tokens[0].column };
  }
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after factions");
  return factions;
}

function* parseMapIcons(text) {
  const fileName = "map_icons.txt", reader = new LineReader(fileName, text);
  reader.expected("map_icons_file version 1");
  const count = reader.readCount(), icons = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const header = readNextNonemptyLine(reader);
    if (!header) reader.fail("Unexpected end of file while reading map icon");
    const fields = tokenizeSourceLine(header.text, fileName, header.line);
    if (fields.length !== 9) throw new ModuleFormatError(fileName, header.line, `Expected 9 map icon header fields, got ${fields.length}`);
    const rawFieldTokenSpans = fields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
    const triggerCount = moduleInteger(fields[8].raw, fileName, header.line, "map icon trigger count");
    if (triggerCount < 0 || triggerCount > 100_000) reader.fail(`Unreasonable map icon trigger count ${triggerCount}`);
    const triggers = [];
    for (let triggerIndex = 0; triggerIndex < triggerCount; triggerIndex += 1) {
      const triggerLine = reader.line + 1;
      const row = parseNumericOperationLine(reader.readLine(), fileName, triggerLine, 1, 1);
      const interval = Number(row.prefix[0]);
      if (!Number.isFinite(interval)) reader.fail(`Invalid map icon trigger interval '${row.prefix[0]}'`);
      const intervalColumn = row.prefixSource[0].column;
      triggers.push({ index: triggerIndex, interval, rawInterval: row.prefix[0], intervalTokenSpan: { startColumn: intervalColumn, endColumn: intervalColumn + row.prefix[0].length }, operationBlockCountSource: row.blockCountSources[0], operations: row.blocks[0], source: { file: fileName, line: triggerLine } });
    }
    icons.push({
      index, id: fields[0].raw, rawFields: fields.map(({ raw }) => raw), rawFieldTokenSpans, triggerCount, triggers,
      source: { file: fileName, line: header.line, column: fields[0].column },
    });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after map icons");
  return icons;
}

function* parsePartyTemplates(text) {
  const fileName = "party_templates.txt", reader = new LineReader(fileName, text);
  reader.expected("partytemplatesfile version 1");
  const count = reader.readCount(), templates = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const line = reader.line + 1;
    const fields = tokenizeSourceLine(reader.readLine(), fileName, line);
    if (fields.length < 8) reader.fail(`Truncated party-template row: got ${fields.length} fields`);
    const members = [];
    let cursor = 6;
    for (let memberIndex = 0; memberIndex < 6; memberIndex += 1) {
      const memberStart = cursor;
      const troop = fields[cursor++];
      if (!troop) reader.fail(`Missing party-template member ${memberIndex}`);
      moduleInteger(troop.raw, fileName, line, "party-template troop index");
      if (troop.raw === "-1") {
        members.push({ index: memberIndex, rawFields: [troop.raw], tokenSpans: [{ startColumn: troop.column, endColumn: troop.column + troop.raw.length }] });
        continue;
      }
      const memberFields = [troop.raw];
      for (let field = 0; field < 3; field += 1) {
        const token = fields[cursor++];
        if (!token) reader.fail(`Truncated party-template member ${memberIndex}`);
        moduleInteger(token.raw, fileName, line, "party-template member field");
        memberFields.push(token.raw);
      }
      members.push({
        index: memberIndex, rawFields: memberFields,
        tokenSpans: fields.slice(memberStart, cursor).map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
      });
    }
    if (cursor !== fields.length) reader.fail(`Unexpected extra party-template fields: expected ${cursor}, got ${fields.length}`);
    templates.push({
      index, id: fields[0].raw, name: fields[1].raw,
      rawFields: fields.slice(2, 6).map(({ raw }) => raw), members,
      idTokenSpan: { startColumn: fields[0].column, endColumn: fields[0].column + fields[0].raw.length },
      nameTokenSpan: { startColumn: fields[1].column, endColumn: fields[1].column + fields[1].raw.length },
      rawFieldTokenSpans: fields.slice(2, 6).map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
      source: { file: fileName, line, column: fields[0].column },
    });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after party templates");
  return templates;
}

function parseQuests(text) {
  return countedSteps("quests.txt", text, "questsfile version 1", (reader, index) => {
    const sourceLine = reader.line + 1;
    const fields = reader.readFields(4, { exact: true });
    const rawFieldTokenSpans = reader.lastFieldSpans;
    return {
      index, id: fields[0], title: fields[1],
      flags: moduleInteger(fields[2], "quests.txt", sourceLine, "quest flags"),
      description: fields[3], rawFields: fields, rawFieldTokenSpans, source: { file: "quests.txt", line: sourceLine },
    };
  });
}

function* parseSkins(text) {
  const fileName = "skins.txt", reader = new LineReader(fileName, text);
  reader.expected("skins_file version 1");
  const count = reader.readCount(), skins = [];
  const readCountedRow = (label, widthForCount, recordLines) => {
    const sourceLine = reader.line + 1;
    const fields = reader.readFields(1);
    recordLines.push({ line: sourceLine, text: reader.lines[sourceLine - 1] });
    const itemCount = moduleInteger(fields[0], fileName, sourceLine, `${label} count`);
    if (itemCount < 0 || itemCount > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable ${label} count ${itemCount}`);
    const rowLine = reader.line + 1;
    const row = reader.readLine();
    recordLines.push({ line: rowLine, text: row });
    const tokens = row.trim() ? row.trim().split(/\s+/) : [];
    const expected = widthForCount(itemCount, tokens, rowLine);
    if (tokens.length !== expected) throw new ModuleFormatError(fileName, rowLine, `Expected ${expected} ${label} fields, got ${tokens.length}`);
    return { count: itemCount, values: tokens, sourceLine, rowLine };
  };
  const readInlineCountedRow = (label, widthForCount, readRecordLine) => {
    const row = readRecordLine();
    const rowLine = row.line;
    const itemCount = moduleInteger(row.tokens[0]?.raw, fileName, rowLine, `${label} count`);
    if (itemCount < 0 || itemCount > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable ${label} count ${itemCount}`);
    const expected = widthForCount(itemCount, row.tokens.slice(1), rowLine);
    if (row.tokens.length !== expected + 1) throw new ModuleFormatError(fileName, rowLine, `Expected ${expected + 1} ${label} fields, got ${row.tokens.length}`);
    return { count: itemCount, values: row.tokens.slice(1).map(({ raw }) => raw), rowLine };
  };
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    while (reader.lines[reader.index]?.trim() === "") reader.readLine();
    const recordStartIndex = reader.index;
    const recordLines = [];
    const readRecordLine = () => {
      const line = reader.line + 1;
      const text = reader.readLine();
      recordLines.push({ line, text });
      return { line, text, tokens: tokenizeSourceLine(text, fileName, line) };
    };
    const header = readRecordLine();
    if (header.tokens.length !== 2) reader.fail("Expected skin name and flags");
    const body = readRecordLine();
    if (body.tokens.length !== 3) reader.fail("Expected skin body, calf and hand meshes");
    const face = readRecordLine();
    if (face.tokens.length < 2) reader.fail("Truncated skin face-key row");
    const faceKeyCount = moduleInteger(face.tokens[1].raw, fileName, face.line, "face-key count");
    if (faceKeyCount < 0 || faceKeyCount > MAX_MODULE_ENTITIES || face.tokens.length !== 2 + faceKeyCount * 6) reader.fail("Invalid skin face-key framing");
    const hairMeshes = readCountedRow("hair mesh", (n) => n, recordLines);
    const beardCountLine = reader.line + 1;
    const beardCount = reader.readCount();
    recordLines.push({ line: beardCountLine, text: reader.lines[beardCountLine - 1] });
    const beardMeshes = [];
    for (let beard = 0; beard < beardCount; beard += 1) {
      const row = readRecordLine();
      if (row.tokens.length !== 1) reader.fail("Expected one beard mesh token");
      beardMeshes.push(row.tokens[0].raw);
    }
    if (reader.lines[reader.index]?.trim() === "") reader.readLine();
    const hairTextures = readInlineCountedRow("hair texture", (n) => n, readRecordLine);
    const beardTextures = readInlineCountedRow("beard texture", (n) => n, readRecordLine);
    const faceTextureEntries = [];
    const faceTextures = readInlineCountedRow("face texture", (n, faceTexturesFields, faceTexturesLine) => {
      let cursor = 0;
      for (let i = 0; i < n; i += 1) {
        if (cursor + 4 > faceTexturesFields.length) throw new ModuleFormatError(fileName, faceTexturesLine, "Truncated face texture entry");
        const entryStart = cursor;
        const hairCount = moduleInteger(faceTexturesFields[cursor + 2]?.raw, fileName, faceTexturesLine, "face texture hair material count");
        const colorCount = moduleInteger(faceTexturesFields[cursor + 3]?.raw, fileName, faceTexturesLine, "face texture hair color count");
        if (hairCount < 0 || colorCount < 0) throw new ModuleFormatError(fileName, faceTexturesLine, "Negative face texture nested count");
        cursor += 4 + hairCount + colorCount;
        if (cursor > faceTexturesFields.length) throw new ModuleFormatError(fileName, faceTexturesLine, "Truncated face texture nested materials");
        const tokens = faceTexturesFields.slice(entryStart, cursor);
        faceTextureEntries.push({
          index: i, rawFields: tokens.map(({ raw }) => raw),
          tokenSpans: tokens.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
          source: { file: fileName, line: faceTexturesLine },
        });
      }
      return cursor;
    }, readRecordLine);
    const voices = readInlineCountedRow("voice", (n) => n * 2, readRecordLine);
    const skeleton = readRecordLine();
    if (skeleton.tokens.length !== 2) reader.fail("Expected skin skeleton and scale");
    const blood = readRecordLine();
    if (blood.tokens.length !== 2) reader.fail("Expected two skin blood particle indices");
    const constraintCountLine = reader.line + 1;
    const constraintCount = reader.readCount();
    recordLines.push({ line: constraintCountLine, text: reader.lines[constraintCountLine - 1] });
    const constraints = [];
    for (let constraint = 0; constraint < constraintCount; constraint += 1) {
      if (reader.lines[reader.index]?.trim() === "") reader.readLine();
      const row = readRecordLine();
      if (row.tokens.length < 3) reader.fail("Truncated skin constraint");
      const pairCount = moduleInteger(row.tokens[2].raw, fileName, row.line, "skin constraint pair count");
      if (pairCount < 0 || row.tokens.length !== 3 + pairCount * 2) reader.fail("Invalid skin constraint framing");
      constraints.push(row.tokens.map(({ raw }) => raw));
    }
    skins.push({
      index, id: header.tokens[0].raw, flags: header.tokens[1].raw,
      rawLines: reader.lines.slice(recordStartIndex, reader.index), sourceLines: reader.lines.slice(recordStartIndex, reader.index).map((_, offset) => recordStartIndex + offset + 1),
      faceKeyCount, hairMeshCount: hairMeshes.count, beardMeshCount: beardCount,
      hairTextureCount: hairTextures.count, beardTextureCount: beardTextures.count,
      faceTextureCount: faceTextures.count, faceTextureEntries, voiceCount: voices.count,
      constraintCount, rawConstraints: constraints, source: { file: fileName, line: header.line },
      tokenSpansByLine: recordLines.map(({ line, text }) => ({ line, tokenSpans: tokenizeSourceLine(text, fileName, line).map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })) })),
      beardCountSource: { file: fileName, line: beardCountLine },
    });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after skins");
  return skins;
}

function* parseParticleSystems(text) {
  const fileName = "particle_systems.txt", reader = new LineReader(fileName, text);
  reader.expected("particle_systemsfile version 1");
  const count = reader.readCount(), systems = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const headerLine = reader.line + 1;
    const header = tokenizeSourceLine(reader.readLine(), fileName, headerLine);
    if (header.length !== 9) throw new ModuleFormatError(fileName, headerLine, `Expected 9 particle-system header fields, got ${header.length}`);
    const flags = moduleInteger(header[1].raw, fileName, headerLine, "particle-system flags");
    const particleCount = moduleInteger(header[3].raw, fileName, headerLine, "particle count");
    const rawCurves = [];
    const curveTokenSpans = [];
    const curveSources = [];
    for (let curve = 0; curve < 5; curve += 1) {
      const line = reader.line + 1;
      const fields = reader.readFields(4, { exact: true });
      fields.forEach((raw) => { if (!Number.isFinite(Number(raw))) reader.fail(`Invalid particle curve value '${raw}'`); });
      rawCurves.push(fields);
      curveTokenSpans.push(reader.lastFieldSpans);
      curveSources.push({ file: fileName, line });
    }
    const emissionLine = reader.line + 1;
    const emission = reader.readFields(7, { exact: true });
    const emissionTokenSpans = reader.lastFieldSpans;
    emission.forEach((raw) => { if (!Number.isFinite(Number(raw))) reader.fail(`Invalid particle emission value '${raw}'`); });
    const angularLine = reader.line + 1;
    const angular = reader.readFields(2, { exact: true });
    const angularTokenSpans = reader.lastFieldSpans;
    angular.forEach((raw) => { if (!Number.isFinite(Number(raw))) reader.fail(`Invalid particle angular value '${raw}'`); });
    systems.push({
      index, id: header[0].raw, flags, mesh: header[2].raw, particleCount,
      rawHeader: header.map(({ raw }) => raw), rawHeaderTokenSpans: header.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
      rawCurves, curveTokenSpans, rawEmission: emission, emissionTokenSpans, rawAngular: angular, angularTokenSpans,
      source: { file: fileName, line: headerLine }, curveSources,
      emissionSource: { file: fileName, line: emissionLine }, angularSource: { file: fileName, line: angularLine },
    });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after particle systems");
  return systems;
}

function* parseScenes(text) {
  const fileName = "scenes.txt", reader = new LineReader(fileName, text);
  reader.expected("scenesfile version 1");
  const count = reader.readCount(), scenes = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const headerLine = reader.line + 1;
    const header = tokenizeSourceLine(reader.readLine(), fileName, headerLine);
    if (header.length !== 11) throw new ModuleFormatError(fileName, headerLine, `Expected 11 scene header fields, got ${header.length}`);
    const listLine = reader.line + 1;
    const passageFields = reader.readFields(1);
    const passageTokenSpans = reader.lastFieldSpans.slice(1);
    const passageCountTokenSpan = reader.lastFieldSpans[0];
    const passageCount = moduleInteger(passageFields[0], fileName, listLine, "scene passage count");
    if (passageCount < 0 || passageCount > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable scene passage count ${passageCount}`);
    if (passageFields.length !== passageCount + 1) reader.fail(`Expected ${passageCount} scene passages, got ${passageFields.length - 1}`);
    const passages = passageFields.slice(1);
    passages.forEach((raw) => moduleInteger(raw, fileName, listLine, "scene passage index"));

    const chestLine = reader.line + 1;
    const chestFields = reader.readFields(1);
    const chestTokenSpans = reader.lastFieldSpans.slice(1);
    const chestCountTokenSpan = reader.lastFieldSpans[0];
    const chestCount = moduleInteger(chestFields[0], fileName, chestLine, "scene chest troop count");
    if (chestCount < 0 || chestCount > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable scene chest troop count ${chestCount}`);
    if (chestFields.length !== chestCount + 1) reader.fail(`Expected ${chestCount} scene chest troops, got ${chestFields.length - 1}`);
    const chestTroops = chestFields.slice(1);
    chestTroops.forEach((raw) => moduleInteger(raw, fileName, chestLine, "scene chest troop index"));

    const terrainLine = reader.line + 1;
    const outerTerrain = reader.readFields(1, { exact: true })[0];
    const outerTerrainTokenSpan = reader.lastFieldSpans[0];
    scenes.push({
      index, id: header[0].raw, displayName: header[1].raw,
      rawHeader: header.map(({ raw }) => raw),
      rawHeaderTokenSpans: header.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
      passages, passageTokenSpans, passageCountTokenSpan, chestTroops, chestTokenSpans, chestCountTokenSpan, outerTerrain, outerTerrainTokenSpan,
      source: { file: fileName, line: headerLine, column: header[0].column },
      passageSource: { file: fileName, line: listLine },
      chestSource: { file: fileName, line: chestLine },
      outerTerrainSource: { file: fileName, line: terrainLine },
    });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after scenes");
  return scenes;
}

export function parseModuleIni(text) {
  const settings = Object.create(null);
  splitTextLines(text).forEach((raw, lineIndex) => {
    const body = raw.split("#", 1)[0].trim();
    if (!body) return;
    const equals = body.indexOf("=");
    if (equals < 0) throw new ModuleFormatError("module.ini", lineIndex + 1, "Expected '=' between setting name and value");
    const key = body.slice(0, equals).trim();
    const value = body.slice(equals + 1).trim();
    if (!key) throw new ModuleFormatError("module.ini", lineIndex + 1, "Setting name is empty");
    settings[key] = value;
  });
  return settings;
}

const troopSteps = text => countedSteps("troops.txt", text, "troopsfile version 2", (r, i) => {
    if (i !== 0) r.expected("");
    const headerLine = r.line + 1;
    const f = r.readFields(5);
    const rawHeaderTokenSpans = r.lastFieldSpans;
    const flags = r.integer(f[4]);
    const payloadRows = [];
    const sourceLines = [headerLine];
    for (let row = 0; row < 5; row += 1) {
      sourceLines.push(r.line + 1);
      const payloadRow = r.readLine();
      payloadRows.push(payloadRow);
    }
    const payloadTokenSpans = payloadRows.map((row) => [...row.matchAll(/\S+/g)].map(({ index: column, 0: raw }) => ({ startColumn: column + 1, endColumn: column + raw.length + 1 })));
    const payloadTokenColumns = payloadTokenSpans.map((spans) => spans.map(({ startColumn }) => startColumn));
    // process_troops.py writes tuple field troop[6] (the source faction) as
    // token 7 in the first line. Older/partial compiled tables can omit it;
    // keep that absence explicit instead of inventing a faction.
    const staticFactionIndex = f.length > 7 ? r.integer(f[7]) : null;
    return {
      index: i, id: f[0], name: f[1], namePlural: f[2], flags, staticFactionIndex,
      rawHeaderFields: f, rawHeaderTokenSpans, rawPayloadRows: payloadRows, payloadTokenColumns, payloadTokenSpans,
      source: { file: "troops.txt", line: headerLine },
      payloadSources: sourceLines.slice(1).map((line) => ({ file: "troops.txt", line })),
    };
  });

const parsers = {
  "factions.txt": parseFactions,
  "info_pages.txt": (text) => countedSteps("info_pages.txt", text, "infopagesfile version 1", (reader, index) => {
    const sourceLine = reader.line + 1;
    const fields = reader.readFields(3, { exact: true });
    const rawFieldTokenSpans = reader.lastFieldSpans;
    return { index, id: fields[0], title: fields[1], text: fields[2], rawFields: fields, rawFieldTokenSpans, source: { file: "info_pages.txt", line: sourceLine } };
  }),
  "item_kinds1.txt": (text) => countedSteps("item_kinds1.txt", text, "itemsfile version 3", (r, i) => {
    // In itemsfile v3, the complete static definition is on the first row;
    // faction stock and simple-trigger records follow on subsequent lines.
    const sourceLine = r.line + 1;
    const fields = r.readFields(21);
    const rawHeaderTokenSpans = r.lastFieldSpans;
    const [id, name, plural] = fields;
    const integer = (position, label) => {
      const token = fields[position];
      if (!/^-?\d+$/.test(token ?? "")) r.fail(`Expected ${label} integer, got '${token ?? "<missing>"}'`);
      const value = Number(token);
      if (!Number.isSafeInteger(value)) r.fail(`${label} is outside the safe integer range`);
      return value;
    };
    const bigint = (position, label) => {
      const token = fields[position];
      if (!/^-?\d+$/.test(token ?? "")) r.fail(`Expected ${label} integer, got '${token ?? "<missing>"}'`);
      return BigInt(token);
    };
    const variationCount = integer(3, "mesh variation count");
    if (variationCount < 0 || variationCount > 4096) r.fail(`Unreasonable item mesh variation count ${variationCount}`);
    const expectedLength = 21 + variationCount * 2;
    if (fields.length !== expectedLength) r.fail(`Expected ${expectedLength} item definition fields, got ${fields.length}`);
    const variations = [];
    for (let variation = 0; variation < variationCount; variation += 1) {
      const offset = 4 + variation * 2;
      variations.push({
        mesh: fields[offset], modifierMask: BigInt(fields[offset + 1]),
        meshTokenSpan: rawHeaderTokenSpans[offset], modifierMaskTokenSpan: rawHeaderTokenSpans[offset + 1],
      });
    }
    const offset = 4 + variationCount * 2;
    const item = {
      index: i, id, name, plural, meshVariations: variations,
      flags: BigInt(fields[offset]), capabilities: BigInt(fields[offset + 1]), value: integer(offset + 2, "value"),
      allowedModifierMask: BigInt(fields[offset + 3]), weight: Number(fields[offset + 4]),
      abundance: integer(offset + 5, "abundance"), headArmor: integer(offset + 6, "head armor"),
      bodyArmor: integer(offset + 7, "body armor"), legArmor: integer(offset + 8, "leg armor"),
      difficulty: integer(offset + 9, "difficulty"), hitPoints: integer(offset + 10, "hit points"),
      speedRating: integer(offset + 11, "speed rating"), missileSpeed: integer(offset + 12, "missile speed"),
      weaponLength: integer(offset + 13, "weapon length"), maxAmmo: integer(offset + 14, "max ammo"),
      thrustDamage: integer(offset + 15, "thrust damage"), swingDamage: integer(offset + 16, "swing damage"),
    };
    if (!Number.isFinite(item.weight)) r.fail("Item weight is not a finite number");
    const factionCountLine = r.line + 1;
    const factionCount = r.integer(r.readFields(1, { exact: true })[0]);
    const factionCountTokenSpan = r.lastFieldSpans[0];
    if (factionCount < 0 || factionCount > MAX_MODULE_ENTITIES) r.fail(`Unreasonable item faction count ${factionCount}`);
    const factionRowLine = factionCount ? r.line + 1 : null;
    const factionTokens = factionCount ? r.readFields(factionCount) : [];
    const merchandiseFactionTokenSpans = factionCount ? r.lastFieldSpans : [];
    const merchandiseFactions = factionTokens.map((token) => {
      if (!/^-?\d+$/.test(token)) r.fail(`Expected faction index, got '${token}'`);
      return Number(token);
    });
    item.merchandiseFactions = merchandiseFactions;
    item.merchandiseFactionTokenSpans = merchandiseFactionTokenSpans;
    item.merchandiseFactionCount = factionCount;
    item.merchandiseFactionCountSource = { file: "item_kinds1.txt", line: factionCountLine, tokenSpan: factionCountTokenSpan };
    item.rawHeaderFields = fields;
    item.rawHeaderTokenSpans = rawHeaderTokenSpans;
    item.source = { file: "item_kinds1.txt", line: sourceLine };
    item.merchandiseFactionsSource = factionCount ? { file: "item_kinds1.txt", line: factionRowLine, countLine: factionCountLine } : null;
    const triggerCountLine = r.line + 1;
    const triggerCount = r.integer(r.readFields(1, { exact: true })[0]);
    const triggerCountTokenSpan = r.lastFieldSpans[0];
    if (triggerCount < 0 || triggerCount > 100_000) r.fail(`Unreasonable item trigger count ${triggerCount}`);
    item.triggerCount = triggerCount;
    item.triggerCountSource = { file: "item_kinds1.txt", line: triggerCountLine, tokenSpan: triggerCountTokenSpan };
    item.rawTriggers = [];
    item.triggerSources = [];
    item.rawTriggerTokenSpans = [];
    for (let trigger = 0; trigger < triggerCount; trigger += 1) {
      const triggerLine = r.line + 1;
      const rawTrigger = r.readLine();
      item.triggerSources.push({ file: "item_kinds1.txt", line: triggerLine });
      item.rawTriggers.push(rawTrigger);
      item.rawTriggerTokenSpans.push(tokenizeSourceLine(rawTrigger, "item_kinds1.txt", triggerLine).map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })));
    }
    r.expected("");
    return item;
  }),
  "map_icons.txt": parseMapIcons,
  "menus.txt": function* (text) {
    const fileName = "menus.txt", reader = new LineReader(fileName, text);
    reader.expected("menusfile version 1");
    const count = reader.readCount(), menus = [];
    for (let index = 0; index < count; index += 1) {
      if (index && index % 16 === 0) yield [fileName, index, count];
      const sourceLine = reader.line + 1;
      const headerText = reader.readLine();
      const header = tokenizeSourceLine(headerText, fileName, sourceLine);
      if (header.length < 6) reader.fail("Truncated menu header");
      const conditions = parseOperationBlock(header, 4, fileName, sourceLine, "menu condition");
      const itemCount = moduleInteger(header[conditions.next]?.raw, fileName, sourceLine, "menu item count");
      if (itemCount < 0 || itemCount > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable menu item count ${itemCount}`);
      if (conditions.next + 1 !== header.length) reader.fail("Unexpected fields after menu item count");
      const itemSourceLine = reader.line + 1;
      const itemText = reader.readLine();
      const itemTokens = tokenizeSourceLine(itemText, fileName, itemSourceLine);
      const items = [];
      let cursor = 0;
      for (let itemIndex = 0; itemIndex < itemCount; itemIndex += 1) {
        const id = itemTokens[cursor++];
        if (!id) reader.fail(`Missing menu item ${itemIndex} identity`);
        const itemConditions = parseOperationBlock(itemTokens, cursor, fileName, itemSourceLine, `menu item ${itemIndex} condition`);
        cursor = itemConditions.next;
        const textToken = itemTokens[cursor++];
        if (!textToken) reader.fail(`Missing menu item ${itemIndex} text`);
        const consequences = parseOperationBlock(itemTokens, cursor, fileName, itemSourceLine, `menu item ${itemIndex} consequence`);
        cursor = consequences.next;
        const door = itemTokens[cursor++];
        if (!door) reader.fail(`Missing menu item ${itemIndex} door token`);
        items.push({
          id: id.raw, idTokenSpan: { startColumn: id.column, endColumn: id.column + id.raw.length },
          rawText: textToken.raw, textTokenSpan: { startColumn: textToken.column, endColumn: textToken.column + textToken.raw.length },
          rawDoor: door.raw, doorTokenSpan: { startColumn: door.column, endColumn: door.column + door.raw.length },
          conditions: itemConditions.operations, consequences: consequences.operations,
          source: { file: fileName, line: itemSourceLine, column: id.column },
        });
      }
      if (cursor !== itemTokens.length) reader.fail(`Unexpected ${itemTokens.length - cursor} trailing menu item fields`);
      menus.push({
        index, id: header[0].raw, idTokenSpan: { startColumn: header[0].column, endColumn: header[0].column + header[0].raw.length },
        rawHeaderFields: header.map(({ raw }) => raw), rawHeaderTokenSpans: header.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
        flags: header[1].raw, rawText: header[2].raw, rawMesh: header[3].raw,
        conditions: conditions.operations, items, source: { file: fileName, line: sourceLine },
        itemSource: { file: fileName, line: itemSourceLine },
      });
    }
    if (count) yield [fileName, count, count];
    return menus;
  },
  "meshes.txt": (text) => countedSteps("meshes.txt", text, null, (reader, index) => {
    const sourceLine = reader.line + 1;
    const fields = reader.readFields(12, { exact: true });
    const rawFieldTokenSpans = reader.lastFieldSpans;
    const flags = moduleInteger(fields[1], "meshes.txt", sourceLine, "mesh flags");
    const rawParameters = fields.slice(3);
    const parameters = rawParameters.map((raw) => {
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new ModuleFormatError("meshes.txt", sourceLine, `Invalid mesh parameter '${raw}'`);
      return value;
    });
    return { index, id: fields[0], flags, mesh: fields[2], parameters, rawParameters, parameterTokenSpans: rawFieldTokenSpans.slice(3), rawFieldTokenSpans, source: { file: "meshes.txt", line: sourceLine } };
  }),
  "particle_systems.txt": parseParticleSystems,
  "parties.txt": function* (text) {
    const reader = new LineReader("parties.txt", text);
    reader.expected("partiesfile version 1");
    const counts = reader.readFields(2, { exact: true });
    const count = reader.integer(counts[0]);
    if (count < 0 || count > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable entity count ${count}`);
    const entities = [];
    for (let i = 0; i < count; i += 1) {
      if (i && i % 16 === 0) yield ["parties.txt", i, count];
      const recordLine = reader.line + 1;
      const fields = tokenizeSourceLine(reader.readLine(), "parties.txt", recordLine);
      if (fields.length < 22) reader.fail(`Truncated party record: expected at least 22 fields, got ${fields.length}`);
      // process_parties.py emits 21 fixed fields before member_count, then
      // four tokens per member, followed by a separate bearing line.
      const memberCount = reader.integer(fields[21].raw);
      if (memberCount < 0 || memberCount > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable party member count ${memberCount}`);
      const expectedFields = 22 + memberCount * 4;
      if (fields.length !== expectedFields) reader.fail(`Expected ${expectedFields} party fields, got ${fields.length}`);
      const bearingLine = reader.line + 1;
      const bearingFields = reader.readFields(1, { exact: true });
      const bearing = Number(bearingFields[0]);
      if (!Number.isFinite(bearing)) reader.fail(`Invalid party bearing '${bearingFields[0]}'`);
      entities.push({
        index: i, id: fields[3].raw, name: fields[4].raw,
        rawFields: fields.map(({ raw }) => raw), memberCount,
        // The processor emits 21 fixed fields, then a count and four raw
        // tokens per member. Keep the tuple framing explicit without assigning
        // meanings to those member fields.
        memberCountFieldIndex: 21, memberFieldStartIndex: 22, memberFieldWidth: 4,
        rawFieldTokenSpans: fields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
        bearing, rawBearing: bearingFields[0], bearingTokenSpan: reader.lastFieldSpans[0],
        source: { file: "parties.txt", line: recordLine, column: fields[0].column },
        bearingSource: { file: "parties.txt", line: bearingLine, column: 1 },
      });
    }
    if (count) yield ["parties.txt", count, count];
    return entities;
  },
  "party_templates.txt": parsePartyTemplates,
  "quests.txt": parseQuests,
  "scenes.txt": parseScenes,
  "strings.txt": (text) => countedSteps("strings.txt", text, "stringsfile version 1", (r, i) => {
    const sourceLine = r.line + 1;
    const fields = r.readFields(2);
    const rawFieldTokenSpans = r.lastFieldSpans;
    return { index: i, id: fields[0], text: fields.slice(1).join(" "), rawFields: fields, rawFieldTokenSpans, source: { file: "strings.txt", line: sourceLine } };
  }),
  "tableau_materials.txt": function* (text) {
    const fileName = "tableau_materials.txt", reader = new LineReader(fileName, text);
    const count = reader.readCount(), records = [];
    for (let index = 0; index < count; index += 1) {
      if (index && index % 16 === 0) yield [fileName, index, count];
      const sourceLine = reader.line + 1;
      const tokens = tokenizeSourceLine(reader.readLine(), fileName, sourceLine);
      if (tokens.length < 10) reader.fail("Truncated tableau material record");
      const operations = parseOperationBlock(tokens, 9, fileName, sourceLine, "tableau operation block");
      if (operations.next !== tokens.length) reader.fail("Unexpected fields after tableau operation block");
      records.push({
        index, id: tokens[0].raw, rawHeaderFields: tokens.slice(0, 9).map(({ raw }) => raw),
        rawHeaderTokenSpans: tokens.slice(0, 9).map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
        operations: operations.operations, source: { file: fileName, line: sourceLine },
      });
    }
    if (count) yield [fileName, count, count];
    return records;
  },
  "troops.txt": troopSteps,
  "skills.txt": (text) => countedSteps("skills.txt", text, null, (r, i) => {
    const sourceLine = r.line + 1;
    const fields = r.readFields(5, { exact: true });
    const rawFieldTokenSpans = r.lastFieldSpans;
    return {
      index: i, id: fields[0], name: fields[1],
      attribute: moduleInteger(fields[2], "skills.txt", sourceLine, "skill attribute"),
      maxLevel: moduleInteger(fields[3], "skills.txt", sourceLine, "skill maximum level"),
      description: fields[4], rawFields: fields, rawFieldTokenSpans, source: { file: "skills.txt", line: sourceLine },
    };
  }),
  "sounds.txt": (text) => {
    const reader = new LineReader("sounds.txt", text);
    reader.expected("soundsfile version 3");
    const sampleCountLine = reader.line + 1;
    const sampleCount = reader.readCount();
    const sampleCountToken = tokenizeSourceLine(reader.lines[sampleCountLine - 1], "sounds.txt", sampleCountLine)[0];
    const samples = [];
    for (let index = 0; index < sampleCount; index += 1) {
      const sourceLine = reader.line + 1;
      const fields = reader.readFields(2, { exact: true });
      const rawFieldTokenSpans = reader.lastFieldSpans;
      samples.push({ index, file: fields[0], flags: moduleInteger(fields[1], "sounds.txt", sourceLine, "sample flags"), rawFields: fields, rawFieldTokenSpans, source: { file: "sounds.txt", line: sourceLine } });
    }
    const soundCountLine = reader.line + 1;
    const soundCount = reader.readCount();
    const soundCountToken = tokenizeSourceLine(reader.lines[soundCountLine - 1], "sounds.txt", soundCountLine)[0];
    const sounds = [];
    for (let index = 0; index < soundCount; index += 1) {
      const sourceLine = reader.line + 1;
      const fields = reader.readFields(3);
      const rawFieldTokenSpans = reader.lastFieldSpans;
      const flags = moduleInteger(fields[1], "sounds.txt", sourceLine, "sound flags");
      const count = moduleInteger(fields[2], "sounds.txt", sourceLine, "sound sample count");
      if (count < 0 || count > MAX_MODULE_ENTITIES) reader.fail(`Unreasonable sound sample count ${count}`);
      if (fields.length !== 3 + count * 2) reader.fail(`Expected ${3 + count * 2} sound fields, got ${fields.length}`);
      const variants = [];
      for (let variant = 0; variant < count; variant += 1) {
        variants.push({
          sampleIndex: moduleInteger(fields[3 + variant * 2], "sounds.txt", sourceLine, "sound sample index"),
          weight: moduleInteger(fields[4 + variant * 2], "sounds.txt", sourceLine, "sound sample weight"),
          rawFields: fields.slice(3 + variant * 2, 5 + variant * 2),
          tokenSpans: rawFieldTokenSpans.slice(3 + variant * 2, 5 + variant * 2),
        });
      }
      sounds.push({ index, id: fields[0], flags, variants, rawFields: fields, rawFieldTokenSpans, source: { file: "sounds.txt", line: sourceLine } });
    }
    if (reader.readLine({ optional: true }) !== null) reader.fail("Unexpected trailing data after sounds");
    return {
      samples, sounds,
      countSources: {
        samples: { file: "sounds.txt", line: sampleCountLine, tokenSpan: { startColumn: sampleCountToken.column, endColumn: sampleCountToken.column + sampleCountToken.raw.length } },
        sounds: { file: "sounds.txt", line: soundCountLine, tokenSpan: { startColumn: soundCountToken.column, endColumn: soundCountToken.column + soundCountToken.raw.length } },
      },
    };
  },
};

function moduleInteger(token, fileName, line, label) {
  if (!/^-?\d+$/.test(token ?? "")) throw new ModuleFormatError(fileName, line, `Expected ${label} integer, got '${token ?? "<missing>"}'`);
  const value = Number(token);
  if (!Number.isSafeInteger(value)) throw new ModuleFormatError(fileName, line, `${label} is outside the safe integer range`);
  return value;
}

function tokenizeSourceLine(text, fileName, line) {
  const tokens = [];
  const pattern = /\S+/g;
  for (let match; (match = pattern.exec(text));) tokens.push({ raw: match[0], column: match.index + 1 });
  return tokens.map((token) => ({ ...token, file: fileName, line }));
}

function parseOperationBlock(tokens, start, fileName, line, label) {
  const countToken = tokens[start];
  const operationCount = moduleInteger(countToken?.raw, fileName, line, `${label} operation count`);
  if (operationCount < 0 || operationCount > 1_000_000) throw new ModuleFormatError(fileName, line, `Unreasonable ${label} operation count ${operationCount}`);
  let cursor = start + 1;
  const operations = [];
  for (let operationIndex = 0; operationIndex < operationCount; operationIndex += 1) {
    const opcode = tokens[cursor];
    const operandCountToken = tokens[cursor + 1];
    const opcodeValue = moduleInteger(opcode?.raw, fileName, line, `${label} opcode`);
    const operandCount = moduleInteger(operandCountToken?.raw, fileName, line, `${label} operand count`);
    if (operandCount < 0 || operandCount > 1024) throw new ModuleFormatError(fileName, line, `Unreasonable operand count ${operandCount}`);
    const operandStart = cursor + 2;
    if (operandStart + operandCount > tokens.length) throw new ModuleFormatError(fileName, line, `Truncated ${label} operation ${operationIndex}`);
    const operands = tokens.slice(operandStart, operandStart + operandCount);
    for (const operand of operands) {
      if (!/^-?\d+$/.test(operand.raw)) throw new ModuleFormatError(fileName, line, `Expected ${label} integer operand, got '${operand.raw}'`);
      try { BigInt(operand.raw); } catch { throw new ModuleFormatError(fileName, line, `Invalid ${label} integer operand '${operand.raw}'`); }
    }
    operations.push({
      index: operationIndex,
      opcode: opcodeValue,
      rawOpcode: opcode.raw,
      operandCount,
      operands: operands.map((operand) => operand.raw),
      source: {
        file: fileName,
        line,
        column: opcode.column,
        endColumn: operands.length ? operands.at(-1).column + operands.at(-1).raw.length : operandCountToken.column + operandCountToken.raw.length,
        tokens: {
          opcode: { startColumn: opcode.column, endColumn: opcode.column + opcode.raw.length },
          operandCount: { startColumn: operandCountToken.column, endColumn: operandCountToken.column + operandCountToken.raw.length },
          operands: operands.map((operand) => ({ startColumn: operand.column, endColumn: operand.column + operand.raw.length })),
        },
      },
    });
    cursor = operandStart + operandCount;
  }
  return {
    operations, next: cursor, declaredCount: operationCount,
    countSource: { raw: countToken.raw, tokenSpan: { startColumn: countToken.column, endColumn: countToken.column + countToken.raw.length } },
  };
}

function parseNumericOperationLine(lineText, fileName, line, prefixCount, blockCount) {
  const tokens = tokenizeSourceLine(lineText, fileName, line);
  if (tokens.length < prefixCount + blockCount) throw new ModuleFormatError(fileName, line, "Truncated trigger record");
  const prefix = tokens.slice(0, prefixCount);
  const blocks = [];
  const blockCountSources = [];
  let cursor = prefixCount;
  for (let blockIndex = 0; blockIndex < blockCount; blockIndex += 1) {
    const block = parseOperationBlock(tokens, cursor, fileName, line, `trigger block ${blockIndex}`);
    blocks.push(block.operations);
    blockCountSources.push(block.countSource);
    cursor = block.next;
  }
  if (cursor !== tokens.length) throw new ModuleFormatError(fileName, line, "Unexpected tokens after trigger operations");
  return {
    prefix: prefix.map((token) => token.raw),
    prefixSource: prefix.map(({ column }) => ({ file: fileName, line, column })),
    prefixTokenSpans: prefix.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })),
    blocks, blockCountSources,
  };
}

function packOperationRows(operations) {
  return operations.map((operation) => [
    operation.source.line, operation.rawOpcode, String(operation.operandCount), operation.operands,
    [operation.source.tokens.opcode, operation.source.tokens.operandCount, ...operation.source.tokens.operands]
      .map((span) => `${span.startColumn}:${span.endColumn}`).join(";"),
  ]);
}

function packBlockCount(countSource) {
  return `${countSource.raw}@${countSource.tokenSpan.startColumn}:${countSource.tokenSpan.endColumn}`;
}

parsers["scripts.txt"] = function* (text) {
  const fileName = "scripts.txt", reader = new LineReader(fileName, text);
  reader.expected("scriptsfile version 1");
  const count = reader.readCount(), scripts = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const headerLine = reader.line + 1;
    const headerTokens = tokenizeSourceLine(reader.readLine(), fileName, headerLine);
    if (headerTokens.length !== 2) reader.fail("Expected script ID and parameter marker");
    const parameter = headerTokens[1].raw;
    if (!/^-?(?:\d+|\d+\.\d+)$/.test(parameter)) reader.fail(`Invalid script parameter marker '${parameter}'`);
    const bodyLine = reader.line + 1;
    const body = tokenizeSourceLine(reader.readLine(), fileName, bodyLine);
    const parsed = parseOperationBlock(body, 0, fileName, bodyLine, "script");
    if (parsed.next !== body.length) reader.fail("Unexpected tokens after script operations");
    scripts.push({ index, id: headerTokens[0].raw, parameter, rawHeaderTokenSpans: headerTokens.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })), operationBlockCountSource: parsed.countSource, operations: parsed.operations, source: { file: fileName, line: headerLine, bodyLine } });
  }
  if (count) yield [fileName, count, count];
  if (reader.readLine({ optional: true }) !== null) reader.fail("Unexpected trailing data after scripts");
  return scripts;
};

parsers["simple_triggers.txt"] = function* (text) {
  const fileName = "simple_triggers.txt", reader = new LineReader(fileName, text);
  reader.expected("simple_triggers_file version 1");
  const count = reader.readCount(), triggers = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const sourceLine = reader.line + 1;
    const row = parseNumericOperationLine(reader.readLine(), fileName, sourceLine, 1, 1);
    const interval = Number(row.prefix[0]);
    if (!Number.isFinite(interval)) reader.fail(`Invalid trigger interval '${row.prefix[0]}'`);
    triggers.push({ index, interval, rawInterval: row.prefix[0], intervalTokenSpan: row.prefixTokenSpans[0], operationBlockCountSource: row.blockCountSources[0], operations: row.blocks[0], source: { file: fileName, line: sourceLine } });
  }
  if (count) yield [fileName, count, count];
  if (reader.readLine({ optional: true }) !== null) reader.fail("Unexpected trailing data after simple triggers");
  return triggers;
};

parsers["triggers.txt"] = function* (text) {
  const fileName = "triggers.txt", reader = new LineReader(fileName, text);
  reader.expected("triggersfile version 1");
  const count = reader.readCount(), triggers = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const sourceLine = reader.line + 1;
    const row = parseNumericOperationLine(reader.readLine(), fileName, sourceLine, 3, 2);
    const timing = row.prefix.map(Number);
    if (timing.some((value) => !Number.isFinite(value))) reader.fail("Invalid trigger timing value");
    triggers.push({ index, checkInterval: timing[0], delay: timing[1], rearmInterval: timing[2], rawTiming: row.prefix, timingTokenSpans: row.prefixTokenSpans, operationBlockCountSources: row.blockCountSources, conditions: row.blocks[0], consequences: row.blocks[1], source: { file: fileName, line: sourceLine } });
  }
  if (count) yield [fileName, count, count];
  if (reader.readLine({ optional: true }) !== null) reader.fail("Unexpected trailing data after triggers");
  return triggers;
};

parsers["conversation.txt"] = function* (text) {
  const fileName = "conversation.txt", reader = new LineReader(fileName, text);
  reader.expected("dialogsfile version 2");
  const count = reader.readCount(), dialogs = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const sourceLine = reader.line + 1;
    const tokens = tokenizeSourceLine(reader.readLine(), fileName, sourceLine);
    if (tokens.length < 8) reader.fail("Truncated dialog record");
    const speakerToken = tokens[1];
    const inputStateToken = tokens[2];
    const speaker = moduleInteger(speakerToken?.raw, fileName, sourceLine, "dialog speaker");
    const inputState = moduleInteger(inputStateToken?.raw, fileName, sourceLine, "dialog input state");
    const conditions = parseOperationBlock(tokens, 3, fileName, sourceLine, "dialog condition");
    let cursor = conditions.next;
    const textToken = tokens[cursor++];
    const outputStateToken = tokens[cursor++];
    const outputState = moduleInteger(outputStateToken?.raw, fileName, sourceLine, "dialog output state");
    const consequences = parseOperationBlock(tokens, cursor, fileName, sourceLine, "dialog consequence");
    cursor = consequences.next;
    const voiceover = tokens[cursor++];
    if (!textToken || !voiceover || cursor !== tokens.length) reader.fail("Malformed dialog text, voiceover, or trailing tokens");
    const span = (token) => ({ startColumn: token.column, endColumn: token.column + token.raw.length });
    dialogs.push({
      index, id: tokens[0].raw, speaker, inputState, conditions: conditions.operations, conditionCountSource: conditions.countSource,
      text: textToken.raw === "NO_TEXT" ? "" : textToken.raw,
      rawText: textToken.raw,
      outputState,
      consequences: consequences.operations, consequenceCountSource: consequences.countSource,
      voiceover: voiceover.raw === "NO_VOICEOVER" ? null : voiceover.raw,
      fieldTokenSpans: { id: span(tokens[0]), speaker: span(speakerToken), inputState: span(inputStateToken), text: span(textToken), outputState: span(outputStateToken), voiceover: span(voiceover) },
      source: { file: fileName, line: sourceLine },
    });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after dialogs");
  return dialogs;
};

function readNextNonemptyLine(reader) {
  for (;;) {
    const line = reader.readLine({ optional: true });
    if (line === null) return null;
    if (line.trim()) return { text: line, line: reader.line };
  }
}

parsers["presentations.txt"] = function* (text) {
  const fileName = "presentations.txt", reader = new LineReader(fileName, text);
  reader.expected("presentationsfile version 1");
  const count = reader.readCount(), presentations = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const header = readNextNonemptyLine(reader);
    if (!header) reader.fail("Unexpected end of file while reading presentation");
    const fields = tokenizeSourceLine(header.text, fileName, header.line);
    if (fields.length !== 4) throw new ModuleFormatError(fileName, header.line, "Expected presentation ID, flags, mesh, and trigger count");
    const rawFieldTokenSpans = fields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
    const flags = moduleInteger(fields[1].raw, fileName, header.line, "presentation flags");
    const mesh = moduleInteger(fields[2].raw, fileName, header.line, "presentation mesh");
    const triggerCount = moduleInteger(fields[3].raw, fileName, header.line, "presentation trigger count");
    if (triggerCount < 0 || triggerCount > 100_000) reader.fail(`Unreasonable presentation trigger count ${triggerCount}`);
    const triggers = [];
    for (let triggerIndex = 0; triggerIndex < triggerCount; triggerIndex += 1) {
      const triggerLine = reader.line + 1;
      const row = parseNumericOperationLine(reader.readLine(), fileName, triggerLine, 1, 1);
      const interval = Number(row.prefix[0]);
      if (!Number.isFinite(interval)) reader.fail(`Invalid presentation trigger interval '${row.prefix[0]}'`);
      triggers.push({ index: triggerIndex, interval, rawInterval: row.prefix[0], intervalTokenSpan: row.prefixTokenSpans[0], operations: row.blocks[0], operationBlockCountSources: row.blockCountSources, source: { file: fileName, line: triggerLine } });
    }
    presentations.push({ index, id: fields[0].raw, flags, mesh, rawFields: fields.map(({ raw }) => raw), rawFieldTokenSpans, triggers, source: { file: fileName, line: header.line } });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after presentations");
  return presentations;
};

parsers["scene_props.txt"] = function* (text) {
  const fileName = "scene_props.txt", reader = new LineReader(fileName, text);
  reader.expected("scene_propsfile version 1");
  const count = reader.readCount(), sceneProps = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const header = readNextNonemptyLine(reader);
    if (!header) reader.fail("Unexpected end of file while reading scene prop");
    const fields = tokenizeSourceLine(header.text, fileName, header.line);
    if (fields.length !== 6) throw new ModuleFormatError(fileName, header.line, "Expected scene prop ID, flags, hit points, mesh, body, and trigger count");
    const rawFieldTokenSpans = fields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
    const flags = moduleInteger(fields[1].raw, fileName, header.line, "scene prop flags");
    const hitPoints = moduleInteger(fields[2].raw, fileName, header.line, "scene prop hit points");
    const triggerCount = moduleInteger(fields[5].raw, fileName, header.line, "scene prop trigger count");
    if (triggerCount < 0 || triggerCount > 100_000) reader.fail(`Unreasonable scene prop trigger count ${triggerCount}`);
    const triggers = [];
    for (let triggerIndex = 0; triggerIndex < triggerCount; triggerIndex += 1) {
      const triggerLine = reader.line + 1;
      const row = parseNumericOperationLine(reader.readLine(), fileName, triggerLine, 1, 1);
      const interval = Number(row.prefix[0]);
      if (!Number.isFinite(interval)) reader.fail(`Invalid scene prop trigger interval '${row.prefix[0]}'`);
      triggers.push({ index: triggerIndex, interval, rawInterval: row.prefix[0], intervalTokenSpan: row.prefixTokenSpans[0], operations: row.blocks[0], operationBlockCountSources: row.blockCountSources, source: { file: fileName, line: triggerLine } });
    }
    sceneProps.push({ index, id: fields[0].raw, flags, hitPoints, mesh: fields[3].raw, body: fields[4].raw, rawFields: fields.map(({ raw }) => raw), rawFieldTokenSpans, triggers, source: { file: fileName, line: header.line } });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after scene props");
  return sceneProps;
};

parsers["music.txt"] = (text) => countedSteps("music.txt", text, null, (reader, index) => {
  const sourceLine = reader.line + 1;
  const fields = reader.readFields(3, { exact: true });
  return { index, fields, rawFieldTokenSpans: reader.lastFieldSpans, source: { file: "music.txt", line: sourceLine } };
});

parsers["postfx.txt"] = (text) => countedSteps("postfx.txt", text, "postfx_paramsfile version 1", (reader, index) => {
  const sourceLine = reader.line + 1;
  const fields = reader.readFields(15, { exact: true });
  const rawFieldTokenSpans = reader.lastFieldSpans;
  const flags = moduleInteger(fields[1], "postfx.txt", sourceLine, "postfx flags");
  const duration = moduleInteger(fields[2], "postfx.txt", sourceLine, "postfx duration");
  const rawParameters = fields.slice(3);
  const parameters = rawParameters.map((raw) => {
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new ModuleFormatError("postfx.txt", sourceLine, `Invalid postfx parameter '${raw}'`);
    return value;
  });
  return { index, id: fields[0], flags, duration, parameters, rawParameters, parameterTokenSpans: rawFieldTokenSpans.slice(3), rawFields: fields, rawFieldTokenSpans, source: { file: "postfx.txt", line: sourceLine } };
});

parsers["actions.txt"] = function* (text) {
  const fileName = "actions.txt", reader = new LineReader(fileName, text);
  const count = reader.readCount(), actions = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const header = readNextNonemptyLine(reader);
    if (!header) reader.fail("Unexpected end of file while reading action set");
    const fields = tokenizeSourceLine(header.text, fileName, header.line);
    if (fields[0]?.raw === "none" && fields.length === 3) {
      actions.push({ index, id: "none", flags: fields[1].raw, type: fields[2].raw, rawFields: fields.map(({ raw }) => raw), rawFieldTokenSpans: fields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })), frames: [], source: { file: fileName, line: header.line } });
      continue;
    }
    if (fields.length !== 4) throw new ModuleFormatError(fileName, header.line, "Expected action ID, flags, type, and frame count");
    const rawFieldTokenSpans = fields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
    const frameCount = moduleInteger(fields[3].raw, fileName, header.line, "action frame count");
    if (frameCount < 0 || frameCount > 100_000) reader.fail(`Unreasonable action frame count ${frameCount}`);
    const frames = [];
    for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
      const frame = readNextNonemptyLine(reader);
      if (!frame) reader.fail(`Truncated action frame ${frameIndex}`);
      const frameFields = tokenizeSourceLine(frame.text, fileName, frame.line);
      if (frameFields.length !== 10) throw new ModuleFormatError(fileName, frame.line, `Expected 10 action frame fields, got ${frameFields.length}`);
      frames.push({ index: frameIndex, fields: frameFields.map(({ raw }) => raw), tokenSpans: frameFields.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })), source: { file: fileName, line: frame.line, column: frameFields[0].column } });
    }
    actions.push({ index, id: fields[0].raw, flags: fields[1].raw, type: fields[2].raw, rawFields: fields.map(({ raw }) => raw), rawFieldTokenSpans, frames, source: { file: fileName, line: header.line } });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after actions");
  return actions;
};

parsers["skins.txt"] = parseSkins;
parsers["dialog_states.txt"] = (text) => splitTextLines(text).map((id, index) => {
  const tokenStart = id && !/\s/.test(id) ? id.indexOf(id.trim()) : -1;
  return {
    index, id,
    tokenSpan: tokenStart >= 0 ? { startColumn: tokenStart + 1, endColumn: tokenStart + id.trim().length + 1 } : null,
    source: { file: "dialog_states.txt", line: index + 1 },
  };
});
parsers["quick_strings.txt"] = (text) => countedSteps("quick_strings.txt", text, null, (reader, index) => {
  const sourceLine = reader.line + 1;
  const fields = reader.readFields(2, { exact: true });
  const rawFieldTokenSpans = reader.lastFieldSpans;
  return { index, id: fields[0], text: fields[1], rawFields: fields, rawFieldTokenSpans, source: { file: "quick_strings.txt", line: sourceLine } };
});
parsers["variable_uses.txt"] = (text) => splitTextLines(text).map((raw, index) => {
  const line = index + 1;
  const token = raw.trim();
  const uses = moduleInteger(token, "variable_uses.txt", line, "variable use count");
  const tokenStart = raw.indexOf(token);
  return { index, uses, raw, tokenSpan: { startColumn: tokenStart + 1, endColumn: tokenStart + token.length + 1 }, source: { file: "variable_uses.txt", line } };
});
parsers["tag_uses.txt"] = (text) => splitTextLines(text).map((raw, index) => {
  const line = index + 1;
  const entries = [];
  let cursor = 0;
  for (const token of raw.split(";")) {
    if (!token.trim()) continue;
    const rawToken = token.trim();
    const tokenStart = raw.indexOf(rawToken, cursor);
    cursor = tokenStart + rawToken.length;
    const fields = rawToken.split(/\s+/);
    if (fields.length !== 3) throw new ModuleFormatError("tag_uses.txt", line, `Expected tag, object and usage fields, got ${fields.length}`);
    entries.push({
      tagIndex: moduleInteger(fields[0], "tag_uses.txt", line, "tag index"),
      objectIndex: moduleInteger(fields[1], "tag_uses.txt", line, "object index"),
      useCount: moduleInteger(fields[2], "tag_uses.txt", line, "tag use count"),
      raw: rawToken,
      tokenSpans: sourceTokenSpans(rawToken, fields).map(({ startColumn, endColumn }) => ({ startColumn: tokenStart + startColumn, endColumn: tokenStart + endColumn })),
      source: { file: "tag_uses.txt", line },
    });
  }
  return { index, raw, entries, source: { file: "tag_uses.txt", line } };
});

parsers["mission_templates.txt"] = function* (text) {
  const fileName = "mission_templates.txt", reader = new LineReader(fileName, text);
  reader.expected("missionsfile version 1");
  const count = reader.readCount(), missions = [];
  for (let index = 0; index < count; index += 1) {
    if (index && index % 16 === 0) yield [fileName, index, count];
    const header = readNextNonemptyLine(reader);
    if (!header) reader.fail("Unexpected end of file while reading mission template");
    const headerTokens = tokenizeSourceLine(header.text, fileName, header.line);
    if (headerTokens.length !== 4) reader.fail("Expected mission ID, display ID, flags, and type");
    const rawFieldTokenSpans = headerTokens.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length }));
    const flags = moduleInteger(headerTokens[2].raw, fileName, header.line, "mission flags");
    const type = moduleInteger(headerTokens[3].raw, fileName, header.line, "mission type");
    const descriptionLine = reader.line + 1;
    const description = reader.readLine();
    const layout = readNextNonemptyLine(reader);
    if (!layout) reader.fail("Missing mission entry-group and trigger counts");
    const layoutTokens = tokenizeSourceLine(layout.text, fileName, layout.line);
    const groupCount = moduleInteger(layoutTokens[0]?.raw, fileName, layout.line, "mission entry-group count");
    if (groupCount < 0 || groupCount > 100_000) reader.fail(`Unreasonable mission entry-group count ${groupCount}`);
    const entryGroups = [];
    let firstGroupTokens = layoutTokens.slice(1);
    for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
      const groupLine = groupIndex === 0 ? { text: "", line: layout.line } : readNextNonemptyLine(reader);
      if (!groupLine) reader.fail(`Truncated mission entry group ${groupIndex}`);
      const groupTokens = groupIndex === 0 ? firstGroupTokens : tokenizeSourceLine(groupLine.text, fileName, groupLine.line);
      const groupSourceLine = groupLine.line;
      if (groupTokens.length < 6) throw new ModuleFormatError(fileName, groupSourceLine, `Truncated mission entry group ${groupIndex}`);
      const values = groupTokens.map((token, field) => moduleInteger(token.raw, fileName, groupSourceLine, `entry-group field ${field}`));
      const overrideCount = values[5];
      if (overrideCount < 0 || overrideCount > 8 || groupTokens.length !== 6 + overrideCount) throw new ModuleFormatError(fileName, groupSourceLine, `Invalid item-override count in mission entry group ${groupIndex}`);
      const itemOverrides = groupTokens.slice(6);
      itemOverrides.forEach((token) => moduleInteger(token.raw, fileName, groupSourceLine, "item override"));
      entryGroups.push({ index: groupIndex, values: values.slice(0, 5), itemOverrides: itemOverrides.map((token) => token.raw), rawFields: groupTokens.map(({ raw }) => raw), tokenSpans: groupTokens.map(({ column, raw }) => ({ startColumn: column, endColumn: column + raw.length })), source: { file: fileName, line: groupSourceLine, column: groupTokens[0].column } });
      firstGroupTokens = [];
    }
    let triggerCountToken;
    let triggerCountLine = layout.line;
    if (groupCount === 0) triggerCountToken = layoutTokens[1];
    else {
      const triggerCountRow = readNextNonemptyLine(reader);
      if (!triggerCountRow) reader.fail("Missing mission trigger count");
      triggerCountLine = triggerCountRow.line;
      triggerCountToken = tokenizeSourceLine(triggerCountRow.text, fileName, triggerCountLine)[0];
    }
    const triggerCount = moduleInteger(triggerCountToken?.raw, fileName, triggerCountLine, "mission trigger count");
    if (triggerCount < 0 || triggerCount > 100_000) reader.fail(`Unreasonable mission trigger count ${triggerCount}`);
    if (groupCount === 0 && layoutTokens.length !== 2) reader.fail("Unexpected tokens after empty mission entry groups");
    const entryGroupCountSource = { file: fileName, line: layout.line, tokenSpan: { startColumn: layoutTokens[0].column, endColumn: layoutTokens[0].column + layoutTokens[0].raw.length } };
    const triggerCountSource = { file: fileName, line: triggerCountLine, tokenSpan: { startColumn: triggerCountToken.column, endColumn: triggerCountToken.column + triggerCountToken.raw.length } };
    const triggers = [];
    for (let triggerIndex = 0; triggerIndex < triggerCount; triggerIndex += 1) {
      const triggerLine = reader.line + 1;
      const row = parseNumericOperationLine(reader.readLine(), fileName, triggerLine, 3, 2);
      const timing = row.prefix.map(Number);
      if (timing.some((value) => !Number.isFinite(value))) reader.fail("Invalid mission trigger timing value");
      const rawTimingTokenSpans = row.prefixSource.map(({ column }, timingIndex) => ({ startColumn: column, endColumn: column + row.prefix[timingIndex].length }));
      triggers.push({ index: triggerIndex, checkInterval: timing[0], delay: timing[1], rearmInterval: timing[2], rawTiming: row.prefix, rawTimingTokenSpans, conditions: row.blocks[0], consequences: row.blocks[1], operationBlockCountSources: row.blockCountSources, source: { file: fileName, line: triggerLine } });
    }
    missions.push({ index, id: headerTokens[0].raw, displayId: headerTokens[1].raw, flags, type, rawFields: headerTokens.map(({ raw }) => raw), rawFieldTokenSpans, description, descriptionLineSpan: { startColumn: 1, endColumn: description.length + 1 }, entryGroupCountSource, triggerCountSource, entryGroups, triggers, source: { file: fileName, line: header.line, descriptionLine } });
  }
  if (count) yield [fileName, count, count];
  for (let line; (line = reader.readLine({ optional: true })) !== null;) if (line.trim()) reader.fail("Unexpected trailing data after mission templates");
  return missions;
};

function* variableSteps(text) {
  const lines = splitTextLines(text), rows = [];
  for (const [index, id] of lines.entries()) {
    rows.push({
      index, id,
      idTokenSpan: id ? { startColumn: 1, endColumn: id.length + 1 } : null,
      source: { file: "variables.txt", line: index + 1 },
    });
    if ((index + 1) % 16 === 0 || index + 1 === lines.length) yield ["variables.txt", index + 1, lines.length];
  }
  return rows;
}

export function parseModuleFile(fileName, text) {
  return finishSteps(moduleFileSteps(fileName, text));
}

function* moduleFileSteps(fileName, text) {
  if (fileName === "module.ini") return parseModuleIni(text);
  if (fileName === "variables.txt") return yield* variableSteps(text);
  const parser = parsers[fileName];
  if (!parser) throw new Error(`Unsupported module file: ${fileName}`);
  const records = parser(text);
  return typeof records.next === "function" ? yield* records : records;
}

function moduleTableDiagnostic(fileName, text, records, status = "parsed") {
  if (status === "missing") return Object.freeze({ file: fileName, status, formatVersion: null, recordCount: null, identifiedCount: null, sourceLocatedCount: null, nestedCounts: Object.freeze({}), nestedCountSources: Object.freeze({}), keySources: Object.freeze({}) });
  const lines = splitTextLines(text);
  const versionLine = lines[0] ?? "";
  const versionMatch = versionLine.match(/\bversion\s+(\d+)\b/i);
  const versionToken = versionMatch ? tokenizeSourceLine(versionLine, fileName, 1).find(({ raw }) => raw === versionMatch[1]) : null;
  const formatVersionSource = versionToken ? {
    file: fileName, line: 1,
    tokenSpan: { startColumn: versionToken.column, endColumn: versionToken.column + versionToken.raw.length },
  } : null;
  const list = Array.isArray(records) ? records : null;
  const nestedCounts = {};
  const nestedCountSources = {};
  const keySources = {};
  const settings = [];
  const recordTokenSources = fileName === "mission_templates.txt" && list
    ? list.flatMap((record) => [record.entryGroupCountSource, record.triggerCountSource].filter(Boolean).length
      ? [{ index: record.index, ...(record.entryGroupCountSource ? { entryGroupCountSource: record.entryGroupCountSource } : {}), ...(record.triggerCountSource ? { triggerCountSource: record.triggerCountSource } : {}) }]
      : [])
    : [];
  let recordCountSource;
  const countLine = REQUIRED_TABLE_COUNT_ROW[fileName] ?? OPTIONAL_TABLE_COUNT_ROW[fileName];
  if (countLine) {
    const countText = lines[countLine - 1] ?? "";
    const countToken = tokenizeSourceLine(countText, fileName, countLine)[0];
    if (countToken && /^\d+$/.test(countToken.raw)) {
      recordCountSource = {
        file: fileName, line: countLine,
        tokenSpan: { startColumn: countToken.column, endColumn: countToken.column + countToken.raw.length },
      };
    }
  }
  if (fileName === "module.ini") {
    lines.forEach((raw, index) => {
      const content = raw.split("#", 1)[0];
      const body = content.trim();
      const equals = body.indexOf("=");
      if (equals > 0) {
        const key = body.slice(0, equals).trim();
        const rawValue = body.slice(equals + 1);
        const value = rawValue.trim();
        const bodyStart = raw.indexOf(body);
        const keyStart = bodyStart + body.indexOf(key);
        const valueStart = bodyStart + equals + 1 + rawValue.length - rawValue.trimStart().length;
        keySources[key] = index + 1;
        settings.push({ key, value, keyTokenSpan: { startColumn: keyStart + 1, endColumn: keyStart + key.length + 1 }, valueTokenSpan: value ? { startColumn: valueStart + 1, endColumn: valueStart + value.length + 1 } : null, source: { file: fileName, line: index + 1 } });
      }
    });
  }
  if (!list && records && typeof records === "object") {
    for (const [key, value] of Object.entries(records)) if (Array.isArray(value)) nestedCounts[key] = value.length;
    for (const [key, source] of Object.entries(records.countSources ?? {})) nestedCountSources[key] = source;
  }
  return Object.freeze({
    file: fileName, status, formatVersion: versionMatch ? Number(versionMatch[1]) : null,
    ...(formatVersionSource ? { formatVersionSource } : {}),
    recordCount: list ? list.length : null,
    ...(recordCountSource ? { recordCountSource } : {}),
    ...(recordTokenSources.length ? { recordTokenSources: Object.freeze(recordTokenSources) } : {}),
    identifiedCount: list ? list.filter((record) => typeof record?.id === "string").length : null,
    sourceLocatedCount: list ? list.filter((record) => Number.isInteger(record?.source?.line)).length : null,
    nestedCounts: Object.freeze(nestedCounts), nestedCountSources: Object.freeze(nestedCountSources), keySources: Object.freeze(keySources), ...(fileName === "module.ini" ? { settings: Object.freeze(settings) } : {}),
  });
}

export function parseModule(files, options) {
  return finishSteps(moduleSteps(files, options));
}

export async function parseModuleCooperatively(files, checkpoint) {
  const steps = moduleSteps(files);
  for (let step = steps.next(); ; step = steps.next()) {
    if (step.done) return step.value;
    const pause = checkpoint("module", ...step.value);
    if (pause) await pause;
  }
}

function* moduleSteps(files, { metadataText = null } = {}) {
  const normalized = new Map([...files].map(([name, value]) => [name.toLowerCase(), value]));
  const missing = REQUIRED_MODULE_FILES.filter((name) => !normalized.has(name));
  if (missing.length) return { ok: false, missing, module: null };
  const module = Object.create(null);
  const tableDiagnostics = Object.create(null);
  for (const fileName of REQUIRED_MODULE_FILES) {
    yield [fileName];
    module[fileName] = yield* moduleFileSteps(fileName, normalized.get(fileName));
  }
  const optionalModuleFiles = Object.create(null);
  for (const fileName of SUPPORTED_OPTIONAL_MODULE_FILES) {
    if (!normalized.has(fileName)) {
      optionalModuleFiles[fileName] = { status: "missing", records: null };
      tableDiagnostics[fileName] = moduleTableDiagnostic(fileName, null, null, "missing");
    }
    else {
      yield [fileName];
      const records = yield* moduleFileSteps(fileName, normalized.get(fileName));
      module[fileName] = records;
      optionalModuleFiles[fileName] = { status: "parsed", records };
      tableDiagnostics[fileName] = moduleTableDiagnostic(fileName, normalized.get(fileName), records);
    }
  }
  for (const fileName of REQUIRED_MODULE_FILES) tableDiagnostics[fileName] = moduleTableDiagnostic(fileName, normalized.get(fileName), module[fileName]);
  module.optionalModuleFiles = Object.freeze(optionalModuleFiles);
  module.tableDiagnostics = Object.freeze(tableDiagnostics);
  const optionalEntities = {};
  if (Array.isArray(module["simple_triggers.txt"])) {
    optionalEntities.simpleTriggersSourceJson = JSON.stringify(module["simple_triggers.txt"].map((trigger) => [
      trigger.index, trigger.source.line, trigger.rawInterval,
      `${trigger.intervalTokenSpan.startColumn}:${trigger.intervalTokenSpan.endColumn}`,
      packBlockCount(trigger.operationBlockCountSource), packOperationRows(trigger.operations),
    ]));
  }
  if (Array.isArray(module["scripts.txt"])) {
    optionalEntities.scriptsOperationSourceJson = JSON.stringify(module["scripts.txt"].map((script) => [
      script.index, script.source.line, script.source.bodyLine, script.id, script.parameter,
      script.rawHeaderTokenSpans.map((span) => `${span.startColumn}:${span.endColumn}`).join(";"),
      packBlockCount(script.operationBlockCountSource), packOperationRows(script.operations),
    ]));
  }
  if (Array.isArray(module["triggers.txt"])) {
    optionalEntities.triggersSourceJson = JSON.stringify(module["triggers.txt"].map((trigger) => [
      trigger.index, trigger.source.line, trigger.rawTiming,
      trigger.timingTokenSpans.map((span) => `${span.startColumn}:${span.endColumn}`).join(";"),
      ...trigger.operationBlockCountSources.map(packBlockCount), packOperationRows(trigger.conditions), packOperationRows(trigger.consequences),
    ]));
  }
  const projectOptionalRows = (namespace, fileName, fields) => {
    const records = module[fileName];
    if (!Array.isArray(records)) return;
    optionalEntities[namespace] = records.map((record) => ({
      ...Object.fromEntries(fields.filter((field) => record[field] !== undefined).map((field) => [field, record[field]])),
      ...(record.source?.line ? { sourceLine: record.source.line } : {}),
    }));
  };
  if (Array.isArray(module["skills.txt"])) optionalEntities.skills = module["skills.txt"].map((record) => ({
    index: record.index, id: record.id, name: record.name, attribute: record.attribute, maxLevel: record.maxLevel,
    description: record.description, rawFieldsJson: JSON.stringify(record.rawFields),
    fieldTokenSpanPairs: Object.entries(Object.fromEntries(["id", "name", "attribute", "maxLevel", "description"].map((field, index) => [field, record.rawFieldTokenSpans[index]])))
      .map(([field, span]) => `${field}=${span.startColumn}:${span.endColumn}`).join(";"),
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["music.txt"])) optionalEntities.music = module["music.txt"].map((record) => ({
    index: record.index, fields: record.fields,
    fieldTokenSpanPairs: record.rawFieldTokenSpans.map((span, index) => `f${index}=${span.startColumn}:${span.endColumn}`).join(";"),
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["conversation.txt"])) optionalEntities.conversation = module["conversation.txt"].map((record) => ({
    index: record.index, id: record.id, speaker: record.speaker, inputState: record.inputState,
    text: record.text, rawText: record.rawText, outputState: record.outputState, voiceover: record.voiceover,
    fieldTokenSpanPairs: Object.entries(record.fieldTokenSpans).map(([field, span]) => `${field}=${span.startColumn}:${span.endColumn}`).join(";"),
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["conversation.txt"])) {
    optionalEntities.conversationMetadataJson = JSON.stringify(module["conversation.txt"].map((record) => [
      record.index, record.source.line, record.id, String(record.speaker), String(record.inputState), record.rawText,
      String(record.outputState), record.voiceover ?? "NO_VOICEOVER",
      Object.entries(record.fieldTokenSpans).map(([field, span]) => `${field}=${span.startColumn}:${span.endColumn}`).join(";"),
    ]));
    optionalEntities.conversationOperationSourceJson = JSON.stringify(module["conversation.txt"].map((record) => [
      record.index,
      packBlockCount(record.conditionCountSource), packOperationRows(record.conditions),
      packBlockCount(record.consequenceCountSource), packOperationRows(record.consequences),
    ]));
  }
  if (Array.isArray(module["postfx.txt"])) optionalEntities.postfx = module["postfx.txt"].map((record) => ({
    index: record.index, id: record.id, flags: record.flags, duration: record.duration,
    parameters: record.parameters, rawParameters: record.rawParameters,
    parameterTokenSpans: record.parameterTokenSpans, rawFieldTokenSpans: record.rawFieldTokenSpans,
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["actions.txt"])) optionalEntities.actions = module["actions.txt"].map((record) => ({
    index: record.index, id: record.id, flags: record.flags, type: record.type, frameCount: record.frames.length,
    framesJson: JSON.stringify(record.frames.map((frame) => [
      frame.source.line,
      frame.fields,
      frame.tokenSpans.map(({ startColumn, endColumn }) => `${startColumn}:${endColumn}`),
    ])),
    ...(Array.isArray(record.rawFields) && Array.isArray(record.rawFieldTokenSpans) ? {
      rawHeaderFieldsJson: JSON.stringify(record.rawFields),
      fieldTokenSpanPairs: Object.entries(Object.fromEntries(["id", "flags", "type", "frameCount"].slice(0, record.rawFieldTokenSpans.length).map((field, index) => [field, record.rawFieldTokenSpans[index]])))
        .map(([field, span]) => `${field}=${span.startColumn}:${span.endColumn}`).join(";"),
    } : {}),
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["skins.txt"])) optionalEntities.skins = module["skins.txt"].map((record) => ({
    index: record.index, id: record.id, flags: record.flags, faceKeyCount: record.faceKeyCount,
    hairMeshCount: record.hairMeshCount, beardMeshCount: record.beardMeshCount,
    hairTextureCount: record.hairTextureCount, beardTextureCount: record.beardTextureCount,
    faceTextureCount: record.faceTextureCount, faceTextureEntries: record.faceTextureEntries,
    voiceCount: record.voiceCount, constraintCount: record.constraintCount,
    rawLinesJson: JSON.stringify(record.rawLines),
    tokenSpansByLineJson: JSON.stringify(record.tokenSpansByLine),
    rawConstraintsJson: JSON.stringify(record.rawConstraints),
    beardCountSourceLine: record.beardCountSource.line,
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["dialog_states.txt"])) optionalEntities.dialog_states = module["dialog_states.txt"].map((record) => ({
    index: record.index, id: record.id,
    ...(record.tokenSpan ? { fieldTokenSpanPairs: `id=${record.tokenSpan.startColumn}:${record.tokenSpan.endColumn}` } : {}),
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["quick_strings.txt"])) optionalEntities.quick_strings = module["quick_strings.txt"].map((record) => ({
    index: record.index, id: record.id, text: record.text,
    fieldTokenSpanPairs: `id=${record.rawFieldTokenSpans[0].startColumn}:${record.rawFieldTokenSpans[0].endColumn};text=${record.rawFieldTokenSpans[1].startColumn}:${record.rawFieldTokenSpans[1].endColumn}`,
    ...(record.source?.line ? { sourceLine: record.source.line } : {}),
  }));
  if (Array.isArray(module["variable_uses.txt"])) {
    optionalEntities.variable_uses = module["variable_uses.txt"].map((record) => ({
      index: record.index, uses: record.uses, raw: record.raw, sourceLine: record.source.line,
      fieldTokenSpanPairs: `${record.tokenSpan.startColumn}:${record.tokenSpan.endColumn}`,
    }));
    optionalEntities.variableUsesSourceJson = JSON.stringify(module["variable_uses.txt"].map((record) => [
      record.index, record.source.line, record.uses, record.raw, `${record.tokenSpan.startColumn}:${record.tokenSpan.endColumn}`,
    ]));
  }
  if (Array.isArray(module["tag_uses.txt"])) {
    optionalEntities.tag_uses = module["tag_uses.txt"].map((record) => ({
      index: record.index, raw: record.raw, sourceLine: record.source.line, entryCount: record.entries.length,
    }));
    optionalEntities.tagUsesSourceJson = JSON.stringify(module["tag_uses.txt"].map((record) => [
      record.index, record.source.line, record.raw, record.entries.map((entry) => [
        entry.tagIndex, entry.objectIndex, entry.useCount, entry.raw,
        entry.tokenSpans.map((span) => `${span.startColumn}:${span.endColumn}`).join(";"),
      ]),
    ]));
  }
  if (module["sounds.txt"]) {
    optionalEntities.sounds = module["sounds.txt"].sounds.map((record) => ({
      index: record.index, id: record.id, flags: record.flags, variantCount: record.variants.length,
      rawFieldsJson: JSON.stringify(record.rawFields),
      fieldTokenSpanPairs: record.rawFieldTokenSpans.map((span, index) => `f${index}=${span.startColumn}:${span.endColumn}`).join(";"),
      sourceLine: record.source.line,
    }));
    optionalEntities.sound_samples = module["sounds.txt"].samples.map((record) => ({
      index: record.index, file: record.file, flags: record.flags,
      rawFieldsJson: JSON.stringify(record.rawFields),
      fieldTokenSpanPairs: record.rawFieldTokenSpans.map((span, index) => `f${index}=${span.startColumn}:${span.endColumn}`).join(";"),
      sourceLine: record.source.line,
    }));
  }
  if (Array.isArray(module["presentations.txt"])) {
    optionalEntities.presentations = module["presentations.txt"].map((record) => ({
      index: record.index, id: record.id, flags: record.flags, mesh: record.mesh, triggerCount: record.triggers.length,
      rawHeaderFieldsJson: JSON.stringify(record.rawFields),
      fieldTokenSpanPairs: Object.entries(Object.fromEntries(["id", "flags", "mesh", "triggerCount"].map((field, index) => [field, record.rawFieldTokenSpans[index]])))
        .map(([field, span]) => `${field}=${span.startColumn}:${span.endColumn}`).join(";"),
      sourceLine: record.source.line,
    }));
    optionalEntities.presentationsTriggerSourceJson = JSON.stringify(module["presentations.txt"].map((record) => [
      record.index, record.triggers.map((trigger) => [
        trigger.index, trigger.source.line, trigger.rawInterval,
        `${trigger.intervalTokenSpan.startColumn}:${trigger.intervalTokenSpan.endColumn}|${packBlockCount(trigger.operationBlockCountSources[0])}`,
        packOperationRows(trigger.operations),
      ]),
    ]));
  }
  if (Array.isArray(module["scene_props.txt"])) {
    optionalEntities.scene_props = module["scene_props.txt"].map((record) => ({ index: record.index, id: record.id, flags: record.flags, hitPoints: record.hitPoints, mesh: record.mesh, body: record.body, triggerCount: record.triggers.length, sourceLine: record.source.line }));
    optionalEntities.scene_propsHeaderTokenLineageJson = JSON.stringify(module["scene_props.txt"].map((record) => [
      record.index, record.source.line, record.rawFields,
      record.rawFieldTokenSpans.map((span) => `${span.startColumn}:${span.endColumn}`).join(";"),
    ]));
    optionalEntities.scene_propsTriggerSourceJson = JSON.stringify(module["scene_props.txt"].map((record) => [
      record.index, record.triggers.map((trigger) => [
        trigger.index, trigger.source.line, trigger.rawInterval,
        `${trigger.intervalTokenSpan.startColumn}:${trigger.intervalTokenSpan.endColumn}|${packBlockCount(trigger.operationBlockCountSources[0])}`,
        packOperationRows(trigger.operations),
      ]),
    ]));
  }
  if (Array.isArray(module["mission_templates.txt"])) {
    optionalEntities.mission_templates = module["mission_templates.txt"].map((record) => ({
      index: record.index, id: record.id, displayId: record.displayId, flags: record.flags, type: record.type,
      description: record.description, entryGroupCount: record.entryGroups.length, triggerCount: record.triggers.length,
      rawHeaderFieldsJson: JSON.stringify(record.rawFields),
      fieldTokenSpanPairs: Object.entries(Object.fromEntries(["id", "displayId", "flags", "type"].map((field, index) => [field, record.rawFieldTokenSpans[index]])))
        .map(([field, span]) => `${field}=${span.startColumn}:${span.endColumn}`).join(";"),
      descriptionSourceLineTokenSpan: `${record.source.descriptionLine}:${record.descriptionLineSpan.startColumn}:${record.descriptionLineSpan.endColumn}`,
      sourceLine: record.source.line,
    }));
    optionalEntities.mission_templatesNestedSourceJson = JSON.stringify(module["mission_templates.txt"].map((record) => [
      record.index,
      record.entryGroups.map((group) => [group.index, group.source.line, group.rawFields, group.tokenSpans.map((span) => `${span.startColumn}:${span.endColumn}`).join(";")]),
      record.triggers.map((trigger) => [
        trigger.index, trigger.source.line, trigger.rawTiming,
        `${trigger.rawTimingTokenSpans.map((span) => `${span.startColumn}:${span.endColumn}`).join(";")}|${trigger.operationBlockCountSources.map(packBlockCount).join("|")}`,
        [trigger.conditions, trigger.consequences].map(packOperationRows),
      ]),
    ]));
  }
  const entities = Object.freeze({
    factions: module["factions.txt"], info_pages: module["info_pages.txt"], item_kinds: module["item_kinds1.txt"],
    map_icons: module["map_icons.txt"], menus: module["menus.txt"], meshes: module["meshes.txt"],
    particle_systems: module["particle_systems.txt"], parties: module["parties.txt"],
    party_templates: module["party_templates.txt"], quests: module["quests.txt"], scenes: module["scenes.txt"],
    strings: module["strings.txt"], tableau_materials: module["tableau_materials.txt"], troops: module["troops.txt"],
    ...optionalEntities,
  });
  module.entities = entities;
  module.settings = module["module.ini"];
  module.variables = module["variables.txt"];
  const metadataFiles = [...normalized].filter(([name]) => name.endsWith(".wmmx"));
  if (metadataFiles.length > 1) throw new Error("Select only one .wmmx metadata file for this module.");
  const metadata = metadataFiles.length ? parseWmmx(metadataFiles[0][1], entities)
    : metadataText !== null ? parseWmmx(metadataText, entities) : null;
  module.metadata = metadata;
  module.dictionary = createModuleDictionary({ entities, metadata, moduleName: module.settings.module_name });
  yield ["analysis"];
  module.operationIR = buildModuleOperationIR(module);
  yield ["analysis"];
  module.opcodeAnalysis = analyzeModuleOpcodes(module.operationIR);
  yield ["analysis"];
  module.slotAnalysis = analyzeModuleSlots(module.operationIR);
  yield ["analysis"];
  module.scriptAnalysis = analyzeModuleCalls(module.operationIR, module["scripts.txt"] ?? []);
  yield ["analysis"];
  module.groupAnalysis = analyzeModuleGroups(module);
  yield ["analysis"];
  module.referenceAnalysis = analyzeModuleReferences(module);
  yield ["analysis"];
  module.unifiedDictionary = createGeneratedModuleDictionary({ parsedModule: module, wmmxMetadata: metadata });
  module.dictionary = createModuleDictionary({ entities, metadata, moduleName: module.settings.module_name, generatedDictionary: module.unifiedDictionary });
  return { ok: true, missing: [], module, metadata };
}
