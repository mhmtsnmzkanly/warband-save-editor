# WP-02.4 — Game Actions Architecture

## Boundaries

Game Actions are DOM independent modules under `src/js/game/actions/`. `registry.js` stores trusted, bundled action definitions; `planner.js` resolves a proposed action into a frozen plan; `executor.js` checks the plan against the current `EditorSession` and delegates the commit to it. `player.js` contains Native player scalar mappings and the field-specific write gate. The action layer does not own a game model, serializer, or history stack.

The UI keeps drafts and preview rows in Lime CSR Store. `src/js/app.js` creates plans and sends them to the executor. The game model changes only through `EditorSession.applyAtomicBatch`; the existing EditorSession remains the sole source of dirty paths, undo, and redo.

## Registry and action contract

`createGameActionRegistry()` exposes `register`, `get`, and `list`. Registration checks stable namespaced IDs, display text, parameter/capability/profile/limitation arrays, and a plan function. Duplicate IDs fail. Stored action descriptors and their declarative arrays are frozen. Only bundled definitions are registered; the registry does not import or execute external JavaScript.

Definitions expose `id`, `title`, `description`, `parameters`, `capabilities`, `profileRequirements`, `preconditions`, `limitations`, and `plan(input)`. Player actions are registered by `registerPlayerActions()` and can be located by IDs such as `player.setGold` and `player.setAttributes`.

## Plans and stale-plan checks

`createActionPlan(registry, { actionId, params, context, editor })` is read-only. It records the EditorSession ID and monotonic revision, target entity, normalized paths, previous and new scalar values, profile warnings, failures, and applicability. Schema validation runs during planning. Duplicate paths are reported as conflicts. Planning does not add history entries or dirty paths.

`executeActionPlan()` rejects a plan if its EditorSession ID differs, the resolver context was invalidated/replaced, the EditorSession revision changed, the action disappeared, or replanning produces different target paths/values. A stale preview must be recreated. Save session identity is an EditorSession-local identifier; no uploaded save is keyed by file name or a user-controlled string.

## Transaction contract

`EditorSession.applyAtomicBatch(edits, { label })` validates every path/value before the first write. It then commits the paths, records one batch history command, clears redo once, refreshes validation, advances `revision`, and emits one change event. If an internal write or validation refresh throws, it restores already written values in reverse order and restores the prior baseline, validation cache, history lengths, and revision. A rollback failure is raised as an `AggregateError` because state recovery could not be asserted.

Synchronous subscriber exceptions occur after a successful commit. The action API returns them in `observerErrors` and still reports `applied: true`; a display/logging observer failure is not represented as a failed transaction. This is separate from internal commit failure. Browser integration refreshes the Player view and toolbar state before notifying extensions.

Legacy `applyBatch` uses the same atomic commit implementation after its existing validation pass. It keeps its existing throwing listener behavior for compatibility; Game Actions use `applyAtomicBatch`'s isolated notification result.

## Profile write gate

Readable Resolver capability is not write permission. `player.js` requires a Native profile, rejects `MISMATCH` and `UNKNOWN`, requires enabled `EDIT_PIPELINE_VERIFIED` capability evidence including edit/reparse, undo/redo and export tests, rechecks the symbol-based player identity, validates the actual save path and schema, and requires matching troop/party reference evidence. Global variable edits also require the named variable and variables fingerprint. Renown resolves its slot from the Native profile and checks that the serialized slot already exists.

The fixture remains `PARTIAL_MATCH` because module.ini says `Calradia` while WMMX says `Native`. The action write gate permits only the independently fingerprinted and previously tested scalar paths, and each resulting plan carries a conditional-compatibility warning. It does not upgrade profile compatibility or claim save provenance or in-game correctness.

## UI lifecycle

`playerActionsVm` is derived from action-plan probes against the active EditorSession. Form values and bulk previews live in Lime Store, not the game model. Applying a single field is immediate and undoable. Multi-field attributes, available points, and reputation create a preview with before/after values; Apply commits one batch, while Cancel discards the plan. Save replacement and EditorSession changes refresh the Resolver-backed view and clear an existing preview. Export remains the existing Export Save command and always produces a new file.
