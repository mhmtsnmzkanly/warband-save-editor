import { createCharacterResolver } from "../resolvers/characters.js";
import { createKingdomResolver } from "../resolvers/kingdoms.js";
import { CAPABILITY_STATUSES } from "../profiles/capabilities.js";
import { findModuleIndex, unwrapStoredValue } from "../resolvers/references.js";
import { encodeText } from "../../binary.js";

const INT32 = Object.freeze({ min: -2147483648, max: 2147483647 });
const UINT32_MAX = 4294967295;
const I64_MIN = -(1n << 63n), I64_MAX = (1n << 63n) - 1n;
const EDITABLE_ROLES = new Set(["ruler", "lord-vassal", "companion", "lady", "claimant", "other-npc", "hero-candidate", "lord-candidate", "lady-candidate", "claimant-candidate"]);
const ATTRIBUTE_FIELDS = new Set(["strength", "agility", "intelligence", "charisma"]);

function isLosslessSaveText(value) {
  try { return new TextDecoder("windows-1252").decode(encodeText(value, "windows-1252")) === value; }
  catch { return false; }
}

function parseInteger(value, label, { big = false } = {}) {
  if (big) {
    if (typeof value !== "bigint" && (typeof value !== "string" || !/^-?\d+$/.test(value.trim()))) throw new RangeError(`${label} must be a whole number.`);
    try { return BigInt(value); } catch { throw new RangeError(`${label} must be a whole number.`); }
  }
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") throw new RangeError(`${label} must be a whole number.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new RangeError(`${label} must be a safe whole number.`);
  return parsed;
}

function targetIndex(context, target) {
  if (typeof target === "string") return findModuleIndex(context.snapshot.module, "troops", target);
  if (target?.namespace && target.namespace !== "troops") return -1;
  const index = Number(target?.index ?? target);
  return Number.isSafeInteger(index) ? index : -1;
}

export function evaluateCharacterEditEligibility({ target, field, context, editor, profileEvaluation = null } = {}) {
  const evaluation = profileEvaluation ?? context?.snapshot?.profileEvaluation;
  const failures = [];
  const index = targetIndex(context, target);
  const module = context?.snapshot?.module;
  const compatibility = evaluation?.compatibility;
  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) failures.push("The active resolver context does not reference this editor session.");
  if (evaluation?.profile?.id !== "native" || !compatibility || ["MISMATCH", "UNKNOWN"].includes(compatibility.state)) failures.push(`Native character editing is unavailable for ${compatibility?.state ?? "UNKNOWN"} profile compatibility.`);
  if (index < 0 || index >= (module?.entities?.troops?.length ?? 0)) failures.push("The target does not resolve to a troop in the active module.");
  if (index >= 0) {
    const symbol = module?.entities?.troops?.[index]?.id;
    if (!symbol || findModuleIndex(module, "troops", symbol) !== index) failures.push("The troop symbol/index mapping is unavailable.");
    if (symbol === "trp_player") failures.push("Player records use the existing Player Actions and are not editable through generic character actions.");
    if (!compatibility?.matchedDependencies?.includes("table:troops")) failures.push("The Native troop table fingerprint did not match.");
    const resolved = context?.active ? createCharacterResolver(context).getCharacter(index) : null;
    const character = resolved?.value;
    if (!character) failures.push(resolved?.issues?.[0] ?? "Character identity is unavailable.");
    else {
      if (character.hero?.value !== true) failures.push("The target is not verified as a hero character.");
      if (!character.roleTags?.some((role) => EDITABLE_ROLES.has(role))) failures.push("The target has no supported hero or nobility role.");
      if (character.roleTags?.includes("regular-soldier") || character.roleTags?.includes("system-troop")) failures.push("Regular soldiers and system troops are not editable character targets.");
    }
  }
  const capability = evaluation?.capabilities?.get(`characters.${field}`);
  const definition = evaluation?.profile?.capabilities?.find((entry) => entry.id === `characters.${field}`);
  if (!definition || !capability?.enabled || definition.status !== CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED || !["EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"].every((evidence) => definition.evidence.includes(evidence))) failures.push(`characters.${field} has no verified edit pipeline.`);
  const warnings = compatibility?.state === "PARTIAL_MATCH" ? [...(compatibility.warnings ?? []), "Conditional Native direct save-field edit; gameplay behavior is not verified."] : [];
  return Object.freeze({ enabled: failures.length === 0, targetIndex: index, failures: Object.freeze(failures), warnings: Object.freeze(warnings) });
}

