# WP-08.5 — Original Parity and Custom Module Review

**Status: DONE_WITH_LIMITATIONS.** Rechecked the original WarBender UI and data workflow against the pinned upstream source audit in `docs/FEATURE_PARITY.md`, then expanded `docs/v2/PARITY_MATRIX.md` into feature-by-feature browser counterparts and explicit boundaries.

Raw navigation, schema property editing, optional records, enum/flag/reference rendering, module loading, WMMX, validation, search, undo/redo, export, windows, settings, diagnostics and extensions now each have a named counterpart and limitation. Windows registry discovery and command-line paths map to explicit user file selection; arbitrary external plugins map to explicitly bundled extensions. Browser Save Comparison was added in the subsequent WP-08.4 close; its tested scope and limits are in `docs/v2/88-diagnostics-usability-review.md` and `docs/v2/PARITY_MATRIX.md`.

Custom module evidence includes local Native and Big Diff fixtures plus pinned Warband Cultures compiled tables. The latter parsed all 15 required and 17 supported optional tables and has different entity/script counts from Native. ModuleDictionary JSON import is bounded and inspection-only; overrides change display labels/descriptions. Profile evaluation and action capability remain independently gated. This supports parser coverage for documented inputs, not “all mods” support.

No custom profile was added without evidence. Unknown opcode arities, candidate slot semantics, dictionary conflicts, missing field-level provenance, and real game-runtime behavior remain documented limitations (OE-10, OE-11, OE-13). No source code changed in this package; the latest build and suite result is recorded in `docs/v2/MASTER_PROGRESS.md`.
