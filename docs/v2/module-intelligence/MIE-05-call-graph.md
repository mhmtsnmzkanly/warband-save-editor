# MIE-05 — Script Call Graph & Data Flow

## Durum

**DONE_WITH_LIMITATIONS.** `parseModule()` now exposes a static `scriptAnalysis` summary from the compiled operation IR. Calls are resolved only when their operand carries the `script` tag and its numeric index exists in that selected module's compiled `scripts.txt` order. Other targets stay unresolved. No code is executed.

## Initial analysis

| Module | Compiled scripts | Analysis nodes | Static calls resolved | Unresolved calls | Recursive script components | Unknown operation rows |
|---|---:|---:|---:|---:|---:|---:|
| Native | 610 | 4,604 | 3,977 | 0 | 14 | 0 |
| Warband Cultures | 655 | 4,889 | 4,179 | 0 | 14 | 0 |

The Native run combined its complete local required-table set with the five compiled operation tables; Warband Cultures used the 33-table external tree. Source revisions and hashes are in [MIE-02 validation evidence](MIE-02-compiled-table-validation.md). A synthetic test separately verifies a dynamic local-variable target, out-of-range script index, recursion, condition identity and unknown opcode handling. Zero unresolved calls in these two modules is an observed fixture result, not a guarantee for custom engines or incomplete modules. Package-close `npm run build` succeeded; `node --test --test-concurrency=1 tests/*.test.js` passed **217/217** (548.8 seconds).

## Selected Native script observations

| Compiled script ID | Operations | Static calls | Slot operations (get/set/compare) | Unknown opcodes |
|---|---:|---:|---|---:|
| `change_troop_faction` | 183 | 12 | 10 / 20 / 14 | 0 |
| `give_center_to_lord` | 170 | 12 | 5 / 2 / 17 | 0 |
| `change_player_relation_with_troop` | 39 | 4 | 1 / 1 / 1 | 0 |
| `player_join_faction` | 93 | 7 | 3 / 6 / 3 | 0 |
| `player_leave_faction` | 67 | 7 | 4 / 2 / 4 | 0 |
| `troop_change_relation_with_troop` | 106 | 3 | 2 / 4 / 0 | 0 |

These counts come from the compiled IR and are dependency/field-use leads. They do not verify those compiled tables came from the checked-in Native source revision, nor do they establish exact campaign side effects.

## Current model and limits

- Per-script and per-container nodes summarize operation counts, tagged register/local/global read/write candidates, slot operation effects, calls, unknown opcodes and operations located in a parser `conditions` block.
- Each aggregate node counter now retains contributing source-file counts: total operations, calls, unknown opcodes, condition operations, slot-operation effects, and each tagged operand read/write/unclassified category. These file-level counts make summary dependencies inspectable without storing one dependency object per operation; per-call examples and source positions remain available. The maps are deterministic and distinguish the same analysis node's different input table files.
- Slot data flow traces a read result through a source-defined Native `assign` copy and 31 exact source-verified arithmetic/transform forms to a later slot write. Sampled flow examples retain transfer identity/source, signature source, raw operands and token spans. Traces are capped at the last eight transfers and expose total/omitted transfer counts. Unsupported arity and multiple tracked arithmetic inputs invalidate or diagnose the trace. The analyzer also invalidates a tracked destination for nine exact source-verified clobber operations and clears tracked reads at marked branch, loop and script-call boundaries. It does not compute values, model paths, or capture complete operation/call side effects; results are bounded static evidence, not full data flow.
- Validation: static call-analysis fixtures assert per-file operation/call/unknown/condition/operand-source counters across `scripts.txt` and `triggers.txt`; slot-flow fixtures cover copies, all 31 exact source-defined transforms, nine clobbers, source token spans, omitted-count behavior, malformed arity and ambiguity. Portable dictionary tests verify compact-span round-trip and analysis/module-file/engine-registry provenance. Current analyzer cache version is `mie-09.5`; current focused module tests passed **60/60**. Latest full serial regression and rebuilt artifact are recorded in `docs/v2/MASTER_PROGRESS.md`.
- The graph includes recursive strongly connected components among compiled script nodes. Script call arguments are preserved as a count and raw operands on each call edge; parameter semantics are not inferred.
- Operand summaries depend on source-header roles. Calls/operations with missing or mismatched signatures can lose read/write detail. Engine effects, indirect control flow, branch reachability, loops and runtime side effects are not fully analyzed.
- Only the chosen Module System 1.171 script tag encoding is resolved. A mod compiled with another engine/version may encode targets differently; such results should remain unknown until version evidence exists.
- All output is evidence only. It does not grant a save-edit action or establish gameplay-equivalent behavior.
