# M&B Warband Save Editor feature parity

Status key: **İncelenmedi**, **İncelendi**, **Geliştiriliyor**, **Uygulandı**, **Test edildi**, **Doğrulandı**. “İncelendi” means source behavior was traced; it does not mean the web implementation exists.

Stage 00 source review began 2026-11-30 against `int19h/WarBender` at upstream commit `3d87c20db6b4be92ac478ee6e73f5e3adb7ed912` and `mhmtsnmzkanly/lime-csr-js`. It covered `Game`, binary serializers, records/generated serializers, module table readers and WMMX, plus `MainForm`, `ModelGetters`, `PropertyGridForm`, property editors, settings, command-line startup and window lifecycle. The user-provided `sg00-big-diff-module.sav` (10,434,111 bytes) parses and round-trips byte-exactly with its matching module. A separate user-provided Native `sg00.sav` (3,052,790 bytes, version 1174) now also parses and round-trips byte-exactly against the uploaded Native module tables and bundled `tests/fixtures/native_sav_and_module/Native.wmmx`; its controlled level edit reopens and changes only the corresponding bytes. Existing dangling references and slot-value warnings are retained as baseline findings. The game executable is unavailable, so actual in-game loading remains unverified.

As an independent cross-check, the upstream C# `Game.Load`/`Game.Save` core parsed both supplied saves with their matching module tables and produced byte-identical outputs (Big Diff: 10,434,111 bytes; Native: 3,052,790 bytes; both version 1174). The temporary .NET 10 harness lived outside the app and was not shipped; it used CP1252 to reproduce the original Windows encoding and adapted the dynamic-assembly API and generated-code hash guard for the test runtime. This confirms parser/writer agreement across the source implementation and the web port, but does not replace an actual Warband game load test.

## Original user-facing features

| Feature | Original behavior / web equivalent | Status |
|---|---|---|
| Open save | Open `.sav`, parse with selected module definitions; report parse/round-trip errors | Test edildi |
| Local save library | Welcome screen adds saves and their selected module files to IndexedDB; `?save=<id>` reopens a chosen entry after refresh; metadata is listed separately from binary assets | Test edildi |
| Original and Modified versions | Preserve original bytes and expose a separate Modified choice after verified export; original is never overwritten | Test edildi |
| Upload entry points | Save/module selection is on the welcome screen; editor header has a save/version selector and no new-save upload controls | Test edildi |
| Save size guard | Reject saves larger than 128 MiB before reading bytes and cap aggregate parsed collection entries at 2,000,000; memory-based parsing has no streaming fallback | Test edildi |
| Select/resolve module | Select module folder where File System Access API is available; it resolves only the 16 required root tables without enumerating the directory; an always-available multiple-file picker provides a fallback for browsers that block protected/system folders; optional `.wmmx` metadata can be selected separately; unrelated selected files are filtered before reading; text reads are capped at 64 MiB; if no metadata exists, user can explicitly apply the bundled Native fallback (removed) after a warning | Test edildi |
| Save As | Reapply validated `EditorSession.pendingEdits` to a fresh parse in the bundled Worker, serialize and reopen/verify output before download; preserve original input | Test edildi |
| Round-trip safety check | Re-serialize on open in a bundled Web Worker and compare byte stream; report mismatch offset and schema path | Test edildi |
| Hierarchical game data browser | Browse categories; virtualized keyed lists with accessible positions; root Game Data fields and nested records use schema-generated expandable sections | Test edildi |
| Resizable panels and themes | Keyboard/pointer resizers with locally persisted widths; light/dark preference | Test edildi |
| Search, sorting and keyboard shortcuts | Case-insensitive filter by name/ID and save-order/name/ID sorting; Ctrl/Cmd+, focuses search; Ctrl/Cmd+Z undoes; Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes | Test edildi |
| Property editing | Schema-generated scalar/reference/array controls, including scalar `global_variables` with exact 64-bit text editing; optional Party and MapEvent records can be created or emptied through EditorSession; entity references use asynchronous chunked searches capped at 50 visible matches instead of eager, unbounded option lists; upstream multiline `game_log` editor; faction and WMMX ARGB colors use a browser color control; WMMX `imod` slots use `ItemModifier` choices; Warband enums/flags and WMMX bool/enum/flags/entity-reference slots use typed controls and EditorSession validation; dirty fields have a command-history-backed Revert action | Test edildi |
| Pinned multi-record inspection | Pin up to 12 records as switchable inspector tabs; edits still pass through EditorSession | Test edildi |
| Multi-record property grid | Ctrl/Cmd-click selects multiple records; one grouped inspector window displays editable controls for each, supports showing a window record in the data list, dropping another list record into the window and removing records; shared primitive/enum/reference/flag fields and primitive leaves inside nested records and equally sized primitive arrays have mixed-value controls and atomic EditorSession batch history. Shared arrays are paged in 16-entry windows; slot collections remain per-record | Test edildi |
| Dirty tracking / discard guard | Track field paths, mark changed items, confirm before opening another save/module, and warn before closing the tab | Test edildi |
| Validation report | Show baseline warnings and newly introduced blocking issues with field paths and readable messages; full model validation runs in a bundled Worker; trusted extension rules are shown alongside findings | Test edildi |
| Options | Browser settings for system/light/dark appearance and workspace widths; upstream user settings are limited to window restore state, tree pane size and diagnostic console visibility | Test edildi |
| Multiple windows | Independent, resizable property windows including new empty windows that accept dragged records; manager focus/close, close all, cascade, horizontal/vertical tile | Test edildi |
| About / license | About dialog with version/copyright information; bundled license notices available in the status bar | Test edildi |
| Translation-ready interface text | English labels, dialog copy, status messages, and built-in category names use stable keys in a small text catalog; locale fallback and parameter substitution are available | Test edildi |
| Untrusted display text | Save header values, selected module directory names, and `troops.txt` names render as literal text under injection-shaped browser fixtures | Test edildi |
| Trace console | In-app bounded diagnostic log for module/save parsing, validation outcome, edits and exports; copy/download and clear actions | Test edildi |
| Launch with save path | Desktop accepts one command-line save path; browser equivalent is a user-selected save file or dropped `.sav`; arbitrary command-line paths are unavailable to a browser | Test edildi |
| Windows install discovery | Desktop infers module paths from Windows Registry and Shell links; browser replacement is explicit user selection of a module folder, with no install-path inference or automatic per-save association | Test edildi |

