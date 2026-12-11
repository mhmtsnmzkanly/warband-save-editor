# WP-08.4 — Tools, Diagnostics & Usability

> Historical audit note: the assessment below predates the browser Save Comparison work. The feature was subsequently added and package-close verification is recorded in `docs/v2/88-diagnostics-usability-review.md` and `docs/v2/MASTER_PROGRESS.md`.

**Status: DONE_WITH_LIMITATIONS.** Diagnostics now pairs the bounded recent event log with an on-demand session summary and user-triggered JSON report. The report covers parser/table file counts, operation/unknown-opcode and MIE diagnostics, profile compatibility/capabilities, validation counts, dirty-field count and export availability. It deliberately excludes save contents, field values, local paths, save/library IDs and filenames. The browser test loads a Native save, verifies PARTIAL_MATCH and module counts, downloads the report and checks that the local save path is absent.

Save Comparison remains available as the local read-only `tools/compare-saves.mjs` CLI with JSON export and source-overwrite protection. No in-browser before/after file picker or filtered report UI was added in this close; comparison is not a required runtime dependency. Search, Tools, windows, theme, raw editor, validation, extensions and new separate-copy Export Save behavior remain covered by existing browser tests. Apply modifies only the in-memory EditorSession; Export Save creates a separate output and does not overwrite the original.

Build succeeded. The Native browser test verifies diagnostics export. In a broader `tests/browser.test.js` run, Big Diff property-window and large-reference-search scenarios timed out under accumulated browser/test load; each failure is being checked in isolation before recording package-level final status. No timing threshold was loosened.
