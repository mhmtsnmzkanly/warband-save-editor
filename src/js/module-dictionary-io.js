const FORMAT = "warbender-module-dictionary";
const FORMAT_VERSION = 2;
const LEGACY_FORMAT_VERSION = 1;
const MAX_IMPORT_BYTES = 48 * 1024 * 1024;
const MAX_DEPTH = 64;
const MAX_NODES = 2_000_000;
const ROOT_FIELDS = new Set(["format", "formatVersion", "generatorVersion", "module", "entities", "globals", "slots", "groups", "enums", "flags", "references", "arrays", "scripts", "evidence", "conflicts", "diagnostics", "sources", "overrides", "metadata", "claims", "fieldProvenance"]);
const SOURCE_KINDS = new Set(["parsed-module", "engine-registry", "generated-analysis", "verified-profile", "imported-wmmx", "module-system-source", "user-override"]);
const ARRAY_FIELDS = ["globals", "slots", "groups", "enums", "flags", "arrays", "scripts", "evidence", "conflicts", "sources", "overrides", "claims"];
const SPAN_FIELDS = new Set([
  "bearingTokenSpan", "chestCountTokenSpan", "chestTokenSpans", "curveTokenSpans", "descriptionLineSpan", "destinationTokenSpan", "doorTokenSpan", "emissionTokenSpans", "fieldTokenSpans", "idTokenSpan", "keyTokenSpan", "meshTokenSpan", "modifierMaskTokenSpan",
  "intervalTokenSpan", "lastFieldSpans", "merchandiseFactionTokenSpans", "outerTerrainTokenSpan",
  "parameterTokenSpans", "passageCountTokenSpan", "passageTokenSpans", "payloadTokenSpans", "prefixTokenSpans", "rankCountTokenSpan", "ranksTokenSpans",
  "rawFieldTokenSpans", "rawHeaderTokenSpans", "rawTimingTokenSpans", "rawTriggerTokenSpans",
  "operandTokenSpans", "relationTokenSpans", "textTokenSpan", "tokenSpan", "tokenSpans", "timingTokenSpans", "angularTokenSpans", "valueTokenSpan", "nameTokenSpan",
]);
const TOKEN_SOURCE_SPAN_FIELDS = new Set(["entity", "slot", "value", "destination"]);
const OPERATION_TOKEN_SPAN_FIELDS = new Set(["opcode", "operandCount", "operands"]);

function isRecord(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }

function isSpanField(key, parentKey) {
  return SPAN_FIELDS.has(key)
    || (parentKey === "tokenSources" && TOKEN_SOURCE_SPAN_FIELDS.has(key))
    || (parentKey === "tokens" && OPERATION_TOKEN_SPAN_FIELDS.has(key));
}

function validPackedBlockCount(value, rows) {
  const match = /^(\d+)@([1-9]\d*):([1-9]\d*)$/.exec(value ?? "");
  if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) !== rows?.length) return false;
  const start = Number(match[2]), end = Number(match[3]);
  return end > start && end - start === match[1].length;
}

function validPackedOperationRows(rows, line) {
  return Array.isArray(rows) && rows.every((operation) => {
    if (!Array.isArray(operation) || operation.length !== 5 || operation[0] !== line
      || typeof operation[1] !== "string" || !/^-?\d+$/.test(operation[1]) || !Number.isSafeInteger(Number(operation[1]))
      || typeof operation[2] !== "string" || !/^\d+$/.test(operation[2]) || !Number.isSafeInteger(Number(operation[2]))
      || !Array.isArray(operation[3]) || operation[3].length !== Number(operation[2])
      || operation[3].some((operand) => typeof operand !== "string" || !/^-?\d+$/.test(operand))
      || typeof operation[4] !== "string") return false;
    const spans = operation[4].split(";").map((pair) => {
      const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(pair);
      const start = match ? Number(match[1]) : NaN, end = match ? Number(match[2]) : NaN;
      return Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end > start ? [start, end] : null;
    });
    const raw = [operation[1], operation[2], ...operation[3]];
    return spans.length === raw.length && spans.every((span, index) => span && span[1] - span[0] === raw[index].length);
  });
}

function encodeColumnSpan(value, field) {
  if (!isRecord(value) || !Number.isSafeInteger(value.startColumn) || value.startColumn < 1
    || !Number.isSafeInteger(value.endColumn) || value.endColumn <= value.startColumn) {
    throw new Error(`Malformed token span in ModuleDictionary field '${field}'.`);
  }
  return `${value.startColumn}:${value.endColumn}`;
}

function decodeColumnSpan(value, field, spanCache = null) {
  const match = typeof value === "string" ? /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(value) : null;
  const startColumn = match ? Number(match[1]) : NaN;
  const endColumn = match ? Number(match[2]) : NaN;
  if (!match || !Number.isSafeInteger(startColumn) || startColumn < 1
    || !Number.isSafeInteger(endColumn) || endColumn <= startColumn) {
    throw new Error(`Malformed compact token span in ModuleDictionary field '${field}'.`);
  }
  if (!spanCache) return { startColumn, endColumn };
  const key = `${startColumn}:${endColumn}`;
  if (!spanCache.has(key)) spanCache.set(key, Object.freeze({ startColumn, endColumn }));
  return spanCache.get(key);
}

/** Decode the node-bounded named spans used by portable conversation projections. */
export function decodeCompactTokenSpanPairs(value) {
  if (typeof value !== "string" || !value) throw new Error("Malformed compact token span pairs.");
  const spans = Object.create(null);
  for (const entry of value.split(";")) {
    const match = /^([A-Za-z][A-Za-z0-9_]*)=((?:0|[1-9]\d*):(?:0|[1-9]\d*))$/.exec(entry);
    if (!match || Object.hasOwn(spans, match[1])) throw new Error("Malformed compact token span pairs.");
    spans[match[1]] = decodeColumnSpan(match[2], match[1]);
  }
  return spans;
}

function transformColumnSpanTree(value, field, direction, spanCache) {
  if (direction === "encode" && isRecord(value) && Object.hasOwn(value, "startColumn") && Object.hasOwn(value, "endColumn")) return encodeColumnSpan(value, field);
  if (direction === "decode" && typeof value === "string") return decodeColumnSpan(value, field, spanCache);
  if (Array.isArray(value)) return value.map((child) => transformColumnSpanTree(child, field, direction, spanCache));
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, transformColumnSpanTree(child, field, direction, spanCache)]));
  throw new Error(`Malformed token span collection in ModuleDictionary field '${field}'.`);
}

function transformSpanField(value, field, direction, spanCache) {
  if (value === null) return null;
  const plural = field.endsWith("Spans") || field === "operands";
  return plural
    ? transformColumnSpanTree(value, field, direction, spanCache)
    : direction === "encode" ? encodeColumnSpan(value, field) : decodeColumnSpan(value, field, spanCache);
}

function transformSpanFields(value, direction, parentKey = null, spanCache = new Map()) {
  if (Array.isArray(value)) return value.map((child) => transformSpanFields(child, direction, parentKey, spanCache));
  if (!isRecord(value)) return value;
  const transformed = Object.create(Object.getPrototypeOf(value));
  for (const [key, child] of Object.entries(value)) {
    transformed[key] = isSpanField(key, parentKey)
      ? transformSpanField(child, key, direction, spanCache)
      : transformSpanFields(child, direction, key, spanCache);
  }
  return transformed;
}