## Core and data behavior

| Capability | Source behavior to preserve | Status |
|---|---|---|
| Binary primitives | Little-endian integer/floating serializers; signed and unsigned; 64-bit values | Test edildi |
| Strings and bools | Int32-prefixed encoded byte strings; preserve raw bool byte | Test edildi |
| Enums, nullable values, references | Width-based enum serializer; `[Flags]` types use bit-mask controls and enum types use exact-value controls; nullable wrapper has no presence bit; entity index reference. All five enum/flag sets were compared by name/value and C# `[Flags]` semantics against upstream `Enums.cs` | Test edildi |
| Collections | Fixed length, length-prefixed, dynamically terminated and computed-length collections | Test edildi |
| Records and schema generation | Attribute-derived conditional/version fields, bitfields, generated ordered readers/writers | Test edildi |
| Optional records | Int32 presence prefix; absent records have no body; Party and MapEvent presence can be toggled, defaults are schema-created and structurally serialized before EditorSession accepts them | Test edildi |
| Slots and metadata | Raw Int64 bytes with module `.wmmx` bool/enum/flags/reference controls; absent metadata can explicitly fall back to bundled upstream Native metadata with a mismatch warning; invalid existing enum/reference slots are baseline warnings, and invalid new edits are blocked | Test edildi |
| Entity mapping | Factions, info pages, item kinds, parties, party templates, quests, scenes and troops | Test edildi |
| Save sections | Header, globals, triggers, quests, pages, scenes, factions, map tracks, templates, parties, map events, troops and items | Test edildi |
| Module text parsing | `module.ini` and required compiled text files; UTF-8/BOM/replacement behavior from upstream `File.OpenText`; folder selection and schema-ready indexes; `variables.txt` line indexes preserve blank lines and the StreamReader-compatible final-newline behavior | Test edildi |
| WMMX | Optional safe XML reader validates required root name/version, XSD identifier and integer bounds, known element/attribute choices, slot-array exclusivity, entity/group selectors, and prior-group range references; default and prefixed namespace forms are accepted; typed slots, enums, flags and party-template matching follow upstream order. Bundled Native metadata matches the upstream C# model semantics for all 35 custom types/289 options, 32 groups/all expanded indices, and 19 slot sets/487 explicit slots; it also validates against the upstream `wmmx.xsd` | Test edildi |
| WMMX generation | Browser tool statically resolves integer literals, aliases and arithmetic/bitwise expressions into enum/slot fragments; unsupported statements are reported and Python is never executed | Test edildi |
| Game-version conditions | Source-defined field gates at 900–999, 1020+, 1137+ and 1162+ have boundary read/write tests using the actual Party schema fields | Test edildi |
| Byte-exact round trip | Verify parser/serializer output against source bytes and identify first mismatch | Test edildi |
| Supplied real-mod compatibility | Matching Big Diff and Native text tables load; both saves round-trip byte-exactly in the web port and an adapted temporary build of upstream `Game.Load`/`Game.Save`; a controlled Native player-level edit changes only that field and reopens. Existing validation warnings remain visible | Test edildi |
| Real game load/save | Requires Warband runtime and game-side verification; no executable is present in the workspace/system | Geliştiriliyor |

