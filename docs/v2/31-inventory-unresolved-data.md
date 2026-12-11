# WP-02.5 — Inventory Data Still Unresolved

## Capacity and serialized slots

The save schema stores 96 `Inventory.inventory_items` entries (`src/js/records.js:Inventory`) and ten separate equipment records. `header_items.py` defines equipment slot indexes 0–9, but the save's serialized 96-entry list is not a capacity declaration and no reserved/locked boundary was validated for this save schema. Native `header_operations.py` declares `troop_get_inventory_capacity` (operation 1540) and inventory-slot access operations. This operation executes in the Warband engine; the browser cannot evaluate it from static module text. Module System 1.171 source does not provide a generally applicable formula tying the save rows or Inventory Management rank to a usable capacity value.

**Decision:** do not choose a free slot automatically and do not report 96 as capacity. Move/unequip require a user-selected serialized destination and validate that selected record is empty.

## Amount and stacking

`header_operations.py` declares `troop_inventory_slot_get_item_amount`, `troop_inventory_slot_get_item_max_amount`, and `troop_inventory_slot_set_item_amount`. Native scripts such as `consume_food` use those engine operations to decrement food. These are engine APIs, not a documented direct mapping to save `Item._1`. Native `script_get_troop_item_amount` counts matching item-kind records by iterating engine-reported capacity; that script's count is not the engine stack amount. The fixture's `_1` values are zero and do not establish semantics.

**Decision:** do not expose quantity, stack, or “add N” controls. Adding several records is distinct from changing an engine-reported amount.

## Save Item fields and creation defaults

The current `Item` schema is `item_kind_id:int32`, `hit_points:uint16`, `_1:uint8`, and `modifier:uint8`. The actual meaning of `hit_points` depends on item kind and is retained raw. `_1` remains unknown. A move/swap copies all four fields; remove/clear changes only the observed `item_kind_id = -1` sentinel and keeps the other bytes.

The module catalog has a static item definition, but that does not define safe initial per-save values for all four fields. No default is inferred from static `ItemKind` metadata.

**Decision:** no spawn or duplicate action, and no “replace with catalog item” operation. Existing equipment replacement is an explicit full record exchange with a chosen inventory row, so the displaced equipment is not lost.

## Modifiers, types, and equipment

Static modifier allowlists are parsed from each compiled item's modifier mask and Native `imodbit_*` values. A modifier mask supports structural selection; runtime effect and compatibility for arbitrary mod-defined item rules remain unverified. Unknown stored modifier values are not normalized. Equipment slot checks use `itp_type_*` flags, and food uses `itp_food`; character ability requirements are separate from record compatibility. `disable_food_slot=1` blocks the food equip action.

## Required further evidence

- A Native save with high and low Inventory Management ranks, paired with in-game capacity measurement and the exact engine version.
- Saves containing food/ammunition stacks before and after controlled engine actions, to map `_1`, amount operations, max amount and serialized values.
- In-game verification of equipment transfers and modifier changes.
- A genuine mod save paired with its exact module files to validate profile-specific type/flag behavior.
- A runtime check for any reserved/locked inventory rows and food-slot behavior.

The current tests establish parser/serializer, EditorSession, Undo/Redo and worker-export behavior only. They do not establish game acceptance or game-mechanic correctness; no `IN_GAME_VERIFIED` status is assigned.
