# WP-03.4 — Character Relationship Write Evidence

## Scope and sources

This document records the Native Module System 1.171 source review and the exact scope of the implemented write path. Source archive: `mb_warband_module_system_1171.zip`, extracted under `/tmp/warband-native-1171/Module_system 1.171`. Relevant symbols are in `module_constants.py` and `module_scripts.py`; runtime data was inspected in `tests/fixtures/native_sav_and_module/sg00.sav` with its compiled module fixture.

Evidence labels follow the V2 convention. Source behavior is `SOURCE_VERIFIED`; schema paths are `SCHEMA_VERIFIED`; observed fixture values are `SAVE_VERIFIED`; tested serialization and controlled writes are labeled separately in [44-character-relationship-validation.md](44-character-relationship-validation.md). No game executable was used, so nothing here is `IN_GAME_VERIFIED`.

## Native storage and script behavior

`slot_troop_relations_begin` is 0. `troop_slots_reserved_for_relations_start` is 165 in this build and is documented as derived from troop IDs, so it must not be treated as a universal fixed boundary for other modules. The relationship mechanism uses the target troop index as the slot index in the source troop's slot array. This means a pair requires both `source.slots[targetIndex]` and `target.slots[sourceIndex]`; absent arrays/elements are not synthesized.

`troop_get_relation_with_troop` handles invalid `-1` endpoints as zero, routes player relations through the player-specific mechanism, and otherwise reads one direction and clamps its result. `troop_change_relation_with_troop` is not a plain pair write: it rejects self-relations, routes player pairs to `change_player_relation_with_troop`, adds the requested amount to the current relation, applies the Native `[-100,100]` domain through `val_clamp(-100, 101)` (the upper argument is exclusive), converts a resulting zero to 1 to represent characters having met, and stores the result in both directions.

The Native change script also updates controversy for sufficiently negative changes between same-kingdom characters and updates aggregate relation addition/subtraction counters for applicable troop IDs. Script call sites can show notifications or drive campaign behavior. These effects are not reproduced by this editor action. The implementation is explicitly a **direct stored relationship edit**, not a gameplay-equivalent action. It writes only the two relation slots, preserving a user-selected zero as zero.

## Write eligibility

`evaluateCharacterPairWriteEligibility` in `src/js/game/actions/character-relationships.js` requires:

- An evaluated Native profile whose compatibility is neither `MISMATCH` nor `UNKNOWN`.
- A matching `table:troops` fingerprint and the separately registered `relationships.character-pair-write` capability with controlled edit, undo/redo, and export evidence.
- Two valid, distinct, non-player troop IDs; player relations must use the existing player action path.
- Supported character role evidence; regular soldiers and system troops are excluded, and hero status alone is insufficient.
- Both IDs at or above the profile's relation reservation start, and both computed slot indices outside the reserved prefix.
- Two existing int64 slot values and schema paths. Short arrays are rejected.
- A valid pairwise resolver result.

For the inspected Native reference profile, direct values are accepted only in `[-100,100]`, as int64. Out-of-range values are rejected rather than clamped. `setMutual` and explicit `normalizePair` can write zero. `addMutual`/`subtractMutual` require symmetric starting values; an asymmetric pair has no implicit preferred direction and is rejected. Normalization requires a caller-supplied value and never guesses an average.

The real fixture contains `trp_npc1` and `trp_npc2` at indices 194 and 195 with both stored directions equal to 14. This demonstrates a real eligible pair for this fixture only. It does not prove every mod's identities, slot boundaries, or gameplay semantics. The fixture remains `PARTIAL_MATCH` because its module identity/provenance is not fully established; the UI exposes that warning.

## Ruler links and limitations

The resolver may expose a faction/ruler candidate by following character faction candidate → faction leader → pair relation. Current faction membership is not proven for every campaign state. Such a link is conditional display data, not a confirmed liege or loyalty score. No ruler-specific action is registered. If either endpoint is the player, the dedicated player relation mechanism is required.

Unknown faction state, role, save provenance, script effects, or absent pair slots remain limitations. Direct edits do not alter controversy, counters, notifications, faction membership, political loyalty, quests, or party behavior.
