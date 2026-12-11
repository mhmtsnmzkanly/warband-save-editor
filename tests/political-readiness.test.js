import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePoliticalTransitionReadiness, listPoliticalTransitionReadinessDefinitions } from "../src/js/game/actions/political-readiness.js";

const profileEvaluation = {
  profile: { id: "native" },
  compatibility: { state: "PARTIAL_MATCH", summary: "Reference tables match, provenance is conditional.", warnings: ["Save provenance is not established."] },
  capabilities: new Map([["kingdoms.membership", { enabled: false, note: "Native political membership needs campaign evidence." }]]),
};

test("political transition readiness is a non-executable dependency report for every transition", () => {
  const definitions = listPoliticalTransitionReadinessDefinitions();
  assert.deepEqual(definitions.map((entry) => entry.actionId), [
    "politics.transferLord", "politics.playerJoinKingdom", "politics.playerLeaveKingdom", "politics.promoteCompanion",
  ]);
  for (const { actionId } of definitions) {
    const report = evaluatePoliticalTransitionReadiness({ actionId, profileEvaluation });
    assert.equal(report.executable, false);
    assert.equal(report.status, "BLOCKED");
    assert.ok(report.missingDependencies.length > 0);
    assert.ok(report.warnings.some((warning) => warning.includes("not an Action Plan")));
  }
});

test("candidate troop/faction references do not bypass the unresolved membership capability", () => {
  const report = evaluatePoliticalTransitionReadiness({
    actionId: "politics.transferLord", profileEvaluation,
    game: { troops: [{ inventory: {} }], factions: [{}] },
    module: { entities: { factions: [{ id: "fac_example" }] } },
    troopIndex: 0, targetFactionIndex: 0,
  });
  assert.equal(report.checks.find((check) => check.id === "target-character-record").status, "PASS");
  assert.equal(report.checks.find((check) => check.id === "target-kingdom-reference").status, "PASS");
  assert.equal(report.checks.find((check) => check.id === "membership-capability").status, "BLOCKED");
  assert.equal(report.executable, false);
});

test("MISMATCH, UNKNOWN and unknown action IDs stay blocked without producing mutation paths", () => {
  for (const state of ["MISMATCH", "UNKNOWN"]) {
    const evaluation = { ...profileEvaluation, compatibility: { state, summary: `${state} profile`, warnings: [] } };
    const report = evaluatePoliticalTransitionReadiness({ actionId: "politics.playerJoinKingdom", profileEvaluation: evaluation });
    assert.equal(report.status, "BLOCKED");
    assert.equal(report.executable, false);
    assert.equal("paths" in report, false);
  }
  const unknown = evaluatePoliticalTransitionReadiness({ actionId: "politics.declareWar", profileEvaluation });
  assert.equal(unknown.status, "UNKNOWN_ACTION");
  assert.equal(unknown.executable, false);
});
