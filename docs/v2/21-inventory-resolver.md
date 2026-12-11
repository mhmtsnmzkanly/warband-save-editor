# WP-02.2 — Inventory and Equipment Resolver

## API and item shape

`createInventoryResolver(context)` returns `getInventory()` and `getEquipment()`. Item identity is looked up in the `item_kinds` namespace; it is never resolved through troops, parties, or factions. Item output includes serialized slot, item kind index, symbolic ID/name when valid, modifier raw value/symbol, raw hit points, raw `Item._1`, save source path and resolution status.

In the inspected Native fixture, `item_kind_id === -1` is the observed empty inventory/equipment sentinel. It is distinct from compiled `itm_no_item` at item index 0. Empty rows still preserve their raw modifier/hit-point/`_1` data. Non-empty negative or out-of-range indexes are `INVALID_REFERENCE`; they are not hidden as empty items. Unknown modifier codes keep the raw value and have no inferred label.

## Inventory

`getInventory()` returns the serialized entries without deriving capacity. Fixture result: **96 serialized slots**, 2 occupied (`itm_smoked_fish` at slot 7 and `itm_book_wound_treatment_reference` at slot 8), and 94 `-1` empty rows. `usableCapacity` is `UNKNOWN`; the array length is not a capacity claim.

`Item._1` is exposed as `itemField1Raw`, not quantity. The resolver does not calculate stack sizes or apply Inventory Management capacity rules. This follows `docs/v2/11-save-mapping-validation.md` and the `NEEDS_RESEARCH` Native capabilities.

## Equipment

The output preserves schema field mapping:

| Resolver slot | Save path suffix |
|---|---|
| `weapon_1` … `weapon_4` | `item_0` … `item_3` |
| `head` | `head` |
| `body` | `body` |
| `gloves` | `gloves` |
| `foot` | `foot` |
| `horse` | `horse` |
| `food` | `food` |

Each slot uses the same item-reference/modifier/raw-field contract as inventory rows. Fixture observations include hunting crossbow, bolts, rusty medieval sword, battered round shield, sturdy linen tunic, woolen hose, and swaybacked saddle horse. The `food` entry reports `module.ini.disable_food_slot` separately; a configured disabled value is not represented as an engine runtime proof. All other equipment fields are marked conditional because their schema presence does not establish game-side activation.

## Non-goals / evidence

No inventory or equipment mutation exists. Item amount/stack behavior, usable capacity, modifier gameplay effects, hit-point meaning by item kind, and food-slot runtime behavior remain unverified. Mappings rely on WP-01.3 `SAVE_VERIFIED` for the `-1` sentinel, schema field paths, compiled item order fingerprints, and `src/js/enums.js:gameEnums.ItemModifier`; no game was launched.