function assertDictionaryShape(dictionary) {
  if (!isRecord(dictionary) || dictionary.format !== FORMAT || dictionary.formatVersion !== FORMAT_VERSION) throw new Error("Unsupported ModuleDictionary format/version.");
  if (typeof dictionary.generatorVersion !== "string" || !isRecord(dictionary.module) || !isRecord(dictionary.entities)) throw new Error("Malformed ModuleDictionary header.");
  if (!(typeof dictionary.module.name === "string" || dictionary.module.name === null) || !(typeof dictionary.module.fingerprint === "string" || dictionary.module.fingerprint === null) || !Array.isArray(dictionary.module.files)) throw new Error("Malformed ModuleDictionary module identity.");
  for (const field of ARRAY_FIELDS) if (!Array.isArray(dictionary[field])) throw new Error(`Malformed ModuleDictionary '${field}' collection.`);
  if (!Array.isArray(dictionary.diagnostics) && !isRecord(dictionary.diagnostics)) throw new Error("Malformed ModuleDictionary diagnostics.");
  const validatePackedTriggerSource = (entityField, fileName, kind) => {
    const packed = dictionary.entities[entityField];
    if (packed === undefined) return;
    let rows;
    try { rows = JSON.parse(packed); } catch { throw new Error(`Malformed packed ${fileName} source data.`); }
    const table = dictionary.module.files.find((file) => file.name === fileName);
    if (!Array.isArray(rows) || !table || table.status !== "parsed" || rows.length !== table.recordCount) throw new Error(`Malformed packed ${fileName} source data.`);
    const span = (value) => {
      const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(value ?? "");
      const start = match ? Number(match[1]) : NaN, end = match ? Number(match[2]) : NaN;
      return Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end > start ? [start, end] : null;
    };
    const count = (value, rowCount) => {
      const match = /^(\d+)@([1-9]\d*):([1-9]\d*)$/.exec(value ?? "");
      if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) !== rowCount) return false;
      const start = Number(match[2]), end = Number(match[3]);
      return Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start && end - start === match[1].length;
    };
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      if (kind === "simple") {
        if (!Array.isArray(row) || row.length !== 6 || row[0] !== index || !Number.isSafeInteger(row[1]) || row[1] < 1
          || typeof row[2] !== "string" || !Number.isFinite(Number(row[2])) || span(row[3])?.[1] - span(row[3])?.[0] !== row[2].length
          || !Array.isArray(row[5]) || !count(row[4], row[5].length) || !validPackedOperationRows(row[5], row[1])) throw new Error(`Malformed packed ${fileName} trigger source data.`);
      } else {
        if (!Array.isArray(row) || row.length !== 8 || row[0] !== index || !Number.isSafeInteger(row[1]) || row[1] < 1
          || !Array.isArray(row[2]) || row[2].length !== 3 || row[2].some((value) => typeof value !== "string" || !Number.isFinite(Number(value)))
          || typeof row[3] !== "string" || row[3].split(";").length !== 3 || row[3].split(";").some((value, spanIndex) => {
            const pair = span(value);
            return !pair || pair[1] - pair[0] !== row[2][spanIndex].length;
          })
          || !Array.isArray(row[6]) || !Array.isArray(row[7])
          || !count(row[4], row[6].length) || !count(row[5], row[7].length)
          || !validPackedOperationRows(row[6], row[1]) || !validPackedOperationRows(row[7], row[1])) throw new Error(`Malformed packed ${fileName} trigger source data.`);
      }
    }
  };
  validatePackedTriggerSource("simpleTriggersSourceJson", "simple_triggers.txt", "simple");
  validatePackedTriggerSource("triggersSourceJson", "triggers.txt", "regular");
  if (dictionary.entities.scriptsOperationSourceJson !== undefined) {
    let scriptSource;
    try { scriptSource = JSON.parse(dictionary.entities.scriptsOperationSourceJson); }
    catch { throw new Error("Malformed packed script operation source data."); }
    const scripts = dictionary.scripts ?? [];
    const table = dictionary.module.files.find((file) => file.name === "scripts.txt");
    if (!Array.isArray(scriptSource) || !table || table.status !== "parsed" || scriptSource.length !== table.recordCount || scriptSource.length !== scripts.length) {
      throw new Error("Malformed packed script operation source data.");
    }
    for (let index = 0; index < scripts.length; index += 1) {
      const row = scriptSource[index], script = scripts[index];
      const headerSpans = typeof row?.[5] === "string" ? row[5].split(";").map((pair) => {
        const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(pair);
        const start = match ? Number(match[1]) : NaN, end = match ? Number(match[2]) : NaN;
        return Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end > start ? [start, end] : null;
      }) : [];
      if (!Array.isArray(row) || row.length !== 8 || row[0] !== index || row[0] !== script.index
        || !Number.isSafeInteger(row[1]) || row[1] < 1 || !Number.isSafeInteger(row[2]) || row[2] <= row[1]
        || typeof row[3] !== "string" || row[3] !== script.id
        || typeof row[4] !== "string" || !/^-?(?:\d+|\d+\.\d+)$/.test(row[4])
        || !Array.isArray(script.outgoingCalls) || !Array.isArray(script.unresolvedCalls)
        || !Number.isSafeInteger(script.operationCount) || script.operationCount < 0
        || !validPackedBlockCount(row[6], row[7]) || row[7].length !== script.operationCount
        || !validPackedOperationRows(row[7], row[2]) || headerSpans.length !== 2
        || headerSpans.some((span) => !span) || headerSpans[0][1] - headerSpans[0][0] !== row[3].length
        || headerSpans[1][1] - headerSpans[1][0] !== row[4].length) {
        throw new Error("Malformed packed script operation rows, count token or header spans.");
      }
    }
  }
  if (dictionary.entities.variableUsesSourceJson !== undefined) {
    let usageRows;
    try { usageRows = JSON.parse(dictionary.entities.variableUsesSourceJson); }
    catch { throw new Error("Malformed packed variable-use source data."); }
    const entities = dictionary.entities.variable_uses ?? [];
    const table = dictionary.module.files.find((file) => file.name === "variable_uses.txt");
    if (!Array.isArray(usageRows) || !table || table.status !== "parsed" || usageRows.length !== table.recordCount || usageRows.length !== entities.length) {
      throw new Error("Malformed packed variable-use source data.");
    }
    for (let index = 0; index < usageRows.length; index += 1) {
      const row = usageRows[index], entity = entities[index];
      const span = typeof row?.[4] === "string" ? /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(row[4])?.slice(1).map(Number) : null;
      if (!Array.isArray(row) || row.length !== 5 || row[0] !== index || row[0] !== entity.index
        || !Number.isSafeInteger(row[1]) || row[1] < 1 || row[1] !== entity.sourceLine
        || !Number.isSafeInteger(row[2]) || row[2] < 0 || row[2] !== entity.uses
        || typeof row[3] !== "string" || row[3] !== entity.raw
        || !span || span[0] < 1 || span[1] <= span[0] || span[1] - span[0] !== String(row[2]).length
        || row[4] !== entity.fieldTokenSpanPairs) throw new Error("Malformed packed variable-use row or token span.");
    }
  }
  if (dictionary.entities.tagUsesSourceJson !== undefined) {
    let usageRows;
    try { usageRows = JSON.parse(dictionary.entities.tagUsesSourceJson); }
    catch { throw new Error("Malformed packed tag-use source data."); }
    const entities = dictionary.entities.tag_uses ?? [];
    const table = dictionary.module.files.find((file) => file.name === "tag_uses.txt");
    if (!Array.isArray(usageRows) || !table || table.status !== "parsed" || usageRows.length !== table.recordCount || usageRows.length !== entities.length) {
      throw new Error("Malformed packed tag-use source data.");
    }
    for (let index = 0; index < usageRows.length; index += 1) {
      const row = usageRows[index], entity = entities[index];
      if (!Array.isArray(row) || row.length !== 4 || row[0] !== index || row[0] !== entity.index
        || !Number.isSafeInteger(row[1]) || row[1] < 1 || row[1] !== entity.sourceLine
        || typeof row[2] !== "string" || row[2] !== entity.raw || !Array.isArray(row[3]) || row[3].length !== entity.entryCount) {
        throw new Error("Malformed packed tag-use row.");
      }
      const rawTokens = row[2].split(";").map((token) => token.trim()).filter(Boolean);
      if (rawTokens.length !== row[3].length) throw new Error("Malformed packed tag-use entries.");
      for (let entryIndex = 0; entryIndex < row[3].length; entryIndex += 1) {
        const entry = row[3][entryIndex], tokens = rawTokens[entryIndex].split(/\s+/);
        if (!Array.isArray(entry) || entry.length !== 5 || tokens.length !== 3
          || entry.slice(0, 3).some((value, fieldIndex) => !Number.isSafeInteger(value) || !/^-?\d+$/.test(tokens[fieldIndex]) || String(value) !== tokens[fieldIndex])
          || entry[3] !== rawTokens[entryIndex] || typeof entry[4] !== "string") throw new Error("Malformed packed tag-use entry.");
        const spans = entry[4].split(";").map((pair) => {
          const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(pair);
          const start = match ? Number(match[1]) : NaN, end = match ? Number(match[2]) : NaN;
          return Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end > start ? [start, end] : null;
        });
        if (spans.length !== 3 || spans.some((span, fieldIndex) => !span || span[1] - span[0] !== tokens[fieldIndex].length)
          || spans.some((span, fieldIndex) => fieldIndex > 0 && span[0] < spans[fieldIndex - 1][1])) throw new Error("Malformed packed tag-use token spans.");
      }
    }
  }
  for (const troop of dictionary.entities.troops ?? []) {
    if (troop?.rawHeaderTokenSpans !== undefined && troop.rawHeaderFields !== undefined) {
      const fields = troop.rawHeaderFields;
      const spans = troop.rawHeaderTokenSpans;
      if (!Array.isArray(fields) || !Array.isArray(spans) || fields.length !== spans.length
        || spans.some((span, index) => {
          const pair = typeof span === "string" ? /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(span)?.slice(1).map(Number)
            : isRecord(span) ? [span.startColumn, span.endColumn] : null;
          return !pair || !Number.isSafeInteger(pair[0]) || pair[0] < 1 || !Number.isSafeInteger(pair[1])
            || pair[1] <= pair[0] || pair[1] - pair[0] !== String(fields[index]).length;
        })) throw new Error("Malformed troop header token spans.");
      for (const [fieldIndex, projection] of [[0, "id"], [1, "name"], [2, "namePlural"]]) {
        if (fields[fieldIndex] !== undefined && Object.hasOwn(troop, projection) && troop[projection] !== fields[fieldIndex]) {
          throw new Error(`Troop ${projection} projection disagrees with its raw header token.`);
        }
      }
      if (fields[4] !== undefined && Object.hasOwn(troop, "flags")
        && (!/^-?\d+$/.test(String(fields[4])) || !Number.isSafeInteger(Number(fields[4])) || troop.flags !== Number(fields[4]))) {
        throw new Error("Troop flags projection disagrees with its raw header token.");
      }
      if (fields.length > 7 && troop.staticFactionIndex !== null && troop.staticFactionIndex !== undefined
        && (!/^-?\d+$/.test(String(fields[7])) || !Number.isSafeInteger(Number(fields[7])) || troop.staticFactionIndex !== Number(fields[7]))) {
        throw new Error("Troop static faction projection disagrees with its raw header token.");
      }
    }
    if (troop?.payloadTokenSpanPairs === undefined) continue;
    if (!Array.isArray(troop.rawPayloadRows) || !Array.isArray(troop.payloadTokenSpanPairs) || troop.rawPayloadRows.length !== troop.payloadTokenSpanPairs.length) throw new Error("Malformed troop payload token-span rows.");
    for (let rowIndex = 0; rowIndex < troop.rawPayloadRows.length; rowIndex += 1) {
      const rawRow = troop.rawPayloadRows[rowIndex];
      const spans = troop.payloadTokenSpanPairs[rowIndex];
      const tokens = typeof rawRow === "string" ? [...rawRow.matchAll(/\S+/g)] : [];
      if (!Array.isArray(spans) || spans.length !== tokens.length || spans.some((span, tokenIndex) => span !== `${tokens[tokenIndex].index + 1}:${tokens[tokenIndex].index + tokens[tokenIndex][0].length + 1}`)) throw new Error("Malformed troop payload token span.");
    }
  }
  const dialogSpanFields = ["id", "speaker", "inputState", "text", "outputState", "voiceover"];
  for (const dialog of dictionary.entities.conversation ?? []) {
    if (dialog?.fieldTokenSpanPairs === undefined) continue;
    const spans = decodeCompactTokenSpanPairs(dialog.fieldTokenSpanPairs);
    if (Object.keys(spans).length !== dialogSpanFields.length || dialogSpanFields.some((field) => !Object.hasOwn(spans, field))) throw new Error("Malformed portable conversation token span fields.");
  }
  const skillSpanFields = ["id", "name", "attribute", "maxLevel", "description"];
  for (const skill of dictionary.entities.skills ?? []) {
    if (skill?.fieldTokenSpanPairs === undefined && skill?.rawFieldsJson === undefined) continue;
    const spans = decodeCompactTokenSpanPairs(skill.fieldTokenSpanPairs);
    let rawFields;
    try { rawFields = JSON.parse(skill.rawFieldsJson); }
    catch { throw new Error("Malformed portable skill raw fields."); }
    if (!Array.isArray(rawFields) || rawFields.length !== skillSpanFields.length || rawFields.some((field) => typeof field !== "string")
      || Object.keys(spans).length !== skillSpanFields.length || skillSpanFields.some((field, index) => !Object.hasOwn(spans, field)
        || spans[field].endColumn - spans[field].startColumn !== rawFields[index].length)) throw new Error("Malformed portable skill token spans.");
    if (rawFields[0] !== skill.id || rawFields[1] !== skill.name || !/^-?\d+$/.test(rawFields[2])
      || !Number.isSafeInteger(Number(rawFields[2])) || Number(rawFields[2]) !== skill.attribute
      || !/^-?\d+$/.test(rawFields[3]) || !Number.isSafeInteger(Number(rawFields[3])) || Number(rawFields[3]) !== skill.maxLevel
      || rawFields[4] !== skill.description) throw new Error("Portable skill projection disagrees with its raw fields.");
  }
  for (const track of dictionary.entities.music ?? []) {
    if (track?.fieldTokenSpanPairs === undefined) continue;
    const spans = decodeCompactTokenSpanPairs(track.fieldTokenSpanPairs);
    if (!Array.isArray(track.fields) || track.fields.length !== 3 || Object.keys(spans).length !== track.fields.length
      || track.fields.some((field, index) => typeof field !== "string" || !Object.hasOwn(spans, `f${index}`)
        || spans[`f${index}`].endColumn - spans[`f${index}`].startColumn !== field.length)) {
      throw new Error("Malformed portable music token spans.");
    }
  }
  for (const entry of dictionary.entities.quick_strings ?? []) {
    if (entry?.fieldTokenSpanPairs === undefined) continue;
    const spans = decodeCompactTokenSpanPairs(entry.fieldTokenSpanPairs);
    if (Object.keys(spans).length !== 2 || !Object.hasOwn(spans, "id") || !Object.hasOwn(spans, "text")
      || typeof entry.id !== "string" || typeof entry.text !== "string"
      || spans.id.endColumn - spans.id.startColumn !== entry.id.length
      || spans.text.endColumn - spans.text.startColumn !== entry.text.length) {
      throw new Error("Malformed portable quick-string token spans.");
    }
  }
  for (const state of dictionary.entities.dialog_states ?? []) {
    if (state?.fieldTokenSpanPairs === undefined) continue;
    const spans = decodeCompactTokenSpanPairs(state.fieldTokenSpanPairs);
    if (Object.keys(spans).length !== 1 || !Object.hasOwn(spans, "id")
      || typeof state.id !== "string" || spans.id.endColumn - spans.id.startColumn !== state.id.length) {
      throw new Error("Malformed portable dialog-state token spans.");
    }
  }
  for (const sample of dictionary.entities.sound_samples ?? []) {
    const hasRawFields = sample?.rawFieldsJson !== undefined;
    const hasSpans = sample?.fieldTokenSpanPairs !== undefined;
    if (!hasRawFields && !hasSpans) continue;
    if (!hasRawFields || !hasSpans || typeof sample.rawFieldsJson !== "string") throw new Error("Malformed portable sound-sample token lineage.");
    let rawFields;
    try { rawFields = JSON.parse(sample.rawFieldsJson); } catch { throw new Error("Malformed portable sound-sample raw fields."); }
    const spans = decodeCompactTokenSpanPairs(sample.fieldTokenSpanPairs);
    if (!Array.isArray(rawFields) || rawFields.length !== 2 || rawFields.some((field) => typeof field !== "string")
      || Object.keys(spans).length !== 2 || rawFields.some((field, index) => !Object.hasOwn(spans, `f${index}`)
        || spans[`f${index}`].endColumn - spans[`f${index}`].startColumn !== field.length)
      || rawFields[0] !== sample.file || !/^-?\d+$/.test(rawFields[1])
      || !Number.isSafeInteger(Number(rawFields[1])) || Number(rawFields[1]) !== sample.flags) {
      throw new Error("Portable sound-sample projection disagrees with its raw fields.");
    }
  }
  for (const sound of dictionary.entities.sounds ?? []) {
    const hasRawFields = sound?.rawFieldsJson !== undefined;
    const hasSpans = sound?.fieldTokenSpanPairs !== undefined;
    if (!hasRawFields && !hasSpans) continue;
    if (!hasRawFields || !hasSpans || typeof sound.rawFieldsJson !== "string") throw new Error("Malformed portable sound token lineage.");
    let rawFields;
    try { rawFields = JSON.parse(sound.rawFieldsJson); } catch { throw new Error("Malformed portable sound raw fields."); }
    const spans = decodeCompactTokenSpanPairs(sound.fieldTokenSpanPairs);
    if (!Array.isArray(rawFields) || rawFields.length !== 3 + sound.variantCount * 2 || rawFields.some((field) => typeof field !== "string")
      || Object.keys(spans).length !== rawFields.length || rawFields.some((field, index) => !Object.hasOwn(spans, `f${index}`)
        || spans[`f${index}`].endColumn - spans[`f${index}`].startColumn !== field.length)
      || rawFields[0] !== sound.id || !/^-?\d+$/.test(rawFields[1]) || !Number.isSafeInteger(Number(rawFields[1])) || Number(rawFields[1]) !== sound.flags
      || !/^-?\d+$/.test(rawFields[2]) || !Number.isSafeInteger(Number(rawFields[2])) || Number(rawFields[2]) !== sound.variantCount) {
      throw new Error("Portable sound projection disagrees with its raw fields.");
    }
  }
  for (const skin of dictionary.entities.skins ?? []) {
    const hasRawLines = skin?.rawLinesJson !== undefined;
    const hasSpans = skin?.tokenSpansByLineJson !== undefined;
    if (!hasRawLines && !hasSpans) continue;
    if (!hasRawLines || !hasSpans || typeof skin.rawLinesJson !== "string" || typeof skin.tokenSpansByLineJson !== "string") throw new Error("Malformed portable skin token lineage.");
    let rawLines, spansByLine;
    try { rawLines = JSON.parse(skin.rawLinesJson); spansByLine = JSON.parse(skin.tokenSpansByLineJson); }
    catch { throw new Error("Malformed portable skin source rows."); }
    if (!Array.isArray(rawLines) || !rawLines.every((line) => typeof line === "string")
      || !Array.isArray(spansByLine) || !Number.isSafeInteger(skin.sourceLine) || skin.sourceLine < 1) throw new Error("Malformed portable skin source rows.");
    const mappedLines = new Set();
    for (const row of spansByLine) {
      if (!isRecord(row) || !Number.isSafeInteger(row.line) || row.line < skin.sourceLine
        || row.line >= skin.sourceLine + rawLines.length || mappedLines.has(row.line)
        || !Array.isArray(row.tokenSpans)) throw new Error("Malformed portable skin line spans.");
      mappedLines.add(row.line);
      const rawLine = rawLines[row.line - skin.sourceLine];
      const tokens = rawLine.match(/\S+/g) ?? [];
      if (tokens.length !== row.tokenSpans.length) throw new Error("Portable skin token spans do not cover the raw line.");
      let previousEnd = 0;
      for (const [index, span] of row.tokenSpans.entries()) {
        if (!isRecord(span) || !Number.isSafeInteger(span.startColumn) || span.startColumn <= previousEnd
          || !Number.isSafeInteger(span.endColumn) || span.endColumn <= span.startColumn
          || span.endColumn > rawLine.length + 1
          || rawLine.slice(span.startColumn - 1, span.endColumn - 1) !== tokens[index]) throw new Error("Portable skin token span disagrees with its source row.");
        previousEnd = span.endColumn;
      }
      if (row.line === skin.sourceLine && (tokens[0] !== skin.id || tokens[1] !== skin.flags)) throw new Error("Portable skin identity disagrees with its source header.");
    }
    for (let index = 0; index < rawLines.length; index += 1) {
      if ((rawLines[index].match(/\S+/g) ?? []).length && !mappedLines.has(skin.sourceLine + index)) throw new Error("Portable skin source row is missing token spans.");
    }
    if (skin.rawConstraintsJson !== undefined || skin.beardCountSourceLine !== undefined) {
      if (typeof skin.rawConstraintsJson !== "string" || !Number.isSafeInteger(skin.beardCountSourceLine)
        || skin.beardCountSourceLine < skin.sourceLine || skin.beardCountSourceLine >= skin.sourceLine + rawLines.length) throw new Error("Malformed portable skin derived source data.");
      let constraints;
      try { constraints = JSON.parse(skin.rawConstraintsJson); } catch { throw new Error("Malformed portable skin constraints."); }
      if (!Array.isArray(constraints) || constraints.length !== skin.constraintCount || constraints.some((row) => !Array.isArray(row)
        || row.some((field) => typeof field !== "string") || row.length < 3 || !/^-?\d+$/.test(row[2])
        || row.length !== 3 + Number(row[2]) * 2)) throw new Error("Portable skin constraints disagree with their declared count.");
      const beardTokens = (rawLines[skin.beardCountSourceLine - skin.sourceLine].match(/\S+/g) ?? []);
      if (beardTokens.length !== 1 || !/^-?\d+$/.test(beardTokens[0]) || Number(beardTokens[0]) !== skin.beardMeshCount) throw new Error("Portable skin beard count disagrees with its source line.");
    }
  }
  for (const action of dictionary.entities.actions ?? []) {
    if (action?.framesJson !== undefined) {
      if (typeof action.framesJson !== "string" || !Number.isSafeInteger(action.frameCount) || action.frameCount < 0
        || !Number.isSafeInteger(action.sourceLine) || action.sourceLine < 1) throw new Error("Malformed portable action frame source data.");
      let frames;
      try { frames = JSON.parse(action.framesJson); } catch { throw new Error("Malformed portable action frame JSON."); }
      if (!Array.isArray(frames) || frames.length !== action.frameCount) throw new Error("Portable action frame count disagrees with its source rows.");
      for (const [frameIndex, frame] of frames.entries()) {
        if (!Array.isArray(frame) || frame.length !== 3 || !Number.isSafeInteger(frame[0]) || frame[0] <= action.sourceLine
          || !Array.isArray(frame[1]) || frame[1].length !== 10 || frame[1].some((field) => typeof field !== "string")
          || !Array.isArray(frame[2]) || frame[2].length !== frame[1].length) throw new Error("Malformed portable action frame row.");
        let previousEnd = 0;
        for (const [tokenIndex, packedSpan] of frame[2].entries()) {
          const match = /^([1-9]\d*):([1-9]\d*)$/.exec(packedSpan ?? "");
          if (!match) throw new Error("Malformed portable action frame token span.");
          const start = Number(match[1]), end = Number(match[2]);
          if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start <= previousEnd || end <= start
            || end - start !== frame[1][tokenIndex].length) throw new Error("Portable action frame token span disagrees with its raw token.");
          previousEnd = end;
        }
        if (frameIndex > 0 && frame[0] <= frames[frameIndex - 1][0]) throw new Error("Portable action frame source lines are out of order.");
      }
    }
    const hasRawHeader = action?.rawHeaderFieldsJson !== undefined;
    const hasSpans = action?.fieldTokenSpanPairs !== undefined;
    if (!hasRawHeader && !hasSpans) continue;
    if (!hasRawHeader || !hasSpans || typeof action.rawHeaderFieldsJson !== "string") throw new Error("Malformed portable action header token lineage.");
    let rawFields;
    try { rawFields = JSON.parse(action.rawHeaderFieldsJson); } catch { throw new Error("Malformed portable action raw header fields."); }
    const fieldNames = ["id", "flags", "type", "frameCount"].slice(0, rawFields?.length);
    const spans = decodeCompactTokenSpanPairs(action.fieldTokenSpanPairs);
    if (!Array.isArray(rawFields) || (rawFields.length !== 3 && rawFields.length !== 4)
      || rawFields.some((field) => typeof field !== "string")
      || Object.keys(spans).length !== rawFields.length
      || fieldNames.some((field, index) => !Object.hasOwn(spans, field)
        || spans[field].endColumn - spans[field].startColumn !== rawFields[index].length)
      || rawFields[0] !== action.id || rawFields[1] !== action.flags || rawFields[2] !== action.type
      || (rawFields.length === 3 && action.id !== "none")
      || (rawFields.length === 4 && (!/^-?\d+$/.test(rawFields[3]) || !Number.isSafeInteger(Number(rawFields[3])) || Number(rawFields[3]) !== action.frameCount))) {
      throw new Error("Portable action projection disagrees with its raw header fields.");
    }
  }
  for (const presentation of dictionary.entities.presentations ?? []) {
    const hasRawHeader = presentation?.rawHeaderFieldsJson !== undefined;
    const hasSpans = presentation?.fieldTokenSpanPairs !== undefined;
    if (!hasRawHeader && !hasSpans) continue;
    if (!hasRawHeader || !hasSpans || typeof presentation.rawHeaderFieldsJson !== "string") throw new Error("Malformed portable presentation header token lineage.");
    let rawFields;
    try { rawFields = JSON.parse(presentation.rawHeaderFieldsJson); } catch { throw new Error("Malformed portable presentation raw header fields."); }
    const names = ["id", "flags", "mesh", "triggerCount"];
    const spans = decodeCompactTokenSpanPairs(presentation.fieldTokenSpanPairs);
    if (!Array.isArray(rawFields) || rawFields.length !== names.length || rawFields.some((field) => typeof field !== "string")
      || Object.keys(spans).length !== names.length || names.some((field, index) => !Object.hasOwn(spans, field)
        || spans[field].endColumn - spans[field].startColumn !== rawFields[index].length)
      || rawFields[0] !== presentation.id || !/^-?\d+$/.test(rawFields[1]) || !Number.isSafeInteger(Number(rawFields[1])) || Number(rawFields[1]) !== presentation.flags
      || !/^-?\d+$/.test(rawFields[2]) || !Number.isSafeInteger(Number(rawFields[2])) || Number(rawFields[2]) !== presentation.mesh
      || !/^-?\d+$/.test(rawFields[3]) || !Number.isSafeInteger(Number(rawFields[3])) || Number(rawFields[3]) !== presentation.triggerCount) {
      throw new Error("Portable presentation projection disagrees with its raw header fields.");
    }
  }
  for (const mission of dictionary.entities.mission_templates ?? []) {
    const hasHeader = mission?.rawHeaderFieldsJson !== undefined;
    const hasHeaderSpans = mission?.fieldTokenSpanPairs !== undefined;
    const hasDescriptionSpan = mission?.descriptionSourceLineTokenSpan !== undefined;
    if (!hasHeader && !hasHeaderSpans && !hasDescriptionSpan) continue;
    if (!hasHeader || !hasHeaderSpans || !hasDescriptionSpan || typeof mission.rawHeaderFieldsJson !== "string"
      || typeof mission.descriptionSourceLineTokenSpan !== "string") throw new Error("Malformed portable mission-template token lineage.");
    let rawFields;
    try { rawFields = JSON.parse(mission.rawHeaderFieldsJson); } catch { throw new Error("Malformed portable mission-template raw header fields."); }
    const names = ["id", "displayId", "flags", "type"];
    const spans = decodeCompactTokenSpanPairs(mission.fieldTokenSpanPairs);
    const descriptionSpanParts = mission.descriptionSourceLineTokenSpan.split(":").map(Number);
    const [descriptionLine, descriptionStart, descriptionEnd] = descriptionSpanParts;
    if (!Array.isArray(rawFields) || rawFields.length !== names.length || rawFields.some((field) => typeof field !== "string")
      || Object.keys(spans).length !== names.length || names.some((field, index) => !Object.hasOwn(spans, field)
        || spans[field].endColumn - spans[field].startColumn !== rawFields[index].length)
      || rawFields[0] !== mission.id || rawFields[1] !== mission.displayId
      || !/^-?\d+$/.test(rawFields[2]) || !Number.isSafeInteger(Number(rawFields[2])) || Number(rawFields[2]) !== mission.flags
      || !/^-?\d+$/.test(rawFields[3]) || !Number.isSafeInteger(Number(rawFields[3])) || Number(rawFields[3]) !== mission.type
      || descriptionSpanParts.length !== 3 || !Number.isSafeInteger(descriptionLine) || descriptionLine !== mission.sourceLine + 1
      || !Number.isSafeInteger(descriptionStart) || descriptionStart !== 1 || !Number.isSafeInteger(descriptionEnd)
      || descriptionEnd - descriptionStart !== mission.description.length) {
      throw new Error("Portable mission-template projection disagrees with its raw source fields.");
    }
  }
  if (dictionary.entities.mission_templatesNestedSourceJson !== undefined) {
    let nested;
    try { nested = JSON.parse(dictionary.entities.mission_templatesNestedSourceJson); }
    catch { throw new Error("Malformed packed mission-template nested source data."); }
    const missions = dictionary.entities.mission_templates ?? [];
    if (!Array.isArray(nested) || nested.length !== missions.length) throw new Error("Malformed packed mission-template nested source data.");
    const decodePairs = (value) => typeof value === "string" ? value.split(";").map((pair) => {
      const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(pair);
      const start = match ? Number(match[1]) : NaN, end = match ? Number(match[2]) : NaN;
      return Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end > start ? [start, end] : null;
    }) : [];
    const validRawSpans = (raw, pairs) => Array.isArray(raw) && pairs.length === raw.length
      && raw.every((token, index) => typeof token === "string" && pairs[index] && pairs[index][1] - pairs[index][0] === token.length);
    const validOperationBlocks = (blocks, countSources, line, count) => Array.isArray(blocks) && blocks.length === count
      && Array.isArray(countSources) && countSources.length === count
      && blocks.every((rows, index) => validPackedBlockCount(countSources[index], rows) && validPackedOperationRows(rows, line));
    for (let index = 0; index < missions.length; index += 1) {
      const row = nested[index], mission = missions[index];
      if (!Array.isArray(row) || row.length !== 3 || row[0] !== mission.index
        || !Array.isArray(row[1]) || row[1].length !== mission.entryGroupCount
        || !Array.isArray(row[2]) || row[2].length !== mission.triggerCount) throw new Error("Malformed packed mission-template nested source data.");
      for (let groupIndex = 0; groupIndex < row[1].length; groupIndex += 1) {
        const group = row[1][groupIndex];
        if (!Array.isArray(group) || group.length !== 4 || group[0] !== groupIndex || !Number.isSafeInteger(group[1]) || group[1] <= mission.sourceLine
          || !Array.isArray(group[2]) || group[2].length < 6 || group[2].some((field) => typeof field !== "string")
          || !/^\d+$/.test(group[2][5]) || group[2].length !== 6 + Number(group[2][5])
          || !validRawSpans(group[2], decodePairs(group[3]))) throw new Error("Malformed packed mission-template entry-group source data.");
      }
      for (let triggerIndex = 0; triggerIndex < row[2].length; triggerIndex += 1) {
        const trigger = row[2][triggerIndex];
        if (!Array.isArray(trigger) || trigger.length !== 5 || trigger[0] !== triggerIndex || !Number.isSafeInteger(trigger[1]) || trigger[1] <= mission.sourceLine
          || !Array.isArray(trigger[2]) || trigger[2].length !== 3 || trigger[2].some((field) => typeof field !== "string")
          || typeof trigger[3] !== "string") {
          throw new Error("Malformed packed mission-template trigger source data.");
        }
        const [timingSpans, ...countSources] = trigger[3].split("|");
        if (!validRawSpans(trigger[2], decodePairs(timingSpans))
          || !validOperationBlocks(trigger[4], countSources, trigger[1], 2)) throw new Error("Malformed packed mission-template trigger source data.");
      }
    }
  }
  if (dictionary.entities.scene_propsHeaderTokenLineageJson !== undefined) {
    let lineage;
    try { lineage = JSON.parse(dictionary.entities.scene_propsHeaderTokenLineageJson); }
    catch { throw new Error("Malformed packed scene-prop header token lineage."); }
    const records = dictionary.entities.scene_props ?? [];
    if (!Array.isArray(lineage) || lineage.length !== records.length) throw new Error("Malformed packed scene-prop header token lineage.");
    for (let index = 0; index < records.length; index += 1) {
      const row = lineage[index], prop = records[index];
      if (!Array.isArray(row) || row.length !== 4 || row[0] !== prop.index || row[1] !== prop.sourceLine
        || !Array.isArray(row[2]) || row[2].length !== 6 || row[2].some((field) => typeof field !== "string")
        || typeof row[3] !== "string") throw new Error("Malformed packed scene-prop header token lineage.");
      const spans = row[3].split(";").map((pair) => /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(pair)?.slice(1).map(Number));
      const raw = row[2];
      if (spans.length !== raw.length || spans.some((span, field) => !span || !Number.isSafeInteger(span[0]) || span[0] < 1
        || !Number.isSafeInteger(span[1]) || span[1] <= span[0] || span[1] - span[0] !== raw[field].length)
        || raw[0] !== prop.id || !/^-?\d+$/.test(raw[1]) || !Number.isSafeInteger(Number(raw[1])) || Number(raw[1]) !== prop.flags
        || !/^-?\d+$/.test(raw[2]) || !Number.isSafeInteger(Number(raw[2])) || Number(raw[2]) !== prop.hitPoints
        || raw[3] !== prop.mesh || raw[4] !== prop.body || !/^\d+$/.test(raw[5]) || Number(raw[5]) !== prop.triggerCount) {
        throw new Error("Packed scene-prop source fields disagree with projected entity values.");
      }
    }
  }
  if (dictionary.entities.scene_propsTriggerSourceJson !== undefined) {
    let triggerSource;
    try { triggerSource = JSON.parse(dictionary.entities.scene_propsTriggerSourceJson); }
    catch { throw new Error("Malformed packed scene-prop trigger source data."); }
    const records = dictionary.entities.scene_props ?? [];
    if (!Array.isArray(triggerSource) || triggerSource.length !== records.length) throw new Error("Malformed packed scene-prop trigger source data.");
    const decodeSpan = (value) => {
      const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(value ?? "");
      const start = match ? Number(match[1]) : NaN, end = match ? Number(match[2]) : NaN;
      return Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end > start ? [start, end] : null;
    };
    for (let index = 0; index < records.length; index += 1) {
      const row = triggerSource[index], prop = records[index];
      if (!Array.isArray(row) || row.length !== 2 || row[0] !== prop.index || !Array.isArray(row[1]) || row[1].length !== prop.triggerCount) throw new Error("Malformed packed scene-prop trigger source data.");
      for (let triggerIndex = 0; triggerIndex < row[1].length; triggerIndex += 1) {
        const trigger = row[1][triggerIndex];
        if (!Array.isArray(trigger) || trigger.length !== 5 || trigger[0] !== triggerIndex || !Number.isSafeInteger(trigger[1]) || trigger[1] <= prop.sourceLine
          || typeof trigger[2] !== "string" || !Number.isFinite(Number(trigger[2])) || typeof trigger[3] !== "string") throw new Error("Malformed packed scene-prop trigger source data.");
        const [intervalText, countText] = trigger[3].split("|");
        const intervalSpan = decodeSpan(intervalText);
        if (!intervalSpan || intervalSpan[1] - intervalSpan[0] !== trigger[2].length
          || !validPackedBlockCount(countText, trigger[4]) || !validPackedOperationRows(trigger[4], trigger[1])) throw new Error("Malformed packed scene-prop trigger interval or operations.");
      }
    }
  }
  if (dictionary.entities.presentationsTriggerSourceJson !== undefined) {
    let triggerSource;
    try { triggerSource = JSON.parse(dictionary.entities.presentationsTriggerSourceJson); }
    catch { throw new Error("Malformed packed presentation trigger source data."); }
    const records = dictionary.entities.presentations ?? [];
    if (!Array.isArray(triggerSource) || triggerSource.length !== records.length) throw new Error("Malformed packed presentation trigger source data.");
    const decodeSpan = (value) => {
      const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(value ?? "");
      const start = match ? Number(match[1]) : NaN, end = match ? Number(match[2]) : NaN;
      return Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end > start ? [start, end] : null;
    };
    for (let index = 0; index < records.length; index += 1) {
      const row = triggerSource[index], presentation = records[index];
      if (!Array.isArray(row) || row.length !== 2 || row[0] !== presentation.index || !Array.isArray(row[1]) || row[1].length !== presentation.triggerCount) throw new Error("Malformed packed presentation trigger source data.");
      for (let triggerIndex = 0; triggerIndex < row[1].length; triggerIndex += 1) {
        const trigger = row[1][triggerIndex];
        if (!Array.isArray(trigger) || trigger.length !== 5 || trigger[0] !== triggerIndex || !Number.isSafeInteger(trigger[1]) || trigger[1] <= presentation.sourceLine
          || typeof trigger[2] !== "string" || !Number.isFinite(Number(trigger[2])) || typeof trigger[3] !== "string") throw new Error("Malformed packed presentation trigger source data.");
        const [intervalText, countText] = trigger[3].split("|");
        const intervalSpan = decodeSpan(intervalText);
        if (!intervalSpan || intervalSpan[1] - intervalSpan[0] !== trigger[2].length
          || !validPackedBlockCount(countText, trigger[4]) || !validPackedOperationRows(trigger[4], trigger[1])) throw new Error("Malformed packed presentation trigger interval or operations.");
      }
    }
  }
  if (dictionary.entities.conversationMetadataJson !== undefined) {
    let metadata;
    try { metadata = JSON.parse(dictionary.entities.conversationMetadataJson); }
    catch { throw new Error("Malformed packed conversation metadata."); }
    const dialogs = dictionary.entities.conversation ?? [];
    if (!Array.isArray(metadata) || metadata.length !== dialogs.length) throw new Error("Malformed packed conversation metadata.");
    const fields = ["id", "speaker", "inputState", "text", "outputState", "voiceover"];
    for (let index = 0; index < dialogs.length; index += 1) {
      const row = metadata[index], dialog = dialogs[index];
      if (!Array.isArray(row) || row.length !== 9 || row[0] !== dialog.index || row[1] !== dialog.sourceLine
        || row[2] !== dialog.id || row[5] !== dialog.rawText || (row[5] === "NO_TEXT" ? dialog.text !== "" : dialog.text !== row[5])
        || !/^-?\d+$/.test(row[3]) || !Number.isSafeInteger(Number(row[3])) || Number(row[3]) !== dialog.speaker
        || !/^-?\d+$/.test(row[4]) || !Number.isSafeInteger(Number(row[4])) || Number(row[4]) !== dialog.inputState
        || !/^-?\d+$/.test(row[6]) || !Number.isSafeInteger(Number(row[6])) || Number(row[6]) !== dialog.outputState
        || row[7] !== (dialog.voiceover ?? "NO_VOICEOVER") || typeof row[8] !== "string") {
        throw new Error("Packed conversation metadata disagrees with projected dialog fields.");
      }
      const spans = decodeCompactTokenSpanPairs(row[8]);
      const raw = [row[2], row[3], row[4], row[5], row[6], row[7]];
      if (Object.keys(spans).length !== fields.length || fields.some((field, fieldIndex) => !Object.hasOwn(spans, field)
        || spans[field].endColumn - spans[field].startColumn !== raw[fieldIndex].length)) {
        throw new Error("Malformed packed conversation metadata token spans.");
      }
    }
  }
  if (dictionary.entities.conversationOperationSourceJson !== undefined) {
    let operationSource;
    try { operationSource = JSON.parse(dictionary.entities.conversationOperationSourceJson); }
    catch { throw new Error("Malformed packed conversation operation source data."); }
    const dialogs = dictionary.entities.conversation ?? [];
    if (!Array.isArray(operationSource) || operationSource.length !== dialogs.length) throw new Error("Malformed packed conversation operation source data.");
    for (let index = 0; index < dialogs.length; index += 1) {
      const row = operationSource[index], dialog = dialogs[index];
      if (!Array.isArray(row) || row.length !== 5 || row[0] !== dialog.index
        || !validPackedBlockCount(row[1], row[2]) || !validPackedOperationRows(row[2], dialog.sourceLine)
        || !validPackedBlockCount(row[3], row[4]) || !validPackedOperationRows(row[4], dialog.sourceLine)) {
        throw new Error("Malformed packed conversation operation blocks or count tokens.");
      }
    }
  }
  for (const faction of dictionary.entities.factions ?? []) {
    const hasTokenLineage = faction?.rawHeaderTokenSpans !== undefined
      || faction?.relationTokenSpans !== undefined
      || faction?.rankCountTokenSpan !== undefined
      || faction?.ranksTokenSpans !== undefined;
    if (!hasTokenLineage) continue;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    if (!Array.isArray(faction.rawHeaderFields) || faction.rawHeaderFields.length !== 4
      || !Array.isArray(faction.rawHeaderTokenSpans) || faction.rawHeaderTokenSpans.length !== 4
      || faction.rawHeaderTokenSpans.some((span, index) => !validSpan(span, faction.rawHeaderFields[index]))) {
      throw new Error("Malformed faction header token spans.");
    }
    if (!Array.isArray(faction.rawRelations) || !Array.isArray(faction.relationTokenSpans)
      || faction.rawRelations.length !== faction.relationTokenSpans.length
      || faction.relationTokenSpans.some((span, index) => !validSpan(span, faction.rawRelations[index]))) {
      throw new Error("Malformed faction relation token spans.");
    }
    if (!Array.isArray(faction.ranks) || !Array.isArray(faction.ranksTokenSpans)
      || faction.ranks.length !== faction.ranksTokenSpans.length
      || faction.ranksTokenSpans.some((span, index) => !validSpan(span, faction.ranks[index]))
      || !validSpan(faction.rankCountTokenSpan, String(faction.ranks.length))) {
      throw new Error("Malformed faction rank token spans.");
    }
  }
  for (const template of dictionary.entities.party_templates ?? []) {
    const hasTokenLineage = template?.idTokenSpan !== undefined || template?.nameTokenSpan !== undefined
      || template?.rawFieldTokenSpans !== undefined || template?.members?.some((member) => member?.tokenSpans !== undefined);
    if (!hasTokenLineage) continue;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    if (typeof template.id !== "string" || typeof template.name !== "string"
      || !validSpan(template.idTokenSpan, template.id) || !validSpan(template.nameTokenSpan, template.name)
      || !Array.isArray(template.rawFields) || template.rawFields.length !== 4
      || !Array.isArray(template.rawFieldTokenSpans) || template.rawFieldTokenSpans.length !== 4
      || template.rawFieldTokenSpans.some((span, index) => !validSpan(span, template.rawFields[index]))
      || !Array.isArray(template.members) || template.members.length !== 6) {
      throw new Error("Malformed party-template header or member spans.");
    }
    for (let index = 0; index < template.members.length; index += 1) {
      const member = template.members[index];
      const expectedWidth = member?.rawFields?.[0] === "-1" ? 1 : 4;
      if (member?.index !== index || !Array.isArray(member.rawFields) || member.rawFields.length !== expectedWidth
        || !Array.isArray(member.tokenSpans) || member.tokenSpans.length !== expectedWidth
        || member.tokenSpans.some((span, fieldIndex) => !validSpan(span, member.rawFields[fieldIndex]))) {
        throw new Error("Malformed party-template member token spans.");
      }
    }
  }
  for (const party of dictionary.entities.parties ?? []) {
    const hasTokenLineage = party?.rawFieldTokenSpans !== undefined || party?.bearingTokenSpan !== undefined
      || party?.memberCountFieldIndex !== undefined || party?.memberFieldStartIndex !== undefined || party?.memberFieldWidth !== undefined;
    if (!hasTokenLineage) continue;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    const memberCount = party?.memberCount;
    if (!Array.isArray(party.rawFields) || !Array.isArray(party.rawFieldTokenSpans)
      || party.rawFields.length !== party.rawFieldTokenSpans.length || party.rawFields.length < 22
      || party.rawFieldTokenSpans.some((span, index) => !validSpan(span, party.rawFields[index]))
      || !Number.isSafeInteger(memberCount) || memberCount < 0
      || party.memberCountFieldIndex !== 21 || party.memberFieldStartIndex !== 22 || party.memberFieldWidth !== 4
      || Number(party.rawFields[21]) !== memberCount || party.rawFields.length !== 22 + memberCount * 4
      || typeof party.rawBearing !== "string" || !validSpan(party.bearingTokenSpan, party.rawBearing)
      || !Number.isFinite(party.bearing) || !Object.is(Number(party.rawBearing), party.bearing)) {
      throw new Error("Malformed party record token spans or member tuple framing.");
    }
  }
  for (const quest of dictionary.entities.quests ?? []) {
    if (quest?.rawFieldTokenSpans === undefined) continue;
    const fields = quest.rawFields;
    const spans = quest.rawFieldTokenSpans;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    if (!Array.isArray(fields) || fields.length !== 4 || !Array.isArray(spans) || spans.length !== 4
      || spans.some((span, index) => !validSpan(span, fields[index]))
      || quest.id !== fields[0] || quest.title !== fields[1]
      || !Number.isSafeInteger(quest.flags) || Number(fields[2]) !== quest.flags || quest.description !== fields[3]) {
      throw new Error("Malformed quest definition token spans or raw fields.");
    }
  }
  for (const page of dictionary.entities.info_pages ?? []) {
    if (page?.rawFieldTokenSpans === undefined) continue;
    const fields = page.rawFields;
    const spans = page.rawFieldTokenSpans;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    if (!Array.isArray(fields) || fields.length !== 3 || !Array.isArray(spans) || spans.length !== 3
      || spans.some((span, index) => !validSpan(span, fields[index]))
      || page.id !== fields[0] || page.title !== fields[1] || page.text !== fields[2]) {
      throw new Error("Malformed information-page token spans or raw fields.");
    }
  }
  for (const entry of dictionary.entities.strings ?? []) {
    if (entry?.rawFieldTokenSpans === undefined) continue;
    const fields = entry.rawFields;
    const spans = entry.rawFieldTokenSpans;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    if (!Array.isArray(fields) || fields.length !== 2 || !Array.isArray(spans) || spans.length !== 2
      || spans.some((span, index) => !validSpan(span, fields[index]))
      || entry.id !== fields[0] || entry.text !== fields[1]) {
      throw new Error("Malformed string-table token spans or raw fields.");
    }
  }
  for (const scene of dictionary.entities.scenes ?? []) {
    const hasTokenLineage = scene?.rawHeaderTokenSpans !== undefined || scene?.passageTokenSpans !== undefined
      || scene?.passageCountTokenSpan !== undefined || scene?.chestTokenSpans !== undefined
      || scene?.chestCountTokenSpan !== undefined || scene?.outerTerrainTokenSpan !== undefined;
    if (!hasTokenLineage) continue;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    const validList = (values, spans) => Array.isArray(values) && Array.isArray(spans)
      && values.length === spans.length && spans.every((span, index) => validSpan(span, values[index]));
    if (!Array.isArray(scene.rawHeader) || scene.rawHeader.length !== 11
      || !Array.isArray(scene.rawHeaderTokenSpans) || scene.rawHeaderTokenSpans.length !== 11
      || scene.rawHeaderTokenSpans.some((span, index) => !validSpan(span, scene.rawHeader[index]))
      || scene.id !== scene.rawHeader[0] || scene.displayName !== scene.rawHeader[1]
      || !validList(scene.passages, scene.passageTokenSpans)
      || !Number.isSafeInteger(scene.passages.length) || scene.passages.length < 0
      || !validSpan(scene.passageCountTokenSpan, String(scene.passages.length))
      || scene.passages.some((raw) => !/^-?\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)))
      || !validList(scene.chestTroops, scene.chestTokenSpans)
      || !validSpan(scene.chestCountTokenSpan, String(scene.chestTroops.length))
      || scene.chestTroops.some((raw) => !/^-?\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)))
      || typeof scene.outerTerrain !== "string" || !validSpan(scene.outerTerrainTokenSpan, scene.outerTerrain)) {
      throw new Error("Malformed scene header, list or terrain token spans.");
    }
  }
  for (const icon of dictionary.entities.map_icons ?? []) {
    const hasTokenLineage = icon?.rawFieldTokenSpans !== undefined || icon?.triggers?.some((trigger) => trigger?.intervalTokenSpan !== undefined);
    if (!hasTokenLineage) continue;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    if (!Array.isArray(icon.rawFields) || icon.rawFields.length !== 9
      || !Array.isArray(icon.rawFieldTokenSpans) || icon.rawFieldTokenSpans.length !== 9
      || icon.rawFieldTokenSpans.some((span, index) => !validSpan(span, icon.rawFields[index]))
      || icon.id !== icon.rawFields[0] || !Number.isSafeInteger(icon.triggerCount) || icon.triggerCount < 0
      || Number(icon.rawFields[8]) !== icon.triggerCount || !Array.isArray(icon.triggers) || icon.triggers.length !== icon.triggerCount) {
      throw new Error("Malformed map-icon header token spans or trigger count.");
    }
    for (let index = 0; index < icon.triggers.length; index += 1) {
      const trigger = icon.triggers[index];
      if (trigger?.index !== index || !validSpan(trigger.intervalTokenSpan, trigger.rawInterval)
        || !Number.isFinite(trigger.interval) || !Object.is(Number(trigger.rawInterval), trigger.interval)) {
        throw new Error("Malformed map-icon trigger token spans.");
      }
      if (trigger.operationBlockCountTokenSource !== undefined) {
        const match = /^(\d+)@([1-9]\d*):([1-9]\d*)$/.exec(trigger.operationBlockCountTokenSource);
        const countStart = match ? Number(match[2]) : NaN, countEnd = match ? Number(match[3]) : NaN;
        if (!match || !Number.isSafeInteger(Number(match[1])) || !Array.isArray(trigger.operations)
          || Number(match[1]) !== trigger.operations.length || !Number.isSafeInteger(countStart)
          || !Number.isSafeInteger(countEnd) || countEnd <= countStart || countEnd - countStart !== match[1].length) {
          throw new Error("Malformed map-icon operation-block count token source.");
        }
      }
    }
  }
  for (const menu of dictionary.entities.menus ?? []) {
    const hasTokenLineage = menu?.idTokenSpan !== undefined || menu?.rawHeaderTokenSpans !== undefined
      || menu?.items?.some((item) => item?.idTokenSpan !== undefined || item?.textTokenSpan !== undefined || item?.doorTokenSpan !== undefined);
    if (!hasTokenLineage) continue;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    const header = menu.rawHeaderFields;
    if (!Array.isArray(header) || header.length < 6 || !Array.isArray(menu.rawHeaderTokenSpans)
      || menu.rawHeaderTokenSpans.length !== header.length
      || menu.rawHeaderTokenSpans.some((span, index) => !validSpan(span, header[index]))
      || menu.id !== header[0] || menu.flags !== header[1] || menu.rawText !== header[2] || menu.rawMesh !== header[3]
      || !validSpan(menu.idTokenSpan, menu.id) || !Array.isArray(menu.items)
      || !/^-?\d+$/.test(header.at(-1)) || Number(header.at(-1)) !== menu.items.length) {
      throw new Error("Malformed menu header token spans or item count.");
    }
    for (const item of menu.items) {
      if (typeof item?.id !== "string" || typeof item.rawText !== "string" || typeof item.rawDoor !== "string"
        || !validSpan(item.idTokenSpan, item.id) || !validSpan(item.textTokenSpan, item.rawText)
        || !validSpan(item.doorTokenSpan, item.rawDoor)) {
        throw new Error("Malformed menu item token spans.");
      }
    }
  }
  for (const tableau of dictionary.entities.tableau_materials ?? []) {
    if (tableau?.rawHeaderTokenSpans === undefined) continue;
    const header = tableau.rawHeaderFields;
    const spans = tableau.rawHeaderTokenSpans;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    if (!Array.isArray(header) || header.length !== 9 || !Array.isArray(spans) || spans.length !== 9
      || spans.some((span, index) => !validSpan(span, header[index])) || tableau.id !== header[0]) {
      throw new Error("Malformed tableau-material header token spans.");
    }
  }
  for (const item of dictionary.entities.item_kinds ?? []) {
    const hasTokenLineage = item?.rawHeaderTokenSpans !== undefined || item?.merchandiseFactionTokenSpans !== undefined
      || item?.triggerCountSource?.tokenSpan !== undefined || item?.rawTriggerTokenSpans !== undefined;
    if (hasTokenLineage) {
      const validSpan = (span, raw) => isRecord(span)
        && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
        && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
        && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
      const fields = item.rawHeaderFields;
      let variationCount = -1;
      try { variationCount = Number(fields?.[3]); } catch {}
      const variationOffset = 4 + variationCount * 2;
      const integerMatches = (position, value) => /^-?\d+$/.test(fields?.[position] ?? "")
        && Number.isSafeInteger(Number(fields[position])) && Number(fields[position]) === value;
      const bigintMatches = (position, value) => {
        try { return BigInt(fields?.[position]) === value; } catch { return false; }
      };
      const headerFieldsValid = Array.isArray(fields) && Number.isSafeInteger(variationCount) && variationCount >= 0 && variationCount <= 4096
        && fields.length === 21 + variationCount * 2 && Array.isArray(item.rawHeaderTokenSpans)
        && item.rawHeaderTokenSpans.length === fields.length
        && item.rawHeaderTokenSpans.every((span, index) => validSpan(span, fields[index]))
        && item.id === fields[0] && item.name === fields[1] && item.plural === fields[2]
        && Array.isArray(item.meshVariations) && item.meshVariations.length === variationCount
        && integerMatches(variationOffset + 2, item.value) && bigintMatches(variationOffset, item.flags)
        && bigintMatches(variationOffset + 1, item.capabilities)
        && bigintMatches(variationOffset + 3, item.allowedModifierMask)
        && Number(fields[variationOffset + 4]) === item.weight
        && ["abundance", "headArmor", "bodyArmor", "legArmor", "difficulty", "hitPoints", "speedRating", "missileSpeed", "weaponLength", "maxAmmo", "thrustDamage", "swingDamage"]
          .every((key, offset) => integerMatches(variationOffset + 5 + offset, item[key]));
      if (!headerFieldsValid) throw new Error("Malformed item header token spans or projected fields.");
      for (let index = 0; index < variationCount; index += 1) {
        const variation = item.meshVariations[index], offset = 4 + index * 2;
        if (variation.mesh !== fields[offset] || !bigintMatches(offset + 1, variation.modifierMask)) throw new Error("Malformed item mesh-variation token span.");
      }
      const factionCountSpan = item.merchandiseFactionCountSource?.tokenSpan;
      if (!Number.isSafeInteger(item.merchandiseFactionCount) || item.merchandiseFactionCount < 0
        || !validSpan(factionCountSpan, String(item.merchandiseFactionCount))
        || !Array.isArray(item.merchandiseFactions) || item.merchandiseFactions.length !== item.merchandiseFactionCount
        || !Array.isArray(item.merchandiseFactionTokenSpans) || item.merchandiseFactionTokenSpans.length !== item.merchandiseFactionCount) {
        throw new Error("Malformed item merchandise-faction count or token spans.");
      }
      if (!Number.isSafeInteger(item.triggerCount) || item.triggerCount < 0 || !validSpan(item.triggerCountSource?.tokenSpan, String(item.triggerCount))
        || !Array.isArray(item.rawTriggers) || item.rawTriggers.length !== item.triggerCount
        || !Array.isArray(item.rawTriggerTokenSpans) || item.rawTriggerTokenSpans.length !== item.triggerCount) {
        throw new Error("Malformed item trigger count or token spans.");
      }
      for (let index = 0; index < item.rawTriggers.length; index += 1) {
        const raw = item.rawTriggers[index];
        const tokens = [...raw.matchAll(/\S+/g)];
        const spans = item.rawTriggerTokenSpans[index];
        if (!Array.isArray(spans) || spans.length !== tokens.length || spans.some((span, tokenIndex) => !validSpan(span, tokens[tokenIndex][0]))) {
          throw new Error("Malformed item trigger token spans.");
        }
      }
    }
    if (!Array.isArray(item?.meshVariations)) continue;
    for (let index = 0; index < item.meshVariations.length; index += 1) {
      const variation = item.meshVariations[index];
      const offset = 4 + index * 2;
      if (variation?.meshTokenSpan === undefined && variation?.modifierMaskTokenSpan === undefined) continue;
      const rawMesh = item.rawHeaderFields?.[offset];
      const rawModifier = item.rawHeaderFields?.[offset + 1];
      const meshSpan = item.rawHeaderTokenSpans?.[offset];
      const modifierSpan = item.rawHeaderTokenSpans?.[offset + 1];
      let modifierMatches = false;
      try { modifierMatches = BigInt(rawModifier) === variation.modifierMask; } catch {}
      if (rawMesh !== variation.mesh || !modifierMatches
        || !meshSpan || !modifierSpan
        || variation.meshTokenSpan?.startColumn !== meshSpan.startColumn || variation.meshTokenSpan?.endColumn !== meshSpan.endColumn
        || variation.modifierMaskTokenSpan?.startColumn !== modifierSpan.startColumn || variation.modifierMaskTokenSpan?.endColumn !== modifierSpan.endColumn) {
        throw new Error("Malformed item mesh-variation token span.");
      }
    }
  }
  for (const [tableName, records] of [["meshes", dictionary.entities.meshes ?? []], ["postfx", dictionary.entities.postfx ?? []]]) {
    for (const record of records) {
      if (record?.parameterTokenSpans === undefined) continue;
      if (!Array.isArray(record.rawParameters) || !Array.isArray(record.parameterTokenSpans) || record.parameterTokenSpans.length !== record.rawParameters.length) throw new Error(`Malformed ${tableName} parameter token spans.`);
      for (let index = 0; index < record.rawParameters.length; index += 1) {
        const span = record.parameterTokenSpans[index];
        const headerSpan = record.rawFieldTokenSpans?.[index + 3];
        if (!headerSpan || span?.startColumn !== headerSpan.startColumn || span?.endColumn !== headerSpan.endColumn) throw new Error(`Malformed ${tableName} parameter token span.`);
      }
    }
  }
  for (const system of dictionary.entities.particle_systems ?? []) {
    const hasTokenLineage = system?.rawHeaderTokenSpans !== undefined || system?.curveTokenSpans !== undefined
      || system?.emissionTokenSpans !== undefined || system?.angularTokenSpans !== undefined;
    if (!hasTokenLineage) continue;
    const validSpan = (span, raw) => isRecord(span)
      && Number.isSafeInteger(span.startColumn) && span.startColumn > 0
      && Number.isSafeInteger(span.endColumn) && span.endColumn > span.startColumn
      && typeof raw === "string" && span.endColumn - span.startColumn === raw.length;
    const validRow = (values, spans, width) => Array.isArray(values) && values.length === width
      && Array.isArray(spans) && spans.length === width
      && spans.every((span, index) => validSpan(span, values[index]))
      && values.every((value) => Number.isFinite(Number(value)));
    const header = system.rawHeader;
    if (!Array.isArray(header) || header.length !== 9 || !Array.isArray(system.rawHeaderTokenSpans)
      || system.rawHeaderTokenSpans.length !== 9 || system.rawHeaderTokenSpans.some((span, index) => !validSpan(span, header[index]))
      || system.id !== header[0] || !Number.isSafeInteger(system.flags) || Number(header[1]) !== system.flags
      || system.mesh !== header[2] || !Number.isSafeInteger(system.particleCount) || Number(header[3]) !== system.particleCount
      || !Array.isArray(system.rawCurves) || system.rawCurves.length !== 5
      || !Array.isArray(system.curveTokenSpans) || system.curveTokenSpans.length !== 5
      || system.rawCurves.some((row, index) => !validRow(row, system.curveTokenSpans[index], 4))
      || !validRow(system.rawEmission, system.emissionTokenSpans, 7)
      || !validRow(system.rawAngular, system.angularTokenSpans, 2)) {
      throw new Error("Malformed particle-system header or payload token spans.");
    }
  }
  const sourceIds = new Set();
  for (const source of dictionary.sources) {
    if (!isRecord(source) || typeof source.id !== "string" || !SOURCE_KINDS.has(source.kind)) throw new Error("Invalid ModuleDictionary source provenance.");
    if (sourceIds.has(source.id)) throw new Error(`Duplicate ModuleDictionary source ID '${source.id}'.`);
    sourceIds.add(source.id);
    if (source.kind === "parsed-module" && source.file && !dictionary.module.files.some((file) => file?.name === source.file)) throw new Error(`ModuleDictionary source references an unknown module file '${source.file}'.`);
  }
  for (const slot of dictionary.slots) if (!isRecord(slot) || typeof slot.namespace !== "string" || !Number.isSafeInteger(slot.index) || typeof slot.generatedKey !== "string" || !Array.isArray(slot.evidenceRefs)) throw new Error("Malformed ModuleDictionary slot record.");
  const evidenceIds = new Set();
  for (const evidence of dictionary.evidence) {
    if (!isRecord(evidence) || typeof evidence.id !== "string" || evidenceIds.has(evidence.id)) throw new Error("Invalid or duplicate ModuleDictionary evidence ID.");
    evidenceIds.add(evidence.id);
    if (evidence.sourceId !== undefined && !sourceIds.has(evidence.sourceId)) throw new Error(`Unknown ModuleDictionary evidence source '${evidence.sourceId}'.`);
    if (evidence.sourceIds !== undefined && (!Array.isArray(evidence.sourceIds) || evidence.sourceIds.some((id) => typeof id !== "string" || !sourceIds.has(id)))) throw new Error(`Unknown ModuleDictionary evidence source list on '${evidence.id}'.`);
  }
  for (const field of ["scripts", "groups", "enums", "flags"]) for (const record of dictionary[field]) {
    if (record?.sourceIds !== undefined && (!Array.isArray(record.sourceIds) || record.sourceIds.some((id) => typeof id !== "string" || !sourceIds.has(id)))) throw new Error(`Unknown ModuleDictionary ${field} source list.`);
  }
  for (const conflict of dictionary.conflicts) if (conflict.sourceIds !== undefined && (!Array.isArray(conflict.sourceIds) || conflict.sourceIds.some((id) => typeof id !== "string" || !sourceIds.has(id)))) throw new Error("Unknown ModuleDictionary conflict source list.");
  for (const [kind, records] of [["slot", dictionary.slots], ["conflict", dictionary.conflicts]]) {
    for (const record of records) {
      if (record.evidenceRefs !== undefined && (!Array.isArray(record.evidenceRefs) || record.evidenceRefs.some((id) => typeof id !== "string" || !evidenceIds.has(id)))) {
        throw new Error(`Invalid ${kind} evidence reference.`);
      }
    }
  }
  for (const override of dictionary.overrides) if (!isRecord(override) || (override.sourceId !== undefined && !sourceIds.has(override.sourceId))) throw new Error("Unknown ModuleDictionary override source.");
  for (const claim of dictionary.claims) {
    if (!isRecord(claim) || !Array.isArray(claim.sourceIds) || claim.sourceIds.some((id) => typeof id !== "string" || !sourceIds.has(id))) throw new Error("Unknown ModuleDictionary claim source.");
  }
  for (const conflict of dictionary.conflicts) {
    if (conflict.values !== undefined && !Array.isArray(conflict.values)) throw new Error("Malformed ModuleDictionary conflict values.");
    for (const value of conflict.values ?? []) if (!isRecord(value) || !Array.isArray(value.sourceIds) || value.sourceIds.some((id) => typeof id !== "string" || !sourceIds.has(id))) throw new Error("Unknown ModuleDictionary conflict source.");
  }
  if (dictionary.fieldProvenance !== undefined) {
    if (!Array.isArray(dictionary.fieldProvenance)) throw new Error("Malformed ModuleDictionary field provenance.");
    const paths = new Set();
    for (const entry of dictionary.fieldProvenance) {
      if (!isRecord(entry) || typeof entry.path !== "string" || !entry.path.startsWith("/") || entry.scope !== "descendants" || !Array.isArray(entry.sourceIds) || !entry.sourceIds.length) throw new Error("Malformed ModuleDictionary field provenance entry.");
      if (paths.has(entry.path)) throw new Error(`Duplicate ModuleDictionary provenance path '${entry.path}'.`);
      paths.add(entry.path);
      if (entry.sourceIds.some((id) => typeof id !== "string" || !sourceIds.has(id))) throw new Error(`Unknown ModuleDictionary field provenance source at '${entry.path}'.`);
      if (entry.path.split("/").slice(1).some((part) => !part || part === "~" || /~(?![01])/.test(part))) throw new Error(`Invalid ModuleDictionary provenance pointer '${entry.path}'.`);
      const value = entry.path.split("/").slice(1).map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~")).reduce((current, key) => current?.[key], dictionary);
      if (value === undefined) throw new Error(`ModuleDictionary provenance path does not exist: '${entry.path}'.`);
    }
  }
  return dictionary;
}

