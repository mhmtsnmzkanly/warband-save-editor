# WP-07.1 — Enterprise & Economy Resolver

**Status: IN_PROGRESS.** Added a profile-gated `createEnterpriseResolver().listEnterpriseCandidates()` query. It reuses settlement coverage and reports each observed Native center's raw enterprise slots 137–142, produced-item index/symbol when resolvable, current owner/faction candidates and explicit unknowns. The resolver requires Native profile compatibility and matched party/item tables; Big Diff and UNKNOWN are unavailable.

The output class is always `CANDIDATE_ONLY`. The available save fixture's zero-valued slots do not prove an inactive sentinel. Native constants/source names and trigger/menu references identify slot labels, but the repository has no save containing a confirmed active enterprise or before/after production/finance pair. Owner links for a settlement do not establish enterprise ownership. No balances, income or totals are calculated and no action is exposed.

Focused `tests/enterprise-resolver.test.js` passed **2/2**. WP-07.2 should display these raw candidates with the uncertainty visible. OE-05 remains OPEN for genuine active enterprise and production/finance evidence; OE-10 remains OPEN for game runtime validation.
