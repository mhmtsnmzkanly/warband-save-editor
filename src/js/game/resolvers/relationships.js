import { allowsIndependentFields } from "../profiles/capabilities.js";
import { RESOLUTION_STATUS, getResolverSnapshot, resolveGlobalVariable, resolveIndexedReference, resolveSlotFromProfile, resolveSymbolicReference, unwrapStoredValue } from "./references.js";
import { createCharacterResolver } from "./characters.js";
import { createPlayerResolver } from "./player.js";

const { RESOLVED, CONDITIONAL, UNAVAILABLE, INVALID_REFERENCE, UNKNOWN, UNSUPPORTED } = RESOLUTION_STATUS;
const safeInteger = (value) => {
  const raw = unwrapStoredValue(value);
  if (typeof raw === "bigint") return raw >= BigInt(Number.MIN_SAFE_INTEGER) && raw <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(raw) : null;
  return Number.isSafeInteger(raw) ? raw : null;
};
function profileGate(snapshot) {
  const evaluation = snapshot?.profileEvaluation;
  if (evaluation?.profile?.id !== "native") return { ok: false, reason: "Native profile evaluation is unavailable." };
  const state = evaluation.compatibility?.state;
  if (!allowsIndependentFields(evaluation.compatibility)) return { ok: false, reason: `Native relationship semantics are disabled for ${state} compatibility.` };
  for (const dependency of ["table:troops", "table:factions"]) if (!evaluation.compatibility?.matchedDependencies?.includes(dependency)) return { ok: false, reason: `Required profile evidence '${dependency}' did not match.` };
  return { ok: true, conditional: state !== "MATCHED_REFERENCE" };
}
const conditionalStatus = (snapshot) => snapshot.profileEvaluation.compatibility.state === "MATCHED_REFERENCE" ? RESOLVED : CONDITIONAL;
const CHARACTER_ROLE_TAGS = new Set(["player", "companion", "lord-vassal", "lady", "claimant", "village-elder-candidate", "merchant-candidate", "guild-master-candidate", "other-npc", "other-npc-candidate"]);
function requireCapability(snapshot, id) {
  const capability = snapshot.profileEvaluation.capabilities?.get(id);
  return capability?.enabled ? null : capability?.reason ?? `Capability '${id}' is unavailable.`;
}
function symbolOrIndex(context, namespace, value) {
  if (typeof value === "string") return resolveSymbolicReference(context, namespace, value);
  const index = typeof value === "object" && value !== null ? value.index : value;
  if (typeof value === "object" && value?.namespace && value.namespace !== namespace) return { status: INVALID_REFERENCE, namespace, reason: `Reference namespace '${value.namespace}' does not match '${namespace}'.` };
  const safe = safeInteger(index);
  if (safe === null) return { status: INVALID_REFERENCE, namespace, reason: `Expected a valid ${namespace} symbol or safe integer index.` };
  return resolveIndexedReference(context, namespace, safe);
}
function readProfileSlot(context, entity, group, name, capabilityId) {
  return resolveSlotFromProfile(context, entity, group, name, { capabilityId });
}
function asProfileInteger(result) {
  return result.status === RESOLVED ? safeInteger(result.value) : null;
}

