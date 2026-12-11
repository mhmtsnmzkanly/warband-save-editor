# WP-07.2–07.3 — Enterprises & Economy UI/Actions

**Status: DONE_WITH_LIMITATIONS.** Player > Enterprises displays conditional Native candidate rows from the enterprise resolver: center name/kind, owner candidate, produced-item candidate, and raw slot values. It states that the rows do not establish active business state and that zero is not interpreted as an inactive sentinel. No financial total, income forecast or action is exposed.

The repository fixture has no confirmed active enterprise. Native source references and slot labels do not establish which raw values indicate absence, that owner party ownership implies enterprise ownership, or the complete persistent changes for establish/close/production/payment transitions. Direct enterprise actions remain unavailable. Focused enterprise resolver tests passed 2/2; Chromium verified the UI navigation along with the Army action preview/apply/undo flow. Final serial regression passed **236/236** (986.2 seconds).

OE-05 requires active-enterprise before/after/control captures covering enterprise type, production, balance, input/output price and settlement ownership; OE-10 requires in-game load and resave validation. The economy view intentionally shows no aggregate unless units and semantics are established.
