import { createKingdomResolver } from "./kingdoms.js";
import { getResolverSnapshot } from "./references.js";

const UNAVAILABLE = "UNAVAILABLE";

// Settlement ownership is exposed only where the existing Native territory resolver
// has established a present center and its owner link. This intentionally does not
// infer garrison, prisoner, prosperity, or gameplay transfer semantics.
export function createSettlementResolver(context) {
  const kingdoms = createKingdomResolver(context);

  function listSettlements({ kind, ownerIndex, factionIndex } = {}) {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return { status: UNAVAILABLE, value: [], issues: ["Resolver context is unavailable or was replaced by another save."] };
    const kingdomRows = kingdoms.listKingdoms();
    if (!kingdomRows.value) return { status: kingdomRows.status, value: [], issues: kingdomRows.issues };
    const settlements = new Map(), absent = [], conflicts = [];
    for (const kingdom of kingdomRows.value) {
      const resolved = kingdoms.getTerritories(kingdom.reference.index);
      if (!resolved.value) continue;
      absent.push(...resolved.value.absent);
      conflicts.push(...resolved.value.conflicts);
      for (const type of ["towns", "castles", "villages"]) {
        for (const settlement of resolved.value[type]) settlements.set(settlement.reference.index, settlement);
      }
    }
    let rows = [...settlements.values()];
    if (kind) rows = rows.filter((row) => row.staticKind === kind);
    if (Number.isSafeInteger(factionIndex)) rows = rows.filter((row) => row.faction.value?.index === factionIndex);
    if (Number.isSafeInteger(ownerIndex)) rows = rows.filter((row) => row.owner.value?.index === ownerIndex);
    const byOwner = new Map();
    for (const row of settlements.values()) {
      const index = row.owner.value?.index;
      if (!Number.isSafeInteger(index)) continue;
      if (!byOwner.has(index)) byOwner.set(index, []);
      byOwner.get(index).push(row);
    }
    const playerIndex = snapshot.module.entities?.troops?.find((row) => row.id === "trp_player")?.index;
    const playerOwned = Number.isSafeInteger(playerIndex) ? byOwner.get(playerIndex) ?? [] : [];
    return {
      status: kingdomRows.status,
      value: {
        settlements: rows,
        playerOwned: playerOwned.slice(),
        byOwner: [...byOwner].map(([index, owned]) => ({ owner: { namespace: "troops", index }, settlements: owned.slice() })),
        absent: [...new Map(absent.map((entry) => [entry.index, entry])).values()],
        conflicts: [...new Map(conflicts.map((entry) => [`${entry.index}:${entry.type ?? entry.staticKind}`, entry])).values()],
        coverage: "Present centers associated with the Native kingdom-family factions; other party groups and dynamic garrison/prisoner stacks are outside this resolver.",
        unsupported: { garrison: "UNAVAILABLE: party stack resolver belongs to WP-06.", prisoners: "UNAVAILABLE: party stack resolver belongs to WP-06.", prosperity: "UNKNOWN: no verified field mapping is exposed here.", siege: "UNKNOWN: campaign state is not established by this resolver." },
      },
      issues: [],
    };
  }

  function getSettlement(reference) {
    const index = typeof reference === "object" && reference ? reference.index : reference;
    if (!Number.isSafeInteger(index)) return { status: "INVALID_REFERENCE", value: undefined, issues: ["Settlement reference must use a safe party index."] };
    const result = listSettlements();
    if (!result.value) return result;
    const value = result.value.settlements.find((row) => row.reference.index === index);
    return value ? { status: result.status, value, issues: [] } : { status: "UNAVAILABLE", value: undefined, issues: ["Settlement is absent or outside the resolver's supported Native kingdom-center coverage."] };
  }

  function getOwnedByCharacter(reference) {
    const index = typeof reference === "object" && reference ? reference.index : reference;
    if (!Number.isSafeInteger(index)) return { status: "INVALID_REFERENCE", value: undefined, issues: ["Owner reference must use a safe troop index."] };
    const result = listSettlements({ ownerIndex: index });
    return result.value ? { status: result.status, value: result.value.settlements, issues: result.issues } : result;
  }

  function getPlayerOwned() {
    const snapshot = getResolverSnapshot(context);
    const index = snapshot?.module.entities?.troops?.find((row) => row.id === "trp_player")?.index;
    if (!Number.isSafeInteger(index)) return { status: UNAVAILABLE, value: undefined, issues: ["Native player troop identity is unavailable."] };
    return getOwnedByCharacter(index);
  }

  return Object.freeze({ listSettlements, getSettlement, getOwnedByCharacter, getPlayerOwned });
}
