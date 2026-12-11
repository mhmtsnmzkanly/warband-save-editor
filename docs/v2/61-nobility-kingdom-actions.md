# WP-04.3 — Nobility and Kingdom Actions

## Production APIs

`registerNobilityKingdomActions(registry)` in `src/js/game/actions/nobility-kingdom.js` registers direct, save-field actions. `evaluateCharacterEditEligibility({ target, field, context, editor, profileEvaluation })` provides field-specific target and capability checks.

### Enabled NPC character actions

- `character.setGold`, `character.addGold`, `character.subtractGold` — `troops[i].inventory.gold`; uint32 bounds, explicit rejection on negative result or overflow.
- `character.setAttribute` — allowlisted Strength, Agility, Intelligence or Charisma field; serialized int32 bounds.
- `character.setAttributes` — four allowlisted attribute paths in one action plan and one undoable transaction.
- `character.setRenown`, `character.addRenown`, `character.subtractRenown` — profile-resolved `slot_troop_renown`, BigInt int64 range; missing slot or wrong serialized type rejected.

They apply to verified eligible non-player heroes with a supported hero/nobility role and matching troop table. They are direct stored edits, not Native gameplay scripts; attribute points are not spent. Player-targeted actions remain on the existing `player.*` route.

`character.setName` is defined but is not eligible in the current profile: the save uses conditional name fields and no compatible NPC renamed-field fixture establishes safe conditional record creation. It remains disabled by absence of `characters.name` evidence and the action refuses records without a saved override.

### Enabled kingdom action

- `kingdom.setName({ faction, name })` — directly updates `factions[i].name` and `factions[i].renamed` together. Requires a profile-resolved Native kingdom-family symbol, matching faction fingerprint, existing paths and `kingdom.name` capability. The compiled module identity is unchanged.

The UI preview names both save paths. Apply is an EditorSession edit with undo/redo; it does not write the original file. Use Export Save for a new output file.

## Kingdom Management integration

`src/js/app.js` wraps the action registrations, builds Character Management read-only statistic View Models, plans and applies supported edits through the existing Planner/Executor, refreshes Resolver-derived state after commit/history changes, and clears previews on selection/context changes. Existing general relationship actions are reachable from a selected noble via “Manage relationships”; no new relationship engine is introduced.

The Kingdom Overview management section exposes only the saved faction name operation. Marshal assignment/removal and ruler replacement show reasons and have no action controls.

## Eligibility and limitations

- `PARTIAL_MATCH` remains visible and produces warnings. It is not elevated to `MATCHED_REFERENCE`.
- `MISMATCH` and `UNKNOWN` block Native semantic actions.
- Statics, faction candidates and ruler candidates are not treated as confirmed membership.
- Skills, proficiencies, level, experience, health, personality, NPC honor/right-to-rule, name-field creation, marshal assignment and ruler replacement remain read-only/unsupported.
- No new action mutates political membership, ownership, party flags, faction state or campaign globals.

## Reusable implementation

The existing `createGameActionRegistry`, `createActionPlan`, `executeActionPlan`, `EditorSession` atomic batch and history are reused. No second model/history or transaction framework is added. Definitions in `src/js/game/profiles/native.js` mark only the controlled edit pipelines as `EDIT_PIPELINE_VERIFIED`; none are in-game verified.