export function createRelationshipResolver(context) {
  function unavailable(snapshot, reason, status = UNAVAILABLE) { return { status, value: undefined, issues: [reason] }; }

  function getPlayerRelation(targetInput) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return unavailable(null, "Resolver context is unavailable or replaced.");
    const gate = profileGate(snapshot); if (!gate.ok) return unavailable(snapshot, gate.reason);
    const capabilityIssue = requireCapability(snapshot, "relationships.player-base-relation");
    if (capabilityIssue) return unavailable(snapshot, capabilityIssue);
    const target = symbolOrIndex(context, "troops", targetInput);
    if (target.status !== RESOLVED) return unavailable(snapshot, target.reason, target.status);
    const player = createPlayerResolver(context).getIdentity();
    if (!player.value) return unavailable(snapshot, "Player identity could not be verified.", player.status);
    if (target.index === player.value.troopIndex) return { status: UNSUPPORTED, value: undefined, issues: ["Self relation is not exposed by the Native player relation helper."] };
    const targetCharacter = createCharacterResolver(context).getCharacter(target.index);
    if (!targetCharacter.value) return unavailable(snapshot, "Target is not a resolvable Native character.", targetCharacter.status);
    if (targetCharacter.value.hero.value !== true && !targetCharacter.value.roleTags.some((tag) => CHARACTER_ROLE_TAGS.has(tag))) return unavailable(snapshot, "Target is not in a verified Native character relation group.", UNSUPPORTED);
    const baseRead = readProfileSlot(context, target.value, "troop", "playerRelation", "relationships.player-base-relation");
    const reputationRead = readProfileSlot(context, target.value, "troop", "lordReputationType", "relationships.player-base-relation");
    const honorRead = resolveGlobalVariable(context, "player_honor");
    if (baseRead.status !== RESOLVED) return unavailable(snapshot, baseRead.reason, baseRead.status);
    const base = safeInteger(baseRead.value);
    if (base === null) return unavailable(snapshot, "Stored base relation is not a safe integer.", UNKNOWN);
    const honor = honorRead.status === RESOLVED ? safeInteger(honorRead.value) : null;
    const reputation = reputationRead.status === RESOLVED ? safeInteger(reputationRead.value) : null;
    const reputationDefinitions = snapshot.profileEvaluation.profile.enums.lordReputation ?? {};
    const rep = Object.entries(reputationDefinitions).find(([, value]) => value.value === reputation)?.[0] ?? null;
    const components = { reputation: rep ? { status: RESOLVED, value: rep === "lrep_quarrelsome" ? -3 : 0, symbol: rep } : { status: UNKNOWN, value: undefined, rawValue: reputation }, honor: { status: UNKNOWN, value: undefined } };
    let contribution = null;
    if (honor !== null && rep) {
      const divisor = (honor >= 0 && ["lrep_upstanding", "lrep_goodnatured"].includes(rep)) || (honor < 0 && ["lrep_upstanding", "lrep_goodnatured"].includes(rep)) ? 3
        : honor < 0 && rep === "lrep_martial" ? 5 : null;
      if (divisor === null) { contribution = 0; components.honor = { status: RESOLVED, value: 0 }; }
      else if (honor % divisor === 0) { contribution = honor / divisor; components.honor = { status: RESOLVED, value: contribution, divisor, exactDivision: true }; }
      else components.honor = { status: UNKNOWN, value: undefined, sourceValue: honor, divisor, reason: "Native store_div signed rounding is not verified for a non-integral result." };
    }
    const formulaKnown = components.honor.status === RESOLVED;
    const unclamped = formulaKnown ? base + components.reputation.value + components.honor.value : null;
    const effectiveKnown = Number.isSafeInteger(unclamped) && unclamped >= -100 && unclamped <= 100;
    const effectiveRelation = effectiveKnown
      ? { status: conditionalStatus(snapshot), value: unclamped, sourcePath: "Native troop_get_player_relation formula", evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED"], limitations: ["Computed only where honor division is exact and the result does not depend on val_clamp boundary semantics.", ...(gate.conditional ? ["Save/module profile compatibility remains partial."] : [])] }
      : { status: UNKNOWN, value: undefined, sourcePath: "Native troop_get_player_relation formula", reason: !formulaKnown ? "Honor contribution has unresolved signed division semantics." : "Native val_clamp boundary behavior is not treated as a verified user-facing range." };
    return {
      status: gate.conditional ? CONDITIONAL : RESOLVED,
      value: {
        source: { index: player.value.troopIndex, symbol: "trp_player" },
        target: { index: target.index, symbol: target.symbol ?? null, displayName: targetCharacter.value.displayName },
        baseRelation: { status: conditionalStatus(snapshot), value: base, sourcePath: `troops.${target.index}.slots[${snapshot.profileEvaluation.profile.slots.troop.playerRelation.value}]` },
        components, effectiveRelation,
        compatibility: snapshot.profileEvaluation.compatibility.state,
        evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"],
        limitations: ["Stored base relation and calculated effective relation are separate.", "Native arguments -100 and 101 are not exposed as a confirmed display range."]
      }, issues: [],
    };
  }

  function getCharacterRelation(sourceInput, targetInput) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return unavailable(null, "Resolver context is unavailable or replaced.");
    const gate = profileGate(snapshot); if (!gate.ok) return unavailable(snapshot, gate.reason);
    const capabilityIssue = requireCapability(snapshot, "relationships.character-pair");
    if (capabilityIssue) return unavailable(snapshot, capabilityIssue);
    const source = symbolOrIndex(context, "troops", sourceInput), target = symbolOrIndex(context, "troops", targetInput);
    if (source.status !== RESOLVED) return unavailable(snapshot, source.reason, source.status);
    if (target.status !== RESOLVED) return unavailable(snapshot, target.reason, target.status);
    const player = createPlayerResolver(context).getIdentity();
    if (player.value && (source.index === player.value.troopIndex || target.index === player.value.troopIndex)) return getPlayerRelation(source.index === player.value.troopIndex ? targetInput : sourceInput);
    if (source.index === target.index) return { status: UNSUPPORTED, value: undefined, issues: ["Native pairwise relation is not defined here for a character compared with itself."] };
    const start = snapshot.profileEvaluation.profile.slots.troop.relationsBegin.value;
    const reservedStart = snapshot.profileEvaluation.profile.slots.troop.relationsReservedStart.value;
    const characterResolver = createCharacterResolver(context);
    const sourceCharacter = characterResolver.getCharacter(source.index), targetCharacter = characterResolver.getCharacter(target.index);
    if (!sourceCharacter.value || !targetCharacter.value) return unavailable(snapshot, "Both references must resolve as Native character records.");
    const inRelationScope = (index, character) => index >= reservedStart && (character.value.hero.value === true || character.value.roleTags.some((tag) => CHARACTER_ROLE_TAGS.has(tag)));
    if (!inRelationScope(source.index, sourceCharacter) || !inRelationScope(target.index, targetCharacter)) return unavailable(snapshot, "One or both troops are outside the verified Native pairwise-character relation scope.", UNSUPPORTED);
    if (!Array.isArray(source.value.slots) || !Array.isArray(target.value.slots)) return unavailable(snapshot, "A troop slot array is absent; missing relation fields are not treated as zero.");
    const aSlots = source.value.slots, bSlots = target.value.slots;
    const aSlot = start + target.index, bSlot = start + source.index;
    if (!Number.isSafeInteger(aSlot) || !Number.isSafeInteger(bSlot) || aSlot < reservedStart || bSlot < reservedStart) return unavailable(snapshot, "Pairwise relation slot overlaps Native reserved non-relation slots.", UNSUPPORTED);
    if (aSlot >= aSlots.length || bSlot >= bSlots.length || aSlots[aSlot] === undefined || bSlots[bSlot] === undefined) return unavailable(snapshot, "A pairwise relation slot is absent; troop slot arrays were not extended.");
    const forward = safeInteger(aSlots[aSlot]), reverse = safeInteger(bSlots[bSlot]);
    if (forward === null || reverse === null) return unavailable(snapshot, "Stored pairwise relation is not a safe integer.", UNKNOWN);
    const asymmetric = forward !== reverse;
    return {
      status: conditionalStatus(snapshot),
      value: {
        source: { index: source.index, symbol: source.symbol ?? null }, target: { index: target.index, symbol: target.symbol ?? null },
        sourceToTarget: { status: conditionalStatus(snapshot), value: forward, sourcePath: `troops.${source.index}.slots[${aSlot}]` },
        targetToSource: { status: conditionalStatus(snapshot), value: reverse, sourcePath: `troops.${target.index}.slots[${bSlot}]` },
        symmetric: !asymmetric, status: asymmetric ? "ASYMMETRIC" : "SYMMETRIC", compatibility: snapshot.profileEvaluation.compatibility.state,
        evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"],
        limitations: ["Pair values are read independently; the resolver never normalizes a mismatch.", "Native relation updates normally write both directions but this is not an invariant guaranteed for every save."]
      }, issues: asymmetric ? ["Stored pairwise relation values are asymmetric."] : [],
    };
  }

  function getFactionRelation(sourceInput, targetInput) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return unavailable(null, "Resolver context is unavailable or replaced.");
    const gate = profileGate(snapshot); if (!gate.ok) return unavailable(snapshot, gate.reason);
    const capabilityIssue = requireCapability(snapshot, "relationships.faction-matrix");
    if (capabilityIssue) return unavailable(snapshot, capabilityIssue);
    const source = symbolOrIndex(context, "factions", sourceInput), target = symbolOrIndex(context, "factions", targetInput);
    if (source.status !== RESOLVED) return unavailable(snapshot, source.reason, source.status);
    if (target.status !== RESOLVED) return unavailable(snapshot, target.reason, target.status);
    const forward = source.value.relations?.[target.index], reverse = target.value.relations?.[source.index];
    const a = unwrapStoredValue(forward), b = unwrapStoredValue(reverse);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return unavailable(snapshot, "One or both faction relation matrix entries are unavailable.");
    const same = Object.is(a, b);
    return { status: conditionalStatus(snapshot), value: {
      source: { index: source.index, symbol: source.symbol ?? null }, target: { index: target.index, symbol: target.symbol ?? null },
      sourceToTarget: { status: conditionalStatus(snapshot), value: a, sourcePath: `factions.${source.index}.relations.${target.index}` },
      targetToSource: { status: conditionalStatus(snapshot), value: b, sourcePath: `factions.${target.index}.relations.${source.index}` },
      symmetry: same ? "SYMMETRIC" : "ASYMMETRIC", compatibility: snapshot.profileEvaluation.compatibility.state,
      limitations: ["Raw matrix values are not a complete war/peace state and are not normalized to character-relation scale."]
    }, issues: same ? [] : ["Faction relation matrix is asymmetric; both directions are preserved."] };
  }

  function getSettlementRelation(settlementInput) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return unavailable(null, "Resolver context is unavailable or replaced.");
    const gate = profileGate(snapshot); if (!gate.ok) return unavailable(snapshot, gate.reason);
    const capabilityIssue = requireCapability(snapshot, "relationships.settlement-player");
    if (capabilityIssue) return unavailable(snapshot, capabilityIssue);
    if (!snapshot.profileEvaluation.compatibility.matchedDependencies.includes("table:parties")) return unavailable(snapshot, "Native party identity table did not match.");
    const party = symbolOrIndex(context, "parties", settlementInput);
    if (party.status !== RESOLVED) return unavailable(snapshot, party.reason, party.status);
    const groups = snapshot.profileEvaluation.profile.groups.parties.ranges;
    const isCenter = Array.isArray(groups.$p_centers) && party.index >= groups.$p_centers[0] && party.index <= groups.$p_centers[1];
    if (!isCenter) return unavailable(snapshot, "Party is outside the profile-verified Native center group.", UNSUPPORTED);
    const type = readProfileSlot(context, party.value, "party", "type", "settlements.classification");
    if (type.status !== RESOLVED) return unavailable(snapshot, type.reason, type.status);
    const typeValue = safeInteger(type.value);
    if (![2, 3, 4].includes(typeValue)) return unavailable(snapshot, "Party slot type does not resolve to a Native castle, town, or village.", UNSUPPORTED);
    const relation = readProfileSlot(context, party.value, "party", "centerPlayerRelation", "relationships.settlement-player");
    if (relation.status !== RESOLVED) return unavailable(snapshot, relation.reason, relation.status);
    return { status: conditionalStatus(snapshot), value: {
      settlement: { index: party.index, symbol: party.symbol ?? null, kind: ({ 2: "castle", 3: "town", 4: "village" })[typeValue] },
      playerRelation: { status: conditionalStatus(snapshot), value: safeInteger(relation.value), sourcePath: `parties.items.${party.index}.slots[${snapshot.profileEvaluation.profile.slots.party.centerPlayerRelation.value}]` },
      interpretation: "Center-side player relation. This is separate from the player relation with the settlement owner.", compatibility: snapshot.profileEvaluation.compatibility.state,
    }, issues: [] };
  }

  function getRulerRelation(lordInput) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return unavailable(null, "Resolver context is unavailable or replaced.");
    const gate = profileGate(snapshot); if (!gate.ok) return unavailable(snapshot, gate.reason);
    const lord = symbolOrIndex(context, "troops", lordInput);
    if (lord.status !== RESOLVED) return unavailable(snapshot, lord.reason, lord.status);
    const character = createCharacterResolver(context).getCharacter(lord.index);
    if (!character.value) return unavailable(snapshot, "Character role and current faction could not be resolved.", character.status);
    if (character.value.currentOccupation.value !== "kingdom-hero") return unavailable(snapshot, "Troop does not have the current Native kingdom-hero occupation.", UNSUPPORTED);
    const factionRef = character.value.currentFaction.value;
    if (!factionRef) return unavailable(snapshot, "Current faction is only a candidate and could not be resolved to a save faction.", character.value.currentFaction.status);
    const faction = resolveIndexedReference(context, "factions", factionRef.index);
    if (faction.status !== RESOLVED) return unavailable(snapshot, "Current faction reference is invalid.", INVALID_REFERENCE);
    const state = readProfileSlot(context, faction.value, "faction", "state", "kingdoms.state");
    const leader = readProfileSlot(context, faction.value, "faction", "leader", "kingdoms.leader");
    if (state.status !== RESOLVED || safeInteger(state.value) !== 0) return unavailable(snapshot, "Faction is not confirmed active; ruler relationship is unavailable.");
    if (leader.status !== RESOLVED) return unavailable(snapshot, "Faction leader slot is absent.", leader.status);
    const leaderIndex = safeInteger(leader.value);
    const ruler = leaderIndex === null ? null : resolveIndexedReference(context, "troops", leaderIndex);
    if (!ruler || ruler.status !== RESOLVED) return unavailable(snapshot, ruler?.reason ?? "Faction leader reference is invalid.", INVALID_REFERENCE);
    if (leaderIndex === lord.index) return { status: CONDITIONAL, value: {
      lord: { index: lord.index, symbol: lord.symbol ?? null }, faction: { index: faction.index, symbol: faction.symbol ?? null },
      ruler: { index: leaderIndex, symbol: ruler.symbol ?? null }, relation: { status: UNSUPPORTED, value: undefined, reason: "The resolved lord is also the stored faction leader; self-relation is not reported as a liege relation." },
      politicalMembership: { status: CONDITIONAL, value: undefined, reason: "Stored faction plus hero occupation is evidence for a candidate only; campaign membership transitions are not fully fixture-verified." },
      limitations: ["No separate liege-relation slot exists.", "A faction leader has no distinct lord-to-ruler relation edge."]
    }, issues: [] };
    const relation = getCharacterRelation(lord.index, leaderIndex);
    if (!relation.value) return { ...relation, status: relation.status, issues: [...(relation.issues ?? []), "Faction ruler link is known, but its relationship value is unavailable."] };
    return { status: CONDITIONAL, value: {
      lord: { index: lord.index, symbol: lord.symbol ?? null }, faction: { index: faction.index, symbol: faction.symbol ?? null },
      ruler: { index: leaderIndex, symbol: ruler.symbol ?? null }, relation: relation.value,
      politicalMembership: { status: CONDITIONAL, value: undefined, reason: "Stored faction plus hero occupation is evidence for a candidate only; campaign membership transitions are not fully fixture-verified." },
      limitations: ["No separate liege-relation slot exists.", "This pair relation is not a complete lord loyalty or AI decision model."]
    }, issues: [] };
  }

  return Object.freeze({ getPlayerRelation, getCharacterRelation, getFactionRelation, getSettlementRelation, getRulerRelation });
}
