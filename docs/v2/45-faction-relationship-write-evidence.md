# WP-03.5 — Faction Relationship Write Evidence

## Scope and source

This package adds **direct save-data edits** for an explicitly selected faction pair. It does not port diplomacy or claim parity with the engine operation `set_relation`.

Research used Native Module System 1.171 from `mb_warband_module_system_1171.zip`:

- `Module_system 1.171/header_operations.py`: `set_relation` operation 1270 and `store_relation` operation 2190 expose faction pair operations, but the header declarations do not document their numeric scale, float conversion, symmetric storage behavior, or bounds.
- `module_scripts.py:script_change_player_relation_with_faction` (around line 24554) reads a relation to `fac_player_supporters_faction`, adds an integer difference, and writes the result to both `fac_player_faction` and `fac_player_supporters_faction` against the target faction. It also awards an achievement at the observed threshold, displays feedback, and updates notes.
- `module_scripts.py:script_change_player_relation_with_faction_ex` (around line 24605) changes the two player faction entries and propagates relation changes to active kingdoms according to their pair relations. It updates faction notes.
- `module_scripts.py:script_set_player_relation_with_faction` (around line 24589) derives a difference and calls the player faction helper.
- `module_scripts.py:script_diplomacy_start_war_between_kingdoms` (around line 24852) edits kingdom relation and also changes player relations, policy/log state, notifications, AI recalculation and quest-related state.
- `module_scripts.py:script_diplomacy_start_peace_between_kingdoms` (around line 25221) edits a kingdom relation and also exchanges prisoners, adjusts player relations, lifts sieges, handles quests, truces and notifications.
- `module_scripts.py:script_player_join_faction` (around line 31283) changes `$players_kingdom`, supporter-faction state, player relations, held centers, quests and other state.
- `module_constants.py`: `slot_faction_leader = 11`, `slot_faction_state = 21`, and `sfs_active = 0` identify separate political state, not a relation scale.

## Serialized evidence

`src/js/records.js` defines `Faction.relations` as an array of Float32 values with one element per compiled faction. `src/js/game/resolvers/relationships.js:createRelationshipResolver().getFactionRelation()` reads A→B and B→A independently, preserves asymmetry, and does not interpret values as war/peace.

For `tests/fixtures/native_sav_and_module/sg00.sav` (game version 1174, module version 0, 34 factions), all 1,156 relation entries are finite and the observed extrema are -1 and +1. The Native fixture's pair entries are symmetric. This is **SAVE_VERIFIED for that fixture only**. The fixture/module identity remains `PARTIAL_MATCH`: `module.ini` says `Calradia`, while WMMX metadata says `Native`.

The apparent relationship between engine integer relation values and normalized serialized Float32 values (including a possible factor of 100) is **INFERRED**, not established from the Module System operation declarations or a live engine. Therefore the action accepts and writes raw save values within the fixture-observed `[-1, 1]` range and labels them as stored Float32 values. It does not offer an engine-scale conversion. This bound is conservative for the inspected reference, not a universal mod guarantee.

## Write rules

`src/js/game/actions/faction-settlement.js` verifies Native profile selection, faction table fingerprint dependency, distinct valid indices, present relation rows, both matrix entries, editable Float32 schemas, finite values, and the observed raw value range. Pair Set writes both directions in one `EditorSession.applyAtomicBatch` transaction. Add/Subtract are allowed only if the pair starts exactly symmetric. Explicit Set can intentionally normalize an asymmetric pair; there is no automatic repair. Float32 `Math.fround` is applied in the plan so preview, stored value, undo and redo agree.

The generic pair editor lets the user explicitly select any faction pair, including `fac_player_faction` or `fac_player_supporters_faction`. Those are distinct records. It does not infer player kingdom membership, choose which player record Native mechanics would use, or update related player records. The app does not expose a combined “player faction relation” action.

Direct pair editing is not equivalent to Native `set_relation`, and does not run achievement, note refresh, notification, active-kingdom propagation, political membership, war/peace, truce, quest or AI effects. No diplomatic action is implemented.

## Evidence status

| Claim | Evidence |
|---|---|
| Float32 matrix schema and both directional paths | SCHEMA_VERIFIED |
| Native source player relation helper and side effects | SOURCE_VERIFIED |
| Fixture values finite, pair symmetry, observed `[-1,1]` extrema | SAVE_VERIFIED (fixture only) |
| Direct selected matrix entries serialize/reparse | ROUNDTRIP_VERIFIED, EDIT_REPARSE_VERIFIED |
| Undo/redo and worker export pipeline | UNDO_REDO_VERIFIED, EXPORT_VERIFIED |
| Engine operation scale/conversion and runtime symmetry | INFERRED / UNKNOWN |
| Warband in-game result | Not tested; no IN_GAME_VERIFIED |

The full fixture identity and version record is in [10-native-fixture-inventory.md](10-native-fixture-inventory.md); compatibility caveats are in [18-profile-compatibility-results.md](18-profile-compatibility-results.md).
