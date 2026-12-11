import { createActionPlan } from "./planner.js";

let nextCompositeId = 1;

/**
 * Plan several existing Game Actions against one unchanged EditorSession.
 * This deliberately composes registered single-target actions instead of
 * duplicating their write gates or relationship semantics.
 */
export function createCompositeActionPlan(registry, { requests = [], context, editor, profileEvaluation = null } = {}) {
  if (!Array.isArray(requests)) throw new TypeError("Composite action requests must be an array.");
  const targetSessionId = editor?.sessionId ?? null;
  const revision = editor?.revision ?? null;
  const failures = [];
  const warnings = new Set();
  const sourceActions = [];
  const capabilities = new Set();
  const profileRequirements = new Set();
  const targetEntities = [];
  const children = [];
  const changesByPath = new Map();
  const seenTargets = new Map();
  let noOpCount = 0;
  let invalidCount = 0;

  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) {
    failures.push("An active resolver context and its matching EditorSession are required.");
  }
  if (requests.length === 0) failures.push("Select at least one target before planning a bulk action.");

  for (let requestIndex = 0; requestIndex < requests.length; requestIndex += 1) {
    const request = requests[requestIndex] ?? {};
    const actionId = String(request.actionId ?? "");
    const params = cloneSafe(request.params ?? {});
    const definition = registry?.get(actionId);
    sourceActions.push({ actionId, params });
    for (const item of definition?.capabilities ?? []) capabilities.add(item);
    for (const item of definition?.profileRequirements ?? []) profileRequirements.add(item);
    let child;
    try {
      child = createActionPlan(registry, { actionId, params, context, editor, profileEvaluation });
    } catch (error) {
      invalidCount += 1;
      failures.push(`Target ${requestIndex + 1} (${actionId || "unknown action"}): ${error.message}`);
      continue;
    }
    children.push(child);
    for (const warning of child.warnings) warnings.add(warning);
    if (!child.applicable) {
      if (child.changes?.length && child.changes.every((change) => isSame(change.before, change.value))) noOpCount += 1;
      else if (child.failures?.some((failure) => /already has|required value|would be a no-op|already at .* no change was planned/i.test(failure))) noOpCount += 1;
      else {
        invalidCount += 1;
        failures.push(...child.failures.map((failure) => `${targetLabel(child)}: ${failure}`));
      }
      continue;
    }

    const family = actionId.split(".").slice(0, 2).join(".");
    const priorTarget = seenTargets.get(child.targetEntityId);
    if (priorTarget) {
      priorTarget.count += 1;
      if (priorTarget.family !== family && [priorTarget.family, family].some((value) => value === "relationship.player" || value === "relationship.character")) {
        invalidCount += 1;
        failures.push(`${targetLabel(child)}: player-specific and character-pair semantics cannot be mixed for one selected target.`);
      }
    } else {
      const target = { id: child.targetEntityId, label: targetLabel(child), family, count: 1 };
      seenTargets.set(child.targetEntityId, target);
      targetEntities.push(target);
    }

    const childHasEffectiveChange = child.changes.some((change) => !isSame(change.before, change.value));
    if (!childHasEffectiveChange) { noOpCount += 1; continue; }
    for (const change of child.changes) {
      const path = change.path.join(".");
      if (isSame(change.before, change.value)) continue;
      const previous = changesByPath.get(path);
      if (!previous) {
        changesByPath.set(path, { ...change, path: [...change.path], sourceActionIds: [actionId] });
        continue;
      }
      if (!isSame(previous.before, change.before)) {
        invalidCount += 1;
        failures.push(`Conflicting snapshots target '${path}'; recreate the composite plan from one save revision.`);
      } else if (!isSame(previous.value, change.value)) {
        invalidCount += 1;
        failures.push(`Conflicting values target '${path}'; the composite plan is rejected instead of applying requests in order.`);
      } else {
        noOpCount += 1;
        previous.sourceActionIds.push(actionId);
      }
    }
  }

  const duplicateTargets = [...seenTargets.values()].filter(({ count }) => count > 1).map(({ id, label, count }) => ({ id, label, count }));
  if (duplicateTargets.length) warnings.add(`${duplicateTargets.length} duplicate entity/pair selection(s) were deduplicated; relative edits are calculated once from the original values.`);
  const changes = [...changesByPath.values()];
  const plan = {
    id: `composite-${targetSessionId}-${revision}-${nextCompositeId++}`,
    kind: "composite-game-action",
    targetSessionId,
    targetSaveId: targetSessionId,
    revision,
    profile: profileEvaluation?.compatibility?.state ?? context?.snapshot?.profileEvaluation?.compatibility?.state ?? "UNKNOWN",
    capabilities: [...capabilities],
    profileRequirements: [...profileRequirements],
    sourceActions,
    childPlans: children,
    targetEntities,
    duplicateTargets,
    changes,
    changePaths: changes.map(({ path }) => path.join(".")),
    applicableCount: changes.length ? targetEntities.length : 0,
    noOpCount,
    invalidCount,
    warnings: [...warnings],
    failures,
    applicable: failures.length === 0 && changes.length > 0,
    status: failures.length ? "INVALID" : changes.length ? "READY" : "NO_CHANGES",
    createdAt: Date.now(),
  };
  return deepFreeze(plan);
}

