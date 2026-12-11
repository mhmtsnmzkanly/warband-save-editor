# Warband save format: source analysis

This document records observed behavior in the original WarBender source. It is not yet an independent specification of every game version. `src/js/save.js` parses both supplied fixtures to EOF. The 10,434,111-byte Big Diff save and the 3,052,790-byte Native save pass full byte-exact round-trips with their matching module tables. A controlled player-level edit on each save reopens and changes only the recorded field bytes. Existing dynamic-party and typed-slot/reference findings remain visible as validation warnings; they are not normalized during a no-edit round trip.

Both supplied fixtures also parsed and round-tripped byte-identically through the upstream C# `Game.Load`/`Game.Save` core in a temporary .NET 10 harness. For this compatibility-only test, the harness used CP1252 (the original Windows default), updated the temporary dynamic-assembly call to the modern API, and bypassed the source-generated runtime hash guard, which is tied to the original runtime. No harness code or .NET dependency is included in M&B Warband Save Editor. This is cross-implementation evidence, not a game runtime test.

## Load and write contract

`Game.Load(BinaryReader, Module)` constructs the game and entity containers, calls `SavedGame.ReadFrom`, then reads one additional byte and throws if data remains. This strict EOF check means unmodeled trailing data is not accepted by the original implementation. `Game.Save` writes `SavedGame` using generated ordered field writers.

