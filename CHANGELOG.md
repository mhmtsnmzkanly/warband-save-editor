# 2026-12-11 — MIE-09.52 Portable Skin Projection Completion

- Completed the optional-table projection audit. Portable `skins` records now retain parsed raw constraint rows and the beard-count source line in addition to full raw rows and token spans; import validates constraint framing/count and the beard count against its source row. ModuleDictionary identity advances to v32.
- Focused tests passed 71/71; two builds reproduced 1,407,163 bytes, SHA-256 `d11d214519e014ac550ee8f7179ca2a71a595a7ebf8909cfd2baeffb233910c3`. Full serial regression passed **277/277** in **1,318.631 seconds** with Node heap 3 GiB. The release-candidate work is **DONE_WITH_LIMITATIONS / CONDITIONAL**: exact paired saves, controlled campaign transitions, game/platform validation and applicable redistribution terms remain external acceptance gates.

# 2026-12-10 — MIE-09.51 Portable Compiler Usage Tables

- Portable ModuleDictionary now exposes parsed `variable_uses.txt` and `tag_uses.txt` rows, retaining raw records, use entries, exact source lines and token spans. Import validates table alignment, raw/projection consistency, numeric fields and span structure. Empty tag-use rows remain explicit; no variable or tag semantics are inferred. Cache identities advance to `compiled-module-v20` / `warbender-module-dictionary-v31`.
- Cultures/Economy/NativeCoop v0.0.82/v0.0.91 pass **1,442 / 1,204 / 1,629 / 1,640** variable-use token checks; each has 26 tag-use rows, all empty. Default-limit dictionaries re-export byte-identically at **38,694,130 / 36,147,189 / 43,208,106 / 43,588,233 bytes**.
- Focused module tests **71/71**; full serial regression **277/277** in **1,276.074 seconds**, Node heap 3 GiB. Two builds reproduce **1,406,186 bytes**, SHA-256 `88ae2ab25d403bf3ce16ad4d45ca6deb5b9f10cc0c4ab5f0fb9bacd431e7879e`.

# 2026-12-10 — MIE-09.50 Portable Simple and Regular Trigger Operation Data

- `simple_triggers.txt` and `triggers.txt` portable dictionary rows now retain raw condition/consequence operation blocks, timing tokens/spans and declared operation-count tokens/spans. Import validates operation framing, source line, token widths and declared count agreement; trigger code remains uninterpreted and unexecuted. Cache identities advance to `compiled-module-v19` / `warbender-module-dictionary-v30`.
- Cultures/Economy pass **12,217 / 12,151** exact operation/count-token checks; NativeCoop v0.0.82/v0.0.91 pass **13,556 / 13,476**. Default-cap imports re-export byte-identically at **38,539,770 / 36,018,629 / 43,033,382 / 43,412,313 bytes**, within the shared 48 MiB / 2,000,000-node limits.
- Focused `tests/module.test.js` passed **71/71** with 3 GiB Node heap; full serial regression passed **277/277** in **1,242.724 seconds**. Two builds reproduce **1,402,915 bytes**, SHA-256 `66e068359c30d35717b28ebbeb14840ff8b4b8ffe41cde7e92a6a65cebd57131`.

# 2026-12-10 — MIE-09.49 Portable Script Operation Source Data

- Generated ModuleDictionary now preserves every `scripts.txt` script header and operation block as a compact source payload: script ID/parameter tokens, count token, exact source lines and spans, and raw opcode/operand rows. Import validates script order/count against the module inventory and analysis summaries, numeric token shape, operation/source-line framing and span widths. Cache identities advance to `compiled-module-v18` / `warbender-module-dictionary-v29`; script rows remain inert and are never executed.
- Cultures/Economy pass **144,917 / 129,721** exact token checks and default-cap byte-identical round-trips at **38,253,171 / 35,733,589 bytes**. NativeCoop v0.0.82/v0.0.91 pass **186,374 / 190,515** checks and round-trip at **42,716,473 / 43,097,601 bytes**, within the 48 MiB / 2,000,000-node limits.
- Focused module suite **71/71** and full serial regression **277/277** in **1,218.997 seconds**, with Node heap 3 GiB. An initial run found a provenance path on synthetic dictionaries without a script payload; fixed the guard and reran both suites successfully. Two builds reproduce **1,402,900 bytes**, SHA-256 `d9bea5b08b6a2558f2733ceb6778a5eedaa2b69a6309f128b7998d63c2eda371`.

# 2026-12-10 — MIE-09.48 Portable Conversation Operation Source Data

- `conversation.txt` portable ModuleDictionary records now preserve every condition/consequence operation row as inert raw opcode/operand tokens with exact source line and token spans. Packed count-token and operation-row data are validated during import against dialog order, declared block counts, token widths and source spans; no dialogue behavior is inferred or executed. Parser/cache identity advances to `compiled-module-v17` and dictionary identity to `warbender-module-dictionary-v28`.
- Pinned Cultures and Economy Mod dictionaries pass **44,754 / 44,543** exact operation-token checks and byte-identical default-cap import/export at **34,636,769 / 32,494,232 bytes**. NativeCoop v0.0.82/v0.0.9/v0.0.91 pass **44,980** checks each and round-trip at **38,061,454 / 38,333,566 / 38,340,112 bytes**. All stay below the shared 48 MiB and 2,000,000-node limits.
- Focused `tests/module.test.js` passed **71/71** with a 3 GiB Node heap; the full serial regression passed **277/277** in **1,190.808 seconds** with the same heap setting. The focused suite exceeds the default Node heap during the large Native/Big Diff dictionary round-trip; it was not skipped or weakened. Two builds reproduce **1,400,962 bytes**, SHA-256 `55ba313883071f42db225be8a08e1f93aca94a296c2a08796605f2cce3b817f1`.

# 2026-12-10 — MIE-09.47 Portable Animation Frame Source Data

- Portable `actions.txt` records now preserve each animation frame's ten raw tokens, exact source line and compact token spans in one bounded JSON string. Import validates declared frame counts, token widths, source-line order and span framing. Parser/analyzer behavior is unchanged; no animation meaning or runtime behavior is inferred. Dictionary cache identity advances to `warbender-module-dictionary-v27`.
- NativeCoop v0.0.9/v0.0.91 each retain 672 action headers and 691 frames; all **6,910** frame-token spans per archive map to exact source text. Their dictionaries are **37,170,918 / 37,177,464 bytes**, import under the 48 MiB cap and re-export byte-identically.
- Focused `tests/module.test.js` passed **71/71**; `npm run build` reproduced twice at **1,400,025 bytes**, SHA-256 `ecc044511c1a842b779f54c00ea9b92e1b42679b5b628474944843dfbd0cedc6`; full serial regression passed **277/277** in **456.509 seconds**.

# 2026-12-10 — WP-08.5/08.6 NativeCoop exact-version audit

- WarbandTogether v0.0.9 and v0.0.91 public archives were downloaded and inspected. Neither contains a `.sav`; each has the same 33 supported parsed tables, but nine compiled files differ and application module fingerprints differ (`60797d0c…1396621` vs `bf3240cd…921d88`).
- v0.0.9's 33-table module tree generated a 37,016,142-byte ModuleDictionary that imported and re-exported byte-identically (SHA-256 `352cea5bd63e7ae9cbd9ae095e20312fe3b6d84bfe06ff43e0ad9b20521bc3be`).
- The v0.0.91 release says its save carries over from v0.0.9, but its compiled tables are not identical. A v0.0.9 save requires exact-version table checks; no save or game-load evidence is available. OE-15 remains open. Full details and archive hashes are in `docs/v2/OPEN_EVIDENCE.md`.

# 2026-12-10 — MIE-09.46 Portable ModuleDictionary Import Size

- **Changed:** Raised portable JSON import cap from 32 MiB to 48 MiB to admit a verified 37,022,688-byte custom compiled-module dictionary. The browser file-size gate uses the exported shared limit. Existing depth, node and individual text bounds remain active.
- **Verification:** Default NativeCoop dictionary import/export is byte-identical (SHA-256 `95cd162bbda36a16eb348a5f237d4ac0da2d9cb93415dae1096259698c9e86c6`); test covers aggregate input above 32 MiB and an explicitly smaller cap. Focused `tests/module.test.js` passed **71/71**; `npm run build` produced identical output twice (**1,398,692 bytes**, SHA-256 `541e5513d8d98105c1b46e4053c32e02c7d57f414da0c1c5afe91e5f4b8947c9`); full serial regression passed **277/277** in **694.932 seconds**, including Chromium, Firefox and WebKit standalone startup and matching module/save intake with networking disabled, zero external requests and zero page errors. The comprehensive Chromium Big Diff inspection/edit/undo/redo/verified-export flow also passed with networking disabled and zero external HTTP(S) requests. Chromium `file://` also imported the real NativeCoop JSON through the UI in inspection-only mode with zero page errors or external HTTP(S) requests. Focused tests explicitly ran both WMMX-present and no-WMMX Native fallback flows with networking disabled; both passed with zero external requests and zero page errors.

# 2026-12-07 — MIE-09.45 Simple/Regular Trigger Count Token Lineage (DONE)

- Portable table payloads now retain simple/regular trigger timing tokens/spans, operation-block declared-count tokens/spans and operation-row counts; import validates framing and counts. Cache identity advances to `compiled-module-v16` / `warbender-module-dictionary-v26`.
- Cultures passes **345** exact source-token checks (110 simple / 25 regular rows); Economy Mod passes **340** (110 / 24). Default-cap imports re-export byte-identically; dictionaries are **33,409,229 / 31,197,042 bytes**, leaving Cultures **145,203 bytes** under the 32 MiB cap. Focused module suite/build/full serial regression pending.

# 2026-12-06 — MIE-09.44 Map-Icon Operation Count Token Lineage

- Map-icon parser records retain the declared operation-block count token/span; portable ModuleDictionary entities pack it as one scalar and validate count/token width against retained operations. Parser/dictionary cache identity advances to `compiled-module-v15` / `warbender-module-dictionary-v25`.
- Cultures and Economy Mod pass 345 / 340 exact source-token checks and default-cap byte-identical re-export. Focused module suite passes **71/71**; full serial regression passes **277/277** in **722.049 seconds**. Two builds reproduce **1,398,687 bytes**, SHA-256 `d058cb188bda035b69bf64f2b47942ab98fa0ec8128d4f5539b67a844868e222`.

# 2026-12-06 — MIE-09.43 Lossless Portable Span Interning

- Portable import now interns equal source-column spans as shared frozen objects, reducing decoded tree nodes without changing the JSON wire format. Cultures/Economy default-cap imports use **1,497,227 / 1,388,372 effective nodes** and re-export byte-identically. Focused module tests pass **70/70**; full serial regression passes **276/276** in **773.729 seconds**.
- Pinned span audit: **208,065 / 38,204** Cultures span occurrences/unique coordinates; operation-block count-token mappings total **1,399 / 1,328**. Two builds reproduce **1,394,999 bytes**, SHA-256 `a38aa7abf49ad0a919a0ccbec34916fa03ec59e94dc1994a5a6ead9f9beccd67`.

# 2026-12-06 — MIE-09.42 Operation-Block Count Token Provenance (DONE_WITH_LIMITATIONS)

- Parser and portable packed source data retain operation-block declared-count tokens and source spans for scene props, presentations and mission templates; dictionary import validates the counts, token spans and operation rows. Cache identity advances to `compiled-module-v14` / `warbender-module-dictionary-v24`.
- Added pinned source-token checks total **1,399 / 1,328**; byte-identical dictionary round-trips pass with a temporary 3M-node audit allowance. Focused module tests pass **70/70**; full serial regression passes **276/276** in **744.506 seconds**. Two builds reproduce **1,394,728 bytes**, SHA-256 `1de18963240162e1a0adcd9acf57be2778279d85e8007a82a17408fddad2454f`. Current Cultures input decodes to **2,006,810 nodes**; even removing the three new packed fields leaves **2,006,807**, above the unchanged 2M limit. MIE-09.43 tracks lossless node compaction and default-cap round-trip acceptance.

# 2026-12-06 — MIE-09.41 Packed Conversation Metadata Lineage

- Portable dictionaries retain conversation identity, state IDs, raw text/voiceover and six named source spans in a table-level payload; import validates values and spans. Cache identity advances to v23. Dialog operation bodies remain parser-only.
- Pinned Cultures (2,773 dialogs) and Economy Mod (2,769) passed **33,252** exact source-token checks and byte-identical round-trips. Payloads: **775,344 / 774,358 bytes**; dictionaries: **33,305,150 / 31,168,934 bytes**, under the 32 MiB limit.
- Focused tests **70/70**; two builds reproduced **1,394,763 bytes**, SHA-256 `13a2a88fdc7a00fb07005b5d6faf6379c5fc9c4cd536309ffff50d365b9bbb17`; full serial regression **276/276** in **498.115 seconds**.

# 2026-12-06 — MIE-09.40 Packed Presentation Trigger Source Data

- Portable dictionaries preserve presentation trigger intervals and operation raw tokens/source spans in one table-level payload. Import validates framing/counts/spans; cache identity advances to v22.
- Pinned Cultures (131 triggers / 13,716 operations) and Economy Mod (106 / 10,552) passed **90,598** exact source-token checks and byte-identical round-trips. Payloads **1,099,199 / 847,595 bytes**; dictionaries **32,490,830 / 30,355,656 bytes**, below the 32 MiB limit.
- Focused tests **70/70**; two builds reproduced **1,392,939 bytes**, SHA-256 `a36e83920f28e7d4e848ef0e9ef624ed2f140078aff1a5017906cc43eff56a14`; full serial regression **276/276** in **512.379 seconds**.

# 2026-12-06 — MIE-09.39 Packed Mission Template Nested Source Data

- Portable dictionaries preserve mission-template entry-group fields/spans, trigger timing, and condition/consequence operation tokens/spans in one table-level payload. Import validates nested counts and span widths; cache identity advances to v21.
- Pinned Cultures (1,377 groups / 584 triggers / 11,779 operations) and Economy Mod (1,289 / 564 / 10,831) passed **99,782** exact source-token checks and byte-identical dictionary round-trips. Payloads: **1,030,815 / 950,916 bytes**; dictionaries: **31,261,559 / 29,407,855 bytes**.
- Focused tests **70/70**; two builds reproduced **1,390,736 bytes**, SHA-256 `b9ec33d95aa1b2cda10b10cc1d6871e762a3c97a22430cfd753a0a035b2e3e1e`; full serial regression **276/276** in **572.138 seconds**.

# 2026-12-06 — MIE-09.38 Packed Scene-Prop Trigger Source Data

- Portable dictionaries preserve every scene-prop trigger interval and operation raw token/source span in one table-level payload; import validates framing, counts and token widths. Cache identity advances to v20.
- Pinned Cultures (100 triggers / 1,421 operations) and Economy Mod (94 / 1,318) passed **9,586** exact source-token checks and byte-identical dictionary round-trips. Payloads: **110,851 / 103,007 bytes**; dictionaries: **30,099,583 / 28,335,610 bytes**.
- Focused tests **70/70**; two builds reproduced **1,388,042 bytes**, SHA-256 `9523fcfaba19391a06556ecf0cd1fbf67003d37d7c5e969a08cfaeebd0134df0`; full serial regression **276/276** in **515.072 seconds**.

# 2026-12-06 — MIE-09.37 Packed Scene-Prop Header Token Lineage

- Portable dictionaries now retain all six scene-prop header fields and compact spans in one table-level payload. Import rejects malformed mappings and detached projections; cache identity advances to v19.
- Pinned Cultures (1,046 rows) and Economy Mod (1,026) passed **12,432** exact source-token checks and byte-identical dictionary round-trips. Payloads: **121,874 / 119,136 bytes**; dictionaries: **29,975,720 / 28,220,509 bytes**.
- Focused module tests **70/70**; two builds reproduced **1,385,863 bytes**, SHA-256 `6fa61493a2aff3530a74fb02d18e635aa37c4ef5e7ba6f733e858502d3a3a165`; full serial regression **276/276** in **648.277 seconds**.

# 2026-12-06 — MIE-09.36 Mission Template Source Token Lineage

- Portable mission-template rows preserve raw header fields, compact token spans for ID/display ID/flags/type, and description line/span. Import rejects malformed mappings and detached projections; dictionary cache identity advances to v18.
- Pinned Cultures (50 templates) and Economy Mod (49) passed **495** exact source-token checks and byte-identical dictionary round-trips. Dictionaries: **29,839,163 / 28,086,970 bytes**.
- Focused module tests **70/70**; two builds reproduced **1,384,443 bytes**, SHA-256 `2b9a9ffd40fd6ee3426ce3d94b6426f843ea301fc40ab12e4ecd601ad8369564`; full serial regression **276/276** in **515.061 seconds**.

# 2026-12-06 — MIE-09.35 Presentation Header Token Lineage

- Portable presentation rows retain raw header fields and compact ID/flags/mesh/trigger-count spans. Import rejects malformed token mappings and detached projected fields; cache identity advances to dictionary v17.
- Pinned Cultures (56 rows) and Economy Mod (44) passed 224/176 exact source-token checks and byte-identical dictionary round-trips. Cultures: **29,829,047 bytes / 1,999,313 nodes** (687 under cap); Economy Mod: **28,077,073 bytes / 1,870,696 nodes**.
- Focused module suite **70/70**; two clean builds **1,382,814 bytes**, SHA-256 `fd6df5718f38fc1ad7c7ced95b1e63bcf7895a5424b975087c1d0b19531a3c2f`; full serial regression **276/276** in **508.397 seconds**.

# 2026-12-06 — MIE-09.34 Skin Source-Row Token Lineage

- Portable skin records now retain packed raw lines and full per-line token spans; import rejects incomplete line maps, token mismatch and detached source-header identities. Cache identity advances to dictionary v16.
- Pinned Cultures and Economy Mod each passed **622** exact source-token checks across two skin records and byte-identical dictionary round-trips. Cultures: **29,820,454 bytes / 1,999,201 nodes** (799 under cap); Economy Mod: **28,070,352 bytes / 1,870,608 nodes**.
- Focused module suite **70/70**; two clean builds **1,381,569 bytes**, SHA-256 `fa1cf298815d0525bc6232aec7bc4270728ebf47d2079674380e2e56e1a4c39e`; full serial regression **276/276** in **508.321 seconds**.

# 2026-12-06 — MIE-09.33 Sound and Sample Token Lineage

- Portable sound/sample projections now preserve raw field values and compact token spans, including sound variant sample/weight pairs. Import validates span framing and ID/flags/count projections; cache identity advances to dictionary v15.
- Cultures (200 sounds/366 samples) passed 2,252 exact source-token checks; Economy Mod (178/366) passed 2,142. Byte-identical round-trips pass. Cultures: **29,788,034 bytes / 1,999,197 nodes** (803 under cap); Economy Mod: **28,037,932 bytes / 1,870,604 nodes**.
- Focused module tests **70/70**; two clean builds **1,379,625 bytes**, SHA-256 `fdd61178a2b6514bd38a083f7417176e795895b5a8b787c55b963fefed7caebe`; full serial regression **276/276** in **505.289 seconds**.

# 2026-12-06 — MIE-09.32 Dialog-State Token Lineage

- Portable dialog-state projections retain compact ID token spans; import validates span shape and width. Dictionary cache identity advances to v14.
- Pinned Cultures and Economy Mod passed exact source-token checks for 1,354 and 1,361 rows, with byte-identical dictionary round-trips. Cultures: **29,716,823 bytes / 1,998,065 nodes** (1,935 under cap); Economy Mod: **27,970,102 bytes / 1,869,516 nodes**.
- Focused module suite passed **70/70**; two clean builds reproduced **1,377,746 bytes**, SHA-256 `e902694378723dac5193342425ae81dfca5997a916c24326d133068d60020e9b`; full serial regression passed **276/276** in **452.579 seconds**.

# 2026-12-06 — MIE-09.31 Action Header Token Lineage

- Portable `actions.txt` projections retain packed raw header fields and compact ID/flags/type/frame-count spans. Import rejects incomplete spans and projection disagreement; adding these fields bumps the dictionary cache identity to v13. Frame records remain parser-only.
- Pinned Cultures and Economy Mod each passed 2,680 exact source-token checks across 670 actions and byte-identical dictionary round-trips. Cultures: **29,673,500 bytes / 1,996,711 nodes** (3,289 under cap); Economy Mod: **27,926,555 bytes / 1,868,155 nodes**.
- Focused module suite passed **70/70**; two clean builds reproduced **1,377,235 bytes**, SHA-256 `d92c6a14cb9d40a55a338321f89df57e14996eb21f50c6aa3fdda395c3cf2b52`; full serial regression passed **276/276** in **510.617 seconds**.

# 2026-12-06 — MIE-09.30 Quick-String Token Lineage

- Portable `quick_strings.txt` projections retain compact ID/text source spans. Dictionary import validates span presence, token widths and raw/projected values.
- Pinned Cultures and Economy Mod passed exact source-token checks for 881 and 670 rows respectively (3,102 tokens), with byte-identical dictionary round-trips. Cultures: **29,573,562 bytes / 1,995,371 nodes** (4,629 under cap); Economy Mod: **27,826,916 bytes / 1,866,815 nodes**.
- Focused module suite passed **70/70**; two clean builds reproduced **1,375,976 bytes**, SHA-256 `f500479d3474bf2eaa6f837de8de7cf11a1068f582faf7443466fff5090ca4ed`; full serial regression passed **276/276** in **777.311 seconds**.

# 2026-12-06 — MIE-09.29 Music Table Token Lineage

- Portable `music.txt` rows now retain three compact named token spans; import validates all spans against the three raw fields.
- Pinned Cultures and Economy Mod each passed 222 exact token/source checks and byte-identical dictionary round-trips. Cultures: **29,535,539 bytes / 1,994,490 nodes** (5,510 under cap); Economy Mod: **27,797,968 bytes / 1,866,145 nodes**.
- Focused module suite passed **70/70**; two clean builds reproduced **1,375,271 bytes**, SHA-256 `7f4d03a891434539d495d742381123248f1076fdf95c46e7c2f447bd6b5d7bb3`; full serial regression passed **276/276** in **539.965 seconds**.

# 2026-12-06 — WP-08.6 Offline Native Edit and Export

- With Chromium offline before `file://` navigation, loaded the local Native module and save, edited player Gold, verified Undo/Redo, and downloaded/reparsed an export with the edited value. No page errors or external requests. Evidence covers this action path only.

# 2026-12-06 — MIE-09.28 Skill Table Token Lineage

- Portable skill projections now carry five named source spans and one packed raw-token array. Import validates every span and the ID, name, attribute, max-level and description projections.
- Pinned Cultures and Economy Mod each passed 210 exact token-to-source checks and byte-identical dictionary round-trips. Cultures: **29,531,839 bytes / 1,994,416 nodes** (5,584 nodes under cap); Economy Mod: **27,794,268 bytes / 1,866,071 nodes**.
- Focused module suite passed **70/70**; two clean builds reproduced **1,374,681 bytes**, SHA-256 `1261fc0b0a1434cb4393a522e85879b70d914d387bf81f895166c3dbe93f4a17`; full serial regression passed **276/276** in **587.734 seconds**.

# 2026-12-06 — MIE-09.27 Troop Header Token Lineage

- Validated every Native and Big Diff troop header token against its exact source-line span. Portable dictionary import rejects malformed span widths and ID, name, plural-name, flags or static-faction projections that disagree with raw header fields; v1 dictionaries without raw header fields remain supported.
- Focused module suite passed **70/70**; build passed; full serial regression passed **276/276** in **633.832 seconds**. Two clean builds reproduced **1,373,448 bytes**, SHA-256 `0b2e2a0e06dc8f1ada7ad4c7a0ca7cff2c7e59b57316ada917837eed361d84b8`.

# 2026-12-06 — WP-08.6 Clean Release Artifact Reproduction

- Removed the generated `index.html` and ran `npm run build` twice from an absent output. Both builds reproduced **1,372,290 bytes**, SHA-256 `02bedc057bc569ad5cdf57833a19d6fe2d4efe7fe9a0695c722048a414e4d5d4`.
- HTML inspection found two inline scripts and two inline stylesheets, with no external script/style references. Full serial regression passed **276/276** in **570.456 seconds**. Whole-app offline isolation and external game/platform/rights acceptance remain open.
- Chromium was also set fully offline before opening the artifact via `file://`; the editor mounted without page errors or external requests.

# 2026-12-06 — WP-08.6 Offline Local Module and Save Intake

- With Chromium offline before navigation, loaded the local Big Diff module and `tests/fixtures/sg00-big-diff-module.sav` through the standalone artifact. The app displayed the WRDR header and 1,174 records with zero page errors and external requests.
- This extends offline evidence to local file intake; it does not establish that every editor action or the game runtime works offline.

# 2026-12-06 — MIE Item-table Token Lineage Validation

- **Source evidence:** Native and Big Diff item definitions map header fields, mesh variations, merchandise-faction counts and trigger-row tokens to source text.
- **Import integrity:** ModuleDictionary validates raw/projected item values, header span completeness, variation values, faction/trigger counts, and trigger token spans. Portable round-trips are byte-identical; malformed headers and triggers are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **70/70**; build passed; full serial regression passed **276/276** in **570.456 seconds**. Artifact: **1,372,290 bytes**, SHA-256 `02bedc057bc569ad5cdf57833a19d6fe2d4efe7fe9a0695c722048a414e4d5d4`.

# 2026-12-06 — MIE Tableau-material Header Token Validation

- **Source evidence:** Every Native and Big Diff `tableau_materials.txt` record retains nine header token spans that map to its source line.
- **Import integrity:** Portable ModuleDictionary import requires all nine spans, validates their widths against raw header tokens, and checks the projected ID. Dictionaries round-trip byte-identically; malformed spans are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **70/70**; build passed; full serial regression passed **276/276** in **554.838 seconds**. Artifact: **1,369,843 bytes**, SHA-256 `b924125b76037504db6020180dd11ab9e1ef7210666a809d340e61a1715fccb9`.

# 2026-12-06 — MIE String-table Token Lineage Validation

- **Source evidence:** Native and Big Diff `strings.txt` record IDs and text tokens map to their exact source columns.
- **Import integrity:** ModuleDictionary checks the two raw fields, token-span widths and projected ID/text values. Portable round-trips are byte-identical; malformed spans are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **70/70**; `npm run build` passed; full serial regression passed **276/276** in **510.061 seconds**. Artifact: **1,369,341 bytes**, SHA-256 `415725d97b65fd177f02ee7fccbba407d4f8e134d6c65ae51a5413524fae5def`.

# 2026-12-06 — MIE Menu Token Lineage Validation

- **Source evidence:** Native and Big Diff `menus.txt` menu headers and each menu item’s ID, text and door token map to exact source spans.
- **Import integrity:** ModuleDictionary validates all header spans, projected menu fields, declared item counts and item spans. Portable round-trips are byte-identical; malformed spans or item counts are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **70/70**; `npm run build` passed; full serial regression passed **276/276** in **495.508 seconds**. Artifact: **1,368,839 bytes**, SHA-256 `cc383f4a9ad4d3f68bad7cafd78e837ac074a9873cc477cb97d166d7ee561954`.

# 2026-12-06 — MIE Particle-system Token Lineage Validation

- **Source evidence:** Native and Big Diff `particle_systems.txt` header fields, five curve rows, emission row and angular row map token-by-token to source lines.
- **Import integrity:** ModuleDictionary validates header/raw value agreement, all nested span widths and finite numeric payload values. Portable round-trips are byte-identical; malformed nested spans are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **70/70**; `npm run build` passed; full serial regression passed **276/276** in **504.647 seconds**. Artifact: **1,367,776 bytes**, SHA-256 `97efdc26149580f60641a7ae597c92607f806825512682b9a8db649ee5d1e5c7`.

# 2026-12-06 — MIE Scene Token Lineage Validation

- **Source evidence:** Native and Big Diff `scenes.txt` header fields, passage/chest counts and indices, and terrain token map to exact source columns.
- **Import integrity:** ModuleDictionary import validates all 11 header spans, list/count alignment, integer index tokens, and terrain span. Portable dictionaries round-trip byte-identically and malformed spans are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **70/70**; `npm run build` passed; full serial regression passed **276/276** in **515.768 seconds**. Artifact: **1,366,601 bytes**, SHA-256 `fa44597e39ac7be2e67359b0be7f9170938c1a248fb56dacbe42b6266f7ffeb3`.

# 2026-12-06 — MIE Information-page Token Lineage Validation

- **Source evidence:** Native and Big Diff `info_pages.txt` IDs, titles and complete text tokens map to their exact source columns.
- **Import integrity:** ModuleDictionary import validates all three token spans against raw fields and verifies the projected ID/title/text values. Byte-identical portable round-trips pass; malformed spans are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **69/69**; `npm run build` passed; full serial regression passed **275/275** in **523.563 seconds**. Artifact: **1,365,281 bytes**, SHA-256 `84318ae3ac42fa0082d1f9ed16c17e9a6c5b78eb8dd3c00b2c2f640ff8abfa2f`.

# 2026-12-06 — MIE Map Icon Token Lineage Validation

- **Source evidence:** Native and Big Diff `map_icons.txt` header fields and trigger interval tokens map to exact source lines. Portable ModuleDictionary import/export preserves byte-identical output.
- **Import integrity:** Import validates all nine header token spans, icon identity, declared trigger count, trigger ordering, interval span widths and raw/numeric interval agreement.
- **Verification:** Focused `node --test tests/module.test.js` passed **68/68**; `npm run build` passed; full serial regression passed **274/274** in **510.893 seconds**. Artifact: **1,364,756 bytes**, SHA-256 `a1790565aafdc89e8793261a0d25c99e68201312547173fc5568a5f9d49179d5`.

# 2026-12-06 — Avoid Reanalyzing Staged Modules When Adding Saves

- **Save-library flow:** Removed a redundant worker fingerprint/parse pass during “Add Save to Library”. Required module files are analyzed when staged; optional WMMX replacement is reanalyzed in its own stage. The save entry now proceeds directly to persistence and normal module-aware reopen.
- **Verification:** Affected Chromium save-add/reload flows passed **2/2**; final serial regression passed **273/273** in **507.848 seconds**, including Chromium, Firefox and WebKit. `npm run build` passed. Artifact: **1,363,734 bytes**, SHA-256 `1d6489e04c7172a46cec37ab9d9e678486770b98b5b8174a2bea9eac84a36b2d`.

# 2026-12-06 — MIE Compiled Party Record Integrity

- **Source evidence:** Every Native and Big Diff `parties.txt` raw field maps to its exact record-row token; the separate bearing token maps to its own source line. Portable dictionaries round-trip byte-identically.
- **Import integrity:** ModuleDictionary import checks the 21 fixed fields, member count at index 21, four-field member tuples from index 22, token-span alignment, and raw/numeric bearing agreement. Malformed counts, tuple framing or bearing spans are rejected.
- **Verification:** Focused `node --test tests/module.test.js` passed **66/66**; `npm run build` passed; final serial suite passed **272/272** in **556.999 seconds**. Artifact: **1,363,341 bytes**, SHA-256 `7240eb7220d44e5479a85579939dd49e861c36993d659b20eb27c4cb1fa243f1`.

# 2026-12-06 — MIE Party-template Member Span Validation

