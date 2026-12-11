# WP-02.2 — Player Resolver Validation

## Fixture and profile scope

Fixture: `tests/fixtures/native_sav_and_module/sg00.sav`, game version 1174, module version 0, 3,052,790 bytes. It is opened with the compiled Native-labeled module fixture and bundled `tests/fixtures/native_sav_and_module/Native.wmmx`. Compatibility remains `PARTIAL_MATCH` because module.ini says `Calradia` while WMMX says `Native`; the resolver preserves this limitation and returns `CONDITIONAL` values. The profile is not promoted to a full match. Big Diff / Diplomacy_4.litdum resolves `MISMATCH`, and its Native player resolver is unavailable.

## Observed player output

```json
{
  "identity": {"troopIndex": 0, "symbolicId": "trp_player", "displayName": "LunaGPT6", "party": {"index": 0, "symbolicId": "p_main_party"}},
  "gold": 280,
  "attributes": {"strength": 9, "agility": 7, "intelligence": 9, "charisma": 9},
  "points": {"attribute": 0, "skill": 0, "proficiency": 0},
  "levels": {"troop": 1, "header": 1},
  "experience": 207,
  "storedHealth": 48,
  "renown": "100n",
  "honor": "3n",
  "rightToRule": "0n",
  "playersKingdom": "0n"
}
```

The returned API uses BigInt for 64-bit slots/global values; the JSON-formatted example uses strings only to display those values. It also includes skills/proficiencies with profile IDs and field paths, name-source candidates, field evidence/capability status, and warnings. The raw faction reference resolves to `fac_player_faction`; it is not asserted as the current kingdom. `players_kingdom=0n` remains uninterpreted.

Inventory resolves 96 serialized records and 2 occupied records at slots 7/8; 94 `item_kind_id=-1` records are empty under the observed Native sentinel. `itm_no_item` at kind 0 remains a separate occupied/static item reference. Equipment returns ten schema fields; `disable_food_slot=1` is reported as configuration only. Item `_1`, usable capacity and runtime equipment behavior remain unknown.

## Negative and freshness coverage

`tests/player-resolver.test.js` covers missing player/party symbols, absent optional party, missing player stack, Big Diff mismatch, unknown profile, missing WMMX, missing inventory, short slot arrays, missing global variable, invalid item index, level disagreement and profile table order mismatch. It verifies namespace-specific references, slot bounds, capability-gated slot reads, `BigInt`, no edits/history/dirty state/serialized byte changes from resolver queries, and live changes after EditorSession apply/undo/redo. Context manager replacement invalidates resolver instances tied to the previous save.

The Native fixture's `itm_no_item` compiled display string is `INVALID_ITEM`; its symbolic ID and index are retained, and no user-facing label is synthesized. Source/module definition text remains untrusted text data.

## Validation result and remaining limits

Before changes, the full suite passed 89/89. New player/inventory resolver tests pass 12/12. Final `npm run build` succeeded and the combined suite passed 101/101. Existing byte-roundtrip, browser `file://`, EditorSession and worker export tests remain part of the regression suite. No save schema, serializer or fixture bytes were changed; no game runtime was used.

Player-focused UI or an opt-in extension can consume `createResolverContextManager()`, `createPlayerResolver(context)` and `createInventoryResolver(context)`; the app publishes the APIs via `resolver:ready`. Consumers must preserve `CONDITIONAL` status and source limitations. No Player UI, inventory editing, or Game Action was added. Future work still needs in-game verification for mechanics, alternate Native versions, tested mod profiles, usable capacity/item amount, item hit point semantics, and player faction/kingdom interpretation.
