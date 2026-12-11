# WP-02.2 — Player Resolver

## API

`createPlayerResolver(context)` from `src/js/game/resolvers/player.js` returns a frozen API:

```js
resolver.getIdentity()
resolver.getCharacter()
resolver.getAttributes()
resolver.getSkills()
resolver.getProficiencies()
resolver.getReputation()
resolver.getPoliticalStatus()
```

Every call reads the current context snapshot and returns a status, value, source path(s), evidence, issues, and/or limitations. The API is read-only. `getIdentity()` resolves `trp_player` from `module.entities.troops`, accesses the same save troop index, resolves `p_main_party` from the static parties table, checks `game.parties.items` at that index is present, and verifies that its stack references the resolved player index. Index 0 is not a rule.

If the profile is `PARTIAL_MATCH`, the identity and fields are `CONDITIONAL`; the exact profile warnings are retained. If module IDs/fingerprints or identity structures are incompatible, Native identity is unavailable. No header name/level is accepted as identity proof.

## Name and level precedence

Display name precedence is: a stored Troop name only when `renamed === true`; current main-party name; save header `player_name`; static compiled module troop name. The result contains the candidate values and source paths; differing candidates produce an issue. These are independent serialized sources, not synchronized values.

Character output includes separate `development.troopLevel` and `development.headerLevel` fields. A mismatch is reported and neither value is changed or chosen as canonical.

## Resolved fields

| Output | Source | Capability / limit |
|---|---|---|
| Gold | `troops[index].inventory.gold` | `player.gold`; WP-01.3 edit/undo/redo/export path verified; no in-game claim. |
| Attributes | `troops[index].attributes.{strength,agility,intelligence,charisma}` | `player.attributes`; raw stored values; no max/cap rule. |
| Unspent points | `attribute_points`, `skill_points`, `proficiency_points` | Separate stored scalar values. |
| Level | `troops[index].level`, `header.player_level` | Kept separate; independent save values. |
| Experience / health | `inventory.experience`, `inventory.health` | Stored save values; no troop/party XP conflation, health scaling, or lifecycle inference. |
| Skills | Packed fields in `Troop.skills` | Profile list maps schema field order to Module System 1.171 `skl_*` IDs from `header_skills.py`; reserved slots are retained. No cap or edit rule. |
| Weapon proficiencies | `Troop.proficiencies` | Profile maps fields to `wpt_*` IDs from `header_troops.py`, including firearm. Raw float values are preserved. |
| Renown | Profile-resolved `slot_troop_renown` in troop slots | BigInt retained; out-of-range short slot array is unavailable and remains unchanged. |
| Honor / right to rule | `module.variables` symbol → `global_variables[index]` | BigInt retained; missing symbol/index is not zero. |
| Stored faction | `troop.inventory.faction_id` | Returned as a faction reference with a caveat; not asserted as current kingdom membership. |
| Player kingdom | `players_kingdom` global symbol | Raw BigInt only. In particular, zero is not interpreted as an independent ruler. |
| Native player factions | `fac_player_faction`, `fac_player_supporters_faction` compiled symbols | Static reference only; not asserted as current player allegiance. |

Native fixture observation: `trp_player` → index 0; `p_main_party` → index 0; current party stack contains the player; display name `LunaGPT6`; gold 280; attributes 9/7/9/9; points 0/0/0; troop/header level 1/1; experience 207; stored health 48; renown `100n`; honor `3n`; right to rule `0n`; stored faction ref resolves to `fac_player_faction`; `players_kingdom` is `0n` with interpretation UNKNOWN. All outputs are conditional because the fixture/module name evidence is partial.

### Sources

Save mappings use `src/js/records.js:Troop`, `Inventory`, `Skills`, `Proficiencies`, and `savedGameSchema`; Native symbol/slot/global-variable mappings and controlled field evidence are documented in `docs/v2/06-entity-identity-map.md`, `07-game-data-map.md`, `11-save-mapping-validation.md`, `13-controlled-edit-results.md`, and `17-native-profile.md`.
