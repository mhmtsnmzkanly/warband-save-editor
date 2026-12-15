import { findModuleIndex } from "../resolvers/references.js";
import { createCharacterResolver } from "../resolvers/characters.js";
import { createPlayerResolver } from "../resolvers/player.js";
import { createRelationshipResolver } from "../resolvers/relationships.js";
import { allowsIndependentFields, CAPABILITY_STATUSES } from "../profiles/capabilities.js";

const MIN_RELATION = -100n;
const MAX_RELATION = 100n;
const I64_MIN = -(1n << 63n);
const I64_MAX = (1n << 63n) - 1n;
const ALLOWED_ROLES = new Set([
  "ruler", "lord-vassal", "companion", "lady", "claimant", "other-npc",
  "village-elder-candidate", "merchant-candidate", "guild-master-candidate",
]);
const WRITE_EVIDENCE = ["EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"];

function parseInteger(value, label) {
  if (typeof value !== "bigint" && typeof value !== "string" && typeof value !== "number") throw new RangeError(`${label} must be a whole number.`);
  const text = String(value).trim();
  if (!/^-?\d+$/.test(text)) throw new RangeError(`${label} must be a whole number.`);
  try { return BigInt(text); } catch { throw new RangeError(`${label} must be a whole number.`); }
}

function getModuleIndex(module, input) {
  if (typeof input === "string") return findModuleIndex(module, "troops", input);
  if (typeof input === "number") return Number.isSafeInteger(input) ? input : -1;
  if (!input || typeof input !== "object" || (input.namespace && input.namespace !== "troops")) return -1;
  if (Number.isSafeInteger(input.index)) return input.index;
  return typeof input.symbol === "string" ? findModuleIndex(module, "troops", input.symbol) : -1;
}

function profileGate(evaluation) {
  const compatibility = evaluation?.compatibility;
  if (evaluation?.profile?.id !== "native" || !compatibility) return "Native character relationship editing requires an evaluated Native profile.";
  if (!allowsIndependentFields(compatibility)) return `Native character relationship editing is disabled for ${compatibility.state} profile compatibility.`;
  if (!compatibility.matchedDependencies?.includes("table:troops")) return "The Native troop ID sequence fingerprint did not match.";
  const capability = evaluation.capabilities?.get("relationships.character-pair-write");
  if (!capability?.enabled || capability.status !== CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED
    || !WRITE_EVIDENCE.every((item) => capability.evidence?.includes(item))) {
    return capability?.reason ?? "Controlled mutual relation write evidence is unavailable.";
  }
  return null;
}

function characterEligibility(context, index, editor) {
  const characterResult = createCharacterResolver(context).getCharacter(index);
  const character = characterResult.value;
  if (!character || !["RESOLVED", "CONDITIONAL"].includes(characterResult.status)) return { ok: false, reason: "Character identity or classification is unavailable." };
  const tags = new Set(character.roleTags ?? []);
  if (tags.has("regular-soldier")) return { ok: false, reason: "Regular soldiers are outside the supported character relationship set." };
  if (tags.has("system-troop")) return { ok: false, reason: "System troops are outside the supported character relationship set." };
  if (![...tags].some((tag) => ALLOWED_ROLES.has(tag))) return { ok: false, reason: "This troop has no supported Native character role; hero status alone is insufficient." };
  const troop = editor.game.troops?.[index];
  if (!troop || !Array.isArray(troop.slots)) return { ok: false, reason: "Character save record or slot array is absent." };
  return { ok: true, character, troop };
}

