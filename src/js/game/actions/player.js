import { findModuleIndex, unwrapStoredValue } from "../resolvers/references.js";
import { createPlayerResolver } from "../resolvers/player.js";
import { CAPABILITY_STATUSES } from "../profiles/capabilities.js";

const ATTRIBUTE_FIELDS = Object.freeze({ strength: "strength", agility: "agility", intelligence: "intelligence", charisma: "charisma" });
const INT32 = Object.freeze({ min: -2147483648, max: 2147483647 });
const UINT32_MAX = 4294967295;
const I64_MIN = -(1n << 63n), I64_MAX = (1n << 63n) - 1n;
const NUMBER_FIELDS = Object.freeze({
  gold: { capability: "player.gold", relative: true, min: 0, max: UINT32_MAX, path: (i) => ["troops", i, "inventory", "gold"] },
  attribute: { capability: "player.attributes", relative: true, min: INT32.min, max: INT32.max, path: (i, key) => ["troops", i, "attributes", ATTRIBUTE_FIELDS[key]] },
  attributePoints: { capability: "player.attribute-points", relative: true, min: INT32.min, max: INT32.max, path: (i) => ["troops", i, "attribute_points"] },
  skillPoints: { capability: "player.skill-points", relative: true, min: INT32.min, max: INT32.max, path: (i) => ["troops", i, "skill_points"] },
  proficiencyPoints: { capability: "player.proficiency-points", relative: true, min: INT32.min, max: INT32.max, path: (i) => ["troops", i, "proficiency_points"] },
});
const REPUTATION = Object.freeze({
  renown: { capability: "player.renown", target: "slot", profileKey: "renown", signed: true },
  honor: { capability: "player.honor", target: "variable", symbol: "player_honor", signed: true },
  rightToRule: { capability: "player.right-to-rule", target: "variable", symbol: "player_right_to_rule", signed: true },
});

function numeric(input, label) {
  if ((typeof input !== "number" && typeof input !== "string") || String(input).trim() === "") throw new RangeError(`${label} must be a whole number.`);
  const n = Number(input);
  if (!Number.isSafeInteger(n)) throw new RangeError(`${label} must be a safe whole number.`);
  return n;
}
function bigInteger(input, label) {
  if (typeof input !== "bigint" && (typeof input !== "string" || !/^-?\d+$/.test(input.trim()))) throw new RangeError(`${label} must be a whole number.`);
  try { return BigInt(input); } catch { throw new RangeError(`${label} must be a whole number.`); }
}
function writeGate({ profileEvaluation, context, editor, capabilityId, paths, targetSymbol = null }) {
  const profile = profileEvaluation?.profile, compatibility = profileEvaluation?.compatibility;
  if (profile?.id !== "native" || !compatibility || ["MISMATCH", "UNKNOWN"].includes(compatibility.state)) return { failures: [`Native character actions are disabled because profile compatibility is ${compatibility?.state ?? "UNKNOWN"}.`] };
  if (!context.matchesGame?.(editor.game)) return { failures: ["The active resolver context does not reference this editor session."] };
  const cap = profileEvaluation.capabilities?.get(capabilityId);
  const definition = profile.capabilities?.find((entry) => entry.id === capabilityId);
  if (!cap?.enabled || definition?.status !== CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED || !definition.evidence?.includes("EDIT_REPARSE_VERIFIED") || !definition.evidence?.includes("UNDO_REDO_VERIFIED") || !definition.evidence?.includes("EXPORT_VERIFIED")) return { failures: [`${capabilityId} has no controlled write evidence.`] };
  const identity = createPlayerResolver(context).getIdentity();
  if (!identity.value || !["RESOLVED", "CONDITIONAL"].includes(identity.status)) return { failures: [identity.issues?.[0] ?? "Player identity is not verified."] };
  const matched = new Set(compatibility.matchedDependencies ?? []);
  for (const dependency of ["table:troops", "table:parties", "symbol:troops:trp_player", "symbol:parties:p_main_party", "structure:troops"]) if (!matched.has(dependency)) return { failures: [`Required profile evidence '${dependency}' did not match.`] };
  if (targetSymbol) {
    const [namespace, symbol] = targetSymbol.split(":");
    if (findModuleIndex(context.snapshot.module, namespace, symbol) < 0 || !matched.has(`symbol:${namespace}:${symbol}`)) return { failures: [`Required module symbol '${symbol}' is missing or unverified.`] };
    if (!matched.has(`table:${namespace}`)) return { failures: [`Required ${namespace} ID fingerprint did not match.`] };
  }
  for (const path of paths) if (editor.get(path) === undefined || !editor.schemaAt(path)) return { failures: [`Required save path '${path.join(".")}' is unavailable or has no schema.`] };
  return { identity, warnings: compatibility.state === "PARTIAL_MATCH" ? [...(compatibility.warnings ?? []), "Conditional Native field edit: save/module provenance is not fully confirmed."] : [] };
}

