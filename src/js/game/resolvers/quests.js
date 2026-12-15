import { getResolverSnapshot, unwrapStoredValue } from "./references.js";
import { allowsIndependentFields, CAPABILITY_STATUSES } from "../profiles/capabilities.js";

const UNAVAILABLE = "UNAVAILABLE";
export function createQuestResolver(context) {
  function listQuests() {
    const snapshot = getResolverSnapshot(context);
    if (!snapshot) return { status: UNAVAILABLE, value: [], issues: ["Resolver context is unavailable or was replaced by another save."] };
    const evaluation = snapshot.profileEvaluation;
    if (evaluation?.profile?.id !== "native" || !allowsIndependentFields(evaluation.compatibility)) return { status: UNAVAILABLE, value: [], issues: ["Native quest interpretation is disabled for this profile."] };
    const capability = evaluation.capabilities?.get("quests.candidate-reading");
    if (!capability?.enabled || ![CAPABILITY_STATUSES.CONDITIONALLY_READABLE, CAPABILITY_STATUSES.READABLE].includes(capability.status)) return { status: UNAVAILABLE, value: [], issues: [capability?.reason ?? "Quest candidate reading is unavailable."] };
    for (const dependency of ["table:troops"]) if (!evaluation.compatibility.matchedDependencies?.includes(dependency)) return { status: UNAVAILABLE, value: [], issues: [`Required profile evidence '${dependency}' did not match.`] };
    const saved = snapshot.game.quests, definitions = snapshot.module.entities.quests;
    if (!Array.isArray(saved) || !Array.isArray(definitions) || saved.length !== definitions.length) return { status: UNAVAILABLE, value: [], issues: ["Saved quest rows and compiled quest definitions are not a complete index pair."] };
    const rows = saved.map((quest, index) => {
      const definition = definitions[index];
      const giverIndex = Number(unwrapStoredValue(quest.giver_troop_id));
      const giverDefinition = Number.isSafeInteger(giverIndex) ? snapshot.module.entities.troops[giverIndex] : null;
      return {
        id: `quest:${index}`, index, symbol: definition?.id ?? null, title: unwrapStoredValue(quest.title) ?? definition?.name ?? `Quest ${index}`,
        text: unwrapStoredValue(quest.text) ?? "", giver: unwrapStoredValue(quest.giver) ?? "", giverReference: { index: Number.isSafeInteger(giverIndex) ? giverIndex : null, symbol: giverDefinition?.id ?? null, status: giverDefinition?.id ? "CONDITIONAL_REFERENCE" : "UNKNOWN" },
        progression: unwrapStoredValue(quest.progression), number: unwrapStoredValue(quest.number), startDate: unwrapStoredValue(quest.start_date),
        slots: Array.isArray(quest.slots) ? quest.slots.slice() : [], status: "UNKNOWN", classification: "RAW_QUEST_CANDIDATE",
        reason: "Progression, number and start-date fields are exposed as stored. Compiled quest names are index-paired candidates because no quest table identity fingerprint is available. Lifecycle/deadline/reward semantics require campaign transition evidence.",
      };
    });
    return { status: "CONDITIONAL", value: rows, issues: ["No quest table identity fingerprint is available; compiled names are index-paired candidates. No lifecycle state, deadline, reward or action is inferred."] };
  }
  return Object.freeze({ listQuests });
}
