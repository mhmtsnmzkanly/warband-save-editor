# WP-02.2 — Resolver Architecture

## Context and lifecycle

`src/js/game/resolvers/context.js` defines `createResolverContext()` and `createResolverContextManager()`. Context stores references to the canonical parsed game and compiled module; it does not clone or make a second model. A frozen snapshot envelope carries `game`, `module`, WMMX `metadata`, and profile evaluation. Each resolver method reads `context.snapshot` afresh, so `EditorSession` changes to the same game object are visible without cache invalidation.

The manager owns the active context reference. `activate(next)` invalidates the old context before creating the new one; `clear()` invalidates and removes it. App integration clears on save/library/module switch or parse failure and activates after parsing/profile evaluation in `src/js/app.js:displaySaveBytes`, `presentParsedSave`, `openSaveLibraryScreen`, and `showSaveParseError`. It publishes frozen `player`/`inventory` resolver APIs to opt-in extension listeners through `resolver:ready`; listener errors are reported without failing save parsing. Resolver contexts therefore cannot accidentally keep operating against the previous selected save.

## Reference helpers

`src/js/game/resolvers/references.js` keeps namespace maps separate:

| Namespace | Module source | Save source |
|---|---|---|
| `troops` | `module.entities.troops` | `game.troops` |
| `parties` | `module.entities.parties` | `game.parties.items` |
| `factions` | `module.entities.factions` | `game.factions` |
| `item_kinds` | `module.entities.item_kinds` | `game.item_kinds` |
| `variables` | `module.variables` | `game.global_variables` |

Public helpers resolve symbolic/indexed references, global variables, and existing profile slots. Symbolic lookup tables are lazily cached per immutable module/context and namespace, so subsequent player field reads do not rescan troop/party tables. Save party records are checked for `present === false`; dynamic save party rows are never looked up by searching or equating them with a static module party by name. Each index is bounds checked against its own namespace. `readSlot()` reports unavailable for an absent/out-of-range value and never extends an array. `resolveSlotFromProfile()` additionally requires a non-mismatched profile state and explicit enabled capability. `BigInt` values are returned as-is. Caller-defined sentinel checks are kept separate from entity lookup.

Results use `RESOLVED`, `CONDITIONAL`, `UNAVAILABLE`, `INVALID_REFERENCE`, `UNSUPPORTED`, or `UNKNOWN`. Missing serialized values remain `undefined` with a reason; they are not changed to zero. Resolver functions have no mutator/editor API and don't invoke save serialization.

## Profile and capability boundary

The Native Player Resolver requires a Native profile evaluation, the matched Native troops/parties ID fingerprints, `trp_player` and `p_main_party` symbols, compatible troop structure and a save party record containing the player stack. `MISMATCH` and `UNKNOWN` disable Native-specific labels. A `PARTIAL_MATCH` can produce `CONDITIONAL` results only when the exact direct dependencies passed; module name/WMMX warnings are retained on identity results. A specific mismatch that is itself the missing `player/main-party` link is reported as an invalid/unavailable identity rather than hidden as a successful player.

This policy does not upgrade the WP-02.1 Native fixture from `PARTIAL_MATCH`. Direct schema data remains accessible to the raw editor independently of resolver output. Resolver metadata identifies the save path, source type, capability status, evidence labels, and limitation where useful.

## Data freshness and limits

There is no computed-result cache. `getCharacter()`, `getIdentity()`, and Inventory/Equipment queries read the current canonical records each time. After Undo/Redo, values reflect the current model; resolver calls do not create `EditorSession` history or dirty paths. Save switching invalidates prior contexts. The design scans only the requested field collections: static ID lookup is a small symbol search; reading an inventory iterates its 96 serialized entries and equipment iterates ten schema fields.