function jsonPointer(path) { return `/${path.map((part) => String(part).replaceAll("~", "~0").replaceAll("/", "~1")).join("/")}`; }

function provenanceEntry(path, sourceIds) {
  const ids = [...new Set(sourceIds)].sort();
  return ids.length ? { path, scope: "descendants", sourceIds: ids } : null;
}

/** Return the nearest source mapping that covers an exact JSON Pointer field path. */
export function resolveModuleDictionaryProvenance(dictionary, path) {
  assertDictionaryShape(dictionary);
  if (typeof path !== "string" || !path.startsWith("/")) throw new Error("A JSON Pointer path is required.");
  const parts = path.split("/").slice(1).map((part) => {
    if (/~(?![01])/.test(part)) throw new Error("Malformed JSON Pointer escape.");
    return part.replaceAll("~1", "/").replaceAll("~0", "~");
  });
  const value = parts.reduce((current, key) => current?.[key], dictionary);
  if (value === undefined) throw new Error(`ModuleDictionary field does not exist: '${path}'.`);
  const inherited = (dictionary.fieldProvenance ?? []).filter((entry) => path === entry.path || path.startsWith(`${entry.path}/`)).sort((a, b) => b.path.length - a.path.length)[0]?.sourceIds ?? [];
  const [root, indexToken] = parts;
  if (["evidence", "scripts", "groups", "enums", "flags", "conflicts"].includes(root) && /^(0|[1-9]\d*)$/.test(indexToken ?? "")) {
    const record = dictionary[root][Number(indexToken)];
    if (record?.sourceIds && (root !== "conflicts" || parts.length === 2)) return [...new Set(record.sourceIds)].sort();
  }
  if (root === "slots" && /^(0|[1-9]\d*)$/.test(indexToken ?? "")) {
    const slot = dictionary.slots[Number(indexToken)];
    const linked = (slot?.evidenceRefs ?? []).flatMap((id) => dictionary.evidence.find((entry) => entry.id === id)?.sourceIds ?? []);
    if (linked.length) return [...new Set([...inherited, ...linked])].sort();
  }
  return inherited;
}

