# WP-04.1 — Kingdom Territory and Relationship Mapping

## Territory association versus personal ownership

Center candidates come from profile symbolic ranges `p_town_1`–`p_castle_1`, `p_castle_1`–`p_village_1`, and `p_village_1`–`p_salt_mine`, verified against Native `module_constants.py` and `module_parties.py`. Each candidate must map to an existing save party record. Absent records are listed separately and excluded from active territory results. Static group kind and dynamic `slot_party_type` values are reported side by side; disagreement becomes a conflict and neither source is silently preferred.

`Party.faction_id` provides the save-side territory faction candidate. `slot_town_lord` (Native slot 7) is a separate owner link; `-1` is `stl_unassigned`, while -2 and -3 are reserved-player owner sentinels, not troop indices. Village `slot_village_bound_center` (120) is an additional party reference and not direct ownership. Invalid references remain visible. No owner/faction mismatch is corrected.

The Native `give_center_to_faction_aux` and `give_center_to_lord` scripts show that transfers may coordinate owner, faction, dependent village/farmer-party alignment, notes, and other campaign data. The resolver only reads current fields. It is not an ownership resolver or transfer action.

## Ruler relations

`getRulerRelationship(troopReference)` uses the existing Character and Relationship Resolver APIs. It follows a conditional chain: character role → stored current faction candidate → Native kingdom-family classification → explicit faction leader link → existing player-special or non-player pair relation resolver. It preserves both directions and the resolver's status. It is not called loyalty and does not infer political membership from the stored faction candidate. Invalid/inactive leader links remain conditional or unavailable rather than being replaced with a static source ruler.

## Faction relationships

`getRelationships(factionReference)` returns raw source→target and target→source Float32 values from the existing faction matrix resolver for other kingdom-family entries. Asymmetry is retained. No conversion to engine operation scale is applied, and a negative value is not labeled war. The underlying relationship result supplies source paths, symmetry and compatibility.

## Native fixture values

For the available `sg00.sav` and its selected Native reference tables (compatibility `PARTIAL_MATCH`):

| Faction | State | Ruler link | Marshal | Territories (town/castle/village) |
|---|---|---|---|---:|
| `fac_player_supporters_faction` | inactive | player (`trp_player`) | player (`trp_player`) | 0 / 0 / 0 |
| `fac_kingdom_1` | active | `trp_kingdom_1_lord` | unassigned | 4 / 10 / 24 |
| `fac_kingdom_2` | active | `trp_kingdom_2_lord` | unassigned | 4 / 8 / 18 |
| `fac_kingdom_3` | active | `trp_kingdom_3_lord` | unassigned | 4 / 7 / 14 |
| `fac_kingdom_4` | active | `trp_kingdom_4_lord` | unassigned | 3 / 7 / 15 |
| `fac_kingdom_5` | active | `trp_kingdom_5_lord` | unassigned | 3 / 8 / 19 |
| `fac_kingdom_6` | active | `trp_kingdom_6_lord` | unassigned | 4 / 8 / 20 |

All 180 center candidates are present in this fixture; their dynamic types match the static center ranges. Resolver aggregation finds no owner-versus-stored-troop-faction candidate discrepancies among the reported territories. This is one fixture observation, not a campaign-wide invariant. The six NPC kingdoms have 21 lord-role candidates and 21 other candidate characters each based on stored faction/occupation evidence; none is promoted to confirmed membership. The supporters faction has no such candidates. Six centers use the unassigned owner sentinel (cross-check: `docs/v2/12-relationship-validation.md`).
