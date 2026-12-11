# WP-08.4 — Tools, Diagnostics & Usability

**Status: DONE_WITH_LIMITATIONS.** Added a unified Diagnostics session summary and a user-initiated technical JSON report. It combines session parse/export state, compatibility/profile and capability counts, module file and opcode coverage, slot-analysis diagnostics, dictionary conflicts/evidence, and bounded diagnostic-event counts.

The report deliberately omits save contents and field values, local file paths, selected filenames, and library/save identifiers. A Chromium test opens a Native module/save, checks the displayed summary, downloads the report, and verifies that the local save path is absent. Apply continues to change the in-memory EditorSession; Export Save creates a separate output and does not overwrite the source.

Search and large entity-reference filtering remain available, as do the existing Lime CSR panels and themes; this package did not add list virtualization or a feature-by-feature WinForms parity claim.

`npm run build` succeeded. The Native diagnostics browser scenario passed in the suite. Earlier serial `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **248/248** in 400.9 seconds after module-independent raw parsing, including candidate-cap opaque fallback, exact IndexedDB byte preservation, metadata override Undo/Redo, and raw entity navigation with Native/MISMATCH and imported-dictionary restrictions. The 100,000-entry browser search passed in 9.4 seconds under serial load; Big Diff passed in 60.8 seconds. Earlier pre-optimization attempts and their isolated passes are retained in the preceding progress history; no timeout was raised or assertion weakened.

**Save Comparison:** Tools accepts two local save files and compares them in a worker with the currently loaded module. Namespace/slot/relation/inventory filters, cancellation, a bounded preview and full JSON download are available. Filters do not discard differences from the retained/exported full report. The selected files are only read; report metadata does not include their names or paths. Labels and status messages use the existing translation dictionary. The focused Chromium comparison/export flow passed 1/1 and CLI/i18n tests passed 11/11. Final serial suite passed **249/249** in 458.2 seconds. This verifies the browser path with matching Big Diff fixtures; it does not establish broad mod/version coverage or real gameplay transitions.

The Tools comparison layout was opened at 1024×768, 1280×720 and 1920×1080. Chromium reported no page-width overflow; the 1024×768 modal scrolls vertically to reach content below the fold. Screenshots are in `docs/v2/screenshots/wp-08.4/`.

**Remaining limits:** broader feature parity audit, measured virtualization, and real game-runtime validation remain open. See OE-10 and `docs/v2/PARITY_MATRIX.md`.