function stableValue(value, seen = new Set()) {
  if (typeof value === "bigint") return { $type: "bigint", value: value.toString() };
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) throw new Error("Dictionary contains a non-finite or unsafe JSON number.");
    return value;
  }
  if (typeof value !== "object") throw new Error(`Dictionary contains unsupported ${typeof value} data.`);
  if (seen.has(value)) throw new Error("Dictionary contains a circular reference.");
  seen.add(value);
  let result;
  if (Array.isArray(value)) result = value.map((item) => stableValue(item, seen));
  else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new Error("Dictionary contains a non-plain object.");
    result = Object.create(null);
    for (const key of Object.keys(value).sort()) {
      if (["__proto__", "prototype", "constructor"].includes(key)) throw new Error(`Dictionary contains forbidden key '${key}'.`);
      if (value[key] === undefined) throw new Error(`Dictionary field '${key}' is undefined.`);
      result[key] = stableValue(value[key], seen);
    }
  }
  seen.delete(value);
  return result;
}

function canonical(value) { return JSON.stringify(stableValue(value)); }

/** Merge field claims without last-write-wins. Conflicting values stay explicit. */
export function mergeDictionaryClaims(claims = []) {
  const grouped = new Map();
  for (const claim of claims) {
    if (!claim || typeof claim.key !== "string" || typeof claim.field !== "string" || !Object.hasOwn(claim, "value") || typeof claim.sourceId !== "string") throw new Error("Invalid dictionary claim.");
    const groupKey = `${claim.key}\u0000${claim.field}`;
    if (!grouped.has(groupKey)) grouped.set(groupKey, new Map());
    const values = grouped.get(groupKey);
    const valueKey = canonical(claim.value);
    if (!values.has(valueKey)) values.set(valueKey, { value: stableValue(claim.value), sourceIds: [] });
    const entry = values.get(valueKey);
    if (!entry.sourceIds.includes(claim.sourceId)) entry.sourceIds.push(claim.sourceId);
  }
  const merged = [], conflicts = [];
  for (const groupKey of [...grouped.keys()].sort()) {
    const [key, field] = groupKey.split("\u0000");
    const values = [...grouped.get(groupKey).values()].map((entry) => ({ ...entry, sourceIds: entry.sourceIds.sort() }));
    if (values.length === 1) merged.push({ key, field, status: "AGREED", value: values[0].value, sourceIds: values[0].sourceIds });
    else conflicts.push({ key, field, status: "CONFLICT", values });
  }
  return { claims: merged, conflicts };
}