- **Source evidence:** Native and Big Diff `party_templates.txt` headers and all six member positions now have token-by-token source-line regressions, including empty `-1` members and populated four-field tuples. Portable ModuleDictionary round-trips preserve all spans byte-identically.
- **Import integrity:** Import rejects party-template header/member span arrays that are incomplete, mis-sized, or inconsistent with raw member tuples. No portable data fields were added.
- **Verification:** Focused `node --test tests/module.test.js` passed **65/65**; `npm run build` passed; final serial suite passed **271/271** in **581.299 seconds**. Artifact: **1,362,327 bytes**, SHA-256 `7e7b859ec8ed2e572bae425dd9985cf430b0f071b5b878b1864c00c229096159`.

# 2026-12-06 — MIE Faction Token Lineage Validation

- **Source evidence:** Native and Big Diff faction rows now have regression coverage for every raw header field, directional relation value, rank count and rank name token against the original source line; each field survives portable ModuleDictionary import/export byte-identically.
- **Import integrity:** ModuleDictionary import now rejects incomplete or malformed faction header, relation and rank span collections, including spans whose width disagrees with the corresponding raw token. No fields or portable nodes were added.
- **Verification:** Focused `node --test tests/module.test.js` passed **64/64**; `npm run build` passed; final serial `node --test --test-concurrency=1 tests/*.test.js` passed **270/270** in **531.653 seconds**. Artifact: **1,361,223 bytes**, SHA-256 `791cd0a6aca9ab659eb14a75632006b78560a86ed80a9718ea61a056a45bbbb0`.

# 2026-12-06 — MIE Compact Conversation Field Token Spans

- **Portable source lineage:** Each conversation projection now carries a compact named span map for ID, speaker, input state, raw text, output state and voiceover. `decodeCompactTokenSpanPairs()` validates and restores span objects on demand. The compact form keeps the expanded dictionary under its existing node limit.
- **Bounds and cache:** Parser pipeline advances to `compiled-module-v13`; dictionary pipeline to `warbender-module-dictionary-v12`. Warband Cultures: **29,521,898 bytes / 1,994,332 expanded nodes** (2,773 dialog records); Economy Mod: **27,709,088 bytes / 1,859,418 nodes** (2,769 records). Both import under default limits and re-export byte-identically.
- **Evidence:** Native/Big Diff tests cover compact span serialization, exact source-token mapping, malformed helper input and import-time rejection of malformed span maps. Focused module suite **63/63**; `npm run build` passed; final serial regression **269/269** in **577.789 seconds**. Build: **1,360,091 bytes**, SHA-256 `58722288e90a7433d0c920b31dd68486ba1014c2ca772c417f88847c82091cb4`.

# 2026-12-06 — MIE Portable Conversation Metadata

- **Portable dialog records:** ModuleDictionary now includes each parsed conversation row's identity, speaker, input/output state, text, raw text, voiceover and source line. Condition/consequence operation bodies stay parser-only. Conversation namespace provenance points to `conversation.txt`.
- **Bounds and cache:** Parser advances to `compiled-module-v12`; dictionary pipeline advances to `warbender-module-dictionary-v11`. Fresh default-limit imports and byte-identical re-exports: Warband Cultures **29,208,905 bytes / 1,583,011 expanded nodes** across 2,773 dialogs; Economy Mod **27,471,767 bytes / 1,473,428 nodes** across 2,769 dialogs. The previous MIE-09.13 record lists node counts that do not match the current import validator's node traversal; these fresh measurements supersede those historical node figures.
- **Verification:** Native and Big Diff optional-table dictionary test passed; focused module suite passed **63/63**; `npm run build` passed. First serial regression was **268/269** after a Chromium `file://` smoke wait timeout; that test passed in isolation (**1/1**) and a clean final serial run passed **269/269** in **607.721 seconds**. Current artifact: **1,359,069 bytes**, SHA-256 `e9f6661b090f2ad30c8b274c83eb1add98bb39d7f13ce7382e5b0a52f229b970`.

# 2026-12-06 — MIE Bounded Optional Entity Dictionary Projections

- **Portable module data:** ModuleDictionary now includes compact source-line-linked records for skills, music, postfx, actions, skins, dialog states, quick strings, sounds and samples, presentations, scene props, and mission templates. Presentation/scene-prop/mission trigger bodies and action animation frames are represented by counts; script identities remain available through the existing call-graph summary. Conversation rows and operation bodies remain available in parser output but are omitted from portable entity projections to stay within import node limits.
- **Cache and bounds:** Parser pipeline advances to `compiled-module-v11`; dictionary pipeline to `warbender-module-dictionary-v10`. Pinned Cultures round-trip: **28,223,769 bytes / 1,963,823 expanded nodes**. Economy Mod: **26,412,730 bytes / 1,828,953 nodes**. Both pass default 32 MiB / 2,000,000-node import limits and re-export byte-identically.
- **Verification:** Native/Big Diff synthetic optional-table dictionary checks pass; focused module tests **63/63**, full serial suite **269/269** in **525.775 seconds**, build **1,358,887 bytes**, SHA-256 `800fd9023b1d9c8192d01a1dcc3bd1c32323ad3b9661f03f7432c29e2068f973`.

# 2026-12-06 — MIE Mesh and PostFX Parameter Token Spans

- **Parser provenance:** Every `item_kinds1.txt` mesh variation carries mesh-ID/modifier-mask source spans, and numeric parameter values in `meshes.txt` and optional `postfx.txt` carry individually aligned token spans from raw headers. Parsed postfx rows now enter ModuleDictionary as an optional entity namespace with compact, validated spans. Parser cache is `compiled-module-v10`; ModuleDictionary v2 compacts and validates both span families while accepting older dictionaries without them.
- **Portable dictionary:** Spans compact to `start:end` in ModuleDictionary v2; import validates each span against the matching raw header fields. Legacy dictionaries without these optional spans remain importable.
- **Verification:** Native and Big Diff item-variation/mesh parameter tokens plus synthetic optional postfx parameter tokens map to exact source text; dictionary tests cover compact export, restored spans and detached-span rejection. Module tests **63/63**; full serial regression **269/269** in **509.650 seconds**; build **1,356,204 bytes**, SHA-256 `e1a4bd4355561cc9a11187df97bb4873e2480a5914555b929422046fea638c6e`.

# 2026-12-06 — MIE Typed Opcode Reference Role Aliases

- **Referans çözümleme:** Opcode registry’sindeki açık ID rolü eş anlamlıları eklendi: `string_id` → quick strings, `par_sys_id`, `item_kind_id`, eski/yeni scene prop ID’leri, `anim_id`, parti host/joiner ID’leri ve hero troop ID’si. Namespace ile rolü uyuşmayan operandlar eşleştirilmedi. Cache analyzer sürümü `mie-09.9` oldu.
- **Kanıt:** Native derlenmiş ağaçta mevcut hedef tablolar için **1.671/1.671** aday indeksi çözüldü; optional tablolar eksik olduğundan **957** referans denetlenemedi. Warband Cultures ağacında **14.292/14.292** çözüldü. Hiçbir fixture’da aralık dışı indeks bulunmadı. Sonuçlar yalnızca statik indeks adaylarıdır.
- **Doğrulama:** Modül testleri **62/62**, Native ve Big Diff tarayıcı akışları **1/1**, tam seri regresyon `268/268` geçti (511.212 saniye). Build `1.352.722` bayt, SHA-256 `14f679d6ffe05f0e4aa865f768de1d997544a9f9ff34c4fb613f35254da24b43`.
- **Açık sınırlar:** Altı benzersiz namespace/rol operand çelişkisi eşleştirilmeden bırakıldı; sonraki corpus denetimi ortak satırın önceki toplamda iki kez sayıldığını düzeltti (OE-13). Özel processor rolleri, çalışma zamanı semantiği, branch reachability ve write capability bu analizde kanıtlanmaz.
- **MIE-09.10 devamı:** Eşleşmeyen entity etiketi/ID rolü operandları artık bounded `roleConflicts` bulguları olarak kaynak satırı, token spanı ve beklenen namespace ile taşınıyor. Dictionary round-trip ve References görünümü bulguları koruyor; Technical Diagnostics yalnız sayıyı raporluyor. Otomatik çapraz eşleme yapılmıyor. Analyzer cache `mie-09.10`. Focused `tests/module.test.js` passed **63/63**, Native browser flow **1/1**, build succeeded, and full serial `node --test --test-concurrency=1 tests/*.test.js` passed **269/269** in **520.083 seconds**; `index.html` is **1,354,621 bytes**, SHA-256 `6bac4e8f48af0232141b69ead09c209540ef4339823aabade949cf104afd185a`.

# 2026-12-06 — MIE Typed Opcode Entity References

- **Reference analysis:** Added bounded positional cross-reference candidates for tagged operands whose opcode registry role explicitly identifies an entity ID. It resolves indices against present compiled tables for 22 namespaces, including strings, sounds, tracks and tableau materials; destination and numbered roles are retained. Generic values and loop bounds are excluded. Missing optional target tables are counted as not checked, and raw encoded source tokens remain alongside decoded indices.
- **Dictionary/UI provenance:** ModuleDictionary retains capped operation/token-span examples, target IDs and source table links; the References view includes missing-table samples, while Technical Diagnostics remains aggregate-only. Cache pipeline advances to `mie-09.8`.
- **Limits:** These are structural index candidates only. They do not prove identity, gameplay semantics, branch reachability, or write capability.
- **Verification:** `node --test tests/module.test.js` passed **62/62**; focused Big Diff browser flow passed **1/1**; Native Module Intelligence References browser assertions passed **1/1** for resolved typed IDs, raw token/span, and missing optional tables. `npm run build` succeeded; final serial regression `node --test --test-concurrency=1 tests/*.test.js` passed **268/268** in **519.735 seconds**. The standalone artifact is **1,352,213 bytes**, SHA-256 `75441ba451d595870ccc0ca094e57a1b13e206e216a94348a274a2adc8db300f`.

# 2026-12-06 — MIE Party-Template Troop References

- **Analysis and dictionary:** Added candidate cross-references from non-empty party-template member troop indices to `troops.txt`, alongside troop/item faction links. The first tuple field is identified as troop ID in the Native Module System 1.171 party-template definition; `-1` empty members are excluded. Unresolved indices remain visible; this analysis grants no write capability.
- **Fixture evidence:** Native has 78/78 resolved non-empty member references and Big Diff has 123/123; their 300 and 387 `-1` member slots are retained as empty, not dangling. ModuleDictionary provenance retains the source tuple token and both table files.
- **Verification:** Module tests passed **61/61**, targeted Big Diff browser flow **1/1**, final serial regression **267/267** in **519.240 seconds**. Two clean builds matched at **1,347,711 bytes**, SHA-256 `883ba798de38b251fca9fa76f3590961dc95de6c5980ccc330d80c3cb4042e74`.
- **Limits:** Results are positional-index candidates based on the 1.171 source mapping. Other processors/custom mods and game behavior remain unverified.

# 2026-12-06 — MIE Static Faction Reference Candidates

- **Analysis and dictionary:** Added bounded, source-linked positional reference summaries for troop static-faction indices and item merchandise-faction indices against `factions.txt`. Out-of-range and negative indices remain unresolved candidates; this output grants no profile identity or write capability. Module Intelligence exposes a searchable References section, and Technical Diagnostics reports counts only.
- **Verification:** `node --test tests/module.test.js` passed **61/61**; focused Big Diff browser workflow passed **1/1**; `npm run build` succeeded. Final serial regression passed **267/267** in **501.190 seconds**. Two clean builds matched at **1,346,955 bytes**, SHA-256 `242ea65fe440690b533865150f2a8a241005d7b09f3362479c234a7be4bf161c`.
- **Limits:** Resolved means only positional index alignment in parsed tables. It does not prove custom module lineage, semantic use, campaign behavior or edit safety.

# 2026-12-06 — MIE-04 Clobber Evidence in Diagnostics

