# WP-02.5 — Inventory and Equipment Actions

## Integration

`src/js/game/actions/inventory.js:registerInventoryActions` adds actions to the existing `GameActionRegistry`. All actions create immutable `ActionPlan`s and commit through `executeActionPlan` and `EditorSession.applyAtomicBatch`; there is no second inventory model or history. The plan is bound to the current editor session and revision. Paths are checked before planning, and execution rebuilds the plan before committing.

The action write gate requires the Native profile, a verified player identity, matching item/troop reference tables and player/main-party structure, a real schema path, and the `inventory.existing-record-edits` capability. `PARTIAL_MATCH` remains conditional and its warning is carried into the plan. `MISMATCH` and `UNKNOWN` disable Native actions. Big Diff remains usable in the raw editor.

## Available actions

| Action | Behavior | Data preserved / constraints |
|---|---|---|
| `inventory.moveItem` | Move to an explicitly selected empty serialized slot | Copies `item_kind_id`, `hit_points`, `_1`, and `modifier`; source becomes `-1`. No automatic capacity selection. |
| `inventory.swapItems` | Exchange two selected occupied records | Copies the full four-field record in both directions. |
| `inventory.removeItem` | Mark one occupied inventory record empty | Writes only the observed `item_kind_id = -1` sentinel; raw other fields remain. |
| `inventory.setModifier` | Change a selected inventory modifier | Changes only the modifier byte and enforces the compiled item's modifier mask. |
| `equipment.equipFromInventory` | Transfer a selected inventory record into a selected empty compatible equipment slot | Full item record copied; source marked empty; no occupied equipment overwritten. |
| `equipment.unequipToInventory` | Transfer an equipped record to a user-selected empty serialized inventory record | Full item record copied; equipment item kind becomes `-1`; no automatic capacity selection. |
| `equipment.replaceItem` | Exchange a selected inventory record with occupied equipment | Full records swap; old equipment returns to the selected inventory slot. |
| `equipment.clearSlot` | Mark equipment record empty | Writes only `item_kind_id = -1`; raw other fields remain. |
| `equipment.setModifier` | Change an equipped item's modifier | Changes only the modifier byte and enforces the compiled item mask. |

Inventory and equipment UI provide a searchable type-filtered catalog, item details, explicit source/destination selection, plan preview, Cancel, Apply, and selected-record controls. The catalog describes compiled item definitions; selecting a catalog definition alone never mutates or creates a save item. The original save is unchanged; Apply only changes the in-memory session. Export Save remains the existing separate-copy path.

## Not implemented

`inventory.addItem`, `inventory.duplicateItem`, `inventory.replaceItem`, `inventory.clear`, `equipment.spawnItem`, and any automatic empty-slot selection are not registered. The save's 96 serialized rows do not establish usable capacity. `troop_get_inventory_capacity` exists in `header_operations.py`, but the browser does not run that engine operation, and no validated skill/capacity formula or locked-slot mapping is available. `Item._1` is not treated as amount; no stacking or quantity action exists. Safe default `hit_points`/`_1` values for a newly spawned save Item are not known.

Slot compatibility uses compiled item type flags, not item names. A module-configured disabled food slot blocks equipping food. Classification, character requirements, modifier gameplay consequences and equipment operation behavior have no in-game verification.

## Evidence

Controlled tests verify move, swap, remove, existing-record equipment transfers, modifier-byte edits, serialization/reparse, one-step Undo/Redo, byte equality after Undo, and worker export reparse. These are save-pipeline results, not proof that every mod or Warband runtime accepts a changed item. Native fixture profile evaluation remains `PARTIAL_MATCH`; no `IN_GAME_VERIFIED` evidence is assigned.
