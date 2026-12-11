# WP-05.1 — Settlement & Ownership Resolver

## Implemented query layer

`src/js/game/resolvers/settlements.js` reuses `createKingdomResolver()` and provides unique present Native kingdom-family center listings, optional center type/faction/owner filters, center lookup, owner-scoped listings and player-owned owner-link candidates. It aggregates absent center records and the existing static/dynamic-type and owner-faction conflict reports without silently choosing or repairing either side. Village bound-center links, owner sentinels and source paths remain on each resolved territory row.

This is a query layer, not an independent source of truth: ownership remains a conditional saved `slot_town_lord` troop reference, territory association remains `Party.faction_id`, and player-owned means only that the saved owner link references `trp_player`. These fields do not establish Native membership or transfer validity.

## Explicit coverage limits

The first iteration covers only present centers within the Native town/castle/village symbol ranges associated with kingdom-family faction IDs. Non-kingdom center factions and other party groups are out of coverage; results state this limit. Garrison and prisoner stacks depend on WP-06. Prosperity/wealth, siege, recruitment and economic interpretation are not exposed as resolved values. No owner/faction consistency repair or ownership action is available. The existing fixture's 22/48/110 values are a regression check only, not a hard-coded result.

**Status: DONE_WITH_LIMITATIONS.** Odaklı resolver testleri dinamik sayı, tekilleştirme, sahip/oyuncu sorguları ve açıkça unavailable alanları doğrular. Kapsam, tüm parti/merkez grupları için genellenmiş değildir; daha ileri alanlar için kaynak/fixture doğrulaması gerekir.
