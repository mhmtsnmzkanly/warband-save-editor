import { createActionPlan } from "./planner.js";

export function executeActionPlan({ plan, registry, editor, context, profileEvaluation = null } = {}) {
  if (!plan || !plan.applicable) throw new Error(plan?.failures?.join(" ") || "Action plan is not applicable.");
  if (!editor || plan.targetSessionId !== editor.sessionId || plan.targetSaveId !== editor.sessionId) throw new Error("Action plan belongs to a different save session.");
  if (!context?.active || !context.matchesGame?.(editor.game)) throw new Error("Action plan resolver context is stale or belongs to another save.");
  if (plan.revision !== editor.revision) throw new Error("Action plan is stale because the save changed. Create a new preview.");
  const action = registry?.get(plan.actionId);
  if (!action) throw new Error(`Game action '${plan.actionId}' is no longer registered.`);
  const evaluation = profileEvaluation ?? context.snapshot.profileEvaluation;
  const latest = createActionPlan(registry, { actionId: plan.actionId, params: plan.params, context, editor, profileEvaluation: evaluation });
  if (!latest.applicable || latest.changes.length !== plan.changes.length || latest.changes.some((change, i) => change.path.join(".") !== plan.changes[i].path.join(".") || !same(change.before, plan.changes[i].before) || !same(change.value, plan.changes[i].value))) {
    throw new Error("Action plan no longer matches the current profile, target or values. Create a new preview.");
  }
  const commit = editor.applyAtomicBatch(plan.changes.map(({ path, value }) => ({ path, value })), { label: action.title, guard: action.id === "inventory.copyObserved" ? action.id : undefined });
  return Object.freeze({ applied: true, planId: plan.id, paths: Object.freeze(plan.changes.map((change) => change.path.join("."))), revision: commit.revision, dirty: commit.dirty, observerErrors: Object.freeze(commit.observerErrors ?? []) });
}

function same(a, b) { return typeof a === "bigint" || typeof b === "bigint" ? BigInt(a) === BigInt(b) : Object.is(a, b); }
