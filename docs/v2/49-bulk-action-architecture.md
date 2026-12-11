# WP-03.6 — Composite Action Architecture

## Scope

Bulk edits compose existing registered Game Actions. They do not add a second relationship rules engine, command history, or mutable game model. The implementation is UI-independent in `src/js/game/actions/composite.js`; `src/js/app.js` only translates selections into registered action requests and presents the resulting plan.

## API

```js
const plan = createCompositeActionPlan(registry, {
  requests: [{ actionId, params }],
  context,
  editor,
  profileEvaluation,
});

const result = executeCompositeActionPlan({
  plan, registry, editor, context, profileEvaluation,
});
```

The planner calls `createActionPlan` once per request. Child plans retain each action's own identity, capability checks, profile/write eligibility, validation, warnings, and failure reasons. The immutable composite contains a session/save identity, EditorSession revision, profile state, source action requests, child plans, stable target identities, unique paths with before/after values, counts, warnings, failures, and READY/INVALID/NO_CHANGES state.

Planning is read-only. It does not mutate the game, dirty paths, baselines, or undo/redo history.

## Identity and conflict policy

- Stable entity and canonical pair identities are obtained from the registered single-action plans; reversed pair selection resolves to the same pair paths.
- Duplicate requests that produce the same path and value are applied once. Relative edits are computed from the original save values and are never accumulated by selection order.
- A repeated path with conflicting values, or inconsistent before snapshots, invalidates the whole composite.
- An invalid child is retained in the preview with its reason. Invalid targets are never silently skipped.
- All-no-op composites are not executable and create no history entry.
- A caller can explicitly make a new selection and create a new preview; an existing preview is not silently rewritten.
- Player-specific and NPC pair semantics may not be mixed for the same target; the UI also rejects mixed scale selections.

## Commit and freshness

Execution verifies active context, matching game/session, identical EditorSession revision, then replans every child and compares target identities and path/before/after values. A changed source value, profile, eligibility result, or target invalidates the preview. Successful changes are committed with one `EditorSession.applyAtomicBatch` call, producing one undo and redo step. The existing EditorSession validates all paths before mutation and rolls back model, baseline, validation cache, revision, and history on an internal commit failure. Listener errors are returned separately after a successful commit.

No file is written by Apply. The application's existing Export Save flow remains the only export path.

## Extension boundary

The composite layer accepts any trusted action already registered in the Game Action registry, while this package exposes only relationship actions through the UI. Future bulk operations can compose new registered actions without changing this planner; eligibility and semantics remain owned by each action.
