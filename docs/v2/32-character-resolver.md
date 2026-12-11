# WP-03.1 — Character Resolver

`createCharacterResolver(context)` in `src/js/game/resolvers/characters.js` adds read-only troop identity, role evidence, faction candidates and family references. It reads through `getResolverSnapshot`; it neither creates a second game model nor caches derived save state. The existing Player Resolver remains the source of the player identity and display name.

## API

- `getCharacter(index | {namespace: "troops", index} | symbolicId)` returns the character record, source identity, static group identity, occupation, hero flag, faction candidates, reputation, party link, family links, compatibility and evidence.
- `query({role, staticIdentity, occupation, hero, factionIndex, symbol, name, status})` lazily examines troop rows and returns matches. It does not build a relationship matrix or retain a stale role cache.

Statuses use the shared `RESOLUTION_STATUS` values. Native records are `CONDITIONAL` under the fixture's existing `PARTIAL_MATCH`; `MISMATCH`/`UNKNOWN`, missing required table fingerprints and invalid references do not receive Native labels.

## Classification evidence

Static identity groups come from `Native.wmmx` profile ranges. `trp_npc1..16` identity is kept separate from current `slot_troop_occupation`; a companion can therefore also carry the current `lord-vassal` tag. `Player` uses `trp_player` and the existing main-party identity check. `Ruler` is derived only when a stored faction candidate resolves, its state slot is active, and its leader slot points at this troop. `Lady`, current lord occupation and claimant occupation use Native occupation constants; a female flag alone never adds `lady`.

The profile also records the Native source-defined soldier interval as symbolic boundaries (`trp_farmer` through, exclusive, `trp_town_walker_1`), so the resolver does not hard-code those numeric indexes. Merchant flag and Native town merchant groups, town mayor candidates, village elder groups, and named system/helper groups are preserved as tags. Mayor and similar static groups are labeled as candidates where the save does not establish the current dialog role. `other-npc` and `unclassified` are explicit fallbacks. Tags may overlap.

`currentFaction` is explicitly a stored candidate from the save troop inventory. It is not asserted to be live political membership. `originalFaction` comes from Native slot 14 if it resolves; `fac_no_faction` remains unknown. Since WP-04.1, the compiled `troops.txt` parser also exposes its source-defined faction index from row token 7 (`process_troops.py` writes `troop[6]`). `staticIdentity.moduleFaction` resolves that index in the faction namespace and is explicitly labeled as static starting identity, never as current membership. Party leadership follows slot 10 only when the referenced save party record is present. Spouse and betrothed are separate links, each with an independently checked reciprocal slot; parent/child/sibling remain `UNKNOWN`.

## Evidence and limits

Source constants and group identities are Native Module System 1.171 evidence (`docs/v2/05-native-source-index.md`, `docs/v2/06-entity-identity-map.md`). Save status is fixture-specific. The only real campaign fixture is `sg00.sav`; its Native-compatible ID tables still have a `module.ini`/WMMX identity discrepancy. No role transition (companion promoted to lord, changing faction, marriage) has a paired real campaign fixture. This resolver does not classify every troop as a person merely because a troop record exists.
