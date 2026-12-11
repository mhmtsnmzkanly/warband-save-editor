# WP-04.2 — Kingdom Management UI Validation

## Test results

The pre-change serial full suite passed **174/174** (`node --test --test-concurrency=1 tests/*.test.js`). The new focused Chromium `file://` test is `tests/kingdom-management-ui.test.js`; it checks the Native PARTIAL_MATCH view, dynamic kingdom and territory rows, inactive supporters classification, candidate membership, navigation to Character Management, raw directional diplomacy wording, dark theme, desktop widths, and Big Diff unavailable fallback. It also verifies that entering these screens performs no edit. Focused result: **1/1 passed**. After the final production edit, the complete serial regression passed **175/175** (`node --test --test-concurrency=1 tests/*.test.js`, 428.9 seconds). The first full run exposed a compatibility-badge selector collision with an existing Player UI test; the Kingdom badge received a dedicated class, the Player UI test passed independently, and the final full run passed. The earlier Big Diff browser timeout did not reproduce in the final run.

Existing browser regression tests continue to exercise the app on Chromium, Firefox, and WebKit from `file://`; all passed in the final full run. The new focused UI test runs Chromium. No Warband runtime was launched and there is no `IN_GAME_VERIFIED` claim.

## Native fixture observations used by the UI

Fixture: `tests/fixtures/native_sav_and_module/sg00.sav` with adjacent Native module text tables; compatibility `PARTIAL_MATCH`. The current Resolver returns seven kingdom-family entries (six NPC kingdoms and the inactive player-supporters faction), 180 present territories (22 towns, 48 castles, 110 villages), unknown confirmed membership counts, and candidate membership only. These are fixture observations; all displayed counts are generated from Resolver results, not constants. Player political status is Unknown; the zero stored `players_kingdom` value is not rendered as independence. The supporters faction's player leader link remains attached to an inactive faction and is not presented as an active player kingdom.

## Browser screenshots

Screenshots are stored under [`screenshots/wp-04.2`](screenshots/wp-04.2/):

- `all-kingdoms-light.png`, `all-kingdoms-dark.png`
- `kingdom-overview.png`, `kingdom-overview-and-nobles.png`
- `nobility-membership-candidate.png`, `ruler-relationship-details.png`
- `territories.png`, `diplomacy.png`
- `player-political-unknown.png`, `inactive-kingdom.png`, `unavailable-profile.png`
- `kingdom-1024x768.png`, `kingdom-1920x1080.png`

The screenshot test uses 1280×720 for the main states and additionally checks 1024×768 and 1920×1080 layouts. Data grids scroll inside their own bounded containers so long lists do not force page-level horizontal overflow.

## Fallback and update behavior

Big Diff with Native tables does not receive kingdom rows: the view presents the profile-unavailable state and raw-data navigation. The screen derives its model on entry and through the existing EditorSession subscriber, so relation or raw-field changes and Undo/Redo trigger fresh Resolver output. New resolver-context identity clears prior kingdom, noble, territory, and filter selection state. Read-only screen entry creates no dirty path or history entry.

## Known limitations

- Political membership remains candidate/unknown; no confirmed vassal list is asserted.
- Ruler relationships are conditional and are not a complete loyalty or AI score.
- Owner links and territory faction are separate; ownership semantics are not expanded into a full resolver.
- Faction relations are raw directional Float32 values, not diplomacy state.
- No defeated kingdom, campaign transition pair, or political mutation was added or fabricated for screenshots/tests.
- Existing CSS layout accommodates the requested desktop sizes; narrow mobile layouts are outside this desktop management task.