## Lime CSR integration requirements

| Requirement | Planned compliance | Status |
|---|---|---|
| Use Lime CSR JS, stable version pinned | v0.6.4 is tagged and README/DOCS identify it as current release | İncelendi |
| UI-only dependency | Core parser, schema, module parser, editor and history remain framework-free | Test edildi |
| Native templates, partials/slots, keyed loops, computed Store | Applied in app shell, extension dialog and virtualized record list | Test edildi |
| Delegated events and lifecycle cleanup | Delegated UI actions plus extension panel cleanup on dialog close/deactivation | Test edildi |
| Offline single-file output | Bundle/pin Lime source into distributable HTML; no runtime CDN requirement | Test edildi |
| No dynamic code execution | Keep Lime eval-free; untrusted save/module strings rendered as text | Test edildi |

## Extension API

| Capability | Current implementation | Status |
|---|---|---|
| Explicit feature registration | `ExtensionRegistry.register()` stores app-defined modules without activating them | Test edildi |
| Read-only queries and search | `api.game.getEntities()`, `api.game.find()` and recursive read-only access | Test edildi |
| Tools, panels, categories and exporters | Unique-ID registries; category registrations resolve through schema paths and update Lime navigation; trusted tools/panels and exporters mount in Tools dialog; built-in `troop-summary` exercises all four | Test edildi |
| Controlled edits | `api.editor.apply()` delegates to `EditorSession` | Test edildi |
| Validators and exporters | Registered callbacks receive read-only model/module views | Test edildi |
| Events and cleanup | `api.on()` subscriptions and extension cleanups run on deactivation | Test edildi |
| Untrusted external code | Not fetched, imported, or evaluated by the app | Uygulandı |

## Stage and verification ledger

