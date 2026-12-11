# WP-03.5 — Faction and Settlement Actions

## Action contract

Faction and settlement operations are registered in `src/js/game/actions/faction-settlement.js` via `registerFactionSettlementActions(registry)` and joined to the existing registry in `src/js/app.js`. Plans are created with `createActionPlan`; the executor rechecks the current session, revision, profile and action plan before delegating to `EditorSession.applyAtomicBatch`. No second history or game model is introduced.

### Factions

| Action | Parameters | Behavior |
|---|---|---|
| `relationship.faction.setMutual` | `{ source, target, value }` | Set both raw Float32 entries to the explicitly entered common value. |
| `relationship.faction.addMutual` | `{ source, target, value }` | Add a non-negative delta only when both stored directions are exactly symmetric. |
| `relationship.faction.subtractMutual` | `{ source, target, value }` | Subtract only from a symmetric pair. |
| `relationship.faction.normalizePair` | `{ source, target, value }` | Explicitly set both directions to a user-supplied common value. Never auto-runs. |

Values are parsed as finite numbers, converted with `Math.fround`, and constrained to the observed raw save range `[-1,1]`. NaN, Infinity, Float32 overflow, out-of-range values, self-pairs, missing table entries and no-op pairs are rejected. A→B and B→A are separate paths in one transaction. Asymmetric current values are shown in the plan; Add/Subtract are rejected until the user explicitly supplies a common value.

Player faction and supporters faction can be explicitly selected like any other pair. They remain distinct. No combined `relationship.playerFaction.*` actions are exposed because fixture coverage does not prove which records apply in all membership states.

### Settlements

| Action | Parameters | Behavior |
|---|---|---|
| `relationship.settlement.setBase` | `{ settlement, value }` | Set the stored center-side int64 relation on a supported town or village. |
| `relationship.settlement.addBase` | `{ settlement, value }` | Add a non-negative integer adjustment. |
| `relationship.settlement.subtractBase` | `{ settlement, value }` | Subtract a non-negative integer adjustment. |

Valid range is `[-100,99]`. The direct action rejects out-of-range results rather than clamping. Reset is Set Base with zero. Only present profile-resolved towns and villages are writable. Castle, absent, mobile, system and unsupported party records are disabled. Only the profile-resolved slot is changed.

## UI behavior

Player > Relationships > Factions now has explicit Source and Target selectors, a raw stored value field, and Set / ±0.1 controls. Preview shows both old values and their shared Float32-rounded result. Add/Subtract controls are disabled for asymmetric pairs. The page distinguishes the generic player-faction rows from political membership and warns that direct matrix edits do not change diplomatic state.

Player > Relationships > Settlements retains search, type filtering, sorting, details and raw-record navigation. Town and village details include Set, ±5, reset-to-zero and review/cancel/apply controls. Castle details explain why writing is unavailable.

Apply changes the current in-memory `EditorSession`, creates one undoable edit, and does not write the original file. Use the existing Export Save command to write a new file. UI updates on edits and undo/redo through the current session subscription.

## Compatibility

Both action groups require the Native profile, matching relevant table fingerprints and verified action capability. The fixture remains `PARTIAL_MATCH` and its warnings remain visible. `MISMATCH`, `UNKNOWN`, the Big Diff fixture and missing dependencies are rejected. The raw Data Explorer remains available under those profiles.

Neither group is a gameplay-equivalent script port. No war, peace, truce, AI, policy, quest, owner, faction, prosperity or membership changes are bundled with these direct field edits.
