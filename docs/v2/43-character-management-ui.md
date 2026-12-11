# WP-03.4 — Character Management UI

## Navigation and views

The new `Characters` navigation group has `All Characters` and `Relationships` views. Existing Player screens and raw `Troops`/Data Explorer navigation remain available. The browser uses `CharacterResolver` output to present names, symbolic IDs, role tags, static identity, occupation, faction candidate, and resolution status. Search and filters operate over these resolver-backed view rows; soldier/system records are not treated as ordinary relationship targets. Rows are keyed by entity ID and visible lists are bounded to keep large modules responsive.

## Relationships view

The user selects a source character and then inspects its supported targets. Each row shows role, faction candidate, both stored directions, symmetry, resolution status, and write availability. Search filters the current source's lazily resolved relation row; the UI does not build an all-pairs matrix.

Pair details show endpoint identities, source→target and target→source values, compatibility, eligibility reason, and the relationship mechanism. Asymmetry is explicit. A selected player's relations continue to use the player-specific base/effective path. Other characters' player relation is not written through NPC pair slots.

Ruler details are shown as candidates through the existing resolver. They retain conditional membership/evidence language, show both available directions, and are not presented as loyalty. No dedicated ruler action is offered.

## Components and state

The implementation reuses resolver outputs and existing relationship value/detail patterns with Lime CSR partials, delegated handlers, computed store values, and keyed row rendering. Lime Store holds filters, selections, preview, and display view models, not a duplicate canonical game model. Resolver refresh is triggered by editor updates and context changes. A new save clears selections and preview state.

The raw-record controls provide a route back to the existing editor. Light/dark theme styling and narrow desktop layouts use the existing stylesheet.