function projectWmmx(metadata) {
  if (!metadata) return null;
  return { moduleName: metadata.moduleName, version: metadata.version, types: metadata.types, groups: metadata.groups, slotSets: metadata.slotSets };
}

/** Build the deterministic portable form; keeps evidence sources separate. */
export function createGeneratedModuleDictionary({ parsedModule, engineRegistryVersion = "warband-ms-1.171", profile = null, wmmxMetadata = parsedModule?.metadata ?? null, overrides = [], generatorVersion = "0.1.0" } = {}) {
  if (!parsedModule || typeof parsedModule !== "object") throw new Error("Parsed module is required.");
  const moduleName = parsedModule.settings?.module_name ?? wmmxMetadata?.moduleName ?? null;
  const fileNames = Object.keys(parsedModule.tableDiagnostics ?? {}).sort();
  const sources = [{ id: "source:compiled-module", kind: "parsed-module", name: moduleName }];
  const moduleFileSources = new Map(fileNames.map((name) => {
    const id = `source:module-file:${name}`;
    return [name, id];
  }));
  for (const name of fileNames) sources.push({ id: moduleFileSources.get(name), kind: "parsed-module", file: name });
  const generatedAnalysisId = `source:generated-analysis:${generatorVersion}`;
  sources.push({ id: generatedAnalysisId, kind: "generated-analysis", generatorVersion });
  if (engineRegistryVersion) sources.push({ id: `source:engine-registry:${engineRegistryVersion}`, kind: "engine-registry", version: engineRegistryVersion });
  if (profile) sources.push({ id: `source:profile:${profile.id ?? "unknown"}`, kind: "verified-profile", idName: profile.id ?? "unknown", version: profile.version ?? null });
  if (wmmxMetadata) sources.push({ id: `source:wmmx:${wmmxMetadata.moduleName ?? "unknown"}:${wmmxMetadata.version}`, kind: "imported-wmmx", name: wmmxMetadata.moduleName ?? null, version: wmmxMetadata.version });
  const normalizedOverrides = overrides.map((override) => {
    if (!override || typeof override.targetKey !== "string" || typeof override.label !== "string" || Object.keys(override).some((key) => !["targetKey", "label", "description"].includes(key))) throw new Error("User overrides may set only a target key, display label and description.");
    if (override.description !== undefined && typeof override.description !== "string") throw new Error("Override description must be text.");
    return { targetKey: override.targetKey, label: override.label, ...(override.description === undefined ? {} : { description: override.description }), sourceId: "source:user-override" };
  }).sort((a, b) => a.targetKey.localeCompare(b.targetKey));
  if (normalizedOverrides.length) sources.push({ id: "source:user-override", kind: "user-override", count: normalizedOverrides.length });
  const overrideMerge = mergeDictionaryClaims(normalizedOverrides.map((override) => ({ key: override.targetKey, field: "displayLabel", value: override.label, sourceId: override.sourceId })));

  const slotEvidence = (parsedModule.slotAnalysis?.slots ?? []).map((slot) => {
    const evidenceId = `slot-use:${slot.key}`;
    const sourceIds = [...new Set([
      generatedAnalysisId,
      ...Object.keys(slot.sourceFileCounts ?? {}).map((file) => moduleFileSources.get(file)).filter(Boolean),
    ])].sort();
    return {
      id: evidenceId, kind: "generated-analysis", sourceId: generatedAnalysisId, sourceIds, namespace: slot.namespace,
      scope: slot.scope, index: slot.slotIndex, accessCounts: slot.accessCounts, sourceFileCounts: slot.sourceFileCounts ?? {}, valueKinds: slot.valueKinds,
      valueKindSourceFileCounts: slot.valueKindSourceFileCounts ?? {},
      valueCandidates: slot.valueCandidates, comparisonLiterals: slot.comparisonLiterals,
      sentinelCandidates: slot.sentinelCandidates, conflicts: slot.conflicts, examples: slot.examples,
    };
  });
  const slotFlowEvidence = (parsedModule.slotAnalysis?.dataFlows ?? []).map((flow, index) => {
    const contributingFiles = [...new Set([
      ...Object.keys(flow.sourceFileCounts ?? {}),
      ...Object.keys(flow.sinkFileCounts ?? {}),
    ])];
    const sourceIds = [...new Set([
      generatedAnalysisId,
      ...contributingFiles.map((file) => moduleFileSources.get(file)).filter(Boolean),
      ...(engineRegistryVersion ? ["source:engine-registry:" + engineRegistryVersion] : []),
    ])].sort();
    return {
      id: "slot-flow:" + index, kind: "generated-analysis",
      sourceId: generatedAnalysisId, sourceIds,
      from: flow.from, to: flow.to, count: flow.count,
      sourceFileCounts: flow.sourceFileCounts ?? {},
      sinkFileCounts: flow.sinkFileCounts ?? {},
      examples: flow.examples ?? [],
    };
  });
  const slots = slotEvidence.map((evidence) => ({
    namespace: evidence.namespace, scope: evidence.scope, index: evidence.index,
    generatedKey: `${evidence.namespace}.${evidence.scope.kind}.${evidence.scope.expression}.slot.${evidence.index}`,
    originalSymbol: null, suggestedLabel: null, valueType: null, status: "OBSERVED",
    evidenceRefs: [evidence.id], accessCounts: evidence.accessCounts, valueCandidates: evidence.valueCandidates,
  }));
  const scriptAnalysis = parsedModule.scriptAnalysis;
  let entities = parsedModule.entities ?? {};
  if (Array.isArray(entities.map_icons) && entities.map_icons.some((icon) => icon?.triggers?.some((trigger) => trigger?.operationBlockCountSource !== undefined))) {
    entities = {
      ...entities,
      map_icons: entities.map_icons.map((icon) => ({
        ...icon,
        triggers: (icon.triggers ?? []).map((trigger) => {
          const { operationBlockCountSource, ...fields } = trigger;
          if (!operationBlockCountSource) return trigger;
          const { raw, tokenSpan } = operationBlockCountSource;
          return { ...fields, operationBlockCountTokenSource: `${raw}@${tokenSpan.startColumn}:${tokenSpan.endColumn}` };
        }),
      })),
    };
  }
  if (Array.isArray(entities.troops) && entities.troops.some((troop) => Array.isArray(troop.payloadTokenSpans))) {
    entities = {
      ...entities,
      troops: entities.troops.map((troop) => {
        if (!Array.isArray(troop.payloadTokenSpans)) return troop;
        const { payloadTokenColumns, payloadTokenSpans, ...fields } = troop;
        return { ...fields, payloadTokenSpanPairs: payloadTokenSpans.map((row) => row.map(({ startColumn, endColumn }) => `${startColumn}:${endColumn}`)) };
      }),
    };
  }
  const scripts = (parsedModule["scripts.txt"] ?? []).map((script) => ({
    id: script.id, index: script.index, source: script.source,
    operationCount: script.operations.length,
    outgoingCalls: (scriptAnalysis?.calls ?? []).filter((call) => call.from === `script:${script.id}`),
    unresolvedCalls: (scriptAnalysis?.unresolvedCalls ?? []).filter((call) => call.from === `script:${script.id}`),
  }));
  const conflicts = [
    ...(parsedModule.slotAnalysis?.slots ?? []).filter((slot) => slot.conflicts?.length).map((slot) => ({
      key: slot.key, kind: "slot-value-representation", evidenceRefs: [`slot-use:${slot.key}`], reasons: slot.conflicts,
      sourceIds: [...new Set([generatedAnalysisId, ...Object.values(slot.valueKindSourceFileCounts ?? {}).flatMap((counts) => Object.keys(counts)).map((file) => moduleFileSources.get(file)).filter(Boolean)])].sort(),
    })),
    ...(parsedModule.groupAnalysis?.conflicts ?? []).map((conflict) => ({ ...conflict, sourceIds: conflict.sourceIds ?? [generatedAnalysisId] })),
    ...overrideMerge.conflicts.map((conflict) => ({ ...conflict, sourceIds: [...new Set(conflict.values.flatMap((value) => value.sourceIds))].sort() })),
  ];
  const fieldProvenance = [];
  const addProvenance = (path, sourceIds) => {
    const entry = provenanceEntry(jsonPointer(path), sourceIds);
    if (entry) fieldProvenance.push(entry);
  };
  const moduleNameSource = parsedModule.settings?.module_name
    ? moduleFileSources.get("module.ini") ?? "source:compiled-module"
    : wmmxMetadata ? `source:wmmx:${wmmxMetadata.moduleName ?? "unknown"}:${wmmxMetadata.version}` : "source:compiled-module";
  addProvenance(["module"], [moduleNameSource]);
  addProvenance(["module", "files"], ["source:compiled-module"]);
  fileNames.forEach((name, index) => addProvenance(["module", "files", index], [moduleFileSources.get(name)]));
  addProvenance(["module", "fingerprint"], [...moduleFileSources.values()]);
  const namespaceFiles = {
    factions: "factions.txt", info_pages: "info_pages.txt", quests: "quests.txt", scenes: "scenes.txt",
    party_templates: "party_templates.txt", troops: "troops.txt", item_kinds: "item_kinds1.txt",
    items: "item_kinds1.txt", parties: "parties.txt", map_icons: "map_icons.txt", meshes: "meshes.txt", menus: "menus.txt",
    particle_systems: "particle_systems.txt", strings: "strings.txt", tableau_materials: "tableau_materials.txt",
    postfx: "postfx.txt", skills: "skills.txt", music: "music.txt", actions: "actions.txt", skins: "skins.txt",
    dialog_states: "dialog_states.txt", conversation: "conversation.txt", quick_strings: "quick_strings.txt",
    variable_uses: "variable_uses.txt", tag_uses: "tag_uses.txt",
    sounds: "sounds.txt", sound_samples: "sounds.txt", presentations: "presentations.txt", scene_props: "scene_props.txt",
    mission_templates: "mission_templates.txt",
  };
  const fileSourceIds = (fileNames) => [...new Set(fileNames.map((file) => moduleFileSources.get(file)).filter(Boolean))].sort();
  const analysisSourceIds = (fileIds) => [...new Set([generatedAnalysisId, ...fileIds])].sort();
  const groups = (parsedModule.groupAnalysis?.groups ?? []).map((group) => ({
    ...group, sourceIds: analysisSourceIds(fileSourceIds([namespaceFiles[group.namespace]].filter(Boolean))),
  }));
  const flags = (parsedModule.groupAnalysis?.flagCandidates ?? []).map((candidate) => ({
    ...candidate, sourceIds: analysisSourceIds(fileSourceIds([namespaceFiles[candidate.namespace]].filter(Boolean))),
  }));
  const enums = (parsedModule.groupAnalysis?.enumCandidates ?? []).map((candidate) => {
    const inputFiles = Object.keys(candidate.sourceFileCounts ?? {});
    return { ...candidate, sourceIds: analysisSourceIds(fileSourceIds(inputFiles)) };
  });
  const references = {
    ...(parsedModule.referenceAnalysis ?? { formatVersion: 1, evidenceLevel: "positional-index-candidate", limitations: [], relations: [] }),
    roleConflicts: {
      ...(parsedModule.referenceAnalysis?.roleConflicts ?? { observed: 0, omittedExamples: 0, examples: [] }),
      examples: (parsedModule.referenceAnalysis?.roleConflicts?.examples ?? []).map((example) => ({
        ...example,
        sourceIds: analysisSourceIds(fileSourceIds([example.source?.table])),
      })),
    },
    relations: (parsedModule.referenceAnalysis?.relations ?? []).map((candidate) => {
      const relationSources = analysisSourceIds(fileSourceIds([candidate.sourceTable, candidate.targetTable]));
      const samples = (list) => (list ?? []).map((example) => ({
        ...example,
        sourceIds: analysisSourceIds(fileSourceIds([example.source?.table ?? example.source?.file, example.target?.table])),
      }));
      return { ...candidate, sourceIds: relationSources, resolvedExamples: samples(candidate.resolvedExamples), unresolvedExamples: samples(candidate.unresolvedExamples), missingTableExamples: samples(candidate.missingTableExamples) };
    }),
  };
  const referenceSourceIds = [...new Set(references.relations.flatMap((candidate) => candidate.sourceIds))].sort();
  const referenceConflictSourceIds = [...new Set(references.roleConflicts.examples.flatMap((example) => example.sourceIds))].sort();
  for (const [namespace, file] of Object.entries(namespaceFiles)) if (parsedModule.entities?.[namespace] !== undefined) {
    addProvenance(["entities", namespace], [moduleFileSources.get(file) ?? "source:compiled-module"]);
  }
  if (parsedModule["conversation.txt"] !== undefined) addProvenance(["entities", "conversationMetadataJson"], [moduleFileSources.get("conversation.txt") ?? "source:compiled-module"]);
  if (parsedModule.entities?.scriptsOperationSourceJson !== undefined) addProvenance(["entities", "scriptsOperationSourceJson"], [moduleFileSources.get("scripts.txt") ?? "source:compiled-module"]);
  if (parsedModule.variables !== undefined) addProvenance(["globals"], [moduleFileSources.get("variables.txt") ?? "source:compiled-module"]);
  for (const field of ["slots", "groups", "enums", "flags", "arrays", "scripts", "evidence"]) {
    if (resultFieldExists(field, parsedModule, slots, scripts, slotEvidence, slotFlowEvidence)) addProvenance([field], [generatedAnalysisId, "source:compiled-module"]);
  }
  if (conflicts.length) addProvenance(["conflicts"], [generatedAnalysisId]);
  addProvenance(["diagnostics"], ["source:compiled-module", generatedAnalysisId]);
  if (wmmxMetadata) addProvenance(["metadata"], [`source:wmmx:${wmmxMetadata.moduleName ?? "unknown"}:${wmmxMetadata.version}`]);
  if (normalizedOverrides.length) {
    addProvenance(["overrides"], ["source:user-override"]);
    addProvenance(["claims"], ["source:user-override"]);
  }
  slotEvidence.forEach((evidence, index) => {
    addProvenance(["evidence", index], evidence.sourceIds);
    addProvenance(["slots", index], evidence.sourceIds);
  });
  slotFlowEvidence.forEach((evidence, index) => addProvenance(["evidence", slotEvidence.length + index], evidence.sourceIds));
  scripts.forEach((script, index) => {
    const sourceIds = new Set([generatedAnalysisId, moduleFileSources.get("scripts.txt")].filter(Boolean));
    for (const call of script.outgoingCalls) {
      const fileSource = moduleFileSources.get(call.source?.file);
      if (fileSource) sourceIds.add(fileSource);
    }
    for (const call of script.unresolvedCalls) {
      const fileSource = moduleFileSources.get(call.source?.file);
      if (fileSource) sourceIds.add(fileSource);
    }
    addProvenance(["scripts", index], [...sourceIds]);
  });
  groups.forEach((group, index) => addProvenance(["groups", index], group.sourceIds));
  enums.forEach((candidate, index) => addProvenance(["enums", index], candidate.sourceIds));
  flags.forEach((candidate, index) => addProvenance(["flags", index], candidate.sourceIds));
  if (referenceSourceIds.length) addProvenance(["references"], referenceSourceIds);
  references.relations.forEach((candidate, relationIndex) => {
    addProvenance(["references", "relations", relationIndex], candidate.sourceIds);
    for (const listName of ["resolvedExamples", "unresolvedExamples", "missingTableExamples"]) {
      candidate[listName].forEach((example, exampleIndex) => addProvenance(["references", "relations", relationIndex, listName, exampleIndex], example.sourceIds));
    }
  });
  references.roleConflicts.examples.forEach((example, exampleIndex) => {
    addProvenance(["references", "roleConflicts", "examples", exampleIndex], example.sourceIds);
  });
  if (referenceConflictSourceIds.length) addProvenance(["references", "roleConflicts"], [generatedAnalysisId, ...referenceConflictSourceIds]);
  conflicts.forEach((conflict, index) => {
    addProvenance(["conflicts", index], conflict.sourceIds);
    (conflict.values ?? []).forEach((value, valueIndex) => addProvenance(["conflicts", index, "values", valueIndex], value.sourceIds));
  });
  const callEvidenceOffset = slotEvidence.length + slotFlowEvidence.length;
  (parsedModule.scriptAnalysis?.calls ?? []).forEach((call, index) => {
    const sourceIds = [generatedAnalysisId, moduleFileSources.get("scripts.txt"), moduleFileSources.get(call.source?.file)].filter(Boolean);
    addProvenance(["evidence", callEvidenceOffset + index], sourceIds);
  });
  const result = {
    format: FORMAT, formatVersion: FORMAT_VERSION, generatorVersion,
    module: { name: moduleName, fingerprint: parsedModule.fingerprint ?? null, files: fileNames.map((name) => ({ name, status: parsedModule.tableDiagnostics[name].status, formatVersion: parsedModule.tableDiagnostics[name].formatVersion ?? null, recordCount: parsedModule.tableDiagnostics[name].recordCount ?? null, ...(parsedModule.tableDiagnostics[name].formatVersionSource ? { formatVersionSource: parsedModule.tableDiagnostics[name].formatVersionSource } : {}), ...(Object.keys(parsedModule.tableDiagnostics[name].nestedCounts ?? {}).length ? { nestedCounts: parsedModule.tableDiagnostics[name].nestedCounts } : {}), ...(parsedModule.tableDiagnostics[name].recordCountSource ? { recordCountSource: parsedModule.tableDiagnostics[name].recordCountSource } : {}), ...(Object.keys(parsedModule.tableDiagnostics[name].nestedCountSources ?? {}).length ? { nestedCountSources: parsedModule.tableDiagnostics[name].nestedCountSources } : {}), ...(parsedModule.tableDiagnostics[name].recordTokenSources?.length ? { recordTokenSources: parsedModule.tableDiagnostics[name].recordTokenSources } : {}), ...(name === "module.ini" ? { settings: parsedModule.tableDiagnostics[name].settings ?? [] } : {}) })) },
    // Keep the canonical parsed tables as the runtime view instead of
    // recursively cloning every definition. `serializeModuleDictionary`
    // performs the deterministic BigInt-safe projection at export time.
    entities,
    globals: parsedModule.variables ?? [],
    slots,
    groups,
    enums,
    flags,
    references,
    arrays: [], scripts,
    evidence: [...slotEvidence, ...slotFlowEvidence, ...(parsedModule.scriptAnalysis?.calls ?? []).map((call, index) => ({ id: `call:${index}`, kind: "generated-analysis", sourceId: generatedAnalysisId, sourceIds: [...new Set([generatedAnalysisId, moduleFileSources.get("scripts.txt"), moduleFileSources.get(call.source?.file)].filter(Boolean))].sort(), ...call }))],
    conflicts,
    diagnostics: { tables: parsedModule.tableDiagnostics ?? {}, slots: parsedModule.slotAnalysis?.diagnostics ?? [], unresolvedCalls: parsedModule.scriptAnalysis?.unresolvedCalls ?? [], callGraph: (parsedModule.scriptAnalysis?.nodes ?? []).map(({ examples, callSourceFileCounts, unknownOpcodeSourceFileCounts, conditionSourceFileCounts, operationEffectSourceFileCounts, operandUses, ...summary }) => {
      // A call-analysis node is scoped to one source file (script nodes to
      // scripts.txt; container nodes include their table filename). Its total
      // operation source map therefore attributes every node-level category
      // without duplicating a file/count map for each category.
      const contributingFiles = Object.keys(summary.sourceFileCounts ?? {});
      if (!contributingFiles.length && summary.type === "script") contributingFiles.push("scripts.txt");
      const sourceIds = [...new Set([generatedAnalysisId, ...contributingFiles.map((file) => moduleFileSources.get(file)).filter(Boolean)])].sort();
      return {
        ...summary, sourceIds,
        operandUses: { readCandidates: operandUses.readCandidates, writeCandidates: operandUses.writeCandidates, unclassified: operandUses.unclassified },
      };
    }) },
    sources,
    overrides: normalizedOverrides,
    metadata: projectWmmx(wmmxMetadata),
    claims: overrideMerge.claims,
    fieldProvenance,
  };
  return result;
}