function numberPlan({ action, params, context, editor, profileEvaluation }, field, op = "set") {
  const eligibility = evaluateCharacterEditEligibility({ target: params.target, field, context, editor, profileEvaluation });
  if (!eligibility.enabled) return { failures: [...eligibility.failures], warnings: [...eligibility.warnings] };
  const index = eligibility.targetIndex;
  let path, current, next;
  if (field === "gold") {
    path = ["troops", index, "inventory", "gold"];
    current = editor.get(path);
    const parsed = parseInteger(params.value ?? params.amount, "Gold");
    if (op !== "set" && parsed < 0) throw new RangeError("Gold adjustment must be zero or positive.");
    next = op === "set" ? parsed : op === "add" ? current + parsed : current - parsed;
    if (!Number.isSafeInteger(next) || next < 0 || next > UINT32_MAX) throw new RangeError(`Gold must stay between 0 and ${UINT32_MAX}; no wrap-around is allowed.`);
  } else if (field === "attributes") {
    const attribute = params.attribute;
    if (attribute !== undefined && !ATTRIBUTE_FIELDS.has(attribute)) return { failures: ["Choose Strength, Agility, Intelligence or Charisma."] };
    const names = attribute ? [attribute] : [...ATTRIBUTE_FIELDS];
    const changes = [];
    for (const name of names) {
      const path = ["troops", index, "attributes", name];
      const parsed = parseInteger(attribute ? params.value : params[name], name);
      if (parsed < INT32.min || parsed > INT32.max) throw new RangeError(`${name} must fit the serialized int32 field.`);
      if (!Object.is(editor.get(path), parsed)) changes.push({ path, value: parsed });
    }
    if (!changes.length) return { failures: ["The selected attributes already have these values."] };
    const missing = changes.filter(({ path }) => editor.get(path) === undefined || !editor.schemaAt(path));
    if (missing.length) return { failures: missing.map(({ path }) => `Required save path '${path.join(".")}' is unavailable.`) };
    return { targetEntityId: `troops:${moduleSymbol(context, index)}`, changes, warnings: [...eligibility.warnings] };
  } else if (field === "skill-write") {
    const skill = params.skill;
    const definition = profileEvaluation?.profile?.skills?.find((entry) => entry.field === skill);
    if (!definition || definition.reserved) return { failures: ["Choose a defined, non-reserved Native skill field."] };
    path = ["troops", index, "skills", skill];
    current = editor.get(path);
    const parsed = parseInteger(params.value, "Skill rank");
    if (parsed < 0 || parsed > 15) return { failures: ["Skill rank must fit the existing four-bit save field (0–15)."] };
    next = parsed;
    if (typeof current !== "bigint" && (typeof current !== "number" || !Number.isInteger(current))) return { failures: ["The existing skill field is unavailable or not an integer."] };
    next = BigInt(parsed);
  } else if (field === "renown") {
    const slot = profileEvaluation?.profile?.slots?.troop?.renown?.value;
    if (!Number.isSafeInteger(slot) || slot < 0) return { failures: ["Native renown slot mapping is unavailable."] };
    path = ["troops", index, "slots", slot];
    current = editor.get(path);
    if (typeof current !== "bigint") return { failures: ["The target does not contain a serialized int64 renown slot."] };
    const parsed = parseInteger(params.value ?? params.amount, "Renown", { big: true });
    if (op !== "set" && parsed < 0n) throw new RangeError("Renown adjustment must be zero or positive.");
    next = op === "set" ? parsed : op === "add" ? current + parsed : current - parsed;
    if (next < I64_MIN || next > I64_MAX) throw new RangeError("Renown is outside the serialized int64 slot range.");
  }
  if (editor.get(path) === undefined || !editor.schemaAt(path)) return { failures: [`Required save path '${path?.join(".") ?? "unknown"}' is unavailable.`] };
  if (Object.is(current, next)) return { failures: [`${field} already has this value; no save change is needed.`] };
  return { targetEntityId: `troops:${moduleSymbol(context, index)}`, changes: [{ path, value: next }], warnings: [...eligibility.warnings] };
}

