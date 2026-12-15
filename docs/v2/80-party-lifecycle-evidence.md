# WP-06.4 — New Stacks, Recruitment, Upgrade & Party Lifecycle

**Status: DONE_WITH_LIMITATIONS (research/decision).** Current schema can serialize existing `TroopStack` rows and supplemental `PlayerPartyTroopStack` records, but repository fixtures contain one Native snapshot and one Big Diff snapshot. They do not provide controlled before/after captures for recruitment, troop upgrade, prisoner recruit/release, new stack creation, dynamic party creation/removal, ID reuse, or party transfer.

WP-06.3 proves only direct count/wounded writes against existing rows. It does not establish defaults for newly appended rows, capacity, experience/upgradeable supplemental values, linked party/map/event/AI references, or safe removal and ID allocation. Consequently no action is registered for adding/removing stacks, recruitment/upgrades, prisoner transitions or party lifecycle. Existing raw schema editing remains user-controlled; the semantic UI does not fabricate those operations.

Required evidence to revisit: paired native game saves before and after each operation, plus an unchanged control save; game/module version and hashes; comparison of party rows, supplemental stack rows, all references to affected party IDs, and unrelated bytes; then load/export validation in the game. OE-04 and runtime OE-10 remain OPEN. WP-04.4 political transfer dependencies remain tracked in OE-01.

## Direct roster edits (2026-12-15)

The earlier decision above concerns gameplay scripts. The direct editor planner uses Native 1.171 module_constants.py soldiers_begin/end, header_troops.py upgrade/upgrade2 and process_troops.py header fields 8/9. module_scripts.py game_get_party_companion_limit gives 30 + 5 × leadership + charisma + truncated renown/25. game_get_upgrade_cost uses level bands. Direct transfers spend no money and require zero stack experience and zero upgradeable count on affected existing rows. They move healthy members only. New supplemental records use 32 zero appearance seeds as an explicit editor default. Natural appearance, gameplay costs and engine acceptance still need controlled saves. The planner rejects crossing the 32 supplemental row layout boundary.
