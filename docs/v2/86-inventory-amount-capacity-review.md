# WP-08.2 — Inventory Creation, Capacity & Item Amount

**Status: DONE_WITH_LIMITATIONS (research/decision).** Rechecked the inventory schema, Native profile gates, existing item catalog/actions and prior save/source evidence. The save has 96 serialized inventory entries; this is not usable capacity. Native exposes an engine `troop_get_inventory_capacity` operation and Inventory Management skill, but no local game runtime or controlled saves establish capacity/locked slot behavior. `Item._1` is a raw uint8 whose fixture values are all zero; it is not established as quantity. `hit_points` remains raw uint16 with item-dependent meaning. The empty item sentinel `item_kind_id=-1` is separated from compiled `itm_no_item`.

Existing move/swap/remove/equip/unequip/modifier actions remain available under their tested Native/player profile gates and explicit slot selection. No Add Item/spawn/duplicate action, automatic empty-slot selection, amount editor, or capacity display was added. Item defaults, stacking, requirement enforcement versus slot structural compatibility, and engine behavior still need actual campaign/source-linked validation. OE-06 and OE-10 remain OPEN.

Evidence: `docs/v2/07-game-data-map.md`, `11-save-mapping-validation.md`, `21-inventory-resolver.md`; inventory UI/action regressions in the full suite. This package makes no gameplay-equivalent claim.
