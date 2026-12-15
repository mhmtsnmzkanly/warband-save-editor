import { findModuleIndex } from "../resolvers/references.js";
import { createRelationshipResolver } from "../resolvers/relationships.js";
import { allowsIndependentFields, CAPABILITY_STATUSES } from "../profiles/capabilities.js";

const I64_MIN = -(1n << 63n), I64_MAX = (1n << 63n) - 1n;
const FACTION_RAW_MIN = -1, FACTION_RAW_MAX = 1;
const SETTLEMENT_MIN = -100n, SETTLEMENT_MAX = 99n;
const PLAYER_FACTION_IDS = new Set(["fac_player_faction", "fac_player_supporters_faction"]);

function parseFloatValue(value, label) {
  const parsed = parseFiniteNumber(value, label);
  const stored = Math.fround(parsed);
  if (!Number.isFinite(stored)) throw new RangeError(`${label} is outside the Float32 range.`);
  if (stored < FACTION_RAW_MIN || stored > FACTION_RAW_MAX) throw new RangeError("Stored faction relation must be between -1 and 1. This is a raw save range, not an engine relation scale.");
  return stored;
}

function parseFiniteNumber(value, label) {
  if (typeof value !== "number" && typeof value !== "string") throw new RangeError(`${label} must be a finite number.`);
  const text = String(value).trim();
  if (!text || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) throw new RangeError(`${label} must be a finite number.`);
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) throw new RangeError(`${label} must be a finite number.`);
  return parsed;
}

function parseInteger(value, label) {
  if (typeof value !== "bigint" && typeof value !== "number" && typeof value !== "string") throw new RangeError(`${label} must be a whole number.`);
  const text = String(value).trim();
  if (!/^-?\d+$/.test(text)) throw new RangeError(`${label} must be a whole number.`);
  let result;
  try { result = BigInt(text); } catch { throw new RangeError(`${label} must be a whole number.`); }
  if (result < I64_MIN || result > I64_MAX) throw new RangeError(`${label} is outside the serialized int64 range.`);
  return result;
}

function nativeGate(profileEvaluation, table) {
  if (profileEvaluation?.profile?.id !== "native") return "Native relationship actions require an evaluated Native profile.";
  const state = profileEvaluation.compatibility?.state;
  if (!allowsIndependentFields(profileEvaluation.compatibility)) return `Native relationship actions are disabled for ${state} profile compatibility.`;
  if (!profileEvaluation.compatibility?.matchedDependencies?.includes(`table:${table}`)) return `Required ${table} table fingerprint did not match the Native reference.`;
  return null;
}

function capabilityGate(profileEvaluation, id) {
  const capability = profileEvaluation?.capabilities?.get(id);
  const requiredEvidence = ["EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"];
  return capability?.enabled && capability.status === CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED
    && requiredEvidence.every((evidence) => capability.evidence?.includes(evidence))
    ? null : capability?.reason ?? `Write evidence for '${id}' is unavailable.`;
}

