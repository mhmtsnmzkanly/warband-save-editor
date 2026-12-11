# WP-06.3 — Existing Stack Actions

**Status: DONE_WITH_LIMITATIONS.** The action layer exposes direct edits to an existing party stack's `num_troops` and `num_wounded_troops` fields. It requires matching Native party/troop tables, a present party, an existing row and a valid compiled troop reference. Hero stack counts are blocked; wounded counts cannot exceed total counts; no-op and malformed values are rejected. No stack row is created or removed, and no recruitment, upgrade, transfer, prisoner, battle or party lifecycle behavior is claimed.

`tests/party-stack-actions.test.js` proves a one-field count change, save round-trip, undo/redo, invalid/wounded bounds, hero count blocking, absent-party blocking and Big Diff blocking. `npm run build` and focused party resolver/action tests passed (6/6).

The Army screen presents the before/after proposal and Apply/Cancel controls. Chromium confirms the change updates the displayed canonical value, creates one Undo entry and restores the original on Undo. The final serial suite passed **232/232** (713.5 seconds), and `npm run build` succeeded. Broader transfer, remove, new-stack and gameplay lifecycle actions remain unavailable and tracked in OE-04.
