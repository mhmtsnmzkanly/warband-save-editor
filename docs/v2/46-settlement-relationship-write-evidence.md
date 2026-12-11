# WP-03.5 — Settlement Relationship Write Evidence

## Native source mapping

- `module_constants.py` defines `slot_center_player_relation = 26` and party type constants for castles, towns and villages.
- `module_scripts.py:script_change_player_relation_with_center` (around line 24514) reads and writes that party slot, adds the requested difference and calls `val_clamp` with `-100, 100`. The operation declaration in `header_operations.py` documents `val_clamp` as an exclusive upper bound: `max(min(value, upper - 1), lower)`. This source path therefore yields stored values `[-100, 99]`.
- The same script checks for relation `<= -50`, displays an increase/decrease message, updates volunteer troops for a village, and refreshes talk state when the current talk troop is a village elder or mayor. These are gameplay effects beyond the stored field.
- The helper accepts a center party and does not itself check its type before accessing slot 26. The inspected fixture has profile-resolved Native center groups `$p_towns`, `$p_castles`, `$p_villages`; however, because this package requires separate write proof for castle behavior and call sites/fixture do not establish a castle campaign case, castle writes remain disabled.

No direct write in this package changes owner, faction, prosperity, production, bound center or the settlement owner's character relation. Settlement relation is the center-side player relation, not owner relation, loyalty, prosperity or ownership.

## Production mapping and guards

`src/js/game/resolvers/relationships.js:getSettlementRelation()` resolves the compiled party symbol, confirms it belongs to Native `$p_centers`, checks the saved optional party record is present, reads the profile party-type slot, and reads the profile-defined relation slot. The action uses that result and the Native profile mapping; it does not hardcode a UI-side semantic slot. The serialized edit path is `parties.items[index].slots[26]` (the binary field-range path is `parties.index.slots`).

`src/js/game/actions/faction-settlement.js:evaluateSettlementRelationWriteEligibility()` independently checks Native profile, matched `table:parties`, write capability evidence, active context, valid module/save reference, present optional party record, town/village type, existing slot and editable int64 schema. It never extends a short slot array. Absent, mobile, system and castle records are unavailable.

`relationship.settlement.setBase`, `relationship.settlement.addBase`, and `relationship.settlement.subtractBase` reject values outside `[-100,99]`; they do not clamp. `setBase` to zero provides the reset operation. Add/Subtract parse integer strings to BigInt, preserve int64 precision and reject negative adjustments, overflow and no-op values.

## Evidence status

| Claim | Evidence |
|---|---|
| Slot 26 source mapping and Native town/village groups | SOURCE_VERIFIED, SCHEMA_VERIFIED |
| Fixture party presence, type and stored value | SAVE_VERIFIED for tested records |
| Script bounds `[-100,99]` via `val_clamp` exclusive upper bound | SOURCE_VERIFIED |
| Controlled direct town/village edit and parse | ROUNDTRIP_VERIFIED, EDIT_REPARSE_VERIFIED |
| Undo/redo, rollback through editor pipeline, worker export | UNDO_REDO_VERIFIED, EXPORT_VERIFIED |
| Castle direct-write campaign validity | UNKNOWN; deliberately disabled |
| Native helper's full runtime effects / in-game behavior | SOURCE_VERIFIED for listed source operations; no IN_GAME_VERIFIED |

The available save is the `sg00.sav` Native-labeled fixture described in [10-native-fixture-inventory.md](10-native-fixture-inventory.md). It is not a complete campaign-state fixture set.
