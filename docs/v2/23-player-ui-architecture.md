# WP-02.3 — Player UI Architecture

## Navigation and workspace

The existing left navigation now has a **Player** section with two active destinations: **Character** and **Inventory & Equipment**. Existing raw categories remain under **Advanced Explorer** and retain their existing category IDs and behavior. Future destinations are intentionally omitted until their resolver and screens exist.

The `workspace` template gains a `player-mode` class when `showPlayerWorkspace` is true. In that mode the item list, second splitter, and property inspector are hidden and the third grid column becomes one wide management workspace. Selecting a raw category restores the original three-panel layout.

## Data flow

`refreshPlayerViewModel()` reads through the current `ResolverContextManager` context using `createPlayerResolver()` and `createInventoryResolver()`. It builds small presentation objects for Lime CSR Store: display strings, compact arrays of attributes, stored progression fields, skills, proficiencies, political references, equipment slots, and serialized inventory rows. It does not copy the canonical game model into Store. BigInt values are formatted only while building this view model; resolver values remain unchanged.

The editor subscription refreshes both screens after EditorSession changes, including undo and redo. `presentParsedSave()` refreshes after replacing the active resolver context. A failed or unavailable profile produces an unavailable state instead of choosing a likely troop. Player UI events use Lime CSR delegated `data-on-click` handlers; search, sort, and empty-slot preference use Store bindings and a computed filtered inventory list.

## Reusable screen patterns

The screens share the existing application shell and use reusable visual patterns for entity heading, compatibility notice, summary values, section headings, attribute displays, compact skill tables, equipment slots, inventory rows, unavailable fields, and raw-record navigation. Components are native HTML in `src/index.template.html` and CSS in `src/styles/main.css`; data is inserted using Lime text bindings, not interpreted as HTML. Unavailable states reuse the application's `empty-state` partial and its `detail` slot for the profile message and raw-data action. Skills use keyed `<for data-live>` rows in a `role="table"` div structure because Lime directives inside native table sections are subject to the browser's table foster-parenting behavior.

Raw navigation opens the existing `troops` or `item_kinds` category and its existing property inspector. No new mutation API or edit controls are exposed by these screens.

## Profile behavior

The profile compatibility state and its warnings remain visible. `PARTIAL_MATCH` values are displayed with an explicit notice and a conditional badge. `MISMATCH`, `UNKNOWN`, missing identity symbols, or failed player/main-party checks show an unavailable state and provide a route to raw data. A stored `players_kingdom` value is shown as a stored value only; the UI does not infer independence or rulership.

## Source symbols

- Navigation, content, and native templates: `src/index.template.html` (`tpl-app`)
- Presentation data, screen actions, and editor refresh: `src/js/app.js` (`refreshPlayerViewModel`, `activatePlayerSection`, `openPlayerRawRecord`)
- English labels: `src/js/i18n.js`
- Layout, light/dark theme, and responsive rules: `src/styles/main.css`
- Read-only source data: `src/js/game/resolvers/player.js`, `src/js/game/resolvers/inventory.js`, and `src/js/game/resolvers/context.js`
