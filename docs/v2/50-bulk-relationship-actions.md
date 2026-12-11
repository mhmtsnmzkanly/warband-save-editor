# WP-03.6 — Bulk Relationship Actions

## UI entry points

Multi-select controls are available on Player Relationships > Characters, Factions, Settlements, and Character Management > Relationships. Row selection is keyed by stable entity IDs, not visible list positions. **Select visible rows** selects only rows currently rendered in the list viewport; **Select all filtered results** selects the entire filtered result set, including rows beyond the rendered 300-row character-pair window. Clearing a filter does not silently clear hidden selections. Each category has an explicit Clear action, and changing saves clears all selections and previews.

The shared preview reports selected, unique/applicable, blocked, no-op, and changed-field counts. It shows each child target, before/after values when available, and blocked reasons. Apply is available only for an all-or-nothing applicable plan; Cancel drops the preview without mutation.

## Action coverage

| Domain | Composed registered actions | Bulk behavior and constraints |
|---|---|---|
| Player → character | `relationship.player.setBase`, `addBase`, `subtractBase` | Existing per-target identity and write gates; stored integer base relation only, Native-supported range `[-100, 100]`; no effective relation, honor, or reputation mutation. |
| Character pair | `relationship.character.setMutual`, `addMutual`, `subtractMutual`, `normalizePair` | One selected source and selected targets; both directions use each action's pair checks. Player endpoints route through player-specific actions. Player-scale and NPC-pair-scale selections cannot be mixed. Asymmetric Add/Subtract remains rejected by the underlying action; explicit normalization requires an explicit value. |
| Faction pair | Existing `relationship.faction.*` mutual actions | Uses raw stored Float32 relation values and the fixture-evidenced `[-1, 1]` direct-write bounds; no character scale conversion or diplomatic state transitions. Existing asymmetric Add/Subtract and Float32 checks remain in force. Combined political player-faction actions remain disabled. |
| Settlement → player | Existing `relationship.settlement.setBase`, `addBase`, `subtractBase` | Existing profile and slot checks; Native towns and villages only. Castles, absent/mobile/system parties, unsupported profiles, and incomplete slots remain blocked. Owner, faction, prosperity, and other fields are untouched. |

The bulk UI provides explicit Set/Add/Subtract operations. Explicit normalization is available only for character-pair and faction-pair targets; player-specific pairs and settlements reject it instead of silently treating it as Set. The character-pair and faction action registries retain explicit normalization for supported actions; no implicit averaging or automatic repair is performed. Settlement Reset is Set 0 and is only accepted if the registered action validates it.

## Invalid targets and duplicates

Default policy is all-or-nothing. A blocked target remains in the preview with its failure reason and prevents Apply. Duplicate entity/pair requests are deduplicated when they resolve to the same writes. Conflicting values for a shared path reject the composite, as do requests whose before snapshots differ. Relative operations never apply twice due to duplicate selection. No-op edits are counted and do not create mutations or undo entries.

## Profile guarantees

The Native fixture remains `PARTIAL_MATCH`; this is not by itself a write grant. Each composed child action must pass its original profile, capability, fingerprint, reference, path, schema, and value checks. Big Diff/MISMATCH/UNKNOWN Native semantic writes remain disabled. Raw Data Explorer editing is unchanged.

Direct stored-value edits are not advertised as Native gameplay-equivalent relationship or diplomacy scripts. No war/peace, kingdom membership, ruler assignment, or loyalty operation is included.
