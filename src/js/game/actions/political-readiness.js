const TRANSITION_REQUIREMENTS = Object.freeze({
  "politics.transferLord": Object.freeze({
    title: "Transfer lord",
    needs: [
      "A same-campaign before/after save pair for a lord changing factions without a fief.",
      "A separate same-campaign pair for a lord with a walled center and bound village.",
      "Confirmed membership rules across source and target kingdom states.",
      "Complete persistent dependency map for marshal, issue/title slots, relations, party, fiefs, villages, ladies, prisoners, quests and AI state.",
      "In-game verification of party allegiance, owner/faction consistency, AI and quest behavior.",
    ],
  }),
  "politics.playerJoinKingdom": Object.freeze({
    title: "Player joins kingdom",
    needs: [
      "Before/after save pairs for independent, mercenary and vassal/player-ruler starting states.",
      "Verified relationship among players_kingdom, player/supporters faction, troop and main-party faction, homage and fiefs.",
      "Verified faction relations, spouse, quest, prisoner and AI side effects.",
      "In-game verification of oath and campaign behavior.",
    ],
  }),
  "politics.playerLeaveKingdom": Object.freeze({
    title: "Player leaves kingdom",
    needs: [
      "Separate before/after pairs for keeping fiefs and returning fiefs.",
      "Before/after coverage for mercenary, vassal and player-ruler states.",
      "Verified players_kingdom, homage, center/faction, spouse, relations, quest and AI side effects.",
      "In-game verification of oath, confiscation/retention and resulting political state.",
    ],
  }),
  "politics.promoteCompanion": Object.freeze({
    title: "Promote companion to lord",
    needs: [
      "Before/after promotion save pair covering companion occupation, hero identity, faction and relation state.",
      "Verified dynamic party creation/assignment, party faction, army membership and lord slots.",
      "Verified initial fief/title behavior or proof that promotion can occur without a fief.",
      "In-game verification of AI and campaign behavior; static companion identity must remain intact.",
    ],
  }),
});

const recordList = (game, key) => Array.isArray(game?.[key]) ? game[key] : Array.isArray(game?.[key]?.items) ? game[key].items : null;

/**
 * Read-only dependency/readiness report. This is deliberately not a Game
 * Action and never returns a runnable plan or mutation paths.
 */
export function evaluatePoliticalTransitionReadiness({ actionId, game, module, profileEvaluation, troopIndex = null, targetFactionIndex = null } = {}) {
  const spec = TRANSITION_REQUIREMENTS[actionId];
  if (!spec) return Object.freeze({ actionId: actionId ?? null, status: "UNKNOWN_ACTION", executable: false, checks: Object.freeze([]), missingDependencies: Object.freeze(["No political transition readiness definition is registered for this action ID."]) });
  const checks = [];
  const compatibility = profileEvaluation?.compatibility;
  const nativeProfile = profileEvaluation?.profile?.id === "native";
  checks.push({ id: "native-profile", status: nativeProfile ? "PASS" : "BLOCKED", detail: nativeProfile ? "The built-in Native profile is selected." : "A verified built-in Native profile evaluation is required." });
  checks.push({ id: "profile-compatibility", status: compatibility?.state === "PARTIAL_MATCH" ? "CONDITIONAL" : compatibility?.state === "MATCHED_REFERENCE" ? "PASS" : "BLOCKED", detail: compatibility?.summary ?? "Profile compatibility has not been evaluated." });
  const membershipCapability = profileEvaluation?.capabilities?.get?.("kingdoms.membership");
  checks.push({ id: "membership-capability", status: membershipCapability?.enabled ? "CONDITIONAL" : "BLOCKED", detail: membershipCapability?.note ?? "Native political membership capability remains NEEDS_RESEARCH." });

  troopIndex = Number.isSafeInteger(troopIndex) ? troopIndex : null;
  if (actionId === "politics.transferLord" || actionId === "politics.promoteCompanion") {
    const troops = recordList(game, "troops");
    const exists = troopIndex !== null && Boolean(troops?.[troopIndex]?.inventory);
    checks.push({ id: "target-character-record", status: exists ? "PASS" : "BLOCKED", detail: exists ? `Troop record ${troopIndex} has a serialized inventory record.` : "A present troop record with the required conditional fields was not supplied." });
  }
  if (actionId === "politics.transferLord" || actionId === "politics.playerJoinKingdom") {
    targetFactionIndex = Number.isSafeInteger(targetFactionIndex) ? targetFactionIndex : null;
    const factions = recordList(game, "factions");
    const compiledFactions = module?.entities?.factions;
    const valid = targetFactionIndex !== null && Boolean(factions?.[targetFactionIndex]) && Boolean(compiledFactions?.[targetFactionIndex]);
    checks.push({ id: "target-kingdom-reference", status: valid ? "PASS" : "BLOCKED", detail: valid ? `Save and compiled faction records exist at index ${targetFactionIndex}; this does not prove kingdom state or membership.` : "A matching save and compiled faction reference was not supplied." });
  }

  const missingDependencies = [...spec.needs];
  const status = checks.some((check) => check.status === "BLOCKED") ? "BLOCKED" : "NEEDS_CAMPAIGN_EVIDENCE";
  return Object.freeze({
    actionId, title: spec.title, status, executable: false,
    checks: Object.freeze(checks.map((check) => Object.freeze(check))),
    missingDependencies: Object.freeze(missingDependencies),
    warnings: Object.freeze([...(compatibility?.warnings ?? []), "This readiness report is not an Action Plan and cannot be executed.", "A save/module table match does not prove campaign provenance or Native gameplay equivalence."]),
  });
}

export function listPoliticalTransitionReadinessDefinitions() {
  return Object.freeze(Object.entries(TRANSITION_REQUIREMENTS).map(([actionId, definition]) => Object.freeze({
    actionId, title: definition.title, requiredEvidence: Object.freeze([...definition.needs]),
  })));
}