function playerIndex(context) {
  const identity = createPlayerResolver(context).getIdentity();
  return identity.value?.troopIndex ?? null;
}
function integerChange(current, operation, amount, config, name) {
  const parsed = numeric(amount, name);
  if (operation !== "set" && parsed < 0) throw new RangeError(`${name} adjustment amount must be zero or positive.`);
  let next = operation === "set" ? parsed : operation === "add" ? current + parsed : current - parsed;
  if (!Number.isSafeInteger(next) || next < config.min || next > config.max) throw new RangeError(`${name} must stay between ${config.min} and ${config.max}; no wrap-around is allowed.`);
  return next;
}
function bigChange(current, operation, amount, config, name) {
  const parsed = bigInteger(amount, name);
  if (operation !== "set" && parsed < 0n) throw new RangeError(`${name} adjustment amount must be zero or positive.`);
  const next = operation === "set" ? parsed : operation === "add" ? current + parsed : current - parsed;
  const min = config.signed ? I64_MIN : 0n, max = config.signed ? I64_MAX : (1n << 64n) - 1n;
  if (next < min || next > max) throw new RangeError(`${name} is outside the serialized ${config.signed ? "int64" : "uint64"} range.`);
  return next;
}
function scalarPlan(actionId, group, operation, params, { context, editor, profileEvaluation }) {
  if (profileEvaluation?.profile?.id !== "native" || ["MISMATCH", "UNKNOWN"].includes(profileEvaluation?.compatibility?.state)) return { failures: [`Native character actions are disabled because profile compatibility is ${profileEvaluation?.compatibility?.state ?? "UNKNOWN"}.`] };
  const index = playerIndex(context); if (index === null) return { failures: ["Player identity is not resolved."] };
  const config = NUMBER_FIELDS[group];
  let path, value, capabilityId = config?.capability, symbol = null;
  if (config) {
    if (group === "attribute" && !Object.hasOwn(ATTRIBUTE_FIELDS, params.attribute)) return { failures: ["Choose one of Strength, Agility, Intelligence or Charisma."] };
    path = config.path(index, params.attribute);
    const before = unwrapStoredValue(editor.get(path));
    value = integerChange(before, operation, params.value ?? params.amount, config, group);
  } else {
    const rep = REPUTATION[group]; if (!rep) return { failures: ["Unsupported player field."] };
    capabilityId = rep.capability;
    if (rep.target === "slot") {
      const slot = profileEvaluation?.profile?.slots?.troop?.[rep.profileKey]?.value;
      if (!Number.isSafeInteger(slot) || slot < 0) return { failures: ["Native renown slot definition is unavailable."] };
      path = ["troops", index, "slots", slot];
    } else {
      symbol = `variables:${rep.symbol}`;
      const variableIndex = findModuleIndex(context.snapshot.module, "variables", rep.symbol);
      if (variableIndex < 0) return { failures: [`Global variable '${rep.symbol}' is missing from the selected module.`] };
      path = ["global_variables", variableIndex];
    }
    const before = editor.get(path);
    if (typeof before !== "bigint") return { failures: [`${group} is not stored as an int64 value.`] };
    value = bigChange(before, operation, params.value ?? params.amount, rep, group);
  }
  const gate = writeGate({ profileEvaluation, context, editor, capabilityId, paths: [path], targetSymbol: symbol });
  return { targetEntityId: "troops:trp_player", changes: gate.failures ? [] : [{ path, value }], failures: gate.failures ?? [], warnings: gate.warnings ?? [] };
}

