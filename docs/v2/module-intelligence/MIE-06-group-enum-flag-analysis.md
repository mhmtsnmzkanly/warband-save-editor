# MIE-06 — Entity Groups, Enums, Flags & Semantics

## Durum

**DONE_WITH_LIMITATIONS.** First conservative outputs are available as `module.groupAnalysis`: symbol-prefix group candidates, raw flag-bit frequency candidates, repeated compiled slot-comparison literal candidates, and a static ID-source audit helper. None are treated as confirmed semantic labels or write authority.

## Analysis from compiled module tables

The same Native (21 table) and Warband Cultures (33 table) trees used in MIE-04/05 were analyzed. Prefixes are extracted from the second underscore-delimited symbol component and are namespaced by the parsed table. Prefixes are only lexical grouping clues; each record is individually retained, and noncontiguous member indices produce separate ranges.

| Module | Indexed records across 9 namespaces | Prefix group candidates | Raw flag-bit candidates | Repeated comparison-literal candidates |
|---|---:|---:|---:|---:|
| Native | 3,473 | 266 | 94 | 242 |
| Warband Cultures | 3,624 | 274 | 94 | 250 |

Raw `flags` and `capabilities` are summarized by namespace, source field and bit number with bounded example entities. The API does not name bits. Repeated numeric literals in slot comparisons are surfaced as `enum-flag-threshold-or-sentinel` candidates only; they remain separate from known source/profile/WMMX meanings.

## Native ID-order cross-check

The local Module System 1.171 ID declarations were parsed as inert assignment text and compared against compiled Native rows by numeric index. Every declaration aligned in the checked tables:

| ID source | Compiled records | Aligned | `_begin` / `_end` markers |
|---|---:|---:|---:|
| `ID_troops.py` | 1,072 | 1,072 | 11 |
| `ID_items.py` | 620 | 620 | 2 |
| `ID_factions.py` | 34 | 34 | 1 |
| `ID_parties.py` | 240 | 240 | 1 |
| `ID_quests.py` | 91 | 91 | 1 |
| `ID_scripts.py` | 610 | 610 | 4 |

The scripts check removes the `script_` ID-source prefix when comparing with compiled script IDs. SHA-256 values: `ID_troops.py` `2dc647b0e7014a1b5e79f742e5f8b4a66426616acff72cab79b3d61a047acc3f`; `ID_items.py` `92912fad2fe47c066db87326bca2fd5480e942b099a88457feecf7839aee819a`; `ID_factions.py` `c1c6f9f466b7ea6b38dcca2bb1b1ad214f86f8b2be65ffb87df86cd60d57317f`; `ID_parties.py` `1ae414d01e942826a247aa173b9a14afe0ab6fcff94dbc6287d85e46bde7b148`; `ID_quests.py` `5b8211b4f50ff284d2b27dde4ac1d409f64a36c3c62bbf5f71fb060e153371c5`; `ID_scripts.py` `f43ebdf6c5e767d93c834d4714686b9d077cec6148ffb432f7a62a75f2d1d467`.

### Source-verified Native faction range

The bundled 1.171 archive supports one explicit positive range cross-check, beyond syntactic ID markers: `module_constants.py` sets `kingdoms_begin = "fac_player_supporters_faction"` and `kingdoms_end = "fac_kingdoms_end"` (lines 1366–1367); `module_scripts.py` uses that pair in `try_for_range` (line 72). `header_operations.py` documents `try_for_range` as lower-bound through upper-bound minus one (lines 21–22), and `is_between` as greater-than-or-equal to the lower bound and less than the upper bound (line 44). The aligned `ID_factions.py` and compiled Native table place `fac_player_faction` at 13, supporters at 14, `fac_kingdom_1` through `fac_kingdom_6` at 15–20, and `fac_kingdoms_end` at 21. This verifies the Native kingdom family indices 14–20 for the pinned source/table pairing; it does not transfer that range to other modules or prove that their compiled tables came from this source revision. `header_operations.py` SHA-256: `534f6be2354fb27096f0d8d2ac19f0a99c21b23def45a2734f965dfd4e1941d2`; `module_constants.py`: `74c04a2a9cc7a5c2cb7681b6e00ebed308f6b59b859dbe20048b1f3903182d21`; `module_scripts.py`: `f91321e621d67d55da5013e10e8beb45605c3f23447aaf5fad5e5340dc9ff205`.

The `parseModuleIdSymbols()` source audit format is version 2 and retains one-based, end-exclusive source columns for both the symbolic identifier and numeric assignment value. Tests verify the spans against source text; the helper remains an audit utility and does not bundle or execute ID-source files.

The `parseModuleIdSymbols()` source audit format is version 2 and retains one-based, end-exclusive source columns for both the symbolic identifier and numeric assignment value. Tests verify the spans against source text; the helper remains an audit utility and does not bundle ID-source files.

## Evidence separation and limits

- Generated prefix groups (`group:<namespace>:prefix:<token>`) and flag bits are marked candidates; static source IDs, profiles and WMMX remain distinct evidence sources.
- No group/occupation, enum, reference, sentinel, flag or boundary is inferred from numeric value alone. Compiled field flag bits have no names here.
- Static source-ID count/order alignment does not prove that the selected compiled module was built from that exact source revision. Source-derived text is stored only as local audit evidence; the upstream Module System archive has no explicit license declaration (see MIE-03).
- Custom mods need their own source evidence to move semantic candidates beyond unknown. Different prefix order or field bit use remains module-specific.
- Package-close `npm run build` succeeded; `node --test --test-concurrency=1 tests/*.test.js` passed **219/219** (658.8 seconds).
- Slot comparison literal collection is bounded per scope/slot and may omit additional distinct values when its cap is reached; full IR is retained separately.
