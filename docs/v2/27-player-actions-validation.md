# WP-02.4 — Player Actions Validation

## Baseline and automated tests

Before changes, `npm test` passed **102/102**. The new `tests/game-actions.test.js` covers registry contracts, plan purity, Native conditional writes, uint32 boundaries, attribute and point batches, signed BigInt reputation, stale and foreign-session rejection, Big Diff/MISMATCH/UNKNOWN rejection, observer failures after commit, internal commit rollback, one-step history and fixture byte restoration after Undo.

`tests/game-actions-browser.test.js` runs the built standalone app through Chromium at `file://`, loads the Native module/save fixture, exercises gold set/quick-add, attributes, bulk preview/apply/cancel, Undo/Redo, profile fallback, save replacement, worker export/reparse, viewport widths and captures screenshots under `docs/v2/screenshots/wp-02.4/`. The final full suite passed **110/110** in 123.4 seconds; `npm run build` succeeded.

## Transaction evidence

`applyAtomicBatch` validates the entire batch before writing. The test injects a setter failure on the second write: the first value is restored, no dirty path/history entry remains, and the revision does not advance. A separate observer throws after a successful action; the edit remains committed and the observer failure is returned separately. Native fixture Undo serializes byte-identically to the original save; Redo restores the intended edited values.

## Screenshots

- `screenshots/wp-02.4/character-normal-light-1280x720.png`
- `screenshots/wp-02.4/character-editing-light-1280x720.png`
- `screenshots/wp-02.4/character-bulk-preview-light-1280x720.png`
- `screenshots/wp-02.4/character-invalid-input-light-1280x720.png`
- `screenshots/wp-02.4/character-dark-1920x1080.png`
- `screenshots/wp-02.4/character-actions-disabled-1280x720.png`

The browser suite checks 1024×768, 1280×720 and 1920×1080 widths for horizontal overflow and asserts there are no page or console errors.

## Scope and remaining verification

The native fixture remains `PARTIAL_MATCH`, not `MATCHED_REFERENCE`. Big Diff is rejected for Native actions and retains raw-data access. The existing worker export path is unchanged and covered by the pre-existing export suites; action edits use the same EditorSession paths and serializer. Warband itself has not been run, so in-game loading and campaign behavior remain user/runtime verification requirements. No `IN_GAME_VERIFIED` claim is made.

The action gate uses the currently documented Native capability evidence and checks the fields individually. Future non-Native Game Profiles need their own explicit write evidence and action definitions; similarity to Native is not sufficient.
