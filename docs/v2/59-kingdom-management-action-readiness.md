# WP-04.2 — Political Action Readiness

WP-04.2 is read-only. Resolver readability is not a write grant. Every future action needs its own Native source evidence, save-path mapping, eligibility checks, transaction plan, rollback tests, and save reparse tests. The existing Native fixture remains `PARTIAL_MATCH`; that status alone grants no political write permission.

| Future action | Current readiness | Evidence still required before enabling a write |
|---|---|---|
| Lord–ruler relation edit | Not ready | Confirmed current lord membership/ruler edge across campaign states; decide whether the action edits only stored pair values or reproduces Native gameplay side effects; verify both slot paths and target eligibility. General character-pair actions remain separately governed by their existing rules. |
| Marshal assignment | Not ready | Real appointment before/after saves; confirm all persistent changes in `appoint_faction_marshall`, including party flags/relations and invalidation of a former marshal; validate ruler/state/eligible lord requirements. |
| Ruler replacement | Not ready | Real succession/election/abdication cases; enumerate all persistent faction leader, political, party, relation, quest, and campaign references affected by relevant Native scripts. |
| Kingdom name editing | Not ready | Identify authoritative saved name/banner fields and script/UI references; validate encoding/length and player-supporters versus NPC kingdom behavior with real saves. |
| Lord faction transfer | Not ready | Paired campaign saves for `change_troop_faction`; enumerate persistent effects on marshal status, occupation, titles, parties, fiefs, villages, ladies, prisoners, quests, relations, and AI state. |
| Player kingdom membership | Not ready | Before/after saves for joining, leaving, independent rule, and founding a kingdom; prove the relationship among `players_kingdom`, player/supporters faction states, player troop faction, center ownership, spouse, diplomacy, and quests. |
| Companion promotion | Not ready | Before/after promotion saves; determine all changed occupation, faction, troop slots, party/army, title, equipment, relation, and political state. |

Current source evidence and gaps are documented in [53-kingdom-political-membership-evidence.md](53-kingdom-political-membership-evidence.md) and the Resolver contracts in [54-kingdom-resolver.md](54-kingdom-resolver.md). Required real campaign transition fixtures are listed in [14-required-fixtures.md](14-required-fixtures.md). No action in this table is made available by WP-04.2.
