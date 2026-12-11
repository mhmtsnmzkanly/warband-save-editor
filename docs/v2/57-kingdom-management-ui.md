# WP-04.2 — Kingdom Management UI

## Navigation and workspace

The left navigation now has a separate **Kingdom Management** section with **All Kingdoms**, **Nobility**, **Territories**, and **Diplomacy** views. Existing Player, Character Management, and raw data categories remain in place. The kingdom workspace hides the generic item list and property inspector while leaving the existing raw-data workspace unchanged. `activateKingdomSection()` and `setPlayerSectionState()` switch the workspace mode; raw record links return to `activateCategory()`.

The implementation is HTML-first in `src/index.template.html`; reactive state and Resolver-derived view models live in `src/js/app.js`, and layout styles are in `src/styles/main.css`. Keyed Lime CSR lists render kingdom, noble, territory, and relation rows. The filter panels use keyed buttons inside native `details` elements for dynamic kingdom choices, avoiding dynamic options inside a browser-parsed `<select>`.

## All Kingdoms and details

`refreshKingdomManagementViewModel()` uses `createKingdomResolver(context)` and the existing Character and Relationship Resolvers. It obtains kingdom identities, state, ruler and marshal links, membership candidates, territories, directional faction relations, and player political signals from those APIs. UI code does not decode Native slots or faction indexes.

All Kingdoms supports name/symbol search, classification/state/resolution filters, and name/index/territory/member-candidate sorting. Unknown member counts sort as unknown and remain labeled **Unknown**. Selecting a kingdom exposes Overview, Nobles, Territories, and Relations detail tabs. Ruler and marshal links open Character Management; faction and settlement links open the existing raw record inspector.

## Nobility

The shared nobility view keeps role, occupation, static module faction, saved faction candidate, and membership status separate. Resolver candidate records are not promoted to confirmed vassals. The fixture's confirmed member count remains unknown in the UI; candidate counts are shown separately. A companion's origin role and current occupation can both be displayed. The detail view shows the conditional ruler candidate and both stored relation directions when available, along with related fiefs and raw-record navigation.

## Territories

The shared territory view is populated from Resolver results rather than fixture-specific counts. Party faction (territory alignment) and the `slot_town_lord` owner link are displayed separately. Bound-center references and unresolved owner status remain visible. Absent party records are excluded by the Resolver; the UI does not recategorize type conflicts or repair owner/faction mismatches. Search, kingdom/type/owner/status filtering, and name/type sorting are available.

## Diplomacy and political status

The Diplomacy view shows source-to-target and target-to-source stored Float32 values and symmetry status for the selected kingdom. Values are not converted to an unverified engine scale and are not labeled as war, peace, or alliance. The player summary keeps `fac_player_faction`, `fac_player_supporters_faction`, and `players_kingdom` separate; a stored zero remains Unknown.

## Compatibility, refresh, and scope

The current Native fixture remains `PARTIAL_MATCH`; its compatibility notice is visible. A MISMATCH/UNKNOWN result uses the Resolver's unavailable state and keeps the raw editor available. View models are rebuilt from the current resolver context after EditorSession changes; when the context identity changes, prior filters and entity selections are cleared before resolving the new save. Resolver output is presentation data only and is not copied back into the canonical game model.

This package adds no political action or mutation capability. Existing player, character, faction, and settlement relation actions remain in their existing screens and continue to use their existing eligibility rules.
