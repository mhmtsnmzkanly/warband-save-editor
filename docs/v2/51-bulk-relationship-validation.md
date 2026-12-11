# WP-03.6 — Bulk Relationship Validation

## Environment and baseline

The working directory is not inside a Git repository (`git rev-parse --is-inside-work-tree` failed); no repository was initialized. The pre-change full suite was run in parallel and returned 154/155. The single failure was an existing Big Diff browser test timing out while opening a module/save pair under simultaneous Chromium startup. The same flow is covered by the new profile-mismatch browser test and was re-run serially. This startup contention is recorded separately from WP-03.6 results.

The first serial regression after adding row checkboxes exposed four legacy browser-test selectors that assumed each row had only one button. The selectors were narrowed to `.relationship-character-select`; the UI behavior itself required no change.

## Automated coverage

`tests/composite-actions.test.js` covers read-only planning, player bulk edit apply/undo/redo with exact byte restoration, duplicate and reversed pair deduplication, conflicting values, faction pair deduplication, mixed settlement/player plans, invalid-target all-or-nothing behavior, stale revision/session rejection, and injected mid-commit rollback with unchanged history and dirty state.

`tests/bulk-relationships-browser.test.js` drives the actual standalone browser app through `file://`. It covers player, faction, settlement, and NPC pair selection/planning/apply/undo/redo; visible versus all-filtered selection; Big Diff MISMATCH write controls; export and reparse/round-trip; and 1024, 1280, and 1920 pixel viewport widths.

Focused verification after the final source build: `npm run build` succeeded and the composite plus bulk browser tests passed **7/7**. Syntax checks passed for `src/js/app.js`, `src/js/game/actions/composite.js`, and both new test files. Final serial regression passed **162/162** (`node --test --test-concurrency=1 tests/*.test.js`, 238.1 seconds); this retains the previous 155 tests and adds seven new composite/bulk tests.

Tests use the real supplied Native and Big Diff fixtures, but synthetic tests for conflict/rollback cases are not campaign evidence. No Warband runtime was available; no `IN_GAME_VERIFIED` status is claimed.

## Browser screenshots

Generated under `docs/v2/screenshots/wp-03.6/`:

- `bulk-relationships-light-1280x720.png`
- `player-bulk-preview-1280x720.png`
- `character-pair-bulk-preview-1280x720.png`
- `faction-bulk-preview-1280x720.png`
- `settlement-bulk-preview-1280x720.png`
- `bulk-mismatch-disabled-1280x720.png`

The browser checks ran at 1024×768, 1280×720, and 1920×1080. Screenshots are captured at 1280×720. The preview includes target rows and blockers; profile mismatch disables semantic bulk controls. Screenshots are browser evidence, not in-game evidence.

## Save integrity

The real fixtures are opened and exported through the browser flow, then reparsed and compared. Composite unit tests verify one history entry, Undo restoring the original bytes, Redo restoring the edited output, and injected failure rollback leaving bytes, dirty paths, and history unchanged. Existing Native round-trip and worker export tests remain part of the final full suite. Original fixture files are not written by these tests. Fixture SHA-256 is checked by the surrounding Native fixture suite; WP-03.6 makes no claim that the game accepted edited saves.

## Known limitations

- Browser confirmation covers serializer/parser behavior, not actual campaign behavior.
- Ruler bulk operations remain disabled because faction membership is still a candidate in unsupported campaign states.
- Effective relation targeting, signed engine division, engine faction relation scale, combined player-faction political operations, castle relationships, and gameplay-equivalent scripts remain unresolved.
