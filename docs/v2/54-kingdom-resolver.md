# WP-04.1 — Kingdom Resolver

## API and boundaries

`createKingdomResolver(context)` is exported from `src/js/game/resolvers/index.js`. It is a read-only resolver using the current Resolver Context snapshot, Native Profile, Character Resolver, Player Resolver, Relationship Resolver, shared namespace references and `EditorSession`'s canonical game object. It has no DOM, Lime CSR or UI dependency, creates no copied save model, and does not cache mutable derived data. Replacing the context invalidates old instances.

API:

- `classifyFaction(reference)` / `listFactions(filters)` — Native faction category and stored state.
- `listKingdoms(filters)` / `getKingdom(reference)` — kingdom-family identities and a composed summary.
- `getRuler(reference)` / `getMarshal(reference)` — explicit faction slot references, independently validated in the troop namespace.
- `getMembers(reference)` — confirmed and candidate membership buckets plus counts. `confirmed` intentionally remains empty under current evidence.
- `getTerritories(reference)` — static center candidates checked against save presence, dynamic party type and current party faction; owner and bound center stay separate.
- `getRelationships(reference)` — raw two-direction faction matrix values for other Native kingdom-family entries.
- `getRulerRelationship(troopReference)` — conditional candidate chain through stored faction candidate, leader and existing Relationship Resolver.
- `getPlayerPoliticalStatus()` — separate stored political signals; zero `players_kingdom` remains unknown.

Results use shared resolver statuses (`RESOLVED`, `CONDITIONAL`, `UNAVAILABLE`, `INVALID_REFERENCE`, `UNKNOWN`, `UNSUPPORTED`) and retain source paths, evidence and limitations where applicable. Missing slots are never defaulted to zero; negative sentinels do not become entity references.

## Classification and state

Native faction family boundaries are resolved by compiled symbols `fac_player_supporters_faction` and `fac_kingdoms_end`; NPC kingdom boundaries use `fac_kingdom_1` and `fac_kingdoms_end`. No faction numeric index or name is hard-coded in resolver logic. `fac_player_faction` is distinct and outside the kingdom family. The supporters faction is a special kingdom-family identity, not automatically an active player kingdom. Non-kingdom/system factions remain visible through `listFactions`, not `listKingdoms`.

State values come from the Native profile: 0 active, 1 defeated, 2 inactive, 3 inactive rebellion, 4 beginning rebellion. Unknown values remain `UNKNOWN`. Territory count does not determine defeated status. Classification and state are separate: for example an inactive player-supporters faction remains that faction class and has an inactive state.

Compiled faction flags are currently unavailable because `factions.txt` parsing exposes symbolic IDs and names only. The resolver reports that limitation instead of inventing flags.

## Ruler, marshal and membership

Leader slot 11 and marshal slot 8 are read through profile mappings. `-1` is exposed as an explicit unassigned sentinel; absent slot, malformed value and invalid troop reference have different results. A valid leader link does not by itself imply an active player kingdom. The Native fixture has player as inactive supporters-faction leader, which is retained as a link plus an inactive-state warning.

The module parser reads static troop faction from `troops.txt` token 7, verified against `process_troops.py` source tuple field `troop[6]`. The save troop's `inventory.faction_id` is a separate stored candidate. The resolver never upgrades either one to confirmed political membership based only on identity, occupation, faction, party or fief. A lord with matching save faction is in `candidates`; a matching static faction may be reported as an original-member candidate. The count of confirmed members is zero because transition-pair evidence is absent, not because a kingdom is asserted lordless.

`getPlayerPoliticalStatus()` cross-reports the Player Resolver identity, stored troop faction, `players_kingdom`, player faction, supporters faction, and linked faction state/leader. `players_kingdom = 0` yields `UNKNOWN`, not independent. Nonzero values remain candidate political states unless campaign evidence supports more.

## Capability and compatibility behavior

The Native fixture's compatibility stays `PARTIAL_MATCH`. Resolver semantics are blocked for `MISMATCH` and `UNKNOWN`, and required faction/party/troop evidence must exist for the relevant query. Capability declarations keep membership and player political status at `NEEDS_RESEARCH`; territory, state, leader, marshal and relationship reads are conditional. These are read-only capabilities only; this work adds no political write permission.

The detailed Native evidence and available transition fixtures are listed in [53-kingdom-political-membership-evidence.md](53-kingdom-political-membership-evidence.md). No `IN_GAME_VERIFIED` evidence is assigned.