function make(actionId, title, description, parameters, capabilities, plan, limitations = []) { return { id: actionId, title, description, parameters, capabilities, profileRequirements: ["native", "player.identity"], preconditions: ["verified player identity", "supported Native write evidence"], limitations, plan }; }
export function registerPlayerActions(registry) {
  const specs = [
    ["gold", "Gold", "player.gold", { set: ["setGold", "Set gold"], add: ["addGold", "Add gold"], subtract: ["subtractGold", "Subtract gold"] }],
    ["attribute", "Attribute", "player.attributes", { set: ["setAttribute", "Set attribute"], add: ["addAttribute", "Add to attribute"], subtract: ["subtractAttribute", "Subtract from attribute"] }],
    ["attributePoints", "Attribute points", "player.attribute-points", { set: ["setAttributePoints", "Set attribute points"], add: ["addAttributePoints", "Add attribute points"] }],
    ["skillPoints", "Skill points", "player.skill-points", { set: ["setSkillPoints", "Set skill points"], add: ["addSkillPoints", "Add skill points"] }],
    ["proficiencyPoints", "Proficiency points", "player.proficiency-points", { set: ["setProficiencyPoints", "Set proficiency points"], add: ["addProficiencyPoints", "Add proficiency points"] }],
    ["renown", "Renown", "player.renown", { set: ["setRenown", "Set renown"], add: ["addRenown", "Add renown"], subtract: ["subtractRenown", "Subtract renown"] }],
    ["honor", "Honor", "player.honor", { set: ["setHonor", "Set honor"], add: ["addHonor", "Add honor"], subtract: ["subtractHonor", "Subtract honor"] }],
    ["rightToRule", "Right to rule", "player.right-to-rule", { set: ["setRightToRule", "Set right to rule"], add: ["addRightToRule", "Add right to rule"], subtract: ["subtractRightToRule", "Subtract right to rule"] }],
  ];
  for (const [group, label, capability, ops] of specs) for (const [operation, [suffix, verb]] of Object.entries(ops)) {
    const params = group === "attribute" ? [{ name: "attribute", type: "enum", values: Object.keys(ATTRIBUTE_FIELDS) }, { name: "value", type: "integer", required: true }] : [{ name: "value", type: group === "renown" || group === "honor" || group === "rightToRule" ? "bigint" : "integer", required: true }];
    registry.register(make(`player.${suffix}`, `${verb} ${label.toLowerCase()}`, `${verb} the player's stored ${label.toLowerCase()} value.`, params, [capability], (input) => scalarPlan(`player.${suffix}`, group, operation, input.params, input)));
  }
  registry.register(make("player.setAttributes", "Set all attributes", "Set Strength, Agility, Intelligence and Charisma together.", Object.keys(ATTRIBUTE_FIELDS).map((name) => ({ name, type: "integer", required: true })), ["player.attributes"], (input) => {
    const index = playerIndex(input.context); if (index === null) return { failures: ["Player identity is not resolved."] };
    const changes = Object.keys(ATTRIBUTE_FIELDS).map((attribute) => ({ path: ["troops", index, "attributes", attribute], value: input.params[attribute] }));
    const gate = writeGate({ ...input, capabilityId: "player.attributes", paths: changes.map(({ path }) => path) });
    const failures = [...(gate.failures ?? [])];
    for (const change of changes) { const v = input.editor.schemaAt(change.path); const check = v && Number.isInteger(change.value) && change.value >= INT32.min && change.value <= INT32.max; if (!check) failures.push(`${change.path.at(-1)} must be a valid int32 value.`); }
    return { targetEntityId: "troops:trp_player", changes, failures, warnings: gate.warnings ?? [] };
  }));
  registry.register(make("player.setAvailablePoints", "Set available points", "Set all unused character points together.", ["attributePoints", "skillPoints", "proficiencyPoints"].map((name) => ({ name, type: "integer", required: true })), ["player.attribute-points", "player.skill-points", "player.proficiency-points"], (input) => {
    const index = playerIndex(input.context); if (index === null) return { failures: ["Player identity is not resolved."] };
    const changes = [["attributePoints", "attribute_points", "player.attribute-points"], ["skillPoints", "skill_points", "player.skill-points"], ["proficiencyPoints", "proficiency_points", "player.proficiency-points"]].map(([param, field]) => ({ path: ["troops", index, field], value: input.params[param] }));
    const failures = [];
    for (const { path, value } of changes) { if (!Number.isInteger(value) || value < INT32.min || value > INT32.max || !input.editor.schemaAt(path)) failures.push(`${path.at(-1)} must be a valid int32 value.`); }
    const warnings = [];
    for (const [capabilityId, field] of [["player.attribute-points", "attribute_points"], ["player.skill-points", "skill_points"], ["player.proficiency-points", "proficiency_points"]]) {
      const gate = writeGate({ ...input, capabilityId, paths: [["troops", index, field]] });
      failures.push(...(gate.failures ?? [])); warnings.push(...(gate.warnings ?? []));
    }
    return { targetEntityId: "troops:trp_player", changes, failures, warnings: [...new Set(warnings)] };
  }));
  registry.register(make("player.setReputation", "Set reputation", "Set renown, honor and right to rule together.", ["renown", "honor", "rightToRule"].map((name) => ({ name, type: "bigint", required: true })), ["player.renown", "player.honor", "player.right-to-rule"], (input) => {
    const changes = [], failures = [], warnings = [];
    for (const [field, actionId] of [["renown", "player.setRenown"], ["honor", "player.setHonor"], ["rightToRule", "player.setRightToRule"]]) {
      const action = { id: actionId }; const result = scalarPlan(actionId, field, "set", { value: input.params[field] }, input);
      failures.push(...(result.failures ?? [])); warnings.push(...(result.warnings ?? [])); changes.push(...(result.changes ?? []));
      if (field === "honor" && result.changes?.length) warnings.push("Changing honor can affect calculated character relations.");
    }
    return { targetEntityId: "troops:trp_player", changes, failures, warnings: [...new Set(warnings)] };
  }));
  return registry;
}