function namePlan(input) {
  const { params, context, editor, profileEvaluation } = input;
  const eligibility = evaluateCharacterEditEligibility({ target: params.target, field: "name", context, editor, profileEvaluation });
  if (!eligibility.enabled) return { failures: [...eligibility.failures], warnings: [...eligibility.warnings] };
  const index = eligibility.targetIndex;
  const path = ["troops", index, "name"];
  const next = typeof params.name === "string" ? params.name.trim() : "";
  const record = editor.get(["troops", index]);
  if (!record?.renamed?.value) return { failures: ["This troop has no saved renamed override; conditional name fields are absent and this action will not create them."] };
  if (!next) return { failures: ["Enter a non-empty character name."] };
  if (next.length > 256 || /[\u0000-\u001f\u007f]/.test(next)) return { failures: ["Character name must be 1–256 characters and cannot contain control characters."] };
  if (!isLosslessSaveText(next)) return { failures: ["This character name contains text that the save's Windows-1252 encoding cannot preserve."] };
  const before = editor.get(path);
  if (!before || !editor.schemaAt(path)) return { failures: ["The conditional saved troop name field is unavailable."] };
  if (unwrapStoredValue(before) === next) return { failures: ["The character already has this name."] };
  return { targetEntityId: `troops:${moduleSymbol(context, index)}`, changes: [{ path, value: next }], warnings: [...eligibility.warnings], details: { sourcePath: path.join("."), renamed: true, namePluralPreserved: true } };
}

function moduleSymbol(context, index) { return context.snapshot.module.entities.troops[index]?.id ?? `troop_${index}`; }

function make(id, title, description, params, field, plan, limitations = []) {
  return { id, title, description, parameters: params, capabilities: [`characters.${field}`], profileRequirements: ["native", "characters.classification"], preconditions: ["verified Native troop symbol", "supported hero role", "field exists in save schema"], limitations, plan };
}

