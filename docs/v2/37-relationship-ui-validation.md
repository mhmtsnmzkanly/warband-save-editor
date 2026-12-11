# WP-03.2 — Relationship UI Validation

## Automated and browser tests

- Baseline reported for this work package: **132/132**.
- Final `npm run build`: passed; `index.html` regenerated as a standalone Lime CSR bundle for `file://` use.
- Final `npm test`: **133/133 passed**. The additional Playwright scenario is `Player Relationships renders character, faction and settlement data with safe fallback and fresh state` in `tests/relationship-ui.test.js`.
- Existing Chromium, Firefox, and WebKit local-file regressions passed as part of the full suite.
- The new Playwright test reports no page errors or browser console errors.

The new browser scenario opens the Native fixture and exercises navigation, player self-exclusion, role/search/sort/state filters, selected character details, effective-value summary labels, directional faction values, player/supporters faction distinction, settlement type/order filters, and raw-data fallback for Big Diff. It also checks the honor action refreshes relationship rows and that Undo/Redo restore the corresponding rendered state. Relationship viewing by itself leaves the session clean.

Profile mismatch is checked against the Big Diff fixture. Its Relationships view is unavailable and the raw Troops explorer remains usable. The Native fixture remains `PARTIAL_MATCH`; it is not promoted to a complete reference match.

## Visual checks

Playwright saved screenshots under [`screenshots/wp-03.2`](screenshots/wp-03.2/):

- `characters-light-1280x720.png`, `characters-dark-1280x720.png`
- `character-details-light.png`, `character-filter-light.png`, `unknown-relationship-state.png`
- `factions-light.png`, `factions-dark.png`
- `settlements-dark.png`, `settlements-1024x768.png`, `settlements-1920x1080.png`
- `profile-unavailable-1280x720.png`

The test checks viewport/document widths at 1024×768, 1280×720, and 1920×1080. No horizontal document overflow was found. At compact widths, list/detail areas stack; the faction matrix has its own horizontal scroller to retain readable directional headings.

## Data refresh and save safety

The browser test changes honor through the existing Player action flow, observes Resolver-derived relation updates, then checks Undo and Redo. The Relationships view does not mutate game data, write history, or create dirty paths. Character base and effective values remain separate; faction directions remain separate. No save parser/schema/serializer change was made, and existing round-trip and worker-export tests pass in the full suite.

No real Warband game was launched. Parser, UI, and reparse behavior do not establish in-game relationship behavior, so `IN_GAME_VERIFIED` is not claimed.

## Known limitations and WP-03.3 notes

- The Native fixture's module identity remains partial. All Native semantic values are visibly conditional; Big Diff and unknown profiles do not receive Native relationship semantics.
- Effective relation values stay unknown where resolver arithmetic is uncertain. The UI does not independently implement signed division, clamps, or normalization.
- Faction kingdom state, political membership, complete war/peace status, settlement ownership, and owner relations remain unresolved.
- Some character role and current-faction information is still candidate-level. The UI excludes the broad hero-range marker alone as proof of a specific character identity.
- Relationship mutations are not part of this package. Before WP-03.3 exposes them, test write-safety per relationship type, including player-specific base relation slots versus pairwise slots, both pair directions, slot presence/scope, faction matrix direction, and profile/table evidence. A UI value being readable is not permission to write it.
