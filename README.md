# M&B Warband Save Editor

M&B Warband Save Editor is a browser-based Mount & Blade: Warband save editor. Project repository: [mhmtsnmzkanly/warband-save-editor](https://github.com/mhmtsnmzkanly/warband-save-editor). Save files stay on the user's device. Save parsing, round-trip checking and full model validation run in a bundled Web Worker; the original save is never overwritten. Uploaded saves and selected module text files persist in this browser's IndexedDB. Save metadata is stored separately from binary assets, so opening the library list does not load every save into memory.

## Current status

The app provides a complete schema-backed save browser and editor, a compiled-module analysis and dictionary pipeline, supported game-management views, and evidence-gated direct save-field actions. It preserves the original save, validates edits through preview/apply and Undo/Redo, and exports a separate reparsed copy. Native and Big Diff fixtures have matching-table round-trip evidence; selected custom compiled modules also have parser/dictionary checks, including a 37 MB NativeCoop dictionary imported through the browser UI. No save was paired with NativeCoop, and other mods have varying parser and analysis coverage. This is a conditional development release: semantic actions are not claims of in-game behavior, universal mod support is not claimed, and no Warband executable is available here for game-side verification.

The welcome screen adds saves and selected module files to the local browser library; the editor header selects saved versions. With module tables, the app parses the complete schema-backed save model. Without them, a bounded structural search opens the body only when one byte-exact interpretation is found; ambiguous, malformed or over-limit bodies remain opaque with source bytes preserved. Search and virtualized record lists, raw property editing, optional records, enums, references and flags, grouped property windows, field revert, Undo/Redo, reset and verified export are available. Module Intelligence reads compiled tables without executing scripts, creates a dictionary and supports JSON import/export up to 48 MiB (with depth, node and per-value bounds), optional WMMX import/export with a loss report, and display-only overrides with their own session Undo/Redo. WMMX is optional for opening and round-tripping saves. The WMMX tool generates fragments from supported static Python integer assignments without executing Python. Supported Player, Character, Relationships, Kingdoms, Settlements, Army, Inventory, Enterprise and Quest screens expose only documented capabilities; uncertain transitions remain unavailable. See the [user guide](docs/USER_GUIDE.md), [capability matrix](docs/v2/CAPABILITY_MATRIX.md), and [open evidence register](docs/v2/OPEN_EVIDENCE.md) for boundaries and test evidence.

## Open the standalone build

Run `npm run build`, then open `dist/index.html` directly in a modern browser. The welcome screen is where saves and module files are selected and added to the local library. Opening a library entry navigates to `?save=<id>`; the header selector switches between **Original** and **Modified** versions. Verified export and **Save and switch** create a Modified version. Use **Save module** to keep a version independently and select it for multiple saves in the same browser profile. Lime CSR JS v0.6.4 is bundled into this file; no server or network access is needed for the interface. Browser storage can be cleared or evicted by browser policy, so use **Export Save** to keep a separate file copy.

## Development

Requires Node.js 20 or newer.

`npm test` runs test files serially. The dictionary suite can also be measured separately with `node --max-old-space-size=1408 --test --test-concurrency=1 tests/module.test.js`.

```sh
npm install
npx playwright install chromium firefox webkit
npm run build
npm test
npm run test:browser
```

`npm run build` bundles JavaScript from `src/js/`, styles from `src/styles/`, the HTML template from `src/index.template.html`, and Lime CSR JS into the standalone `dist/index.html`. Tests live in `tests/`.

## Project layout

- `src/js/` — application JavaScript, save parsing/editing, module analysis, game views and actions.
- `src/styles/` — application styles.
- `src/index.template.html` — HTML shell used by the build.
- `scripts/build.mjs` — bundles the app, worker and styles into `dist/index.html`.
- `dist/index.html` — generated, standalone browser deliverable. Recreate it with `npm run build`; `dist/` is ignored by Git.
- `tests/` — unit, integration and browser tests, plus the save/module fixtures they use. The Native WMMX sample is test-only at `tests/fixtures/native_sav_and_module/Native.wmmx`.
- `big-diff-module/` and `tests/fixtures/native_sav_and_module/` — compiled module data used for compatibility and round-trip checks; these are test inputs, not application source.
- `tools/compare-saves.mjs` — command-line save comparison utility with an optional [control branch](docs/v2/67-campaign-fixture-collection.md#compare-a-transition-with-an-unmodified-branch).
- `docs/` — user guidance, architecture, capability boundaries and development/release evidence. `docs/v2/MASTER_PROGRESS.md` and `docs/v2/OPEN_EVIDENCE.md` are the current progress/evidence indexes; numbered audit notes retain supporting history.
- `CHANGELOG.md` — chronological implementation record.

The [GitHub Pages workflow](.github/workflows/pages.yml) builds and publishes the contents of `dist/`. After the first push to `main`, select **GitHub Actions** under repository Settings → Pages. The repository is private, so Pages availability depends on the GitHub plan. Once enabled, the project site URL is `https://mhmtsnmzkanly.github.io/warband-save-editor/`.

The local `mb_warband_module_system_1171.zip` is research material whose redistribution terms remain unresolved. It is excluded from Git by `.gitignore`; obtain it separately from its upstream source when needed.

## Adding a trusted extension

Extensions are registered explicitly in `src/js/app.js` and bundled into the standalone HTML; the app never imports arbitrary scripts from a save, mod folder, or network. Add a source module that exports a definition, register it with `extensions.register(...)`, then activate it. Game queries are read-only, and edits must go through `api.editor.apply(...)`.

```js
export function createKingdomExtension() {
  return {
    id: "kingdom-tools",
    title: "Kingdom Tools",
    version: "1.0.0",
    activate(api) {
      api.registerCategory({
        id: "kingdom-parties",
        title: "Kingdom Parties",
        path: "parties.items",
        entityType: "parties",
      });
      api.registerTool({
        id: "count-kingdom-parties",
        title: "Count Parties",
        execute() { return api.game.getEntities("parties").length; },
      });
      api.registerExporter({
        id: "kingdom-parties-json",
        title: "Export Parties (JSON)",
        fileExtension: "json",
        mimeType: "application/json",
        export(game) { return JSON.stringify(game.parties.items.map((party) => party.party_id?.value)); },
      });
    },
  };
}
```

Registered categories appear in data navigation and resolve through the game schema. Tools, panels, and exporters appear in the Tools dialog; exporters can return text, bytes, or JSON-compatible data for download. Validators run before save export, events can be subscribed to with `api.on(...)`, and deactivation removes registered UI entries and subscriptions.

## Privacy and safety

- The app has no backend and makes no network requests.
- The selected file is read in browser memory.
- Save files over 128 MiB are rejected before reading; the app does not stream saves yet.
- On browsers with the File System Access API, selecting a module folder resolves only the 16 required root text files by name and does not enumerate or recurse through the directory; an optional `.wmmx` file is selected separately. The **Select Module Files** button is always available for browsers that block protected folders or when you prefer to choose files directly. It filters to required filenames before reading their contents, ignores unrelated assets, and caps selected module text at 64 MiB before reading.
- The original file is not modified.
- Use the exact mod folder that produced a save for entity names and conditional record interpretation.
- The original save is never written; exports are downloaded as a new file after validation and round-trip checks.

## Project records

- [Feature parity tracker](docs/FEATURE_PARITY.md)
- [User guide](docs/USER_GUIDE.md)
- [Current parity matrix](docs/v2/PARITY_MATRIX.md)
- [Master development progress and open evidence](docs/v2/MASTER_PROGRESS.md)
- [Release-candidate acceptance checklist](docs/v2/90-release-candidate-acceptance.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Save format findings](docs/SAVE_FORMAT.md)
- [Changelog](CHANGELOG.md)

## Licenses

Upstream projects and license links: [WarBender repository](https://github.com/int19h/WarBender) · [WarBender license](https://github.com/int19h/WarBender/blob/master/LICENSE) · [Lime CSR JS repository](https://github.com/mhmtsnmzkanly/lime-csr-js) · [Lime CSR JS license](https://github.com/mhmtsnmzkanly/lime-csr-js/blob/main/LICENCE.md). This repository does not declare a separate project-wide license for its new code.

## GitHub Pages

Every main push builds the standalone app and runs serial editor, Native and profile checks.
To publish, select GitHub Actions under Settings → Pages and set the repository Actions variable
`PAGES_ENABLED` to `true`. Offline use requires only `dist/index.html`.

**Army & Companions** supports paged soldier searches and read-only browsing when party identity is uncertain. In Kingdoms, open the field troop count and use Back to return to the selected lord.

**Inventory & Equipment → Add item** searches the complete active module catalog. Diplomacy 4.litdum 1.7 also supports plain merchandise with matching examples in other troops’ saved inventories. Supported Native items can be previewed and added as separate copies to empty baseline bag slots. See the [inventory guide](docs/USER_GUIDE.md#add-item) for limits.

**Army & Companions → Add soldiers / Promote** previews direct Native roster edits. These do not simulate recruitment or charge upgrade fees. See [limits and game checks](docs/USER_GUIDE.md#direct-roster-edits).
