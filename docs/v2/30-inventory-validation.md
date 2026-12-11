# WP-02.5 — Inventory Validation

## Automated coverage

`tests/item-catalog.test.js` checks Native and Big Diff compiled item tables, 64-bit flag/mask preservation, item categories, name/ID search, sorting and modifier masks.

`tests/inventory-actions.test.js` checks read-only planning, explicit source/destination slots, occupied and invalid references, full-field move/swap preservation, selected equipment transfer and return, disabled food slot behavior, modifier allowlists, equipment replacement, stale plans, Big Diff rejection, Undo/Redo and byte equality after Undo. The Native fixture is never modified on disk.

`tests/inventory-actions-browser.test.js` opens the standalone build through `file://`, loads the Native save and module text tables, filters/selects the catalog, verifies an occupied-destination error, previews/cancels/applies a move, checks Undo/Redo, performs Export Save and reparses the downloaded file, and confirms a mismatched Big Diff profile disables Native action controls. Chromium console/page errors are asserted empty. Screenshots are in `docs/v2/screenshots/wp-02.5/`.

Final suite: `npm run build` succeeded and `npm test` passed **122/122** in 138.5 seconds. The previous baseline was 110 tests; this package adds 12 tests across catalog parsing/classification, controlled inventory actions, and browser workflow coverage. Existing Chromium, Firefox and WebKit `file://` tests passed in the full run.

## Fixture-scoped outcomes

- Native compiled table contains 620 definitions, including `itm_no_item` at index 0. The catalog omits that system placeholder by default.
- Native fixture holds two occupied inventory records at slots 7 and 8; the move test transfers the smoked fish record to explicitly selected slot 9 and preserves the full `Item` record. The empty inventory sentinel is `-1`, distinct from item index 0.
- The fixture's module setting disables the food equipment slot. The action rejects food equip attempts under that setting.
- An existing equipment record can be unequipped into an explicitly selected empty record and re-equipped with all fields intact. Equipment replacement's successful path is also tested on a temporary in-memory arranged record; that setup is a transaction/serializer test, not a real campaign state.
- The current Native module/save compatibility remains `PARTIAL_MATCH` due module-name/WMMX evidence. The Big Diff save remains `MISMATCH` and cannot execute Native actions.
- Browser export is reparsed successfully after the inventory move. This confirms the in-browser worker export preserves the tested fields.
- Captures include `equipment-light-1280x720.png`, `inventory-catalog-light-1280x720.png`, `item-catalog-details-light.png`, `modifier-selection-light.png`, `inventory-action-failure-light.png`, `inventory-transfer-preview-light.png`, dark views at 1024×768, 1280×720 and 1920×1080, and `profile-disabled-light-1280x720.png`.

No real game was launched, so these results are not `IN_GAME_VERIFIED`. No screenshot demonstrates or claims gameplay correctness.
