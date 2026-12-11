# WP-04.3 — Nobility and Kingdom Validation

## Baseline and environment

- Workspace is not a Git repository; no `git init` was run.
- Pre-change full baseline: `node --test --test-concurrency=1 tests/*.test.js` — **175/175 passed** (421,223 ms). The run completed; no repeated Big Diff timeout was observed during this baseline. The long suite duration was recorded rather than hidden by disabling tests or increasing test timeouts.
- Native fixture: `tests/fixtures/native_sav_and_module/sg00.sav` with the compiled module files from the same fixture directory; Native Profile/WMMX compatibility remains `PARTIAL_MATCH` due module.ini name `Calradia` vs Native reference and other provenance warnings.

## Controlled action tests

`tests/nobility-kingdom-actions.test.js` covers:

- NPC hero gold add, all-four-attribute set, and BigInt renown add through plans and EditorSession.
- Read-only planning; no game mutation/history/dirty state before execution.
- Serialize/reparse, one history entry per action, undo to original bytes, redo to changed bytes, and unchanged original fixture SHA-256.
- Rejection for player, soldier, missing inventory field, invalid/overflow gold, mismatched profile, stale context, and unavailable political actions.
- Faction saved-name edit updates both name and renamed flag, preserves compiled symbol identity, serializes/reparses, and undo/redo returns exact serialized output.
- Marshal assignment/removal and ruler replacement are not registered.

A CP1252-representable accented name was used. Arbitrary Unicode unsupported by the existing serializer's encoding is rejected by the existing encoding/planning path; the serializer was not changed.

## Browser validation

`tests/nobility-kingdom-browser.test.js` exercises the standalone `file://` HTML application in Chromium:

- Native module and save load.
- NPC detail and supported gold action eligibility.
- Character edit preview, cancel, apply, undo and redo.
- Kingdom selection, saved-name preview/apply, undo/redo.
- Export Save and reparse of the exported file; the troop gold and faction name/renamed state match the UI edits.
- Light and dark theme screenshots and 1024×768, 1280×720 and 1920×1080 captures.
- Zero browser page errors and console errors in the test.

Screenshots: `docs/v2/screenshots/wp-04.3/`.

The project's existing browser suite retains Chromium, Firefox and WebKit `file://` coverage. No binary schema, parser, serializer or Lime CSR library was modified. The existing grouped raw-data window renderer now defers per-record detail controls by one animation frame to keep the Big Diff UI responsive. `IN_GAME_VERIFIED` is not claimed.

## Action outcome matrix

| Action | Outcome | Main unresolved evidence |
|---|---|---|
| Character gold set/add/subtract | Enabled for eligible non-player hero roles | Campaign consequences not in-game tested |
| Character attributes set/set-all | Enabled for eligible non-player hero roles | Does not simulate point spending/level-up |
| Character renown set/add/subtract | Enabled where Native slot 7 exists with BigInt int64 type | In-game behavior not checked |
| Character name override | Disabled for current fixture | No fixture with conditional renamed fields to validate creating/preserving complete name record |
| Kingdom saved name | Enabled as direct faction name+renamed edit | Native runtime display behavior not established for every view |
| Marshal assign/remove | Disabled; no action registered | Full script side effects and confirmed membership/campaign fixtures |
| Ruler replacement | Disabled; no action registered | Complete transition side effects and campaign fixtures |
| NPC personality, level, experience, health, skills, proficiencies | Read-only | Field-specific write evidence and gameplay behavior |
| Faction transfer, player membership, companion promotion | Out of scope and disabled | Paired campaign saves plus runtime verification |

## Limitations

The available real save is one campaign snapshot. It does not verify changed memberships, promoted companions, marshal transitions, ruler replacement, or faction-name display at runtime. Direct field edit success and round-trip tests only establish save-model behavior. Additional fixtures and in-game checks are required before political actions can be described as gameplay-equivalent.

## Big Diff browser timeout investigation

The first full regression and a focused reproduction both reproduced the existing Big Diff grouped-window timeout at `tests/browser.test.js` while clicking “Open selected (2)”. The click handler synchronously rendered all per-record property controls for every selected record after building the shared controls; that blocked the browser main thread long enough that Playwright could not complete the click. No timeout was increased and no test was removed. `openRecordWindow` now mounts grouped shared controls synchronously and schedules each grouped record's detailed property controls on the next animation frame. This keeps the controls and behavior, while allowing the click event to return and the browser to paint. The focused Big Diff test then passed with its original timeout (122,189 ms total including the full scenario and loading). The required final full suite will verify this change alongside all tests.

## Final regression result

After the final production and template changes:

- `npm run build` succeeded and rebuilt standalone `index.html` with Lime CSR bundled for `file://` use.
- `node --test --test-concurrency=1 tests/*.test.js` passed **180/180**, with zero failures, skips or cancellations (762,602 ms).
- The existing Big Diff grouped-record browser regression passed in the full suite (131,843 ms) under its unchanged timeout.
- The WP-04.3 browser case passed with no page or console errors in the full run. Afterward, screenshot-path/capture-only test changes were made; `npm run build && node --test tests/nobility-kingdom-browser.test.js` passed again (40.5 s) and regenerated the screenshots listed below, including actual 1280×720 viewport captures for character details in both themes and the kingdom name preview. No production code changed after the full run.
- Chromium, Firefox and WebKit local `file://` tests passed.