| Stage | Status | Evidence / remaining work |
|---|---|---|
| 00 Source analysis | İncelendi | Upstream source is pinned by commit above; serializers, all generated reader order, module parsers/WMMX, desktop UI flow/settings/window behavior, Lime CSR docs/examples, and supplied save header documented |
| 01 Project foundation | Uygulandı | Node project, pinned Lime CSR, generated single-file build, initial UI, MIT notices, README and Playwright setup |
| 02 Binary engine | Test edildi | Reader/writer, raw primitive handling, bit fields and declarative schema implemented; a source comparison extracted ordered field reads from all 23 upstream generated record readers and found exact name/order parity with the corresponding web schema; primitive/schema tests pass |
| 03 Module reader | Test edildi | Direct root-handle selection without directory enumeration, separate WMMX metadata selection and fallback directory filtering are tested; source-derived table parsers match upstream output for all 88 `module.ini` settings and 10,029 indexed definitions across 15 supplied Big Diff tables, including malformed UTF-8 replacement behavior; optional WMMX parser passes synthetic tests and parsed upstream Native.wmmx (32 groups, 19 slot sets, 35 types) |
| 04 Save engine | Test edildi | Full `SavedGame` schema parses and byte-round-trips both supplied Big Diff and Native saves with their matching module tables; a temporary compatibility-adjusted build of upstream C# core independently round-trips both fixtures |
| 05 Validation | Test edildi | Both supplied saves round-trip; controlled Big Diff and Native level edits change only their field bytes and reopen; pre-existing warnings are distinguished from edit-introduced issues; truncated input, trailing bytes and attacker-sized collection counts are rejected; game runtime check remains unverified |
| 06 Basic UI | Test edildi | Standalone Lime CSR UI opens via `file://`; Playwright loads both the Big Diff and supplied Native module/save, checks byte-exact parse diagnostics, and displays virtualized keyed lists. Big Diff's 1,079-record and Native's 1,072-record troop lists render fewer than 100 rows at a time |
| 07 Editing | Test edildi | `EditorSession` validates primitive ranges, string encodability, schema structure, entity references, enum/flag edits and typed WMMX slots; optional-record edits and atomic multi-record commands share Undo/Redo/reset/dirty tracking. Source audit of upstream `WarBender.UI/Design` found PropertyGrid type editors for flags, entity references and nested records but no additional domain-rule validator. No extra gameplay assumptions are imposed; module-aware reference and WMMX validation is the source-backed domain validation. Latest full `npm test`: 73/73 passed, including browser editing/export flows, Native UI loading and IndexedDB reload persistence |
| 08 Feature parity | Geliştiriliyor | Source audit of `MainForm`, `ModelGetters`, `PropertyGridForm`, `RecordEditor`, `CollectionConverter`, `EntityReferenceEditor`, and settings confirms open/save-as, tree search/highlighting, collection drill-down, modal nested-record editing, shared property windows, drag/drop, options, trace console, About, dirty prompts, and close/cascade/tile window actions. Browser equivalents cover these workflows, with platform-specific path/CLI actions mapped to explicit file/module picking. Grouped mixed-value editing uses EditorSession; shared array entries render in 16-item pages; WMMX slot collections remain per-record. Native and Big Diff save compatibility are now tested; continue auditing metadata/editor edge behavior and obtain a further genuine mod fixture for broader compatibility coverage. |
| 09 Extensibility | Test edildi | Opt-in extension registry, read-only query/search API, controlled edit API, reactive schema-backed categories, tool/panel/exporter UI, validator integration before save export, events, lifecycle cleanup and built-in example feature |
| 10 Distribution | Test edildi | Generated `index.html` bundles Lime CSR and opens via `file://`; Playwright covers matching module/save loading in Chromium, Firefox and WebKit and asserts no HTTP(S) requests. Native Windows/macOS browser runs remain unverified |

## Screen inventory at ae18a10

Test names below omit the tests/ prefix and .test.js suffix. A listed suite identifies coverage to run, without implying a passing result.

| Screen and information | Source | Actions and write conditions | Tests |
|---|---|---|---|
| Library, header and versions | IndexedDB v3, shared module content, save header | Add, remove, reopen, save verified copy on switch, discard or cancel | browser, library |
| Module library | IndexedDB module metadata and verified files | Store, select, rebind, detach and remove after reviewing linked saves | library |
| Player character and development | Player troop, profile | Preview and edit supported fields after identity checks | player-ui, game-actions |
| Inventory and equipment | Troop slots, module catalog | Search full module catalog, add separate copies in eligible Native slots or plain merchandise backed by Diplomacy 4.litdum 1.7 saved examples, replace compatible items | inventory-actions-browser, item-catalog |
| Army and wounds | Party stacks and supplemental records | Paged module catalog, existing counts and wounds, Native additions and direct promotions | party-management-ui, party-stack-actions, inventory-actions-browser |
| Characters and skills | Troops, character resolver | Filter, inspect and edit supported values | character-management-ui |
| Relationships | Troop, faction and settlement mappings | Preview individual and bulk changes on verified paths | relationship-ui, bulk-relationships-browser, faction-settlement-browser |
| Kingdoms, nobles and diplomacy | Political membership, saved party IDs, directional relations and truce days | Inspect field troops and return to the lord, edit supported direct fields, war transition unverified | kingdom-management-ui, nobility-kingdom-browser |
| Territories and properties | Settlement slots and parties | Follow owners and fiefs, inspect garrisons and field parties, preview transfer candidates, grant needs evidence | kingdom-resolver, forces, kingdom-management-ui |
| Enterprises | Candidate slots | Inspect candidate evidence | enterprise-resolver |
| Quests | Quest records | Inspect candidate state | quest-resolver |
| Comparison | Two saves and optional CLI control | Read-only differences, overlapping paths, module and WMMX digests | compare-saves |
| Advanced categories and inspector | Parsed records and schema | Search, inspect, edit allowed paths after layout validation | editor, browser, save |
| Module tools and WMMX | Module tables, metadata and constants | Inspect labels and generate fragments without script execution | module, wmmx-generator |
| Settings, diagnostics, About and licenses | Browser preferences, runtime events, bundled links | Change theme and widths, inspect messages and links | browser, i18n |
