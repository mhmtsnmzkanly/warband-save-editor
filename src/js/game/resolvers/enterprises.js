import { getResolverSnapshot, findModuleIndex, unwrapStoredValue } from "./references.js";
import { createSettlementResolver } from "./settlements.js";
import { CAPABILITY_STATUSES } from "../profiles/capabilities.js";

const UNAVAILABLE = "UNAVAILABLE";
const KEYS = ["producedItem", "productionOrder", "consumptionOrder", "daysUntilComplete", "balance", "inputPrice", "outputPrice"];

export function createEnterpriseResolver(context) {
  function listEnterpriseCandidates() {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return { status: UNAVAILABLE, value: [], issues: ["Resolver context is unavailable or was replaced by another save."] };
    const profile = snapshot.profileEvaluation?.profile;
    if (profile?.id !== "native" || ["MISMATCH", "UNKNOWN"].includes(snapshot.profileEvaluation?.compatibility?.state)) return { status: UNAVAILABLE, value: [], issues: ["Native enterprise slot labels are disabled for this profile."] };
    const capability = snapshot.profileEvaluation.capabilities?.get("enterprises.candidate-reading");
    if (!capability?.enabled || ![CAPABILITY_STATUSES.CONDITIONALLY_READABLE, CAPABILITY_STATUSES.READABLE].includes(capability.status)) return { status: UNAVAILABLE, value: [], issues: [capability?.reason ?? "Enterprise candidate reading is unavailable."] };
    for (const dependency of ["table:parties", "table:item_kinds"]) if (!snapshot.profileEvaluation.compatibility?.matchedDependencies?.includes(dependency)) return { status: UNAVAILABLE, value: [], issues: [`Required profile evidence '${dependency}' did not match.`] };
    const settlements = createSettlementResolver(context).listSettlements();
    if (!settlements.value) return { status: settlements.status, value: [], issues: settlements.issues };
    const candidates = [];
    for (const settlement of settlements.value.settlements) {
      const record = snapshot.game.parties.items[settlement.reference.index];
      const slots = {};
      for (const key of KEYS) {
        const index = profile.slots.enterprise?.[key]?.value;
        slots[key] = Number.isSafeInteger(index) && index >= 0 && index < (record?.slots?.length ?? 0)
          ? { index, rawValue: unwrapStoredValue(record.slots[index]), status: "OBSERVED" }
          : { index: Number.isSafeInteger(index) ? index : null, rawValue: undefined, status: "UNAVAILABLE" };
      }
      const rawItem = slots.producedItem.rawValue;
      const itemIndex = typeof rawItem === "bigint" && rawItem >= 0n && rawItem <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(rawItem) : rawItem;
      const itemSymbol = Number.isSafeInteger(itemIndex) ? snapshot.module.entities.item_kinds?.[itemIndex]?.id ?? null : null;
      candidates.push({ id: `enterprise-candidate:${settlement.reference.index}`, party: settlement.reference, settlementName: settlement.name, settlementKind: settlement.staticKind, owner: settlement.owner, faction: settlement.faction, slots, producedItem: { rawValue: rawItem, itemIndex, itemSymbol, resolution: itemSymbol ? "CONDITIONAL_REFERENCE" : "UNKNOWN" }, classification: "CANDIDATE_ONLY", reason: "Native slots 137–142 are observed, but zero/sentinel and active-enterprise semantics are not established by campaign transition fixtures." });
    }
    return { status: settlements.status, value: candidates, issues: [...(settlements.issues ?? []), "Candidate listing is limited to resolver-covered Native kingdom-family centers; it does not classify active enterprises."] };
  }
  return Object.freeze({ listEnterpriseCandidates });
}
