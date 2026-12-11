# WP-02.4 — Player Character Actions

## Supported action IDs

| Action | Parameters | Stored path | Capability |
|---|---|---|---|
| `player.setGold`, `player.addGold`, `player.subtractGold` | `value` | `troops[trp_player].inventory.gold` | `player.gold` |
| `player.setAttribute`, `player.addAttribute`, `player.subtractAttribute` | `attribute` allowlist + `value` | `troops[trp_player].attributes.<attribute>` | `player.attributes` |
| `player.setAttributes` | strength, agility, intelligence, charisma | Four attribute paths | `player.attributes` |
| `player.setAttributePoints`, `player.addAttributePoints` | `value` | `troops[trp_player].attribute_points` | `player.attribute-points` |
| `player.setSkillPoints`, `player.addSkillPoints` | `value` | `troops[trp_player].skill_points` | `player.skill-points` |
| `player.setProficiencyPoints`, `player.addProficiencyPoints` | `value` | `troops[trp_player].proficiency_points` | `player.proficiency-points` |
| `player.setAvailablePoints` | three point values | The three unused-point paths | All three point capabilities |
| `player.setRenown`, `player.addRenown`, `player.subtractRenown` | BigInt-compatible `value` | Troop slot resolved from `nativeProfile.slots.troop.renown` | `player.renown` |
| `player.setHonor`, `player.addHonor`, `player.subtractHonor` | BigInt-compatible `value` | `global_variables[module.variables[player_honor].index]` | `player.honor` |
| `player.setRightToRule`, `player.addRightToRule`, `player.subtractRightToRule` | BigInt-compatible `value` | `global_variables[module.variables[player_right_to_rule].index]` | `player.right-to-rule` |
| `player.setReputation` | renown, honor, rightToRule | All three reputation paths | All three reputation capabilities |

The UI offers direct gold setting, subtraction and +1,000/+10,000/+100,000 shortcuts; attribute set and ±1 controls; a four-attribute preview; grouped point and reputation previews; +1 shortcuts for each unused point pool; and reputation increase/decrease shortcuts. Honor previews explain that calculated character relations may be affected. All changes use the shared action registry, planner, executor and existing EditorSession history.

## Numeric and serialization limits

- Gold is constrained by the schema's `uint32` range, 0 through 4,294,967,295. Subtraction below zero and addition overflow fail without wrap-around.
- Attributes and available points retain their schema `int32` range. No unverified in-game maximum is imposed, and increasing an attribute does not spend available points.
- Renown is stored in the existing signed `int64` slot representation. Honor and right to rule use their existing signed `int64` global values. Values remain `BigInt`; honor may be negative. Serialized type limits are not presented as verified gameplay limits.
- `add*` and `subtract*` action amounts must be non-negative; the stored result can still be negative where the field schema permits it (for example honor).
- Skills and proficiencies remain read-only because their module-specific write rules and safe update coverage are insufficient.
- Level, experience, health, name, appearance, faction and marriage actions are out of scope.

## Compatibility and known limits

Native fixture edits are conditional under `PARTIAL_MATCH`. Required ID fingerprints and symbol resolution are rechecked per action. Native actions fail closed under `MISMATCH`, `UNKNOWN`, missing capability evidence, unresolved player identity, missing slots/variables, or unavailable schema paths. Big Diff is not treated as Native. The module.ini/WMMX name mismatch remains visible.

`EDIT_PIPELINE_VERIFIED`, `UNDO_REDO_VERIFIED`, and `EXPORT_VERIFIED` describe the controlled serialization/edit pipeline only. They do not establish how Warband responds in an actual campaign. No action here is `IN_GAME_VERIFIED`.
