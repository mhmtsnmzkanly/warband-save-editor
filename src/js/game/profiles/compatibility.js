const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const rotr = (value, count) => (value >>> count) | (value << (32 - count));

// Small synchronous SHA-256 implementation keeps fingerprints available in
// Node and in file:// browser contexts where WebCrypto may not be exposed.
export function sha256Hex(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  if (!(bytes instanceof Uint8Array)) throw new TypeError("SHA-256 input must be a string or Uint8Array");
  const bitLength = BigInt(bytes.length) * 8n;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const data = new Uint8Array(paddedLength); data.set(bytes); data[bytes.length] = 0x80;
  for (let i = 0; i < 8; i += 1) data[paddedLength - 1 - i] = Number((bitLength >> BigInt(i * 8)) & 0xffn);
  const hash = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) { const p = offset + i * 4; w[i] = (data[p] << 24) | (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3]; }
    for (let i = 16; i < 64; i += 1) { const x = w[i - 15], y = w[i - 2]; const s0 = rotr(x,7) ^ rotr(x,18) ^ (x >>> 3); const s1 = rotr(y,17) ^ rotr(y,19) ^ (y >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0; }
    let [a,b,c,d,e,f,g,h] = hash;
    for (let i = 0; i < 64; i += 1) { const s1 = rotr(e,6) ^ rotr(e,11) ^ rotr(e,25); const ch = (e & f) ^ (~e & g); const t1 = (h + s1 + ch + K[i] + w[i]) >>> 0; const s0 = rotr(a,2) ^ rotr(a,13) ^ rotr(a,22); const maj = (a & b) ^ (a & c) ^ (b & c); const t2 = (s0 + maj) >>> 0; h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0; }
    hash[0]=(hash[0]+a)>>>0;hash[1]=(hash[1]+b)>>>0;hash[2]=(hash[2]+c)>>>0;hash[3]=(hash[3]+d)>>>0;hash[4]=(hash[4]+e)>>>0;hash[5]=(hash[5]+f)>>>0;hash[6]=(hash[6]+g)>>>0;hash[7]=(hash[7]+h)>>>0;
  }
  return [...hash].map((value) => value.toString(16).padStart(8, "0")).join("");
}

export function fingerprintIds(ids) {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string")) throw new TypeError("ID fingerprint requires an array of strings");
  return sha256Hex(new TextEncoder().encode(ids.join("\n")));
}

function rowsFor(module, table) {
  if (table === "variables") return module?.variables;
  return module?.entities?.[table];
}
function recordsFor(game, table) {
  if (table === "variables") return game?.global_variables;
  const value = game?.[table];
  return Array.isArray(value) ? value : value?.items;
}
function symbolIndex(module, namespace, id) {
  const rows = namespace === "variables" ? module?.variables : module?.entities?.[namespace];
  const row = rows?.find((entry) => entry.id === id);
  return row?.index ?? -1;
}

