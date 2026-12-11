# WP-04.4 — Political Membership Validation

## Starting and final regression

Before changes, `node --test --test-concurrency=1 tests/*.test.js` passed **180/180** (no skips/failures, approximately 509.9 seconds). The working directory is not a Git work tree; no `git init` was run.

The new focused suites cover the comparison CLI and readiness API, including Big Diff MISMATCH warnings and invalid-save rejection. These are parser/CLI contract tests and synthetic eligibility cases, not genuine campaign transition evidence.

## Fixture evidence

Available real save: `tests/fixtures/native_sav_and_module/sg00.sav`, 3,052,790 bytes, SHA-256 `bc1dcf30539d5455981c51cd0f39d7fc042c549e44e7e284b945441f037259c8` (baseline evidence from the preceding WP-04.1 inventory). The fixture is a single campaign state. Compiled module files are alongside it; bundled `tests/fixtures/native_sav_and_module/Native.wmmx` can be supplied to the tool. Save header module version is 0 and game version is 1174 per existing inventory. `module.ini` identifies `Calradia`, while WMMX labels it `Native`; Native profile compatibility remains `PARTIAL_MATCH`. This discrepancy is surfaced, not normalized.

The only other save fixture is `tests/fixtures/sg00-big-diff-module.sav`, a negative compatibility fixture. It is not a political transition sample. No genuine pre/post pair exists for any transition in document 67. No campaign membership result was upgraded from candidate/unknown.

## Automated validation coverage

Save tool tests cover identical files, single/multiple canonical deltas, troop slot and faction matrix differences, static absent parties, dynamic party ID matching/reordering, symbols and named slots, BigInt exactness, Float32 raw bit patterns, variable-length strings, filters while retaining the full report, Native `PARTIAL_MATCH`, Big Diff `MISMATCH`, invalid-save rejection, input hash preservation, new output paths, and refusal to overwrite a source save. Unsafe symbolic interpretation is surfaced as a warning; the full canonical data diff remains available for forensic inspection.

Political readiness tests cover all four transition definitions, present-but-unproven references, unresolved membership capability, MISMATCH/UNKNOWN and unknown action IDs. The report cannot produce mutation paths or executable plans.

Save comparison does not convert synthetic deltas into gameplay evidence. No mutation was applied to the original fixture. No new UI or political Game Action was enabled. No `IN_GAME_VERIFIED` status is claimed.

## Big Diff browser regression

The first final full suite reproduced the previously noted Big Diff grouped-inspector delay: **189/190** tests passed, with the grouped multi-record open/edit scenario timing out inside the unchanged 15-second Playwright action timeout. An isolated run reproduced the same grouped-window path at a different action (first open, then Tab after editing), pointing to synchronous shared-property rendering and rerender work rather than the political changes. `src/js/app.js` now defers grouped shared-property rendering to the next animation frame, cancels stale queued renders by generation, and retains the prior per-record deferred rendering. No test timeout was changed and no test was removed. The focused scenario then passed with its unchanged timeout (176.1 seconds for the entire large-save flow). The final full result below includes the fix.

## Final regression result

- `npm run build` succeeded and regenerated the standalone single-file `index.html` distribution for `file://` use.
- `node --test --test-concurrency=1 tests/*.test.js` passed **194/194**, with zero failures, skips or cancellations (702,451 ms).
- Big Diff grouped-inspector regression passed in the full suite (122,455 ms); existing Chromium, Firefox and WebKit `file://` tests passed.
- New comparison/readiness tests passed as part of the full suite, including Native `PARTIAL_MATCH`, Big Diff `MISMATCH`, invalid save input, hashes, and overwrite protection.
- The original Native fixture hash remained `bc1dcf30539d5455981c51cd0f39d7fc042c549e44e7e284b945441f037259c8`; the comparison tests also verify the Big Diff fixture hash is unchanged.
- No real transition save pairs or game runtime validation were available. No political mutation or `IN_GAME_VERIFIED` status was added.

## Open dependencies and WP-04.5 readiness

- **Lord transfer:** needs no-fief and property-bearing campaign pairs, ownership/bound-village evidence, and AI/runtime checks. The complete transition touches the future WP-05 ownership/settlement dependency area.
- **Player membership:** needs independent, mercenary, vassal, and ruler transition pairs; distinct join/leave and fief-retention branches. Political campaign service/global-state handling may depend on WP-06-level campaign infrastructure if later introduced.
- **Companion promotion:** needs a genuine promotion pair and evidence for dynamic party creation, lord slots, faction, relations and fief. Party/ownership dependencies overlap WP-05.
- **Marshal/ruler changes:** need actual script-route pairs proving the full persistent write set; source-only discovery is insufficient.
- **Engine and diplomacy:** engine faction relation scaling and the war/peace state model remain separate unresolved work; they are not inferred from raw relation floats.
- **In-game validation:** every political transition needs a real Warband runtime check before claiming gameplay-equivalent behavior.

WP-04.5 can begin evidence collection and review using the comparison CLI and protocol. It is not ready to expose political mutation actions until those campaign fixtures and invariant checks exist.