- **Inspectable analyzer output:** Slot analysis now counts each supported source-verified destination clobber by opcode and carries its Module System 1.171 header line. Diagnostic JSON reports these counts, slot-analysis counters and source references; it still omits operand values and local save paths. Slot-analysis output advances to format v3 and analyzer cache to `mie-09.5`.
- **Verification:** Focused module tests passed **60/60**. The Native diagnostics browser test passed and confirmed clobber counts/source lines in the user-exported report. Final `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed, **266/266** in **494.022 seconds**. Two absent-output builds matched at **1,343,194 bytes**, SHA-256 `d322e773c1b50ee7ff7d6c95088f2bf8dc5d8225a18cae59f6115c04d13a35af`.
- **Source-line regression refinement:** The focused clobber test now asserts the exact 1.171 declaration line for all nine source-verified clobber opcodes (including both accepted `store_agent_hit_points` arities). `node --test --test-name-pattern='source-verified clobbers' tests/module.test.js` passed **1/1** after this test-only refinement.
- **Limits:** Counts are derived from recognized operations with documented arity; they do not claim full engine effects or runtime semantics.

# 2026-12-06 — MIE-04 Alias-Documented Destination Clobbers

- **Targeted invalidation:** Extended source-verified clobber handling to `create_listbox_overlay` (1 operand), `party_prisoner_stack_get_troop_id` and `_get_size` (3 each), `agent_get_time_elapsed_since_removed` (2), `prop_instance_get_scene_prop_kind` (2), and `store_num_regular_prisoners` (2). The 1.171 comments spell these signatures under legacy aliases or contain a documented typo; each names operand 0 as `<destination>`. Only that exact local is invalidated. Analyzer cache advances to `mie-09.4`.
- **Audit method:** Reviewed all 34 entries that failed the bounded exact-name signature scan. Implicit global `reg0` notes were excluded because local slot flow does not track global registers; ambiguous setter/getter comment mismatches were not treated as destination evidence.
- **Verification:** `node --test tests/module.test.js` passed **60/60**; `npm run build` succeeded; final serial regression passed **266/266** in **500.768 seconds**. Standalone `index.html` is **1,342,693 bytes**, SHA-256 `f6fd3c2a139d5461bd455e2716682cd20bd457d18bca810568262434b2059734`.
- **Pinned module rerun:** Warband Cultures (33 files, 88,436 operations) and Economy Mod (33 files, 79,889 operations) parsed under MIE-09.4. Each had 4 `create_listbox_overlay`, 24/8 prisoner stack troop/size getters, 14 removed-agent time getters, 9 prop-kind getters, 3 regular-prisoner counts and 2 random-party-of-template stores. Their direct slot flows were 152/105 and 145/99. Dictionaries round-trip byte-identically at **27,470,691 bytes / 1,907,039 nodes** and **25,759,598 bytes / 1,780,500 nodes**, under the 32 MiB / 2,000,000-node limits. Partial Native/Big Diff temporary folders were excluded from this measurement.
- **Reproducibility:** Two builds from absent output matched at **1,342,693 bytes**, SHA-256 `f6fd3c2a139d5461bd455e2716682cd20bd457d18bca810568262434b2059734`.
- **Limits:** Source comment signatures document operand shapes, not complete engine behavior or runtime side effects.

# 2026-12-06 — MIE-04 Additional Source-Verified Slot Clobber

- **Targeted invalidation:** Added `store_random_party_of_template` as a source-verified destination-only clobber (destination operand 0, exactly two operands; Warband 1.171 `header_operations.py:1294`). It clears only an overwritten tracked local; unsupported arity follows the existing diagnostic path. Analyzer cache advances to `mie-09.3`.
- **Audit refinement:** Rechecking registry entries by assignment name found 137 entries without an exact `operandCount`; 103 have nearby parenthesized source-signature examples, while 34 did not match that bounded scan. This is distinct from the earlier 100-definition heuristic and does not claim the remaining 34 lack source documentation.
- **Verification:** `node --test tests/module.test.js` passed **60/60**; `npm run build` succeeded; final serial regression passed **266/266** in **504.151 seconds**. Standalone `index.html` is **1,342,140 bytes**, SHA-256 `f663509ab1d2ad7b3acd9f3aecf64ecc0ad8ddd7e2c9136ec4fd19f935bb844d`.
- **Limits:** This adds one statically documented destination effect; it does not establish all operation side effects or runtime behavior.

# 2026-12-06 — MIE-04 Source-Verified Destination Clobbers

- **Targeted invalidation:** Added source-verified destination clobber handling for `store_agent_hit_points` (two or three operands) and `store_random_in_range` (three operands), whose destination positions are absent from the current opcode registry. These operations now clear only the exact overwritten tracked local; unsupported operand counts clear all tracked reads and produce a diagnostic. Analyzer cache advances to `mie-09.2`.
- **Evidence and tests:** A reverse audit found 17 source-declared destination positions missing from registry role metadata. Fifteen are already covered by the exact `assign`/transfer signatures; the two new clobber entries address the remaining safe destination-only cases without treating them as value transfers. Focused module tests passed **60/60**; full serial regression passed **266/266** in **496.476 seconds**.
- **Updated real-module measurements:** Native / Big Diff / Warband Cultures / Economy Mod flows: **138 / 22 / 152 / 145** across **94 / 17 / 105 / 99** groups. Dictionaries round-trip at **26,369,613 / 15,120,628 / 27,468,272 / 25,757,474** bytes and **1,836,194 / 1,347,026 / 1,906,836 / 1,780,322** expanded nodes. All remain within 32 MiB / 2,000,000 nodes.
- **Standalone build:** Two builds from absent output matched at **1,342,047 bytes**, SHA-256 `c02f9cedfdca5c73997fc66416e0ec3aabc7ab2d408d664059ee368d2c29d240`.
- **Limits:** This covers two destination writes, not all registry omissions, operand side effects or runtime semantics. WP-08.6 and broader clobber/control-flow evidence remain open.

# 2026-12-06 — MIE-04 Conservative Slot-Flow Boundaries

- **Static dataflow precision:** Slot analysis now uses the existing IR `flowHint` for branch/loop boundaries and script calls. It clears tracked slot reads at those boundaries, counts applied barriers, and documents that path reachability/call side effects remain unmodeled. It still reports flows within a branch when evidence is contiguous.
- **Destination roles:** Audited the 318 opcode registry entries with declared destination roles against the 1.171 source signatures available to the audit; all matched positions were consistent. Added coverage showing same-destination writes invalidate a trace while writes to a different local preserve it.
- **Cache contract and tests:** Analyzer advances to `mie-09.1`. Added regressions showing that flows do not cross `try_begin`, `try_for_range` or `call_script`, that same-destination writes invalidate a trace while unrelated destination writes do not, and that a read/write within the same branch remains visible. Focused module tests passed **59/59**; final full serial regression passed **265/265** in **488.251 seconds**.
- **Current module measurements:** Native, Big Diff, Warband Cultures and Economy Mod slot analyses apply 19,606 / 3,920 / 23,050 / 20,910 flow-boundary barriers and retain 137 / 22 / 151 / 145 direct-flow examples respectively. Dictionary export/import round-trips byte-identically at 26,363,899 / 15,120,628 / 27,462,557 / 25,756,890 bytes, with 1,835,799 / 1,347,026 / 1,906,441 / 1,780,272 expanded nodes. Cultures remains below the 32 MiB and 2,000,000-node caps.
- **Standalone build:** Two builds from absent output matched at **1,341,361 bytes**, SHA-256 `1f5be26b8b55a44310de3503cf8f7f859d0145e3cacc77559082194d7bc1e767`.
- **Limits:** Barriers conservatively stop traces across the annotated operations; no branch graph, variable clobber model, script side-effect model or runtime semantics are inferred. WP-08.6 remains open.

# 2026-12-06 — MIE-04 Fixed-Point and Trigonometric Slot Transfers

- **Transfer coverage:** Added 11 source-verified 1.171 forms for square root/power, trigonometric and inverse-trigonometric functions, and fixed-point conversion. Exact arity is required; traces retain the raw operand spans and source declaration lines without evaluating values. Analyzer cache ID advances to `mie-09.0`.
- **Verification:** Focused module tests passed **57/57**; full serial regression passed **263/263** in **498.772 seconds**. Native, Big Diff and pinned Warband Cultures ModuleDictionary v9 remain deterministic at **11,208,318 / 991,835**, **15,134,552 / 1,347,961**, and **27,510,920 / 1,909,733** bytes/nodes. No new matching transfer occurrences appeared in those compiled fixtures.
- **Build:** Two clean builds from absent output matched at **1,341,184 bytes**, SHA-256 `55e74c066dc4be4ce033b0e98afe83d6a285994f130b02ceffce892fdb747b08`; no external runtime script/style references; Lime notice present.
- **Remaining:** Transfer traces stay bounded and static; no fixed-point/trigonometric values, branch reachability or runtime behavior are computed. Broader control-flow and clobber analysis plus WP-08.6 external acceptance evidence remain open.

# 2026-12-06 — MIE-04 Expanded Source-Verified Slot Transfers

- **Transfer coverage:** Extended bounded traces from six arithmetic forms to include source-declared shift, modulo, min/max, clamp, absolute-value, bitwise and store variants. Each operation is accepted only with the exact 1.171 operand count and tracks a value only when exactly one tracked storage input is present. Signature source lines and raw token spans remain attached; no result is evaluated.
- **Cache and validation:** Analyzer ID advances to `mie-08.9`; parser/dictionary remain `compiled-module-v8` / `warbender-module-dictionary-v10`. Focused module tests passed **57/57**; full serial regression passed **263/263** in **483.194 seconds**. A preceding full run had one unrelated browser smoke timeout; its isolated rerun passed **1/1**, and the final complete rerun passed.
- **Measured dictionaries:** Native **11,208,318 bytes / 991,835 nodes**; Big Diff **15,134,552 bytes / 1,347,961 nodes**; pinned Warband Cultures **27,510,920 bytes / 1,909,733 nodes**, deterministic import/export under 32 MiB / 2,000,000-node limits. Cultures analysis retained 119 flow groups and 171 arithmetic/transform steps.
- **Build:** Two clean builds from absent output matched at **1,340,200 bytes**, SHA-256 `a8b4b2f32091d45708facdab92effaf1e94041b26b83a5c518e3cc0ea133c437`; zero external runtime script/style references; Lime notice present.
- **Remaining:** These are bounded static traces. Branch reachability, complete clobber handling, operation result computation, runtime semantics and external game/license evidence remain open under OE-13 / WP-08.6.

# 2026-12-06 — MIE-04 Arithmetic Slot Flows and Portable Evidence

- **Static transfer analysis:** Follow source-verified `val_add`, `val_sub`, `val_mul`, `val_div`, `store_add` and `store_sub` operations when exactly one tracked slot-read value feeds the operation. Preserve raw operands, token spans and the corresponding Warband Module System 1.171 `header_operations.py` signature line. Malformed arity and multiple tracked inputs remain explicit diagnostics; analysis does not calculate values or claim runtime behavior.
- **Portable dictionary:** Persist bounded slot-flow examples, compact their operand token spans, and attach generated-analysis, module-file and engine-registry provenance. Advance analyzer/dictionary cache IDs to `mie-08.8` / `warbender-module-dictionary-v10`.
- **Verification:** Focused module tests passed **56/56**; full serial regression passed **262/262** in **509.366 seconds**. Pinned Warband Cultures tables yielded 93 portable flow groups and 96 arithmetic transfer steps across 88,436 operations; deterministic import/export measured **27,392,477 bytes**, below the 32 MiB cap. Two clean builds from absent output matched at **1,338,980 bytes**, SHA-256 `f8cfbc472ea95a19d4d1df30e8b54cc656d258ffe7bd785e4b569b9e12309d41`; no external runtime script/style references; Lime notice present.
- **Remaining:** Arithmetic traces are bounded static evidence only. Control flow, general value computation, complete clobber handling and runtime semantics remain open under OE-13; WP-08.6 remains conditional on external game/platform evidence, broader real-save coverage and applicable Warband 1.171 registry redistribution terms.

# 2026-12-06 — OE-13 Format-Version Token Provenance

- **Format headers:** Module table diagnostics now retain the exact source file, line and one-based/end-exclusive token span for parsed format-version numbers. The portable ModuleDictionary file inventory preserves the source span; compact JSON round-trip restores it without changing the version value.
- **Cache contract:** Parser and dictionary IDs advanced to `compiled-module-v8` / `warbender-module-dictionary-v8`; analyzer remains `mie-08.7`.
- **Verification:** Focused `node --test --test-concurrency=1 tests/module.test.js` passed **54/54**; `npm run build` succeeded; full serial `node --test --test-concurrency=1 tests/*.test.js` passed **260/260** in **500.673 seconds**. Two clean builds from absent output matched at 1,336,100 bytes (SHA-256 `1c31a787c52dbca81c0c2a42c5f477b31137ff3342fd12d61565651b5086d74a`); external runtime script/style references: 0; Lime notice: present.
- **Remaining:** OE-13 still needs more parser field lineage, operation dependency/data-flow coverage and typed cross-table reference schemas. WP-08.6 remains conditional on external game/platform evidence, broader real-save coverage and applicable Warband 1.171 registry redistribution rights.

# 2026-12-06 — OE-13 Nested Mission Count Token Provenance

- **Mission-template counts:** Each `mission_templates.txt` row retains separate source file/line/column spans for its entry-group and trigger counts, including both serialized layouts. Diagnostics and the portable file inventory preserve row-indexed sources; compact JSON restores spans and import checks each source token.
- **Pinned custom-module evidence:** Warband Cultures `mission_templates.txt` SHA-256 `47519b7a3dc042eb0781893e0de6b9791b2d0038ee553574c665c91886fd8f84` has 50 rows. All 100 count tokens mapped to source columns. Parser/dictionary v7 round-tripped deterministically at 27,079,999 bytes / 1,880,635 nodes, within the 32 MiB / 2,000,000 limits.
- **Cache contract:** IDs advanced to `compiled-module-v7` / `warbender-module-dictionary-v7`; analyzer remains `mie-08.7`. Focused mission source-map and dictionary round-trip checks passed. Final `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **260/260** in **783.151 seconds**. One initial WMMX status-message timeout passed both isolated rerun and final full rerun.
- **Remaining:** OE-13 remains open for additional parser mappings, aggregate dependencies, control-flow data flow and typed custom-mod references. WP-08.6 remains conditional on external game/platform validation, broader real-save coverage and applicable registry redistribution rights.

# 2026-12-06 — OE-13 Exact Troop Payload Token Provenance

- **Troop payload spans:** `troops.txt` runtime parser retains explicit one-based/end-exclusive spans for all tokens in all five raw rows, with the legacy `payloadTokenColumns` view derived from them. To stay within expanded-node limits, portable dictionaries store one aligned compact `start:end` pair per token and omit the duplicated start-column array; import validates each pair against its raw token.
- **Cache contract:** Parser and dictionary pipeline IDs advanced to `compiled-module-v6` / `warbender-module-dictionary-v6`. Focused module suite passed **54/54**; targeted source mapping/round-trip checks passed **6/6**. Warband Cultures v6 round-trips deterministically at **27,061,699 bytes / 1,879,233 nodes**, including source mapping for 180,796 payload tokens.
- **Portable dictionary bounds:** Native and Big Diff JSON are **11,788,872 / 15,683,747 bytes**, with **918,839 / 1,169,174 expanded nodes**. Warband Cultures v6 round-trips deterministically at **27,061,699 bytes / 1,879,233 nodes**, mapping all 180,796 troop payload tokens. Final regression passed **260/260** in **534.544 seconds**.
- **Build:** Two clean builds from absent output produced the same `index.html`, 1,335,703 bytes with SHA-256 `da3d4cb096bbafe986e8a805fe4cf8fe8bf4c564f055afc42d63900652ef3f4d`.
- **Remaining:** OE-13 stays open for broader parser mappings, complete aggregate dependencies, control-flow/data-flow coverage and custom-module typed reference rules. WP-08.6 remains conditional on external game/platform validation, broader real-save coverage and applicable registry redistribution rights.

# 2026-12-06 — OE-13 Parser Provenance / Bounded Slot-Flow / Compact Dictionary Export

- **Portable lineage:** Each call-graph node now carries direct `sourceIds` for generated analysis and its exact compiled module file, including script nodes with no operations. The dictionary pipeline advanced to `warbender-module-dictionary-v5`, invalidating cached v4 outputs. JSON export is now compact/minified; the default expanded-node bound is 2,000,000 while the import byte limit remains 32 MiB. `variables.txt` global ID token spans are retained in the generated dictionary.
- **Parser source framing:** Party records expose their zero-based member-count index (21), tuple start index (22) and tuple width (4). `variables.txt` global IDs now carry exact token column spans; the parser cache ID advanced to `compiled-module-v5`. Native and Big Diff tests map every party member/count and global ID token back to source; all **1,442** global ID spans in the pinned Warband Cultures tree also map to their exact source rows. Tuple values remain uninterpreted. Parser v5 parsed all 15 available required text tables and all 17 supported optional tables together.
- **Bounded slot-flow trace:** Analyzer pipeline advanced to `mie-08.7`. A sampled read→exact Native `assign` chain→write now retains each copied operand, source line and token span; examples keep the last eight operations and report total/omitted counts. Unsupported copy arity still invalidates the trace, and arithmetic/control flow remains unresolved.
- **Verification:** Focused `tests/module.test.js` passed **54/54**; final `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **260/260** in **634.007 seconds**. The suite includes the 25,000-entry late-reference browser case with result-bound and timer-responsiveness assertions. Native/Big Diff dictionaries measure **10,262,367 / 14,146,516 bytes**; Big Diff uses **1,343,596 / 2,000,000** expanded nodes (656,404 spare; 19,407,916 bytes below 32 MiB). The pinned Warband Cultures dictionary round-trips deterministically at **26,059,381 bytes** and **1,879,258 nodes**. Two clean builds matched at **1,333,087 bytes**, SHA-256 `31c6184371013bcb54faf8e9ae4cba04c590c7f04110c90243a8c8e8f2e5bf34`, with no external runtime scripts/styles and the Lime notice.
- **Remaining evidence:** OE-13 remains open for broader parser mappings and complete dependency/data-flow coverage. WP-08.6 remains conditional on game/platform validation, wider save/mod/version coverage and applicable Warband 1.171 redistribution terms.

# 2026-12-06 — OE-13 Token-Level Aggregate Provenance

# 2026-12-06 — OE-13 Call-Graph Aggregate File Lineage

- **Portable dependency summaries:** Script/container call-analysis nodes now report deterministic file contribution counts for operations, calls, unknown opcodes, condition operations, slot-operation effects and tagged operand categories. ModuleDictionary v2 carries compact node summaries and each node's source-file operation counts; node identity is constrained to one compiled source file, avoiding redundant per-category maps while preserving attribution. Examples remain in analysis output/call evidence and are not duplicated into the portable aggregate.
- **Cache contract:** Advanced analyzer ID to `mie-08.6` so cached summaries from the previous output contract are invalidated.
- **Verification:** Focused `tests/module.test.js` passed **53/53**; final serial `node --test --test-concurrency=1 tests/*.test.js` passed **259/259** in **494.1 seconds**. Native/Big Diff dictionary JSON measures **21,064,529 / 28,954,284 bytes**; expanded Big Diff tree is **1,334,680 / 1,350,000** nodes. Two clean builds from absent output matched at **1,331,942 bytes**, SHA-256 `b7d56aec0dda8f6768365aa315c391943b2a5bc0a8990c0416364b0adf0fce7d`; no external runtime script/style references, Lime notice present.
- **Remaining evidence:** OE-13 remains open for further parser token mappings, complete aggregate dependency graphs, branch-sensitive data flow and custom-mod semantic reference schemas.

# 2026-12-06 — OE-13 Token-Level Aggregate Provenance

- **Added:** Slot comparison literals retain representative source file, operation identity/index, line, opcode and exact comparison-token span, sampled from up to eight distinct files per literal with an explicit overflow count. Enum candidates carry these locations and precise file provenance; unrelated read/write-only files remain excluded. Slot value-kind source counts remain separate. Conflict provenance distinguishes generated analysis, observed slot/group sources and user overrides down to nested values.
- **Cache contract:** Advanced the analyzer pipeline ID to `mie-08.5` so older aggregate results cannot be reused.
- **Verification:** `tests/module.test.js` passed **53/53**. The full serial regression passed **259/259** in **460.9 seconds**. Native and Big Diff dictionary JSON measure **20,384,109 / 28,003,124 bytes**; the Big Diff tree has **1,310,807 / 1,350,000** nodes. Two clean builds from absent output matched at **1,329,427 bytes**, SHA-256 `b03f17e890af76192b8acdb3bca61866644e8e7a4f6899c9bd0d1406aaa09b6a`, with zero external runtime script/style references and the Lime notice. The preceding full run had two browser timeouts; both cases passed in isolation, and the final full rerun passed without failures.
- **Remaining evidence:** OE-13 stays open for exhaustive aggregate dependency lineage, broader parser mappings and complete control-flow analysis.

# 2026-12-05 — OE-13 Provenance & MIE Slot Data Flow

- **Portable file inventory:** ModuleDictionary now includes both `sounds.txt` section count values alongside their nested token locations. Compact v2 export/import coverage verifies values and spans: Big Diff's parsed table maps to its real count lines, while Native's missing optional table remains explicitly missing without invented counts. Advanced the dictionary cache pipeline to `warbender-module-dictionary-v3`. `tests/module.test.js` passed **50/50**; the serial full suite passed **256/256** in **453.9 seconds** and `npm run build` passed. Two clean builds from absent output matched at 1,327,215 bytes (SHA-256 `06ae59f9089a5e8530a05e012ccc57561e23c376536707c2004ecc9a92eccf4e`), with zero external runtime script/style references and the Lime notice.
- **Bounded slot data flow:** Slot analysis now follows a value through the exact two-operand Native 1.171 `assign` operation, as defined in the bundled `header_operations.py`; unsupported arity invalidates tracked flow. A chained read → assign → write fixture verifies both endpoint locations. Advanced analyzer cache ID to `mie-08.2`. `tests/module.test.js` passed **51/51**, full serial regression passed **257/257** in **477.9 seconds**, and `npm run build` passed. Two clean builds from absent output matched at 1,327,594 bytes (SHA-256 `cde65879a7153b215c1bceb36e909e2abf4df5081322e7ddd6684809bae51d00`), with zero external runtime script/style references and the Lime notice.

# 2026-12-05 — OE-13 Parser Token Spans & Dictionary v2

- **OE-11 official-source recheck:** TaleWorlds' current Warband page lists the Module System and game version 1.174 but no accessible 1.171 redistribution terms; its current Mod Tools License Agreement is scoped to Bannerlord. No rights determination is claimed; OE-11 remains open.

- **OE-13 ID-source token lineage:** The inert numeric ID-source audit now returns one-based, end-exclusive spans for both symbol names and assigned indices. Its result contract is v2; no source files are bundled or executed. Focused module tests passed **50/50**, `npm run build` succeeded, and full serial regression passed **256/256** in **507.5 seconds**. Two clean builds from absent output produced identical 1,325,937-byte artifacts (SHA-256 `5e9294fe6c3cdda99263752848bbabf6c21ee99c79ab2acb9bfe0ac898a9951f`), with zero external runtime script/style references and the Lime notice.

- **OE-13 optional count provenance:** Added declared count-token sources for single-count tables (scripts, triggers, conversation, mission templates, skills, presentations, scene props, music, postfx, actions, skins and quick strings). `sounds.txt` sample and sound counts are kept separately as nested sources in diagnostics and portable file inventory; line-per-record auxiliary tables get no invented count. Module tests passed **50/50**, build passed, and the final full serial regression passed **256/256** in **534.8 seconds**. An earlier run had two unrelated browser timeouts; both cases passed isolated reruns and the complete repeat.
- **Release artifact:** Two clean builds from absent output matched at 1,326,985 bytes (SHA-256 `5892d5a2184ee9e82de1553be204783e950770bf231192e94996b0282f057355`), with no external runtime script/style references and the Lime notice.
- **Cache invalidation:** Advanced parser and dictionary pipeline IDs to `compiled-module-v3` and `warbender-module-dictionary-v2` after changing parsed diagnostics and portable file inventory. This ensures the fingerprint-derived key misses entries created under the previous output contract. Cache-version regression passed; module suite passed **50/50**, full serial suite passed **256/256** in **483.6 seconds**. Two clean builds matched at 1,326,985 bytes (SHA-256 `ad146ba25b1b357f4aa108031dd83f7ca4f0d48d52f1695acd38430bf54fbbb3`), zero external runtime references and Lime notice present.

- **OE-13 table count lineage:** Required count-prefixed module tables now expose their declared record-count token source (file/line/span) in `tableDiagnostics`; generated ModuleDictionary file records retain the source pointer and v2 compact span. Regression checks all 14 such Native and Big Diff tables against their raw count line and checks persistence after JSON import. Native/Big Diff dictionary sizes are 20,302,137/27,829,700 bytes; Big Diff expands to 1,305,666/1,350,000 nodes (44,334-node margin) with 5,724,732 bytes under 32 MiB. Focused module suite passed **49/49**, build passed, and full serial suite passed **255/255** in **696.4 seconds**. A clean build after moving the old output aside and its repeat produced 1,325,434-byte artifacts with identical SHA-256 `ab82766a9ccffb89c5d0447653ab7b8654e2e53925b3de792cdd7aa8cdf36be1`; external runtime script/style references: 0; Lime notice: present.

- **OE-13 menu lineage tranche:** Menu records now retain every raw header token span and each item's display-text and door-token spans alongside the existing menu/item IDs. Native and Big Diff tests map all header and item spans to source text. Adding these spans raised the expanded Big Diff dictionary from the former 1.3M cap to 1,305,498 nodes; the bounded default is now 1,350,000. Native/Big Diff v2 sizes are 20,298,575/27,826,138 bytes, leaving 5,728,166 bytes under the 32 MiB limit. Focused `tests/module.test.js` passed **49/49**; full serial regression passed **255/255** in **786.9 seconds**. The clean build after moving the prior output aside and repeat build produced identical 1,324,485-byte artifacts with SHA-256 `bda2909bf7535a443a44bf0d2a079e822a941ca6ef5ed3db820e8da0d893771d`; there are zero external runtime script/style references and the Lime notice is present.

- **OE-13 follow-up:** Item records now retain exact source line/column spans for both the merchandise-faction count row and trigger count row. Native and Big Diff item count tokens map to their raw lines before export and after ModuleDictionary JSON import. Native/Big Diff dictionary sizes are 19,866,661/27,171,236 bytes, leaving 6,383,196 bytes of Big Diff headroom under 32 MiB. Focused module tests passed 49/49; `npm run build` succeeded; full serial regression passed **255/255** in **688.0 seconds** before an additional JSON-import assertion was added to the same module test. The first run with that assertion used the wrong dictionary key (`items` instead of `item_kinds`); the assertion was corrected and the final focused module suite passed **49/49**. After moving the old generated output aside, the current clean build and a second build produced the same 1,324,001-byte artifact, SHA-256 `98157e9f7b59172ce4112fe6a352a6a71750d9868ef461f417b759906aefb84e`; there are no external runtime script/style references and the Lime notice is present.

- **Changed:** Module-less raw export revalidates the previously accepted layout and exact byte round-trip; record-window opening avoids an unrelated inspector refresh. Parser records retain spans for strings, all nine tableau-material header fields, particle-system headers plus every curve/emission/angular row token, explicit menu/menu-item ID spans, party-template ID/name spans and start columns for every troop payload token. ModuleDictionary module-file records also retain source-located `module.ini` setting keys and values. Portable JSON is v2: known source spans serialize as compact `"start:end"` strings and import restores the existing in-memory span objects. V1 JSON migrates losslessly to v2 while preserving unknown fields. The original 1,300,000 node bound was increased to 1,350,000 after adding menu token provenance; the wire import limit remains 32 MiB.
- **Affected files:** `src/save-worker.js`, `src/app.js`, `src/module.js`, `src/module-dictionary-io.js`, module tests, MIE parser inventory and OE-13/release/progress records.
- **Verification:** Focused module tests passed **49/49**. `npm run build` succeeded and `node --test --test-concurrency=1 tests/*.test.js` passed **255/255** in **440.8 seconds**. Native/Big Diff v2 JSON sizes are 19,655,169/26,817,774 bytes (6,736,658 bytes Big Diff headroom under 32 MiB). The standalone `index.html` is 1,323,517 bytes with zero external runtime script/style tags and the Lime notice. A full-suite attempt timed out while pressing Tab in the Big Diff shared-morale interaction (15-second locator limit); the same browser test passed alone in 81.4 seconds and the complete rerun passed. No test assertion or timeout was weakened.
- **Known gaps:** Remaining parser fields and aggregate provenance are incomplete. Broader game/mod/version/platform evidence remains open in release acceptance.

# 2026-12-05 — Compiled Field Token Spans & Slot Evidence (OE-13)

- **Added:** Compiled operation records preserve one-based, end-exclusive source columns for opcode, operand count and every operand. IR carries operand spans; slot evidence labels entity, slot, value and destination spans, including both ends of sampled direct read-to-write flows. Token spans now cover troop/item raw headers, item merchandise-faction fields and raw trigger-row tokens, faction headers/relations/rank lists, map-icon headers/trigger intervals, info-page and quest/skill fields, party raw records/bearings, party-template headers/member tuples, mesh and scene fields, mission-template headers/entry groups/timing, per-line skin records, conversation identity/text/voiceover, simple/regular/presentation/scene-prop trigger timing, script ID/parameter headers, and optional quick-string, sound, music, postfx, presentation, scene-prop, action, variable-use and tag-use fields.
- **Purpose:** Let analysis consumers inspect the exact source token behind each reported operation and sampled slot claim.
- **Affected files:** `src/module.js`, `src/module-opcodes.js`, `src/module-slot-analysis.js`, `tests/module.test.js`, MIE-02/MIE-03/MIE-07/OE-11/OE-13/progress records.
- **Safety impact:** Source metadata only. Operation execution and save mutation remain unavailable.
- **Verification:** Focused `node --test --test-reporter=spec tests/module.test.js` passed **46/46** after each parser tranche. `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **252/252** in **774.9 seconds**. The parser regression maps all 131 Native/Big Diff item trigger rows to their source tokens. Item trigger token spans keep raw row content uninterpreted; dictionary round-trips remain under 32 MiB (Native 23,077,499 bytes; Big Diff 33,482,374 bytes). A clean rebuild produced a 1,319,350-byte standalone bundle with zero external script/style runtime tags and Lime license notices.
- **Known gaps:** Token mappings do not yet cover every non-operation parser field or every contributing operation hidden behind aggregate counts. Wide troop payload rows retain exact raw data and line sources without per-token spans, avoiding an observed Native dictionary export exceeding the 32 MiB import limit. A trial adding spans to every `strings.txt` row raised the Big Diff dictionary to 33,971,789 bytes; that expansion was reverted to preserve the import bound. `info_pages.txt` remains bounded and retains its spans. Full operand/control-flow dependency graphs remain open. The MIT-labeled 1.171 mirror contains matching headers, but uploader authority over upstream files is unverified; no release license conclusion is claimed.

# 2026-12-05 — Analysis Source Lineage in ModuleDictionary (OE-13)

- **Added:** Slot analysis records deterministic input counts by compiled operation table, including separate source and sink table counts for direct read-to-write flows. Generated slot evidence, calls, scripts, lexical groups, flag candidates and slot-derived enum candidates now carry or resolve to their contributing analysis and module-file source IDs.
- **Purpose:** Let dictionary consumers trace aggregate analysis claims to the compiled table families that contributed, while retaining existing source-line examples and avoiding a per-operation provenance expansion.
- **Affected files:** `src/module-slot-analysis.js`, `src/module-dictionary-io.js`, `tests/module.test.js`, MIE-07/OE-13/progress records, generated `index.html`.
- **Safety impact:** Analysis metadata only; no save mutation or action eligibility changes. Source locations refer to user-selected compiled module text, and no operation operand values are added to field provenance.
- **Verification:** Focused `node --test tests/module.test.js` passed **46/46**; clean standalone rebuild succeeded at **1,309,226 bytes** with zero external runtime script/style tags. Full serial `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **252/252** in **415.2 seconds**.
- **Known gaps:** This adds table-level lineage for aggregates, not exact parser token lineage or complete data-flow dependency graphs. Those remain open under OE-13.

# 2026-12-05 — Unknown Opcode Diagnostics (MIE-03)

- **Added:** Module analysis summarizes unresolved opcode IDs and counts in a deterministic list, plus per-opcode arity mismatch totals and observed operand-count distributions. The user-initiated technical report includes these summaries and explicitly labels unresolved IDs as candidates, not confirmed custom engine opcodes.
- **Purpose:** Make unsupported operation IDs actionable for module inspection while retaining uncertainty about game version and engine extensions.
- **Affected files:** `src/module-opcodes.js`, `src/module.js`, `src/app.js`, `tests/module.test.js`, generated `index.html`, MIE-03/OE-11 evidence records.
- **Safety impact:** Read-only analysis; operations are never executed. The technical report includes opcode numbers/counts only, not operation operands or local paths.
- **Verification:** Diagnostics-v2 `node --test tests/module.test.js` passed **46/46**; Native Diagnostics browser/report assertions passed **1/1**; `npm run build` succeeded; final package-close `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **252/252** in 397.5 seconds.
- **Known gaps:** Unknown IDs may come from another official game version, engine extension, malformed input or parser limitation. No custom opcode set is asserted without independent version/engine evidence.

# 2026-12-04 — Browser Save Comparison (WP-08.4)

- **Added:** Tools can compare two locally selected save files in a worker, with namespace/slot/relation/inventory filters, cancellation, bounded preview and full JSON download. Extracted comparison logic into a shared browser/CLI module and routed labels/status messages through the existing translation dictionary.
- **Purpose:** Make repeatable before/after inspection available without sending saves to a service or modifying selected files.
- **Affected files:** `src/save-comparison.js`, `src/save-worker.js`, `src/save-worker-client.js`, `src/save-worker-module-data.js`, `src/app.js`, `src/i18n.js`, `index.template.html`, `styles/main.css`, `tools/compare-saves.mjs`, `tests/browser.test.js`, three WP-08.4 viewport screenshots, user guide and v2 capability/parity/progress records.
- **Save safety impact:** Read only. Filters only affect filtered views; JSON export retains the full report. Browser metadata excludes selected file names and paths.
- **Verification:** `npm run build` succeeded; focused Chromium Save Comparison browser test passed **1/1**; comparison CLI/i18n tests passed **11/11**; final serial `node --test --test-concurrency=1 tests/*.test.js` passed **249/249** in 458.2 seconds. Chromium layout checks and screenshots cover 1024×768, 1280×720 and 1920×1080.
- **Limitations:** Browser flow is tested with matching Big Diff fixtures. Broader modules/versions and genuine campaign transition evidence remain open; no gameplay conclusion follows from a diff.

# 2026-12-04 — ModuleDictionary Provenance & Reference Checks (OE-13)

- **Added:** Generated v1 dictionaries now carry compact JSON Pointer provenance scopes for compiled table fields, generated analysis, WMMX metadata and display overrides. Added most-specific source resolution and cross-reference validation for source IDs, evidence, claims, overrides and provenance paths. Legacy v1 dictionaries without provenance remain unchanged and receive a diagnostic; WMMX loss reports list omitted provenance.
- **Purpose:** Make the declared source of dictionary fields inspectable without copying every field value into a second claims list or fabricating provenance for imported legacy files.
- **Affected files:** `src/module-dictionary-io.js`, `tests/module.test.js`, MIE-07 documentation, capability/evidence/progress records.
- **Save safety impact:** Metadata-only. Provenance does not change save data or grant profile/action capabilities.
- **Verification:** Focused `node --test tests/module.test.js` passed **45/45**, including Native and Big Diff deterministic JSON round-trips below the 32 MiB import limit. Final `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **251/251** in 402.6 seconds; clean standalone rebuild produced a 1,304,294-byte file with zero external script/style runtime tags.
- **Limitations:** Provenance currently resolves to table/analysis source scopes; exact parser token and full data-flow lineage, and schema-aware cross-table entity reference checks for custom mods remain open.

# 2026-12-04 — Module Intelligence Navigation & Metadata History (MIE-09)

- **Added:** Dedicated in-session Undo/Redo for user display-label and description overrides in Module Intelligence; active module entity rows can open the corresponding same-index raw save record from the inspector.
- **Purpose:** Let users correct metadata annotations without mixing them into save-edit history or changing game-action capability.
- **Affected files:** `src/app.js`, `index.template.html`, `styles/main.css`, `src/i18n.js`, `tests/browser.test.js`, `README.md`, `docs/USER_GUIDE.md`, MIE-09, and release acceptance records.
- **Safety impact:** Metadata-only snapshots; reset when the module context changes. No save bytes, profile identity, or action eligibility are changed.
- **Verification:** Standalone build succeeded; focused Native/Chromium and Big Diff/MISMATCH Module Intelligence flows passed **2/2**, including same-index raw navigation, imported-dictionary link blocking, and override Undo/Redo. Final serial `npm run build && node --test --test-concurrency=1 tests/*.test.js` passed **248/248** in 400.9 seconds.
- **Limitations:** History and overrides are session-only. Links cover module entities with corresponding save schema indices; slot/global/source evidence deep links, source comparison and verified type/capability editing remain unavailable.

# 2026-12-04 — Direct Character Skill Editing (WP-08.1)

- **Added:** `character.setSkill` and a Character Management skill-rank preview form for existing non-reserved Native four-bit skill fields.
- **Purpose:** Enable one bounded stored skill value without implying point spending, prerequisite validation or game-script behavior.
- **Affected files:** `src/game/actions/nobility-kingdom.js`, `src/game/profiles/native.js`, `src/app.js`, `index.template.html`, character action/UI tests, `docs/v2/85-character-skill-direct-edit.md` and capability/progress records.
- **Safety impact:** Eligible Native hero only; one existing field, 0–15; reserved skills and unsupported targets/profiles are blocked. Shared preview/apply/undo flow.
- **Verification:** Focused action tests **5/5**, Character Management Chromium tests **2/2**, build succeeded; final serial suite **237/237** (971.1 seconds).
- **Limitations:** Proficiencies, level/header, XP, health, face/gender, personality and gameplay consequences remain unresolved; full suite remains required.

# 2026-12-04 — Quest Candidate Management (WP-07.4)

- **Added:** Native-gated raw quest candidate resolver and Player > Quests view for saved progression, number, start date and giver candidates.
- **Purpose:** Make stored quest records easier to inspect without guessing lifecycle, deadline or reward semantics.
- **Affected files:** `src/game/resolvers/quests.js`, resolver index, Native profile capability, `src/app.js`, `index.template.html`, quest/UI tests, docs 84 and capability/evidence/progress records.
- **Safety impact:** Read-only; Big Diff and UNKNOWN profiles receive no Native quest interpretation. No quest action is exposed.
- **Verification:** Quest resolver tests **2/2**; focused Player management browser flow including enterprise/quest navigation and Army edit/undo passed **1/1**; build succeeded; final serial full suite **236/236** (986.2 seconds).
- **Limitations:** Quest table ID identity is not fingerprinted, so compiled quest names are index-paired candidates; active/completed/failed/deadline/reward remain unknown pending OE-09/10.

# 2026-12-04 — Enterprise Candidate Resolver (WP-07.1)

- **Added:** Profile-gated, read-only enterprise candidate resolver exposing Native center slots 137–142 and produced-item reference candidates.
- **Purpose:** Make source-labeled fields inspectable while preserving uncertainty around active state, owner, production and financial semantics.
- **Affected files:** `src/game/resolvers/enterprises.js`, `src/game/resolvers/index.js`, `src/game/profiles/native.js`, `src/app.js`, `index.template.html`, `tests/enterprise-resolver.test.js`, `tests/party-management-ui.test.js`, docs 82–83 and capability/progress records.
- **Safety impact:** No writes or calculations. Every result is candidate-only; Big Diff and UNKNOWN profiles are blocked.
- **Verification:** Focused resolver tests passed **2/2**; focused Chromium Player-management view/action flow passed **1/1**; build succeeded; final serial full suite **236/236** (986.2 seconds).
- **Limitations:** No confirmed active enterprise fixture or campaign production/finance pair; actions remain unavailable.

# 2026-12-04 — Existing Party Stack Edits (WP-06.3)

- **Added:** Native-gated direct edits to existing party stack total/wounded fields, with hero-count restrictions, wounded bounds, and Army-screen preview/apply/cancel.
- **Purpose:** Enable only controlled scalar edits on an existing stack row while keeping recruitment, upgrade, transfer and party lifecycle behavior out of scope.
- **Affected files:** `src/game/actions/party-stacks.js`, `src/game/profiles/native.js`, `src/app.js`, `index.template.html`, `tests/party-stack-actions.test.js`, `tests/party-management-ui.test.js`, docs 78–79 and capability/evidence/progress records.
- **Safety impact:** One existing save field per action; direct transaction is undoable. Hero count edits, missing/absent stack targets, Big Diff and invalid total/wounded combinations are rejected.
- **Verification:** Build succeeded; focused action/resolver tests **6/6**; focused Chromium Army preview/apply/undo test passed **1/1**; final serial suite **232/232** (713.5 seconds).
- **Limitations:** Direct save-field edits only; no gameplay-equivalent recruitment, battle, upgrade, transfer, prisoner or party lifecycle behavior.

# 2026-12-04 — Diplomacy, Properties & Army Views (WP-04.5–WP-06.2)

- **Added:** Recorded diplomacy and kingdom bulk boundaries; added settlement and party/stack read-only resolvers; added Player > Properties & Settlements and Player > Army & Companions views with raw-record navigation.
- **Purpose:** Provide reusable settlement and army data foundations while keeping unverified diplomacy, ownership and stack lifecycle operations closed.
- **Affected files:** `src/game/resolvers/settlements.js`, `src/game/resolvers/parties.js`, `src/game/resolvers/index.js`, `src/app.js`, `index.template.html`, `src/i18n.js`, resolver/browser tests, docs 70–78, `docs/v2/MASTER_PROGRESS.md`, capability/evidence records.
- **Safety impact:** Read-only resolver/UI. No war/peace/truce inference, ownership repair, fief transfer, stack edit or party lifecycle action. Coverage excludes non-kingdom centers; prosperity, siege, army membership and capacity remain unresolved.
- **Verification:** Focused resolver/action/composite tests **24/24**; focused Chromium Kingdom UI **1/1**; party resolver **3/3**; Army/Relationships UI **2/2**; isolated Big Diff browser round-trip **1/1**; `npm run build` succeeded; final serial full suite passed **229/229** (770.1 seconds).
- **Known gaps:** OE-01/02/03/04/07/10 campaign and runtime evidence remains open; WP-05 ownership and WP-06 army actions remain limited. No `IN_GAME_VERIFIED` claim.

# 2026-12-04 — MIE-Informed Political Transition Reassessment (WP-04.4)

- **Added:** Crosswalk between Native political transition source chains and MIE compiled call/slot/group observations. Reconfirmed every political transition remains blocked without genuine campaign before/after/control fixtures and dependent ownership/party evidence.
- **Purpose:** Use MIE observations to locate fields and calls without promoting static source behavior into save-verified or gameplay-equivalent write permission.
- **Affected files:** `docs/v2/69-mie-political-transition-reassessment.md`, `docs/v2/MASTER_PROGRESS.md`, `docs/v2/OPEN_EVIDENCE.md`.
- **Save safety impact:** No political action registered or enabled. Existing direct relationship/character actions retain independent eligibility.
- **Evidence:** Native `script_change_troop_faction` 183 operations/12 calls/10 get/20 set/14 compare; player join and leave compiled script observations are recorded. Source-to-compiled pairing and campaign transitions remain unverified.
- **Known gaps:** No genuine transition pairs or Warband runtime validation; OE-01 remains open. Ownership/party dependencies continue into WP-05/06.

# 2026-12-04 — MIE Integration & WMMX Optionality Verification (MIE-10)

- **Added:** Cross-check that Native compiled entities, operation IR, slot/call/group observations and generated slot inventory are unchanged when optional WMMX is absent; provider enrichment is present only with WMMX. Recorded separate Big Diff/profile/action boundaries and MIE closure limitations.
- **Purpose:** Verify WMMX is optional enrichment across the completed MIE pipeline while legacy metadata and profile safety remain intact.
- **Affected files:** `tests/module.test.js`, `docs/v2/module-intelligence/MIE-10-integration-validation.md`, `docs/v2/MASTER_PROGRESS.md`, capability/evidence/parity records.
- **Save safety impact:** The cross-check is read-only. Native semantic actions remain blocked for MISMATCH/UNKNOWN modules; no new write capability is introduced.
- **Verification:** `node --test tests/module.test.js` passed 43/43. Final `npm run build` succeeded; serial `node --test --test-concurrency=1 tests/*.test.js` passed **224/224** (596.2 seconds), including browser regressions.
- **Known gaps:** MIE completion does not establish every module's runtime semantics or gameplay-equivalent editing. See OE-01–OE-13 and the MIE evidence documents.

# 2026-12-04 — Module Intelligence Inspector & Metadata Overrides (MIE-09)

- **Added:** Tools now includes a searchable, bounded ModuleDictionary inspector for file status, entities, globals, slots, groups, enums, flags, scripts, evidence, conflicts, sources, overrides and diagnostics. Supports safe inspection-only JSON import, dictionary JSON export, optional WMMX export with separate loss report, display-only label/description overrides, reanalysis/cancel and memory-cache clearing.
- **Purpose:** Let users inspect and transport module analysis while keeping unknown/conflicting semantics visible and preventing imported/user metadata from enabling save actions.
- **Affected files:** `index.template.html`, `styles/main.css`, `src/app.js`, `src/i18n.js`, `tests/browser.test.js`, MIE-09 documentation and status records, generated `index.html`.
- **Save safety impact:** Inspector/import/override operations do not change canonical save data. Imported JSON is inspection-only; user edits are limited to display labels/descriptions and stay in memory.
- **Verification:** Focused Native/JSON/override/reanalysis and WMMX import/export browser checks pass 3/3. Final `npm run build` succeeded; serial `node --test --test-concurrency=1 tests/*.test.js` passed **223/223** (812.8 seconds), including Chromium, Firefox and WebKit.
- **Known gaps:** No deep links to raw records, no persistent override history, no semantic type editor, and no virtualized large dictionary list. Analysis progress is stage-based.

# 2026-12-04 — Module Worker, Fingerprints & Bounded Cache (MIE-08)

- **Added:** Compiled module parse and all MIE analysis now run in the existing inline worker. Deterministic SHA-256 fingerprints and versioned analysis cache keys identify input files and pipeline versions; a bounded in-memory cache is best-effort. New selections abort prior workers, stale results are discarded, and resolver snapshots expose the generated dictionary read-only. WMMX changes trigger module reanalysis.
- **Purpose:** Keep module analysis off the UI thread and prevent stale or mismatched analysis from attaching to a new module/save context.
- **Affected files:** `src/module-fingerprint.js`, `src/module-analysis-cache.js`, `src/save-worker.js`, `src/save-worker-client.js`, `src/app.js`, `src/module-dictionary.js`, `src/module.js`, `src/game/resolvers/context.js`, `tests/module.test.js`, MIE-08 documentation and status records, generated `index.html`.
- **Save safety impact:** Worker analysis is static and read-only. Cache contains module-derived data only; no save-specific resolver output or action plans are cached. Cache errors fall back to fresh parsing.
- **Verification:** Module tests 42/42; selected browser tests 4/4. Final `npm run build` succeeded; serial `node --test --test-concurrency=1 tests/*.test.js` passed **223/223** (871.5 seconds), including Chromium, Firefox and WebKit and the Big Diff UI scenario.
- **Known gaps:** Cache is memory-only; fingerprint hashes decoded text rather than original byte sequences; no progress UI or persistent-cache controls yet.

# 2026-12-04 — Unified Module Dictionary & WMMX Projection (MIE-07)

- **Added:** Deterministic versioned JSON ModuleDictionary generation/export/import with explicit BigInt tags, bounded validation, unknown-field preservation, provenance source IDs, no-last-write-wins claim conflicts, display-only overrides, and optional WMMX projection/export with an explicit loss report. Parsed modules expose the generated dictionary.
- **Purpose:** Carry compiled-module observations and imported metadata through one portable read-only contract while keeping conflicts and unsupported semantics visible.
- **Affected files:** `src/module-dictionary-io.js`, `src/module.js`, `tests/module.test.js`, `docs/v2/module-intelligence/MIE-07-unified-dictionary.md`, `docs/v2/MASTER_PROGRESS.md`, capability/evidence/parity records, generated `index.html`.
- **Save safety impact:** Dictionary import/export never changes a save and never grants an action capability. WMMX export includes only imported WMMX-shaped metadata; all dictionary-only paths are reported as omitted.
- **Validation:** Focused module tests pass 41/41. Final `npm run build` succeeded; serial `node --test --test-concurrency=1 tests/*.test.js` passed **222/222** (545.9 seconds), including Chromium, Firefox and WebKit. An earlier run had one Big Diff inspector timeout; isolated and final serial reruns both passed without timeout changes.
- **Known gaps:** Per-field provenance is incomplete, semantic source claims are not fully unified, and schema v1 has no migration path. Automatic analysis remains candidate evidence only.

# 2026-12-03 — Political Membership Evidence & Save Comparison (WP-04.4)

- **Added:** Node developer CLI `tools/compare-saves.mjs`, which uses the production module/save parser, compares canonical paths with symbols and known slot/variable labels, preserves BigInt and Float32 bit evidence, tracks static and dynamic party identities cautiously, emits full and filtered diff views, evaluates module/profile compatibility, hashes inputs before/after, and refuses to overwrite source saves. Added read-only political transition dependency reports for lord transfer, player join/leave, and companion promotion; these are not registered executable actions and never return mutation paths. Grouped Big Diff inspector rendering is now deferred and stale queued renders are discarded, preserving the prior performance fix without changing test timeouts.
- **Purpose:** Support repeatable Native campaign evidence collection without treating source calls, matching table counts, or synthetic deltas as proof that a political transition is safe.
- **Affected files:** `tools/compare-saves.mjs`, `src/game/actions/political-readiness.js`, `src/app.js`, `tests/compare-saves.test.js`, `tests/political-readiness.test.js`, `docs/v2/64-political-transition-evidence.md` through `docs/v2/68-political-membership-validation.md`, generated `index.html`.
- **Save safety impact:** Read-only tool; input SHA-256 values are checked after parse. Output is exclusive-create and cannot target either source save. No political mutations or new UI controls were enabled. Native stays `PARTIAL_MATCH`; membership remains candidate/unknown. No `IN_GAME_VERIFIED` claim.
- **Tests:** Baseline serial suite passed 180/180. The first final regression exposed one repeatable grouped Big Diff inspector timeout; deferring shared grouped fields fixed it, and the unchanged focused Big Diff scenario passed. Final `npm run build` succeeded; `node --test --test-concurrency=1 tests/*.test.js` passed **194/194** (702.5 seconds), with Chromium, Firefox and WebKit `file://` regressions and the Big Diff grouped-inspector test passing. Focused tool/readiness tests cover Native `PARTIAL_MATCH`, Big Diff `MISMATCH`, invalid saves, hashes and overwrite protection.
- **Known gaps:** No real campaign before/after saves exist for lord transfer, player join/leave, companion promotion, marshal assignment/removal, ruler change or player faction activation. WP-05 ownership/party dependencies and later campaign-state infrastructure may be required before political actions can be considered.

## 2026-12-03 — Confirmed Save Library Removal

- **Added:** Save Library entries now open an in-app confirmation modal before removal. The modal identifies the save, explains that removal affects only this browser (including its modified copy), and warns when unsaved editor changes will be discarded. Cancel/Escape leaves the library unchanged; confirmation removes the browser-stored entry.
- **Purpose:** Prevent accidental removal and clearly distinguish browser-library deletion from deleting the original file on disk.
- **Affected files:** `src/app.js`, `index.template.html`, `styles/main.css`, `src/i18n.js`, generated `index.html`.
- **Save safety impact:** Uses the existing atomic IndexedDB deletion for save metadata and stored assets. No source save file on disk is touched.
- **Verification:** `npm run build` succeeded. Automated tests were not run for this change.

## 2026-12-03 — Kingdom Management UI (WP-04.2)

- **Added:** Read-only Kingdom Management navigation and All Kingdoms, Nobility, Territories, and Diplomacy views. Kingdom details include Overview, Nobles, Territories, and Relations tabs; resolver-backed search/filter/sort, ruler/marshal links, raw-record navigation, conditional membership/ruler relations, dynamic territory counts, directional faction relation values, and player political status.
- **Purpose:** Make existing Kingdom Resolver results accessible without changing the canonical save model or presenting unverified political membership, owner links, or diplomacy state as fact.
- **Affected files:** `src/app.js`, `index.template.html`, `styles/main.css`, `src/i18n.js`, `tests/kingdom-management-ui.test.js`, `docs/v2/57-kingdom-management-ui.md`, `docs/v2/58-kingdom-management-ui-validation.md`, `docs/v2/59-kingdom-management-action-readiness.md`, generated `index.html`, `docs/v2/screenshots/wp-04.2/`.
- **Save safety impact:** The Kingdom workspace is read-only and uses the existing Resolver/EditorSession context. Membership candidates remain unconfirmed; static faction, saved faction candidate, territory faction, personal owner, and raw faction relation directions remain distinct. Big Diff/MISMATCH and UNKNOWN contexts show an unavailable state with raw-data navigation. No political write action was added; existing relation actions remain in their established screens.
- **Tests:** Baseline serial full suite passed 174/174 before changes. The focused Chromium `file://` Kingdom UI test passes 1/1 and checks filters, read-only history, dynamic resolver rows, candidate/inactive states, Character Management navigation, viewport widths, and Big Diff fallback. After the final production edit, `node --test --test-concurrency=1 tests/*.test.js` passed **175/175** (428.9 seconds), including Chromium, Firefox and WebKit `file://` regressions. The first full run exposed a Player UI selector collision caused by the additional compatibility badge; a dedicated Kingdom badge class fixed it. A Big Diff timeout seen in that first run did not reproduce. `npm run build` regenerated the standalone single-file distribution.
- **Known gaps:** Current faction membership remains a candidate/unknown; no genuine campaign transition fixture exists for promoting that to confirmed membership. Ruler relations are conditional and are not a loyalty score. Diplomacy values remain raw directional Float32 values; no war/peace state or political mutation is exposed. No Warband runtime test or `IN_GAME_VERIFIED` evidence was added.


## 2026-12-04 — Unified Diagnostics report (WP-08.4)

- **Added:** Diagnostics now summarizes current session, module coverage and unknown opcodes, profile/capability state, dictionary conflicts/evidence, and diagnostic-event counts; users can download a technical JSON report.
- **Purpose:** Bring useful parser, compatibility, and validation context together while keeping report export explicit.
- **Privacy and save safety:** The report omits save contents and field values, local paths, selected filenames, and save/library IDs. Apply edits the in-memory session; Export Save writes a separate output and does not overwrite the source.
- **Verification:** `npm run build` succeeded. The Native diagnostics browser scenario passed. Final serial suite completed **235/237**; two heavy browser cases timed out under full-suite load and both passed in isolation. Details are in `docs/v2/MASTER_PROGRESS.md`.
- **Known gaps:** Save Comparison has no browser UI and remains a local CLI tool; broad original-WarBender parity and game-runtime validation remain open.

## 2026-12-04 — Parity audit and conditional release guide (WP-08.5–WP-08.6)

- **Added:** Expanded the original-WarBender parity matrix, documented Native/Big Diff/Warband Cultures custom-module evidence boundaries, added a user guide, and recorded a release-candidate acceptance checklist. Save workers now receive sparse menu-index arrays when WMMX is absent, and runtime ModuleDictionary reuses canonical parsed entities instead of recursively duplicating large tables.
- **Purpose:** Make the browser equivalents, unsupported platform behaviors, safe editing/export workflow, and remaining game/runtime evidence visible to users.
- **Safety and capability boundary:** Imported module dictionaries and display overrides do not grant semantic actions. Without tables, raw editing opens only for a unique bounded layout; module references and semantic validation remain unavailable, and ambiguous bodies stay opaque.
- **Verification:** Clean standalone rebuild succeeded. The full serial suite passed **248/248** in 465.1 seconds, including module-less raw edit/export/reparse, a crafted two-boundary byte-ambiguous save, 11 synthetic schema-version boundaries, candidate-cap handling, Chromium checks that ambiguous/candidate-capped/truncated bytes remain identical in IndexedDB, and ordered field-range parity between module-assisted and module-independent parsing of both real saves. Both available real saves are game version 1174; broader real-save version coverage remains open. The 100,000-entry search passed in 9.4 seconds; Big Diff export passed in 60.8 seconds.
- **Known gaps:** Release remains conditional pending game-runtime validation, non-Linux browser verification, and additional genuine transition fixtures. See `docs/v2/90-release-candidate-acceptance.md`.
- **Follow-up:** Save intake now accepts a save before module tables and exposes **Attach / Select Module** in the editor. A bounded raw parser infers faction count from the save, tries conditional inventory and player-stack layouts, and opens only one byte-exact interpretation. Chromium verified a module-less `game_time` edit/export/reparse with complete Big Diff tables, followed by module attachment to the original library entry. Ambiguous/over-limit layouts retain their source bytes and stay opaque (OE-14).
- **Follow-up:** The module picker now prevents library submission while selected tables are still loading, avoiding a save being stored without the chosen module. At narrow widths, the module action uses a compact accessible control and the save selector is bounded to prevent toolbar overflow.

## 2026-12-04 — Initial Entity Group, Enum and Flag Candidates (MIE-06)

- **Added:** Namespaced lexical group candidates with disjoint index ranges, raw flag/capability bit frequency observations, repeated slot-comparison literal candidates, and a static ID-source alignment audit. Group and flag labels remain candidate-only; ID source text is parsed but never executed or bundled.
- **Purpose:** Separate observed compiled structure from source-defined names and semantic claims before connecting profile/WMMX evidence.
- **Affected files:** `src/module-group-analysis.js`, `src/module-slot-analysis.js`, `src/module.js`, `tests/module.test.js`, `docs/v2/module-intelligence/MIE-06-group-enum-flag-analysis.md`, capability/evidence/progress records.
- **Validation:** Initial Native/Cultures analyses produced 266/274 prefix groups, 94 raw flag-bit candidates each, and 242/250 repeated comparison literals. Static Native ID sources aligned at all 2,667 checked indices across six tables.
- **Package close:** `node --test tests/module.test.js` passed 38/38; build succeeded and serial `node --test --test-concurrency=1 tests/*.test.js` passed **219/219** (658.8 seconds).
- **Known gaps:** Source boundaries, occupation ranges, bit meanings, reference types and profile/WMMX conflicts are not yet merged or confirmed.

## 2026-12-04 — Initial Script Call Graph (MIE-05)

- **Added:** A non-executable static call graph over operation IR. Script-tagged targets resolve against selected compiled `scripts.txt` order; dynamic, out-of-range and otherwise unrecognized targets remain unresolved. Nodes summarize container/script operations, calls, recursion, unknown instructions, source condition blocks, and operand read/write candidates.
- **Purpose:** Give later analyses a source-located view of script dependencies without running module code.
- **Affected files:** `src/module-call-analysis.js`, `src/module.js`, `tests/module.test.js`, `docs/v2/module-intelligence/MIE-05-call-graph.md`, module capability/evidence/progress records.
- **Validation:** Focused module tests passed 36/36. Native and Warband Cultures tables yielded 3,977 and 4,179 resolved static calls respectively, 14 recursive components each, and no unknown operation rows in these fixtures. Selected Native political/relation script summaries were recorded. Synthetic cases cover dynamic/out-of-range targets, recursion, condition context and unknown opcodes.
- **Package close:** `npm run build` succeeded; serial `node --test --test-concurrency=1 tests/*.test.js` passed **217/217** (548.8 seconds).
- **Validation:** Package-close build succeeded; `node --test --test-concurrency=1 tests/*.test.js` passed **217/217** (548.8 seconds).
- **Known gaps:** Zero unresolved calls in these two module trees does not establish completeness; Native source-to-compiled revision pairing is unverified, and engine effects and branch/loop reachability need more modeling.

## 2026-12-04 — Initial Slot & Reference Analysis (MIE-04)

- **Added:** Read-only slot-use analysis over operation IR for source-declared troop, party, faction, item, quest, scene, party-template, agent, player, team and scene-prop set/get/compare operations. Fixed scopes/indices, dynamic indices, value-type candidates, sentinel candidates, representation conflicts and conservative direct slot read-to-write flows retain source evidence. No semantic label enables edits.
- **Purpose:** Create a WMMX-independent inventory of observed slot use and distinguish namespace/scope before assigning meaning.
- **Affected files:** `src/module-slot-analysis.js`, `src/module.js`, `tests/module.test.js`, MIE-04 evidence, capability/evidence/progress records, generated `index.html`.
- **Validation:** Focused module tests passed 35/35. Native and Warband Cultures compiled trees produced 2,987/3,109 fixed scoped groups, 561/669 dynamic slot uses, 27 direct-flow links each, and 172/187 representation-conflict groups. Package-close build succeeded; `node --test --test-concurrency=1 tests/*.test.js` passed **216/216** (506.1 seconds).
- **Known gaps:** Candidate value types are unverified; six truncated slot operations per module are left unresolved; direct-flow analysis is deliberately conservative and does not represent full control flow.

## 2026-12-04 — Opcode Registry & Script Decoder (MIE-03)

- **Added:** Versioned data-only Native Module System 1.171 operation registry and non-executable operation IR. Recognizes 1,054 opcode IDs, source-backed signatures where available, 25 operand tags, `neg`/`this_or_next` modifiers and preserves raw values for unresolved cases. `parseModule()` exposes IR with source positions and table identity. No script is run.
- **Purpose:** Establish a shared, evidence-bearing input for later module slot/reference analysis while keeping unknown instructions visible and avoiding false Native matches for extensions.
- **Affected files:** `src/module-opcode-data.js`, `src/module-opcodes.js`, `src/module.js`, `tests/module.test.js`, `docs/v2/module-intelligence/MIE-03-opcode-registry.md`, module capability/evidence/progress records, generated `index.html`.
- **Validation:** Focused module tests passed 32/32; two five-table compiled module sets yielded 127,025 IR operations with no unknown opcode IDs and 338 source-arity deviations in each set. `npm run build` succeeded. The package-close serial full regression `node --test --test-concurrency=1 tests/*.test.js` passed **213/213** (537.4 seconds), including Chromium, Firefox and WebKit `file://` coverage.
- **Known gaps:** Header-derived signatures do not cover every compiled operand shape; source archive contains no explicit redistribution license; custom engine opcode-set detection, full control-flow and in-game validation are absent. See MIE-03 evidence.

## 2026-12-04 — Module Intelligence parser coverage audit (MIE-02)

- **Added:** Optional parsers for `scripts.txt`, `simple_triggers.txt`, `triggers.txt`, `conversation.txt`, `mission_templates.txt`, `skills.txt`, `sounds.txt`, `presentations.txt`, `scene_props.txt`, `music.txt`, `postfx.txt`, `actions.txt`, `skins.txt`, `dialog_states.txt`, `quick_strings.txt`, `variable_uses.txt`, `tag_uses.txt`, plus a unified `tableDiagnostics` summary for parsed/missing status, format versions, counts and source-location coverage; raw operands and source locations are retained for operation tables, and script logic is never run. Expanded required `factions.txt`, `parties.txt`, `map_icons.txt`, `party_templates.txt`, `quests.txt`, `meshes.txt`, `info_pages.txt`, `particle_systems.txt`, `scenes.txt`, `troops.txt`, `item_kinds1.txt`, `menus.txt`, `strings.txt`, and `tableau_materials.txt` parsers to retain additional compiled fields and source positions. Mod file selection reads optional tables when present and reports parsed/missing status. Validated the first five optional parsers against full external Native and Warband Cultures compiled tables, the other twelve against full Warband Cultures tables, and all fourteen expanded required parsers against local Native fixtures. All 15 compiled required text tables and all 17 optional tables also passed together through `parseModule()` on the pinned Warband Cultures tree; its missing `module.ini` was supplied only as a minimal in-memory setting. Sources/revisions/hashes are recorded without bundling downloaded files.
- **Purpose:** Make the parser's actual support boundary explicit before expanding it; distinguish processor-source evidence from compiled-fixture validation.
- **Affected files:** `src/module.js`, `tests/module.test.js`, generated `index.html`, `docs/v2/module-intelligence/MIE-02-parser-inventory.md`, `docs/v2/module-intelligence/MIE-02-compiled-table-validation.md`, `docs/v2/MASTER_PROGRESS.md`, `docs/v2/OPEN_EVIDENCE.md`, `docs/v2/CAPABILITY_MATRIX.md`, `docs/v2/PARITY_MATRIX.md`.
- **Validation:** Focused module parser suite passed 31/31 after adding scene, troop, item, menu, string, tableau, skin, dialog-state, quick-string and compiler-artifact assertions. All seventeen optional parsers processed complete external inputs (five table families across two trees; twelve additional tables across one tree); fourteen expanded required parsers were checked against complete Native fixtures. Related module, mapping, Kingdom Resolver and comparison tests passed 58/58 after compiler-artifact and table-diagnostic support. `npm run build` succeeded. Three focused Chromium scenarios passed 3/3 after the final parser additions. After correcting two browser test fixtures to match optional-file lookup and full menu-record framing, the final serial regression `node --test --test-concurrency=1 tests/*.test.js` passed 212/212 (650.4 seconds), including Chromium, Firefox and WebKit `file://`.
- **Known gaps:** External compiled files are not checked into the workspace. Opcode semantics remain undecoded; per-token spans and unknown-field retention are uneven for some older parsers, and every module version has not been validated. These boundaries are recorded in MIE-02 and carried into MIE-03.

## 2026-12-04 — ModuleDictionary contract foundation (MIE-01)

- **Added:** A versioned in-memory `ModuleDictionary` envelope and source-neutral metadata provider. `parseModule()` and the save worker attach the envelope while preserving `module.metadata` and the established WMMX object API. Validation can consume the provider or legacy metadata. Added no-metadata behavior tests and MIE-01 architecture/progress/evidence matrices.
- **Purpose:** Separate semantic enrichment from raw module/save parsing and allow future dictionary sources without breaking existing WMMX consumers.
- **Affected files:** `src/module-dictionary.js`, `src/module.js`, `src/save-worker.js`, `src/validation.js`, `tests/module.test.js`, `docs/v2/module-intelligence/MIE-01-dictionary-contract.md`, `docs/v2/MASTER_PROGRESS.md`, `docs/v2/OPEN_EVIDENCE.md`, `docs/v2/CAPABILITY_MATRIX.md`, `docs/v2/PARITY_MATRIX.md`.
- **Save safety impact:** The provider is read-only enrichment and creates no action capability. Binary parser/serializer remain metadata-independent; absent metadata returns no slot semantics. Legacy WMMX parsing/API is retained.
- **Tests:** Focused module suite 13/13 passed; final serial full regression 194/194 passed; `npm run build` succeeded. Original Native and Big Diff save fixture hashes were unchanged. A first parallel run exposed a browser timeout while another browser test process competed for resources; the same case passed in isolation and in the final serial regression.
- **Known gaps:** The browser still exposes WMMX-oriented controls and the legacy app rendering path; compiled-module dictionary generation and the MIE loader/UI remain future packages.

## 2026-12-03 — Kingdom Resolver & Political Membership Validation (WP-04.1)

- **Added:** Read-only `createKingdomResolver(context)` with symbolic faction-family classification, Native faction state decoding, ruler and marshal references, candidate-only membership queries, player political status, kingdom territory summaries, ruler relationship candidates, and raw two-way faction relation summaries. Compiled troop metadata now exposes the source faction index written from `troop[6]` by Native `process_troops.py`; Character Resolver reports it separately from the saved faction candidate.
- **Purpose:** Establish a profile-gated semantic read layer for kingdom and political data without asserting unverified current membership or introducing political writes/UI.
- **Affected files:** `src/module.js`, `src/game/resolvers/characters.js`, `src/game/resolvers/kingdoms.js`, `src/game/resolvers/index.js`, `src/game/profiles/native.js`, `tests/kingdom-resolver.test.js`, `docs/v2/32-character-resolver.md`, `docs/v2/53-kingdom-political-membership-evidence.md`, `docs/v2/54-kingdom-resolver.md`, `docs/v2/55-kingdom-territory-relations.md`, `docs/v2/56-kingdom-resolver-validation.md`, generated `index.html`.
- **Relevant symbols:** `createKingdomResolver`, `classifyFaction`, `listKingdoms`, `getRuler`, `getMarshal`, `getMembers`, `getTerritories`, `getRelationships`, `getRulerRelationship`, `getPlayerPoliticalStatus`, `staticFactionIndex`, `kingdoms_begin`, `npc_kingdoms_begin`, `slot_faction_leader`, `slot_faction_marshall`, `slot_faction_state`, `slot_town_lord`, `slot_village_bound_center`.
- **Save safety impact:** Read-only; does not modify canonical save data, EditorSession history, dirty paths, schema, or serializer. Native remains `PARTIAL_MATCH`; Big Diff and UNKNOWN profiles do not receive Native kingdom semantics. Static module faction, saved troop faction candidate, faction membership, territory faction and personal owner stay separate. No political action or `IN_GAME_VERIFIED` claim is added.
- **Tests:** Baseline serial full suite passed 162/162 before changes. Focused Kingdom Resolver tests passed 12/12. `npm run build` succeeded. Final serial full regression passed **174/174** (`node --test --test-concurrency=1 tests/*.test.js`, 243.0 seconds), including Chromium, Firefox and WebKit `file://` browser tests. Original fixture SHA-256 stayed `bc1dcf30539d5455981c51cd0f39d7fc042c549e44e7e284b945441f037259c8`.
- **Known gaps:** No genuine campaign transition pairs validate changing faction membership, player joining/independence/rulership, promoted companions, ruler or marshal changes, or defeated kingdoms. Native faction flags are not exposed by the current compiled-module parser. No game runtime test was performed.

## 2026-12-03 — Bulk Relationship Actions & Integration Validation (WP-03.6)

- **Added:** Immutable composite action planning in `src/game/actions/composite.js`; multi-select and preview/apply controls for player-character, NPC pair, faction-pair, and supported settlement relationships; explicit visible-row versus all-filtered selection; duplicate target/path handling and all-or-nothing conflict rejection.
- **Purpose:** Compose existing evidence-gated actions into a single reviewable transaction without duplicating their eligibility rules or making selection order affect relative edits.
- **Affected files:** `src/game/actions/composite.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/composite-actions.test.js`, `tests/bulk-relationships-browser.test.js`, updated browser selectors in `tests/character-management-ui.test.js`, `tests/faction-settlement-browser.test.js`, and `tests/relationship-ui.test.js`, `docs/v2/49-bulk-action-architecture.md` through `docs/v2/52-relationship-management-closure.md`, generated `index.html`, `docs/v2/screenshots/wp-03.6/`.
- **Relevant symbols:** `createCompositeActionPlan`, `executeCompositeActionPlan`, `bulkRequestsFor`, `prepareBulkRelationshipAction`, `applyBulkRelationshipAction`, `EditorSession.applyAtomicBatch`, `bulkPlayerSelection`, `bulkCharacterSelection`, `bulkFactionSelection`, `bulkSettlementSelection`.
- **Save safety impact:** Plans are read-only and bound to one session and revision. Each child uses its existing single-action validation; duplicate identical writes are deduplicated, conflicting writes and any invalid target reject the plan, and successful paths commit through one atomic EditorSession batch/undo entry. Explicit pair normalization is blocked for player-specific and settlement relations instead of being mapped to Set. Profile mismatch fallback and raw editor behavior remain. No original fixture is overwritten; no gameplay-equivalence or `IN_GAME_VERIFIED` claim is made.
- **Tests:** `npm run build` succeeded; focused composite/browser tests passed 7/7; final serial full regression passed **162/162** with `node --test --test-concurrency=1 tests/*.test.js` (238.1 seconds). Browser tests cover Chromium, Firefox and WebKit `file://` flows; screenshot files are true 1280×720 viewport captures.
- **Known gaps:** Effective relation targeting, signed division, current faction membership, ruler-specific actions, engine faction relation scale, combined player-faction politics, castle relations, Native gameplay-equivalent actions, and genuine in-game verification remain open for later evidence work.

## 2026-12-03 — Faction & Settlement Relationship Actions (WP-03.5)

- **Added:** Direct faction-pair relation actions (`relationship.faction.setMutual`, `addMutual`, `subtractMutual`, `normalizePair`) with explicit source/target selection, bidirectional stored-value details and Float32-aware preview; added direct Native town/village center relation actions (`relationship.settlement.setBase`, `addBase`, `subtractBase`) in the existing Relationships screens.
- **Purpose:** Permit evidence-bounded edits to stored relation values while keeping raw faction relations distinct from diplomacy scripts and center relations distinct from ownership or the Native script's other effects.
- **Affected files:** `src/game/actions/faction-settlement.js`, `src/game/profiles/native.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/faction-settlement-actions.test.js`, `tests/faction-settlement-browser.test.js`, `docs/v2/45-faction-relationship-write-evidence.md`, `docs/v2/46-settlement-relationship-write-evidence.md`, `docs/v2/47-faction-settlement-actions.md`, `docs/v2/48-faction-settlement-validation.md`, generated `index.html`, `docs/v2/screenshots/wp-03.5/`.
- **Relevant symbols:** `registerFactionSettlementActions`, `evaluateFactionPairWriteEligibility`, `evaluateSettlementWriteEligibility`, `relationship.faction.setMutual`, `relationship.faction.addMutual`, `relationship.faction.subtractMutual`, `relationship.faction.normalizePair`, `relationship.settlement.setBase`, `relationship.settlement.addBase`, `relationship.settlement.subtractBase`, `slot_center_player_relation`, `set_relation`, `script_change_player_relation_with_center`, `script_change_player_relation_with_faction`.
- **Save safety impact:** Plans are read-only; faction changes validate both finite Float32 matrix entries and commit both directions in one EditorSession transaction. Settlement changes validate a present Native town/village record and existing int64 slot without extending slot arrays. Stale plans, unsupported castles, absent/mobile parties, asymmetric faction Add/Subtract, and MISMATCH/UNKNOWN profiles are rejected. The fixture remains `PARTIAL_MATCH`. No war/peace, membership, ownership, or Native gameplay-script side effects are performed. Original fixture SHA-256 stayed unchanged; no `IN_GAME_VERIFIED` claim is made.
- **Tests:** `npm run build` succeeded; focused Faction/Settlement action and browser tests passed 8/8, existing relationship UI plus the new browser suites passed 3/3, and final serial full regression passed **155/155** (`node --test --test-concurrency=1 tests/*.test.js`, 208.6 seconds). Coverage includes exact changed-byte scope, serialize/reparse, worker export, undo/redo, injected rollback, profile rejection, and Chromium/Firefox/WebKit `file://` regressions.
- **Known gaps:** Native operation headers do not establish faction relation engine scale or symmetry. The writer is limited to the fixture-observed raw `[-1, 1]` Float32 range and does not claim engine `set_relation` equivalence. Combined player-faction political actions remain disabled because campaign membership states lack fixtures. Castle relation writes remain disabled; no genuine asymmetric faction campaign or in-game verification fixture is available.

## 2026-12-03 — Character-to-Character Relationship Management (WP-03.4)

- **Added:** A Characters workspace with All Characters and Relationships views, supported-character browser, lazy per-source pair listing, separate A→B/B→A values, explicit asymmetry state, conditional ruler candidate details, and direct mutual Set/Add/Subtract/Normalize actions through the existing Game Action registry and EditorSession transaction path.
- **Purpose:** Enable safe inspection and controlled editing of supported non-player character pairs without treating uncertain faction candidates as confirmed vassalage or claiming Native gameplay-script equivalence.
- **Affected files:** `src/game/actions/character-relationships.js`, `src/game/profiles/native.js`, `src/app.js`, `src/i18n.js`, `index.template.html`, `styles/main.css`, `tests/character-relationship-actions.test.js`, `tests/character-management-ui.test.js`, `docs/v2/41-character-relationship-write-evidence.md`, `docs/v2/42-character-relationship-actions.md`, `docs/v2/43-character-management-ui.md`, `docs/v2/44-character-relationship-validation.md`, generated `index.html`, `docs/v2/screenshots/wp-03.4/`, `CHANGELOG.md`.
- **Relevant symbols:** `registerCharacterRelationshipActions`, `evaluateCharacterPairWriteEligibility`, `relationship.character.setMutual`, `relationship.character.addMutual`, `relationship.character.subtractMutual`, `relationship.character.normalizePair`, `troop_change_relation_with_troop`, `troop_get_relation_with_troop`, `slot_troop_relations_begin`, `troop_slots_reserved_for_relations_start`.
- **Save safety impact:** Plans are read-only and verify both troop IDs, profile evidence, both exact slot paths and int64 values. Successful operations write both directions as one undoable transaction; failure during the second write rolls back the first. Short slot arrays are never extended. The Native fixture remains `PARTIAL_MATCH`; Big Diff, MISMATCH and UNKNOWN are rejected. Direct writes preserve explicit zero and do not run Native's zero-to-one “met” behavior, controversy/counter updates, notices or other campaign effects. No `IN_GAME_VERIFIED` claim is made.
- **Tests:** Baseline was 139/139. `npm run build` succeeded; final full regression passed **147/147** with `node --test --test-concurrency=1 tests/*.test.js` (189.1 seconds). The rebuilt UI also passed the three focused browser suites (3/3). Chromium/Firefox/WebKit `file://`, Big Diff, worker export, reparse, exact slot byte ranges, undo/redo, stale plans, profile rejection and injected rollback failure are covered. Screenshots: `character-browser-light-1280x720.png`, `symmetric-relationship-details-light-1280x720.png`, `asymmetric-relationship-details-1280x720.png`, `mutual-relationship-preview-light-1280x720.png`, `invalid-mutual-value-1280x720.png`, `unsupported-relationship-target-1280x720.png`, `conditional-ruler-relationship-1280x720.png`, `mutual-relationship-dark-1280x720.png`, `character-relationships-1024x768.png`, `character-relationships-1920x1080.png` under `docs/v2/screenshots/wp-03.4/`.
- **Known gaps:** No dedicated ruler action is enabled because current faction membership is conditional. Native gameplay-equivalent side effects and custom-module slot conventions require further evidence and in-game validation.

## 2026-12-03 — Add Player Relationship Actions and Write Validation (WP-03.3)

- **Added:** Native 1.171 source-backed write eligibility for player-to-character base relations; bundled `relationship.player.setBase`, `relationship.player.addBase`, and `relationship.player.subtractBase` actions; explicit unavailable `relationship.player.setEffective`; selected-character preview/apply/cancel and quick ±1/±5/±10/reset controls. Only the profile-resolved `slot_troop_player_relation` path is written.
- **Purpose:** Allow controlled edits to the stored player relation while preserving the distinction between base and effective relation and refusing to claim Native gameplay-script equivalence.
- **Affected files:** `src/game/actions/relationships.js`, `src/game/profiles/native.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/player-relationship-actions.test.js`, `tests/relationship-ui.test.js`, `docs/v2/38-player-relationship-write-evidence.md`, `docs/v2/39-player-relationship-actions.md`, `docs/v2/40-player-relationship-action-validation.md`, generated `index.html`, `docs/v2/screenshots/wp-03.3/`, `CHANGELOG.md`.
- **Relevant symbols:** `registerPlayerRelationshipActions`, `evaluatePlayerRelationWriteEligibility`, `relationship.player.setBase`, `relationship.player.addBase`, `relationship.player.subtractBase`, `relationship.player.setEffective`, `relationships.player-base-write`, `slot_troop_player_relation`, `script_change_player_relation_with_troop`, `val_clamp`, `store_div`.
- **Save safety impact:** Plans are read-only; execution uses `EditorSession.applyAtomicBatch`, revalidates session/revision/profile/target, writes one int64 slot, and remains undoable. Values outside source-backed `[-100, 100]` are rejected without clamping. Native `val_clamp` source documents the exclusive upper bound; signed `store_div` runtime behavior remains unresolved, so effective editing is disabled. Actions skip Native script effects (achievement, contextual message, dialogue refresh, troop-note update). Native compatibility remains `PARTIAL_MATCH`; Big Diff and unknown profiles are rejected. Original fixtures are not modified. No `IN_GAME_VERIFIED` status is claimed.
- **Tests:** Baseline was 133/133. `npm run build` succeeded; focused action and relationship-browser tests passed 7/7; final `npm test` passed **139/139** (158 seconds), including Chromium, Firefox, WebKit, worker export and `file://` regression coverage. Browser interaction covers preview/cancel, invalid input, supported apply, unsupported target, undo/redo, export worker and reparse. Byte-diff assertions restrict writes to the exact serialized slot 22 element; failure injection verifies rollback. Screenshots: `relationship-details-light-1280x720.png`, `relationship-details-dark-1280x720.png`, `base-relation-edit-light-1280x720.png`, `base-relation-preview-light-1280x720.png`, `invalid-relationship-value-1280x720.png`, `unsupported-relationship-target-1280x720.png`, `profile-mismatch-1280x720.png`.
- **Known gaps:** Effective relation editing and Native gameplay-equivalent side effects require actual Warband runtime validation. The fixture has only partial Native identity evidence. No NPC-pair, faction, settlement, or bulk relationship actions were added.

## 2026-12-03 — Add Player Relationships UI (WP-03.2)

- **Added:** Read-only Player Relationships workspace with Characters, Factions and Settlements tabs; searchable/filterable/sortable candidate lists; effective-relation summaries; separate base/effective breakdowns; directional faction matrix values; center-side settlement relations; selected-record details and raw-data links. Added shared Lime CSR `relationship-value` partial and light/dark responsive styling.
- **Purpose:** Make WP-03.1 character and relationship Resolver results usable without exposing slot IDs as the main interface, flattening uncertainty, or adding mutation controls.
- **Affected files:** `src/app.js`, `index.template.html`, `styles/main.css`, `src/i18n.js`, `tests/relationship-ui.test.js`, `docs/v2/36-player-relationships-ui.md`, `docs/v2/37-relationship-ui-validation.md`, generated `index.html`, `docs/v2/screenshots/wp-03.2/`, `CHANGELOG.md`.
- **Relevant symbols:** `refreshRelationshipsViewModel`, `relationshipIndicator`, `visibleRelationshipCharacters`, `relationshipCharacterCounts`, `activatePlayerSection`, `activateRelationshipTab`, `createCharacterResolver`, `createRelationshipResolver`, `getPlayerRelation`, `getFactionRelation`, `getSettlementRelation`, `relationship-value`.
- **Save safety impact:** UI results are presentation-only Lime Store rows sourced from the active Resolver context. Relationships screen navigation creates no edits, history entries, or dirty paths. Honor changes through the pre-existing Character action flow refresh relations; Undo/Redo refresh the view as well. Native stays `PARTIAL_MATCH`; Big Diff `MISMATCH` and unknown profiles use the unavailable state. No parser, schema, serializer, resolver or save fixture was changed. No `IN_GAME_VERIFIED` status is claimed.
- **Tests:** Baseline was 132/132. `npm run build` succeeded; final full `npm test` passed **133/133**, including existing Chromium/Firefox/WebKit `file://` checks. The new Playwright relationship UI test covers tabs, filters, sorting, details, directional factions, settlements, honor refresh, Undo/Redo, mismatch fallback, viewport overflow, and console/page errors. Screenshots are in `docs/v2/screenshots/wp-03.2/`.
- **Known gaps:** Native profile evidence remains partial. Character roles and factions may remain candidates; effective relation arithmetic follows Resolver limitations. Kingdom state, political membership, complete war/peace interpretation, settlement ownership, and relationship edits remain unavailable. Real in-game behavior was not tested.

## 2026-12-02 — Add Character Classification and Relationship Resolvers (WP-03.1)

- **Added:** Read-only `createCharacterResolver` and `createRelationshipResolver`, reference-based character queries, multi-tag classification from Native WMMX groups/symbol boundaries/flags/occupation, stored current/original faction candidates, party leadership and reciprocal spouse/betrothed links. Added player base/effective relation separation, independently read pairwise and faction matrix directions, conditional ruler and center-relation queries, reserved-slot and optional-record guards, and profile capability gates.
- **Purpose:** Expose Native character and relationship data for later management views while retaining uncertainty, dynamic-role distinctions and directed saved values.
- **Affected files:** `src/game/resolvers/characters.js`, `src/game/resolvers/relationships.js`, `src/game/resolvers/index.js`, `src/game/profiles/native.js`, `tests/character-relationship-resolver.test.js`, `docs/v2/32-character-resolver.md`, `docs/v2/33-relationship-resolver.md`, `docs/v2/34-relationship-resolver-validation.md`, `docs/v2/35-relationship-ui-readiness.md`, `CHANGELOG.md`.
- **Relevant symbols:** `createCharacterResolver`, `getCharacter`, `query`, `createRelationshipResolver`, `getPlayerRelation`, `getCharacterRelation`, `getFactionRelation`, `getSettlementRelation`, `getRulerRelation`, `slot_troop_original_faction`, `slot_troop_player_relation`, `slot_lord_reputation_type`, `slot_troop_relations_begin`, `troop_slots_reserved_for_relations_start`, `slot_faction_leader`, `slot_faction_state`, `slot_center_player_relation`.
- **Save safety impact:** Resolvers read the active canonical model and do not mutate it, extend slot arrays, normalize asymmetric relations or create editor history/dirty paths. Pairwise reads require both troop IDs to be at or above the profile reserve boundary, character evidence and both present slot values. Native fixture remains `PARTIAL_MATCH`; Big Diff/`MISMATCH` and `UNKNOWN` do not receive Native semantics. Effective player relation is returned only where division is exact and no unresolved clamp edge affects the result.
- **Tests:** Baseline was 122/122. Final `npm test` passed **132/132**; the new 10-test resolver file passed independently. Chromium, Firefox and WebKit `file://` regression checks passed. Exact byte restoration, EditorSession update/undo/redo, synthetic asymmetry and stale-context invalidation are covered.
- **Known gaps:** No paired campaign fixtures verify faction changes, companion promotions, marriage transitions or inactive rulers. Signed `store_div` rounding and `val_clamp` edge behavior are not asserted beyond exact, unclamped cases. Character roles and political membership remain conditional where save evidence is incomplete. No game was launched, so `IN_GAME_VERIFIED` is not claimed. No relationship mutation or UI was added.

## 2026-12-02 — Add Item Catalog and Inventory/Equipment Actions (WP-02.5)

- **Added:** Complete compiled item metadata parsing for `item_kinds1.txt`, including 64-bit flags/capability/modifier masks, type, price, weight, abundance, armor, static hit points, requirement, speed/ammo fields, mesh variants and decoded damage. Added a reusable searchable/filterable Item Catalog with item details. Added existing-record move/swap/remove/modifier actions and explicit-slot equipment transfer/replace/clear/modifier actions through the existing Game Action planner and EditorSession transaction path. Inventory UI now provides previews, selected-slot controls, modifier choices, type/category filters and write-compatibility feedback.
- **Purpose:** Allow safe organization and controlled editing of existing save item records while keeping static module definitions separate from save instances and avoiding unverified capacity/amount defaults.
- **Affected files:** `src/module.js`, `src/game/items/catalog.js`, `src/game/actions/inventory.js`, `src/game/profiles/native.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/item-catalog.test.js`, `tests/inventory-actions.test.js`, `tests/inventory-actions-browser.test.js`, `docs/v2/28-item-catalog.md`, `docs/v2/29-inventory-equipment-actions.md`, `docs/v2/30-inventory-validation.md`, `docs/v2/31-inventory-unresolved-data.md`, generated `index.html`, `docs/v2/screenshots/wp-02.5/`.
- **Relevant symbols:** `parseModuleFile("item_kinds1.txt")`, `createItemCatalog`, `classifyItem`, `getItemModifiers`, `registerInventoryActions`, `inventory.moveItem`, `inventory.swapItems`, `inventory.removeItem`, `inventory.setModifier`, `equipment.equipFromInventory`, `equipment.unequipToInventory`, `equipment.replaceItem`, `equipment.clearSlot`, `equipment.setModifier`, `inventory.existing-record-edits`, `previewInventoryAction`, `applyInventoryPreview`.
- **Save safety impact:** The save schema/serializer and original fixture bytes were not changed. Actions plan before mutation, require Native identity/table/structure checks, rebuild stale plans and commit through one atomic EditorSession history step. Move/swap/transfer copy all four `Item` fields; removal/clear change only observed `item_kind_id = -1`; modifier changes touch only the modifier byte. Native remains `PARTIAL_MATCH` and actions are explicitly conditional. Capacity, `_1` amount/stack meaning, safe spawn defaults and runtime equipment behavior remain unresolved. No item spawn, duplicate, automatic empty-slot selection or amount action is exposed. Big Diff `MISMATCH` disables Native actions.
- **Tests:** Full `npm test` passed **122/122** after the initial 110-test baseline. Final `npm run build` succeeded. After the full run, the final catalog immutability/unknown-modifier presentation tweaks were verified by 14/14 relevant unit and browser tests, including Player UI and Character action regression; the inventory Chromium `file://` export test passed. Existing Chromium, Firefox and WebKit local-file tests passed in the full suite. Chromium console/page errors were empty. Screenshots are in `docs/v2/screenshots/wp-02.5/`.
- **Known gaps:** `troop_get_inventory_capacity` and item amount operations are engine operations; the browser cannot run them and no validated capacity or skill formula is available. `_1` remains unknown, save `hit_points` is item-dependent, and static modifier/type data is not proof of gameplay acceptance. Placeholder identity beyond `itm_no_item` is unknown. No Warband game was run; `IN_GAME_VERIFIED` is not assigned.

## 2026-12-02 — Add Player Character Game Actions (WP-02.4)

- **Added:** Trusted Game Action registry, read-only plan creation, stale-plan/session checks, an EditorSession atomic batch path, and Native player actions for gold, attributes, available points, renown, honor, and right to rule. Character management now has gold shortcuts, attribute set/step controls, grouped point/reputation previews, explicit Cancel/Apply, profile-gated unavailable messaging, and conditional Native compatibility notices. Plans use the existing EditorSession history; the original save is still exported as a separate copy.
- **Purpose:** Turn validated scalar player mappings into undoable, schema-checked changes while establishing a reusable action contract for future game operations.
- **Affected files:** `src/editor.js`, `src/game/resolvers/context.js`, `src/game/actions/registry.js`, `src/game/actions/planner.js`, `src/game/actions/executor.js`, `src/game/actions/player.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `src/i18n.js`, `tests/game-actions.test.js`, `tests/game-actions-browser.test.js`, `docs/v2/25-game-actions-architecture.md`, `docs/v2/26-player-character-actions.md`, `docs/v2/27-player-actions-validation.md`, generated `index.html`, `docs/v2/screenshots/wp-02.4/`.
- **Relevant symbols:** `createGameActionRegistry`, `registerPlayerActions`, `createActionPlan`, `executeActionPlan`, `EditorSession.applyAtomicBatch`, `EditorSession.revision`, `player.setGold`, `player.setAttributes`, `player.setAvailablePoints`, `player.setReputation`, `writeGate`, `playerActionContext`, `applyPlayerPreview`.
- **Save safety impact:** Action plans do not mutate the game, history, or dirty paths. Plans are bound to one EditorSession ID and revision and are rejected when stale or used with another save. All batch edits are schema-validated before mutation; internal commit failures roll back model/baseline/validation/history/revision; observer errors are returned separately after commit. Native action writes remain conditional under `PARTIAL_MATCH` and require explicit field evidence and matching IDs. Gold is checked against uint32; reputation keeps BigInt/int64. No game-side behavior is asserted; no `IN_GAME_VERIFIED` status is assigned.
- **Tests:** Baseline `npm test` passed 102/102 before changes. Final `npm run build` succeeded and full `npm test` passed 110/110 (125.5 seconds). The new unit suite passed 7/7; the new Chromium `file://` suite passed 1/1 and exercises gold/attribute edits, grouped preview/cancel/apply, undo/redo, overflow messaging, worker export + reparse, save replacement, profile fallback, and screenshots at 1024×768, 1280×720 and 1920×1080. Existing browser, worker, round-trip and raw editor tests stayed green.
- **Known gaps:** Native fixture is still `PARTIAL_MATCH` due module.ini/WMMX naming mismatch and does not prove save provenance. Skills/proficiencies and level/experience/health remain read-only. Inventory actions, character name/appearance, game mechanics, and actual Warband loading were not implemented or verified.

## 2026-12-02 — Add Player management screens (WP-02.3)

- **Added:** Player navigation with Character and Inventory & Equipment screens alongside the preserved Advanced Explorer. Character shows identity, partial-profile compatibility, summary metrics, stored attributes/progression, skills, weapon proficiencies, and cautious political references. Inventory shows wealth, ten equipment slots, modifiers, empty/invalid distinctions, searchable/sortable serialized inventory, and an empty-slot filter. Raw record links return to the existing inspector. Added Playwright interaction checks and desktop theme/layout screenshots.
- **Purpose:** Present validated Resolver results in game terms without exposing raw slots as the main interface, guessing unresolved mechanics, duplicating mutable game data, or adding game actions.
- **Affected files:** `index.template.html`, `styles/main.css`, `src/app.js`, `src/i18n.js`, generated `index.html`, `tests/player-ui.test.js`, `docs/v2/23-player-ui-architecture.md`, `docs/v2/24-player-ui-validation.md`, `docs/v2/screenshots/wp-02.3/`, `CHANGELOG.md`.
- **Relevant symbols:** `refreshPlayerViewModel`, `activatePlayerSection`, `setPlayerSectionState`, `openPlayerRawRecord`, `createPlayerResolver`, `createInventoryResolver`, `showPlayerWorkspace`, `playerInventoryRows`, `visiblePlayerInventory`, `playerSectionCharacter`, `playerSectionInventory`.
- **Save safety impact:** Resolver results are presentation-only Lime Store view models. Player UI has no mutation controls. Existing raw edits still pass through EditorSession; the Character screen refreshes on edits, Undo and Redo. Save schema, binary parser/writer, serializer, resolver behavior, and worker export are unchanged. Unknown amount/capacity, health percentage, experience-derived level, and political meanings are not inferred.
- **Tests:** Baseline before changes: 101/101. Final `npm run build` succeeded and `npm test` passed 102/102. The Player UI Playwright test covers Native/Big Diff screens, visible skill rows, equipment/inventory, name and symbolic-ID search, sort, empty-slot filter, raw record navigation, gold edit refresh, Undo/Redo, and profile mismatch fallback. Viewports verified at 1280×720, 1920×1080 and 1024×768 with no horizontal overflow. Light/dark screenshots reviewed; no browser page or console errors.
- **Known gaps:** Profile semantics remain conditional for the Native fixture (`PARTIAL_MATCH`) and unavailable for Big Diff (`MISMATCH`). No new Player Game Actions are included. Item amount, stack rules, usable capacity, in-game slot use, and broader mod-specific skill labels remain unresolved.

## 2026-12-02 — Add read-only Player and Inventory resolvers (WP-02.2)

- **Added:** Resolver context lifecycle, namespace-safe symbolic/index references, bounds-checked Native slot/global access, Player Identity/Character/Attributes/Skills/Proficiencies/Reputation/Political resolvers, and inventory/equipment item resolution. The app activates/invalidates the context with save parse and selection lifecycle and publishes read-only resolver APIs through the opt-in `resolver:ready` extension event; canonical game data is exposed through a read-only view. Added fixture-backed positive/negative and freshness tests plus four WP-02.2 documents.
- **Purpose:** Provide a profile-aware semantic read API for the current player save while preserving raw editor access and preventing stale contexts, game mutations, item/sentinel conflation, and unsupported mechanic assumptions.
- **Affected files:** `src/game/resolvers/context.js`, `src/game/resolvers/references.js`, `src/game/resolvers/player.js`, `src/game/resolvers/inventory.js`, `src/game/resolvers/index.js`, `src/game/profiles/native.js`, `src/app.js`, `tests/player-resolver.test.js`, `docs/v2/19-resolver-architecture.md`, `docs/v2/20-player-resolver.md`, `docs/v2/21-inventory-resolver.md`, `docs/v2/22-player-resolver-validation.md`, `CHANGELOG.md`.
- **Relevant symbols:** `createResolverContextManager`, `createResolverContext`, `resolveSymbolicReference`, `resolveIndexedReference`, `resolveGlobalVariable`, `readSlot`, `createPlayerResolver`, `createInventoryResolver`, `trp_player`, `p_main_party`, `skl_*`, `wpt_*`, `item_kind_id=-1`.
- **Save safety impact:** Resolver calls do not mutate the canonical game, create EditorSession history/dirty paths, or change serialization bytes. `Item._1`, capacity, political interpretations and independent header/troop levels are not modified or inferred. Existing save schema, parser and serializer are unchanged.
- **Tests:** Baseline before changes: 89/89. Focused Player/Inventory tests: 12/12. Final `npm run build` succeeded; `npm test` passed 101/101 (existing file:// Chromium/Firefox/WebKit, Native/Big Diff, editor, Undo/Redo and worker export included; 110.6 seconds).
- **Known gaps:** Native fixture remains `PARTIAL_MATCH` (`module.ini=Calradia`, WMMX=`Native`); resulting semantic values are conditional. Game-side player, item capacity/amount, health/experience lifecycle and faction/kingdom interpretations are not verified. No UI or edit action was added.

## 2026-12-02 — Add Game Profile infrastructure and Native reference profile (WP-02.1)

- **Added:** Immutable profile registry/validation, multi-signal compatibility results, synchronous SHA-256 ID-sequence fingerprints, capability evidence/status handling, and the built-in Native Module System 1.171 profile. The save parse path evaluates Native compatibility and emits `profile:evaluated` without changing parser/editor/UI behavior. Added Node and Chromium tests plus the WP-02.1 architecture, Native profile, and compatibility result docs.
- **Purpose:** Establish a profile layer for future semantic reads while keeping binary/save/editor implementations independent and disabling unsupported Native-specific capabilities when evidence is absent or conflicting.
- **Affected files:** `src/game/profiles/registry.js`, `src/game/profiles/capabilities.js`, `src/game/profiles/compatibility.js`, `src/game/profiles/native.js`, `src/game/profiles/index.js`, `src/app.js`, `tests/game-profile.test.js`, `tests/game-profile-browser.test.js`, `docs/v2/16-game-profile-architecture.md`, `docs/v2/17-native-profile.md`, `docs/v2/18-profile-compatibility-results.md`, `CHANGELOG.md`.
- **Relevant symbols:** `createProfileRegistry`, `validateProfileDefinition`, `evaluateProfileCompatibility`, `fingerprintIds`, `nativeProfile`, `gameProfileRegistry`, `MATCHED_REFERENCE`, `PARTIAL_MATCH`, `MISMATCH`, `UNKNOWN`, `trp_player`, `p_main_party`, `player_honor`, `slot_troop_relations_begin`, `troop_slots_reserved_for_relations_start`.
- **Save safety impact:** Binary parser, save schema, serializer, EditorSession, worker export and original fixtures are unchanged. Profile evaluation is read-only. The Native fixture is `PARTIAL_MATCH` because `module.ini` says `Calradia` while WMMX says `Native`; Big Diff is `MISMATCH` despite sharing `module_version=0`. No `IN_GAME_VERIFIED` capability is claimed.
- **Tests:** Baseline before edits: `npm test` passed 80/80. Focused profile/browser tests pass 9/9. Final `npm run build` succeeded and `npm test` passed 89/89 (including existing `file://` Chromium/Firefox/WebKit, Native/Big Diff, Undo/Redo and worker export checks; 106.5 seconds).
- **Known gaps:** Only Module System 1.171 reference tables and observed game/module versions 1174/0 are configured. ID order does not prove script mechanics or save provenance. Partial matching does not unlock unresolved capabilities. Enterprise lifecycle, item amount/capacity, effective relation calculation, broader mod versions and Warband in-game behavior remain unverified.

## 2026-12-02 — Validate Native save mappings and controlled exports (WP-01.3)

- **Added:** Native fixture inventory, save mapping validation, relationship validation, controlled edit results, required fixture list, and Resolver readiness assessment. Added separate Native mapping tests for symbol-to-save identity, player fields, inventory references, relationship/ownership scans, short slot arrays, controlled EditorSession edits, Undo/Redo, and Chromium worker export.
- **Purpose:** Validate source-symbol → compiled-ID → save-path mappings against real fixture bytes and exercise the existing parser, serializer, EditorSession, and export worker without changing production behavior.
- **Affected files:** `docs/v2/10-native-fixture-inventory.md`, `docs/v2/11-save-mapping-validation.md`, `docs/v2/12-relationship-validation.md`, `docs/v2/13-controlled-edit-results.md`, `docs/v2/14-required-fixtures.md`, `docs/v2/15-resolver-readiness.md`, `tests/native-mapping-validation.test.js`, `tests/native-mapping-browser.test.js`, `CHANGELOG.md`.
- **Relevant symbols:** `trp_player`, `p_main_party`, `players_kingdom`, `player_honor`, `player_right_to_rule`, `slot_troop_player_relation`, `slot_troop_relations_begin`, `slot_troop_renown`, `slot_faction_leader`, `slot_faction_state`, `slot_town_lord`, `slot_village_bound_center`, `slot_center_player_enterprise`.
- **Save safety impact:** Production parser/schema/serializer and UI code were not changed. Original fixture SHA-256 stayed unchanged; edited outputs were generated in memory or `/tmp`. Round-trip is exact; no game runtime validation was performed.
- **Tests:** Baseline before changes: `npm test` 73/73 passed. New Native mapping tests: 7/7 passed. Final `npm test`: 80/80 passed across Node and browser tests. `warband` and Wine executables are not available in this environment.
- **Known gaps:** Native-labeled fixture's `module.ini` says `Calradia` while bundled WMMX says `Native`; compiled ID order matches Module System 1.171 for troop/faction/party/item/template tables, but save provenance is not proven. Player kingdom/ownership, marriage, enterprise, item quantity/capacity, negative-honor division semantics, and in-game behavior require additional real campaign fixtures or a Warband runtime. See `docs/v2/14-required-fixtures.md`.

## 2026-12-02 — Document Native identity and game-data evidence (WP-01.2)

- **Added:** Native Module System 1.171 source index, entity identity map, game-data map, relation map, and unresolved-data/verification register.
- **Purpose:** Record source-backed mappings between Native symbols, compiled module identities, current save schema paths, fixture observations, and derived relations before designing Game Profile or Resolver layers.
- **Affected files:** `docs/v2/05-native-source-index.md`, `docs/v2/06-entity-identity-map.md`, `docs/v2/07-game-data-map.md`, `docs/v2/08-game-relations-map.md`, `docs/v2/09-unresolved-native-data.md`, `CHANGELOG.md`.
- **Relevant symbols:** `trp_player`, `p_main_party`, `players_kingdom`, `slot_faction_leader`, `slot_faction_state`, `slot_town_lord`, `slot_village_bound_center`, `slot_troop_player_relation`, `slot_troop_relations_begin`, `slot_center_player_enterprise`.
- **Save safety impact:** No application code, schema, or save bytes changed. The Native fixture was parsed read-only for evidence; no serializer round-trip or in-game test was performed.
- **Tests:** No tests run or modified; this work package was documentation and source review only.
- **Known gaps:** Save/runtime semantics remain unverified for several fields and mod-specific profiles; see `docs/v2/09-unresolved-native-data.md`. Actual Warband load/save validation remains outstanding.

## 2026-12-02 — Move save fixtures out of the project root

- **Changed:** Moved the Big Diff save and the Native save/module fixture directory under `tests/fixtures/`; updated unit and browser test paths.
- **Purpose:** Keep user-facing project root free of save files while retaining the datasets needed for regression coverage.
- **Affected files:** `tests/fixtures/`, `tests/save.test.js`, `tests/native-save.test.js`, `tests/browser.test.js`, `CHANGELOG.md`.
- **Relevant symbols:** `savePath`, `nativeSavePath`, `nativeModuleDir`, fixture `sg00-big-diff-module.sav`, fixture `native_sav_and_module/sg00.sav`.
- **Save safety impact:** Fixture contents are moved unchanged; application save parsing and serialization are unaffected.
- **Tests:** `node --test tests/save.test.js tests/native-save.test.js` passes 11/11. The targeted Chromium `file://` checks pass 3/3 for Big Diff startup and Native loading/reload persistence.
- **Known gaps:** Big Diff module tables remain in the existing `big-diff-module/` fixture directory because tests use them.

## 2026-12-02 — Group toolbar actions and remove the Theme shortcut

- **Changed:** Grouped the save selector, edit actions, tools/diagnostics/validation and Settings with visible separators. Moved Settings to the far right and removed the Theme toolbar button; theme selection remains in Settings.
- **Purpose:** Make the header match the requested action hierarchy and reduce toolbar clutter.
- **Affected files:** `index.template.html`, `styles/main.css`, `src/app.js`, `src/i18n.js`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `.toolbar-group`, `.toolbar-divider`, `#save-version-select`, `#undo-action`, `#redo-action`, `#settings-dialog`, `applyTheme`.
- **Save safety impact:** No save parsing, storage, validation or serialization changes.
- **Tests:** `npm run build` succeeded. No test suite was run for this layout-only change.
- **Known gaps:** i18n has stable keys and fallback support, but only English strings are currently supplied and dynamic status/error text is not fully cataloged. There is no language picker yet.

## 2026-12-02 — Persist multiple saves and rename the application

- **Changed:** Renamed user-facing product labels to **M&B Warband Save Editor**. Save and module selection now starts on the welcome/library screen; the editor header contains a saved-version selector. The selector's **Add or manage saves…** entry returns to the welcome screen so users can add any number of independent saves. Each entry offers immutable **Original** and, after verified export, **Modified** versions, and opening an entry sets `?save=<id>` (plus `version=modified` where applicable).
- **Added:** IndexedDB persistence for save bytes and the chosen module tables. Small metadata is stored in a separate object store so loading a library list does not copy every large save or module into memory. Database v2 migrates existing v1 inline entries.
- **Purpose:** Keep uploaded files available after refresh and make a local, multi-save library practical without a backend or browser storage API calls to a server.
- **Affected files:** `index.template.html`, generated `index.html`, `src/app.js`, `src/library.js`, `src/i18n.js`, `styles/main.css`, `tests/browser.test.js`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `README.md`, `CHANGELOG.md`, package metadata.
- **Relevant symbols:** `openSaveLibrary`, `putSaveRecord`, `getSaveRecord`, `listSaveRecords`, `startSaveLibrary`, `openSavedVersion`, `openSaveLibraryScreen`, `#save-version-select`, `?save`, `Original`, `Modified`.
- **Save safety impact:** Original bytes remain stored unchanged. Modified bytes are added only after the existing verified export path succeeds. Unexported editor commands remain session-only and are discarded if the user chooses to leave the editor; browser data can also be cleared or evicted by browser policy.
- **Tests:** `npm run build` succeeded. `npm test` passes 73/73, including Chromium `file://` reload persistence, original/modified switching, multiple-save library, safe UI filename handling, the Big Diff edit/export flow, Native save parsing, and Firefox/WebKit local-file flows.
- **Known gaps:** Actual in-game load/save validation still requires a Warband runtime, which is unavailable in this environment.

## 2026-12-02 — Add a protected-folder module picker fallback

- **Changed:** Added an always-visible **Select Module Files** action that opens the existing multiple-file picker. If the browser rejects folder access, the status message directs the user to this option. Only required module files are read; unrelated selections are discarded by the filename allowlist.
- **Purpose:** Let Chrome users load modules whose folders are blocked by Chromium's protected-path restrictions without requesting access to or reading the entire folder.
- **Affected files:** `index.template.html`, generated `index.html`, `src/app.js`, `src/i18n.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, `README.md`, `CHANGELOG.md`.
- **Relevant symbols:** `selectModuleFiles`, `readModuleFiles`, `readModuleDirectory`, `#module-files-manual`, `data-ui-action="selectModuleFiles"`.
- **Save safety impact:** No save parsing or serialization changes. The fallback filters files before content reads and retains the 64 MiB module text cap.
- **Tests:** `npm run build` succeeded. Playwright simulates a Chrome-style `SecurityError` from folder selection, uses the visible multiple-file picker to load the Native module, and confirms no page error. Full `npm test` passes 72/72, including Chromium, Firefox and WebKit `file://` flows.
- **Known gaps:** The real Chrome protected-directory dialog is OS-dependent and not reproduced by Playwright; the test simulates the browser's blocked-folder rejection.

## 2026-12-02 — Test the supplied Native save

- **Added:** Automated Native fixture tests load the user-provided Native save with its matching module tables and bundled `Native.wmmx`, verify an exact byte round-trip, and exercise a controlled player-level edit followed by re-open and byte-range comparison. A Chromium `file://` test loads the Native module/save through the actual UI and checks the virtualized troop list.
- **Removed:** Unneeded compiled Native text tables from the supplied fixture folder; it now contains only the 16 files required by the module reader plus `sg00.sav`.
- **Purpose:** Expand real-mod save coverage beyond the Big Diff sample and distinguish optional WMMX slot descriptions from required compiled module text files.
- **Affected files:** `tests/native-save.test.js`, `tests/browser.test.js`, `native_sav_and_module/`, `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, `README.md`, `CHANGELOG.md`.
- **Relevant symbols:** `nativeFixture`, `parseModule`, `verifySaveRoundTrip`, `EditorSession`, `header.player_level`, `data/Native.wmmx`.
- **Save safety impact:** Tests confirm no-edit serialization preserves the supplied Native bytes and the controlled edit changes only the player's level bytes; original fixture bytes are not modified.
- **Tests:** `node --test tests/native-save.test.js` passes 7/7 after fixture cleanup; the Native browser flow passes; full `npm test` passes 71/71 across Chromium, Firefox and WebKit local-file checks. The upstream C# compatibility harness independently round-tripped the same 3,052,790-byte version 1174 save.
- **Known gaps:** Warband itself is not installed in the shared Linux environment, so game-side load/save remains unverified. The supplied Native folder did not include a separate WMMX; tests use the repository's upstream Native metadata.

## 2026-12-02 — Cover discard confirmations in the browser

- **Added:** The Big Diff browser flow now attempts to open a replacement save and a replacement module while edits are dirty, dismisses each confirmation, and verifies the original save and dirty edit remain active.
- **Purpose:** Exercise both cancellation branches of the unsaved-change guard against real browser dialogs.
- **Affected files:** `tests/browser.test.js`, `CHANGELOG.md`.
- **Relevant symbols:** `readSaveFile`, `readModuleFiles`, `beforeunload`, `window.confirm`.
- **Save safety impact:** Test only; cancelling either prompt preserves the active save and pending edit.
- **Tests:** `node --test --test-name-pattern='matching Big Diff module/save' tests/browser.test.js` passed 1/1 at the time; later full `npm test` passes 71/71.
- **Known gaps:** In-game load/save verification still requires a runnable Warband runtime.

## 2026-11-30 — Verify prefixed Native WMMX in full

- **Added:** A test that transforms the entire bundled Native metadata file to a prefixed namespace and compares its parsed type, group, and slot model to the default-namespace parse.
- **Purpose:** Ensure the namespace compatibility change preserves real metadata semantics across the complete shipped file, not only a small fixture.
- **Affected files:** `tests/wmmx.test.js`, `CHANGELOG.md`.
- **Relevant symbols:** `data/Native.wmmx`, `parseWmmx`, `types`, `groups`, `slotSets`.
- **Save safety impact:** Test only; save parser/writer are unchanged.
- **Tests:** `node --test tests/wmmx.test.js` passes 5/5; full `npm test` passes 68/68, including browser flows and `file://` runs on Chromium/Firefox/WebKit.
- **Known gaps:** Native save and game runtime checks remain outstanding.

## 2026-11-30 — Compare Native WMMX semantics with upstream

- **Added:** Independent comparison of the bundled Native metadata parsed by the web code and upstream C# `ModuleMetadata.Native`.
- **Purpose:** Verify that slot, enum, flag, and group definitions retain the meaning used by the original editor, not just that the XML parses.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`; comparison harness and output remained under `/tmp` and are not shipped.
- **Relevant symbols:** `ModuleMetadata.Native`, `Types`, `GroupsDefinitions`, `SlotsDefinitions`, `parseWmmx`, `getSlotsFor`.
- **Save safety impact:** Metadata-only verification; no application or save bytes changed.
- **Tests:** Matched 35 custom enum/flag types and 289 options, 32 groups and all expanded indices, 19 slot sets and 487 explicit slot entries. Range selectors were compared after expanding both representations to effective indices.
- **Known gaps:** Cross-check uses bundled Native metadata, not a Native `.sav` or game runtime; those compatibility checks remain outstanding.

## 2026-11-30 — Accept prefixed WMMX namespaces

- **Fixed:** The WMMX reader now resolves XML element namespaces instead of requiring the default namespace spelling; prefixed roots and child elements are accepted when bound to the WarBender WMMX namespace.
- **Purpose:** Match `XDocument` namespace semantics from the original reader so equivalent, schema-valid metadata is not rejected based on prefix choice.
- **Affected files:** `src/wmmx.js`, `tests/wmmx.test.js`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `parseXml`, namespace scope, qualified element names, `parseWmmx`.
- **Save safety impact:** Metadata parsing only; save bytes and serialization remain unchanged. DTDs/custom entities remain rejected.
- **Tests:** Added a prefixed-namespace enum and slot fixture; targeted WMMX/module tests pass 15/15 and full `npm test` passes 67/67, including Chromium/Firefox/WebKit `file://` runs.
- **Known gaps:** This remains a small WMMX-vocabulary parser, not a general XML Schema validator; the consumed WMMX subset is documented.

## 2026-11-30 — Report ignored WMMX generator statements

- **Fixed:** Indented lines in module constants input now produce a line-numbered unsupported-statement diagnostic instead of being silently skipped.
- **Purpose:** Prevent users from treating partial WMMX output as complete when a Python block contains assignments the safe static reader does not process.
- **Affected files:** `src/wmmx-generator.js`, `tests/wmmx-generator.test.js`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `generateWmmxFragments`, `diagnostics`, indented Python statements.
- **Save safety impact:** No save parsing or writing changed; generated metadata still requires explicit review and import.
- **Tests:** Added regression covering a conditional block and top-level assignment; generator tests pass 4/4 and full `npm test` passes 66/66, including Chromium/Firefox/WebKit `file://` checks.
- **Known gaps:** The browser generator intentionally supports only a safe static subset of Python; imports and arbitrary Python control flow still require user handling and are reported.

## 2026-11-30 — Match upstream module text decoding

- **Fixed:** Module text files without a byte-order mark now use UTF-8 with replacement fallback, matching upstream `File.OpenText`; UTF-8/UTF-16 BOM detection and declared WMMX encodings remain supported.
- **Purpose:** A direct source comparison found CP1252 decoding changed invalid bytes in the supplied `strings.txt` relative to the original reader. Matching the source preserves its replacement characters and exposed text.
- **Affected files:** `src/module.js`, `tests/module.test.js`, `tests/native-save.test.js`, `tests/browser.test.js`, `docs/ARCHITECTURE.md`, `docs/SAVE_FORMAT.md`, `docs/FEATURE_PARITY.md`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `decodeModuleText`, `File.OpenText`, `strings.txt` entries 2967 and 2974.
- **Save safety impact:** Save binary strings remain Windows-1252; this change affects only module tables and follows the original text reader's UTF-8 behavior. The matching save still parses and round-trips byte-exactly.
- **Tests:** Upstream C# module output was compared against the web parser for 88 settings and 10,029 entries across 15 tables; every index, ID and exposed name matched. Added Big Diff malformed-byte regression coverage; `npm test` passes 65/65, including Chromium/Firefox/WebKit `file://` checks.
- **Known gaps:** Module table byte decoding is now source-aligned, including .NET replacement behavior; this does not validate Native save files or in-game loading.

## 2026-11-30 — Clarify real-mod and Native test coverage

- **Changed:** The current parity summary now calls out the supplied Big Diff fixture as real-mod coverage, not Native coverage; corrected the virtualized troop count to 1,079 and identifies its source module.
- **Purpose:** Keep the feature and stage tracker aligned with the actual supplied save/module evidence.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** Stage 06 UI evidence; supplied real-mod compatibility row; `big-diff-module/troops.txt`.
- **Save safety impact:** Documentation only; no save behavior changed.
- **Tests:** Re-ran `npm test`: 64/64 passed, including the 1,079-record Big Diff troop list flow and module directory tests that resolve only the 16 required files without enumerating the folder.
- **Known gaps:** Native save compatibility and in-game loading remain unverified.

## 2026-11-30 — Cross-check Big Diff save with upstream core

- **Added:** Independent byte-exact parse/serialize evidence from the original WarBender C# `Game.Load`/`Game.Save` core for the supplied Big Diff save and matching module tables.
- **Purpose:** Compare the web implementation against the original reader/writer as a separate implementation-level check.
- **Affected files:** `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, `CHANGELOG.md`; temporary harness files remained under `/tmp` and are not shipped.
- **Relevant symbols:** upstream `Game.Load`, `Game.Save`, `SavedGame.ReadFrom`, `SavedGame.WriteTo`; fixture `sg00-big-diff-module.sav`.
- **Save safety impact:** No application code or save behavior changed. The 10,434,111-byte input and C# output were byte-identical. The temporary .NET 10 harness used CP1252 for original Windows encoding semantics, adapted the dynamic assembly API, and bypassed the runtime-specific generated-code hash guard.
- **Tests:** Temporary harness parsed game version 1174 and serialized 10,434,111 bytes with exact equality. Web suite most recently passed 64/64.
- **Known gaps:** This is not an in-game load test. Native and additional mod saves, plus actual Warband verification, remain outstanding.

## 2026-11-30 — Test untrusted save and module text rendering

- **Added:** Browser regression tests feed markup and an event-handler attribute in save-header strings, a selected module folder name, and a troop name read from the module's `troops.txt`; they assert the values remain visible literal text without creating elements or executing script.
- **Purpose:** Cover the explicit rule that names and text read from user files are untrusted display data.
- **Affected files:** `tests/browser.test.js`, `CHANGELOG.md`.
- **Relevant symbols:** `BinaryWriter`, `#save-file`, `window.showDirectoryPicker`, `readModuleFiles`, `itemName`, virtualized row `data-text` bindings.
- **Save safety impact:** No parser or writer behavior changed; this test verifies safe presentation of loaded header text.
- **Tests:** `npm test` passes 64/64, including Chromium `file://` coverage for save-header injection, untrusted module folder names, and an untrusted troop name in the Big Diff module browser flow.
- **Known gaps:** Other module table labels and diagnostics messages use text APIs but do not yet have separate injection fixtures.

## 2026-11-30 — Route primary UI copy through a text catalog

- **Added:** `src/i18n.js` now provides a keyed English text dictionary, locale fallback, placeholder substitution and static template text/attribute application. Toolbar/dialog labels, summary labels, built-in categories, status messages and selection counts use the catalog.
- **Purpose:** Provide the requested lightweight path for adding translations while keeping the first release English-only.
- **Affected files:** `src/i18n.js`, `src/app.js`, `index.template.html`, `tests/i18n.test.js`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `dictionaries`, `translate`, `applyTextDictionary`, `data-i18n`, `data-i18n-title`, `data-i18n-aria-label`, `data-i18n-placeholder`.
- **Save safety impact:** No save parsing, model editing or serialization behavior changed. Translation output uses `textContent` and `setAttribute`, not HTML injection.
- **Tests:** Added catalog key coverage and locale fallback/interpolation unit tests; `npm test` passes 64/64, including `file://`, untrusted text, and Big Diff browser flows. Targeted browser and i18n checks also pass after the final copy adjustment; standalone build succeeds.
- **Known gaps:** Only English is shipped and there is no locale selector yet. Save/module-provided strings and schema field names remain data identifiers rather than translated UI copy.

## 2026-11-30 — Validate bundled metadata against upstream WMMX XSD

- **Changed:** Added independent upstream-XSD validation evidence for `data/Native.wmmx` to the feature parity tracker.
- **Purpose:** Verify the shipped Native metadata against the actual XSD rather than relying only on the web parser's supported-subset checks.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `data/Native.wmmx`, upstream `Modules/wmmx.xsd`, `parseWmmx`.
- **Save safety impact:** No application code or save serialization changed.
- **Tests:** `data/Native.wmmx` was accepted by the upstream XML Schema validator and by `parseWmmx`; the existing Node suite already asserts its module name, group, slot-set and type counts.
- **Known gaps:** The browser parser intentionally validates the consumed WMMX subset and does not execute a general XSD validator for arbitrary third-party metadata.

## 2026-11-30 — Record upstream UI parity audit

- **Changed:** The feature tracker now pins the audited WarBender source commit and records the desktop UI components and workflows reviewed, including tree filtering, property windows, nested-record editors, settings and window lifecycle. It explicitly identifies the current real-save coverage as the supplied Big Diff save/module only.
- **Purpose:** Make Stage 08 evidence traceable to the source revision and distinguish tested workflow coverage from missing Native and additional mod fixtures.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** upstream `MainForm`, `ModelGetters`, `PropertyGridForm`, `RecordEditor`, `CollectionConverter`, `EntityReferenceEditor`, `Settings`.
- **Save safety impact:** No parser, editor, or serialization behavior changed.
- **Tests:** Source inspection at upstream commit `3d87c20db6b4be92ac478ee6e73f5e3adb7ed912`; no runtime tests required for this documentation-only audit.
- **Known gaps:** In-game load/save remains unverified; Native and another genuine mod save fixture are still needed for broader compatibility claims.

## 2026-11-30 — Add typed WMMX ItemModifier and color controls

- **Added:** WMMX `imod` slots now render a selector populated from upstream `ItemModifier`; WMMX `color` slots use the ARGB color picker and preserve their existing alpha byte.
- **Purpose:** Match the original metadata type mapping, where `imod` is a C# enum and `color` is `System.Drawing.Color`, instead of showing both as raw numeric slots.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `docs/SAVE_FORMAT.md`, `docs/FEATURE_PARITY.md`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `createEditorControl`, `gameEnums.ItemModifier`, `slot.type === "imod"`, `slot.type === "color"`, `argb-color`.
- **Save safety impact:** Both controls continue routing changes through `EditorSession`; the raw slot remains an Int64. The color picker updates RGB while preserving alpha.
- **Tests:** Targeted browser flow edits an `imod` slot to value 17 and a color slot to `0x123456`, exports, reparses, and verifies raw Int64 values; undo restores all edits. `npm test` passes 60/60, including Chromium/Firefox/WebKit `file://` checks and the matching Big Diff save/module browser flow.
- **Known gaps:** This adds controls for the built-in `imod` and `color` types; arbitrary `System.Drawing.Color` named-color presets are not mirrored in the HTML color picker.

## 2026-11-30 — Treat MapTrackFlags as a bit mask

- **Fixed:** `MapTrack.flags` now uses the flag schema descriptor, matching the upstream C# `[Flags]` annotation; combined battleground and spotted bits are editable together.
- **Purpose:** Preserve the distinction between ordinary enums and composable bit masks in the source-backed editor controls and validation.
- **Affected files:** `src/records.js`, `tests/editor.test.js`, `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `MapTrack.flags`, `gameEnums.MapTrackFlags`, `flagsValue`, `validateEnumAndFlagEdit`.
- **Save safety impact:** The field remains one UInt8 in the save format; only UI semantics and validation change. Unknown pre-existing bits remain preservable, while newly introduced undeclared bits are rejected.
- **Tests:** Regression test verifies value 48 (16 | 32) is accepted and adding an unknown bit is rejected. `npm run build` succeeds; full `npm test` passes 60/60, including cross-browser file://, WMMX metadata, and Big Diff round-trip/export flows.
- **Known gaps:** No additional module/game fixtures were used for this UI metadata correction.
## 2026-11-30 — Validate WMMX metadata against its schema rules

- **Fixed:** WMMX loading now enforces required module name/version attributes, unsigned version and slot/group selector bounds, identifier syntax, supported element/attribute sets, custom type/option validity, duplicate option names, array-versus-slot exclusivity, and the minimum group-range token count.
- **Purpose:** Reject malformed or silently ignored metadata before it can supply misleading slot labels, types or entity references.
- **Affected files:** `src/wmmx.js`, `tests/wmmx.test.js`, `tests/editor.test.js`, `tests/module.test.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `parseWmmx`, `assertAttributes`, `assertChildren`, `identifier`, `unsignedInt`, `wmmxInteger`, `parseSelectors`.
- **Save safety impact:** The parser and serializer for save bytes are unchanged. Invalid metadata is rejected before it can influence reference validation or editing controls; valid Native WMMX metadata still parses.
- **Tests:** Added malformed-root, bounds, identifier, unknown-element, slot-choice and selector tests; updated synthetic metadata to satisfy required XSD attributes. `npm run build` succeeds; full `npm test` passes 59/59, including bundled Native.wmmx, Unicode WMMX XML root name, Chromium/Firefox/WebKit file:// and Big Diff exact round-trip/export.
- **Known gaps:** The browser implements the consumed WMMX XSD subset directly rather than invoking a general XML Schema validator; `wmmx.xsd` is not bundled or interpreted at runtime.

## 2026-11-30 — Verify enum and flag constants against upstream

- **Changed:** Feature parity evidence now records an automated name/value comparison for every game enum and flag set carried by the browser app.
- **Purpose:** Verify source-backed controls and validation constants independently from save round-trip coverage.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** upstream `GameData/Enums.cs`; `gameEnums.AIBehavior`, `gameEnums.ItemModifier`, `gameEnums.MapTrackFlags`, `gameFlags.PartyFlags`, `gameFlags.TroopFlags`.
- **Save safety impact:** No runtime behavior or save serialization changed.
- **Tests:** Source comparison reports exact matches for all five sets: PartyFlags (17), AIBehavior (13), ItemModifier (43), TroopFlags (20), MapTrackFlags (2); zero mismatches. Existing full test suite result remains 58/58.
- **Known gaps:** Static constant parity does not prove that every module-specific WMMX slot type is present in the selected module metadata.

## 2026-11-30 — Verify schema field order against generated readers

- **Changed:** Stage 02 evidence now records a source-to-schema comparison across every generated upstream record reader.
- **Purpose:** Replace the earlier broad “field order compared” note with a concrete, countable audit result.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** upstream `CodeGeneration/GeneratedCode.cs` `ReadFields` methods; web `recordSchemas`, `savedGameSchema`, `saveHeaderSchema`.
- **Save safety impact:** No runtime or serialized data changes; this adds evidence about ordered field parity.
- **Tests:** One-off source audit extracted the serialized field names in declaration order for 23 upstream generated reader classes and compared them against the web schemas; all names and order matched, with no missing or extra records. The existing 58/58 suite remains the latest runtime test result.
- **Known gaps:** This static comparison does not replace loading additional game-version fixtures or validating output in Warband itself.

## 2026-11-30 — Preserve source module line and variable indexes

- **Fixed:** Module text line splitting now matches .NET `TextReader.ReadLine()` across CRLF, LF and CR files, without inventing a trailing phantom line. `variables.txt` preserves blank lines as indexed IDs, matching upstream `VariableDefinitions`.
- **Purpose:** Prevent global-variable indexes from shifting when a mod’s variables table contains blank lines, and make strict parsing behave like the reference reader.
- **Affected files:** `src/module.js`, `tests/module.test.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `splitTextLines`, `LineReader`, `parseModuleIni`, `parsers.variables`.
- **Save safety impact:** Correct module indexes are essential for global variable names and reference metadata; save bytes and serializer behavior are unchanged. Unexpectedly incomplete module tables now fail rather than relying on phantom lines.
- **Tests:** New tests cover blank variable rows, empty files, terminal newlines and all line ending forms. A 100,000-menu browser test fixture was corrected to include a real final blank separator; this caught and resolved a fixture-only timeout after the stricter line semantics. `npm run build` succeeds; `npm test` passes 58/58, including Chromium, Firefox and WebKit file:// runs and exact Big Diff save round-trip.
- **Known gaps:** No new module variant beyond the supplied Big Diff files was available for verification.

## 2026-11-30 — Reject non-boolean values in boolean edits

- **Fixed:** `validatePrimitiveEdit()` now accepts only JavaScript booleans for boolean fields; strings such as `"false"` are rejected instead of being truthiness-coerced to `true`.
- **Purpose:** Keep the EditorSession and extension edit API strict at the data-model boundary, even when callers bypass checkbox controls.
- **Affected files:** `src/validation.js`, `tests/editor.test.js`, generated `index.html`, `CHANGELOG.md`.
- **Relevant symbols:** `validatePrimitiveEdit`, `EditorSession.apply`, `EditorSession.applyBatch`.
- **Save safety impact:** Invalid boolean commands are rejected before model mutation; valid checkbox edits continue preserving raw boolean metadata through the existing command path.
- **Tests:** Regression test confirms applying the string `"false"` throws and leaves the model unchanged. `npm run build` succeeds; `npm test` passes 57/57, including Chromium, Firefox and WebKit `file://` flows, matching Big Diff round-trip, and edit/export verification.
- **Known gaps:** No change to the documented lack of actual in-game load/save verification in this environment.

## 2026-11-30 — Reconcile editing validation parity with upstream UI

- **Changed:** Feature parity and architecture docs now describe the validation boundary based on the upstream typed editors: primitive/schema checks, module-backed references and WMMX metadata are enforced; no undocumented gameplay rules are invented.
- **Purpose:** Resolve the Stage 07 “specialized domain validation” note using source evidence instead of implying an upstream validator exists.
- **Affected files:** `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`.
- **Relevant symbols:** upstream `FlagsEditor`, `EntityReferenceEditor`, `RecordEditor`; web `EditorSession`, `validatePrimitiveEdit`, `validateEntityReferences`, `validateWmmxSlots`.
- **Save safety impact:** Runtime code and serialized save behavior are unchanged. This documents that only source-backed and metadata-backed checks are applied.
- **Tests:** Source review of upstream `WarBender.UI/Design` confirms the referenced editors provide typed selection/editing but no additional domain-rule validator. Before this documentation-only update, `npm test` passed 57/57, including file:// browser runs on Chromium, Firefox and WebKit.
- **Known gaps:** Real in-game save load/save remains unverified because no Warband runtime is installed in this environment.

## 2026-11-30 — Decode module metadata using declared encodings

- **Fixed:** Module text files now use Windows-1252 with BOM detection for UTF-8 and UTF-16, while WMMX XML follows its BOM or XML encoding declaration and defaults to UTF-8.
- **Purpose:** Preserve non-ASCII module and slot names instead of decoding XML metadata as legacy Windows text.
- **Affected files:** `src/module.js`, `src/app.js`, `tests/module.test.js`, `docs/SAVE_FORMAT.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `decodeModuleText`, `readModuleFiles`, `readModuleMetadataFile`.
- **Save safety impact:** Save parsing and serialization are unchanged. Module metadata text is decoded strictly; invalid byte sequences fail visibly rather than becoming replacement characters.
- **Tests:** Unit coverage passes for UTF-8 WMMX with Unicode, a `windows-1252` XML declaration, legacy Windows-1252 table bytes and a UTF-8 BOM table. Chromium integration loads a UTF-8 WMMX file containing a Unicode slot name and verifies the name appears in the real Big Diff save inspector. `npm run build` succeeds and the full `npm test` suite passes 57/57 across Chromium, Firefox and WebKit.
- **Known gaps:** UTF-32 XML BOM handling is not implemented; Warband module text and WMMX files observed in this project use supported encodings.

## 2026-11-30 — Avoid enumerating module directories

- **Changed:** Direct folder loading now looks up only the 16 required module table filenames and never enumerates directory entries. Optional WMMX metadata is selected explicitly with a single-file picker; manual table selection still accepts metadata with the tables.
- **Purpose:** Make module selection independent of total directory size and avoid even root-level listings when mods contain many files.
- **Affected files:** `src/module.js`, `src/app.js`, `index.template.html`, `tests/module.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `readModuleDirectory`, `readModuleMetadataFile`, `#module-metadata-file`, `selectModuleFiles`.
- **Save safety impact:** Save parsing and serialization are unchanged. The folder handle is used only to access required root tables; metadata remains optional and size-capped before reading.
- **Tests:** Unit and browser tests assert the directory `values()` iterator is never invoked. Browser flow selects `Native.wmmx` separately after loading the module. The full suite passed 56/56 across Chromium, Firefox and WebKit; after the final metadata-button state update, `npm run build` and both targeted metadata browser tests pass.
- **Known gaps:** Direct folder loading no longer auto-discovers mod WMMX files; users select the optional matching metadata file explicitly.

## 2026-11-30 — Create empty property windows

- **Added:** The Property Windows manager can open an empty inspector window; users can drag a record into it and continue editing through the regular schema and EditorSession controls.
- **Purpose:** Match the original New Window command, which opens a property grid before a record is selected.
- **Affected files:** `index.template.html`, `src/app.js`, `tests/browser.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `openEmptyInspectorWindow`, `openRecordWindow`, `addGroupedWindowRecord`, `renderInspectorWindowFields`.
- **Save safety impact:** Empty windows contain no game data until an existing record is explicitly dropped into them; edits continue through EditorSession.
- **Tests:** Browser test creates an empty window, verifies the empty prompt, drops a troop record into it and closes it. `npm run build` succeeds and `npm test` passes 55/55 across Chromium, Firefox and WebKit.
- **Known gaps:** This recreates empty property-grid behavior, not an unbound editable game object.

## 2026-11-30 — Navigate from property windows to the data list

- **Added:** Single and grouped property windows now offer a “Show in data list” action that selects the matching record, changes category as needed, clears list search, and scrolls it into view.
- **Purpose:** Port the original PropertyGrid “Show in Tree” navigation action to the browser workspace.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `showRecordInDataList`, `renderInspectorWindowFields`, `data-item-id`, `EditorSession` selection path.
- **Save safety impact:** Navigation only updates UI selection and view state; game data and save bytes are unchanged.
- **Tests:** Chromium Big Diff integration verifies the grouped-window action selects the requested faction in the main data list. `npm run build` succeeds and `npm test` passes 55/55 across Chromium, Firefox and WebKit.
- **Known gaps:** Original Windows registry and Shell-based module discovery remains replaced by explicit browser folder/file selection.

## 2026-11-30 — Edit common array entries across selected records

- **Added:** Grouped inspector windows now expose common primitive values inside equally sized arrays as shared controls, paging entries in windows of 16. Each edit is still one validated `EditorSession` batch command with shared Undo/Redo.
- **Purpose:** Match the original PropertyGrid collection-item editing workflow when multiple records are selected, without rendering large collections at once.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `renderSharedPropertyFields`, `renderSharedFields`, `sharedArrayPageOffsets`, `EditorSession.applyBatch`.
- **Save safety impact:** Array values continue through schema-aware primitive validation and the normal command history; the feature changes no parser or serializer behavior. Slot arrays remain per-record so per-entity WMMX type metadata is respected.
- **Tests:** Chromium integration edits the first faction relation value in two selected records, verifies both, advances the shared array pager to index 16, and confirms Undo restores the edit; Big Diff export/round-trip flow passes. The targeted browser test passes, `npm run build` succeeds, and the full `npm test` suite passes 55/55 across Chromium, Firefox and WebKit.
- **Known gaps:** Shared-array controls require matching lengths; unequal arrays and WMMX slot arrays remain available in each record's inspector.

## 2026-11-30 — Cap aggregate save collection allocations

- **Added:** Schema reads now enforce a shared 2,000,000-entry budget across nested and sibling collections, with a context override for callers handling separately validated fixtures.
- **Purpose:** Prevent many individually plausible collection lengths from multiplying into unreasonable allocations and browser memory use.
- **Affected files:** `src/schema.js`, `tests/schema.test.js`, `docs/SAVE_FORMAT.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `DEFAULT_MAX_TOTAL_COLLECTION_ENTRIES`, `readValue`, `context.collectionEntriesRead`, `context.maxTotalCollectionEntries`.
- **Save safety impact:** Malformed or unusually large saves exceeding the cumulative budget are rejected before collection bodies are allocated; the supplied Big Diff fixture remains under the default and retains byte-exact round-trip behavior.
- **Tests:** Schema unit test verifies rejection across nested collections and acceptance at the configured limit. Big Diff parse/round-trip, controlled edit/reopen, optional-record, and malformed-file tests pass (12/12 targeted tests). `npm run build` succeeds and the full `npm test` suite passes 55/55, including Chromium, Firefox, and WebKit file:// coverage.
- **Known gaps:** The limit is a conservative default and may need explicit adjustment for a legitimate unusually large save; the parser still uses in-memory buffers.

## 2026-11-30 — Connect extension categories and exporters to the UI

- **Added:** Registered schema-backed extension categories now appear in the data navigation, while registered exporters appear in the Tools dialog and download text, bytes or JSON-compatible output. The built-in troop-summary extension demonstrates its category and JSON exporter alongside the existing tool and panel.
- **Purpose:** Make the feature registry's promised category and export APIs usable through the browser UI, with dynamic registration and deactivation reflected in the reactive interface.
- **Affected files:** `src/extensions.js`, `src/app.js`, `src/example-extension.js`, `index.template.html`, `tests/extensions.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `ExtensionRegistry.registerCategory`, `ExtensionRegistry.registerExporter`, `registry:changed`, `syncExtensionCategories`, `refreshExtensionRegistrations`, `runExporter`, `readOnly`, `troop-analysis`, `troop-summary-json`.
- **Save safety impact:** Extension categories display existing game paths; any field edit still resolves through the schema and `EditorSession`. Extension queries and exporters receive read-only views; exporter downloads never touch the source save.
- **Tests:** Registry tests cover category path safety, reserved IDs, registration/deactivation events, exporter registration and frozen worker-model Proxy behavior. Chromium integration verifies the new category browses the real troop table and downloads a 1,079-record JSON export. `npm run build` succeeds; `npm test` passes 54/54 across Chromium, Firefox and WebKit.
- **Known gaps:** Extensions remain trusted code that must be explicitly included in the build; no external script discovery or sandboxed plugin runtime is provided.

## 2026-11-30 — Report ignored WMMX generator statements

- **Fixed:** Static WMMX constant generation now reports unsupported top-level Python statements, including import lines it does not resolve, rather than silently ignoring them. Generator status and diagnostics now count unsupported lines and distinguish statement warnings from named assignments.
- **Purpose:** Make incomplete generated metadata visible while preserving the browser-only guarantee that module Python code is never executed.
- **Affected files:** `src/wmmx-generator.js`, `src/app.js`, `tests/wmmx-generator.test.js`, `tests/browser.test.js`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `generateWmmxFragments`, `parseIntegerExpression`, `wmmx-generator-warnings`.
- **Save safety impact:** No save parser or serializer changes; generator warnings affect only metadata preparation and never execute input code.
- **Tests:** Unit tests cover unresolved imports, unsupported expressions and unknown aliases; browser test expects the updated unsupported-line count. `npm run build` succeeds; `npm test` passes 53/53 across Chromium, Firefox and WebKit.
- **Known gaps:** The generator still intentionally supports only static top-level integer expressions; imported constants, functions and conditionals need manual resolution.

## 2026-11-30 — Avoid enumerating full module folders in fallback browsers

- **Changed:** Browsers with File System Access API keep the direct module-folder flow; browsers without it now open a multiple-file picker for the compiled text tables instead of a recursive `webkitdirectory` picker. Removed the directory input from the standalone HTML.
- **Purpose:** Avoid enumerating every texture, audio, backup and other asset when a mod folder contains gigabytes of files; only the module definitions and optional metadata should be selected and read.
- **Affected files:** `src/app.js`, `index.template.html`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `selectModule` delegated action, `#module-files-manual`, `readModuleDirectory`, `selectModuleFiles`.
- **Save safety impact:** Save parsing and serialization are unchanged. Module loader still validates selected filenames and enforces the aggregate 64 MiB cap before reading file bytes.
- **Tests:** Chromium browser flow with `showDirectoryPicker` disabled loads the matching module by selecting only `REQUIRED_MODULE_FILES`; direct folder-handle test verifies only those filenames are requested and nested assets are never opened. Targeted Big Diff browser flow passes with the multiple-file picker; `npm run build` succeeds and `npm test` passes 53/53, including Chromium, Firefox and WebKit `file://` coverage.
- **Known gaps:** Browsers lacking both File System Access API and a working multiple-file picker require a supported browser; this fallback does not request whole-directory access.

## 2026-11-30 — Edit standalone scalar game data

- **Fixed:** Schema-generated property rendering now handles a selected game-data item whose value is itself a scalar, so global variables are editable instead of appearing as an empty inspector.
- **Purpose:** Bring the Global Variables category in line with the upstream PropertyGrid and make the existing `BigInt` editor available for saved 64-bit globals.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `renderRecordFields`, `renderPropertyNode`, `global_variables`, `EditorSession.apply`.
- **Save safety impact:** The text control passes its decimal string through `EditorSession` validation and command history; serialization retains `BigInt` precision and does not coerce values through `Number`.
- **Tests:** Targeted Chromium test on `sg00-big-diff-module.sav` passes: edits global variable 0 to `9007199254740993`, verifies Undo/Redo and Reset, exports the save, and asserts the reparsed value is exactly `9007199254740993n` with byte-exact round-trip.
- **Known gaps:** The test fixture confirms global-variable edit behavior for its first slot; Native and additional mod save fixtures are still needed for broader game-side coverage.

## 2026-11-30 — Yield during large entity-reference searches

- **Changed:** Searchable entity references now scan module entities in 1,500-entry chunks and yield between chunks; each control cancels stale searches when the query changes. Suggestion rendering remains capped at 50 options and reports searching/no-match status.
- **Purpose:** Keep the browser responsive when a custom module defines very large entity collections while still allowing matches late in the list.
- **Affected files:** `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `updateReferenceSuggestions`, `referenceSearchGeneration`, `.entity-reference-results`.
- **Save safety impact:** Search-only change; selected indices still pass through EditorSession validation and command history.
- **Tests:** `npm run build` succeeded; `npm test` passed 53/53. A Chromium test loads 100,000 synthetic menu definitions, finds the final ID, asserts no more than 50 options render, verifies timer callbacks run during the scan, and confirms a newer query cancels the prior scan without stale results.
- **Known gaps:** A substring query with few/no matches may scan the complete entity collection across multiple event-loop turns; the UI remains responsive while it completes.

## 2026-11-30 — Refresh list labels for edited records

- **Changed:** List rows derive their visible name from the current model value when a record becomes dirty, and refresh back to the model's original label when Undo clears the last edit. Blank user names fall back to module IDs or a category/index label.
- **Purpose:** Keep the virtualized list projection consistent with EditorSession edits while retaining stable row IDs and only recomputing labels for changed records.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `itemName`, `updateEditorControls`, Lime CSR `itemRows` store projection.
- **Save safety impact:** Display-only change; edits continue through existing EditorSession commands and serialization.
- **Tests:** `npm run build` succeeded; targeted Chromium optional-record test asserts the label changes on create and returns to `Empty` on Undo. The final `npm test` run passed 53/53.
- **Known gaps:** Label refresh uses the record's current display name/ID; record ordering is unchanged until the user reselects a sort mode.

## 2026-11-30 — Edit optional Party and MapEvent presence

- **Added:** Party and MapEvent inspectors show a presence action. Creating a record builds defaults from its declared schema, including fixed nested arrays; emptying it drops only the record body. Both transitions are command-history operations.
- **Purpose:** Match upstream `OptionalEntityRecord.IsPresent` and `OptionalRecord.IsPresent` editing instead of leaving empty records permanently read-only.
- **Affected files:** `src/editor.js`, `src/schema.js`, `src/app.js`, `styles/main.css`, `tests/native-save.test.js`, `tests/browser.test.js`, `docs/ARCHITECTURE.md`, `docs/SAVE_FORMAT.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `EditorSession.setOptionalRecordPresent`, `defaultRecordValue`, `defaultSchemaValue`, `validateSchemaValue`, `appendOptionalRecordPresenceControl`.
- **Save safety impact:** Candidate records must serialize against the optional-record schema before model mutation; save export replays the full optional-record edit through EditorSession and revalidates references. Undo/Redo restore exact original presence and fields.
- **Tests:** `npm run build` succeeded; `npm test` passed 52/52. The browser test creates an empty Big Diff map event, edits its text, and undoes the text and presence. Native-save coverage creates both a map event and a party, replays edits to a fresh parse, verifies byte-exact output round-trip, and rejects a malformed record atomically.
- **Known gaps:** Newly created records use type-safe zero/empty defaults; game-specific semantic values such as a meaningful party ID or event text must be entered by the user. Actual in-game loading is still unverified.

## 2026-11-30 — Share nested record field edits across selections

- **Changed:** Grouped inspector shared fields now recurse through schema record definitions and expose matching primitive, enum, reference and flag leaves under labels such as `attributes.strength`. Large arrays and slot collections are not expanded into shared controls.
- **Purpose:** Extend the upstream multi-object PropertyGrid workflow to common nested record properties while retaining per-path validation and history.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `sharedRecordType`, `renderSharedPropertyFields`, `editorSession.schemaAt`, `EditorSession.applyBatch`.
- **Save safety impact:** Each leaf edit remains an atomic validated batch command with field-level dirty tracking and one-step Undo/Redo; array and slot data paths are unchanged.
- **Tests:** `npm run build` succeeded; targeted Big Diff Chromium test passed, editing `attributes.strength` for two troops together and undoing both. The final `npm test` run passed 50/50, including Chromium, Firefox, WebKit, and byte-exact Big Diff serialization tests.
- **Known gaps:** Arrays and slot collections remain separately editable in each record; collection resizing is not implemented.

## 2026-11-30 — Verify grouped entity-reference editing

- **Changed:** Extended the matching Big Diff browser scenario to search/select a shared `menu_id` across two selected parties and verify one Undo restores both original references.
- **Purpose:** Exercise the new picker through the grouped property grid and atomic batch history, not only the single-record WMMX slot editor.
- **Affected files:** `tests/browser.test.js`, `CHANGELOG.md`.
- **Relevant symbols:** `renderSharedPropertyFields`, `createEntityReferenceControl`, `EditorSession.applyBatch`.
- **Save safety impact:** Test-only; verifies references are changed as one EditorSession batch and individually restored by Undo.
- **Tests:** `npm run build` succeeded; `npm test` passed 50/50. Targeted and full Big Diff Chromium runs both passed with the grouped reference edit and Undo.
- **Known gaps:** Compound property types remain individually editable in each grouped record rather than through one shared compound editor.

## 2026-11-30 — Align core parity statuses with executed tests

- **Changed:** Marked primitive/string/bool, collection/schema, optional-record, entity-mapping, and complete save-section coverage as tested where existing unit, boundary, real-save, and byte-round-trip tests provide direct evidence.
- **Purpose:** Keep the parity ledger aligned with current tests rather than leaving implemented and exercised binary behavior marked only as inspected.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `BinaryReader`, `BinaryWriter`, `savedGameSchema`, `allRecordSchemas`, `parseSavedGame`, `verifySaveRoundTrip`.
- **Save safety impact:** Documentation-only; no runtime behavior changed.
- **Tests:** Reviewed the corresponding `tests/binary.test.js`, `tests/schema.test.js`, `tests/save.test.js`, and `tests/native-save.test.js` coverage; the immediately preceding full `npm test` passed 50/50.
- **Known gaps:** Real Warband load/save remains unverified; feature parity and specialized editing work remain in progress.

## 2026-11-30 — Add searchable bounded entity reference controls

- **Changed:** Replaced module-sized `<select>` option lists for schema and WMMX entity references with a search input that creates at most 50 safe text suggestions at a time. Unknown references remain visible and unchanged until a user chooses a replacement; selected values still pass through `EditorSession` and its Undo/Redo history.
- **Purpose:** Keep reference editing responsive for large custom modules and provide practical name/ID/index search.
- **Affected files:** `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `entityReferenceEntries`, `createEntityReferenceControl`, `updateReferenceSuggestions`, `EditorSession.apply`.
- **Save safety impact:** No parser or serializer changes; edits remain validated editor commands, unknown source values are preserved absent explicit selection, and Undo restores the prior reference.
- **Tests:** `npm run build` succeeded; `npm test` passed 50/50. The Chromium WMMX test verifies bounded suggestions, performs a reference edit, and confirms Undo restores the original value; the full suite includes `file://` tests in Chromium, Firefox and WebKit and the Big Diff round-trip/edit/export checks.
- **Known gaps:** Search results cap at 50; users can refine the query to locate later entries. Hierarchical grouping from the desktop picker is not implemented.

## 2026-11-30 — Port the faction color editor

- **Added:** Faction `color` fields use the browser color input. RGB changes are encoded back into the original signed 32-bit ARGB value while retaining its alpha byte; grouped color edits compute a separate resulting value for each selected record.
- **Purpose:** Replace the upstream WinForms Color property editor with a browser-native control.
- **Affected files:** `src/records.js`, `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, generated `index.html`.
- **Relevant symbols:** `Faction.color`, `editor: "argb-color"`, `createEditorControl`, `EditorSession.applyBatch`.
- **Save safety impact:** The underlying `int32` field remains unchanged in the binary schema; alpha is preserved per edited record and edits remain validated, undoable EditorSession commands.
- **Tests:** `npm run build` succeeded; `npm test` passed 50/50 across Chromium, Firefox and WebKit. The Big Diff Chromium browser test changes a faction color and undoes it; the rest of the suite confirms exact save parse/export behavior.
- **Known gaps:** The control edits RGB only; alpha remains preserved from the original rather than directly editable.

## 2026-11-30 — Apply shared multi-record field edits atomically

- **Added:** Grouped inspector windows now display common scalar, enum, reference, and flag fields once; differing values appear as mixed controls. Applying a value validates every selected path first and records one batch history command, so one Undo/Redo affects the full selection atomically.
- **Purpose:** Match the upstream PropertyGrid's shared-property editing for selected records while keeping all edits on the validated EditorSession path.
- **Affected files:** `src/editor.js`, `src/app.js`, `tests/editor.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `EditorSession.applyBatch`, `renderSharedPropertyFields`, `editorTypeSignature`, `fieldValuesEqual`, `groupedRecordTitle`.
- **Save safety impact:** Batch validation completes before any value changes; duplicate/unavailable paths and any invalid target reject the whole batch. Undo/Redo snapshots retain each field's original serializer metadata.
- **Tests:** `npm run build` succeeded; `npm test` passed 50/50 across Chromium, Firefox and WebKit. Editor unit tests cover all-or-nothing validation plus one-command Undo/Redo. The Big Diff browser test edits mixed party flags and morale across two records, verifies shared Undo, then exports/reopens the save and checks both serialized morale values.
- **Known gaps:** Shared editors cover scalar values, enums, entity references and flags; compound record/array structures remain separate per record.

## 2026-11-30 — Group multi-selected records in one property window

- **Added:** Ctrl/Cmd-click selection in virtualized record lists, an Open selected action, grouped editable inspector windows, record removal from a group, and drag/drop of another list record into an open group. All field edits still use the shared EditorSession, validation and Undo/Redo history.
- **Purpose:** Port upstream `PropertyGridForm`'s multi-object window and child-record add/remove workflow to the browser UI.
- **Affected files:** `src/app.js`, `index.template.html`, `styles/main.css`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `selectedRecordIds`, `openSelectedRecordsWindow`, `openRecordWindow`, `renderInspectorWindowFields`, `addGroupedWindowRecord`, `removeGroupedWindowRecord`, `EditorSession`.
- **Save safety impact:** Grouping changes only UI projections. Each record control edits its own explicit path through EditorSession; no direct model writes were added.
- **Tests:** `npm run build` succeeded; `npm test` passed 49/49. The Big Diff browser flow covers Ctrl selection, grouped edit, shared Undo, dropping a third record into the window and removing a record.
- **Known gaps:** Unlike the upstream WinForms PropertyGrid, common fields across records are not merged into a single mixed-value editor. Drag/drop adds records represented in the currently loaded category list.

## 2026-11-30 — Tighten upstream UI parity tracking

- **Changed:** Compared `MainForm`, `ModelGetters`, `PropertyGridForm`, and the design-time editors with current browser behavior. The tracker now explicitly records that the upstream PropertyGrid can inspect multiple selected records together and add/remove child records by drag/drop, while the web UI has only pinned single-record tabs and single-record inspector windows. Browser-only substitutes for command-line save paths and Windows registry/shell module inference are also described as explicit user selection.
- **Purpose:** Keep platform substitutions and incomplete parity visible instead of implying that separate single-record windows fully replace shared multi-selection editing.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `MainForm.ShowPropertyGrid`, `ModelGetters.GetChildren`, `PropertyGridForm.Objects`, `PropertyGridForm.listView_ModelDropped`, `PropertyGridForm.listView_ModelCanDrop`.
- **Save safety impact:** Documentation-only; no save parsing or serialization behavior changed.
- **Tests:** Source review against the upstream UI code; no runtime behavior changed.
- **Known gaps:** Shared multi-record editing and child-record drag/drop into a property window remain unimplemented; broad UI parity review is still in progress.

## 2026-11-30 — Read module folders by required root handles

- **Changed:** When available, the File System Access API now resolves the 16 required module filenames directly and inspects only immediate directory entries for `.wmmx`; it does not enumerate nested assets. Existing `webkitdirectory` and manual-file selection remain as browser fallbacks. Added a browser integration test that exercises the direct-handle path and asserts nested directories are not opened.
- **Purpose:** Avoid enumerating huge mod asset trees when loading only the small text definitions needed to interpret a save.
- **Affected files:** `src/module.js`, `src/app.js`, `tests/module.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `readModuleDirectory`, `REQUIRED_MODULE_FILES`, `selectModuleFiles`, `readModuleFiles`, `showDirectoryPicker`.
- **Save safety impact:** Save decoding and serialization are unchanged. Module parsing still reads selected text only after checking the 64 MiB aggregate cap; no nested module assets are read.
- **Tests:** `npm run build` succeeded; `npm test` passed 49/49. The browser suite exercised the direct-handle flow with a mock File System Access API on `file://`, verified only the 16 expected filenames are requested, verified nested directory files are not opened, and passed the normal directory-input fallback on Chromium, Firefox and WebKit.
- **Known gaps at that revision:** Browsers without `showDirectoryPicker()` could enumerate directory entries through `webkitdirectory`; superseded by “Avoid enumerating full module folders in fallback browsers” above.

## 2026-11-30 — Release parsed module source text

- **Changed:** Removed the retained `moduleTexts` map after module indexing. Applying the Native metadata fallback now attaches the parsed metadata to the existing module entity indexes rather than reparsing all table text.
- **Purpose:** Avoid keeping a second copy of module table strings in memory for the lifetime of the save-editing session.
- **Affected files:** `src/app.js`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`.
- **Relevant symbols:** `readModuleFiles`, `useNativeMetadata`, `activeModule.metadata`, `activeMetadataText`.
- **Save safety impact:** Module indexes are unchanged; metadata fallback runs through the same WMMX parser, and save values/serialization are unaffected.
- **Tests:** `npm run build` succeeded; `npm test` passed 48/48, including the browser test that applies Native metadata after loading a module without WMMX.
- **Known gaps:** Module file decoding and table parsing still happen before the source strings are released; very large valid table sets can use temporary memory up to the 64 MiB cap.

## 2026-11-30 — Move save open and export into a bundled Worker

- **Changed:** Save body parsing, byte-exact reserialization/comparison, complete model validation, edit replay, and export serialization now run in `src/save-worker.js`. The build emits it as an inline Blob-worker source inside standalone `index.html`; open transfers original save bytes to the worker and returns them with the parsed model, while export sends a bounded snapshot plus `EditorSession.pendingEdits`. The app discards stale open results when a new save or module supersedes an in-flight parse and aborts export if its edit snapshot changes.
- **Purpose:** Keep the main thread responsive while decoding, round-tripping and validating large saves without requiring a server or remote worker script.
- **Affected files:** `src/save-worker.js`, `src/save-worker-client.js`, `src/editor.js`, `src/app.js`, `scripts/build.mjs`, `tests/editor.test.js`, `tests/browser.test.js`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `processSaveInWorker`, `exportSaveInWorker`, `EditorSession.pendingEdits`, `parseLoadedSave`, `presentParsedSave`, `showSaveParseError`, `saveSelectionGeneration`, `inlineWorkerPlugin`.
- **Save safety impact:** Worker uses the same parser, EditorSession validation, serializer and round-trip verifier; export reapplies an editor-approved edit snapshot to a fresh parse of original bytes and leaves the live model untouched. Original files are still never modified.
- **Tests:** `npm run build` succeeded; `npm test` passed 48/48 across Chromium, Firefox and WebKit via `file://`. Big Diff primitive edit/export and WMMX bool-slot export both reopen and round-trip exactly; the UI timer-delay assertion passed. Module folder selection tests confirm only required root tables and optional metadata are read, before enforcing the aggregate 64 MiB cap.
- **Known gaps:** Worker startup or browser worker failures prevent body loading/export; export makes a synchronous snapshot copy bounded by the 128 MiB cap.

## 2026-11-30 — Preflight save-file size

- **Added:** `validateSaveFileSize` rejects a selected save above 128 MiB before `readSaveFile` requests its bytes; invalid size values are also rejected. The existing 10.4 MB fixture remains well below the limit.
- **Purpose:** Prevent unusually large save files from allocating an unchecked whole-file `ArrayBuffer` in the tab.
- **Affected files:** `src/save.js`, `src/app.js`, `tests/save.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `MAX_SAVE_FILE_BYTES`, `validateSaveFileSize`, `readSaveFile`.
- **Save safety impact:** A rejected save is not read and the current session remains intact; normal accepted files still use the same parser and byte-exact checks.
- **Tests:** `npm run build` succeeded; final `npm test` passed 48/48, including all Chromium/Firefox/WebKit flows. A Playwright test created a tiny `File` with an oversized reported size, replaced `File.arrayBuffer()` with a throwing sentinel, and confirmed the UI rejects it before any read. Existing Big Diff parse/edit/export checks also passed.
- **Known gaps:** The save parser remains whole-buffer based. Files above 128 MiB require a future streaming/worker design and are currently unsupported.

## 2026-11-30 — Preserve the multiline game log editor

- **Changed:** `SavedGame.game_log` now renders as a resizable six-row textarea, matching the upstream WinForms multiline editor; ordinary string fields remain single-line inputs.
- **Purpose:** Keep large game logs legible and editable without flattening line breaks into a one-line control.
- **Affected files:** `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `createEditorControl`, `game_log`, `.property-input.multiline`.
- **Save safety impact:** Text edits still pass through the same EditorSession encoding and string validation; untouched raw string bytes remain preserved.
- **Tests:** `npm run build`, `npm test` (46/46), and `npm run test:browser` (7/7) passed. Playwright confirms the game-log textarea appears and verifies that a newline-containing edit can be undone to the exact original value.
- **Known gaps:** No dedicated multiline editor exists for other string properties; upstream marks only `game_log` with its custom editor.

## 2026-11-30 — Bundle Native WMMX fallback

- **Added:** Bundled the upstream 56 KiB `Native.wmmx`; when selected module files contain no metadata, the user may explicitly apply Native slot metadata after confirming a mismatch warning. Modules that provide their own WMMX keep that metadata and do not expose the fallback action.
- **Purpose:** Preserve WarBender's Native-metadata fallback behavior without a Python/.NET runtime or a separate metadata download.
- **Affected files:** `data/Native.wmmx`, `scripts/build.mjs`, `src/app.js`, `src/module.js`, `index.template.html`, `tests/module.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `Native.wmmx`, `inlineDataPlugin`, `parseModule`, `useNativeMetadata`, `#use-native-metadata`.
- **Save safety impact:** Applying metadata changes slot labels/types and validation only; serialized save values remain on the same Int64 schema. The action requires confirmation and warns that Native definitions may be inaccurate for other mods.
- **Tests:** `npm run build` succeeded; final `npm test` passed 46/46 and `npm run test:browser` passed 7/7. Unit tests parsed the actual upstream Native WMMX (25 troop groups, 19 slot sets, 35 custom types); Playwright confirmed the warned fallback action can be applied through `file://` with no page errors.
- **Known gaps:** The desktop's automatic neighboring `<module-name>.wmmx` lookup is replaced by reading a WMMX from the selected module root; fallback is user-triggered.

## 2026-11-30 — Bound module-folder file reads

- **Changed:** `selectModuleFiles` filters directory selections to required root tables and optional root `.wmmx` metadata, skips nested backups/assets, rejects duplicate targets, and checks the aggregate 64 MiB limit before any file bytes are read.
- **Purpose:** Keep large mod folders from loading textures/audio or duplicate nested tables into browser memory; reject pathological table sets before decoding/allocation.
- **Affected files:** `src/module.js`, `src/app.js`, `tests/module.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, generated `index.html`.
- **Relevant symbols:** `REQUIRED_MODULE_FILES`, `MAX_MODULE_TEXT_BYTES`, `selectModuleFiles`, `readModuleFiles`.
- **Save safety impact:** Save parsing/serialization is unchanged. Module input is read-only; irrelevant selected folder files are never opened, and oversized relevant text is rejected before reading.
- **Tests:** `npm run build` succeeded; `npm test` passed 44/44 and `npm run test:browser` passed 6/6. Unit coverage verifies root-only filtering, unrelated multi-gigabyte asset skipping, duplicate detection, and the pre-read size cap; browser tests reconfirm standalone module/save flows in Chromium, Firefox and WebKit.
- **Known gaps:** Browser directory chooser still enumerates file metadata in its `FileList` as required by browser APIs, but only accepted module files have their byte content read. Windows/macOS memory behavior remains unverified. Also corrected `SAVE_FORMAT.md` to name the current Big Diff fixture and its exact size; the removed 3,791,634-byte save is identified as historical.

## 2026-11-30 — Include extension rules in validation report

- **Changed:** Opening the Validation report now runs registered extension validators and shows their warning or blocking result next to model findings. The report displays an explicit checking state while asynchronous rules run, and renders all extension-provided text with `textContent`.
- **Purpose:** Make the existing pre-export extension checks inspectable before export, while keeping errors blocking and warnings visible.
- **Affected files:** `src/app.js`, `tests/extensions.test.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `renderValidationReport`, `ExtensionRegistry.runValidators`, `#validation-dialog`.
- **Save safety impact:** The report is read-only. Extension errors remain blocking during export; warnings do not modify or normalize save data.
- **Tests:** `npm run build` succeeded; `npm test` passed 43/43 and `npm run test:browser` passed 6/6. Playwright verifies the combined model/extension summary; unit coverage confirms warning and blocking-result mapping.
- **Known gaps:** Validators are registered only by trusted application code; asynchronous validator timeout isolation is not implemented.

## 2026-11-30 — User-facing validation report

- **Added:** A Validation toolbar dialog summarizes issue, baseline-warning and new-blocking counts and lists each model issue with severity, schema path and readable message using text-only DOM construction.
- **Purpose:** Let users inspect the reason behind validation status and distinguish preserved problems in the opened save from errors that must be repaired before export.
- **Affected files:** `index.template.html`, `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `#validation-dialog`, `renderValidationReport`, `EditorSession.validationWarnings`, `EditorSession.validateChanges`.
- **Save safety impact:** Read-only view; it does not edit the model or alter serialization. Issue text is assigned with `textContent`.
- **Tests:** `npm run build` succeeded; `npm test` passed 42/42. Playwright opens the report for the supplied Big Diff save and verifies a known dangling-party warning path is visible.
- **Known gaps:** Validation report does not execute third-party scripts; only validators registered by trusted application code are included.

## 2026-11-30 — Surface and clear baseline WMMX slot issues

- **Added:** Full model validation now reports existing WMMX enum values and entity-reference slots that do not resolve. Repairing a WMMX slot through `EditorSession` updates just that slot's cached issue, so its baseline warning clears immediately. Validation issue paths use dot-separated array indexes to align with editor command paths. `getSlotAt` checks large slot arrays without allocating a map for every slot.
- **Purpose:** Make malformed metadata-backed slot values visible while preserving them until the user chooses a safe repair.
- **Affected files:** `src/validation.js`, `src/editor.js`, `src/wmmx.js`, `tests/editor.test.js`, `tests/wmmx.test.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, generated `index.html`.
- **Relevant symbols:** `getWmmxSlotInfo`, `validateWmmxSlotValue`, `validateWmmxSlotEdit`, `validateWmmxSlots`, `getSlotAt`, `validateGameModel`, `EditorSession.#refreshValidationPath`.
- **Save safety impact:** Existing invalid values are baseline warnings and are preserved; new invalid edits remain rejected. Export performs a fresh full scan before serialization.
- **Tests:** `npm run build` succeeded; `npm test` passed 42/42. Editor tests verify baseline enum/reference warnings and their removal after repair; Playwright confirms WMMX slot editing continues to work with the new validation pass.
- **Known gaps:** Unknown WMMX flag bits remain preserved and are not separately surfaced as warnings, matching the existing flag policy.

## 2026-11-30 — Validate typed WMMX slot edits in EditorSession

- **Added:** The central editor now validates module-defined WMMX enum values, rejects newly introduced unknown flag bits while preserving unknown baseline bits, and checks edited entity-reference slots against module/save entities. Party reference controls list the save's party records rather than module party definitions.
- **Purpose:** Ensure typed metadata controls and extension/API edits cannot bypass value constraints by calling `EditorSession.apply` directly.
- **Affected files:** `src/editor.js`, `src/app.js`, `tests/editor.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `EditorSession.#validateWmmxEdit`, `parseWmmx().getSlotsFor`, `createEditorControl`, `wmmxEntityCollections`.
- **Save safety impact:** New invalid typed slot edits are rejected before a command is recorded; existing unknown flag bits are preserved. Serializer and raw slot bytes remain unchanged for untouched values.
- **Tests:** `npm run build` succeeded; `npm test` passed 41/41. Editor tests cover a valid and invalid custom enum value, adding unknown flag bits against an unknown baseline bit, an out-of-range troop reference, and save-party indexing for WMMX party references.
- **Known gaps:** Existing invalid WMMX references are preserved as baseline data and are not yet surfaced in the general validation warning list.

## 2026-11-30 — Reuse model validation results

- **Changed:** Pass the parsed save's initial model validation into `EditorSession` instead of validating the full model a second time. Typed-reference and save-magic edits update only the corresponding cached issue; other primitive edits reuse the immutable model result. Export explicitly requests a fresh full validation.
- **Purpose:** Avoid duplicate full-model traversals during save open and field updates, especially for large party, troop, inventory and slot collections.
- **Affected files:** `src/app.js`, `src/editor.js`, `tests/editor.test.js`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`.
- **Relevant symbols:** `EditorSession` constructor, `validate`, `validationWarnings`, `validateChanges`, `apply`, `undo`, `redo`, `resetField`, `resetSession`.
- **Save safety impact:** Baseline warnings and new blocking issues retain their existing semantics. Reference edits replace the issue for that schema path; export still runs a fresh full model check and exact round-trip verification.
- **Tests:** `npm run build` succeeded; `npm test` passed 40/40. Editor and real-save tests verify reference issue updates, baseline warning removal/restoration, cache reuse, and edit/export round-trip.
- **Known gaps:** WMMX slot values are constrained on EditorSession edits; existing invalid WMMX references are still not surfaced as baseline validation warnings.

## 2026-11-30 — Save schema version-gate boundary coverage

- **Added:** Regression coverage reads and writes the actual `Party` fields `marshall`, `extra_map_icon_id`, and `_2` at and around their source-defined game-version boundaries.
- **Purpose:** Verify that conditional field presence does not shift serialized offsets at legacy/current version cutoffs.
- **Affected files:** `tests/schema.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `recordSchemas.Party`, `active`, `readRecord`, `writeRecord`.
- **Save safety impact:** Runtime serializer is unchanged; tests guard its field gating behavior.
- **Tests:** `npm test` passed 40/40; tests cover below/at/inside/above cutoffs for 900–999, 1020+, 1137+ and 1162+.
- **Known gaps:** This boundary test is focused on three conditional Party fields; it is not a full corpus of saves from every game version.

## 2026-11-30 — Undo/Redo shortcut discoverability

- **Changed:** Undo and Redo toolbar buttons show their Ctrl/Cmd shortcut hints; the parity tracker lists search, undo and redo keyboard commands together.
- **Purpose:** Make the already implemented keyboard workflow discoverable and verify both history directions from an independent property window.
- **Affected files:** `index.template.html`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `#undo-action`, `#redo-action`, document `keydown` handler, `applyHistory`.
- **Save safety impact:** No save data or serializer behavior changed.
- **Tests:** `npm run build` succeeded; `npm test` passed 39/39. The browser case invokes Ctrl+Z and Ctrl+Y after a field-level Revert.
- **Known gaps:** Shortcut labels use the cross-platform Ctrl/Cmd convention; platform-specific native browser behavior is not tested on macOS.

## 2026-11-30 — Per-field Revert action

- **Added:** Dirty editable properties now show a Revert action that restores that field to the value captured before its first edit. The action is recorded in EditorSession history, so it can itself be undone and redone.
- **Purpose:** Make restoration of an individual original value discoverable without resetting every edited field in the session.
- **Affected files:** `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `README.md`, generated `index.html`.
- **Relevant symbols:** `EditorSession.resetField`, `renderPropertyNode`, `resetField` delegated action.
- **Save safety impact:** No serializer behavior changed; restore goes through the existing editor command history and later export checks.
- **Tests:** `npm run build` succeeded; `npm test` passed 39/39. Browser test edits a field in a detached property window, reverts it, verifies the clean value, then undoes both commands.
- **Known gaps:** Revert is available for editable primitive properties; read-only/composite values are not independently resettable.

## 2026-11-30 — Independent property windows

- **Added:** Selected game records can open in separate resizable property windows. A window manager can focus and close individual windows, close all, cascade, or tile them horizontally/vertically. All controls share the same EditorSession, validation and undo/redo stack.
- **Purpose:** Support inspecting and editing multiple records at once in the browser while keeping edits inside the established command history.
- **Affected files:** `src/app.js`, `index.template.html`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `openInspectorWindow`, `refreshInspectorWindows`, `closeInspectorWindow`, `closeInspectorWindows`, `arrangeInspectorWindows`, `renderWindowManager`.
- **Save safety impact:** No serialization behavior changed. New-window edits remain EditorSession commands and the test exercises undo propagation across windows.
- **Tests:** `npm run build` succeeded; `npm test` passed 39/39, including two open windows, edit/undo synchronization, window management, individual close and close all.
- **Known gaps:** OS-level window behavior and game-side save loading have not been validated; the property windows remain inside the browser tab.

## 2026-11-30 — Stage 09 opt-in extension registry

- **Added:** Explicit `ExtensionRegistry` with read-only game and module views, bounded search/entity queries, editor-mediated changes, tool/panel/category/validator/exporter registration, application events, and activation/deactivation cleanup. Added the built-in `troop-summary` extension with a Tools dialog panel and runnable tool. Extension validators now participate in export checks.
- **Purpose:** Let trusted app-defined features extend M&B Warband Save Editor without modifying the binary, schema, save, or editor engines and without executing downloaded JavaScript.
- **Affected files:** `src/extensions.js`, `src/example-extension.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/extensions.test.js`, `tests/browser.test.js`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `ExtensionRegistry`, `readOnly`, `register`, `activate`, `deactivate`, `executeTool`, `runValidators`, `mountPanels`, `troop-summary`.
- **Save safety impact:** Extensions cannot mutate queried models; changes must pass through `EditorSession.apply`. Export runs registered extension validators before serialization and the normal byte-exact output round trip.
- **Tests:** `npm test` passed 25/25; Playwright confirms the trusted example panel/tool render and run alongside the save edit/export flow.
- **Known gaps:** Extension manifests are app-code registrations only; there is no external extension loader or marketplace by design. Broader parity, exact originating mod compatibility, and in-game load remain incomplete.

## 2026-11-30 — Stage 05/07 validated editing and full-save fixtures

- **Added:** `EditorSession` command history with scalar schema edits, field reset, undo/redo, dirty path tracking and subscriber events; editor checks for save/module record counts and entity references; encoding-aware string checks; schema-driven nested property groups, reference selectors and 100-item paged array/slot controls; validated new-file download; dirty-session discard/reset prompts. The browser UI now hides the header summary when parsed data is active and exposes status state inside the Lime mount.
- **Purpose:** Complete a safe edit/export path for data that successfully parses and round-trips, and verify the whole flow with the supplied Native tables and save fixture while keeping mod identity claims conservative.
- **Affected files:** `src/editor.js`, `src/validation.js`, `src/binary.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/editor.test.js`, `tests/native-save.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `EditorSession`, `validatePrimitiveEdit`, `validateGameModel`, `validateEntityReferences`, `serializeSavedGame`, `verifySaveRoundTrip`, `renderPropertyNode`, `exportSave`, `applyHistory`, `resetChanges`.
- **Save safety impact:** The supplied save fully parses to EOF and round-trips byte-for-byte with the Native candidate tables; a controlled `header.player_level` edit changes only its recorded field bytes and reopens correctly. The user clarified the save did not originate from Native, so this does not prove semantic mod compatibility. Original files remain untouched; export is a verified download.
- **Tests:** `npm test` passed 24/24; Playwright `file://` coverage opened the app, selected a module folder and save, edited a troop level, exercised undo/redo/reset, exported a copy and reopened it for byte-exact verification.
- **Known gaps:** Need the exact mod folder for semantic compatibility; Warband game-side loading not performed. Some domain-specific validators, expanded feature registry, WMMX metadata, and complete original UI parity remain.

## 2026-11-30 — Stage 03/06 module-to-browser data flow

- **Added:** Module folder selection through the browser directory input with a multiple-file fallback; schema-ready module entity indexes; complete save parse and round-trip check when a module is selected; category navigation, keyed reactive record lists, computed search, read-only property inspection, drag/drop save opening, a reusable Lime partial with slot, and desktop styling/themes. The save parser runs once per open and supplies the parsed model to the list projection.
- **Purpose:** Connect the module reader and save engine to the Lime CSR UI while keeping the canonical game model outside the reactive Store.
- **Affected files:** `src/module.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/module.test.js`, `tests/browser.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `parseModule`, `REQUIRED_MODULE_FILES`, `parseLoadedSave`, `categoryEntries`, `visibleRows`, `selectCategory`, `selectItem`, Lime `<for data-live>`, `empty-state` partial.
- **Save safety impact:** Files are read in browser memory. Full parsing requires the selected matching module and a successful byte-for-byte round-trip. Editing/export remain disabled; the original file is never written.
- **Tests:** `npm test` passed 18/18; standalone build succeeded; Playwright opened `index.html` via `file://`, verified the category list, partial/slot content, module folder chooser, sample header, and dropped a save header into the app.
- **Known gaps:** No real module fixture has yet validated module parsing or the full save parser against the supplied body. WMMX, editing/history/validation, export, performance on real saves, and in-game verification remain incomplete.

## 2026-11-30 — Stage 04 save schema expansion

- **Added:** Declarative record schemas for the upstream generated `SavedGame` graph, with optional records, references, version gates, dependent collection lengths and raw-preserving primitive values. Added full-root synthetic serialization, parsing and byte-comparison coverage; corrected the test fixture to mark optional party records present and initialize a valid save header.
- **Purpose:** Move from header-only handling to a source-derived save model while retaining a safe testable path for round-trip validation.
- **Affected files:** `src/records.js`, `src/schema.js`, `src/save.js`, `tests/save.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `savedGameSchema`, `allRecordSchemas`, `readValue`, `writeValue`, `parseSavedGame`, `serializeSavedGame`, `verifySaveRoundTrip`.
- **Save safety impact:** The schema can round-trip a synthetic minimal game model. The supplied save has not been passed through the full body parser because its matching module definitions are unavailable; UI export remains disabled.
- **Tests:** `npm test` passed 17/17; `npm run build` succeeded. Playwright `file://` test remains passing.
- **Known gaps:** Real-save/module round-trip, WMMX metadata, export/edit workflow, and Warband game loading are still unverified.

## 2026-11-30 — Stage 01 foundation and Stage 02 binary engine

- **Added:** Node project setup with Lime CSR JS pinned to 0.6.4, esbuild standalone HTML build pipeline, Playwright browser check, and initial three-panel UI shell. Added `BinaryReader`, `BinaryWriter`, `BitFieldReader`, `BitFieldWriter`, byte comparator, bounds/length checks, 64-bit BigInt methods, raw bool/float bits, preservable string fields, text codecs, the DOM-independent descriptor schema engine, and a `GameHeader` parser/serializer. Added both MIT notices inside the single-file build, README and ignored build dependencies.
- **Purpose:** Establish the client-only project structure, offline packaging direction, and reusable byte primitives before implementing save schemas.
- **Affected files:** `.gitignore`, `README.md`, `package.json`, `package-lock.json`, `LICENSE`, `LIME-LICENCE.md`, `src/binary.js`, `src/schema.js`, `src/save.js`, `src/app.js`, `styles/main.css`, `index.template.html`, `scripts/build.mjs`, `tests/binary.test.js`, `tests/schema.test.js`, `tests/save.test.js`, `tests/browser.test.js`, generated `index.html`.
- **Relevant symbols:** `BinaryReader`, `BinaryWriter`, `BitFieldReader`, `BitFieldWriter`, `BinaryFormatError`, `compareBytes`, `float32Bits`, `readRecord`, `writeRecord`, `parseSaveHeader`, `writeSaveHeader`, `createStore`, `mount`.
- **Save safety impact:** The current save feature parses and reserializes only the header for validation. The UI labels this accurately, leaves export disabled, and does not modify the selected file. The generated HTML includes the WarBender and Lime CSR license text and copyright notices.
- **Tests:** `npm run build` succeeded; core, schema, sample-header, module text and browser tests pass (16/16 at the Stage 03 checkpoint). Playwright Chromium opened the standalone app via `file://`, selected `sg00.sav`, displayed parsed header values, and exposed both MIT notices. Browser checks uncovered and fixed a `String.replace` `$&` interpolation issue and an unsupported negated `data-show` path.
- **Known gaps:** The schema engine is not populated with all Warband records; the sample body has not been parsed or round-tripped. Module parsing, editing, history, full-save export and real-game verification are not implemented.

## 2026-11-30 — Stage 03 module text reader started

- **Added:** Source-derived `module.ini` and compiled text definition readers for the module tables used by WarBender, with required-file detection, entry-count limits, line-aware errors, and ordered entity IDs/names.
- **Purpose:** Start resolving module-local definitions without baking Native names or IDs into application code.
- **Affected files:** `src/module.js`, `tests/module.test.js`, `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, `docs/SAVE_FORMAT.md`, `CHANGELOG.md`.
- **Relevant symbols:** `REQUIRED_MODULE_FILES`, `ModuleFormatError`, `parseModuleIni`, `parseModuleFile`, `parseModule`.
- **Save safety impact:** Module data is read-only and no save serialization behavior changed. No real mod metadata or save references have yet been validated.
- **Tests:** Full `npm test` passed 16/16, including synthetic module ini/faction parsing and malformed/missing-file cases.
- **Known gaps:** WMMX XML, groups/slots/enums metadata and actual Native/custom module folders have not been tested; full save parsing is still absent.

## 2026-11-30 — Stage 00 source analysis started

- **Added:** Initial feature parity inventory, architecture notes and save-format findings.
- **Purpose:** Record the actual WarBender save, UI and module behavior before implementation.
- **Affected files:** `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, `docs/SAVE_FORMAT.md`, `CHANGELOG.md`.
- **Relevant symbols:** `Game.Load`, `Game.Save`, `SavedGame`, `RecordTypes`, `Module`, `ModuleMetadata`, `MainForm.OpenAsync`, `MainForm.SaveAsync`, Lime CSR `createStore`, `mount`, `defineModule`.
- **Save safety impact:** Documentation only; no save bytes changed and no parser/serializer exists yet. `sg00.sav` was inspected read-only; its size is 3,791,634 bytes and initial header fields indicate version 1174.
- **Tests:** No implementation tests run in this documentation-only work item. Node v20.20.2 and Chromium are available; Playwright CLI resolves via npx.
- **Known gaps:** Exact collection termination and generated root field order still need tracing; sample file has not yet passed an independent round-trip; no actual Warband game verification.
## 2026-11-30 — Optional WMMX metadata reader

- **Added:** DOM-independent `parseWmmx()` for the WarBender WMMX namespace; enum/flags declarations, primitive and entity types, group ranges, `$group` expansion, ordered slot overrides and optional `.wmmx` selection during module-folder loading. Slot names/types appear in property labels when metadata matches the selected entity. XML DTDs/custom entities and malformed or duplicate slot/group definitions are rejected.
- **Purpose:** Consume module-provided slot metadata in the browser without executing Python 2 constants, using `eval`, or adding runtime dependencies.
- **Affected files:** `src/wmmx.js`, `src/module.js`, `src/app.js`, `tests/wmmx.test.js`, `docs/ARCHITECTURE.md`, `docs/SAVE_FORMAT.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `parseWmmx`, `getSlotsFor`, `REQUIRED_MODULE_FILES`, `parseModule`, `renderProperties`, `renderPropertyNode`.
- **Save safety impact:** WMMX only adds labels/type annotations to module metadata; it does not alter parsed save bytes or slot values. Metadata is treated as untrusted XML. The upstream Native metadata file parsed successfully (32 groups, 19 slot sets, 35 custom types); this does not change the supplied save's non-Native origin or establish semantic mod compatibility.
- **Tests:** `npm run build` succeeded; at this checkpoint `npm test` passed 27/27, including browser `file://` tests and synthetic WMMX handling. A direct parse of upstream `Native.wmmx` succeeded. Subsequent loader integration tests are recorded below.
- **Known gaps:** Runtime parser performs focused structural checks, not complete XSD validation. WMMX typed slot values are displayed with annotations; editing controls remain governed by the save schema and are not yet dynamically specialized from WMMX enum/reference metadata. Metadata generation is manual; `py2wmmx.py` is not run.

## 2026-11-30 — Module fallback and history keyboard controls

- **Added/changed:** The manual multi-file module picker now accepts `.wmmx`; Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y invoke EditorSession history when focus is outside text/form controls. Added module-loader integration coverage for optional WMMX metadata.
- **Purpose:** Keep metadata usable in browsers without folder selection and expose common editing shortcuts without intercepting active form input.
- **Affected files:** `index.template.html`, `src/app.js`, `tests/module.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `module-files-manual`, `parseModule`, `keydown`, `applyHistory`.
- **Save safety impact:** Shortcuts still route through command history; they do not mutate serialized data outside EditorSession. File inputs remain read-only sources.
- **Tests:** `npm run build` succeeded; `npm test` passed 28/28, including the module loader’s optional-WMMX integration and browser `file://` workflows. Upstream `Native.wmmx` was reparsed after the group matching memory optimization (32 groups, 19 slot sets, 35 types).
- **Known gaps:** Full keyboard navigation parity and OS-level module discovery are not implemented. WMMX `$group` selectors remain compact inclusive ranges, avoiding per-ID expansion allocations during metadata matching.

## 2026-11-30 — WMMX typed slot editor controls

- **Added:** WMMX boolean slots render checkboxes; custom enum slots render option lists; entity-reference slots render selectors backed by the selected module’s entity indexes. Changes continue through `EditorSession`, preserving undo/redo, dirty tracking, validation and export checks. Added Playwright coverage using synthetic WMMX metadata and the supplied save.
- **Purpose:** Make common metadata-typed slot values safely editable while preserving their raw Int64 save representation.
- **Affected files:** `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `currentMetadataSlots`, `renderPropertyNode`, `createEditorControl`, `EditorSession.apply`, `applyHistory`.
- **Save safety impact:** WMMX slot values remain serialized with the original Int64 schema. Typed checkbox/select values are converted to integer strings then validated by EditorSession. The synthetic browser test verifies undo restores the original value.
- **Tests:** `npm run build` succeeded; `npm test` passed 29/29. Playwright `file://` opened supplied `sg00.sav`, loaded all Native text tables plus synthetic WMMX metadata through the fallback picker, edited a bool slot and undid it, and confirmed enum/reference/flags controls appear.
- **Known gaps:** WMMX color and `imod` still use numeric text controls; specialized semantic validation remains incomplete.

## 2026-11-30 — Resizable three-panel workspace

- **Added:** Pointer-drag and keyboard-accessible panel separators; left and right panel widths are clamped and stored locally. The centered record list retains a minimum width. Added a Playwright check for keyboard resizing, accessible width state and local persistence.
- **Purpose:** Meet desktop workspace resizing needs while remaining usable without a mouse and without a backend.
- **Affected files:** `index.template.html`, `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `.resize-handle`, `data-resize-panel`, `panelWidths`, `applyPanelWidths`.
- **Save safety impact:** Panel settings contain only pixel widths in localStorage; no save or module contents are stored.
- **Tests:** `npm run build` succeeded; `npm test` passed 29/29, including Playwright Chromium checks that resize the category panel with the keyboard and verify the new width is persisted in browser-local storage.
- **Known gaps:** Panel widths are browser-local preferences; the original multi-window MDI layout is not replicated.

## 2026-11-30 — Browser settings dialog

- **Added:** Settings dialog for system/light/dark appearance and resetting left/right panel widths. Preferences use localStorage only; system theme follows `prefers-color-scheme` changes. Theme quick-toggle remains available in the toolbar.
- **Purpose:** Replace the original Windows-only Options dialog with browser-appropriate preferences and expose the resizable workspace controls.
- **Affected files:** `index.template.html`, `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `openSettings`, `applyTheme`, `panelWidths`, `applyPanelWidths`, `#settings-dialog`.
- **Save safety impact:** Settings store only appearance and pane widths locally, never save or module data.
- **Tests:** `npm run build` succeeded; `npm test` passed 29/29, including Playwright coverage for settings theme selection and panel width reset.
- **Known gaps:** This does not reproduce Windows-only install paths or platform registry settings.

## 2026-11-30 — Virtualized keyed record list

- **Added:** Lime CSR now renders only a viewport-sized window plus overscan from the searchable `visibleRows` projection. Spacer elements preserve scroll height; row position and result-set size are exposed for assistive technology. Search, category changes and viewport resizing recalculate the window.
- **Purpose:** Bound rendered DOM nodes for large troop, party and item lists while retaining keyed reactive updates.
- **Affected files:** `index.template.html`, `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `visibleRows`, `windowRows`, `listStart`, `listCount`, `updateListWindow`, `.list-spacer`.
- **Save safety impact:** Presentation-only; no model or serialized save changes.
- **Tests:** `npm run build` succeeded; `npm test` passed 29/29. Playwright verified the 1,072-record Native candidate troop list renders fewer than 100 rows and existing select/edit/export flows continue to pass.
- **Known gaps:** Filtering still scans the category projection synchronously; exceptionally large module lists may benefit from a worker-backed index.

- **Offline verification:** The standalone `file://` browser test now records outbound requests and asserts that no HTTP(S) resource is requested. Build and suite passed 29/29 after adding settings, virtual list, and network assertion coverage.

## 2026-11-30 — Unsaved changes close warning

- **Added:** `beforeunload` prevents accidental tab/window close only while `EditorSession` has dirty fields. Playwright dispatches the event after an edit and asserts cancellation.
- **Purpose:** Cover the browser equivalent of the original unsaved-change close prompt.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `EditorSession.isDirty`, `beforeunload`.
- **Save safety impact:** No save changes; prevents loss of unsaved in-memory edits.
- **Tests:** `npm run build` succeeded; `npm test` passed 29/29, including the Playwright unsaved-change guard assertion.
- **Known gaps:** Browser controls the wording of the close confirmation; custom text is not available.

## 2026-11-30 — Feature parity status audit

- **Changed:** Corrected parity statuses to distinguish implemented browser replacements from source-only investigation. Save As is now marked tested based on download/reopen round-trip coverage; unresolved Windows discovery, multi-window and About/diagnostics work are explicitly marked in progress. Game-side verification remains unverified because no Warband executable is available.
- **Purpose:** Keep the tracker evidence-based and avoid implying parity from source review alone.
- **Affected files:** `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `parseModule`, `exportSave`, `visibleRows`, `windowRows`, `EditorSession`, `ExtensionRegistry`.
- **Save safety impact:** Documentation only; no save bytes changed.
- **Tests:** Static review of feature references and integration points; most recent `npm run build` succeeded and `npm test` passed 29/29.
- **Known gaps:** Semantic verification still requires the exact mod tables, and actual in-game load/save requires a Warband runtime.

## 2026-11-30 — Malformed real-save safety cases

- **Added:** Fixture-backed tests now reject a one-byte-truncated full save, unexpected trailing bytes, and a collection length overwritten with `0x7fffffff` at the actual `global_variables` field offset.
- **Purpose:** Exercise parser boundary and resource limits against a structurally real save instead of synthetic headers alone.
- **Affected files:** `tests/native-save.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `parseSavedGame`, `BinaryReader.ensure`, `collectionLength`, `global_variables`.
- **Save safety impact:** Read-only hostile input coverage; no save is modified, and editing/export remains gated on a valid exact round-trip.
- **Tests:** Focused `node --test tests/native-save.test.js` passed 3/3; `npm run build` succeeded and the full suite passed 30/30, including all Playwright `file://` cases.
- **Known gaps:** The fixture is not from Native; these cases validate binary structure/bounds, not semantic mod identity.

## 2026-11-30 — WMMX group and party-template matching parity

- **Added:** Group ranges can include previously declared groups without expanding IDs. Slot metadata for party records also matches the referenced party template index and module definition ID, following upstream `SlotsDefinitions.For()` semantics.
- **Purpose:** Correct metadata selection for custom group compositions and party-specific slots.
- **Affected files:** `src/wmmx.js`, `src/app.js`, `tests/wmmx.test.js`, `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, `CHANGELOG.md`.
- **Relevant symbols:** `parseWmmx`, `selectorMatches`, `getSlotsFor`, `renderProperties`, `party_template_id`, `SlotsDefinitions.For`.
- **Save safety impact:** Metadata selection only affects slot annotations/edit controls; underlying slot data remains Int64 and changes still pass through EditorSession.
- **Tests:** Synthetic tests cover prior-group composition and party template selectors; direct parse of upstream Native.wmmx still reports 32 groups, 19 slot sets and 35 types. `npm run build` succeeded and `npm test` passed 30/30.
- **Known gaps:** Full XSD validation is not implemented; actual non-Native metadata has not been supplied.

## 2026-11-30 — About and copyright panel

- **Added:** Local About dialog showing the app version, purpose, privacy behavior and WarBender/Lime CSR copyright notices; existing Licenses section remains the full-text source.
- **Purpose:** Port the original About experience and make bundled attribution visible in the web UI.
- **Affected files:** `index.template.html`, `src/app.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `#about-dialog`, `openAbout`, `closeAbout`.
- **Save safety impact:** Informational UI only; no file data changes.
- **Tests:** `npm run build` succeeded; `npm test` passed 30/30, including Playwright checks for About, attribution, settings, `file://` use and no network requests.
- **Known gaps:** Version text must be updated with package releases; license text itself remains in the Licenses disclosure.

## 2026-11-30 — Big Diff save candidate-module validation

- **Added:** Read the new `sg00-big-diff-module.sav` fixture, verified byte-exact structural round-trip under Native candidate tables, and added an explicit test that Native entity validation rejects its mismatched troop/item/scene/template counts and references. Updated README and parity evidence to state this is not semantic compatibility.
- **Purpose:** Establish a larger, differently named save fixture and prove the app blocks edits/exports against an incompatible candidate module even when the byte parser round-trips.
- **Affected files:** `tests/native-save.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `verifySaveRoundTrip`, `validateGameModel`, `validateEntityReferences`, `parseSavedGame`.
- **Save safety impact:** New test is read-only; Native validation errors remain a hard export gate.
- **Tests:** `npm run build` succeeded; `npm test` passed 31/31. The new large save fully consumes and byte-round-trips under Native candidate data, then fails the expected Native count/reference validation assertions.
- **Known gaps:** Matching Big Diff module files have not yet been provided; no claim of compatibility or in-game load is made.

## 2026-11-30 — Matching Big Diff module loaded; obsolete files removed

- **Added/changed:** Loaded the 16 required files from `big-diff-module/` and revalidated `sg00-big-diff-module.sav`: 10,434,111 bytes parse to EOF and round-trip exactly, with module record counts matching. Existing dynamic-party reference warnings are retained as baseline warnings; edits that introduce a new validation issue block export. Rebased browser and real-save tests on this fixture. Removed the authorized `Native.7z`, old `sg00.sav`, and 19 unneeded compiled text tables while retaining every parser-required module file.
- **Purpose:** Use the save’s actual module data, preserve user files needed for testing, and eliminate stale/native-only dependencies from the current verification workflow.
- **Affected files:** `src/app.js`, `src/editor.js`, `tests/browser.test.js`, `tests/editor.test.js`, `tests/native-save.test.js`, `tests/save.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `docs/SAVE_FORMAT.md`, `CHANGELOG.md`, `index.html`; removed unneeded user data files as listed above.
- **Relevant symbols:** `validateGameModel`, `EditorSession.validationWarnings`, `EditorSession.validateChanges`, `parseLoadedSave`, `exportSave`, `verifySaveRoundTrip`.
- **Save safety impact:** New module count mismatches keep the UI read-only. Existing out-of-range dynamic-party references are surfaced and preserved; only additional/new validation issues block export. The original save remains untouched; exports are separate verified downloads.
- **Tests:** `npm run build` succeeded; `npm test` passed 32/32. Playwright loads the matching module directory and save, edits player level, exercises undo/redo, exports a new copy and reparses it. Binary tests also verify field-only changes, malformed lengths and module reference warnings.
- **Known gaps:** Warband executable is unavailable for in-game load/save verification. Existing dynamic-party references remain warnings and need game-side interpretation.

## 2026-11-30 — Record list sorting

- **Added:** A list sort selector for save order, case-insensitive natural name order, and numeric record ID order; search remains computed before sorting and the virtual window is reset to the list start.
- **Purpose:** Complete the requested search/filter/sort workflow without storing duplicate game data in Lime Store.
- **Affected files:** `index.template.html`, `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`, generated `index.html`.
- **Relevant symbols:** `sortMode`, `visibleRows`, `windowRows`, `updateListWindow`, `#sort-mode`.
- **Save safety impact:** Display ordering only; edit paths remain based on the original record index and saved bytes are unchanged.
- **Tests:** `npm run build` succeeded; `npm test` passed 30/30. Playwright filters troops by “Borcha”, verifies name ordering, and continues through edit/export.
- **Known gaps:** Sorting applies to one selected category at a time; multi-category search is not provided.

## 2026-11-30 — Pinned multi-record inspector

- **Added:** Pin up to 12 records in switchable inspector tabs; close tabs independently and retain pinned records while changing categories. Edits remain routed through `EditorSession`.
- **Purpose:** Provide a browser-native equivalent for keeping several records available during inspection without opening detached windows.
- **Affected files:** `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `pinnedInspectorRows`, `renderInspectorTabs`, `showPinnedInspectorRecord`, `pinInspectorRecord`, `closeInspectorTab`, `refreshInspector`.
- **Save safety impact:** Presentation only; each field change continues through validation, history and dirty tracking.
- **Tests:** `npm run build` succeeded; `npm test` passed 32/32. Playwright pins two records, switches between them, closes one, then edits/undoes/redoes/exports the remaining record.
- **Known gaps:** Legacy independent property windows and simultaneous multi-record editing are not implemented; tabs show one selected record at a time.

## 2026-11-30 — Game Data root inspector

- **Added:** The Game Data category now exposes the root save record, including top-level values and expandable nested/collection fields, through the schema-driven inspector. Nested records and collections render their contents only when opened, retaining the expansion state across edits and paging.
- **Purpose:** Replace a category that previously reported one record but could not select or display it, and make root save fields accessible through the same controlled editor path.
- **Affected files:** `src/app.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, `docs/ARCHITECTURE.md`, generated `index.html`.
- **Relevant symbols:** `categoryEntries`, `itemName`, `getEntryPath`, `showProperties`, `renderPropertyNode`, `configurePropertyGroup`, `expandedPropertyGroups`.
- **Save safety impact:** Root field controls resolve to the existing saved-game schema and `EditorSession`; serialization still applies unchanged safety validation.
- **Tests:** `npm run build` succeeded; `npm test` passed 32/32, including 3/3 Playwright cases. Browser verification confirms the root `game_time` field renders, root `random_seed` edits and undoes, and closed collections stay below 100 rendered controls before checking normal troop editing and WMMX controls.
- **Known gaps:** Collections shown beneath root fields remain paged in the inspector; category lists remain the preferred way to browse records at scale.

## 2026-11-30 — In-app diagnostic log

- **Added:** A bounded, user-visible diagnostics dialog records module/save load outcomes, validation counts, EditorSession commands and verified exports. Users can copy, download or clear the log; entries omit game field values.
- **Purpose:** Make parse and validation evidence available without developer tools and simplify support for browser-only usage.
- **Affected files:** `index.template.html`, `src/app.js`, `styles/main.css`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `diagnostics`, `addDiagnostic`, `formatDiagnostics`, `renderDiagnostics`, `copyDiagnostics`, `downloadDiagnostics`.
- **Save safety impact:** Read-only metadata only; only filenames, byte sizes, event types, field paths and validation counts are recorded, never serialized save field values.
- **Tests:** `npm run build` succeeded; `npm test` passed 32/32. Playwright checks module/save entries and verifies player/troop names do not appear in the log.
- **Known gaps:** Clipboard access may be denied by a browser opened via `file://`; log download remains available as a fallback.

## 2026-11-30 — Selective module folder reads

- **Changed:** Clarified that module folder selection reads only required compiled text tables and optional `.wmmx` files; unrelated assets are skipped before any file bytes are read.
- **Purpose:** Avoid processing large textures, audio, archives or other assets in multi-gigabyte mod folders.
- **Affected files:** `src/app.js` (existing filter-before-read behavior), `index.template.html`, `README.md`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `readModuleFiles`, `REQUIRED_MODULE_FILES`, `#module-files`, `#module-files-manual`.
- **Save safety impact:** No save model or serialized bytes are affected; only required module definitions are loaded.
- **Tests:** `npm run build` succeeded; `npm test` passed 32/32. Browser test installs a guard that throws if an unrelated `unused-large.bin` file is read while selecting required tables plus WMMX.
- **Known gaps:** Browser directory pickers may enumerate filenames to provide file handles; file contents outside the allowlist are not read into memory.

## 2026-11-30 — Float32 edit range validation

- **Fixed:** Reject finite JavaScript numbers that overflow to Infinity when encoded as float32.
- **Purpose:** Prevent a superficially finite form value from creating an invalid serialized floating-point value.
- **Affected files:** `src/validation.js`, `tests/editor.test.js`, `CHANGELOG.md`.
- **Relevant symbols:** `validatePrimitiveEdit`, `Math.fround`.
- **Save safety impact:** Invalid float32 edits are rejected before they reach the game model or serializer.
- **Tests:** `npm run build` succeeded; `npm test` passed 32/32; editor test rejects `3.5e38`.
- **Known gaps:** No additional known limitation for this validation change.

## 2026-11-30 — WMMX generator safety boundary

- **Changed:** Documented that upstream `py2wmmx.py` evaluates the supplied Python module file and that M&B Warband Save Editor intentionally does not execute or translate arbitrary module source. `.wmmx` consumption remains supported; safe static generation remains unimplemented.
- **Purpose:** Keep the Python-free browser port safe and accurately report the remaining metadata workflow gap.
- **Affected files:** `docs/ARCHITECTURE.md`, `CHANGELOG.md`.
- **Relevant symbols:** `py2wmmx.py`, `src/wmmx.js`, WMMX metadata parser.
- **Save safety impact:** No save data or metadata behavior changed.
- **Tests:** Documentation-only change; previous `npm run build` and `npm test` passed 32/32.
- **Known gaps:** No generator from `module_constants.py` literal assignments to `.wmmx` fragments is available yet.

## 2026-11-30 — Warband enum and flag editors

- **Added:** Source-derived `AIBehavior`, `ItemModifier`, `MapTrackFlags`, `PartyFlags` and `TroopFlags` metadata now drives select and checkbox controls. Editor validation rejects undeclared enum values and newly introduced unknown flag bits while allowing existing unknown bits to be preserved.
- **Fixed:** Optional-record bookkeeping field `present` is no longer mistaken for an editable schema field when refreshing a selected record after an edit.
- **Purpose:** Make core enum/flag values editable with named controls while preserving legacy values that are not understood by this schema.
- **Affected files:** `src/enums.js`, `src/records.js`, `src/app.js`, `src/validation.js`, `tests/editor.test.js`, `tests/browser.test.js`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `gameEnums`, `gameFlags`, `enumValue`, `flagsValue`, `createEditorControl`, `validateEnumAndFlagEdit`, `renderProperties`.
- **Save safety impact:** Known values are constrained to their source enum; edits preserve pre-existing unknown bits, and the serializer retains the original raw flag value for untouched fields.
- **Tests:** `npm run build` succeeded; `npm test` passed 33/33. Browser test edits/undoes Party AI behavior, Troop flags and ItemModifier; unit tests reject unknown enum/new flag bits and retain baseline unknown flag bits.
- **Known gaps:** Full values are limited to enums and flags declared by upstream `Enums.cs`; mod-specific metadata continues to come from `.wmmx`.

## 2026-11-30 — Safe WMMX fragment generator

- **Added:** A browser WMMX tool reads module constants text and emits `<option>`/`<slot>` fragments for supported top-level integer literals, aliases and bounded arithmetic/bitwise expressions. It lists unsupported assignments and can download the output.
- **Purpose:** Replace the useful part of `py2wmmx.py` without requiring Python or executing mod-provided source code.
- **Affected files:** `src/wmmx-generator.js`, `src/app.js`, `index.template.html`, `styles/main.css`, `tests/wmmx-generator.test.js`, `tests/browser.test.js`, `README.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_PARITY.md`, generated `index.html`.
- **Relevant symbols:** `generateWmmxFragments`, `parseIntegerExpression`, `#wmmx-generator-dialog`, `generateWmmxFile`, `downloadWmmxFragments`.
- **Save safety impact:** Generator handles only selected text, never accesses or changes save data, and never executes Python; generated XML uses escaped names.
- **Tests:** `npm run build` succeeded; `npm test` passed 38/38. Unit and `file://` Playwright tests cover aliases, arithmetic, slot output, unsupported executable expressions and warnings.
- **Known gaps:** It intentionally supports a static integer-expression subset, not arbitrary Python, and emits fragments that the user must place in the correct WMMX section.

## 2026-11-30 — Three-engine file URL verification

- **Added:** Firefox and WebKit smoke tests now load the supplied matching module and save from the standalone `file://` build, inspect Game Data, and assert there are no page errors or HTTP(S) requests. Chromium tests use Playwright's installed browser by default instead of a machine-specific executable path.
- **Purpose:** Exercise browser security, file input and Lime CSR behavior across Chromium, Firefox and WebKit.
- **Affected files:** `tests/browser.test.js`, `README.md`, `docs/FEATURE_PARITY.md`, `CHANGELOG.md`.
- **Relevant symbols:** `chromiumLaunchOptions`, `firefox`, `webkit`, `pathToFileURL`.
- **Save safety impact:** Tests read local fixtures only; no save is modified or uploaded.
- **Tests:** `npm run build` succeeded; `npm test` passed 38/38, including Chromium/Firefox/WebKit browser tests.
- **Known gaps:** Runs are on Linux; Windows/macOS operating-system behavior and a Warband game-side load are not tested here.


## WP-04.3 — Nobility & Kingdom Management Actions

- Added profile-gated direct NPC hero edits for saved gold, attributes, and Native renown through the existing Game Action Planner and EditorSession.
- Added direct faction saved-name editing (`name` + `renamed`) with preview, atomic undo/redo, export/reparse coverage, and unchanged compiled faction identity.
- Expanded Character Management details with stored statistics, read-only skills/proficiencies, political candidates, and supported edit controls; connected selected nobles to existing relationship management.
- Added Kingdom Overview name management and explicit unavailable states for marshal assignment/removal and ruler replacement.
- Kept conditional troop name overrides, NPC personality/level/experience/health/skills/proficiencies, political transitions, marshal assignment, and ruler replacement disabled where write evidence is insufficient.
- Added WP-04.3 action, browser, source evidence, and political mechanics documentation and screenshots.
- Deferred detailed field rendering for grouped raw-data windows by one animation frame after shared controls mount, removing the reproduced Big Diff main-thread click timeout without increasing the test timeout or reducing test coverage.
# 2026-12-04 — Diplomacy Review, Kingdom Bulk Closure & Settlement Resolver (WP-04.5–WP-05.1)

- **Added:** Recorded the evidence-based diplomacy capability boundary and WP-04 bulk review; introduced a reusable settlement query layer for present kingdom-associated Native centers, owner/player-owned candidate listings, lookup, absent records and conflicts.
- **Purpose:** Keep diplomacy state and ownership semantics evidence-bound while providing shared settlement queries for property screens and later army/garrison work.
- **Affected files:** `src/game/resolvers/settlements.js`, `src/game/resolvers/index.js`, `tests/kingdom-resolver.test.js`, docs 70–72, `docs/v2/MASTER_PROGRESS.md`, capability/evidence records.
- **Safety impact:** Read-only resolver only. No war/peace/truce inference, ownership repair, fief transfer, or new write capability. Coverage excludes non-kingdom centers and party stacks; prosperity/siege remain unresolved.
- **Verification:** Pending focused resolver/action/composite validation and package closure regression.
- **Known gaps:** OE-02 diplomacy campaign pairs remain open; WP-05.1 remains IN_PROGRESS pending all-center coverage and subsequent UI/action packages. No `IN_GAME_VERIFIED` claim.


