# WP-06.4 — New Stacks, Recruitment, Upgrade & Party Lifecycle

**Status: DONE_WITH_LIMITATIONS (research/decision).** Current schema can serialize existing `TroopStack` rows and supplemental `PlayerPartyTroopStack` records, but repository fixtures contain one Native snapshot and one Big Diff snapshot. They do not provide controlled before/after captures for recruitment, troop upgrade, prisoner recruit/release, new stack creation, dynamic party creation/removal, ID reuse, or party transfer.

WP-06.3 proves only direct count/wounded writes against existing rows. It does not establish defaults for newly appended rows, capacity, experience/upgradeable supplemental values, linked party/map/event/AI references, or safe removal and ID allocation. Consequently no action is registered for adding/removing stacks, recruitment/upgrades, prisoner transitions or party lifecycle. Existing raw schema editing remains user-controlled; the semantic UI does not fabricate those operations.

Required evidence to revisit: paired native game saves before and after each operation, plus an unchanged control save; game/module version and hashes; comparison of party rows, supplemental stack rows, all references to affected party IDs, and unrelated bytes; then load/export validation in the game. OE-04 and runtime OE-10 remain OPEN. WP-04.4 political transfer dependencies remain tracked in OE-01.
