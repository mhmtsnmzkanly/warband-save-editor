const ENTITY_TABLES = [
  ["factions.txt", "factions"], ["troops.txt", "troops"], ["item_kinds1.txt", "items"],
  ["parties.txt", "parties"], ["party_templates.txt", "party_templates"], ["quests.txt", "quests"],
  ["scenes.txt", "scenes"], ["map_icons.txt", "map_icons"], ["scripts.txt", "scripts"],
];
const MAX_FLAG_BITS = 64;
const SAMPLE_LIMIT = 8;

/** Parse numeric ID assignments as inert text; never evaluates Python source. */
export function parseModuleIdSymbols(sourceText, { namespace, compiledRows = [], stripPrefix = "" } = {}) {
  const symbols = [];
  const pattern = /^\s*([A-Za-z_]\w*)\s*=\s*(\d+)\s*(?:#.*)?$/gm;
  for (let match; (match = pattern.exec(sourceText));) {
    const [, id, rawIndex] = match;
    const index = Number(rawIndex);
    if (!Number.isSafeInteger(index)) continue;
    const compiledId = stripPrefix && id.startsWith(stripPrefix) ? id.slice(stripPrefix.length) : id;
    const row = compiledRows[index];
    const line = sourceText.slice(0, match.index).split(/\r?\n/).length;
    const lineStart = Math.max(sourceText.lastIndexOf("\n", match.index - 1), sourceText.lastIndexOf("\r", match.index - 1)) + 1;
    const idStart = match.index + match[0].indexOf(id) - lineStart + 1;
    const valueStart = match.index + match[0].lastIndexOf(rawIndex) - lineStart + 1;
    symbols.push({ id, index, line, tokenSpans: {
      id: { startColumn: idStart, endColumn: idStart + id.length },
      value: { startColumn: valueStart, endColumn: valueStart + rawIndex.length },
    }, marker: id.endsWith("_begin") ? "begin-candidate" : id.endsWith("_end") ? "end-candidate" : null,
      compiledId, aligns: row ? row.id === compiledId : null });
  }
  const boundaries = symbols.filter((symbol) => symbol.marker);
  return {
    format: "warbender-module-id-source-audit",
    formatVersion: 2,
    namespace: namespace ?? null,
    source: "numeric-id-assignments",
    executable: false,
    counts: { symbols: symbols.length, aligned: symbols.filter((symbol) => symbol.aligns === true).length, mismatched: symbols.filter((symbol) => symbol.aligns === false).length, outOfRange: symbols.filter((symbol) => symbol.aligns === null).length, boundaries: boundaries.length },
    symbols,
    boundaries,
    limitations: ["Marker names are not assumed to define membership or inclusive/exclusive behavior without operation-use evidence.", "This is an audit of supplied text against a chosen compiled table, not a version identity proof."],
  };
}

function prefixToken(id) {
  const parts = String(id ?? "").split("_");
  return parts.length >= 2 && parts[0] ? parts[1] : null;
}

function buildPrefixCandidates(namespace, rows) {
  const members = new Map();
  for (const row of rows ?? []) {
    const token = prefixToken(row.id);
    if (!token) continue;
    if (!members.has(token)) members.set(token, []);
    members.get(token).push({ index: row.index, id: row.id });
  }
  const groups = [];
  for (const [token, values] of members) {
    if (values.length < 2) continue;
    const sorted = values.sort((a, b) => a.index - b.index);
    const ranges = [];
    for (const entry of sorted) {
      const last = ranges.at(-1);
      if (last && entry.index === last.endExclusive) last.endExclusive += 1;
      else ranges.push({ start: entry.index, endExclusive: entry.index + 1 });
    }
    groups.push({
      key: `group:${namespace}:prefix:${token}`,
      namespace,
      label: `shared-prefix:${token}`,
      candidateKind: "compiled-id-prefix",
      confidence: "candidate",
      memberCount: sorted.length,
      memberIndices: sorted.map(({ index }) => index),
      ranges,
      sourceVerifiedBoundary: false,
      examples: sorted.slice(0, SAMPLE_LIMIT).map(({ index, id }) => ({ index, id })),
    });
  }
  return groups;
}

function collectFlagCandidates(namespace, rows) {
  const bits = new Map();
  for (const row of rows ?? []) {
    for (const field of ["flags", "capabilities"]) {
      const raw = row[field];
      if (raw === undefined || raw === null) continue;
      let value;
      try { value = BigInt(raw); } catch { continue; }
      if (value < 0n) continue;
      for (let bit = 0; bit < MAX_FLAG_BITS; bit += 1) {
        if ((value & (1n << BigInt(bit))) === 0n) continue;
        const key = `${field}:${bit}`;
        if (!bits.has(key)) bits.set(key, { key: `flag-candidate:${namespace}:${field}:${bit}`, namespace, field, bitIndex: bit, setCount: 0, examples: [] });
        const entry = bits.get(key);
        entry.setCount += 1;
        if (entry.examples.length < SAMPLE_LIMIT) entry.examples.push({ index: row.index, id: row.id, raw: value.toString() });
      }
    }
  }
  return [...bits.values()].sort((a, b) => a.field.localeCompare(b.field) || a.bitIndex - b.bitIndex);
}

/** Compile conservative prefix groups and raw flag-bit observations from parsed tables. */
export function analyzeModuleGroups(module) {
  const groups = [];
  const flagCandidates = [];
  const enumCandidates = [];
  const tableCounts = {};
  for (const [fileName, namespace] of ENTITY_TABLES) {
    const records = module?.[fileName];
    if (!Array.isArray(records)) continue;
    tableCounts[namespace] = records.length;
    groups.push(...buildPrefixCandidates(namespace, records));
    flagCandidates.push(...collectFlagCandidates(namespace, records));
  }
  for (const slot of module?.slotAnalysis?.slots ?? []) {
    for (const literal of slot.comparisonLiterals ?? []) {
      if (literal.count < 2) continue;
      enumCandidates.push({ key: `enum-candidate:${slot.namespace}:${slot.scope.kind}:${slot.scope.expression}:${slot.slotIndex}:${literal.raw}`, namespace: slot.namespace, scope: slot.scope, slotIndex: slot.slotIndex, rawValue: literal.raw, occurrences: literal.count, candidateKind: literal.candidateKind, evidenceKind: "compiled-slot-comparison", sourceFileCounts: literal.sourceFileCounts ?? {}, sourceExamples: literal.sourceExamples ?? [], sourceExampleOverflow: literal.sourceExampleOverflow ?? 0 });
    }
  }
  return {
    format: "warbender-module-group-analysis",
    formatVersion: 1,
    source: "compiled-symbol-order-and-fields",
    executable: false,
    counts: { namespaces: Object.keys(tableCounts).length, records: Object.values(tableCounts).reduce((a, b) => a + b, 0), groupCandidates: groups.length, flagBitCandidates: flagCandidates.length, enumValueCandidates: enumCandidates.length },
    tableCounts,
    groups: groups.sort((a, b) => a.namespace.localeCompare(b.namespace) || a.label.localeCompare(b.label)),
    flagCandidates,
    enumCandidates: enumCandidates.sort((a, b) => a.namespace.localeCompare(b.namespace) || a.scope.expression.localeCompare(b.scope.expression) || a.slotIndex - b.slotIndex || a.rawValue.localeCompare(b.rawValue)),
    limitations: ["Prefix groups are lexical candidates, not source-defined entity boundaries.", "Flag bits retain raw field provenance but have no inferred names or meaning.", "No inferred group, enum or flag grants write capability."],
  };
}
