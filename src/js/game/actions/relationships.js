import { findModuleIndex } from "../resolvers/references.js";
import { createCharacterResolver } from "../resolvers/characters.js";
import { createPlayerResolver } from "../resolvers/player.js";
import { createRelationshipResolver } from "../resolvers/relationships.js";
import { allowsIndependentFields, CAPABILITY_STATUSES } from "../profiles/capabilities.js";

const MIN_BASE = -100n;
const MAX_BASE = 100n;
const I64_MIN = -(1n << 63n);
const I64_MAX = (1n << 63n) - 1n;
const ALLOWED_RELATION_ROLES = new Set([
  "player", "ruler", "lord-vassal", "companion", "lady", "claimant",
  "village-elder-candidate", "merchant-candidate", "guild-master-candidate", "other-npc",
]);

function parseInteger(value, label) {
  if (typeof value === "bigint") return value;
  if (typeof value !== "string" && typeof value !== "number") throw new RangeError(`${label} must be a whole number.`);
  const text = String(value).trim();
  if (!/^-?\d+$/.test(text)) throw new RangeError(`${label} must be a whole number.`);
  try { return BigInt(text); } catch { throw new RangeError(`${label} must be a whole number.`); }
}

function compatibilityGate(profileEvaluation) {
  const compatibility = profileEvaluation?.compatibility;
  if (profileEvaluation?.profile?.id !== "native" || !compatibility) return "Native relationship editing requires an evaluated Native profile.";
  if (!allowsIndependentFields(compatibility)) return `Native relationship editing is disabled for ${compatibility.state} profile compatibility.`;
  for (const dependency of ["table:troops", "symbol:troops:trp_player"]) {
    if (!compatibility.matchedDependencies?.includes(dependency)) return `Required profile evidence '${dependency}' did not match.`;
  }
  const capability = profileEvaluation.capabilities?.get("relationships.player-base-write");
  if (!capability?.enabled || capability.status !== CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED
      || !["EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"].every((e) => capability.evidence?.includes(e))) {
    return capability?.reason ?? "Controlled relationship write evidence is unavailable.";
  }
  return null;
}

export function evaluatePlayerRelationWriteEligibility({ targetTroop, context, editor, profileEvaluation } = {}) {
  const gate = compatibilityGate(profileEvaluation);
  if (gate) return { enabled: false, reason: gate };
  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) return { enabled: false, reason: "The active resolver context does not match this save session." };

  const module = context.snapshot?.module;
  const playerIndex = findModuleIndex(module, "troops", "trp_player");
  const targetIndex = typeof targetTroop === "number" ? targetTroop
    : typeof targetTroop === "string" ? findModuleIndex(module, "troops", targetTroop)
      : Number.isSafeInteger(targetTroop?.index) && (!targetTroop.namespace || targetTroop.namespace === "troops") ? targetTroop.index : -1;
  const playerIdentity = createPlayerResolver(context).getIdentity();
  if (!Number.isSafeInteger(playerIndex) || playerIndex < 0 || !playerIdentity.value || playerIdentity.value.troopIndex !== playerIndex) return { enabled: false, reason: "Player identity is not verified through the selected module and save." };
  if (!Number.isSafeInteger(targetIndex) || targetIndex < 0 || targetIndex >= (module?.entities?.troops?.length ?? 0)) return { enabled: false, reason: "Target troop reference is invalid." };
  if (targetIndex === playerIndex) return { enabled: false, reason: "The player cannot be their own relationship target." };

  const character = createCharacterResolver(context).getCharacter(targetIndex);
  if (!character.value || !["RESOLVED", "CONDITIONAL"].includes(character.status)) return { enabled: false, reason: character.issues?.[0] ?? "Target is not a resolved Native character." };
  const tags = new Set(character.value.roleTags ?? []);
  if (tags.has("regular-soldier")) return { enabled: false, reason: "Regular soldiers are excluded from Native player-character relationship actions." };
  if (tags.has("system-troop")) return { enabled: false, reason: "System troops are not supported relationship targets." };
  if (![...tags].some((tag) => ALLOWED_RELATION_ROLES.has(tag))) return { enabled: false, reason: "Target has no supported Native character role; hero status alone is insufficient." };
  const troop = editor.game.troops?.[targetIndex];
  if (!troop || typeof troop !== "object") return { enabled: false, reason: "Target save troop record is absent." };
  const slot = profileEvaluation.profile?.slots?.troop?.playerRelation?.value;
  if (!Number.isSafeInteger(slot) || slot < 0 || !Array.isArray(troop.slots) || slot >= troop.slots.length || troop.slots[slot] === undefined) return { enabled: false, reason: "The Native base-relation slot is absent; slot arrays are never extended." };
  const path = ["troops", targetIndex, "slots", slot];
  const before = editor.get(path);
  if (typeof before !== "bigint") return { enabled: false, reason: "The stored relation is not an int64 value." };
  if (!editor.schemaAt(path)) return { enabled: false, reason: "The relation slot has no editable schema." };
  if (before < I64_MIN || before > I64_MAX) return { enabled: false, reason: "The stored relation is outside the serialized int64 range." };
  return {
    enabled: true,
    targetIndex,
    playerIndex,
    path,
    before,
    slot,
    character: character.value,
    warnings: profileEvaluation.compatibility.state === "PARTIAL_MATCH"
      ? [...(profileEvaluation.compatibility.warnings ?? []), "Conditional Native write: table identity matches, but save/module provenance and scripts are not fully confirmed."]
      : [],
  };
}