/** Re-plan each single action, then commit all unique paths as one history item. */
export function executeCompositeActionPlan({ plan, registry, editor, context, profileEvaluation = null } = {}) {
  if (!plan || plan.kind !== "composite-game-action" || !plan.applicable) {
    throw new Error(plan?.failures?.join(" ") || "Composite action plan is not applicable.");
  }
  if (!editor || plan.targetSessionId !== editor.sessionId || plan.targetSaveId !== editor.sessionId) throw new Error("Composite action plan belongs to a different save session.");
  if (!context?.active || !context.matchesGame?.(editor.game)) throw new Error("Composite action resolver context is stale or belongs to another save.");
  if (plan.revision !== editor.revision) throw new Error("Composite action plan is stale because the save changed. Create a new preview.");

  const latest = createCompositeActionPlan(registry, {
    requests: plan.sourceActions,
    context,
    editor,
    profileEvaluation: profileEvaluation ?? context.snapshot.profileEvaluation,
  });
  if (!latest.applicable || !sameChanges(latest.changes, plan.changes) || !sameArray(latest.targetEntities.map((x) => x.id), plan.targetEntities.map((x) => x.id))) {
    throw new Error("Composite action plan no longer matches the current targets, profile or values. Create a new preview.");
  }
  const commit = editor.applyAtomicBatch(plan.changes.map(({ path, value }) => ({ path, value })), {
    label: `Bulk relationship edit (${plan.targetEntities.length} targets)`,
  });
  return Object.freeze({
    applied: true,
    planId: plan.id,
    paths: Object.freeze(plan.changePaths),
    targetCount: plan.targetEntities.length,
    revision: commit.revision,
    dirty: commit.dirty,
    observerErrors: Object.freeze(commit.observerErrors ?? []),
  });
}

function targetLabel(plan) {
  if (plan.details?.target?.name) return plan.details.target.name;
  if (plan.details?.settlement?.symbol) return plan.details.settlement.symbol;
  if (plan.details?.source?.name && plan.details?.target?.name) return `${plan.details.source.name} ↔ ${plan.details.target.name}`;
  return plan.targetEntityId ?? "Selected target";
}

function sameChanges(left, right) {
  return left.length === right.length && left.every((change, index) =>
    change.path.join(".") === right[index].path.join(".")
      && isSame(change.before, right[index].before)
      && isSame(change.value, right[index].value));
}
function sameArray(left, right) { return left.length === right.length && left.every((value, index) => value === right[index]); }
function isSame(a, b) {
  if (typeof a === "bigint" || typeof b === "bigint") return typeof a === "bigint" && typeof b === "bigint" && a === b;
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof Uint8Array || b instanceof Uint8Array) return a instanceof Uint8Array && b instanceof Uint8Array && a.length === b.length && a.every((value, index) => value === b[index]);
  const ak = Object.keys(a), bk = Object.keys(b);
  return ak.length === bk.length && ak.every((key) => Object.hasOwn(b, key) && isSame(a[key], b[key]));
}
function cloneSafe(value) {
  if (Array.isArray(value)) return value.map(cloneSafe);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneSafe(item)]));
  return value;
}
function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  if (value instanceof Uint8Array) return value.slice();
  for (const child of Object.values(value)) deepFreeze(child, seen);
  return Object.freeze(value);
}
