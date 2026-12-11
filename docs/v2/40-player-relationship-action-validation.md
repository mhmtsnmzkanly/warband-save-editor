# WP-03.3 — Player Relationship Action Validation

## Fixture and compatibility

The tested save is `tests/fixtures/native_sav_and_module/sg00.sav` paired with the compiled module files in the same fixture directory and bundled `tests/fixtures/native_sav_and_module/Native.wmmx`. The profile result remains `PARTIAL_MATCH` because module identity/provenance signals disagree. This work does not promote the fixture to a complete Native match. Big Diff is rejected as `MISMATCH`.

## Automated validation

`tests/player-relationship-actions.test.js` covers target gating (including player self, Native soldier range and system troop), BigInt-safe set/add/subtract, `[-100,100]` source-domain checks, invalid values, overflow, no-op, unavailable effective edits, missing slots, unknown/mismatch profiles, stale and foreign plans, resolver freshness, rollback, serialize/reparse, undo/redo, and preservation of all non-target slots and a neighboring troop. Parsed array ranges account for the four-byte collection prefix and verify every changed byte falls inside the exact int64 element `troops.<index>.slots.22`. The source fixture SHA-256 remains unchanged.

The relationship UI browser test exercises a quick increase preview and cancel, invalid custom input, a custom base edit, one-step undo/redo, and worker export followed by reparse and an exact target slot check. It also selects the `trp_town_1_merchant` role candidate, verifies the missing slot disables editing, and captures that fallback. Screenshots are under `docs/v2/screenshots/wp-03.3/`.

`ROUNDTRIP_VERIFIED`, `EDIT_REPARSE_VERIFIED`, `UNDO_REDO_VERIFIED`, and `EXPORT_VERIFIED` describe this fixture and the tested save pipeline only. Final build succeeded and `npm test` passed 139/139. No game runtime test was run; `IN_GAME_VERIFIED` is not assigned.

## Boundaries

Effective relation remains unavailable due unresolved engine signed division behavior. The direct action does not emulate the Native gameplay script’s achievements, contextual notification, dialogue refresh, or troop-note update. UI control dimensions and overflow are checked at 1024×768, 1280×720 and 1920×1080. Chromium UI verification is used for the new interaction; existing Chromium, Firefox, WebKit and `file://` coverage remains part of the regression suite.