function buildPlan(operation, params, { context, editor, profileEvaluation }) {
  const eligibility = evaluatePlayerRelationWriteEligibility({ targetTroop: params.target, context, editor, profileEvaluation });
  if (!eligibility.enabled) return { failures: [eligibility.reason], targetEntityId: `troops:${String(params.target ?? "unknown")}` };
  const current = eligibility.before;
  let next;
  try {
    if (operation === "setBase") next = parseInteger(params.value, "Base relationship");
    else {
      const amount = parseInteger(params.value, "Relationship adjustment");
      if (amount < 0n) throw new RangeError("Relationship adjustment must be zero or positive.");
      next = operation === "addBase" ? current + amount : current - amount;
    }
  } catch (error) { return { failures: [error.message], targetEntityId: `troops:${eligibility.targetIndex}` }; }
  if (next < I64_MIN || next > I64_MAX) return { failures: ["Base relationship is outside the serialized int64 range; wrap-around is not allowed."], targetEntityId: `troops:${eligibility.targetIndex}` };
  if (next < MIN_BASE || next > MAX_BASE) return { failures: ["Base relationship must be between -100 and 100. Values outside the Native script's observed relation domain are rejected, not clamped."], targetEntityId: `troops:${eligibility.targetIndex}` };
  if (next === current) return { failures: ["The requested base relationship is already stored; no change was planned."], targetEntityId: `troops:${eligibility.targetIndex}` };
  const character = eligibility.character;
  const relation = createRelationshipResolver(context).getPlayerRelation(eligibility.targetIndex).value;
  return {
    targetEntityId: `troops:${eligibility.targetIndex}`,
    changes: [{ path: eligibility.path, value: next }],
    warnings: [
      ...eligibility.warnings,
      "Direct base-relation edit only. This does not run the Native gameplay script, notifications, achievements, talk refresh, or troop-note update.",
      "The new effective relation is not predicted where Native signed division or clamp behavior is unresolved.",
    ],
    details: {
      target: { index: eligibility.targetIndex, symbol: character.symbolicId ?? null, name: character.displayName ?? character.symbolicId ?? `Troop ${eligibility.targetIndex}` },
      baseRelation: { before: current, after: next, sourcePath: eligibility.path.join(".") },
      honorContribution: relation?.components?.honor ?? { status: "UNKNOWN", value: undefined },
      reputationContribution: relation?.components?.reputation ?? { status: "UNKNOWN", value: undefined },
      effectiveBefore: relation?.effectiveRelation ?? { status: "UNKNOWN", value: undefined },
      effectiveAfter: { status: "UNKNOWN", value: undefined, reason: "Not predicted: new arithmetic may depend on Native clamp behavior." },
      compatibility: profileEvaluation.compatibility.state,
      limitations: ["Direct base edit only; gameplay-equivalent effects are not run."],
    },
  };
}

export function registerPlayerRelationshipActions(registry) {
  const capabilities = ["relationships.player-base-write"];
  for (const [id, title, description, operation] of [
    ["relationship.player.setBase", "Set base relationship", "Set the stored player-to-character base relation directly.", "setBase"],
    ["relationship.player.addBase", "Increase base relationship", "Add to the stored player-to-character base relation directly.", "addBase"],
    ["relationship.player.subtractBase", "Decrease base relationship", "Subtract from the stored player-to-character base relation directly.", "subtractBase"],
  ]) registry.register({
    id, title, description,
    parameters: [{ name: "target", type: "troop-reference", required: true }, { name: "value", type: "bigint", required: true }],
    capabilities, profileRequirements: ["native", "player.identity", "relationships.player-base-write"],
    preconditions: ["verified player identity", "supported character target", "present int64 relation slot", "Native troop-table fingerprint"],
    limitations: ["Direct base edit is not the Native gameplay-equivalent relation script.", "No effective-relation write is exposed while signed division and clamp behavior remain unresolved."],
    plan: (input) => buildPlan(operation, input.params, input),
  });
  registry.register({
    id: "relationship.player.setEffective", title: "Set effective relationship",
    description: "Unavailable until Native effective-relation arithmetic is fully verified.",
    parameters: [{ name: "target", type: "troop-reference", required: true }, { name: "value", type: "integer", required: true }],
    capabilities: ["relationships.player-effective-relation"], profileRequirements: ["native"],
    preconditions: ["verified signed division and clamp semantics"],
    limitations: ["This action is intentionally disabled: Native signed division and clamp runtime semantics are unresolved."],
    plan: () => ({ failures: ["Set effective relationship is unavailable until Native integer division and clamp behavior are verified."] }),
  });
  return registry;
}
