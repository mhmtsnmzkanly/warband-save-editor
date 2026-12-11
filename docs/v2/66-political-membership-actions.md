# WP-04.4 — Political Membership Actions

## Available behavior

No new political mutation is executable in this package. The existing semantic actions (character data, relationships, faction stored relations and supported settlement relations) remain governed by their existing action-specific validation. None performs a kingdom transfer or membership transition.

`src/js/game/actions/political-readiness.js` adds `listPoliticalTransitionReadinessDefinitions()` and `evaluatePoliticalTransitionReadiness(...)`. The latter is a read-only dependency report for `politics.transferLord`, `politics.playerJoinKingdom`, `politics.playerLeaveKingdom`, and `politics.promoteCompanion`. Its `executable` field is always false; it emits no paths and does not register an action. A structurally present troop/faction does not satisfy membership evidence.

| Proposed operation | State | Why blocked |
|---|---|---|
| Lord faction transfer | Blocked | No before/after pairs, membership proof, property/party dependency map validation, or runtime validation. Native script changes many records and campaign state. |
| Player joins kingdom | Blocked | No independent/mercenary/vassal/ruler transition coverage; Native changes globals, fiefs, spouse, relations, quests, prisoners and AI. |
| Player leaves kingdom | Blocked | Keep-fief and return-fief paths differ; no campaign pairs and membership state ambiguity. |
| Companion promotion | Blocked | No complete single promotion script or validated party/fief/occupation write set; no transition fixture. |
| Marshal assign/remove | Blocked | Native script changes party marshal flags and relationship/political effects beyond the faction slot. |
| Ruler replacement | Blocked | Context-specific succession/rebellion effects and dependent state have not been validated. |

Native profile stays `PARTIAL_MATCH`. `MISMATCH`/`UNKNOWN` remain unavailable. Source verification is not save verification, and controlled serialization alone would not prove a valid game transition.

## Plan and transaction boundary

The readiness report intentionally is not an Action Plan. It may list missing dependencies but cannot be executed, cannot bypass action registry capability checks, and does not alter EditorSession history, dirty paths, or model state. An eventual political transition must first define a complete, evidence-backed write set and invariants; only then can the existing planner/atomic transaction path be used. A partial troop faction assignment is not an acceptable fallback.

