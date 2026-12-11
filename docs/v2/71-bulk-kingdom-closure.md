# WP-04.6 — Bulk Kingdom Operations & Closure

## Existing bulk coverage

WP-03.6's Composite Action Plan reuses registered character-pair and faction-pair actions, including explicit faction-pair values. It plans a deduplicated all-or-nothing batch, validates child actions and shared paths, applies one EditorSession transaction, and supports undo/redo and rollback. Character management provides the existing eligible NPC statistic actions, and kingdom name editing is an existing single-target action. Composite infrastructure can compose registered actions, but the current bulk-management UI is specifically organized around relationship target selection; it is not a dedicated kingdom-name/statistics bulk workflow.

The kingdom resolver still reports membership as candidates or unknown. It cannot generate an authoritative lord-to-ruler target set. Kingdom-name batches also have no dedicated UX that explains selecting multiple kingdoms and previewing per-kingdom writes. No code is added to make candidate membership or political transitions bulk-editable.

## Decision and closure

**DONE_WITH_LIMITATIONS.** Existing safe composability and its tests are reused; an additional bulk kingdom UI is deferred because the current action set has no verified member target list, and generic composition alone is not an adequate user-facing workflow. Direct relationship bulk editing remains distinct from membership or diplomacy transitions. No political transitions are enabled in bulk.

WP-04 integrated review: Kingdom/Nobility/Territory/Diplomacy views and eligible direct character/name edits are available within existing gates; political membership, ruler/marshal transitions, fief transfer and diplomacy state changes remain unavailable. Follow-on ownership and party lifecycle dependencies are tracked in OE-01/OE-03/OE-04. See docs 50–52, 59–64, 69–70.