function resolveFactionPair({ source, target, context, editor, profileEvaluation }) {
  const gate = nativeGate(profileEvaluation, "factions") ?? capabilityGate(profileEvaluation, "relationships.faction-pair-write");
  if (gate) return { enabled: false, reason: gate };
  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) return { enabled: false, reason: "Resolver context does not match the active save." };
  const module = context.snapshot?.module;
  const parseRef = (input) => typeof input === "string" ? findModuleIndex(module, "factions", input)
    : Number.isSafeInteger(input?.index) && (!input.namespace || input.namespace === "factions") ? input.index : input;
  const sourceIndex = parseRef(source), targetIndex = parseRef(target);
  const defs = module?.entities?.factions;
  if (!Number.isSafeInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= (defs?.length ?? 0)
      || !editor.game.factions?.[sourceIndex]) return { enabled: false, reason: "Source faction reference is invalid." };
  if (!Number.isSafeInteger(targetIndex) || targetIndex < 0 || targetIndex >= (defs?.length ?? 0)
      || !editor.game.factions?.[targetIndex]) return { enabled: false, reason: "Target faction reference is invalid." };
  if (sourceIndex === targetIndex) return { enabled: false, reason: "Faction self-relations are not editable by this action." };
  const sourcePath = ["factions", sourceIndex, "relations", targetIndex];
  const targetPath = ["factions", targetIndex, "relations", sourceIndex];
  const sourceStored = editor.get(sourcePath), targetStored = editor.get(targetPath);
  const sourceValue = unwrap(sourceStored), targetValue = unwrap(targetStored);
  if (!Number.isFinite(sourceValue) || !Number.isFinite(targetValue)) return { enabled: false, reason: "Both stored Float32 relation entries must exist and be finite." };
  if (!editor.schemaAt(sourcePath) || !editor.schemaAt(targetPath)) return { enabled: false, reason: "Both relation entries must have an editable Float32 schema." };
  if (sourceValue < FACTION_RAW_MIN || sourceValue > FACTION_RAW_MAX || targetValue < FACTION_RAW_MIN || targetValue > FACTION_RAW_MAX) return { enabled: false, reason: "Stored relation is outside the observed Native fixture range [-1, 1]; it is preserved and not normalized." };
  const sourceSymbol = defs[sourceIndex]?.id, targetSymbol = defs[targetIndex]?.id;
  return {
    enabled: true, sourceIndex, targetIndex, sourceSymbol, targetSymbol, sourcePath, targetPath,
    sourceValue, targetValue, symmetric: Object.is(sourceValue, targetValue),
    warnings: [
      ...(profileEvaluation.compatibility.state === "PARTIAL_MATCH" ? profileEvaluation.compatibility.warnings ?? [] : []),
      "Direct stored Float32 edit only. The [-1, 1] bound is observed in the Native reference save; engine set_relation scale and conversion are not runtime-verified.",
      "Faction relation edits do not declare war, make peace, update truces, quests, AI state, events, or player kingdom membership.",
      PLAYER_FACTION_IDS.has(sourceSymbol) || PLAYER_FACTION_IDS.has(targetSymbol) ? "Player faction and supporters faction are distinct records; this explicit pair edit does not infer or update political membership." : null,
    ].flat().filter(Boolean),
  };
}

function resolveSettlement({ settlement, context, editor, profileEvaluation }) {
  const gate = nativeGate(profileEvaluation, "parties") ?? capabilityGate(profileEvaluation, "relationships.settlement-player-write");
  if (gate) return { enabled: false, reason: gate };
  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) return { enabled: false, reason: "Resolver context does not match the active save." };
  const index = typeof settlement === "string" ? findModuleIndex(context.snapshot.module, "parties", settlement)
    : Number.isSafeInteger(settlement?.index) && (!settlement.namespace || settlement.namespace === "parties") ? settlement.index : settlement;
  if (!Number.isSafeInteger(index) || index < 0 || index >= (context.snapshot.module.entities.parties?.length ?? 0)) return { enabled: false, reason: "Settlement party reference is invalid." };
  const resolved = createRelationshipResolver(context).getSettlementRelation(index);
  if (!resolved.value) return { enabled: false, reason: resolved.issues?.[0] ?? "Settlement identity or relation slot is unavailable." };
  const kind = resolved.value.settlement.kind;
  if (!new Set(["town", "village"]).has(kind)) return { enabled: false, reason: kind === "castle" ? "Castle relation writing is disabled; Native source call sites and save behavior were not separately verified for castles." : "Only present Native town and village center records are supported." };
  const slot = profileEvaluation.profile?.slots?.party?.centerPlayerRelation?.value;
  const record = editor.game.parties?.items?.[index];
  if (!record || record.present === false) return { enabled: false, reason: "Party record is absent; absent records are never created or extended." };
  if (!Array.isArray(record.slots) || !Number.isSafeInteger(slot) || slot < 0 || slot >= record.slots.length || record.slots[slot] === undefined) return { enabled: false, reason: "Native center relation slot is missing; slot arrays are never extended." };
  const path = ["parties", "items", index, "slots", slot];
  const before = editor.get(path);
  if (typeof before !== "bigint" || !editor.schemaAt(path)) return { enabled: false, reason: "Settlement relation must be a present int64 slot with an editable schema." };
  if (before < SETTLEMENT_MIN || before > SETTLEMENT_MAX) return { enabled: false, reason: "Stored settlement relation is outside the Native script result range [-100, 99]; it is preserved without clamping." };
  return { enabled: true, index, symbol: context.snapshot.module.entities.parties[index]?.id, kind, path, before, slot, warnings: [
    ...(profileEvaluation.compatibility.state === "PARTIAL_MATCH" ? profileEvaluation.compatibility.warnings ?? [] : []),
    "Direct center-side relation slot edit only. This does not run Native notifications, achievement checks, village volunteer refresh, or talk-state refresh.",
    "Settlement relation is distinct from owner relation, prosperity, ownership, and faction membership.",
  ] };
}

