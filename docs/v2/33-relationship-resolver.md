# WP-03.1 — Relationship Resolver

`createRelationshipResolver(context)` in `src/js/game/resolvers/relationships.js` exposes read-only, demand-driven relation lookups:

- `getPlayerRelation(troopReference)` — player-specific base slot plus separately reported reputation/honor components and a cautiously calculated effective value where the arithmetic is exact.
- `getCharacterRelation(source, target)` — the Native player special case or independently read pairwise slots in both directions.
- `getFactionRelation(source, target)` — the two float32 matrix entries, kept directional.
- `getSettlementRelation(partyReference)` — profile-confirmed Native center type and `slot_center_player_relation`.
- `getRulerRelation(lordReference)` — candidate troop faction, active faction state, leader reference, and pair relation; it does not invent a liege slot.

References are resolved in their own namespace. Invalid IDs, absent party records, unavailable slot arrays and missing slot entries have separate results; a missing slot is never zero-filled or appended. Resolver calls do not mutate game state or EditorSession history. Each lookup reads the active context, so edit/undo/redo changes are visible and context replacement invalidates old resolver instances.

## Player relation

Native `module_scripts.py:troop_get_player_relation` starts at `Troop.slots[slot_troop_player_relation]`, adds `-3` for `lrep_quarrelsome`, and adds honor/3 for upstanding or good-natured characters. With negative honor it also uses honor/5 for martial characters. The resolver reports these sources separately. It computes an effective integer only when any division is exact and the unclamped result stays inside `[-100,100]`, so the unresolved `store_div` rounding and `val_clamp` boundary cannot affect that result. Otherwise effective relation is `UNKNOWN`; the source arguments `-100,101` are not advertised as a UI range. The saved base value remains available independently.

## Pairwise character relation

Native `slot_troop_relations_begin=0` indexes each direction by the other troop's ID. The resolver requires both IDs to be at or above the profile's `troop_slots_reserved_for_relations_start=165`, verifies character evidence, checks both actual slot-array bounds, and returns `source→target` and `target→source` independently. The player is routed to the player-specific helper instead. An asymmetry is reported as-is. This respects Native's comment that lower slots are reserved for other troop fields and that the relation start depends on ID ordering.

## Factions, rulers and settlements

Faction matrix rows are separate ordered entries and retain float32 values. Equality in the fixture is only an observation, not a general symmetry guarantee or a full war/peace interpretation. A ruler relation requires a current hero occupation candidate, a valid stored faction candidate, active faction state and a valid leader reference. All results stay conditional where political membership is not independently proven. A center relation is not the player's relation to the center owner.

BigInt slot/global values stay BigInt until a value is specifically required to be a safe troop/faction index or an integer relation number. Conversion outside the safe integer range returns unknown/invalid rather than losing precision.
