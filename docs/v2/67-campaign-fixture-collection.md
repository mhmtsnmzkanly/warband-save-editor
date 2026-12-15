# WP-04.4 — Campaign Fixture Collection Protocol

The workspace currently has one genuine Native-labeled campaign save and no before/after political transition pairs. Collect copies of saves; keep originals untouched. Record the game version, exact module folder/version, `module.ini`, WMMX metadata/version, date/time, campaign state, save file size and SHA-256 for every capture. Do not infer provenance from table counts or `module_version`.

## Controlled procedure

1. Use one campaign and one unchanged module version for the pair. Record profile compatibility and all table fingerprints.
2. Save immediately before the transition. Hash the file and keep it read-only.
3. If feasible, duplicate that starting save and let the duplicate advance the same time without performing the transition. This is a control for daily AI, RNG and campaign updates.
4. Perform only the named action. Avoid waiting, battles, quests, fief votes, or map travel unless intrinsically required; record unavoidable steps.
5. Save immediately afterward under a new name; hash it.
6. Run `tools/compare-saves.mjs` on before/after and control pairs. Preserve the unfiltered JSON. Use filters only as additional views.
7. Repeat from another equivalent starting state where practical. Record changed entity IDs and symbolic IDs, source paths, and whether a field change also occurs in the control.
8. Correlate observed fields with Native 1.171 call chains. Label source, schema, save, edit/reparse and in-game evidence separately.
9. Do not call a delta causal if it also appears in the control or if other campaign events occurred. A serialized result is not gameplay validation.

## Required experiments

| Experiment | Capture pairs and controls | Questions answered |
|---|---|---|
| NPC lord transfer, no fief | Same lord, known source/target kingdoms; before/after; control | Troop faction, occupation, party, relation, quest and campaign fields. |
| NPC lord transfer, property | Separate cases with town/castle and bound village; before/after/control | Center owner/faction, villages, linked party, old/new realm updates and marshal behavior. |
| Player joins kingdom | Independent, mercenary and existing ruler/vassal states separately | `players_kingdom`, homage, troop/main-party faction, supporter faction/state, relations, fiefs, spouse and quests. |
| Player leaves kingdom | Return fiefs and retain fiefs separately; vassal and mercenary states separately | `$players_kingdom`, homage, owner/faction, bound villages, player factions, relation matrix, spouse and quests. |
| Companion promotion | A companion with/without offered fief as Native permits; before/after/control | Occupation, faction, dynamic party identity/leader, relations, fief and AI state; preserve static companion identity. |
| Marshal assignment/removal | Known kingdom and candidate; before/after each; control | Marshal slot, old/new party flags, relations, political issue, logs and army behavior. |
| Ruler change | Capture the actual Native succession/rebellion route, not a raw editor change | Leader/state, occupation, marshal, membership, properties, party and AI/global changes. |
| Player faction activation | Existing inactive supporters case; before/after plus control | Active state, leader, name, `players_kingdom`, banner/oath globals, war, fiefs, allies and party data. |
| Diplomacy: declare war, make peace, conclude truce | Separate before/after/control captures for each action; record both faction IDs and campaign time | Directional faction relation cells, war/peace/truce state, events/logs, quests, AI and any delayed updates. Do not equate a relation change with diplomatic state. |
| Fief transfer | Separate town, castle and village cases; same-faction personal transfer and cross-faction transfer where available; include bound-village case and control | Center owner and faction, bound-center links, garrison party and stacks, faction relation, marshal/ruler and ownership globals. Record each linked entity ID. |
| Army composition and lifecycle | Separate join/leave, reinforcement, troop transfer, prisoner change and companion party/leadership cases; capture before/after/control for each | Dynamic party IDs, party type/faction/flags/leader candidates, troop and prisoner rows, supplemental player-stack records, references and unrelated-party changes. Do not infer capacity from one observed maximum. |
| Enterprise | Capture an active enterprise before and after a controlled production or ownership-related action, plus an unchanged control; repeat by enterprise type when possible | Enterprise type/state candidates, center, owner, balance, input/output, production and related globals. Record time elapsed and prices; do not attribute passive market changes without control evidence. |
| Inventory and equipment | Separate item acquisition, removal, transfer, equip/unequip and food-slot cases; capture before/after/control with item kind and modifier recorded | Serialized inventory entries, equipped fields, item `_1`, hit points, slot movement, globals and gold. Do not assume `_1` means quantity or hit points means durability; control for time, shops and scripts. |

For each experiment, retain source/module files or stable hashes as well as save hashes. If the action cannot be isolated, document the sequence and do not overstate causality. A hand-edited save may be useful as a parser test but is not a Native campaign fixture.


## Compare a transition with an unmodified branch

Take three saves from the same campaign and module. Start both branches from `before.sav`. In one branch perform the transition and save as `after.sav`. In the other, let the same time pass without performing it and save as `control.sav`. Keep the three files separate.

```sh
node tools/compare-saves.mjs --module Native --before before.sav --after after.sav --control control.sav --output campaign.json
```

Use a new output filename. The top-level differences and `control.differences` keep both complete comparisons. Check both compatibility sections, source hashes, required table fingerprint and optional WMMX digest first. The CLI includes local paths and save headers in the report. Keep it private.

| Field under `control.overlap` | Meaning |
|---|---|
| `actionOnly` | Changed only on the branch with the event. Other events can still be responsible. |
| `both` | The same path changed on both branches. Values can differ. |
| `controlOnly` | Changed only in the comparison branch. |
| `uncertain` | Repeated paths or unmatched or ambiguous dynamic party IDs. Inspect the records individually. |

Repeat with the next-day saves. The tool cannot establish campaign lineage or in-game persistence. Synthetic tests only verify the grouping algorithm.