function planFaction(operation, params, context) {
  const eligibility = resolveFactionPair({ source: params.source, target: params.target, ...context });
  if (!eligibility.enabled) return { failures: [eligibility.reason], targetEntityId: `factions:${String(params.source)}:${String(params.target)}` };
  let next;
  try {
    if (operation === "set" || operation === "normalize") next = parseFloatValue(params.value, "Stored faction relation");
    else {
      const amount = parseFiniteNumber(params.value, "Faction relation adjustment");
      if (amount < 0) throw new RangeError("Faction relation adjustment must be zero or positive.");
      if (!eligibility.symmetric) throw new RangeError("Cannot add to or subtract from an asymmetric pair without choosing a direction or explicitly setting a common value.");
      next = parseFloatValue(operation === "add" ? eligibility.sourceValue + amount : eligibility.sourceValue - amount, "Resulting faction relation");
    }
  } catch (error) { return { failures: [error.message], targetEntityId: `factions:${eligibility.sourceIndex}:${eligibility.targetIndex}` }; }
  if (Object.is(next, eligibility.sourceValue) && Object.is(next, eligibility.targetValue)) return { failures: ["Both faction entries already have the requested value; no change was planned."], targetEntityId: `factions:${eligibility.sourceIndex}:${eligibility.targetIndex}` };
  return {
    targetEntityId: `faction-pair:${Math.min(eligibility.sourceIndex, eligibility.targetIndex)}:${Math.max(eligibility.sourceIndex, eligibility.targetIndex)}`,
    changes: [{ path: eligibility.sourcePath, value: next }, { path: eligibility.targetPath, value: next }],
    warnings: eligibility.warnings,
    details: { source: { index: eligibility.sourceIndex, symbol: eligibility.sourceSymbol }, target: { index: eligibility.targetIndex, symbol: eligibility.targetSymbol }, previous: { sourceToTarget: eligibility.sourceValue, targetToSource: eligibility.targetValue }, next: { sourceToTarget: next, targetToSource: next }, symmetryBefore: eligibility.symmetric ? "SYMMETRIC" : "ASYMMETRIC", savePaths: [eligibility.sourcePath.join("."), eligibility.targetPath.join(".")], compatibility: context.profileEvaluation.compatibility.state, semantics: "DIRECT_STORED_FLOAT32_PAIR_EDIT" },
  };
}

