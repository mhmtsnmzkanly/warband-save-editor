import { allowsIndependentFields } from "../profiles/capabilities.js";
import { createCharacterResolver } from "./characters.js";
import { createPlayerResolver } from "./player.js";
import { createRelationshipResolver } from "./relationships.js";
import { RESOLUTION_STATUS, findModuleIndex, getResolverSnapshot, resolveIndexedReference, resolveSlotFromProfile, resolveSymbolicReference, unwrapStoredValue } from "./references.js";

const { RESOLVED, CONDITIONAL, UNAVAILABLE, INVALID_REFERENCE, UNKNOWN, UNSUPPORTED } = RESOLUTION_STATUS;
const STATES = Object.freeze({ 0: "active", 1: "defeated", 2: "inactive", 3: "inactive-rebellion", 4: "beginning-rebellion" });
const CENTER_TYPES = Object.freeze({ town: 3, castle: 2, village: 4 });
const safeInteger = (value) => {
  const raw = unwrapStoredValue(value);
  if (typeof raw === "bigint") return raw >= BigInt(Number.MIN_SAFE_INTEGER) && raw <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(raw) : null;
  return Number.isSafeInteger(raw) ? raw : null;
};
const savedText = (value) => {
  const raw = unwrapStoredValue(value);
  return typeof raw === "string" && raw.length ? raw : null;
};
const path = (namespace, index, field) => `${namespace}.${index}.${field}`;

function profileGate(snapshot, dependencies = ["table:factions"]) {
  const evaluation = snapshot?.profileEvaluation;
  if (!snapshot) return { ok: false, status: UNAVAILABLE, reason: "Resolver context is unavailable or was replaced." };
  if (evaluation?.profile?.id !== "native") return { ok: false, status: UNAVAILABLE, reason: "Kingdom semantics require an evaluated Native profile." };
  const compatibility = evaluation.compatibility?.state;
  if (!allowsIndependentFields(evaluation.compatibility)) return { ok: false, status: UNAVAILABLE, reason: `Native kingdom semantics are disabled for ${compatibility} profile compatibility.` };
  for (const dependency of dependencies) if (!evaluation.compatibility?.matchedDependencies?.includes(dependency)) {
    return { ok: false, status: UNAVAILABLE, reason: `Required profile evidence '${dependency}' did not match.` };
  }
  return { ok: true, conditional: compatibility !== "MATCHED_REFERENCE" };
}

function symbolRange(context, namespace, range) {
  const snapshot = getResolverSnapshot(context);
  const start = findModuleIndex(snapshot?.module, namespace, range?.start);
  const end = findModuleIndex(snapshot?.module, namespace, range?.endExclusive);
  return start >= 0 && end > start ? { start, end } : null;
}

