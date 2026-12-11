# WP-04.3 — Ruler and Marshal Mechanics

## Marshal

Native Module System 1.171 defines `slot_faction_marshall` in `module_constants.py` and the save stores it as a faction slot. `module_scripts.py`'s `appoint_faction_marshall` writes this slot, but also handles old and new marshal parties, party marshal flags, relationship/reputation effects, and campaign/quest behavior. Calls are made from political/dialog and campaign flows with additional preconditions.

A saved marshal reference can be read by Kingdom Resolver. It does not by itself prove the referenced troop's current membership. The current UI distinguishes assigned, unassigned, absent and invalid states. Directly changing only the faction slot would leave related party and campaign state inconsistent; both `kingdom.assignMarshal` and `kingdom.removeMarshal` remain unavailable.

## Ruler

Native stores a faction leader in `slot_faction_leader`; the identity is resolved through the faction's save slot and compiled troop namespace. The source's leadership changes occur as part of rebellion/kingdom-transition scripts and dialogs. The relevant flows coordinate the faction leader/state, troop membership and occupation, party/territory context, campaign AI and player political state where applicable. Replacing the slot alone is not a verified ruler transition.

`kingdom.replaceRuler` is not registered. Inactive player supporters factions with a player leader are not interpreted as active kingdoms. A lord's faction remains a candidate where membership evidence is conditional; no ruler-specific relationship write is inferred from it.

## Open evidence needed for future enablement

- Paired real saves around marshal assignment/removal and ruler transition, from the same campaign and module.
- The before/after values for faction leader/marshal/state, candidate and confirmed troop membership, troop occupation/party, party marshal state, ruler/lord relations, issue/quest state, fiefs, and player political globals.
- In-game checks for AI army behavior, marshal election/campaign consequences, notifications and quest state.
- Separate verification for each transition type and player/NPC variants.

Source-only analysis and parser round-trip do not validate runtime campaign consequences. No political transition action was added in WP-04.3.