function resultFieldExists(field, parsedModule, slots, scripts, slotEvidence, slotFlowEvidence = []) {
  if (field === "slots") return slots.length > 0;
  if (field === "groups") return (parsedModule.groupAnalysis?.groups?.length ?? 0) > 0;
  if (field === "enums") return (parsedModule.groupAnalysis?.enumCandidates?.length ?? 0) > 0;
  if (field === "flags") return (parsedModule.groupAnalysis?.flagCandidates?.length ?? 0) > 0;
  if (field === "references") return (parsedModule.referenceAnalysis?.relations?.length ?? 0) > 0;
  if (field === "arrays") return true;
  if (field === "scripts") return scripts.length > 0;
  if (field === "evidence") return slotEvidence.length > 0 || slotFlowEvidence.length > 0 || (parsedModule.scriptAnalysis?.calls?.length ?? 0) > 0;
  return false;
}

function checkJsonIntegerTokens(text) {
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (char === "\\") i += 1;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') { inString = true; continue; }
    if (char === "-" || (char >= "0" && char <= "9")) {
      const token = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i))?.[0];
      if (!token) continue;
      if (!/[.eE]/.test(token)) {
        const integer = BigInt(token);
        if (integer > BigInt(Number.MAX_SAFE_INTEGER) || integer < BigInt(Number.MIN_SAFE_INTEGER)) throw new Error("Unsafe JSON integer; encode 64-bit values with the tagged BigInt form.");
      }
      i += token.length - 1;
    }
  }
}

