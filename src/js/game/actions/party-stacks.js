import { allowsIndependentFields, CAPABILITY_STATUSES } from "../profiles/capabilities.js";
import { findModuleIndex, unwrapStoredValue } from "../resolvers/references.js";

const INT32_MAX = 2147483647;
const HERO_FLAG = 16;
const STACK_WRITE_CAPABILITY = "parties.existing-stack-write";

function parseNonNegative(value, label) {
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") throw new RangeError(`${label} must be a whole number.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > INT32_MAX) throw new RangeError(`${label} must fit a non-negative int32 value.`);
  return parsed;
}

export function evaluatePartyStackWriteEligibility({ party, stack, field = "num_troops", context, editor, profileEvaluation = null } = {}) {
  const evaluation = profileEvaluation ?? context?.snapshot?.profileEvaluation;
  const snapshot = context?.active ? context.snapshot : null;
  const compatibility = evaluation?.compatibility;
  const failures = [];
  const partyIndex = Number(party?.index ?? party);
  const stackIndex = Number(stack?.index ?? stack);
  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) failures.push("The active resolver context does not reference this editor session.");
  if (evaluation?.profile?.id !== "native" || !compatibility || !allowsIndependentFields(compatibility)) failures.push(`Native party stack editing is unavailable for ${compatibility?.state ?? "UNKNOWN"} compatibility.`);
  for (const dependency of ["table:parties", "table:troops"]) if (!compatibility?.matchedDependencies?.includes(dependency)) failures.push(`The Native ${dependency.slice(6)} table fingerprint did not match.`);
  const capability = evaluation?.capabilities?.get(STACK_WRITE_CAPABILITY);
  const definition = evaluation?.profile?.capabilities?.find((entry) => entry.id === STACK_WRITE_CAPABILITY);
  if (!capability?.enabled || definition?.status !== CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED || !["EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"].every((item) => definition.evidence.includes(item))) failures.push("Existing party stack edit pipeline has no verified capability evidence.");
  if (!Number.isSafeInteger(partyIndex) || partyIndex < 0) failures.push("Party index must be a non-negative integer.");
  if (!Number.isSafeInteger(stackIndex) || stackIndex < 0) failures.push("Stack index must be a non-negative integer.");
  const partyRecord = snapshot?.game.parties?.items?.[partyIndex];
  const moduleParty = snapshot?.module.entities?.parties?.[partyIndex];
  if (partyRecord?.present !== true) failures.push("Only an already-present party record can be edited; absent records are never created.");
  if (!moduleParty?.id || findModuleIndex(snapshot?.module, "parties", moduleParty.id) !== partyIndex) failures.push("The party index does not resolve through the matched compiled party table.");
  const stackRecord = partyRecord?.stacks?.[stackIndex];
  if (!stackRecord) failures.push("The selected existing stack row is unavailable; rows are never created or removed.");
  if (!["num_troops", "num_wounded_troops"].includes(field)) failures.push("Only the existing troop count and wounded count fields are supported.");
  const troopIndex = Number(unwrapStoredValue(stackRecord?.troop_id));
  const troop = snapshot?.module.entities?.troops?.[troopIndex];
  if (!Number.isSafeInteger(troopIndex) || troopIndex < 0 || !troop?.id || findModuleIndex(snapshot?.module, "troops", troop.id) !== troopIndex) failures.push("Stack troop ID does not resolve through the matched compiled troop table.");
  const isHero = troop && Number.isSafeInteger(Number(troop.flags)) && (Number(troop.flags) & HERO_FLAG) !== 0;
  if (field === "num_troops" && isHero) failures.push("Hero stack counts are read-only here; this prevents duplicate hero instances or removal through a direct count edit.");
  const savePath = ["parties", "items", partyIndex, "stacks", stackIndex, field];
  const current = editor?.get(savePath);
  if (!Number.isInteger(current) || current < 0 || current > INT32_MAX || !editor?.schemaAt(savePath)) failures.push("The existing stack field is not an editable non-negative int32 value.");
  const total = field === "num_troops" ? current : editor?.get(["parties", "items", partyIndex, "stacks", stackIndex, "num_troops"]);
  const wounded = field === "num_wounded_troops" ? current : editor?.get(["parties", "items", partyIndex, "stacks", stackIndex, "num_wounded_troops"]);
  const warnings = compatibility?.state === "PARTIAL_MATCH" ? [...(compatibility.warnings ?? []), "This edits an existing serialized stack field directly; it does not run recruitment, battle, upgrade, prisoner, or party lifecycle scripts."] : [];
  return Object.freeze({ enabled: failures.length === 0, partyIndex, stackIndex, troopIndex, isHero: Boolean(isHero), field, path: savePath, current, total, wounded, failures: Object.freeze(failures), warnings: Object.freeze(warnings) });
}

function planStackField(field, params, context) {
  const eligibility = evaluatePartyStackWriteEligibility({ party: params.party, stack: params.stack, field, ...context });
  if (!eligibility.enabled) return { failures: [...eligibility.failures], warnings: [...eligibility.warnings], targetEntityId: `party-stack:${eligibility.partyIndex}:${eligibility.stackIndex}` };
  let next;
  try { next = parseNonNegative(params.value, field === "num_troops" ? "Troop count" : "Wounded count"); }
  catch (error) { return { failures: [...eligibility.failures, error.message], warnings: [...eligibility.warnings] }; }
  const total = field === "num_troops" ? next : eligibility.total;
  const wounded = field === "num_wounded_troops" ? next : eligibility.wounded;
  if (wounded > total) return { failures: ["Wounded count cannot exceed total stack count; no automatic correction is applied."], warnings: [...eligibility.warnings] };
  if (next === eligibility.current) return { failures: ["The existing stack already has this value; no change was planned."], warnings: [...eligibility.warnings] };
  return {
    targetEntityId: `party-stack:${eligibility.partyIndex}:${eligibility.stackIndex}`,
    changes: [{ path: eligibility.path, value: next }], warnings: [...eligibility.warnings],
    details: { partyIndex: eligibility.partyIndex, partySymbol: context.context.snapshot.module.entities.parties[eligibility.partyIndex]?.id ?? null, stackIndex: eligibility.stackIndex, troopIndex: eligibility.troopIndex, field, previous: eligibility.current, next, total, wounded, isHero: eligibility.isHero, savePath: eligibility.path.join("."), semantics: "DIRECT_EXISTING_STACK_FIELD_EDIT" },
  };
}

export function registerPartyStackActions(registry) {
  for (const [id, field, title, description] of [
    ["party.stack.setCount", "num_troops", "Set existing stack count", "Set the count on an existing non-hero party stack row."],
    ["party.stack.setWounded", "num_wounded_troops", "Set existing stack wounded count", "Set the wounded count on an existing party stack row."],
  ]) registry.register({
    id, title, description,
    parameters: [{ name: "party", type: "party-reference", required: true }, { name: "stack", type: "integer", required: true }, { name: "value", type: "integer", required: true }],
    capabilities: [STACK_WRITE_CAPABILITY], profileRequirements: ["native", "table:parties", "table:troops", STACK_WRITE_CAPABILITY],
    preconditions: ["matching Native party/troop table fingerprints", "present party and existing stack row", "valid troop reference", "non-negative int32 count", "wounded count does not exceed total", ...(field === "num_troops" ? ["non-hero stack only"] : [])],
    limitations: ["Direct edit of an existing serialized stack field only; no row creation/removal or gameplay-equivalent recruitment, upgrade, transfer, prisoner, battle, or lifecycle behavior."],
    plan: (input) => planStackField(field, input.params, input),
  });
  return registry;
}
