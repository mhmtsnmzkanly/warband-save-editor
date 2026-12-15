import { allowsIndependentFields } from "../profiles/capabilities.js";
import { RESOLUTION_STATUS, getResolverSnapshot, resolveIndexedReference, resolveSlotFromProfile, unwrapStoredValue } from "./references.js";

const { RESOLVED, CONDITIONAL, UNAVAILABLE, INVALID_REFERENCE, UNKNOWN } = RESOLUTION_STATUS;
const number = (value) => {
  const raw = unwrapStoredValue(value);
  if (typeof raw === "bigint") return raw >= BigInt(Number.MIN_SAFE_INTEGER) && raw <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(raw) : null;
  return Number.isSafeInteger(raw) ? raw : null;
};
const statusFor = (snapshot) => snapshot.profileEvaluation.compatibility.state === "MATCHED_REFERENCE" ? RESOLVED : CONDITIONAL;

export function createPartyResolver(context) {
  function gate() {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return { snapshot: null, status: UNAVAILABLE, reason: "Resolver context is unavailable or replaced." };
    const evaluation = snapshot.profileEvaluation;
    if (evaluation?.profile?.id !== "native" || !allowsIndependentFields(evaluation.compatibility)) return { snapshot, status: UNAVAILABLE, reason: "Native party semantics require a compatible Native profile." };
    for (const dependency of ["table:parties", "table:troops"]) if (!evaluation.compatibility.matchedDependencies?.includes(dependency)) return { snapshot, status: UNAVAILABLE, reason: `Required party evidence '${dependency}' did not match.` };
    return { snapshot, status: statusFor(snapshot) };
  }

  function resolveStack(snapshot, stack, partyIndex, stackIndex) {
    const troopIndex = number(stack?.troop_id), total = number(stack?.num_troops), wounded = number(stack?.num_wounded_troops), flags = number(stack?.flags);
    const troop = troopIndex === null ? { status: INVALID_REFERENCE, value: undefined, reason: "Stack troop ID is not a safe integer." } : resolveIndexedReference(context, "troops", troopIndex);
    const prisonerFlag = snapshot.profileEvaluation.profile.enums?.partyStackFlags?.pmf_is_prisoner?.value;
    const prisoner = flags !== null && Number.isSafeInteger(prisonerFlag) ? { status: CONDITIONAL, value: (flags & prisonerFlag) !== 0, rawFlags: flags, mask: prisonerFlag } : { status: UNKNOWN, value: undefined, rawFlags: flags, reason: "Native prisoner-stack flag mapping is unavailable." };
    const validCounts = total !== null && total >= 0 && wounded !== null && wounded >= 0 && wounded <= total;
    const playerSupplement = snapshot.module.entities.parties[partyIndex]?.id === "p_main_party" ? snapshot.game.player_party_troop_stacks?.[stackIndex] : undefined;
    return {
      index: stackIndex,
      troop: troop.status === RESOLVED ? { status: statusFor(snapshot), value: { namespace: "troops", index: troopIndex, symbol: troop.symbol ?? null, name: troop.definition?.name ?? null } } : { status: troop.status, value: undefined, rawValue: troopIndex, reason: troop.reason },
      total: { status: total === null || total < 0 ? UNKNOWN : statusFor(snapshot), value: total ?? undefined, rawValue: stack?.num_troops },
      wounded: { status: wounded === null || wounded < 0 ? UNKNOWN : statusFor(snapshot), value: wounded ?? undefined, rawValue: stack?.num_wounded_troops },
      countsCheck: { status: validCounts ? statusFor(snapshot) : UNKNOWN, value: validCounts ? "valid-shape" : undefined, reason: validCounts ? undefined : "Stored count is invalid or wounded exceeds total; source data is preserved." },
      flags: { status: flags === null ? UNKNOWN : statusFor(snapshot), value: flags ?? undefined, rawValue: stack?.flags },
      prisoner,
      playerSupplement: playerSupplement ? { status: statusFor(snapshot), experience: playerSupplement.experience ?? null, upgradeableCount: playerSupplement.num_upgradeable ?? null, sourcePath: `player_party_troop_stacks.${stackIndex}` } : { status: UNAVAILABLE, value: undefined, reason: "No supplemental player-party stack record is present for this row." },
    };
  }

  function getParty(reference) {
    const ready = gate();
    if (!ready.snapshot) return { status: ready.status, value: undefined, issues: [ready.reason] };
    if (ready.status === UNAVAILABLE) return { status: ready.status, value: undefined, issues: [ready.reason] };
    const index = typeof reference === "object" && reference ? reference.index : reference;
    if (!Number.isSafeInteger(index)) return { status: INVALID_REFERENCE, value: undefined, issues: ["Party reference must be a safe integer index."] };
    const { snapshot } = ready;
    const partyRows = snapshot.game.parties?.items;
    if (!Array.isArray(partyRows) || index >= partyRows.length) return { status: INVALID_REFERENCE, value: undefined, issues: ["Party index is outside the saved party collection."] };
    if (partyRows[index]?.present !== true) return { status: UNAVAILABLE, value: undefined, issues: ["Party record is absent; no dynamic party is created by the resolver."] };
    const moduleDefinition = snapshot.module.entities.parties?.[index];
    const resolved = moduleDefinition ? resolveIndexedReference(context, "parties", index) : { status: RESOLVED, index, symbol: null, definition: undefined, value: partyRows[index] };
    if (resolved.status !== RESOLVED) return { status: resolved.status, value: undefined, issues: [resolved.reason] };
    const party = resolved.value;
    const factionIndex = number(party.faction_id);
    const faction = factionIndex === null ? { status: party.faction_id == null ? UNKNOWN : INVALID_REFERENCE, value: undefined, rawValue: party.faction_id } : resolveIndexedReference(context, "factions", factionIndex);
    const type = resolveSlotFromProfile(context, party, "party", "type", { capabilityId: "settlements.classification" });
    const typeValue = type.status === RESOLVED ? number(type.value) : null;
    const typeName = typeValue === null ? undefined : Object.entries(snapshot.profileEvaluation.profile.enums.partyType ?? {}).find(([, entry]) => entry.value === typeValue)?.[0];
    const stacks = Array.isArray(party.stacks) ? party.stacks.map((stack, stackIndex) => resolveStack(snapshot, stack, index, stackIndex)) : [];
    return {
      status: ready.status,
      value: {
        reference: { namespace: "parties", index, symbol: resolved.symbol ?? null },
        name: unwrapStoredValue(party.name) ?? moduleDefinition?.name ?? null,
        presence: { status: RESOLVED, value: "present" },
        staticIdentity: moduleDefinition ? { group: moduleDefinition.group ?? null, source: "compiled-module" } : { group: null, source: "dynamic-save-party", status: UNKNOWN, limitation: "No compiled static party row exists at this dynamic save index." },
        dynamicType: typeValue === null ? { status: type.status, value: undefined, rawValue: type.value, reason: type.reason } : { status: ready.status, value: typeName ?? "unknown", rawValue: typeValue },
        faction: faction.status === RESOLVED ? { status: ready.status, value: { index: factionIndex, symbol: faction.symbol ?? null } } : { status: faction.status, value: undefined, rawValue: factionIndex, reason: faction.reason },
        behavior: { current: party.current_behavior ?? null, default: party.default_behavior ?? null, currentObjectId: party.current_behavior_object_id ?? null, defaultObjectId: party.default_behavior_object_id ?? null, interpretation: "Stored behavior codes and object IDs are preserved; no AI behavior is inferred." },
        stacks,
        stackSummary: { totalRows: stacks.length, troopRows: stacks.filter((stack) => stack.prisoner.value === false).length, prisonerRows: stacks.filter((stack) => stack.prisoner.value === true).length, unknownKinds: stacks.filter((stack) => stack.prisoner.value === undefined).length },
        limitations: ["Troop stacks are save instances, not compiled troop definitions.", "Party leader/commander and campaign army membership are not inferred from slot guesses.", "Stack capacity, recruitment, upgrades and lifecycle actions are not established."],
      },
      issues: [],
    };
  }

  function listParties({ present = true } = {}) {
    const ready = gate();
    if (!ready.snapshot) return { status: ready.status, value: [], issues: [ready.reason] };
    if (ready.status === UNAVAILABLE) return { status: ready.status, value: [], issues: [ready.reason] };
    const moduleRows = ready.snapshot.module.entities?.parties;
    const saveRows = ready.snapshot.game.parties?.items;
    if (!Array.isArray(moduleRows) || !Array.isArray(saveRows)) return { status: UNAVAILABLE, value: [], issues: ["Compiled or saved party table is unavailable."] };
    const rows = [];
    for (let index = 0; index < Math.max(moduleRows.length, saveRows.length); index += 1) {
      const record = saveRows[index];
      if (present === true && record?.present !== true) continue;
      if (present === false && record?.present !== false) continue;
      rows.push({ reference: { namespace: "parties", index, symbol: moduleRows[index]?.id ?? null }, presence: record?.present === false ? "absent" : record?.present === true ? "present" : "unknown", name: unwrapStoredValue(record?.name) ?? moduleRows[index]?.name ?? null, stackCount: Array.isArray(record?.stacks) ? record.stacks.length : undefined });
    }
    return { status: ready.status, value: rows, issues: [] };
  }

  function getMainParty() {
    const ready = gate();
    if (ready.status === UNAVAILABLE) return { status: ready.status, value: undefined, issues: [ready.reason] };
    const index = ready.snapshot.module.entities.parties.findIndex((party) => party.id === "p_main_party");
    return index < 0 ? { status: UNAVAILABLE, value: undefined, issues: ["Compiled module has no p_main_party identity."] } : getParty(index);
  }

  return Object.freeze({ getParty, listParties, getMainParty });
}
