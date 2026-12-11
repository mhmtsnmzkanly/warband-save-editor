# WP-02.3 — Player UI Validation

## Automated checks

The baseline before WP-02.3 was **101/101 passing** (`npm test`). The final run passed **102/102** after adding the Player UI Playwright suite in `tests/player-ui.test.js`. The suite loads Native and Big Diff module/save fixtures through the standalone application, checks the Character and Inventory screens, and captures browser screenshots. It also checks the partial-profile notice, equipment and inventory records, search, sorting, empty-slot filter, raw Troops navigation, raw-edit refresh with Undo/Redo, mismatch fallback, and browser/console errors. `npm run build` succeeded before the final test run.

## Screenshot artifacts

Screenshots are generated from Chromium at `file://` and stored under [`screenshots/wp-02.3`](screenshots/wp-02.3/):

- `character-light-1280x720.png`
- `character-dark-1920x1080.png`
- `inventory-light-1280x720.png`
- `inventory-dark-1280x720.png`
- `inventory-light-1024x768.png`
- `profile-unavailable-1280x720.png`
- `raw-data-editor-1280x720.png`
- `mismatch-raw-data-1280x720.png`

Native screenshots use the `native_sav_and_module` fixture. The unavailable-state screenshots use the Big Diff fixture and keep its Native profile mismatch visible. The raw editor screenshot confirms the existing three-panel explorer remains reachable.

## Visual and interaction coverage

The suite checks the wide management workspace at 1280 and 1920 CSS pixels and the narrower desktop layout at 1024 CSS pixels. Both light and dark theme screenshots are captured. It verifies resolved player metrics, all 43 stored skill rows and seven proficiencies, all ten equipment slots, inventory display-name and symbolic-ID search, sorting, and the empty-slot toggle. The test also changes the raw troop gold field through the existing inspector and confirms Character refreshes after the edit, Undo, and Redo. Playwright checks page and console errors and asserts that each target viewport has no horizontal document overflow. The UI reports serialized inventory count separately from unknown usable capacity and never renders item amount.

Raw player data remains accessible through the existing troop category. Item rows provide raw item navigation when a valid item-kind index exists. Resolver-backed view models refresh from the active canonical model after EditorSession changes; no second editable player model is introduced.

## Known limitations

- There are no Game Actions or player/inventory editing controls in this work package.
- Profile `PARTIAL_MATCH` remains conditional. The UI does not claim in-game verification.
- Stored health is not presented as a maximum-health percentage. Stored experience is not converted into an inferred level.
- Item type, amount, stacking, and usable capacity remain unresolved and are not guessed.
- Political values remain stored references; `players_kingdom = 0` is not interpreted as independence.
- The current fixtures do not prove that all modules use the same skill labels, food-slot behavior, or equipment mechanics.
