# WP-03.3 — Player Relationship Actions

## Supported operations

`src/js/game/actions/relationships.js` registers three bundled actions:

| Action ID | Input | Effect |
|---|---|---|
| `relationship.player.setBase` | target troop reference, integer value | writes the stored value in `troops[target].slots[22]` |
| `relationship.player.addBase` | target troop reference, nonnegative integer amount | adds to the current stored base value |
| `relationship.player.subtractBase` | target troop reference, nonnegative integer amount | subtracts from the current stored base value |

All operations reject values outside `[-100, 100]`, reject malformed integers and no-ops, preserve `BigInt`, and reject rather than clamp overflow or out-of-domain results. `relationship.player.setEffective` is registered as unavailable and always returns a reason until Native signed division and effective-value inversion are verified. No maximum/minimum shortcut is provided.

These are direct base-slot edits. They do not run `script_change_player_relation_with_troop`; the action warning names the missing achievement, messages, talk refresh and troop-note effects. Player Honor and target reputation are read for preview context but are never modified.

## Action and transaction flow

The `relationships.player-base-write` profile capability carries controlled write evidence. Each plan rechecks `PARTIAL_MATCH`/`MISMATCH`/`UNKNOWN`, required troop identity evidence, current player identity, target namespace and index, supported character role, system/soldier/self exclusions, target record presence, slot length, int64 value type and schema path. The Action Planner records session/revision, path, previous value, requested value, warnings and failures. It does not mutate the save.

Plans also retain the target name/reference, before/after base values and save path, current honor/reputation contribution records, current effective result and an explicit unknown post-edit effective result where clamp behavior prevents safe prediction. The executor replans immediately before commit and rejects stale revisions, changed values, replaced contexts or plans from another session. A successful edit is committed through `EditorSession.applyAtomicBatch` as one undoable operation. Failures leave model, history and dirty paths untouched. Resolver-backed lists and details refresh from the canonical game data. The existing Export Save worker writes a new copy; original bytes are not overwritten.

## UI

`Player > Relationships > Characters` keeps its existing list, filtering, counts and relationship breakdown. The selected character detail adds a direct base editor, set preview, `±1`, `±5`, `±10`, and reset-to-zero controls. Controls are enabled only for a target that passes write eligibility. The preview displays current and proposed base, honor/reputation components, the current effective value, an unknown post-edit effective value when unresolved, warnings, and the save path. Apply commits; Cancel discards the preview. Effective relationship remains disabled with an explanation.

The profile remains `PARTIAL_MATCH` and the UI keeps the compatibility warning. This is a conditional save-edit capability only, with no guarantee that a particular mod’s game scripts match Native.
