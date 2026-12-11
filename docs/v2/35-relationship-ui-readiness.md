# WP-03.1 — Relationship UI Readiness

This work package creates a read-only data API, not relationship screens or editing actions. A future UI should consume resolver records and retain their status/evidence; it must not read Native slot indexes directly.

| UI concept | Current resolver data | Presentation guidance |
|---|---|---|
| Character identity | Symbol, display name, static group identity, hero flag, occupation, role tags | Show overlapping tags and distinguish static candidate from current occupation. `PARTIAL_MATCH` remains visible. |
| Current faction | Validated save reference returned as `currentFaction` candidate | Label as a stored faction candidate. Do not present as confirmed political allegiance. |
| Original faction | Slot 14 reference where valid | Keep separate from current candidate; `fac_no_faction` is unknown/unassigned, not a kingdom. |
| Player ↔ character | Base relation and separately derived honor/reputation components; sometimes exact effective value | Do not replace base with effective. If division/clamp edge is unresolved, effective remains unavailable. |
| Character ↔ character | Both directed stored entries and symmetry result | Show asymmetry; never normalize it in the view. Missing entries are unavailable, not zero. |
| Faction ↔ faction | Both raw float32 matrix directions | Do not equate value with a complete war/peace state or character relation scale. |
| Lord ↔ ruler | Candidate faction, active state, leader reference and pair relation | Keep membership and ruler-edge conditional; do not call this full loyalty or AI behavior. |
| Settlement ↔ player | Center type and center-side relation slot | Do not confuse with relation to its owner. Absent records remain unavailable. |
| Family | Spouse and betrothed references, with reciprocity check | Present the two links separately; mismatch/unverified reciprocity must be visible. Parent/child/sibling are unavailable. |
| Merchant / guild master / village elder / soldier / system | Source flags, symbolic Native groups and source-derived soldier interval | Candidate labels only where group membership does not prove active dialog/current runtime role. Unknown groups remain unclassified. |

## Requirements for later mutation work

- Supply paired real saves for companion promotion, faction changes, marriage, kingdom joining/creation, and relationship adjustments.
- Compare player effective relation with the running Native engine for negative non-integral honor and `val_clamp` edge inputs.
- Model game operations that update several related slots/matrices; do not expose raw slot writes as social actions.
- Define action-specific compatibility gates; a readable relationship is not permission to edit it.
- Keep current `PARTIAL_MATCH` and Big Diff `MISMATCH` behavior. No resolver here grants mutation capability.

No new UI was added in WP-03.1, so there are no relation-screen screenshots. The existing Player and raw-data screens are unchanged.
