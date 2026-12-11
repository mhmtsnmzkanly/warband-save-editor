# MIE-04 — Slot & Reference Analysis

## Durum

**DONE_WITH_LIMITATIONS.** `parseModule()` now exposes an initial read-only slot-use inventory from operation IR. The code recognizes source-declared `*_set_slot`, `*_get_slot`, `*_slot_eq` and `*_slot_ge` families, retaining namespace, entity scope, fixed/dynamic slot index, access type and source examples. No inferred label enables writing.

## Current behavior

- Key identity is namespace + entity scope + fixed slot index. Troop slot 22 and faction slot 22 are separate records; separate constant entity IDs are not merged.
- Literal fixed indices are grouped. Register/local/global indices remain unresolved and are summarized by expression with bounded source examples. Negative or out-of-range slot tokens remain unresolved.
- Writes/compares retain observed value representation. Possible literal/enum/flag/reference/bitfield/fixed-point/sentinel categories are explicitly candidate lists only. `-1` occurrences are counted as sentinel candidates, not interpreted.
- Conflicts where one scoped slot has multiple observed value representations are reported. Direct read-to-write dataflow links are emitted only when source/destination operands and operation arities are known. Exact Native `assign` copies and 31 source-verified arithmetic/transform operations can carry a tracked slot read; unsupported arity, ambiguity or an unmodeled operation invalidates the trace. Transfer records retain raw operands, token spans and the 1.171 registry signature source. These links are static evidence, not runtime taint proof or computed values.
- The operation IR annotates branch/loop boundaries and `call_script`. Current analyzer `mie-09.5` clears tracked reads on each such boundary and reports barrier totals. It also applies destination-only invalidation for nine exact source-verified clobber operations whose destination roles are absent from the registry. Unsupported arity clears all tracked values with a diagnostic. This does not resolve paths or arbitrary script side effects.
- Destination-role audit: 318 registry entries declare a destination operand; all 318 positions matched among the 954 source signatures extracted from bundled 1.171 `header_operations.py`. The initial reverse check found 17 source-declared destination positions absent from registry roles. Later review of source aliases added one operation in MIE-09.3 and six in MIE-09.4, bringing the cumulative reviewed set to 24 positions: 15 exact `assign`/transform tracking rules and 9 destination-only clobbers. The bounded exact-name scan found 34 candidates requiring direct review; six had documented destination signatures. Tests pin the expected header line for each clobber rule; no complete engine-side-effect claim is made.
- A fresh bounded scan of same-line 1.171 signatures that explicitly contain `<destination>` yielded five apparent candidates outside the registry-role/rule set. Four are setter declarations whose comments incorrectly name the corresponding getter and are excluded as ambiguous. The fifth is the `store_faction_of_troop` alias for opcode 2173; operation IR resolves that ID to `store_troop_faction`, which already declares operand 0 as destination. No additional safe rule was found. This scan does not cover undocumented or multiline engine effects.
- Per-slot and dynamic-group examples are bounded to eight. Source rows and operation IR remain available separately.

## Compiled module evidence

The analysis used complete local Native required tables plus the five Native operation tables, and the full 33-table Warband Cultures validation set. See [MIE-02 hashes and revisions](MIE-02-compiled-table-validation.md); neither tree's slot analysis imported WMMX slot meanings.

| Module | Operations | Recognized slot operations | Fixed scoped slot groups | Dynamic slot uses/groups | Direct slot flows/groups | Conflicted groups |
|---|---:|---:|---:|---:|---:|---:|
| Native | 71,895 | 8,001 | 2,987 | 561 / 99 | 138 / 94 | 172 |
| Big Diff | 14,382 | 1,501 | 453 | 37 / 15 | 22 / 17 | 21 |
| Warband Cultures | 88,436 | 8,443 | 3,109 | 669 / 105 | 152 / 105 | 187 |
| Economy Mod | 79,889 | 7,889 | 2,938 | 527 / 86 | 145 / 99 | 156 |

Truncated slot operations remain diagnostics and do not get fabricated slot indices. The measurements show execution across four compiled inputs and preserve mod-specific namespaces/scopes; they do not prove every call path or runtime effect.

## Validation and remaining work

- The current analyzer also follows an exact Native `assign` copy between register/global/local operands. A chained read → assign → write test maps the flow endpoints; malformed three-operand `assign` is diagnosed and clears tracked flow. Signature evidence is the bundled Warband Module System 1.171 `header_operations.py` declaration `(assign,<destination>,<value>)`.
- `node --test tests/module.test.js`: **35/35 passed** after adding namespace separation, fixed/dynamic index handling, sentinel candidates, value conflicts, source-located direct-flow evidence, and unknown/mismatched-operation flow invalidation.
- `npm run build`: successful after current MIE-04 changes. Package-close `node --test --test-concurrency=1 tests/*.test.js`: **216/216 passed** (506.1 seconds).
- Current focused `tests/module.test.js` passes **60/60**; final full serial regression after the external version-1165 audit passed **266/266** in **496.994 seconds**. The build remains 1,343,194 bytes (SHA-256 `d322e773c1b50ee7ff7d6c95088f2bf8dc5d8225a18cae59f6115c04d13a35af`). Analyzer `mie-09.5` persists bounded transfer paths, clears tracked reads at branch/loop/call boundaries, and targets nine source-verified destination clobbers. Barrier counts for Native, Big Diff, Cultures and Economy Mod are 19,606 / 3,920 / 23,050 / 20,910. The latest complete Cultures and Economy Mod dictionaries measure 27,470,691 / 25,759,598 bytes and 1,907,039 / 1,780,500 expanded nodes; both round-trip byte-identically. Native validation includes five operation tables and lacks 12 optional tables; Big Diff lacks all 17. Native/Big Diff dictionary metrics at this checkpoint were not rerun against complete current trees; see the dated records in `MASTER_PROGRESS.md` and OE-13.
- Remaining limitations: barrier clearing is conservative rather than path-sensitive; most operation-specific side effects and arbitrary call effects remain unmodeled. The earlier estimate of 100 source-unmatched registry definitions came from a coarse extraction pass and is not a current count. A later bounded exact-name scan found 34 candidates; direct source review identified six documented destination signatures, now covered by the nine source-verified clobber rules. The other candidates have not been proven to lack source documentation. Transfer values are not evaluated; candidate value types remain unverified. No result grants save mutation capability. Broader version/runtime validation remains open.