function validateTree(value, { maxDepth = MAX_DEPTH, maxNodes = MAX_NODES, countSharedObjectsOnce = false } = {}) {
  let nodes = 0;
  const seenObjects = countSharedObjectsOnce ? new WeakSet() : null;
  const visit = (current, depth) => {
    if (seenObjects && current && typeof current === "object") {
      if (seenObjects.has(current)) return;
      seenObjects.add(current);
    }
    nodes += 1;
    if (nodes > maxNodes) throw new Error("Dictionary exceeds the node limit.");
    if (depth > maxDepth) throw new Error("Dictionary exceeds the nesting-depth limit.");
    if (typeof current === "number" && (!Number.isFinite(current) || (Number.isInteger(current) && !Number.isSafeInteger(current)))) throw new Error("Dictionary contains an invalid JSON number.");
    if (typeof current === "string" && current.length > 8_000_000) throw new Error("Dictionary contains an oversized text value.");
    if (Array.isArray(current)) {
      if (current.length > maxNodes) throw new Error("Dictionary array exceeds the item limit.");
      for (const child of current) visit(child, depth + 1);
    } else if (current && typeof current === "object") {
      const keys = Object.keys(current);
      for (const key of keys) {
        if (["__proto__", "prototype", "constructor"].includes(key)) throw new Error(`Dictionary contains forbidden key '${key}'.`);
        visit(current[key], depth + 1);
      }
    }
  };
  visit(value, 0);
}

