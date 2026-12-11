# WP-03 Relationship Management Closure

## Delivered scope

WP-03.1–WP-03.6 now provide read-only character/relationship resolution, player and character management screens, evidence-gated direct stored relationship actions for supported domains, and composite bulk application through the existing EditorSession transaction path. WP-03.6 closes the bulk integration work; it does not claim all relationship mechanics are fully understood or validated in Warband.

## Capability and action matrix

| Area | Read/display | Direct single edit | Bulk edit | Important restriction |
|---|---|---|---|---|
| Player → character | Supported/conditional by profile | Base relation only | Set/Add/Subtract | Native `PARTIAL_MATCH`; effective targeting disabled. |
| Non-player character pair | Supported when both relation slots exist | Mutual Set and explicit normalization; Add/Subtract only where symmetry permits | Same registered pair actions | No slot extension; player endpoint uses player action; asymmetry is never repaired implicitly. |
| Faction pair | Raw matrix values and both directions | Evidence-bounded direct mutual edits | Same registered faction actions | Raw fixture-observed Float32 range; not diplomacy or engine-scale equivalence. |
| Player faction politics | Candidate data only | Disabled as a combined political operation | Disabled | `players_kingdom` and political context are not established across campaigns. |
| Settlement relationship | Supported Native town/village records | Direct stored center relation | Same registered center actions | Castles, absent/mobile/system/unsupported parties are blocked; not owner relation. |
| Ruler relationship | Conditional candidate view | Disabled as ruler-specific action | Disabled | Current faction membership is not sufficiently verified. |

Across all actions, profile mismatch/unknown disables Native semantics, plans are revision-bound, successful batches produce one undo/redo step, and failed commits roll back. The raw editor remains available.

## WP-03.6 validation summary

- Composite plans call registered single actions and reject conflicts or invalid targets all-or-nothing.
- Duplicate entity/pair selections with identical writes are applied once; order-dependent relative accumulation is prevented.
- One EditorSession `applyAtomicBatch` commit is used for all unique paths.
- Native and Big Diff browser coverage exercises supported action families and mismatch fallback.
- Detailed results and screenshot paths are in `docs/v2/51-bulk-relationship-validation.md`.
- No `IN_GAME_VERIFIED` status is assigned.

## Open research for WP-04 planning

Keep these unresolved rather than widening current write permissions:

1. Effective relation targeting, including signed `store_div` behavior and exact clamp semantics.
2. Current faction membership across joined, independent, and player-ruler campaign saves.
3. Ruler-specific relationship actions and political loyalty versus stored pair relation.
4. Native engine faction relation scale versus serialized Float32 values.
5. Combined `fac_player_faction` / `fac_player_supporters_faction` political operations.
6. Castle settlement relation semantics and write evidence.
7. Native gameplay-equivalent relationship actions and their persistent side effects.
8. Genuine in-game load/edit/save validation on Warband.

Additional campaign fixtures should cover player joining a kingdom, independence/rulership, a vassal whose faction changed, asymmetric relations, castle centers, and any claim of gameplay-equivalent script behavior. WP-04 should begin with evidence planning for these gaps before exposing broader political actions.