export function evaluateCharacterPairWriteEligibility({ source, target, context, editor, profileEvaluation } = {}) {
  const issue = profileGate(profileEvaluation);
  if (issue) return { enabled: false, reason: issue };
  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) return { enabled: false, reason: "The active resolver context does not match this save session." };
  const module = context.snapshot?.module;
  const sourceIndex = getModuleIndex(module, source);
  const targetIndex = getModuleIndex(module, target);
  const definitions = module?.entities?.troops ?? [];
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex >= definitions.length || targetIndex >= definitions.length) return { enabled: false, reason: "One or both troop references are invalid." };
  if (sourceIndex === targetIndex) return { enabled: false, reason: "A character cannot have a mutual relation with itself." };
  const playerIndex = findModuleIndex(module, "troops", "trp_player");
  const player = createPlayerResolver(context).getIdentity();
  if (sourceIndex === playerIndex || targetIndex === playerIndex || player.value?.troopIndex === sourceIndex || player.value?.troopIndex === targetIndex) {
    return { enabled: false, reason: "Player relations use the separate player relationship mechanism; use Player > Relationships." };
  }

  const profile = profileEvaluation.profile;
  const relationStart = profile.slots?.troop?.relationsBegin?.value;
  const reservedStart = profile.slots?.troop?.relationsReservedStart?.value;
  if (!Number.isSafeInteger(relationStart) || !Number.isSafeInteger(reservedStart)) return { enabled: false, reason: "Native relation slot boundaries are not verified." };
  if (sourceIndex < reservedStart || targetIndex < reservedStart) return { enabled: false, reason: `Both troop IDs must be at or beyond Native's relation reservation start (${reservedStart}).` };
  const sourceInfo = characterEligibility(context, sourceIndex, editor);
  if (!sourceInfo.ok) return { enabled: false, reason: `Source: ${sourceInfo.reason}` };
  const targetInfo = characterEligibility(context, targetIndex, editor);
  if (!targetInfo.ok) return { enabled: false, reason: `Target: ${targetInfo.reason}` };

  const sourceSlot = relationStart + targetIndex;
  const targetSlot = relationStart + sourceIndex;
  if (sourceSlot < reservedStart || targetSlot < reservedStart) return { enabled: false, reason: "A relation slot would overlap Native's reserved non-relation slots." };
  if (sourceSlot >= sourceInfo.troop.slots.length || targetSlot >= targetInfo.troop.slots.length) return { enabled: false, reason: "One or both relation slots are absent; slot arrays are never extended." };
  const sourcePath = ["troops", sourceIndex, "slots", sourceSlot];
  const targetPath = ["troops", targetIndex, "slots", targetSlot];
  const sourceValue = editor.get(sourcePath);
  const targetValue = editor.get(targetPath);
  if (typeof sourceValue !== "bigint" || typeof targetValue !== "bigint") return { enabled: false, reason: "Both stored relations must be serialized int64 values." };
  if (!editor.schemaAt(sourcePath) || !editor.schemaAt(targetPath)) return { enabled: false, reason: "Both relation fields need editable schema definitions." };
  if ([sourceValue, targetValue].some((value) => value < I64_MIN || value > I64_MAX)) return { enabled: false, reason: "A relation field is outside the serialized int64 range." };
  const resolved = createRelationshipResolver(context).getCharacterRelation(sourceIndex, targetIndex);
  if (!resolved.value) return { enabled: false, reason: resolved.issues?.[0] ?? "The pairwise relationship could not be resolved." };
  const pairKey = [sourceIndex, targetIndex].sort((a, b) => a - b).join(":");
  return {
    enabled: true, sourceIndex, targetIndex, sourceCharacter: sourceInfo.character, targetCharacter: targetInfo.character,
    sourcePath, targetPath, sourceValue, targetValue, symmetric: sourceValue === targetValue,
    relation: resolved.value, pairKey, relationStart, reservedStart,
    warnings: profileEvaluation.compatibility.state === "PARTIAL_MATCH"
      ? [...(profileEvaluation.compatibility.warnings ?? []), "Conditional Native write: troop table order matches, but save/module provenance and engine behavior are not fully confirmed."]
      : [],
  };
}

function characterLabel(character, index) {
  return character?.displayName ?? character?.symbolicId ?? `Troop ${index}`;
}

