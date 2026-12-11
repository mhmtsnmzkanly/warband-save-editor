# WP-01.3 — Save Mapping Validation

## Test baseline and scope

Before adding tests, `npm test` ran the existing suite: **73 passed, 0 failed, 0 skipped** (Node 20.20.1; Playwright 1.65.1; Chromium, Firefox and WebKit flows included). Existing Native coverage already exercised parse/serialize round-trip and one header-level edit; the new tests add symbol-to-record assertions, Native player field edits, relation/short-slot scans, and Chromium worker export.

`tests/native-mapping-validation.test.js` has six source/schema/fixture tests; `tests/native-mapping-browser.test.js` covers the application export worker with a Native fixture. Targeted result: **7/7 passed**. The full post-change suite result is recorded in `CHANGELOG.md` after the final run.

The source package is Module System 1.171; the parsed save reports game_version 1174 and module_version 0. These are different version fields. Fixture identity, table counts, symbol order hashes, and WMMX notes are in `10-native-fixture-inventory.md`.

## Evidence table

| Concept / requested field | Native source → compiled symbol | Save schema path / fixture value | Validation result | Evidence |
|---|---|---|---|---|
| Player identity | `ID_troops.py trp_player`; fixture compiled troops index 0 | `game.troops[0]` | Resolve index by symbol; troop 0 is in the resolved `p_main_party` stack. No code assumes a fixed player index outside this fixture. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, test verified |
| Player party | `ID_parties.py p_main_party` | `game.parties.items[0]`, present, one stack containing troop 0; name `LunaGPT6` | Header and main-party names both `LunaGPT6`. Party index 0 is fixture evidence only. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED |
| Character name | Module `trp_player` static name; save Troop name is conditional on `renamed` | Header `player_name=LunaGPT6`; Party `name=LunaGPT6`; Troop `renamed=false`, no Troop `name` field | Name exists in header and main-party record; it is not a Troop name override in this fixture. Header/party values are separate serialized fields. | SCHEMA_VERIFIED, SAVE_VERIFIED |
| Level | Native player identity; schema has both header and Troop level | `header.player_level=1`; `troops[0].level=1` | A controlled edit of `troops[0].level` to 2 reopens as Troop level 2 while header remains 1. Serializer/editor do not synchronize them. Whether game UX expects both changed is unverified. | SCHEMA_VERIFIED, SAVE_VERIFIED, EDIT_REPARSE_VERIFIED |
| Experience | Native engine operation `troop_get_xp`; compiled module variable settings | `troops[0].inventory.experience=207`; root `player_party_troop_stacks` has 0 entries | Schema value round-trips; exact engine API semantics vs each save field are not proven. Do not conflate troop XP and stack upgrade XP. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, ROUNDTRIP_VERIFIED |
| Gold | Native `store_troop_gold` operation | `troops[0].inventory.gold=280` | EditorSession test changes to 321, reparses to 321, Undo returns to byte-identical input, Redo reproduces edited output. Browser worker export also yields 321. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, EDIT_REPARSE_VERIFIED, UNDO_REDO_VERIFIED, EXPORT_VERIFIED |
| Attributes | `header_troops.py ca_strength/agility/intelligence/charisma` | `troops[0].attributes`: Strength 9, Agility 7, Intelligence 9, Charisma 9 | Each field is schema-backed. Separate EditorSession and worker-export cases changed Strength 9→10 and 9→12 respectively; each output reparsed with its expected value. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, EDIT_REPARSE_VERIFIED, EXPORT_VERIFIED |
| Skills | `header_skills.py`, Native `sk_*` symbols and troop initialization | `troops[0].skills.*` packed bitfields; visible nonzero: trade 3, leadership 3, prisoner_management 3, persuasion 2, surgery 1, wound_treatment 1, pathfinding 1, tactics 1, riding 2, weapon_master 2, power_strike 2, ironflesh 2 | Decoded field values and packing survive round-trip. The fixture’s skill point balance is 0. Game cap/display effects not validated. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, ROUNDTRIP_VERIFIED |
| Weapon proficiencies | `header_troops.py wpt_*` | `troops[0].proficiencies`: one-handed 74.13234, two-handed 31.47059, polearm 38.36914, archery 15, crossbow 47.94118, throwing 15, firearm 0 | Float32 values retain original bit payloads on untouched round-trip. No in-game display check. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, ROUNDTRIP_VERIFIED |
| Unused points | Troop schema fields | `attribute_points=0`, `skill_points=0`, `proficiency_points=0` | Each was changed +1, serialized, reparsed; byte deltas were limited to the corresponding field range. All three participate in Undo/Redo. | SCHEMA_VERIFIED, SAVE_VERIFIED, EDIT_REPARSE_VERIFIED, UNDO_REDO_VERIFIED |
| Renown | Native `slot_troop_renown=7` | `troops[0].slots[7]=100n` | EditorSession change to 101n reparses and round-trips. No short slot array was extended. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, EDIT_REPARSE_VERIFIED, UNDO_REDO_VERIFIED |
| Honor | Native global `player_honor`, resolved by `module.variables` index 308 | `global_variables[308]=3n` | EditorSession change to 4n reparses and undoes/redoes. Global variable index is resolved by ID, not hardcoded in app logic. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, EDIT_REPARSE_VERIFIED, UNDO_REDO_VERIFIED |
| Right to rule | Native global `player_right_to_rule`, index 159 | `global_variables[159]=0n` | EditorSession change to 1n reparses and undoes/redoes. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED, EDIT_REPARSE_VERIFIED, UNDO_REDO_VERIFIED |
| Faction / kingdom state | `fac_player_faction`, `fac_player_supporters_faction`, global `players_kingdom` | Player `Inventory.faction_id=13`; `players_kingdom` index 415 has value 0 | Player faction and political kingdom are distinct values. Source membership meaning of `Inventory.faction_id` across save versions remains unverified; 0 does not prove independence. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED; semantics partly INFERRED |
| Health | Troop inventory record | `troops[0].inventory.health=48.0` (float32 bits `0x42300000`) | Parser preserves the exact float bits on untouched round-trip. Scale/lifecycle meaning not tested in game. | SCHEMA_VERIFIED, SAVE_VERIFIED, ROUNDTRIP_VERIFIED |
| Module item references | `ID_items.py`, compiled `item_kinds1.txt` | Inventory slots 7=`itm_smoked_fish`, 8=`itm_book_wound_treatment_reference`; remaining 94 have `item_kind_id=-1` | Both occupied item references resolve by compiled index. Compiled `itm_no_item` is index 0, distinct from the fixture's empty `-1` value. | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED |
| Equipment slots | `src/js/records.js EquippedItems` | `item_0..item_3`, `head`, `body`, `foot`, `gloves`, `horse`, `food` | Ten named save fields parse. Equipment IDs resolve; empty equipment refs are `-1`. Modifier enum values resolve (e.g. Sword rusty, shield battered, body sturdy, horse swaybacked). | SCHEMA_VERIFIED, SAVE_VERIFIED |

