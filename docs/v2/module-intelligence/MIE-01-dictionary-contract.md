# MIE-01 — ModuleDictionary contract

## Status

**DONE_WITH_LIMITATIONS.** The versioned in-memory envelope and replaceable metadata-provider contract are implemented. WMMX remains supported through a compatibility adapter. This package does not yet generate a dictionary from compiled module definitions.

## Existing contract inventory

`parseWmmx()` returns `moduleName`, `version`, `types`, `groups`, `slotSets`, `getSlotsFor()` and `getSlotAt()`. The browser property editor, validation, profile compatibility checks, save worker, resolver context, tests and extension-visible module object rely on some of these fields. The parser and serializer themselves do not require WMMX to read or write save records; validation and UI enrichment only use metadata when present. Native profile compatibility uses WMMX identity as one non-decisive signal.

The module loader parses the required compiled entity tables independently and sets `module.metadata` to `null` when WMMX is absent. Save parsing/serialization consumes the raw module tables and record schemas. `module.dictionary.metadataProvider` now offers a source-neutral read interface; legacy consumers can continue using `module.metadata` unchanged.

## Contract

`createModuleDictionary({ entities, metadata, moduleName })` returns a frozen envelope with `format: "warbender-module-dictionary"`, `formatVersion: 1`, module identity, parsed entities, source provenance, and a `metadataProvider`. The provider exposes optional WMMX type/group/slot definitions and the established lookup methods. With no source, it returns empty lookups and does not infer meanings or write permissions.

This v1 envelope is an in-memory provider adapter used by legacy consumers. The portable generated JSON contract is managed separately by `src/js/module-dictionary-io.js` and is now formatVersion 2; import accepts portable v1 and migrates its wire envelope to v2.

The envelope is in-memory JavaScript. JSON persistence, merge/conflict policy, generated analysis, overrides, and schema migration belong to later MIE packages. Dictionary metadata is enrichment and never a prerequisite for the binary parser/serializer. No dictionary field grants an action capability.

## Compatibility and limitations

- `module.metadata` and `parseWmmx()` retain their existing shape and behavior.
- `parseModule()` attaches both the legacy metadata object and the common dictionary envelope.
- Save worker reconstructs the same envelope when optional WMMX text was supplied.
- Validation accepts the common provider and retains a legacy metadata fallback.
- Existing app controls still expose WMMX selection and Native metadata test fixture; making those controls optional is a later loader/UI package.
- Current required module file list and static entity parsers are unchanged. No compiled script analysis exists yet.
- The binary parser and serializer remain independent of semantic metadata.

## Evidence

Focused `tests/module.test.js`: **13/13 passed**. Final serial regression `node --test --test-concurrency=1 tests/*.test.js`: **194/194 passed**. `npm run build` succeeded. Native and Big Diff save fixture hashes remained unchanged. An earlier parallel run had one transient browser timeout while a second browser test process was running, and one new test had a wrong XML namespace; both were resolved, and the browser case passed in isolation and in the final serial run.
