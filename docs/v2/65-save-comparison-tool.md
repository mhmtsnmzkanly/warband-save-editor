# WP-04.4 — Save Comparison Tool

## Browser use

In Tools > Save Comparison, load a compiled module, choose before and after save files, optionally enter comma-separated namespaces or a slot name/index and select Relations only or Inventory only, then run comparison. Work is performed in a worker; cancel is available while it runs. The preview shows at most 40 matching differences. Download JSON contains the complete difference list and filtered view. Filters do not discard differences from the exported report. The selected files are read only, and browser report metadata does not include file names or local paths. The browser flow is tested with matching Big Diff fixture files; the CLI below continues to provide hashes, source paths and compatibility diagnostics for evidence collection.

## Use

```bash
node tools/compare-saves.mjs \
  --before before.sav \
  --after after.sav \
  --module /path/to/compiled/module \
  --output comparison.json
```

`--metadata /path/to/save.wmmx` can supply existing WMMX metadata. `--output` must be a new path; it is created with exclusive-create semantics. The CLI refuses to write over either input. Both source files are SHA-256 hashed before parsing and checked again after parsing. The tool never writes a save.

The tool imports the production module and save parsers, size validation, and profile registry. It does not implement another binary reader. It is a Node developer tool and is not bundled into the browser application.

## Report

The JSON report contains source paths, file sizes, hashes, save headers, compiled-module table counts/fingerprints, compatibility results, aggregate counts, full `differences`, and optional `filteredDifferences`. Each difference carries a canonical path, namespace/index, symbolic ID when available, slot/variable metadata when available, before/after value, type, and change kind. BigInts use a lossless tagged representation. Float32 data includes the numeric representation and raw bits; booleans and encoded strings preserve raw representation where the parser exposes it.

Static troop/faction/item/party-template/variable entities use compiled table positions and IDs. Static parties likewise use module IDs. Dynamic saved parties are matched by the save record’s unique dynamic `id`, not array position or party-template `party_id`; ambiguous or unmatched dynamic identities are surfaced. This is still only an identity heuristic across two saves: campaign deletion/recreation may reuse identities, and an ambiguous match must not be interpreted as a semantic transition.

Absent optional party records, changed active records and array additions/removals are reported where identity permits. A record with no stable dynamic ID cannot safely be matched by its current array location.

## Filters

`--only troop,faction,party`, `--troop <symbol-or-index>`, `--kingdom <symbol-or-index>`, `--slot <name-or-index>`, `--variable <name-or-index>`, `--relations-only`, `--inventory-only`, `--troop-only`, `--faction-only`, and `--party-only` create a focused view. Filters never remove anything from the full `differences` list. `--relations-only` includes faction relation cells, named relation fields and troop slots below Native’s relation-reservation boundary as *possible* pair relations; low troop slots can overlap other mechanics, so this filter is a candidate finder, not a semantic classifier.

Natural game time, AI, RNG, quest and other campaign changes remain in the full report. The tool does not automatically attribute a delta to the target action. Compare a control save from the same starting state where possible.

## Compatibility guard

The report evaluates both saves against the supplied compiled module and includes relevant ID-sequence fingerprints. MISMATCH/UNKNOWN Native profile results produce prominent warnings; the tool still retains the raw canonical diff, but symbolic interpretation is unsafe and must not be used as a cross-module semantic comparison. Equal counts alone never establish identity. The Native fixture’s `module.ini` says `Calradia`, while WMMX metadata says `Native`, and its profile result remains `PARTIAL_MATCH`. A same-module parse is useful for inspection but does not establish campaign provenance. For cross-module investigations, compare raw/canonical paths only where the entity identity match is explicitly defensible; never merge arrays by numeric index across different fingerprints.

The parser does not expose schema widths for every primitive, so the report describes the parsed runtime type and bit/byte representation where available rather than inventing a width. Unknown slots/variables retain their numeric path and are not discarded.

## Example

```bash
node tools/compare-saves.mjs --before lord-before.sav --after lord-after.sav \
  --module ./tests/fixtures/native_sav_and_module \
  --metadata ./tests/fixtures/native_sav_and_module/Native.wmmx --relations-only --output lord-relations.json
```

Keep a copy of the unfiltered report. Inspect `warnings`, `compatibility`, ambiguous party identities and the complete diff before drawing conclusions.