## Inventory interpretation results

The player has 96 serialized inventory entries, two occupied (indices 7 and 8), and 94 `item_kind_id=-1` entries. This is a fixed serialized layout, **not** a validated usable-slot capacity. `module.ini` has `disable_food_slot=1`, `dont_load_regular_troop_inventories=1`; Native source exposes `troop_get_inventory_capacity` and inventory-management-related rules, but no test here runs the game engine operation. Inventory Management is rank 0 in this save. Therefore available capacity and the skill-to-capacity rule remain UNKNOWN.

In this fixture all inventory `_1` bytes equal 0; equipment `_1` values also equal 0. This provides no evidence that `_1` means quantity. The enum modifier values resolve from `src/js/enums.js`; `hit_points` is retained as raw `uint16` and its meaning depends on item kind. The record's slot count, item amount, and usable capacity remain separate unknowns.

## Round-trip and integrity results

- `verifySaveRoundTrip` parsed and serialized the 3,052,790-byte fixture through `savedGameSchema`; byte comparison is exact. The result is reparsed and validates structurally.
- There are **100 existing warnings** in `validateGameModel`: 99 WMMX typed-slot enum warnings (`Value 0 is not declared` for slot enums) and 1 dangling dynamic party reference (party 85 points to absent party record 304). There are no warnings outside `SavedGame.*` paths for this module. These warnings predate edits and are not “fixed” by the tests.
- For controlled multi-field edits, the test compares original and exported bytes, maps changed offsets to the narrowest schema field range, and fails if a changed byte falls outside an edited field. Undo returns serialization to byte-for-byte input; Redo returns to the exact edited serialization.
- Chromium `file://` UI export uses the actual worker path. It changes gold and Strength only, reparses, confirms unrelated Agility and XP unchanged, confirms output round-trip, and confirms the original fixture SHA-256 did not change.
- No actual Warband runtime was launched; `IN_GAME_VERIFIED` is absent for every finding.

## Important constraints found

The save parser has no player-identity field encoded as a semantic troop ID. Identity is resolved by matching module symbol order and then checking the main-party stack. This fixture's source and compiled module ID sequences match exactly for troops, factions, parties, items, and party templates; the separately named module.ini/WMMX mismatch is recorded in the fixture inventory.

Header `player_level` and `Troop.level` are independently serialized. The current code does not keep them synchronized. A UI/editor action that changes level must decide, with further evidence, whether it should update one or both; WP-01.3 does not change production behavior.
