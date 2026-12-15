# WarBender Web User Guide

WarBender Web edits supported Warband save fields in your browser. Save files are processed locally. Keep an independent backup and use **Export Save** to create a verified edited copy; the original file is not overwritten.

## 1. Build or open the standalone app

For a release build, run `npm run build` and open the generated `dist/index.html` in Chromium, Firefox, or WebKit. The standalone file bundles the interface and works from `file://` without a server. The development source is modular; end users can use the single HTML file.

## 2. Add a module and save

On the welcome screen, choose the save and, when available, the compiled module text files that belong to it. You can select a module folder when the browser supports it, or select the required files directly. You may add a save first and attach its module later with **Attach / Select Module**. Without tables, the app tries a bounded set of save-derived layouts and opens the raw body only when exactly one interpretation round-trips byte-for-byte. References and game meanings remain unresolved; if the layout is ambiguous, malformed, or exceeds the candidate limit, the exact bytes stay preserved and the save remains opaque until a module is attached. Once attached, the app reads compiled text definitions to build an in-memory module dictionary and a content fingerprint. It does not execute module scripts.

Use the exact module that created the save when available. A Native identity marked `PARTIAL_MATCH`, a `MISMATCH`, or `UNKNOWN` is not proof that semantic edits are safe. When complete module tables are attached, raw record browsing remains available even if semantic profile support is unavailable. Add the save and module to the local browser library, then open that entry. Browser storage may be cleared or evicted, so keep an exported backup outside the library.

## 3. WMMX and module dictionary

WMMX is optional. To add it, use **Select WMMX Metadata (Optional)** after loading a module. Without WMMX, module parsing, dictionary generation and raw editing remain available; typed slot metadata is omitted. The app does not bundle or apply Native WMMX automatically.

Open **Tools → Module Intelligence** to inspect the generated dictionary and module-file analysis. **Export JSON** saves the current dictionary. **Import JSON** loads bounded metadata for inspection and display enrichment; files up to 48 MiB are accepted, with separate depth, node and individual-value limits. The imported dictionary remains inspection-only and does not replace the active parsed module. Imported JSON and label/description overrides do not establish profile identity or enable semantic actions. Override changes have their own session-only Undo/Redo controls and do not alter save history. **Export WMMX** creates supported WMMX metadata and provides a separate loss report for fields WMMX cannot represent. Keep the JSON source if you need dictionary-only information.

In the generated dictionary's **Entities** section, **Open raw** links navigate to the same schema table index in the loaded save when that record exists. This is a raw navigation convenience only; the app does not claim that module and save identities match. Imported inspection-only dictionaries do not provide these links.

The **WMMX** tool can generate XML fragments from supported static integer assignments. It never runs Python code; review reported unsupported expressions and place generated fragments in the right WMMX section yourself.

## 4. Browse and edit

Use Data Explorer search and filters to find records. Open a record to inspect schema fields; **Raw** links from Player pages return to the corresponding record where available. Structured views are convenient summaries, while the raw editor exposes the stored values. A candidate label or reference is not a verified gameplay meaning.

For a supported semantic action, review the before/after preview first. **Apply** changes the in-memory editor session and adds an undoable edit. **Cancel** discards the preview. Use **Undo** and **Redo** to move through applied edits. A preview does not write the save file, and Apply does not export it. Unsupported or incompatible actions remain disabled; do not edit unrelated fields to force a gameplay transition.

## 5. Validate and export

Open **Diagnostics** to inspect parse, compatibility, profile, capability, module coverage, dictionary and validation counts. Module diagnostics also list opcode IDs unresolved by the bundled Warband Module System registry and, per known opcode, the declared arity and observed operand-count distribution. Slot analysis reports counts for supported source-verified destination clobbers and cites their Warband 1.171 header lines; these are static-analysis rules, not engine behavior validation. Unresolved IDs are candidates only: they may come from another game version, an engine extension, malformed input or parser limits, and are not automatically classified as custom opcodes. Arity counts contain no operand values. **Download technical report** is user-initiated. The report omits save field values, save contents, local paths, selected local filenames, and save/library identifiers. The detailed Diagnostics event log can contain its own messages; review it before sharing copied/downloaded log text.

Use **Export Save** when ready. The app validates the edited model, serializes it in a worker, reparses and verifies the output, then downloads a separate file. Keep the original backup. Select the new file as a fresh save if you want to continue editing the exported copy.

## 6. Test an exported save in Warband

Browser parsing and byte-round-trip checks do not prove that Warband will load a save or that a direct field edit reproduces the game's scripts. When testing, keep the original untouched, use a separate exported copy, record the Warband version and module, and note the save file's hash before and after. Load the copy in game, inspect the specific edited result, save again in game, and compare the files. Report unsupported or unexpected behavior with the exact module/version and steps. Until this is done, treat game-side behavior as unverified.

## Supported scope and limitations

