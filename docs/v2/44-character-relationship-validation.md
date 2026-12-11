# WP-03.4 — Character Relationship Validation

## Automated coverage

`tests/character-relationship-actions.test.js` covers Native fixture eligibility, player/self/soldier/system rejection, set/add/subtract/normalize planning, asymmetric pair rejection for deltas, explicit zero behavior, bounds and integer parsing, canonical reversed pair identity, profile mismatch/unknown and Big Diff rejection, stale/foreign plans, exact slot-byte changes, serialization/reparse, undo/redo, fixture hash preservation, and rollback when the second assignment fails.

`tests/character-management-ui.test.js` uses Playwright Chromium against the standalone `index.html`. It exercises the character browser, a real fixture pair, preview/cancel/apply, undo/redo, export/reparse, an explicitly synthetic asymmetric save, ruler candidate display, and player-pair special routing.

The native fixture's actual tested pair is `trp_npc1` ↔ `trp_npc2` (194/195), initially 14 in both directions. Synthetic asymmetry uses modified in-memory fixture data and is not evidence of a naturally occurring campaign state. Test files never overwrite the fixture; the fixture SHA-256 remains unchanged.

## Verification labels

- `SOURCE_VERIFIED`: Native Module System 1.171 script and constants reviewed.
- `SCHEMA_VERIFIED`: both relation values map to existing troop slot entries and schema paths.
- `SAVE_VERIFIED`: fixture pair and conditional ruler candidate observed.
- `EDIT_REPARSE_VERIFIED`, `UNDO_REDO_VERIFIED`, `EXPORT_VERIFIED`: assigned only to the tested direct write path, as covered by the automated tests.
- `IN_GAME_VERIFIED`: not achieved; no Warband executable/campaign load test was performed.

## Compatibility and remaining limits

The Native reference fixture remains `PARTIAL_MATCH`; troop table fingerprint match does not establish save provenance or identical scripts. Big Diff, MISMATCH, and UNKNOWN are blocked for Native actions. Browser tests use Chromium; existing repository regression tests remain responsible for the other configured engines and file URL coverage.

The Native script's controversy, counters, notices, and campaign effects are not reproduced. Ruler membership is conditional. The inspected fixture does not establish universal relation boundaries or slot conventions for custom modules. Gameplay behavior must still be checked in Warband before claiming in-game support.

Screenshots created by the UI test are stored under `docs/v2/screenshots/wp-03.4/` and cover the character browser, symmetric/asymmetric details, preview, invalid input, an unsupported target, conditional ruler candidate, dark theme, and the 1024×768 and 1920×1080 layouts.