function planSettlement(operation, params, context) {
  const eligibility = resolveSettlement({ settlement: params.settlement, ...context });
  if (!eligibility.enabled) return { failures: [eligibility.reason], targetEntityId: `parties:${String(params.settlement)}` };
  let next;
  try {
    if (operation === "set") next = parseInteger(params.value, "Settlement relation");
    else {
      const amount = parseInteger(params.value, "Settlement relation adjustment");
      if (amount < 0n) throw new RangeError("Settlement relation adjustment must be zero or positive.");
      next = operation === "add" ? eligibility.before + amount : eligibility.before - amount;
    }
  } catch (error) { return { failures: [error.message], targetEntityId: `parties:${eligibility.index}` }; }
  if (next < SETTLEMENT_MIN || next > SETTLEMENT_MAX) return { failures: ["Settlement relation must remain between -100 and 99. Native val_clamp's exclusive upper bound produces 99; direct edits reject rather than clamp."], targetEntityId: `parties:${eligibility.index}` };
  if (next === eligibility.before) return { failures: ["Settlement relation is already at the requested value; no change was planned."], targetEntityId: `parties:${eligibility.index}` };
  return {
    targetEntityId: `settlement:${eligibility.index}`,
    changes: [{ path: eligibility.path, value: next }], warnings: eligibility.warnings,
    details: { settlement: { index: eligibility.index, symbol: eligibility.symbol, kind: eligibility.kind }, previous: eligibility.before, next, savePath: eligibility.path.join("."), compatibility: context.profileEvaluation.compatibility.state, semantics: "DIRECT_STORED_CENTER_PLAYER_RELATION_EDIT" },
  };
}

function unwrap(value) { return value && typeof value === "object" && Object.hasOwn(value, "value") ? value.value : value; }

export function evaluateFactionPairWriteEligibility(input = {}) { return resolveFactionPair(input); }
export function evaluateSettlementRelationWriteEligibility(input = {}) { return resolveSettlement(input); }

export function registerFactionSettlementActions(registry) {
  const definitions = [
    ["relationship.faction.setMutual", "Set mutual faction relation", "Set both stored Float32 faction matrix entries explicitly.", "set", "relationship.faction"],
    ["relationship.faction.addMutual", "Increase mutual faction relation", "Add to a symmetric stored faction pair.", "add", "relationship.faction"],
    ["relationship.faction.subtractMutual", "Decrease mutual faction relation", "Subtract from a symmetric stored faction pair.", "subtract", "relationship.faction"],
    ["relationship.faction.normalizePair", "Set explicit faction pair value", "Explicitly set both directions, including an asymmetric pair.", "normalize", "relationship.faction"],
  ];
  for (const [id, title, description, operation, family] of definitions) registry.register({
    id, title, description,
    parameters: [{ name: "source", type: "faction-reference", required: true }, { name: "target", type: "faction-reference", required: true }, { name: "value", type: "float32", required: true }],
    capabilities: ["relationships.faction-pair-write"], profileRequirements: ["native", "table:factions", "relationships.faction-pair-write"],
    preconditions: ["valid distinct factions", "matching faction table fingerprint", "both finite Float32 matrix entries present", "observed raw value range [-1,1]"],
    limitations: ["Direct stored pair edit only; not proven equivalent to engine set_relation.", "No war, peace, truce, AI, quest, membership, or diplomacy side effects are implemented."],
    plan: (input) => planFaction(operation, input.params, input),
  });
  for (const [id, title, description, operation] of [
    ["relationship.settlement.setBase", "Set settlement relation", "Set the stored player relation on a supported town or village.", "set"],
    ["relationship.settlement.addBase", "Increase settlement relation", "Add to a supported town or village relation.", "add"],
    ["relationship.settlement.subtractBase", "Decrease settlement relation", "Subtract from a supported town or village relation.", "subtract"],
  ]) registry.register({
    id, title, description,
    parameters: [{ name: "settlement", type: "party-reference", required: true }, { name: "value", type: "bigint", required: true }],
    capabilities: ["relationships.settlement-player-write"], profileRequirements: ["native", "table:parties", "relationships.settlement-player-write"],
    preconditions: ["profile-confirmed present Native center", "town or village only", "existing int64 slot 26", "stored range [-100,99]"],
    limitations: ["Direct center slot edit only; Native script side effects are not run.", "Castle, absent, mobile and system parties are disabled."],
    plan: (input) => planSettlement(operation, input.params, input),
  });
  return registry;
}