export function registerNobilityKingdomActions(registry) {
  const targetParam = { name: "target", type: "troop-reference", required: true };
  const valueParam = { name: "value", type: "integer", required: true };
  for (const [op, verb] of [["set", "Set"], ["add", "Add"], ["subtract", "Subtract"]]) {
    const suffix = op === "set" ? "set" : op;
    registry.register(make(`character.${suffix}Gold`, `${verb} character gold`, `${verb} a supported hero's stored inventory gold directly.`, [targetParam, valueParam], "gold", (input) => numberPlan(input, "gold", op), ["Direct stored-field edit; no Native gameplay script is executed."]));
    registry.register(make(`character.${suffix}Renown`, `${verb} character renown`, `${verb} a supported hero's stored Native renown slot directly.`, [targetParam, { name: "value", type: "bigint", required: true }], "renown", (input) => numberPlan(input, "renown", op), ["Direct stored-field edit; no Native gameplay script is executed."]));
  }
  registry.register(make("character.setAttribute", "Set character attribute", "Set one supported hero attribute in its stored int32 field.", [targetParam, { name: "attribute", type: "enum", values: [...ATTRIBUTE_FIELDS], required: true }, valueParam], "attributes", (input) => numberPlan(input, "attributes"), ["Does not spend available attribute points or simulate level-up."]));
  registry.register(make("character.setAttributes", "Set character attributes", "Set Strength, Agility, Intelligence and Charisma together.", [targetParam, ...[...ATTRIBUTE_FIELDS].map((name) => ({ name, type: "integer", required: true }))], "attributes", (input) => numberPlan(input, "attributes"), ["Does not spend available attribute points or simulate level-up."]));
  registry.register(make("character.setName", "Set character name", "Set an existing saved troop name override without changing its module identity or plural name.", [targetParam, { name: "name", type: "string", required: true }], "name", namePlan, ["Only works when the save already contains the conditional renamed-name fields; it does not create absent conditional fields.", "Direct save-field edit; the engine's troop_set_name behavior is not executed."]));
  registry.register(make("character.setSkill", "Set character skill rank", "Set one existing non-reserved four-bit skill field on an eligible Native hero.", [targetParam, { name: "skill", type: "string", required: true }, valueParam], "skill-write", (input) => numberPlan(input, "skill-write"), ["Direct field edit only; does not spend skill points, validate attribute/level prerequisites, or run Native scripts."]));
  registry.register({
    id: "kingdom.setName", title: "Set kingdom saved name", description: "Set the saved faction display name and mark it as renamed.",
    parameters: [{ name: "faction", type: "faction-reference", required: true }, { name: "name", type: "string", required: true }],
    capabilities: ["kingdom.name"], profileRequirements: ["native", "kingdoms.identification"],
    preconditions: ["Native kingdom-family faction", "saved name and renamed fields exist"], limitations: ["Direct saved name-field edit; faction identity and module name remain unchanged.", "Does not run faction_set_name or prove in-game name-display behavior."],
    plan(input) {
      const { context, editor, profileEvaluation } = input;
      const evaluation = profileEvaluation ?? context?.snapshot?.profileEvaluation;
      const failures = [];
      const compatibility = evaluation?.compatibility;
      if (!context?.active || !editor || !context.matchesGame?.(editor.game)) failures.push("The active resolver context does not reference this editor session.");
      if (evaluation?.profile?.id !== "native" || !compatibility || ["MISMATCH", "UNKNOWN"].includes(compatibility.state)) failures.push(`Native kingdom name editing is unavailable for ${compatibility?.state ?? "UNKNOWN"} profile compatibility.`);
      const faction = typeof input.params.faction === "string" ? findModuleIndex(context?.snapshot?.module, "factions", input.params.faction) : Number(input.params.faction?.index ?? input.params.faction);
      const kingdoms = context?.active ? createKingdomResolver(context) : null;
      const identity = kingdoms?.classifyFaction(faction);
      if (identity?.value?.isKingdomFamily !== true || !identity.value.symbolicId) failures.push("Choose a Native kingdom-family faction resolved through its compiled symbol.");
      if (!compatibility?.matchedDependencies?.includes("table:factions")) failures.push("The Native faction table fingerprint did not match.");
      const capability = evaluation?.capabilities?.get("kingdom.name");
      const definition = evaluation?.profile?.capabilities?.find((entry) => entry.id === "kingdom.name");
      if (!capability?.enabled || definition?.status !== CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED || !["EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"].every((evidence) => definition.evidence.includes(evidence))) failures.push("Kingdom name save-field writing has no verified capability evidence.");
      const name = input.params.name;
      if (typeof name !== "string" || !name.trim()) failures.push("Enter a non-empty faction display name.");
      else if (name.length > 256) failures.push("Faction names are limited to 256 characters in this editor.");
      else if (/[\u0000-\u001f\u007f]/.test(name)) failures.push("Faction names cannot contain control characters.");
      else if (!isLosslessSaveText(name.trim())) failures.push("This faction name contains text that the save's Windows-1252 encoding cannot preserve.");
      const namePath = ["factions", faction, "name"], renamedPath = ["factions", faction, "renamed"];
      for (const path of [namePath, renamedPath]) if (editor.get(path) === undefined || !editor.schemaAt(path)) failures.push(`Required save path '${path.join(".")}' is unavailable.`);
      if (failures.length) return { failures, warnings: compatibility?.state === "PARTIAL_MATCH" ? [...(compatibility.warnings ?? [])] : [] };
      return {
        targetEntityId: `factions:${identity.value.symbolicId}`,
        changes: [{ path: namePath, value: name.trim() }, { path: renamedPath, value: true }],
        warnings: compatibility.state === "PARTIAL_MATCH" ? [...(compatibility.warnings ?? []), "Direct Native faction-name field edit; save/module provenance and in-game display behavior are not fully verified."] : [],
        details: { symbol: identity.value.symbolicId, staticName: identity.value.staticName, previousSavedName: unwrapStoredValue(editor.get(namePath)), nextName: name.trim(), renamedBefore: unwrapStoredValue(editor.get(renamedPath)) },
      };
    },
  });
  return registry;
}