- Save parsing, round-trip verification and raw editing cover the documented schema; malformed or unsupported data may be rejected.
- Native and Big Diff fixtures have parser/round-trip evidence. Warband Cultures, Economy Mod and a compiled NativeCoop release have separate parser/dictionary evidence; NativeCoop JSON was browser-imported in inspection-only mode, but no corresponding save was available. These samples do not mean every mod is supported.
- WMMX and imported JSON enrich metadata; they do not authorize game actions.
- Player, character, relationship, kingdom, settlement, army, inventory, enterprise and quest screens expose only the field-level behavior documented in `docs/v2/PARITY_MATRIX.md` and `docs/v2/MASTER_PROGRESS.md`.
- Tools > Save Comparison compares two locally selected saves in a worker. Load a compiled module first; choose before/after files, optionally set comma-separated namespaces or a slot name/index and Relations only / Inventory only filters, then compare. The preview is bounded to 40 entries; Download JSON exports the full report, including differences outside the selected filters. Comparison does not modify either selected file. The browser report omits their filenames and paths. The CLI also accepts a third save via [--control](v2/67-campaign-fixture-collection.md#compare-a-transition-with-an-unmodified-branch) to show which paths changed during the same time without the event.
- Diplomacy, ownership transfer, army lifecycle, enterprise lifecycle, inventory capacity/amount creation, family/quest transitions and broader character rules remain unavailable where evidence is incomplete.
- No Warband executable is available in the project environment; game-runtime validation remains open.

Dropping a .sav creates a separate browser library entry using the current module, if any.
Check the selected name before editing. Choose Manage Saves from Character or All Kingdoms
to return to the saved games list and upload panel. Clearing browser storage removes local copies.

## Switching with unsaved changes

Selecting another save, opening the library, using browser history within the editor,
dropping a file or replacing module data prompts you when there are edits.

- **Save and switch** verifies the edits and replaces the current entry's Modified copy locally. It does not download a file. Select Modified to resume that version.
- **Discard and switch** leaves the stored versions untouched and leaves the edit session.
- **Cancel** or Escape keeps the current session. If verification or storage fails, the editor stays open with your edits. Check the status bar and available storage before retrying.

Use Export Save to keep a separate file outside the browser.

## Reuse a module offline

In **Modules**, select the folder or required files. Add matching WMMX metadata if needed, then choose **Save module**. This works before selecting any save.
Choose the stored version by name and the short content ID when adding each save. The most recently used version is marked as a suggestion. Check the exact version yourself. **Inspect without a module** leaves the save unbound.
Use the same browser profile and storage location when reopening the standalone HTML. A different browser or cleared storage requires importing the files again.

**Change module** on a saved game changes its binding without altering either save file.
**Manage modules** lists the saves using the selected version before removal. Choose a replacement for all listed saves or explicitly select **Inspect without a module**. Cancel keeps every link intact. To remove a missing binding, use **Change module** beside the affected save.

Attaching different tables or WMMX to an open save links only that entry to the new version. Other saves keep their earlier version.

## Opening progress

The progress area above the status bar identifies the current step. Record counts refer to the named section. During a replacement, Cancel stops the pending worker and keeps the prior editor available. Cancelling an initial parse returns to the library. Cancelling an export during verification stops the download.

When the only decisive Native mismatch is a changed item index with the same row count, the warning stays visible. Independently verified fields such as player gold can remain editable. Inventory writes and item-dependent enterprise mappings stay unavailable.

Imported dictionary JSON is for inspection only. Check the fingerprint and entity order result in Tools and choose Conflicts to review discrepancies. Matching labels grant no permission to edit.

## Add item

Open **Inventory & Equipment → Add item**. Search by name, symbol, index or category. Category search accepts translated labels, including “Yiyecek” in Turkish. Browse all definitions with Previous and Next. Choose a modifier, count and first empty bag slot, then preview the changes and choose Apply. Additional copies use the next eligible slots in ascending order. Occupied slots are never overwritten. Use Undo, Redo or Export Save as usual.

Use the first 30 bag slots with verified Native player mappings. For the matching Diplomacy 4.litdum 1.7 tables, choose **Only items with matching examples**. This permits plain merchandise observed in other troop inventories even when the full Native inventory view is unavailable. Other modifiers and Native transfers remain locked. Test exported copies separately in game. The catalog remains searchable for other modules. Special-purpose entries and uncertain defaults have a reason beside the preview control. Count means separate copies, not remaining uses or ammunition.

## Direct roster edits

In **Army & Companions**, choose **Add soldiers**. Search by name or symbol and filter by faction or starting level. Use Previous and Next to see the full result set. Where the player party cannot be verified, Browse soldiers opens a read-only catalog. Select Swadian Militia and enter 10. Review the party total and apply. In **Promote**, choose that group and move 4 to Swadian Skirmisher. Expect 6 militia and 4 additional skirmishers. Undo or redo each operation separately. Export a copy.

Only matching Native data supports these edits. The editor checks the party size limit for additions and moves healthy members only. Both affected groups must have zero XP and zero ready upgrades. The editor does not charge fees. New groups start with zero appearance seeds. Protected and prisoner rows are left alone. Use the game for normal paid promotions. Keep the original until you have checked faces, party size, XP, combat and a subsequent save in game.

In **All Kingdoms → Relations** or **Diplomacy**, read the selected side first and the other side second. Truce and provocation counters are in days. A question mark means unavailable. **Declare war…** explains the affected systems and leaves the save unchanged. Use the game to declare war.

Follow **All Kingdoms → Nobles → a lord → a named fief**. Select an owner to return to their details. **Back** restores the earlier search, filters and selection. Select the field count to open the linked party record. **Back** returns to the lord. A field party must have a unique active ID and include its lord. Module symbols appear in details. Garrison counts exclude prisoners. Parentheses show wounded members already included in the headcount. A question mark indicates missing or inconsistent evidence. Unassigned and unknown owners have separate filters.

**Territories → Transfer…** lets you look up a prospective owner and review linked villages. The list includes the player and does not certify eligibility. Selecting the current owner shows that nothing changes. Complete transfers in game. The preview changes neither ownership nor garrison.
