# WP-08.1 — Character Advanced Editing

**Status: IN_PROGRESS.** Added `character.setSkill` for eligible Native hero targets. It accepts a defined non-reserved skill field from the Native profile and writes exactly its existing four-bit save value (0–15). Player/generic-target eligibility continues through `evaluateCharacterEditEligibility`; soldiers/system troops and unsupported profiles are rejected. The Character Management detail view offers a skill selector and preview/apply/cancel using the shared Game Action flow.

The action is a direct stored-field edit only. It does not spend skill points, validate attribute or level prerequisites, recalculate level/experience, update party stack experience, execute scripts, or claim in-game behavior. Reserved skill fields remain read-only. Proficiency float fields, level/header synchronization, XP, health, character rename conditional fields, face/gender and personality remain separately unresolved; OE-08 stays OPEN.

Focused `tests/nobility-kingdom-actions.test.js` passed **5/5** and `tests/character-management-ui.test.js` passed **2/2**. Skill change test verifies preview immutability, a single exact path, serialize/reparse, undo/redo and reserved/range rejection. `npm run build` succeeded; final serial suite passed **237/237** (971.1 seconds).