export function evaluateProfileCompatibility(profile, { game, module, metadata = module?.metadata ?? null } = {}) {
  const matched = [], mismatched = [], warnings = [], matchedDependencies = [];
  const moduleName = module?.settings?.module_name ?? null;
  const moduleVersion = game?.header?.module_version ?? null;
  const gameVersion = game?.header?.game_version ?? null;
  let sawEvidence = false;
  let decisiveMismatch = false;
  const add = (ok, item, dependency, { decisive = true } = {}) => {
    sawEvidence = true;
    (ok ? matched : mismatched).push(item);
    if (ok && dependency && !matchedDependencies.includes(dependency)) matchedDependencies.push(dependency);
    if (!ok && decisive) decisiveMismatch = true;
  };

  if (!module) warnings.push("No compiled module is loaded; module identity cannot be checked.");
  if (module) {
    for (const [table, reference] of Object.entries(profile.referenceTables)) {
      const rows = rowsFor(module, table);
      if (!Array.isArray(rows)) { add(false, { kind: "table", table, expected: reference.count, actual: null, reason: "table missing" }, `table:${table}`); continue; }
      const ids = rows.map((row) => row.id);
      const hash = fingerprintIds(ids);
      const equal = ids.length === reference.count && hash === reference.sha256;
      if (!equal && table === "item_kinds") warnings.push("Item IDs differ from the Native reference. Item-dependent operations are unavailable.");
      add(equal, { kind: "table", table, expectedCount: reference.count, actualCount: ids.length, expectedFingerprint: reference.sha256, actualFingerprint: hash }, `table:${table}`);
    }

    for (const identity of Object.values(profile.identities).flatMap((group) => Object.values(group))) {
      const index = symbolIndex(module, identity.namespace, identity.id);
      add(index >= 0, { kind: "symbol", namespace: identity.namespace, id: identity.id, index: index >= 0 ? index : null }, `symbol:${identity.namespace}:${identity.id}`);
    }
  }

  if (game && module) {
    for (const table of ["troops", "factions", "item_kinds", "variables"]) {
      const expected = rowsFor(module, table)?.length;
      const actual = recordsFor(game, table)?.length;
      const valid = Number.isInteger(expected) && Number.isInteger(actual) && (table === "variables" ? actual >= expected : actual === expected);
      add(valid,
        { kind: "save-structure", table, expectedCount: expected ?? null, ...(table === "variables" ? { requiredMinimum: expected ?? null } : {}), actualCount: actual ?? null }, `structure:${table}`);
    }
    const playerIndex = symbolIndex(module, "troops", profile.identities.troops.player.id);
    const mainPartyIndex = symbolIndex(module, "parties", profile.identities.parties.mainParty.id);
    const playerRecord = recordsFor(game, "troops")?.[playerIndex];
    const partyRecord = recordsFor(game, "parties")?.[mainPartyIndex];
    const gold = playerRecord?.inventory?.gold;
    if (Number.isInteger(gold) && gold >= 0 && gold <= 0xffffffff) matchedDependencies.push("structure:player-gold");
    const playerStackFound = partyRecord?.stacks?.some((stack) => stack.troop_id === playerIndex || stack.troop_id?.value === playerIndex);
    add(Boolean(playerRecord) && Boolean(partyRecord) && playerStackFound,
      { kind: "save-structure", path: "player/main-party", playerIndex, partyIndex: mainPartyIndex, playerRecord: Boolean(playerRecord), partyRecord: Boolean(partyRecord), playerStackFound: Boolean(playerStackFound) }, "structure:player-main-party");
  } else if (!game) warnings.push("No parsed save model is loaded; save structure was not checked.");
  else warnings.push("No compiled module is loaded; save structure could not be compared with module tables.");

  if (gameVersion !== null) add(profile.compatibility.gameVersions.includes(gameVersion), { kind: "game-version", expected: profile.compatibility.gameVersions, actual: gameVersion }, "version:game");
  else warnings.push("Save game version is unavailable.");
  if (moduleVersion !== null) add(profile.compatibility.moduleVersions.includes(moduleVersion), { kind: "module-version", expected: profile.compatibility.moduleVersions, actual: moduleVersion }, "version:module");
  else warnings.push("Save module version is unavailable.");

  if (moduleName !== null) {
    const exactName = profile.compatibility.moduleNames.includes(moduleName);
    add(exactName, { kind: "module-name", expected: profile.compatibility.moduleNames, actual: moduleName }, "module-name", { decisive: false });
    if (!exactName) warnings.push(`module.ini names '${moduleName}', while this profile reference is '${profile.compatibility.moduleNames.join(" or ")}'; ID order alone does not establish mod identity.`);
  } else warnings.push("module.ini module_name is unavailable.");
  if (metadata) {
    const metadataNameMatches = profile.compatibility.metadataNames.includes(metadata.moduleName);
    const metadataVersionMatches = profile.compatibility.metadataVersions.includes(metadata.version);
    add(metadataNameMatches && metadataVersionMatches,
      { kind: "wmmx", expectedNames: profile.compatibility.metadataNames, expectedVersions: profile.compatibility.metadataVersions, actualName: metadata.moduleName, actualVersion: metadata.version }, "wmmx", { decisive: false });
    if (!metadataNameMatches || !metadataVersionMatches) warnings.push(`WMMX metadata identity/version differs (${metadata.moduleName} v${metadata.version}); metadata is not proof of save provenance.`);
  } else warnings.push("WMMX metadata is absent; names for slots and groups are unavailable.");

  const state = decisiveMismatch ? "MISMATCH" : !sawEvidence ? "UNKNOWN"
    : mismatched.length === 0 && warnings.length === 0
      ? "MATCHED_REFERENCE" : "PARTIAL_MATCH";
  const summary = state === "MATCHED_REFERENCE" ? "All configured reference evidence matched; this is not proof of script-level or in-game equivalence."
    : state === "PARTIAL_MATCH" ? "Some reference evidence matched, with missing or non-identical module metadata."
      : state === "MISMATCH" ? "One or more decisive module, symbol, version, or save-structure checks conflict with this profile."
        : "There is not enough evidence to evaluate this profile.";
  return Object.freeze({ profileId: profile.id, state, summary, matched: Object.freeze(matched), mismatched: Object.freeze(mismatched), warnings: Object.freeze(warnings), matchedDependencies: Object.freeze(matchedDependencies) });
}
