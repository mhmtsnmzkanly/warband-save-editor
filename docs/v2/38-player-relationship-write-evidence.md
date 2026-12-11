# WP-03.3 — Player Relationship Write Evidence

## Source scope

Evidence was checked against `mb_warband_module_system_1171.zip`, Module System 1.171, especially `Module_system 1.171/module_constants.py`, `module_scripts.py`, `header_operations.py`, `module_dialogs.py`, and `module_game_menus.py`. The Native fixture is `tests/fixtures/native_sav_and_module/sg00.sav` with its compiled troop table. The fixture/profile remains `PARTIAL_MATCH`; `module.ini` identifies Calradia while WMMX identifies Native. Matching troop IDs do not prove save provenance or identical scripts.

## Stored value and script behavior

| Concept | Native source | Save mapping | Evidence |
|---|---|---|---|
| Player identity | `trp_player`, compiled through `ID_troops.py` | resolved troop row | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED |
| Stored player-to-character base relation | `slot_troop_player_relation = 22` | `troops[target].slots[22]`, serialized as signed 64-bit slot | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED |
| Target reputation type | `slot_lord_reputation_type = 52` | `troops[target].slots[52]` | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED |
| Player honor | `player_honor` in `module_variables.py` | global variable resolved by symbolic ID | SOURCE_VERIFIED, SCHEMA_VERIFIED, SAVE_VERIFIED |

`script_troop_get_player_relation` reads reputation, base slot, and honor. It subtracts 3 for `lrep_quarrelsome`; adds `player_honor / 3` for upstanding and good-natured characters; and adds `player_honor / 5` for martial characters only when honor is negative. It then adds the components and invokes `val_clamp(..., -100, 101)`.

`header_operations.py` documents `val_clamp` as `max(min(dest, upper_bound - 1), lower_bound)`. Therefore the source call’s output domain is `[-100, 100]`. This source-level domain is used to reject out-of-domain direct edits; values are never silently clamped. The save schema itself stores slots as `int64`, which is a broader serialization range and is not treated as the game relation domain.

`store_div` is documented as division, but the local engine-operation declaration does not specify signed rounding. The resolver intentionally leaves effective relation unknown when honor division is non-integral. `relationship.player.setEffective` remains disabled because runtime signed division behavior and its inverse have not been verified in Warband.

## Native change helper and target exclusions

`script_change_player_relation_with_troop` accepts a troop and a signed difference. Its guards skip `trp_player`, the half-open `soldiers_begin..soldiers_end` range (`trp_farmer` through before `trp_town_walker_1`), the `-1` sentinel, and a zero difference. Otherwise it reads the current effective value, adds the difference to the stored base slot, clamps with `val_clamp(..., -100, 101)`, and writes slot 22.

When the value is written, the script may unlock the `OLD_DIRTY_SCOUNDREL` achievement if the new base is at most -50. It recalculates effective relation; if that differs, it displays an increase/decrease message. If the target is `$g_talk_troop`, it updates `$g_talk_troop_relation` and calls `script_setup_talk_info`. It then calls `script_update_troop_notes`. The zero difference, self, soldier and sentinel guards mean these calls may have no relation write at all.

Native calls this helper from quest rewards and penalties, dialogue, game menus, and a wrapper used for player/character relation changes. Those contexts provide gameplay effects beyond the stored field. The application does not invoke those scripts or reproduce their context-dependent consequences. A direct save edit is therefore not described as gameplay-equivalent.

## Write eligibility implemented

The bundled `relationships.player-base-write` capability requires a Native profile, matching troop-table and `trp_player` evidence, and controlled edit/reparse, undo/redo and export evidence. Per-target checks then verify player identity, troop namespace/index, non-self target, current resolver classification, exclusion of regular soldiers/system troops, presence of a supported role tag, a present target record, an existing slot 22, `int64` value type and schema path. Slot arrays are never extended. `MISMATCH` and `UNKNOWN` profiles are rejected. `PARTIAL_MATCH` retains its warning and is not upgraded.

Role gating is intentionally narrower than the Native script’s raw implementation guard. Supported targets are resolver-classified characters (rulers, lords, companions, ladies, claimants, and supported NPC candidates); a hero flag alone is insufficient. This avoids exposing arbitrary troop records as relationship targets. The fixture includes role candidates such as `trp_town_1_merchant` whose slot array does not reach slot 22; the UI lists the record but disables editing rather than extending its slots.

## Validation result and remaining limits

The real Native fixture confirms the symbolic player, target records, slot mapping and the existing zero base values for tested targets. Controlled application tests cover a Native companion and other synthetic eligibility cases. The target slot’s exact element path is reported by parsed byte ranges; unrelated slots/records are compared independently. These are save-pipeline tests, not game-runtime tests.

No `IN_GAME_VERIFIED` evidence exists. Required follow-up evidence: open an exported save in Warband, inspect a changed target relation in dialogue/notes, exercise a native relation change on the same target, then save/reopen and compare. To settle effective relation, a Native campaign must include positive and negative honors that are not divisible by 3 or 5 for upstanding, good-natured and martial targets, with observed effective values.
