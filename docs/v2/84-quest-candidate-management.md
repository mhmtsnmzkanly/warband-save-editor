# WP-07.4 — Quest Resolver & Management

**Status: DONE_WITH_LIMITATIONS.** Added a Native-gated `createQuestResolver().listQuests()` query and Player > Quests view. It displays saved progression, number, start date, title/text and giver fields. Compiled quest identity is shown only as an index-paired candidate: the Native compatibility profile does not fingerprint the quest ID table. The giver troop link is a conditional candidate when the troop index resolves.

The resolver never maps progression to active/completed/failed, deadline or reward semantics. No start/finish/cancel/reward action is provided. Big Diff and UNKNOWN profiles receive no Native quest labels. Tests cover Native candidate preservation and incompatibility blocking; the Chromium Player-management test navigates to the quest view.

OE-09 requires genuine quest transition/control saves to establish lifecycle and side effects; OE-10 requires game load/resave validation. Raw quest records remain available through Data Explorer.
