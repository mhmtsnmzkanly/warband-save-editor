import { allowsIndependentFields } from "../profiles/capabilities.js";
import { gameEnums } from "../../enums.js";
import { RESOLUTION_STATUS, findModuleIndex, getResolverSnapshot, resolveGlobalVariable, resolveIndexedReference, resolveSlotFromProfile, resolveSymbolicReference, unwrapStoredValue } from "./references.js";

const { RESOLVED, CONDITIONAL, UNAVAILABLE, INVALID_REFERENCE, UNKNOWN } = RESOLUTION_STATUS;
const asText = (value) => typeof unwrapStoredValue(value) === "string" ? unwrapStoredValue(value) : null;
function capability(snapshot, id) { return snapshot?.profileEvaluation?.capabilities?.get(id) ?? null; }
function nativeIdentityReady(snapshot) {
  if (!snapshot || snapshot.profileEvaluation?.profile?.id !== "native") return { ok: false, reason: "A Native profile evaluation is required to label a record as the player." };
  const evaluation = snapshot.profileEvaluation;
  const mismatchEvidence = evaluation.compatibility?.mismatched ?? [];
  const identityLinkMismatch = evaluation.compatibility?.state === "MISMATCH"
    && mismatchEvidence.some((item) => item.kind === "save-structure" && item.path === "player/main-party")
    && mismatchEvidence.every((item) => (item.kind === "save-structure" && item.path === "player/main-party") || ["module-name", "wmmx"].includes(item.kind));
  if (!allowsIndependentFields(evaluation.compatibility) && !identityLinkMismatch) return { ok: false, reason: `Native profile compatibility is ${evaluation.compatibility.state}; Native player identity is disabled.` };
  for (const dependency of ["table:troops", "table:parties", "symbol:troops:trp_player", "symbol:parties:p_main_party", "structure:troops"]) {
    if (!evaluation.compatibility?.matchedDependencies?.includes(dependency)) return { ok: false, reason: `Required identity evidence '${dependency}' did not match.` };
  }
  if (!identityLinkMismatch && !capability(snapshot, "player.identity")?.enabled) return { ok: false, reason: "The Native player.identity capability is disabled." };
  return { ok: true, conditional: evaluation.compatibility.state !== "MATCHED_REFERENCE" };
}
function overallStatus(snapshot, base = RESOLVED) {
  return base === RESOLVED && snapshot?.profileEvaluation?.compatibility?.state !== "MATCHED_REFERENCE" ? CONDITIONAL : base;
}
function fieldResult(snapshot, id, value, sourcePath, sourceType = "save", extra = {}) {
  const cap = capability(snapshot, id);
  if (value === undefined || value === null) return { status: UNAVAILABLE, value: undefined, sourcePath, sourceType, capabilityStatus: cap?.status ?? "UNKNOWN", evidence: cap?.evidence ?? [], limitations: ["The serialized value is unavailable; it was not replaced with a default."], ...extra };
  const valid = typeof value !== "number" || Number.isFinite(value);
  if (!valid) return { status: UNKNOWN, value, sourcePath, sourceType, capabilityStatus: cap?.status ?? "UNKNOWN", evidence: cap?.evidence ?? [], limitations: ["The stored value is not a finite number."], ...extra };
  return { status: cap?.enabled ? overallStatus(snapshot, cap.status === "CONDITIONALLY_READABLE" ? CONDITIONAL : RESOLVED) : UNAVAILABLE,
    value: cap?.enabled ? value : undefined, sourcePath, sourceType, capabilityStatus: cap?.status ?? "UNKNOWN", evidence: cap?.evidence ?? [],
    limitations: cap?.enabled ? [cap.note, ...(snapshot.profileEvaluation.compatibility.state !== "MATCHED_REFERENCE" ? ["Profile match is partial; source identity is not fully confirmed."] : [])].filter(Boolean)
      : [cap?.reason ?? "The required profile capability is unavailable."], ...extra };
}
function sourceCandidates(snapshot, troop, party) {
  const troopName = troop?.renamed?.value === true ? asText(troop.name) : null;
  const partyName = asText(party?.name);
  const headerName = asText(snapshot.game.header?.player_name);
  const staticName = snapshot.module.entities?.troops?.[findModuleIndex(snapshot.module, "troops", "trp_player")]?.name ?? null;
  const candidates = [
    { source: "troop.name", value: troopName, precedence: 1 },
    { source: "parties.items[p_main_party].name", value: partyName, precedence: 2 },
    { source: "header.player_name", value: headerName, precedence: 3 },
    { source: "module.entities.troops[trp_player].name", value: staticName, precedence: 4 },
  ].filter(({ value }) => typeof value === "string" && value.length > 0);
  return { chosen: candidates[0] ?? null, candidates };
}