The root record order traced in generated `SavedGame.ReadFields`/`WriteFields` is: header; game time, random seed, save mode; five difficulty values (game version >=1137); date timer/hour/day/week/month/year; reserved Int32; cloud/haze/average-difficulty/period floats; reserved string and bool; tutorial flags, prisoner price, encountered party IDs, current menu/site/entry/mission IDs, party creation bounds; game log; fixed 6-Int32 block; reserved Int64; rest period and three rest Int32s; fixed 9 class-name strings; global variables; triggers; simple triggers; quests; info pages; scenes; factions; map tracks; party templates; parties; player-party troop stacks (length derived from first party's stacks); map events; troops; fixed 42-Int32 block; item kinds; two player face-key UInt64s; and four player kill/wound Int32 counters.

Header fields are magic number, game version, module version, save name, player name, player level and date. Both supplied saves use game version 1174. The Big Diff sample's header bytes start `57 52 44 52 96 04 00 00 00 00 00 00`; its first string prefix begins at offset 12. Its file size is 10,434,111 bytes; the Native file is 3,052,790 bytes.

## Primitive and record rules

- Numeric reads/writes use .NET `BinaryReader`/`BinaryWriter` little-endian primitives.
- Signed/unsigned 8/16/32/64-bit values and `float` are used. JS 64-bit representation must remain `BigInt`.
- Strings are read as Int32 length followed by that many bytes using `Encoding.Default`. The original writer instead writes `string.Length` (UTF-16 code units) as the prefix, then `Encoding.Default` bytes. These agree for ASCII and common single-byte Windows encodings but diverge for multibyte encoded text. Exact untouched values therefore need their original raw bytes and prefix retained; edited-string policy must be tested with real saves and documented. The encoding is platform-dependent in .NET.
- Boolean serialization preserves the raw input byte, including noncanonical nonzero values.
- Enum width follows its underlying integer type. Entity references serialize their index using their declared index type.
- Nullable serializer itself writes only the underlying value and throws on null; it does not encode presence.
- `OptionalRecord` writes an Int32 0/1 presence marker and only writes fields when present. The editor exposes Party and MapEvent presence; it creates schema-shaped defaults and verifies their serializer structure before recording the command. Undo/Redo and export replay preserve the original presence metadata.
- Floating point setters preserve signed zero, infinity and NaN bit patterns.
- Colors serialize as 32-bit ARGB. The Faction color picker changes RGB and preserves the stored alpha byte when committing an edit.
- Bitfields are consumed/written least-significant-bit first, packed a byte at a time. Partial trailing bit groups need precise boundary behavior tests.

## Collections and metadata

The schema engine supports fixed-length collections, count-prefixed collections, dynamic collections and computed-length collections. `FixedLengthCollection` serializes its declared item count without a prefix; `LengthPrefixedCollection` reads/writes an Int32 count followed by items; `DynamicCollection` writes an ordinary Int32 length followed by an Int32 `DynamicItemCount`, while the collection body still uses the ordinary count; `ComputedLengthCollection` gets its count from a callback and writes no count prefix. Current root schema descriptors are source-derived from upstream `GeneratedCode.cs`, including conditional fields and optional-record wrappers. Saved-game slots retain their raw Int64 values. Warband `[Flags]` enums such as `MapTrackFlags`, `PartyFlags` and `TroopFlags` use bit-mask controls; ordinary enums such as `AIBehavior` and `ItemModifier` use exact-value selection. WMMX bools, custom enums, flags and entity references select typed controls; built-in `imod` slots use the Warband ItemModifier enum and `color` slots use an ARGB color picker while preserving alpha. All typed edits still serialize through the underlying Int64 slot schema. Without metadata, slots remain raw integers.

On read, `src/js/schema.js` limits the aggregate number of entries across all collections to `DEFAULT_MAX_TOTAL_COLLECTION_ENTRIES` (2,000,000), in addition to each collection's own length bound. The counter is shared through nested records so many individually small counts cannot bypass the memory budget. The supplied Big Diff fixture stays below this default; callers parsing another validated fixture may explicitly provide `maxTotalCollectionEntries` in the schema context.

Module loading in the original requires `module.ini`, `factions.txt`, `info_pages.txt`, `item_kinds1.txt`, `map_icons.txt`, `menus.txt`, `meshes.txt`, `particle_systems.txt`, `parties.txt`, `party_templates.txt`, `quests.txt`, `scenes.txt`, `tableau_materials.txt`, `troops.txt`, and `variables.txt`. The original also defines entity metadata classes for these definitions. `src/js/module.js` ports these textual record layouts to the extent needed for IDs, names and cross-reference lists; the supplied Big Diff module tables are exercised by the module and browser tests. The original uses `File.OpenText` for module tables, so their default is UTF-8 with BOM detection and replacement fallback for malformed sequences; this differs from the save's `Encoding.Default` string encoding. WMMX XML honors its BOM or declared encoding and otherwise defaults to UTF-8. A source comparison against the upstream module reader found all 88 `module.ini` settings and 10,029 indexed definitions across 15 tables match the supplied Big Diff files, including malformed UTF-8 replacement behavior in `strings.txt`.

WMMX uses namespace `https://int19h.org/WarBender/wmmx.xsd`, with enum and flags types, typed slot declarations, and inclusive group ranges. `src/js/wmmx.js` consumes optional user-provided metadata without browser DOM dependency or code execution. It resolves numeric IDs and `$group` selectors, supports ranges that include earlier groups, applies slot definitions in file order, and preserves 64-bit values with `BigInt`. Party slot rules may match the referenced party template index or module definition ID. XML DTDs and custom entities are rejected. It validates the WMMX structures used by the original but does not claim complete XSD validation. `py2wmmx.py` evaluates Python module constants source using Python 2; this app does not run it. Metadata generation remains a documented/manual workflow.

## Version-sensitive fields identified

`GameVersionAttribute` provides inclusive version ranges, and repeated attributes represent alternatives. `Records.cs` includes gates at 900–999, 1020+, 1137+, and 1162+; saved-game difficulty controls are gated at 1137+. Conditional fields use other fields/methods, including optional party and troop inventory state. Generated read and write logic applies the same conditions. Version support must be driven by these declarations and verified against actual fixtures.

## Safety and validation requirements for the port

- Validate every read against available bytes and reject negative, implausible, or over-limit lengths before allocating.
- Enforce both per-collection caps and a 2,000,000-entry aggregate collection budget before allocating collection bodies.
- Retain raw float bits and raw boolean bytes if exact preservation is required.
- Retain unrecognized enum/flag values and unresolved references without rewriting them.
- Compare parsed-and-reserialized bytes with the original and report offset, expected byte, produced byte, schema path and record path.
- Never export after parse uncertainty or failed round-trip validation.
- Original source leaves a message that edits may corrupt data when round-trip verification fails; web export should be blocked in this case.
- Real-game loading is a separate manual verification and cannot be claimed from parser tests.
