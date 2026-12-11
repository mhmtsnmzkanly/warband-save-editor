# WP-04.3 — Nobility and Kingdom Write Evidence

## Scope and evidence

This audit uses the Native Module System 1.171 source archive and the repository's `tests/fixtures/native_sav_and_module/sg00.sav` plus matching compiled Native tables. The current fixture/profile evaluation remains `PARTIAL_MATCH`: `module.ini` identifies `Calradia`, WMMX labels the reference `Native`, and matching ID sequences do not prove script or save provenance. No finding is `IN_GAME_VERIFIED`.

Evidence categories retain the project meanings: source behavior, schema mapping, fixture observation, round-trip, controlled edit/reparse, undo/redo and export are independent claims. Direct save-field edits below are not presented as Native gameplay-equivalent actions.

## Character edit candidates

| Field | Stored path | Target evidence and guards | Decision |
|---|---|---|---|
| Gold | `troops[i].inventory.gold` | Troop table symbol/index match; verified hero identity and supported hero/nobility role; field present; uint32 value without wrap-around; Native troop-table dependency and edit-pipeline capability | Enabled for eligible non-player heroes as `character.setGold`, `character.addGold`, `character.subtractGold` |
| Attributes | `troops[i].attributes.{strength,agility,intelligence,charisma}` | Same hero and compatibility checks; allowlisted fields; serialized int32 range; every target field must exist | Enabled as `character.setAttribute`, `character.setAttributes`; this does not spend points or run level-up logic |
| Renown | `troops[i].slots[slot_troop_renown]` | Profile resolves Native slot symbolically; slot array and BigInt int64 element must exist; no extension of a short slot array | Enabled as set/add/subtract direct stored edits |
| Name override | Conditional `troops[i].name` and related name fields | `Troop.renamed` controls whether name fields are serialized. Native `troop_set_name` call sites use the engine operation; this fixture has no NPC with a saved renamed override to establish a safe creation transition | Registered only as an evidence-gated candidate; currently disabled because no `characters.name` edit capability exists. Missing conditional fields are never created |
| Level, experience, health, skills, proficiencies, personality, honor, right to rule | Multiple paths / slots | Readable mappings do not establish NPC write semantics; honor/right-to-rule are player-specific | Read-only; no actions |

`src/js/game/actions/nobility-kingdom.js` implements field-specific eligibility. It requires active context identity, Native profile, compatible status (not `MISMATCH`/`UNKNOWN`), `table:troops`, a compiled symbol/index match, hero status and supported role. It rejects `trp_player`, regular soldiers and system troops. Each requested save field and capability must be present. A partial match remains conditional and supplies warnings.

The compiled `module_troops.py` troop definition and its faction are static starting definitions. The save's `Troop.inventory.faction_id` is only a faction candidate; it does not establish current vassal membership. No action edits faction, occupation, personality, party, properties or related characters.

## Faction saved name

`Faction` records contain `name` and `renamed` fields in the save schema (`src/js/records.js`). Native Module System `header_operations.py` defines `faction_set_name`; Native call sites in `module_presentations.py` (player kingdom naming) and `module_dialogs.py` (rebellion faction naming) set a runtime faction name. `kingdom.setName` directly writes the selected save record's `name` and `renamed=true` as one atomic EditorSession action. It preserves the compiled symbolic faction ID and module name. It does not invoke `faction_set_name`, rebuild faction identity, or prove all in-game display behavior.

The action requires a Native kingdom-family identity resolved through the compiled faction table, a matching faction-table fingerprint, the `kingdom.name` edit pipeline capability, both save fields, and a non-empty bounded string without control characters. Encoding and serialization are exercised by a CP1252-representable fixture edit and reparse. No `IN_GAME_VERIFIED` claim is made.

## Native political actions deliberately not enabled

`module_scripts.py`'s `appoint_faction_marshall` is not a one-slot operation. Besides `slot_faction_marshall`, it updates old/new marshal party flags, relationship values, lord/ruler relations and campaign/quest state at relevant call sites. Exact applicability depends on current political membership and party/campaign context, which the available fixture does not validate. Therefore `kingdom.assignMarshal` and `kingdom.removeMarshal` are not registered.

Ruler changes are embedded in rebellion and kingdom-transition flows, not a self-contained leader-slot edit. Source call sites coordinate faction state, membership/occupation, party and fief context, AI/political globals, and rebellion outcomes. `kingdom.replaceRuler` is not registered.

`change_troop_faction` (Native `module_scripts.py`) has broad side effects including marshal state, issue/renown/title slots, party/fief ownership, village links, ladies and prisoners. It is outside scope and remains unavailable.

## Sources

- `mb_warband_module_system_1171.zip`, Module System 1.171: `module_constants.py` (`slot_troop_renown`, faction leader/marshal/state, occupation); `header_operations.py` (`troop_set_name`, `faction_set_name`); `module_troops.py`; `module_scripts.py` (`appoint_faction_marshall`, `change_troop_faction`, rebellion transitions); `module_presentations.py`; `module_dialogs.py`.
- `src/js/records.js`: conditional troop names, troop inventory and attributes, faction saved name/renamed schema.
- `src/js/game/profiles/native.js`: Native slots, capability evidence.
- `docs/v2/53-kingdom-political-membership-evidence.md`, `docs/v2/59-kingdom-management-action-readiness.md`.
- `tests/nobility-kingdom-actions.test.js`: controlled edit/reparse/undo/redo tests.
