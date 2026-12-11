# WP-02.5 — Item Catalog

## Data source and parser

The catalog is built from the selected module's complete `item_kinds1.txt` table (`module.entities.item_kinds`), not from the player's current 96 serialized inventory records. `src/js/module.js:parseModuleFile` parses the static `itemsfile version 3` row fields and skips merchandise-faction and simple-trigger subrecords. The compiled row layout follows `Module_system 1.171/process_items.py:write_items`; source symbols and bit definitions are in `module_items.py`, `header_items.py`, and `header_item_modifiers.py`.

Each item definition exposes index, symbolic ID, display name, mesh variants, 64-bit flags and capabilities as `BigInt`, value, allowed modifier mask as `BigInt`, weight, abundance, armor values, difficulty, static hit points, speed/missile speed, weapon length, definition max-ammo and encoded thrust/swing damage. Damage values are decoded using the source `ibf_damage_mask` and `iwf_damage_type_bits`; both decoded amount/type and raw encoded value are shown. This is module-definition metadata. It is not copied into a save `Item` record and does not explain that record's `_1` or `hit_points` fields.

## Catalog API

`src/js/game/items/catalog.js:createItemCatalog(module)` returns a read-only catalog with `getByIndex`, `getById`, and `search({ query, category, sort, includeSystem })`. Search supports name and symbolic ID; sorting supports name, compiled index and price. `classifyItem` uses the low six compiled item flag bits for `itp_type_*` and the Native `itp_food` flag to distinguish food from other goods. Unknown types remain `unknown`. The UI excludes only the source-identified `itm_no_item` row by default; whether other mod items are placeholders remains unknown and is shown as a limitation.

Modifier choices use the compiled item's modifier bitmask and Native `imodbit_*` numeric assignments. `imod_plain` (save value 0) remains available as the unmodified state; other modifiers are filtered by their source bit. Unknown save modifier bytes remain untouched by actions.

## Item categories and equipment checks

The type mapping follows `header_items.py:itp_type_*`: horse; one-/two-handed weapon; polearm; arrows/bolts/bullets; shield; bow; crossbow; thrown; goods; head/body/foot/hand armor; pistol/musket; animal; and book. `itp_food` refines goods into food. No item name or index heuristic is used. Equipment checks compare the parsed category to head/body/glove/foot/horse/food slots. Weapon slots accept the known weapon, shield, firearm and ammunition categories. These are structural restrictions, not proof of runtime usability, character requirements, or animation behavior. A configured `disable_food_slot=1` blocks the equip operation.

## Evidence and limitations

- `SOURCE_VERIFIED`: compiled row and bit definitions match Module System 1.171 source.
- `SCHEMA_VERIFIED`: save `Item` remains the existing four-field schema; no serializer change was made.
- `SAVE_VERIFIED`: Native fixture item references and the `-1` empty sentinel are documented in `docs/v2/11-save-mapping-validation.md`.
- Catalog parser covers Native and Big Diff module table fixtures. It does not parse item trigger operations into executable or semantic metadata; it skips their serialized lines after validating the count.
- `Item._1` quantity/stack meaning, save hit-point meaning, usable inventory capacity, and runtime equipment behavior remain unresolved.
- No new item is spawned from static metadata. The UI explicitly keeps “Add item” unavailable until capacity and safe save-record defaults are established.

No `IN_GAME_VERIFIED` status is assigned.
