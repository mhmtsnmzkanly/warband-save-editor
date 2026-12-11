# WP-04.1 — Kingdom Political Membership Evidence

## Sources examined

The source archive `mb_warband_module_system_1171.zip` was present in the workspace. The archive is the upstream Native Module System 1.171 source set (`Module_system 1.171/`). The inspected source version is **1.171**; the save fixture is game version 1174/module version 0. These are distinct version facts. The Native fixture remains `PARTIAL_MATCH` because its module configuration identity is `Calradia` while its WMMX identity is `Native`.

Relevant source files and verified symbols:

| Source | Verified behavior |
|---|---|
| `module_constants.py` | `kingdoms_begin = fac_player_supporters_faction`, `kingdoms_end = fac_kingdoms_end`, `npc_kingdoms_begin = fac_kingdom_1`, faction state enum `sfs_active=0`, `sfs_defeated=1`, `sfs_inactive=2`, `sfs_inactive_rebellion=3`, `sfs_beginning_rebellion=4`; slots leader 11, marshal 8, state 21; troop occupation 2, leaded party 10, original faction 14; center owner 7, village bound center 120. Party center symbolic boundaries are `p_town_1` → `p_castle_1` → `p_village_1` → `p_salt_mine`.
| `module_factions.py`, `ID_factions.py` | Faction symbols are ordered by the compiled module; Native's player faction, supporters faction, six NPC kingdoms, end marker and non-kingdom faction groups are distinct symbols.
| `module_troops.py`, `process_troops.py`, `ID_troops.py` | Source troop tuple field `troop[6]` is written as the eighth whitespace token in `troops.txt`. This is static compiled-module starting faction data.
| `module_parties.py`, `process_parties.py`, `ID_parties.py` | Party faction and center identity are compiled separately from save party owner slots; symbolic center intervals are source-defined.
| `module_scripts.py` | `player_join_faction`, `player_leave_faction`, `activate_player_faction`, `deactivate_player_faction`, `change_troop_faction`, `give_center_to_faction_aux`, `give_center_to_lord`, and `appoint_faction_marshall` touch multiple persistent fields and related entities.
| `header_operations.py` | The getter operation is named `store_troop_faction` (alias `store_faction_of_troop`, opcode 2173); the setter is `troop_set_faction` (1550). Party faction getter/setter are `store_faction_of_party` (2204) and `party_set_faction` (1620). There is no literal `troop_get_faction` operation name in this header.

## Faction data is not one identity

The compiled troop row's `staticFactionIndex`, saved `Troop.inventory.faction_id`, Native `slot_troop_original_faction`, occupation, led-party faction, center faction and center owner are independent values. The module parser now reads the static troop faction token, and `CharacterResolver.staticIdentity.moduleFaction` exposes it as compiled-module evidence. `currentFaction` remains a conditional save candidate. `Party.faction_id` is territory alignment/control evidence; `slot_town_lord` is an owner link. Neither party field establishes a troop's current political membership.

Native source operations confirm that scripts can read and write a troop faction. They do not establish, on their own, that a save schema field is the current political identity in every version, mod, and campaign state. There are no before/after faction-transition save pairs in the available real fixtures. Therefore this release reports stored and static faction candidates but does not produce confirmed vassal membership.

## Political transition side effects

- `player_join_faction` updates `$players_kingdom`, player/supporters faction state and relation data, and can change center ownership/alignment, spouse faction, quests, prisoners and related notes.
- `activate_player_faction` changes supporters faction state, leader and player kingdom linkage, with center, name/banner, relation and political consequences.
- `player_leave_faction` clears/changes player kingdom linkage and handles fiefs, spouse, relations and related campaign state.
- `change_troop_faction` is broader than a field assignment: it can remove marshal status, touch political issue/stance slots, troop titles and recruitment fields, party allegiance, center ownership/alignment, dependent villages/farmer parties, ladies, lead parties, prisoners, quests, notes and AI-related state.
- `give_center_to_faction_aux` updates center faction/owner-related state and propagates faction to bound villages/farmer parties. `give_center_to_lord` coordinates owner and faction logic.
- `appoint_faction_marshall` writes the faction marshal slot and may change party flags and relations.

These scripts are source evidence, not a JavaScript implementation. WP-04.1 adds no political mutation or gameplay-equivalent action.

## Fixture coverage and unanswered campaign questions

The only genuine campaign save available is `tests/fixtures/native_sav_and_module/sg00.sav`. Its saved player troop faction is `fac_player_faction` (index 13); `players_kingdom` is zero; `fac_player_supporters_faction` is inactive with player as leader. Those facts do **not** prove that the player is politically independent. The six NPC kingdom faction states are active and each has a valid explicit leader. Every observed Native lord/lady save faction is reported as a candidate only.

No real fixtures currently cover: joining a kingdom, leaving a kingdom, founding a player kingdom, an NPC lord changing factions, a companion promoted to lord, ruler replacement, marshal appointment, a defeated kingdom, or center transfer before/after. Synthetic tests validate defensive behavior, not campaign semantics. Genuine transition save pairs are still required to promote membership claims.

Evidence labels are kept separate: source mappings are `SOURCE_VERIFIED`; compiled/save path mapping is `SCHEMA_VERIFIED`; values below are `SAVE_VERIFIED` for this one fixture; ID order is not save provenance; no `IN_GAME_VERIFIED` claim is made.
