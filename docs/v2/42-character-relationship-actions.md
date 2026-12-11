# WP-03.4 — Character Relationship Actions

## Registered operations

`registerCharacterRelationshipActions` in `src/js/game/actions/character-relationships.js` adds four IDs to the existing action registry:

| Action | Behavior | Eligibility |
|---|---|---|
| `relationship.character.setMutual` | Set both stored directions to the supplied integer | Supported pair, both slots present, Native troop fingerprint and write evidence |
| `relationship.character.addMutual` | Add a nonnegative amount to both directions | Pair must currently be symmetric |
| `relationship.character.subtractMutual` | Subtract a nonnegative amount from both directions | Pair must currently be symmetric |
| `relationship.character.normalizePair` | Set an asymmetric pair to one explicit value | Pair must be asymmetric and target value supplied |

All actions reject self-pairs, player endpoints, invalid references, unsupported roles, absent/short slot records, missing schema paths, profile mismatch/unknown, and out-of-range values. The Native pair slot start and reserved boundary come from the selected profile; the writer does not expand slot arrays. The data domain is `[-100,100]`, and invalid values fail instead of wrapping or clamping. Direct set/normalize may preserve zero as a stored value.

Player character pairs route through the already existing `relationship.player.*` actions. They never write the general pairwise relation slots.

## Planning and transaction behavior

Plans are created by the existing Action Planner and include canonical sorted pair identity, both old values, both new values, both data paths, symmetry, compatibility, and limitations. The planner is read-only. Sorting mutations by entity index means selecting the same pair in reverse order yields the same pair identity and ordered change set.

The executor commits both slots through the existing EditorSession transaction. A successful pair edit is one undoable change; undo and redo cover both directions. Stale plans and foreign save-session plans are rejected. If the second assignment throws, the first is rolled back and history/dirty/revision state remains unchanged.

These are direct save edits. Native script side effects are not run. The action does not claim gameplay-equivalent behavior.

## UI

`Characters > Relationships` provides explicit set, ±1/5/10, and explicit normalization controls. Asymmetric pairs disable increment/decrement because there is no justified starting direction. The preview shows both old and new directions and paths, compatibility, and limitations. Apply changes the editor session only; the existing Export Save path remains the only file output path.