function buildPairPlan(operation, params, { context, editor, profileEvaluation }) {
  const eligibility = evaluateCharacterPairWriteEligibility({ source: params.source, target: params.target, context, editor, profileEvaluation });
  const inputPair = [getModuleIndex(context?.snapshot?.module, params.source), getModuleIndex(context?.snapshot?.module, params.target)];
  if (!eligibility.enabled) return { failures: [eligibility.reason], targetEntityId: `troop-pair:${inputPair.sort((a, b) => a - b).join(":")}` };
  let requested;
  try { requested = parseInteger(params.value, "Mutual relationship"); }
  catch (error) { return { failures: [error.message], targetEntityId: `troop-pair:${eligibility.pairKey}` }; }
  if (requested < MIN_RELATION || requested > MAX_RELATION) return { failures: ["Mutual relationship must be between -100 and 100; out-of-range values are rejected, not clamped."] , targetEntityId: `troop-pair:${eligibility.pairKey}` };
  if ([eligibility.sourceValue, eligibility.targetValue].some((value) => value < MIN_RELATION || value > MAX_RELATION)) return { failures: ["An existing stored direction is outside the source-backed relation domain; it must be reviewed in the raw editor before a semantic edit."] , targetEntityId: `troop-pair:${eligibility.pairKey}` };
  if (["addMutual", "subtractMutual"].includes(operation) && !eligibility.symmetric) return { failures: ["The pair is asymmetric. Increase/decrease requires equal starting directions; choose an explicit mutual value to normalize it."] , targetEntityId: `troop-pair:${eligibility.pairKey}` };
  if (operation === "normalizePair" && eligibility.symmetric) return { failures: ["The pair is already symmetric; normalization would be a no-op."] , targetEntityId: `troop-pair:${eligibility.pairKey}` };
  let next = requested;
  if (operation !== "setMutual" && operation !== "normalizePair") {
    if (requested < 0n) return { failures: ["Relationship adjustment must be zero or positive."] , targetEntityId: `troop-pair:${eligibility.pairKey}` };
    next = operation === "addMutual" ? eligibility.sourceValue + requested : eligibility.sourceValue - requested;
  }
  if (next < MIN_RELATION || next > MAX_RELATION) return { failures: ["The resulting mutual relationship is outside -100..100; it is rejected rather than clamped."] , targetEntityId: `troop-pair:${eligibility.pairKey}` };
  if (next < I64_MIN || next > I64_MAX) return { failures: ["The mutual relation is outside int64; wrap-around is not allowed."], targetEntityId: `troop-pair:${eligibility.pairKey}` };
  if (next === eligibility.sourceValue && next === eligibility.targetValue) return { failures: ["The pair already has the requested mutual value."], targetEntityId: `troop-pair:${eligibility.pairKey}` };
  const source = { index: eligibility.sourceIndex, symbol: eligibility.sourceCharacter.symbolicId ?? null, name: characterLabel(eligibility.sourceCharacter, eligibility.sourceIndex) };
  const target = { index: eligibility.targetIndex, symbol: eligibility.targetCharacter.symbolicId ?? null, name: characterLabel(eligibility.targetCharacter, eligibility.targetIndex) };
  const changes = [
    { path: eligibility.sourcePath, value: next },
    { path: eligibility.targetPath, value: next },
  ].sort((a, b) => Number(a.path[1]) - Number(b.path[1]));
  return {
    targetEntityId: `troop-pair:${eligibility.pairKey}`,
    changes,
    warnings: [
      ...eligibility.warnings,
      "Direct stored relationship edit only. It does not run Native's gameplay script or update controversy, relation counters, notices, or other campaign state.",
      "A direct value of 0 is preserved as stored. Native's change script converts a computed zero to 1 to mark characters as having met; that gameplay behavior is not applied here.",
    ],
    details: {
      pairKey: eligibility.pairKey, source, target,
      previous: { sourceToTarget: eligibility.sourceValue, targetToSource: eligibility.targetValue },
      next: { sourceToTarget: next, targetToSource: next },
      paths: { sourceToTarget: eligibility.sourcePath.join("."), targetToSource: eligibility.targetPath.join(".") },
      symmetry: eligibility.symmetric ? "SYMMETRIC" : "ASYMMETRIC",
      action: operation, compatibility: profileEvaluation.compatibility.state,
      limitations: ["This is a direct stored pair edit, not a Native gameplay-equivalent action.", "Faction controversy and aggregate relation counters are not updated.", "Ruler relationship labels do not prove political loyalty."],
    },
  };
}

export function registerCharacterRelationshipActions(registry) {
  for (const [id, title, description, operation] of [
    ["relationship.character.setMutual", "Set mutual relationship", "Set both stored directions to one explicit value.", "setMutual"],
    ["relationship.character.addMutual", "Increase mutual relationship", "Add the same amount to a currently symmetric stored pair.", "addMutual"],
    ["relationship.character.subtractMutual", "Decrease mutual relationship", "Subtract the same amount from a currently symmetric stored pair.", "subtractMutual"],
    ["relationship.character.normalizePair", "Normalize relationship pair", "Set an asymmetric pair to one explicitly chosen mutual value.", "normalizePair"],
  ]) registry.register({
    id, title, description,
    parameters: [{ name: "source", type: "troop-reference", required: true }, { name: "target", type: "troop-reference", required: true }, { name: "value", type: "bigint", required: true }],
    capabilities: ["relationships.character-pair-write"], profileRequirements: ["native", "table:troops", "relationships.character-pair-write"],
    preconditions: ["two supported non-player character records", "both IDs and relation slots beyond reserved boundary", "two present int64 relation fields", "matched troop fingerprint"],
    limitations: ["Direct stored pair edit only; no Native gameplay script side effects.", "Add/Subtract require a symmetric starting pair.", "Asymmetric pairs require an explicit Set/Normalize value."],
    plan: (input) => buildPairPlan(operation, input.params, input),
  });
  return registry;
}