/** Stable JSON export with explicit lossless BigInt tags. */
export function serializeModuleDictionary(dictionary) {
  assertDictionaryShape(dictionary);
  const compact = transformSpanFields(dictionary, "encode");
  return `${JSON.stringify(stableValue(compact))}\n`;
}

function xmlEscape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}
function wmmxScalar(value) {
  if (typeof value === "bigint") return value.toString();
  if (isRecord(value) && value.$type === "bigint" && typeof value.value === "string" && Object.keys(value).length === 2) return value.value;
  if (typeof value === "string" || typeof value === "number") return String(value);
  throw new Error("Unsupported WMMX scalar value.");
}

/** Export only the WMMX-shaped imported metadata and report every omitted extension. */
export function exportModuleDictionaryToWmmx(dictionary) {
  assertDictionaryShape(dictionary);
  const metadata = dictionary.metadata;
  if (!metadata || typeof metadata.moduleName !== "string" || !Number.isSafeInteger(metadata.version) || !isRecord(metadata.types) || !isRecord(metadata.groups) || !Array.isArray(metadata.slotSets)) {
    throw new Error("WMMX export requires imported WMMX metadata with a supported shape.");
  }
  const lines = [`<?xml version="1.0" encoding="utf-8"?>`, `<module xmlns="https://int19h.org/WarBender/wmmx.xsd" name="${xmlEscape(metadata.moduleName)}" version="${metadata.version}">`];
  for (const name of Object.keys(metadata.types).sort()) {
    const type = metadata.types[name];
    if (!isRecord(type) || !["enum", "flags"].includes(type.kind) || !Array.isArray(type.options)) throw new Error(`Unsupported WMMX type '${name}'.`);
    lines.push(`  <${type.kind} name="${xmlEscape(name)}">`);
    for (const option of type.options) lines.push(`    <option name="${xmlEscape(option.name)}" value="${xmlEscape(wmmxScalar(option.value))}"/>`);
    lines.push(`  </${type.kind}>`);
  }
  for (const ofType of Object.keys(metadata.groups).sort()) {
    const groups = metadata.groups[ofType];
    if (!isRecord(groups)) throw new Error(`Unsupported WMMX groups for '${ofType}'.`);
    const entries = Object.keys(groups).sort().map((name) => {
      const ranges = groups[name];
      if (!Array.isArray(ranges) || ranges.some((range) => !Array.isArray(range) || range.length !== 2 || range.some((n) => !Number.isSafeInteger(n) || n < 0))) throw new Error(`Unsupported WMMX group '${name}'.`);
      return `    <group name="${xmlEscape(name)}" range="${ranges.flat().join(" ")}"/>`;
    });
    if (entries.length) lines.push(`  <groups of="${xmlEscape(ofType)}">`, ...entries, "  </groups>");
  }
  for (const set of metadata.slotSets) {
    if (!isRecord(set) || typeof set.of !== "string") throw new Error("Unsupported WMMX slot selector.");
    const selector = [...(set.ids ?? []), ...(set.templateIds ?? [])];
    const attrs = [`of="${xmlEscape(set.of)}"`];
    if (set.ids?.length) attrs.push(`id="${xmlEscape(set.ids.join(" "))}"`);
    if (set.templateIds?.length) attrs.push(`template-id="${xmlEscape(set.templateIds.join(" "))}"`);
    if (selector.length && selector.some((value) => typeof value === "object")) throw new Error("Unsupported WMMX selector value.");
    lines.push(`  <slots ${attrs.join(" ")}>`);
    if (set.arrayType) lines.push(`    <array type="${xmlEscape(set.arrayType)}"/>`);
    else for (const slot of set.entries ?? []) lines.push(`    <slot index="${slot.index}"${slot.name == null ? "" : ` name="${xmlEscape(slot.name)}"`}${slot.type === "int64" ? "" : ` type="${xmlEscape(slot.type)}"`}/>`);
    lines.push("  </slots>");
  }
  lines.push("</module>");
  const lossPaths = ["entities", "globals", "slots (generated analysis)", "groups (generated analysis)", "enums (generated analysis)", "flags (generated analysis)", "arrays", "scripts", "evidence", "conflicts", "diagnostics", "sources", "overrides", "claims", "fieldProvenance"];
  return { xml: `${lines.join("\n")}\n`, lossReport: { format: "warbender-wmmx-loss-report", formatVersion: 1, preservedSource: "imported WMMX metadata", omittedPaths: lossPaths, conflictsPreservedOnlyInDictionary: dictionary.conflicts.length } };
}

/** Safe bounded import. Unknown fields are preserved and reported, never executed. */
export function importModuleDictionary(jsonText, { maxBytes = MAX_IMPORT_BYTES, maxDepth = MAX_DEPTH, maxNodes = MAX_NODES } = {}) {
  if (typeof jsonText !== "string") throw new Error("Dictionary input must be JSON text.");
  if (new TextEncoder().encode(jsonText).length > maxBytes) throw new Error("Dictionary exceeds the import size limit.");
  checkJsonIntegerTokens(jsonText);
  let dictionary;
  try {
    dictionary = JSON.parse(jsonText, (key, value) => {
      if (value && typeof value === "object" && !Array.isArray(value) && value.$type === "bigint") {
        const keys = Object.keys(value);
        if (keys.length !== 2 || typeof value.value !== "string" || value.value.length > 256 || !/^-?\d+$/.test(value.value)) throw new Error("Malformed tagged BigInt value.");
        return BigInt(value.value);
      }
      return value;
    });
  } catch (error) { throw new Error(`Invalid ModuleDictionary JSON: ${error.message}`); }
  validateTree(dictionary, { maxDepth, maxNodes });
  if (!dictionary || typeof dictionary !== "object" || Array.isArray(dictionary) || dictionary.format !== FORMAT) throw new Error("Expected a WarBender ModuleDictionary object.");
  const inputVersion = dictionary.formatVersion;
  if (inputVersion !== LEGACY_FORMAT_VERSION && inputVersion !== FORMAT_VERSION) throw new Error(`Unsupported ModuleDictionary version '${inputVersion}'.`);
  const diagnostics = [];
  if (inputVersion === LEGACY_FORMAT_VERSION) {
    dictionary.formatVersion = FORMAT_VERSION;
    diagnostics.push({ kind: "format-version-migrated", from: LEGACY_FORMAT_VERSION, to: FORMAT_VERSION, policy: "preserved-expanded-token-spans" });
  } else {
    dictionary = transformSpanFields(dictionary, "decode");
    validateTree(dictionary, { maxDepth, maxNodes, countSharedObjectsOnce: true });
  }
  assertDictionaryShape(dictionary);
  const unknownFields = Object.keys(dictionary).filter((key) => !ROOT_FIELDS.has(key)).sort();
  if (unknownFields.length) diagnostics.push({ kind: "unknown-fields-preserved", paths: unknownFields });
  if (dictionary.fieldProvenance === undefined) diagnostics.push({
    kind: inputVersion === LEGACY_FORMAT_VERSION ? "legacy-v1-field-provenance-missing" : "field-provenance-missing",
    policy: "preserve-without-inference",
  });
  return { dictionary, diagnostics };
}

export const MODULE_DICTIONARY_LIMITS = Object.freeze({ maxImportBytes: MAX_IMPORT_BYTES, maxDepth: MAX_DEPTH, maxNodes: MAX_NODES });
