# WP-04.5 — Diplomacy Resolver & Actions Review

## Findings

The existing resolver/UI exposes the two saved faction-matrix directions independently, preserves asymmetry, reports symmetry, and labels the values as raw Float32. The Kingdom Diplomacy view does not map the sign or magnitude to war, peace, alliance, or truce. The existing faction-pair actions are direct writes of both selected entries, bounded to the observed Native fixture range `[-1, 1]`; their plans explicitly state that they do not run `set_relation` or campaign side effects.

The locally available compiled module fixture contains a faction-relations report and siege-related menu data, and the prior Native source investigation is recorded in docs 45 and 53–69. Neither those static call sites nor a save snapshot establishes persisted war/peace/truce state, engine relation scaling, event/history logs, AI consequences, or a complete transition write set. No genuine before/after/control transition fixtures are available. Player faction and supporters faction remain separate records; current player political membership is not sufficiently established to combine them.

## Capability decision

No `diplomacy.declareWar`, `makePeace`, `createTruce`, or `endTruce` action is registered. Existing direct faction-pair edits remain available under their original profile, fingerprint, schema, range, preview, transaction, and undo gates. They are not gameplay-equivalent diplomacy operations. There is no Native alliance state added.

## Closure

**DONE_WITH_LIMITATIONS.** Resolver/UI evidence boundaries and existing direct-write behavior meet this package's safe scope. OE-02 remains OPEN for relation scale and genuine war/peace/truce before/after/control captures; OE-10 remains OPEN for in-game validation. No `IN_GAME_VERIFIED` claim.

Evidence references: `docs/v2/45-faction-relationship-write-evidence.md`, `docs/v2/55-kingdom-territory-relations.md`, `docs/v2/57-kingdom-management-ui.md`, `docs/v2/59-kingdom-management-action-readiness.md`, and `docs/v2/69-mie-political-transition-reassessment.md`.
