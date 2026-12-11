# WP-04.1 — Kingdom Resolver Validation

## Baseline and final tests

Before changes, the serial full suite passed **162/162** (`node --test --test-concurrency=1 tests/*.test.js`; baseline log `/tmp/wp041-baseline.log`). New `tests/kingdom-resolver.test.js` cases cover symbolic faction families, current state, leader and marshal references/sentinels, static versus save faction, candidate membership, player political status, territories/owner/bound center, faction relation direction, profile fallback, live EditorSession edits, undo/redo, byte-exact restoration and context invalidation. Several negative cases are synthetic and are labeled as such in the tests; they are not real campaign evidence.

## Real fixture results

Fixture: `tests/fixtures/native_sav_and_module/sg00.sav`; module tables from the adjacent `native_sav_and_module` directory; metadata `tests/fixtures/native_sav_and_module/Native.wmmx`; source archive Native Module System 1.171. Compatibility is `PARTIAL_MATCH` because of the known `module.ini`/metadata identity mismatch. Save SHA-256 remains recorded in `docs/v2/10-native-fixture-inventory.md`.

- 7 kingdom-family entries: 6 active NPC kingdoms and 1 inactive player-supporters faction. No defeated kingdom occurs in this fixture.
- Six NPC ruler references resolve to `trp_kingdom_1_lord` through `trp_kingdom_6_lord`; supporters faction explicitly links player as leader while inactive.
- All six NPC marshal slots are explicitly unassigned (`-1`); supporters faction marshal points to player.
- For each NPC kingdom: 21 lord-role candidate entries, 21 other candidate entries; 0 confirmed entries; 0 unresolved noble memberships in the current stored save fields. This is candidate counting only.
- 180 territories: 22 towns, 48 castles, 110 villages. All 180 records are present and dynamic party types match their static symbol groups. No owner/faction candidate mismatch found. Six center owner slots are `stl_unassigned`.
- Player `players_kingdom=0`; political status is `UNKNOWN`. Stored troop faction is `fac_player_faction` and supporters faction is separately `fac_player_supporters_faction`.
- The fixture's 180 current party faction values resolve in the corresponding kingdom territory query. There are no invalid leader/marshal/entity references among the seven family factions.
- Native relationship matrix values remain raw Float32 values; no engine-scale conversion or war/peace conclusion is made.

## Defensive and integration results

The focused resolver tests pass **12/12**. They include synthetic defeated and unknown faction states, unassigned/invalid/missing leader and marshal slots, static-vs-dynamic center type conflict, absent center, and asymmetric faction matrix values. Read-only calls do not change serialized bytes or EditorSession history/dirty state. A state edit is immediately visible, follows undo/redo, and returns to byte-exact initial serialization after undo. Context replacement makes the old resolver unavailable. Big Diff / `MISMATCH` and no-profile / `UNKNOWN` do not expose Native kingdom semantics.

Final serial full regression passed **174/174** (`node --test --test-concurrency=1 tests/*.test.js`, 243.0 seconds), including Chromium, Firefox and WebKit `file://` browser suites. `npm run build` succeeded and regenerated the standalone `index.html`. The original fixture SHA-256 remained `bc1dcf30539d5455981c51cd0f39d7fc042c549e44e7e284b945441f037259c8`. No UI, Game Action, save schema or serializer behavior was changed. No Warband runtime was launched; no `IN_GAME_VERIFIED` label is assigned.

## WP-04.2 UI readiness

Read-only summary APIs are ready for UI consumption: `listKingdoms`, `getKingdom`, `getRuler`, `getMarshal`, `getMembers`, `getTerritories`, `getRelationships`, `getRulerRelationship`, and `getPlayerPoliticalStatus`. The UI must preserve candidate/confirmed distinction, faction identity versus state, player faction versus supporters faction, owner versus territory faction, raw matrix values, inactive supporter leader link, and the fixture's partial compatibility notice. It must not expose political edits. Membership transition fixtures are required before stronger labels or mutation eligibility.
