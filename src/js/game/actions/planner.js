import { validatePrimitiveEdit } from "../../validation.js";

function freezeTree(value, seen = new WeakSet()) {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  if (value instanceof Uint8Array) return value.slice();
  for (const child of Object.values(value)) freezeTree(child, seen);
  return Object.freeze(value);
}

export function createActionPlan(registry, { actionId, params = {}, context, editor, profileEvaluation = null, sessionId = editor?.sessionId } = {}) {
  const action = registry?.get(actionId);
  if (!action) throw new RangeError(`Unknown game action '${actionId}'.`);
  if (!context?.active || !editor || !context.matchesGame?.(editor.game)) throw new Error("An active resolver context and its matching EditorSession are required.");
  const result = action.plan({ action, params, context, editor, profileEvaluation: profileEvaluation ?? context.snapshot.profileEvaluation });
  const failures = [...(result.failures ?? [])], changes = result.changes ?? [];
  const paths = new Set();
  for (const change of changes) {
    const path = Array.isArray(change.path) ? change.path.map(String) : String(change.path).split(".");
    const key = path.join(".");
    if (paths.has(key)) failures.push(`Conflicting edits target '${key}'.`);
    paths.add(key);
    const before = editor.get(path);
    if (before === undefined) { failures.push(`Target field '${key}' is unavailable.`); continue; }
    if (!editor.schemaAt(path)) { failures.push(`Target field '${key}' has no editable schema.`); continue; }
    const validation = validatePrimitiveEdit(editor.schemaAt(path), before && typeof before === "object" && Object.hasOwn(before, "value") ? before.value : before, change.value);
    if (!validation.ok) failures.push(`${key}: ${validation.errors.join(" ")}`);
    change.path = path; change.before = before && typeof before === "object" && Object.hasOwn(before, "value") ? before.value : before;
    change.value = validation.ok ? validation.value : change.value;
  }
  const plan = {
    id: `plan-${sessionId}-${editor.revision}-${actionId}`,
    actionId, targetSessionId: sessionId, targetSaveId: sessionId,
    targetEntityId: result.targetEntityId ?? null, params: structuredCloneSafe(params),
    revision: editor.revision, changes, warnings: [...(result.warnings ?? [])], failures,
    details: result.details ? structuredCloneSafe(result.details) : null,
    applicable: failures.length === 0 && changes.length > 0,
    createdAt: Date.now(),
  };
  return freezeTree(plan);
}

function structuredCloneSafe(value) {
  if (Array.isArray(value)) return value.map(structuredCloneSafe);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, structuredCloneSafe(v)]));
  return value;
}
