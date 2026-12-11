# WP-03.2 — Player Relationships UI

## Overview

The Player section now has a read-only Relationships screen with Characters, Factions, and Settlements tabs. It reuses the WP-03.1 `createCharacterResolver` and `createRelationshipResolver` APIs. The browser layer creates presentation rows in the Lime CSR Store; it does not copy or mutate the canonical save model.

The screen keeps the Native fixture's `PARTIAL_MATCH` status visible. `MISMATCH` and `UNKNOWN` profile results show an unavailable state with a route to the raw data explorer. Relationship actions are intentionally absent.

## Navigation and workspace

`index.template.html` adds Relationships beside Character and Inventory & Equipment in the Player navigation. `setPlayerSectionState` and `activatePlayerSection` in `src/js/app.js` switch all three Player views within the existing wide workspace. The Advanced Explorer and its three-panel inspector remain available.

The screen has three tabs:

- **Characters** lists supported character candidates other than the player, regular soldiers, and explicit system troops. Static identity groups and current role tags are shown separately. The broad Native hero range is not treated as an identity by itself; rows require a more specific Native identity/role or a current kingdom-hero occupation. Stored faction references are labeled as candidates.
- **Factions** displays both matrix directions for the player faction and the supporters faction independently. The raw numbers are not converted to character-relation scale or presented as war/peace status. Kingdom state remains unavailable because the current Resolver API does not expose it.
- **Settlements** iterates module party references and includes only entries accepted by `getSettlementRelation`. Absent and non-center records are omitted. The displayed value is the center-side player relation, not a relation to the settlement owner.

## Relationship presentation

`relationshipIndicator` turns Resolver fields into a numeric/text value and positive, negative, neutral, unknown, unavailable, unsupported, or invalid visual state. It does not normalize values to an assumed maximum. Icons and colors are paired with text/numbers.

Character summary counts use **effective** relation values in the currently filtered list. Unknown, unavailable, unsupported, and invalid values remain in the unknown/unavailable count rather than becoming neutral. The current visible row count is shown separately from the positive/neutral/negative/unknown breakdown.

Character details show the stored base value, Resolver-provided honor/reputation contributions and effective value independently, plus status, limitation/reason, source paths, identity, role candidates, faction candidate, ruler/party/family links and a raw troop record link. The UI does not calculate the Native effective relation formula.

Filters cover role, static identity, occupation, faction candidate, relation state and Resolver status. Search matches display name, symbolic troop ID and static identity. Character sorting supports name, troop index and effective relation; unavailable effective values sort last. Settlement filters support type and name/symbol search, with name/type/relation ordering.

## Shared UI components and data freshness

The `relationship-value` Lime partial is shared by character and settlement views. Character/faction/settlement detail areas use the same status, source and raw-record presentation patterns for future management screens.

`refreshPlayerViewModel` rebuilds relationship view rows after EditorSession commits, Undo, Redo and save activation. New save parsing resets relationship tab, filters and selected IDs before refreshing. Selection and filters live in Lime Store only. Viewing a relationship does not create a dirty path or history entry.

## Evidence limits

- Native fixture compatibility remains `PARTIAL_MATCH` because its module metadata identity is incomplete; all Native-derived values retain conditional status.
- `players_kingdom = 0` is displayed as stored data with a warning; independence and rulership are not inferred.
- Current faction is a stored candidate, not verified political membership.
- Faction state/ruler/kingdom classification and settlement ownership are not resolved on this screen.
- Resolver's signed division and clamp limitations remain visible in character relation details.
- No in-game behavior has been verified. No `IN_GAME_VERIFIED` status is claimed.

## Screenshots

Screenshots from Playwright `file://` sessions are stored under [`screenshots/wp-03.2`](screenshots/wp-03.2/): Characters light/dark, selected character details, role filtering, unknown relation state, Factions light/dark, Settlements dark at 1024×768/1280×720/1920×1080, and the unavailable Big Diff profile fallback.
