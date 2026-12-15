import { allowsIndependentFields } from "../profiles/capabilities.js";
import { RESOLUTION_STATUS, getResolverSnapshot, resolveIndexedReference, resolveSlotFromProfile, resolveSymbolicReference, unwrapStoredValue } from "./references.js";
import { createPlayerResolver } from "./player.js";

const { RESOLVED, CONDITIONAL, UNAVAILABLE, INVALID_REFERENCE, UNKNOWN } = RESOLUTION_STATUS;
const RANGE_TAGS = Object.freeze({
  "$trp_npcs": ["companion"],
  "$trp_kingdom_lords": ["lord-candidate"],
  "$trp_kingdom_heroes_including_player": ["hero-candidate"],
  "$trp_kingdom_pretenders": ["claimant-candidate"],
  "$trp_kingdom_ladies": ["lady-candidate"],
  "$trp_village_elders": ["village-elder-candidate"],
  "$trp_town_merchants": ["merchant-candidate"],
  "$trp_town_horse_merchants": ["merchant-candidate"],
  "$trp_town_mayors": ["guild-master-candidate"],
});
const SYSTEM_GROUPS = Object.freeze(["$trp_chests", "$trp_temp_arrays", "$trp_multiplayer_ai", "$trp_multiplayer", "$trp_quick_battle_troops", "$trp_startup_merchants"]);
const soldierBoundsCache = new WeakMap();
const OCCUPATIONS = Object.freeze({ 0: "inactive", 2: "kingdom-hero", 5: "player-companion", 6: "kingdom-lady", 7: "kingdom-seneschal", 8: "robber-knight", 9: "inactive-pretender", 11: "retired" });
const own = (object, key) => object && Object.hasOwn(object, key);
const n = (value) => { const raw = unwrapStoredValue(value); return typeof raw === "bigint" ? (raw >= BigInt(Number.MIN_SAFE_INTEGER) && raw <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(raw) : null) : raw; };
const sourceStatus = (snapshot, status = RESOLVED) => status === RESOLVED && snapshot.profileEvaluation?.compatibility?.state !== "MATCHED_REFERENCE" ? CONDITIONAL : status;
function profileReady(snapshot) {
  const evaluation = snapshot?.profileEvaluation;
  if (!evaluation || evaluation.profile?.id !== "native") return { ok: false, reason: "Native profile evaluation is unavailable." };
  if (!allowsIndependentFields(evaluation.compatibility)) return { ok: false, reason: `Native semantics are disabled for ${evaluation.compatibility.state} profile compatibility.` };
  for (const dependency of ["table:troops", "table:factions", "table:parties"]) {
    if (!evaluation.compatibility?.matchedDependencies?.includes(dependency)) return { ok: false, reason: `Required profile evidence '${dependency}' did not match.` };
  }
  if (!evaluation.capabilities?.get("characters.classification")?.enabled) return { ok: false, reason: evaluation.capabilities?.get("characters.classification")?.reason ?? "Character classification capability is unavailable." };
  return { ok: true, conditional: evaluation.compatibility.state !== "MATCHED_REFERENCE" };
}
function idRange(profile, id, index) {
  const range = profile?.groups?.troops?.ranges?.[id];
  return Array.isArray(range) && Number.isSafeInteger(index) && index >= range[0] && index <= range[1];
}
function isNativeSoldierDefinition(module, profile, index) {
  const range = profile?.groups?.troops?.symbolRanges?.["$trp_soldiers"];
  if (!range || !Array.isArray(module?.entities?.troops)) return false;
  let bounds = soldierBoundsCache.get(module);
  if (!bounds) {
    const rows = module.entities.troops;
    bounds = { start: rows.find((row) => row.id === range.start)?.index, end: rows.find((row) => row.id === range.endExclusive)?.index };
    soldierBoundsCache.set(module, bounds);
  }
  return Number.isSafeInteger(bounds.start) && Number.isSafeInteger(bounds.end) && index >= bounds.start && index < bounds.end;
}