export function createKingdomResolver(context) {
  const characters = createCharacterResolver(context);
  const players = createPlayerResolver(context);
  const relationships = createRelationshipResolver(context);

  function classifyFaction(factionReference) {
    const snapshot = getResolverSnapshot(context);
    const gate = profileGate(snapshot);
    if (!gate.ok) return { status: gate.status, value: undefined, issues: [gate.reason] };
    const reference = typeof factionReference === "string" ? resolveSymbolicReference(context, "factions", factionReference)
      : typeof factionReference === "object" && factionReference?.namespace && factionReference.namespace !== "factions"
        ? { status: INVALID_REFERENCE, reason: `Reference namespace '${factionReference.namespace}' is not factions.` }
        : resolveIndexedReference(context, "factions", safeInteger(typeof factionReference === "object" && factionReference ? factionReference.index : factionReference));
    if (reference.status !== RESOLVED) return { status: reference.status, value: undefined, issues: [reference.reason] };
    const profile = snapshot.profileEvaluation.profile;
    const kingdomRange = symbolRange(context, "factions", profile.groups?.factions?.symbolRanges?.kingdoms);
    const npcRange = symbolRange(context, "factions", profile.groups?.factions?.symbolRanges?.npcKingdoms);
    if (!kingdomRange || !npcRange) return { status: UNAVAILABLE, value: undefined, issues: ["Native kingdom symbol boundaries are missing from the selected module."] };
    const index = reference.index;
    const isKingdom = index >= kingdomRange.start && index < kingdomRange.end;
    const isNpcKingdom = index >= npcRange.start && index < npcRange.end;
    const playerFaction = reference.symbol === profile.identities?.factions?.playerFaction?.id;
    const supportersFaction = reference.symbol === profile.identities?.factions?.playerSupportersFaction?.id;
    const system = profile.groups?.factions?.groups?.system?.includes(reference.symbol) ?? false;
    let classification = isNpcKingdom ? "npc-kingdom" : supportersFaction && isKingdom ? "player-supporters-faction" : playerFaction ? "player-faction" : system ? "system-faction" : "non-kingdom-faction";
    const faction = reference.value;
    const stateSlot = resolveSlotFromProfile(context, faction, "faction", "state", { capabilityId: "kingdoms.state" });
    const rawState = stateSlot.status === RESOLVED ? safeInteger(stateSlot.value) : null;
    const state = rawState === null ? { status: stateSlot.status === RESOLVED ? UNKNOWN : stateSlot.status, value: undefined, rawValue: stateSlot.status === RESOLVED ? stateSlot.value : undefined, reason: stateSlot.reason ?? "Faction state is missing or outside the known enum." }
      : Object.hasOwn(STATES, rawState) ? { status: gate.conditional ? CONDITIONAL : RESOLVED, value: STATES[rawState], rawValue: rawState }
        : { status: UNKNOWN, value: undefined, rawValue: rawState, reason: "Faction state is not present in the Native 1.171 enum." };
    if (isKingdom && state.value === "defeated") classification = "defeated-kingdom";
    else if (isKingdom && state.value === "inactive-rebellion") classification = "rebellion-related-faction";
    else if (isKingdom && state.value === "beginning-rebellion") classification = "rebellion-related-faction";
    const staticName = reference.definition?.name ?? null;
    const saveName = savedText(faction?.name);
    return {
      status: gate.conditional ? CONDITIONAL : RESOLVED,
      value: {
        reference: { namespace: "factions", index, symbol: reference.symbol ?? null },
        symbolicId: reference.symbol ?? null,
        displayName: saveName ?? staticName,
        staticDisplayName: staticName,
        savedDisplayName: saveName,
        classification,
        isKingdomFamily: isKingdom,
        isNpcKingdom,
        state,
        flags: { status: UNKNOWN, value: undefined, reason: "Compiled faction flags are not exposed by the current module parser." },
        compatibility: snapshot.profileEvaluation.compatibility.state,
        evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", ...(snapshot.profileEvaluation.compatibility.matchedDependencies.includes("table:factions") ? ["SAVE_VERIFIED"] : [])],
        limitations: [...(gate.conditional ? snapshot.profileEvaluation.compatibility.warnings : []), ...(classification === "player-supporters-faction" ? ["Player supporters faction is a special profile faction, not automatically an active player kingdom."] : [])],
      },
      issues: state.status === UNKNOWN ? [state.reason] : [],
    };
  }

  function listFactions({ classification, state, name, symbol } = {}) {
    const snapshot = getResolverSnapshot(context);
    const gate = profileGate(snapshot);
    if (!gate.ok) return { status: gate.status, value: [], issues: [gate.reason] };
    const rows = snapshot.module.entities?.factions;
    if (!Array.isArray(rows)) return { status: UNAVAILABLE, value: [], issues: ["Compiled faction table is unavailable."] };
    const values = [];
    for (const row of rows) {
      const resolved = classifyFaction(row.index);
      if (!resolved.value) continue;
      const item = resolved.value;
      if (classification && item.classification !== classification) continue;
      if (state && item.state.value !== state) continue;
      if (symbol && item.symbolicId !== symbol) continue;
      if (name && !item.displayName?.toLocaleLowerCase().includes(String(name).toLocaleLowerCase())) continue;
      values.push(item);
    }
    return { status: gate.conditional ? CONDITIONAL : RESOLVED, value: values, issues: [] };
  }

  function listKingdoms(filters = {}) {
    const result = listFactions(filters);
    if (!result.value) return result;
    return { ...result, value: result.value.filter((faction) => faction.isKingdomFamily) };
  }

  function getRuler(factionReference) {
    const kingdom = classifyFaction(factionReference);
    if (!kingdom.value) return { status: kingdom.status, value: undefined, issues: kingdom.issues };
    if (!kingdom.value.isKingdomFamily) return { status: UNSUPPORTED, value: undefined, issues: ["The selected faction is not in the Native kingdom family."] };
    const snapshot = getResolverSnapshot(context), index = kingdom.value.reference.index;
    const faction = snapshot.game.factions[index];
    const slot = resolveSlotFromProfile(context, faction, "faction", "leader", { capabilityId: "kingdoms.leader" });
    if (slot.status !== RESOLVED) return { status: slot.status, value: undefined, issues: [slot.reason ?? "Faction leader slot is unavailable."] };
    const leaderIndex = safeInteger(slot.value);
    if (leaderIndex === null) return { status: UNKNOWN, value: undefined, rawValue: slot.value, issues: ["Faction leader index cannot be represented safely."] };
    if (leaderIndex === -1) return { status: UNKNOWN, value: undefined, rawValue: leaderIndex, sourcePath: path("factions", index, `slots[${snapshot.profileEvaluation.profile.slots.faction.leader.value}]`), issues: ["Faction has an explicit unassigned leader sentinel."] };
    const leader = resolveIndexedReference(context, "troops", leaderIndex);
    if (leader.status !== RESOLVED) return { status: INVALID_REFERENCE, value: undefined, rawValue: leaderIndex, issues: ["Faction leader slot does not resolve in the troop namespace."] };
    const character = characters.getCharacter(leaderIndex);
    return {
      status: character.value && kingdom.value.state.value === "active" ? CONDITIONAL : character.value ? CONDITIONAL : character.status,
      value: { reference: { namespace: "troops", index: leaderIndex, symbol: leader.symbol ?? null }, displayName: character.value?.displayName ?? leader.definition?.name ?? null, character: character.value, sourcePath: path("factions", index, `slots[${snapshot.profileEvaluation.profile.slots.faction.leader.value}]`), interpretation: "Explicit saved faction leader link; does not by itself prove an active player kingdom." },
      issues: kingdom.value.state.value === "inactive" ? ["Leader link is retained for an inactive faction; it is not treated as an active ruler relationship."] : [],
    };
  }

  function getMarshal(factionReference) {
    const kingdom = classifyFaction(factionReference);
    if (!kingdom.value) return { status: kingdom.status, value: undefined, issues: kingdom.issues };
    if (!kingdom.value.isKingdomFamily) return { status: UNSUPPORTED, value: undefined, issues: ["The selected faction is not in the Native kingdom family."] };
    const snapshot = getResolverSnapshot(context), index = kingdom.value.reference.index;
    const faction = snapshot.game.factions[index];
    const slot = resolveSlotFromProfile(context, faction, "faction", "marshal", { capabilityId: "kingdoms.marshal" });
    if (slot.status !== RESOLVED) return { status: slot.status, value: undefined, issues: [slot.reason ?? "Faction marshal slot is unavailable."] };
    const marshalIndex = safeInteger(slot.value);
    if (marshalIndex === null) return { status: UNKNOWN, value: undefined, rawValue: slot.value, issues: ["Faction marshal index cannot be represented safely."] };
    if (marshalIndex === -1) return { status: UNKNOWN, value: { assigned: false, reference: undefined }, rawValue: marshalIndex, sourcePath: path("factions", index, `slots[${snapshot.profileEvaluation.profile.slots.faction.marshal.value}]`), issues: ["Marshal is explicitly unassigned."] };
    const marshal = resolveIndexedReference(context, "troops", marshalIndex);
    if (marshal.status !== RESOLVED) return { status: INVALID_REFERENCE, value: undefined, rawValue: marshalIndex, issues: ["Marshal slot does not resolve in the troop namespace."] };
    const character = characters.getCharacter(marshalIndex);
    return { status: character.value ? CONDITIONAL : character.status, value: { assigned: true, reference: { namespace: "troops", index: marshalIndex, symbol: marshal.symbol ?? null }, displayName: character.value?.displayName ?? marshal.definition?.name ?? null, roleTags: character.value?.roleTags ?? [], factionMembership: character.value?.currentFaction ?? { status: UNKNOWN }, sourcePath: path("factions", index, `slots[${snapshot.profileEvaluation.profile.slots.faction.marshal.value}]`) }, issues: [] };
  }

  function getMembers(factionReference) {
    const kingdom = classifyFaction(factionReference);
    if (!kingdom.value) return { status: kingdom.status, value: undefined, issues: kingdom.issues };
    if (!kingdom.value.isKingdomFamily) return { status: UNSUPPORTED, value: undefined, issues: ["The selected faction is not in the Native kingdom family."] };
    const snapshot = getResolverSnapshot(context), factionIndex = kingdom.value.reference.index;
    const query = characters.query();
    if (!query.value) return { status: query.status, value: undefined, issues: query.issues };
    const candidates = [], otherNobles = [], unknown = [];
    for (const character of query.value) {
      const nobleRole = character.roleTags.some((tag) => ["lord-vassal", "lady", "claimant", "ruler"].includes(tag));
      if (!nobleRole && !character.roleTags.includes("companion")) continue;
      const current = character.currentFaction;
      const sameCandidate = current.value?.index === factionIndex;
      if (sameCandidate) {
        candidates.push({ character, membership: { status: CONDITIONAL, value: "candidate", sourcePath: `troops.${character.reference.index}.inventory.faction_id`, evidence: ["SAVE_VERIFIED", "INFERRED"], reason: "Stored save faction is a candidate; Native transition fixtures do not establish it as authoritative membership." }, roles: character.roleTags });
      } else if (nobleRole && current.status !== RESOLVED && current.status !== CONDITIONAL) {
        unknown.push({ character, membership: { status: UNKNOWN, value: undefined, reason: current.interpretation ?? "Current political membership is unresolved." }, roles: character.roleTags });
      } else if (nobleRole && character.staticIdentity.moduleFaction?.value?.index === factionIndex) {
        otherNobles.push({ character, membership: { status: CONDITIONAL, value: "original-member-candidate", sourcePath: character.staticIdentity.moduleFaction.sourcePath, reason: "Compiled static faction is starting identity, not current membership." }, roles: character.roleTags });
      }
    }
    const ruler = getRuler(factionIndex);
    const rulerIndex = ruler.value?.reference?.index;
    return { status: CONDITIONAL, value: {
      confirmed: [], candidates, otherNobles, unknown,
      ruler: ruler.value ? { ...ruler.value, membership: { status: CONDITIONAL, value: "ruler-link" } } : ruler,
      counts: { confirmedLords: 0, candidateLords: candidates.filter((item) => item.roles.includes("lord-vassal") || item.roles.includes("ruler")).length, candidateCharacters: candidates.length, otherNobleCharacters: otherNobles.length, unknownMembership: unknown.length },
      coverage: "Conditional: no membership transition pair fixture is available; an empty confirmed list is not proof that the kingdom has no members.",
      limitations: ["Stored faction, static faction, occupation, ruler and party/fief faction remain distinct signals.", "No member is promoted to confirmed membership from faction/occupation alone.", ...(rulerIndex === undefined ? ["No valid explicit faction leader was resolved."] : [])],
    }, issues: [] };
  }

  function getTerritories(factionReference) {
    const kingdom = classifyFaction(factionReference);
    if (!kingdom.value) return { status: kingdom.status, value: undefined, issues: kingdom.issues };
    if (!kingdom.value.isKingdomFamily) return { status: UNSUPPORTED, value: undefined, issues: ["The selected faction is not in the Native kingdom family."] };
    const snapshot = getResolverSnapshot(context), gate = profileGate(snapshot, ["table:factions", "table:parties"]);
    if (!gate.ok) return { status: gate.status, value: undefined, issues: [gate.reason] };
    const result = { towns: [], castles: [], villages: [], absent: [], conflicts: [], counts: { towns: 0, castles: 0, villages: 0, total: 0 } };
    const profile = snapshot.profileEvaluation.profile;
    const all = [];
    for (const kind of ["towns", "castles", "villages"]) {
      const range = symbolRange(context, "parties", profile.groups?.parties?.symbolRanges?.[kind]);
      if (!range) return { status: UNAVAILABLE, value: undefined, issues: [`Native '${kind}' symbol boundaries are missing from the selected module.`] };
      for (let index = range.start; index < range.end; index += 1) {
        const partyRef = resolveIndexedReference(context, "parties", index);
        if (partyRef.status === UNAVAILABLE) { result.absent.push({ index, symbol: snapshot.module.entities.parties[index]?.id ?? null, kind, reason: partyRef.reason }); continue; }
        if (partyRef.status !== RESOLVED) continue;
        const party = partyRef.value;
        const typeSlot = resolveSlotFromProfile(context, party, "party", "type", { capabilityId: "settlements.classification" });
        const type = typeSlot.status === RESOLVED ? safeInteger(typeSlot.value) : null;
        const dynamicKind = Object.entries(CENTER_TYPES).find(([, raw]) => raw === type)?.[0] ?? null;
        const staticKind = kind.slice(0, -1);
        if (dynamicKind !== staticKind) result.conflicts.push({ index, symbol: partyRef.symbol ?? null, staticKind, dynamicKind, status: "CONDITIONAL", reason: "Static module center group and dynamic save party type disagree; neither is silently preferred." });
        // Membership uses only the saved party faction as a territory association.
        // A static center with an unexpected dynamic type is retained as a conflict candidate, not silently recategorized.
        const factionIndex = safeInteger(party.faction_id);
        if (factionIndex !== kingdom.value.reference.index) continue;
        const ownerSlot = resolveSlotFromProfile(context, party, "party", "townLord", { capabilityId: "settlements.owner" });
        const ownerIndex = ownerSlot.status === RESOLVED ? safeInteger(ownerSlot.value) : null;
        let owner;
        if (ownerIndex === -1) owner = { status: UNKNOWN, value: undefined, rawValue: -1, reason: "Native stl_unassigned owner sentinel." };
        else if (ownerIndex === -2 || ownerIndex === -3) owner = { status: UNKNOWN, value: undefined, rawValue: ownerIndex, reason: "Native owner sentinel reserved for player interaction; not a troop reference." };
        else if (ownerIndex !== null) {
          const ownerRef = resolveIndexedReference(context, "troops", ownerIndex);
          owner = ownerRef.status === RESOLVED ? { status: CONDITIONAL, value: { index: ownerIndex, symbol: ownerRef.symbol ?? null, displayName: characters.getCharacter(ownerIndex).value?.displayName ?? ownerRef.definition?.name ?? null }, sourcePath: `parties.${index}.slots[${profile.slots.party.townLord.value}]` } : { status: INVALID_REFERENCE, value: undefined, rawValue: ownerIndex, reason: ownerRef.reason };
        } else owner = { status: ownerSlot.status, value: undefined, reason: ownerSlot.reason };
        let boundCenter = { status: UNSUPPORTED, value: undefined, reason: "Bound-center mapping applies to villages only." };
        if (staticKind === "village") {
          const boundSlot = resolveSlotFromProfile(context, party, "party", "villageBoundCenter", { capabilityId: "settlements.bound-center" });
          const boundIndex = boundSlot.status === RESOLVED ? safeInteger(boundSlot.value) : null;
          if (boundIndex === -1) boundCenter = { status: UNKNOWN, value: undefined, rawValue: -1, reason: "Village has no bound-center reference." };
          else if (boundIndex !== null) {
            const boundRef = resolveIndexedReference(context, "parties", boundIndex);
            boundCenter = boundRef.status === RESOLVED ? { status: CONDITIONAL, value: { index: boundIndex, symbol: boundRef.symbol ?? null, displayName: savedText(boundRef.value.name) ?? boundRef.definition?.name ?? null } } : { status: INVALID_REFERENCE, value: undefined, rawValue: boundIndex, reason: boundRef.reason };
          } else boundCenter = { status: boundSlot.status, value: undefined, reason: boundSlot.reason };
        }
        let ownerFactionComparison = { status: UNKNOWN, value: undefined, reason: "No resolvable troop owner candidate is available for comparison." };
        if (owner.value) {
          const ownerCharacter = characters.getCharacter(owner.value.index);
          const ownerCandidate = ownerCharacter.value?.currentFaction?.value;
          if (ownerCandidate) {
            const matches = ownerCandidate.index === factionIndex;
            ownerFactionComparison = { status: CONDITIONAL, value: matches ? "matches" : "differs", ownerFaction: ownerCandidate, territoryFaction: { index: factionIndex, symbol: kingdom.value.symbolicId }, reason: "Stored troop faction is a candidate; this comparison does not prove political membership." };
            if (!matches) result.conflicts.push({ index, symbol: partyRef.symbol ?? null, kind: staticKind, status: "CONDITIONAL", type: "owner-faction-candidate-mismatch", ownerIndex: owner.value.index, ownerFaction: ownerCandidate, territoryFaction: { index: factionIndex, symbol: kingdom.value.symbolicId }, reason: "Center faction and owner's stored troop faction candidate differ; neither is changed." });
          }
        }
        const territory = { reference: { namespace: "parties", index, symbol: partyRef.symbol ?? null }, displayName: savedText(party.name) ?? partyRef.definition?.name ?? null, staticKind, dynamicKind, typeStatus: dynamicKind === staticKind ? (gate.conditional ? CONDITIONAL : RESOLVED) : CONDITIONAL, faction: { status: gate.conditional ? CONDITIONAL : RESOLVED, value: { index: factionIndex, symbol: kingdom.value.symbolicId } }, owner, ownerFactionComparison, boundCenter, sourcePaths: { faction: `parties.${index}.faction_id`, owner: `parties.${index}.slots[${profile.slots.party.townLord.value}]` }, limitations: ["Territory faction/control and personal owner are distinct links; neither is rewritten or inferred from the other."] };
        result[`${staticKind}s`].push(territory);
        all.push(territory);
      }
    }
    for (const key of ["towns", "castles", "villages"]) result.counts[key] = result[key].length;
    result.counts.total = all.length;
    return { status: gate.conditional ? CONDITIONAL : RESOLVED, value: result, issues: [] };
  }

  function getRelationships(factionReference) {
    const kingdom = classifyFaction(factionReference);
    if (!kingdom.value) return { status: kingdom.status, value: undefined, issues: kingdom.issues };
    if (!kingdom.value.isKingdomFamily) return { status: UNSUPPORTED, value: undefined, issues: ["The selected faction is not in the Native kingdom family."] };
    const snapshot = getResolverSnapshot(context);
    const begin = findModuleIndex(snapshot.module, "factions", "fac_player_supporters_faction");
    // Native diplomacy_faction_get_diplomatic_status_with_faction offsets by kingdoms_begin.
    function timers(actor, target) {
      const offset = target - begin;
      const read = base => {
        if (begin < 0 || offset < 0 || offset >= 10) return null;
        const days = safeInteger(snapshot.game.factions[actor]?.slots?.[base + offset]);
        return days !== null && days >= 0 ? days : null;
      };
      return { truce: read(120), provocation: read(130) };
    }
    const others = listKingdoms().value ?? [];
    const values = others.filter((other) => other.reference.index !== kingdom.value.reference.index).map((other) => {
      const relation = relationships.getFactionRelation(kingdom.value.reference.index, other.reference.index);
      const a = kingdom.value.reference.index, b = other.reference.index;
      return { outgoing: timers(a,b), incoming: timers(b,a), target: other.reference, displayName: other.displayName, status: relation.status, relation: relation.value ? { sourceToTarget: relation.value.sourceToTarget, targetToSource: relation.value.targetToSource, symmetry: relation.value.symmetry, sourcePaths: relation.value.sourcePaths, compatibility: relation.value.compatibility, evidence: relation.value.evidence, interpretation: "Raw stored faction relation; not converted to engine scale or interpreted as war/peace." } : undefined, issues: relation.issues ?? [] };
    });
    return { status: CONDITIONAL, value: values, issues: [] };
  }

  function getRulerRelationship(characterReference) {
    const character = characters.getCharacter(characterReference);
    if (!character.value) return { status: character.status, value: undefined, issues: character.issues };
    const candidate = character.value.currentFaction;
    if (!candidate.value) return { status: CONDITIONAL, value: { character: character.value.reference, faction: candidate, ruler: undefined, relationship: undefined, interpretation: "No reliable current faction candidate; ruler relationship is unavailable." }, issues: [candidate.interpretation ?? candidate.reason ?? "Political membership is unresolved."] };
    const faction = classifyFaction(candidate.value.index);
    if (!faction.value?.isKingdomFamily) return { status: CONDITIONAL, value: { character: character.value.reference, faction: candidate, ruler: undefined, relationship: undefined, interpretation: "Stored faction is not a validated kingdom link." }, issues: ["No confirmed kingdom membership is available."] };
    const ruler = getRuler(candidate.value.index);
    if (!ruler.value) return { status: CONDITIONAL, value: { character: character.value.reference, faction: candidate, ruler, relationship: undefined }, issues: ruler.issues };
    const relation = relationships.getRulerRelation(character.value.reference.index);
    return { status: CONDITIONAL, value: { character: character.value.reference, faction, factionMembership: candidate, ruler: ruler.value, relationship: relation.value, interpretation: "Conditional candidate chain only; this is not a complete political loyalty score." }, issues: relation.issues ?? [] };
  }

  function getKingdom(factionReference) {
    const identity = classifyFaction(factionReference);
    if (!identity.value) return { status: identity.status, value: undefined, issues: identity.issues };
    if (!identity.value.isKingdomFamily) return { status: UNSUPPORTED, value: undefined, issues: ["The selected faction is not in the Native kingdom family."] };
    const ruler = getRuler(identity.value.reference.index), marshal = getMarshal(identity.value.reference.index);
    const members = getMembers(identity.value.reference.index), territories = getTerritories(identity.value.reference.index), relations = getRelationships(identity.value.reference.index);
    return { status: CONDITIONAL, value: { identity: identity.value, state: identity.value.state, ruler, marshal, membership: members.value, territories: territories.value, relationships: relations.value, compatibility: identity.value.compatibility, limitations: [...identity.value.limitations, ...(members.value?.limitations ?? [])] }, issues: [...(ruler.issues ?? []), ...(marshal.issues ?? []), ...(members.issues ?? []), ...(territories.issues ?? []), ...(relations.issues ?? [])] };
  }

  function getPlayerPoliticalStatus() {
    const snapshot = getResolverSnapshot(context);
    const gate = profileGate(snapshot, ["table:factions", "table:troops"]);
    if (!gate.ok) return { status: gate.status, value: undefined, issues: [gate.reason] };
    const identity = players.getIdentity();
    if (!identity.value) return { status: identity.status, value: undefined, issues: identity.issues };
    const political = players.getPoliticalStatus().value;
    const rawKingdom = safeInteger(political?.playersKingdom?.value);
    const storedFaction = political?.storedTroopFaction;
    const playerKingdom = rawKingdom === null ? { status: UNKNOWN, value: undefined, reason: "players_kingdom is unavailable or not a safe integer." }
      : rawKingdom === 0 ? { status: UNKNOWN, value: undefined, rawValue: 0, reason: "Native value 0 is not sufficient evidence of independent status." }
        : (() => {
          const faction = classifyFaction(rawKingdom);
          if (!faction.value) return { status: faction.status, value: undefined, rawValue: rawKingdom, reason: faction.issues?.[0] };
          const leader = getRuler(rawKingdom);
          const playerIsLeader = leader.value?.reference?.index === identity.value.troopIndex;
          const state = faction.value.state.value;
          const value = playerIsLeader ? (state === "active" ? "ruler-candidate" : "rebellion-related-candidate")
            : state === "active" ? "vassal-candidate" : "unknown";
          return { status: CONDITIONAL, value, faction: faction.value.reference, factionState: faction.value.state, ruler: leader.value, reason: "Stored players_kingdom and faction leader are candidate signals; transition fixture coverage is incomplete." };
        })();
    return { status: CONDITIONAL, value: {
      player: identity.value,
      status: playerKingdom.value === "ruler-candidate" ? "RULER_CANDIDATE" : playerKingdom.value === "vassal-candidate" ? "VASSAL_CANDIDATE" : playerKingdom.value === "rebellion-related-candidate" ? "REBELLION_RELATED_CANDIDATE" : "UNKNOWN",
      playersKingdom: playerKingdom,
      storedTroopFaction: storedFaction,
      playerFaction: political?.playerFaction,
      supportersFaction: political?.supportersFaction,
      territoryEvidence: "Territory ownership/faction links are supporting evidence only and are not used to assert player membership.",
      limitations: ["A zero players_kingdom value does not prove independence.", "Player faction and supporters faction are distinct identities.", "No transition save pairs currently validate vassal, ruler, or rebellion status."],
    }, issues: [] };
  }

  return Object.freeze({ classifyFaction, listFactions, listKingdoms, getKingdom, getRuler, getMarshal, getMembers, getTerritories, getRelationships, getRulerRelationship, getPlayerPoliticalStatus });
}
