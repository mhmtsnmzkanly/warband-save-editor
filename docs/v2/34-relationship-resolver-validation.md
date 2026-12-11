# WP-03.1 — Relationship Resolver Validation

## Real fixture

Fixture: `tests/fixtures/native_sav_and_module/sg00.sav` with the uploaded compiled module files and bundled `tests/fixtures/native_sav_and_module/Native.wmmx`. The registry retains `PARTIAL_MATCH` because `module.ini` says Calradia while WMMX says Native. Resolver outputs therefore remain conditional. Big Diff (`Diplomacy_4.litdum`) evaluates as `MISMATCH` and receives no Native semantic results.

Fixture observations exercised directly by the new tests:

- `trp_player` resolves through the compiled symbol and the Player Resolver, with the header/main-party display name `LunaGPT6`.
- `trp_npc1` is a static companion identity; its stored occupation is separately `inactive` in this fixture.
- `trp_kingdom_1_lord` (save troop 210) has `kingdom-hero` occupation and resolves as the active leader of `fac_kingdom_1`.
- Native lady-group troop 342 is labeled as a lady candidate and has the current `kingdom-lady` occupation; group identity is not itself treated as current role.
- Player→troop 210 base slot 22 is 0; reputation is `lrep_none`, honor contribution 0, and the exact effective result is 0. The result remains conditional on profile compatibility.
- Pair slots for troops 210/211 read 0 in both directions. Faction relation entries 15→16 and 16→15 are read independently. Center party 21 is a town and its center-player relation slot is 0.

The prior WP-01.3 audit found no asymmetry in the 14,899 pair slots it could read, and no asymmetry across the 561 unordered faction pairs in this one save. Those counts are fixture observations, not invariants.

## Automated checks

Ten new Node tests exercise classification, role/static identity separation, query filters, player relation components, player special-case routing, pair/faction/settlement relations, signed division uncertainty, clamp boundaries, asymmetry, missing/reserved/out-of-range slots, Big Diff and unknown-profile fallback, read-only behavior, EditorSession edits/undo/redo, exact serialization restoration, and stale context invalidation. Mutated-value cases are synthetic clones and are not campaign evidence.

The starting suite was 122/122; the complete final `npm test` run passed **132/132** (including Chromium, Firefox and WebKit `file://` checks). The 10 new resolver tests also passed independently. No Native relation/save value was changed by the resolver. No Warband executable was launched; no `IN_GAME_VERIFIED` claim is made.

## Open validation

Real campaign saves are still required for companion promotion, faction switching, player kingdom creation, marriage reciprocity over time, inactive/defeated rulers, and nonzero asymmetric relation cases. Runtime comparison is needed to verify signed `store_div`, exact `val_clamp` edge behavior, and UI-effective relationship display.