export function createCharacterResolver(context) {
  function getCharacter(troopReference) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return { status: UNAVAILABLE, value: undefined, issues: ["Resolver context is unavailable or replaced."] };
    const gate = profileReady(snapshot);
    if (!gate.ok) return { status: UNAVAILABLE, value: undefined, issues: [gate.reason] };
    if (typeof troopReference === "object" && troopReference?.namespace && troopReference.namespace !== "troops") return { status: INVALID_REFERENCE, value: undefined, issues: [`Reference namespace '${troopReference.namespace}' is not troops.`] };
    const reference = typeof troopReference === "string" ? resolveSymbolicReference(context, "troops", troopReference)
      : resolveIndexedReference(context, "troops", typeof troopReference === "object" && troopReference !== null ? troopReference.index : troopReference);
    if (reference.status !== RESOLVED) return { status: reference.status, value: undefined, issues: [reference.reason] };
    const troopIndex = reference.index;
    const { value: troop, definition, symbol } = reference;
    if (!troop || typeof troop !== "object") return { status: UNAVAILABLE, value: undefined, issues: ["Troop record is unavailable."] };

    const profile = snapshot.profileEvaluation.profile;
    const tags = [];
    const staticIdentity = [];
    for (const [rangeId, roleTags] of Object.entries(RANGE_TAGS)) if (idRange(profile, rangeId, troopIndex)) {
      staticIdentity.push(rangeId);
      tags.push(...roleTags);
    }
    for (const group of SYSTEM_GROUPS) if (idRange(profile, group, troopIndex)) { staticIdentity.push(group); tags.push("system-troop"); }
    if (isNativeSoldierDefinition(snapshot.module, profile, troopIndex)) { staticIdentity.push("$trp_soldiers"); tags.push("regular-soldier"); }
    const player = createPlayerResolver(context).getIdentity();
    if (player.value?.troopIndex === troopIndex) { tags.push("player"); staticIdentity.push("trp_player"); }

    const moduleFlags = n(definition?.flags), savedFlags = n(troop.flags);
    const rawFlags = Number.isSafeInteger(moduleFlags) ? moduleFlags : savedFlags;
    const hero = Number.isSafeInteger(rawFlags) ? (BigInt(rawFlags) & 16n) !== 0n : null;
    const savedHero = Number.isSafeInteger(savedFlags) ? (BigInt(savedFlags) & 16n) !== 0n : null;
    if (Number.isSafeInteger(rawFlags) && (BigInt(rawFlags) & 4096n) !== 0n) tags.push("merchant");
    const occupationSlot = resolveSlotFromProfile(context, troop, "troop", "occupation", { capabilityId: "relationships.character-pair" });
    const occupationValue = occupationSlot.status === RESOLVED ? n(occupationSlot.value) : null;
    const occupation = occupationValue === null ? { status: occupationSlot.status, value: undefined } : { status: gate.conditional ? CONDITIONAL : RESOLVED, value: OCCUPATIONS[occupationValue] ?? "unknown", rawValue: occupationValue };
    if (occupationValue === 2 && player.value?.troopIndex !== troopIndex) tags.push("lord-vassal");
    if (occupationValue === 5) tags.push("companion");
    if (occupationValue === 6) tags.push("lady");
    if (occupationValue === 9) tags.push("claimant");
    if (hero === true && !tags.some((tag) => ["player", "companion", "lord-vassal", "lady", "claimant", "village-elder-candidate", "merchant", "guild-master-candidate"].includes(tag))) tags.push("other-npc");
    if (tags.length === 0) tags.push("unclassified");

    const currentFactionRaw = n(troop.inventory?.faction_id);
    let currentFaction = { status: UNAVAILABLE, value: undefined, interpretation: "Candidate only; a stored faction reference does not prove political membership." };
    if (Number.isSafeInteger(currentFactionRaw)) {
      const faction = resolveIndexedReference(context, "factions", currentFactionRaw);
      currentFaction = faction.status === RESOLVED
        ? { status: CONDITIONAL, value: { index: currentFactionRaw, symbol: faction.symbol, displayName: faction.definition?.name ?? null }, interpretation: "Stored faction candidate; active political membership is not established." }
        : { status: INVALID_REFERENCE, value: undefined, rawValue: currentFactionRaw, reason: faction.reason, interpretation: "Invalid stored faction reference." };
    }
    const originalFactionSlot = resolveSlotFromProfile(context, troop, "troop", "originalFaction", { capabilityId: "relationships.character-pair" });
    const originalFactionIndex = originalFactionSlot.status === RESOLVED ? n(originalFactionSlot.value) : null;
    const originalFaction = originalFactionIndex === -1 ? { status: UNKNOWN, value: undefined, reason: "Native unassigned faction sentinel." }
      : Number.isSafeInteger(originalFactionIndex) ? (() => {
        const ref = resolveIndexedReference(context, "factions", originalFactionIndex);
        if (ref.status !== RESOLVED) return { status: INVALID_REFERENCE, value: undefined, rawValue: originalFactionIndex, reason: ref.reason };
        if (ref.symbol === "fac_no_faction") return { status: UNKNOWN, value: undefined, rawValue: originalFactionIndex, reason: "Native no-faction identity is not treated as an original allegiance." };
        return { status: gate.conditional ? CONDITIONAL : RESOLVED, value: { index: originalFactionIndex, symbol: ref.symbol ?? null } };
      })() : { status: originalFactionSlot.status, value: undefined };
    const staticFactionIndex = definition?.staticFactionIndex;
    const staticFactionRef = Number.isSafeInteger(staticFactionIndex)
      ? resolveIndexedReference(context, "factions", staticFactionIndex)
      : null;
    const staticFaction = staticFactionRef?.status === RESOLVED
      ? { status: gate.conditional ? CONDITIONAL : RESOLVED, value: { index: staticFactionIndex, symbol: staticFactionRef.symbol ?? null, displayName: staticFactionRef.definition?.name ?? null }, sourcePath: `module.entities.troops.${troopIndex}.staticFactionIndex`, sourceType: "compiled-module", interpretation: "Static module starting faction; not current save political membership." }
      : { status: staticFactionIndex === null || staticFactionIndex === undefined ? UNKNOWN : INVALID_REFERENCE, value: undefined, rawValue: staticFactionIndex, reason: staticFactionIndex == null ? "Compiled module troop row does not expose a static faction index." : staticFactionRef?.reason ?? "Static module faction reference is invalid." };
    const ledPartySlot = resolveSlotFromProfile(context, troop, "troop", "leadedParty", { capabilityId: "relationships.character-pair" });
    const ledPartyRaw = ledPartySlot.status === RESOLVED ? n(ledPartySlot.value) : null;
    let ledParty = { status: ledPartySlot.status, value: undefined };
    if (ledPartyRaw === -1) ledParty = { status: UNKNOWN, value: undefined, reason: "Native no-party sentinel." };
    else if (Number.isSafeInteger(ledPartyRaw) && ledPartyRaw >= 0) {
      const parties = snapshot.game.parties?.items ?? [];
      const index = savedPartyIndex(parties, ledPartyRaw);
      const record = parties[index];
      ledParty = record
        ? { status: gate.conditional ? CONDITIONAL : RESOLVED, value: {
          index, id: ledPartyRaw, name: record.name?.value,
          symbolicId: snapshot.module.entities.parties?.[ledPartyRaw]?.id ?? record.party_id?.value ?? null,
        } }
        : { status: INVALID_REFERENCE, value: undefined, reason: "No unique active party has the referenced ID." };
    }
    const reputationSlot = resolveSlotFromProfile(context, troop, "troop", "lordReputationType", { capabilityId: "relationships.character-pair" });
    const reputationRaw = reputationSlot.status === RESOLVED ? n(reputationSlot.value) : undefined;
    const reputationDefinition = Number.isSafeInteger(reputationRaw)
      ? Object.entries(profile.enums.lordReputation ?? {}).find(([, entry]) => entry.value === reputationRaw)
      : null;
    const faction = currentFaction.value?.symbol === "fac_no_faction" ? null : currentFaction.value;
    const isRuler = faction && (() => {
      const savedFaction = snapshot.game.factions?.[faction.index];
      const state = resolveSlotFromProfile(context, savedFaction, "faction", "state", { capabilityId: "kingdoms.state" });
      const leader = resolveSlotFromProfile(context, savedFaction, "faction", "leader", { capabilityId: "kingdoms.leader" });
      return state.status === RESOLVED && n(state.value) === 0 && leader.status === RESOLVED && n(leader.value) === troopIndex;
    })();
    if (isRuler === true) tags.push("ruler");
    else if (isRuler === null || isRuler === undefined) { /* ruler role remains unresolved */ }

    const uniqueTags = [...new Set(tags)];
    return {
      status: sourceStatus(snapshot),
      value: {
        reference: { namespace: "troops", index: troopIndex, symbol: symbol ?? null },
        symbolicId: symbol ?? null,
        displayName: player.value?.troopIndex === troopIndex ? player.value.displayName : troop.renamed?.value === true && typeof unwrapStoredValue(troop.name) === "string" ? unwrapStoredValue(troop.name) : definition?.name ?? null,
        staticIdentity: { groups: staticIdentity, moduleFaction: staticFaction },
        currentOccupation: occupation,
        hero: { status: hero === null ? UNKNOWN : gate.conditional ? CONDITIONAL : RESOLVED, value: hero, moduleDefinitionValue: hero, saveFlagValue: savedHero, flagsDisagree: savedHero !== null && hero !== null && savedHero !== hero },
        currentFaction,
        originalFaction,
        roleTags: uniqueTags,
        reputation: reputationDefinition ? { status: gate.conditional ? CONDITIONAL : RESOLVED, value: { symbol: reputationDefinition[0], raw: reputationRaw } } : { status: reputationSlot.status === RESOLVED ? UNKNOWN : reputationSlot.status, value: undefined, raw: reputationRaw },
        ledParty,
        family: readFamily(context, troopIndex, troop, gate.conditional),
        compatibility: snapshot.profileEvaluation.compatibility.state,
        evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", ...(snapshot.profileEvaluation.compatibility.matchedDependencies.includes("table:troops") ? ["SAVE_VERIFIED"] : [])],
        limitations: ["Role tags may overlap and distinguish static group identity from current occupation.", "Stored faction is a candidate, not proof of live membership.", ...(gate.conditional ? snapshot.profileEvaluation.compatibility.warnings : [])],
      }, issues: savedHero !== null && hero !== null && savedHero !== hero ? ["Compiled troop hero flag and serialized troop hero flag differ; module identity and save flag are reported separately."] : [],
    };
  }

  function readFamily(ctx, index, troop, conditional) {
    const profile = getResolverSnapshot(ctx)?.profileEvaluation?.profile;
    const links = {};
    for (const key of ["spouse", "betrothed"]) {
      const slot = resolveSlotFromProfile(ctx, troop, "troop", key, { capabilityId: "relationships.character-pair" });
      if (slot.status !== RESOLVED) { links[key] = { status: slot.status, value: undefined, sourcePath: `troops.${index}.slots[${profile?.slots?.troop?.[key]?.value ?? "?"}]` }; continue; }
      const raw = n(slot.value);
      if (raw === -1) { links[key] = { status: UNKNOWN, value: undefined, rawValue: raw, reciprocal: "NOT_CHECKED" }; continue; }
      const target = resolveIndexedReference(ctx, "troops", raw);
      if (target.status !== RESOLVED) { links[key] = { status: INVALID_REFERENCE, value: undefined, rawValue: raw, reason: target.reason }; continue; }
      const reverse = resolveSlotFromProfile(ctx, target.value, "troop", key, { capabilityId: "relationships.character-pair" });
      const reciprocal = reverse.status !== RESOLVED ? "UNKNOWN" : n(reverse.value) === index ? "MATCHED" : "MISMATCHED";
      links[key] = { status: conditional ? CONDITIONAL : RESOLVED, value: { index: raw, symbol: target.symbol ?? null }, sourcePath: `troops.${index}.slots[${profile.slots.troop[key].value}]`, reciprocal };
    }
    for (const key of ["parent", "child", "sibling"]) links[key] = { status: UNKNOWN, value: undefined, reason: "No verified Native save mapping was established." };
    return links;
  }

  function query(filters = {}) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return { status: UNAVAILABLE, value: undefined, issues: ["Resolver context is unavailable or replaced."] };
    const gate = profileReady(snapshot);
    if (!gate.ok) return { status: UNAVAILABLE, value: [], issues: [gate.reason] };
    const rows = snapshot.game.troops;
    if (!Array.isArray(rows)) return { status: UNAVAILABLE, value: [], issues: ["Troop save collection is unavailable."] };
    const matches = [];
    for (let index = 0; index < rows.length; index += 1) {
      const result = getCharacter(index);
      const character = result.value;
      if (!character) continue;
      if (filters.role && !character.roleTags.includes(filters.role)) continue;
      if (filters.staticIdentity && !character.staticIdentity.groups.includes(filters.staticIdentity)) continue;
      if (filters.occupation && character.currentOccupation.value !== filters.occupation) continue;
      if (filters.hero !== undefined && character.hero.value !== filters.hero) continue;
      if (filters.factionIndex !== undefined && character.currentFaction.value?.index !== filters.factionIndex) continue;
      if (filters.symbol && character.symbolicId !== filters.symbol) continue;
      if (filters.name && !character.displayName?.toLocaleLowerCase().includes(String(filters.name).toLocaleLowerCase())) continue;
      if (filters.status && result.status !== filters.status) continue;
      matches.push(character);
    }
    return { status: sourceStatus(snapshot), value: matches, issues: [] };
  }

  return Object.freeze({ getCharacter, query });
}

// Dynamic parties can be serialized in a different order from their game IDs.
export function savedPartyIndex(parties, id) {
  let match = -1;
  for (let i = 0; i < parties.length; i++) {
    if (!parties[i]?.present || parties[i].id !== id) continue;
    if (match !== -1) return -1;
    match = i;
  }
  return match;
}