export function createPlayerResolver(context) {
  function getIdentity() {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return { status: UNAVAILABLE, value: undefined, issues: ["Resolver context is unavailable or was replaced by another save."] };
    const gate = nativeIdentityReady(snapshot);
    if (!gate.ok) return { status: UNAVAILABLE, value: undefined, compatibility: snapshot.profileEvaluation?.compatibility?.state ?? "UNKNOWN", issues: [gate.reason] };
    const troopRef = resolveSymbolicReference(context, "troops", "trp_player");
    const partyRef = resolveSymbolicReference(context, "parties", "p_main_party");
    if (troopRef.status !== RESOLVED) return { status: troopRef.status, value: undefined, issues: [troopRef.reason] };
    if (partyRef.status !== RESOLVED) return { status: partyRef.status, value: undefined, issues: [partyRef.reason] };
    const playerInParty = partyRef.value.stacks?.some((stack) => unwrapStoredValue(stack.troop_id) === troopRef.index);
    if (!playerInParty) return { status: INVALID_REFERENCE, value: undefined, issues: ["The save's p_main_party record does not contain the module-resolved trp_player troop."] };
    const name = sourceCandidates(snapshot, troopRef.value, partyRef.value);
    const names = new Set(name.candidates.map(({ value }) => value));
    const issues = names.size > 1 ? ["Troop override, main-party and header names disagree; the selected display name follows the documented source priority."] : [];
    return {
      status: overallStatus(snapshot),
      value: {
        troopIndex: troopRef.index, symbolicId: "trp_player", displayName: name.chosen?.value ?? null,
        party: { index: partyRef.index, symbolicId: "p_main_party" },
      },
      sources: {
        displayName: name.candidates.map(({ source, value, precedence }) => ({ source, value, precedence })),
        troopIndex: { source: "module.entities.troops[id=trp_player] → game.troops[index]", index: troopRef.index },
        partyIndex: { source: "module.entities.parties[id=p_main_party] → game.parties.items[index]", index: partyRef.index },
        stackCheck: { source: `game.parties.items.${partyRef.index}.stacks`, troopIndex: troopRef.index, matched: true },
      },
      compatibility: snapshot.profileEvaluation.compatibility.state,
      evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"],
      limitations: gate.conditional ? [...snapshot.profileEvaluation.compatibility.warnings] : [],
      issues,
    };
  }

  function getAttributes() {
    const identity = getIdentity(); if (!identity.value) return { status: identity.status, value: undefined, issues: identity.issues };
    const snapshot = getResolverSnapshot(context), index = identity.value.troopIndex, troop = snapshot.game.troops[index];
    const value = Object.create(null);
    for (const key of ["strength", "agility", "intelligence", "charisma"]) value[key] = fieldResult(snapshot, "player.attributes", unwrapStoredValue(troop.attributes?.[key]), `troops.${index}.attributes.${key}`);
    return { status: overallStatus(snapshot), value, issues: [] };
  }

  function getSkills() { return getPackedList("skills", "player.skills"); }
  function getProficiencies() { return getPackedList("proficiencies", "player.proficiencies"); }
  function getPackedList(field, capabilityId) {
    const identity = getIdentity(); if (!identity.value) return { status: identity.status, value: undefined, issues: identity.issues };
    const snapshot = getResolverSnapshot(context), index = identity.value.troopIndex, packed = snapshot.game.troops[index]?.[field];
    if (!packed || typeof packed !== "object") return { status: UNAVAILABLE, value: undefined, issues: [`Player ${field} data is unavailable.`] };
    const nativeDefinitions = snapshot.profileEvaluation.profile?.[field] ?? [];
    const entries = Object.entries(packed).map(([key, raw], indexWithinRecord) => {
      const definition = nativeDefinitions[indexWithinRecord]?.field === key ? nativeDefinitions[indexWithinRecord] : null;
      const reserved = definition?.reserved ?? (key.startsWith("reserved_") || key.startsWith("_"));
      const label = key.replace(/^reserved_/, "reserved ").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
      return {
        id: definition?.id ?? null,
        field: key, displayName: label, value: unwrapStoredValue(raw), reserved, profileIndex: definition?.index ?? null,
        ...fieldResult(snapshot, capabilityId, unwrapStoredValue(raw), `troops.${index}.${field}.${key}`),
      };
    });
    return { status: overallStatus(snapshot), value: entries, sourcePath: `troops.${index}.${field}`, issues: [] };
  }

  function getReputation() {
    const identity = getIdentity(); if (!identity.value) return { status: identity.status, value: undefined, issues: identity.issues };
    const snapshot = getResolverSnapshot(context), index = identity.value.troopIndex, troop = snapshot.game.troops[index];
    const renown = resolveSlotFromProfile(context, troop, "troop", "renown", { capabilityId: "player.renown" });
    const honor = resolveGlobalVariable(context, "player_honor");
    const rightToRule = resolveGlobalVariable(context, "player_right_to_rule");
    const wrap = (id, result, path) => fieldResult(snapshot, id, result.status === RESOLVED ? result.value : undefined, path, result.status === RESOLVED ? "save" : "save", { resolutionStatus: result.status, resolutionReason: result.reason });
    return { status: overallStatus(snapshot), value: {
      renown: wrap("player.renown", renown, `troops.${index}.slots[${snapshot.profileEvaluation.profile.slots.troop.renown.value}]`),
      honor: wrap("player.honor", honor, `global_variables[${honor.index ?? "?"}]`),
      rightToRule: wrap("player.right-to-rule", rightToRule, `global_variables[${rightToRule.index ?? "?"}]`),
    }, issues: [] };
  }

  function getPoliticalStatus() {
    const identity = getIdentity(); if (!identity.value) return { status: identity.status, value: undefined, issues: identity.issues };
    const snapshot = getResolverSnapshot(context), index = identity.value.troopIndex, troop = snapshot.game.troops[index];
    const factionIndex = unwrapStoredValue(troop.inventory?.faction_id);
    const faction = Number.isSafeInteger(factionIndex) ? resolveIndexedReference(context, "factions", factionIndex) : { status: INVALID_REFERENCE, reason: "Stored troop faction index is unavailable or invalid." };
    const kingdom = resolveGlobalVariable(context, "players_kingdom");
    const playerFaction = resolveSymbolicReference(context, "factions", "fac_player_faction", { saveRequired: false });
    const supporters = resolveSymbolicReference(context, "factions", "fac_player_supporters_faction", { saveRequired: false });
    const val = (result, namespace = null) => result.status === RESOLVED ? { index: result.index ?? result.value?.index ?? result.value, symbol: namespace ? result.symbol ?? snapshot.module.entities?.[namespace]?.[result.index]?.id ?? null : result.symbol ?? null } : undefined;
    return { status: overallStatus(snapshot), value: {
      storedTroopFaction: { status: faction.status, value: val(faction, "factions"), sourcePath: `troops.${index}.inventory.faction_id`, interpretation: "Stored faction reference; not asserted to be current kingdom membership." },
      playersKingdom: { status: kingdom.status === RESOLVED ? CONDITIONAL : kingdom.status, value: kingdom.status === RESOLVED ? kingdom.value : undefined, sourcePath: `global_variables[${kingdom.index ?? "?"}]`, interpretation: "Stored global value only; zero is not interpreted as independent ruler." },
      playerFaction: { status: playerFaction.status, value: playerFaction.status === RESOLVED ? val(playerFaction, "factions") : undefined },
      supportersFaction: { status: supporters.status, value: supporters.status === RESOLVED ? val(supporters, "factions") : undefined },
    }, issues: [] };
  }

  function getCharacter() {
    const identity = getIdentity(); if (!identity.value) return { status: identity.status, value: undefined, issues: identity.issues };
    const snapshot = getResolverSnapshot(context), index = identity.value.troopIndex, troop = snapshot.game.troops[index];
    const headerLevel = unwrapStoredValue(snapshot.game.header?.player_level);
    const level = troop.level;
    const scalar = (id, raw, path) => fieldResult(snapshot, id, unwrapStoredValue(raw), path);
    const headerLevelField = fieldResult(snapshot, "player.level", headerLevel, "header.player_level", "save", { label: "Header level (independent stored field)" });
    const troopLevelField = fieldResult(snapshot, "player.level", level, `troops.${index}.level`, "save", { label: "Troop level" });
    const levelsDiffer = headerLevel !== undefined && level !== undefined && headerLevel !== level;
    return {
      status: overallStatus(snapshot),
      value: {
        identity: identity.value,
        gold: scalar("player.gold", troop.inventory?.gold, `troops.${index}.inventory.gold`),
        attributes: getAttributes().value,
        points: {
          attribute: scalar("player.attribute-points", troop.attribute_points, `troops.${index}.attribute_points`),
          skill: scalar("player.skill-points", troop.skill_points, `troops.${index}.skill_points`),
          proficiency: scalar("player.proficiency-points", troop.proficiency_points, `troops.${index}.proficiency_points`),
        },
        development: {
          troopLevel: troopLevelField, headerLevel: headerLevelField,
          experience: scalar("player.experience", troop.inventory?.experience, `troops.${index}.inventory.experience`),
          skills: getSkills().value, proficiencies: getProficiencies().value,
          storedHealth: scalar("player.health", troop.inventory?.health, `troops.${index}.inventory.health`),
        },
        reputation: getReputation().value,
        political: getPoliticalStatus().value,
      },
      issues: [...identity.issues, ...(levelsDiffer ? ["Header player level and troop level differ; both serialized values are preserved separately."] : [])],
      compatibility: snapshot.profileEvaluation.compatibility.state,
    };
  }

  return Object.freeze({ getIdentity, getCharacter, getAttributes, getSkills, getProficiencies, getReputation, getPoliticalStatus });
}
