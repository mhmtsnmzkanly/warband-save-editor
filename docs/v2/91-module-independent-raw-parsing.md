# WP-08.6 — Module-Independent Raw Parsing

## Purpose

Data Explorer should remain useful when a save is selected before its compiled module tables are available. The save schema has a few module-dependent boundaries, so the parser cannot safely assume those lengths or conditional fields. This implementation accepts a raw layout only when bounded candidate parsing yields one exact interpretation.

## Layout dependencies and handling

- Faction relation vectors use the save's own prefixed faction count. The schema records this count while reading the array and uses it for every faction's relation vector.
- Troop inventory/name fields follow the `dont_load_regular_troop_inventories` mode plus the saved troop hero flag. The parser tries mode `0` and mode `1` (all nonzero settings have the same presence rule in the current schema).
- Player-party troop metadata has a computed count. Without module troop flags, the parser tries each possible count from zero through the first party's saved stack count.
- The Cartesian candidate count is capped at 256. If the cap is exceeded, prefix parsing fails, no candidate consumes the complete body, or more than one distinct interpretation succeeds, the body stays opaque.

Each candidate reads the normal schema, requires exact end-of-file consumption, and serializes the model back to the original bytes. A candidate signature includes conditional mode, player-stack count and field byte ranges. Only one signature grants a raw Data Explorer session. Parsing and export workers operate on transferred copies; the library's original save bytes remain unchanged.

## Raw-only editing boundary

When there is no module, the app exposes schema-supported raw fields for a unique layout and allows direct field edits through `EditorSession`, Undo/Redo, and verified export. It skips module reference, profile, WMMX slot and game-semantic validation. The status and validation surfaces label this as **raw layout only / semantics unresolved**. Export reparses the edited output without module tables, requires the same unique layout, and checks byte-exact round-trip again. It never enables profile-gated game actions.

If candidate parsing is opaque, the app retains the original body bytes and shows only the header until the user attaches module tables. Attachment restarts parsing from the save bytes rather than reusing inferred boundaries.

## Evidence

- Native fixture: one unique interpretation, byte-exact round-trip.
- Big Diff fixture: one unique interpretation, byte-exact round-trip.
- For both real fixtures, the module-independent interpretation matches the module-assisted parser's complete ordered field-range list exactly, in addition to matching the module's inventory setting.
- Both available real saves report game version **1174**; they establish two module/profile layouts at one game version, not multi-version real-save coverage.
- Synthetic schema-boundary saves at versions **899, 900, 999, 1000, 1019, 1020, 1136, 1137, 1161, 1162 and 1174** parse without module data and round-trip byte-exactly, including inventory-present conditional fields.
- Synthetic save with regular troop inventory present: setting `0` is inferred from framing and round-trips.
- Chromium: open Big Diff before module selection, edit `game_time`, export a changed copy, parse it with the complete Big Diff tables, then attach those tables to the original library entry.
- Chromium: a synthetic save with multiple valid inventory-mode interpretations stays opaque, reports preserved bytes, keeps export disabled, and stores original bytes in IndexedDB byte-for-byte equal to the uploaded file.
- Synthetic adversarial layout: two complete interpretations of the same save both serialize byte-exactly but disagree on field boundaries. The module-independent parser reports two valid interpretations and keeps the save opaque.
- Chromium: the same boundary-ambiguous fixture remains opaque with export disabled, no page error, and byte-for-byte original retention in IndexedDB.
- Chromium: a truncated module-less body follows the safe parse/opaque UI path, keeps export disabled, reports no page error, and preserves the malformed original bytes in IndexedDB exactly.
- Focused save/schema/editor checks: **23/23** passed. Chromium raw edit/export/reparse plus module attachment: **1/1** passed. Chromium candidate-cap fallback remains opaque, disables export, and preserves IndexedDB source bytes exactly. Latest complete serial build and test run: **248/248** in 400.9 seconds.

## Limits and next evidence

This is not universal inference of a module's settings or semantics. The 256-candidate ceiling can leave a valid save opaque. Unit tests and Chromium now cover two genuinely different byte-boundary interpretations, the same-boundary multiple-mode case, candidate-cap fallback, and truncated-body handling. Broad game-version coverage and proof across diverse mods remain in OE-14. No claim is made that raw field edits reproduce game mechanics.
