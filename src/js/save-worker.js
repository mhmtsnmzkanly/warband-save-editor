import { validateObservedCopies } from "./game/items/observed.js";
import { estimateModuleBytes } from "./module-analysis-cache.js";
import { createCheckpoint, readRawSections, readSaveSections, writeSaveSections, verifySaveSections } from "./cooperative-save.js";
import { MAX_SAVE_FILE_BYTES, parseSavedGame } from "./save.js";
import { validateGameCooperatively } from "./validation.js";
import { parseWmmx } from "./wmmx.js";
import { createModuleDictionary } from "./module-dictionary.js";
import { EditorSession } from "./editor.js";
import { allRecordSchemas, savedGameSchema } from "./records.js";
import { parseModuleCooperatively } from "./module.js";
import { fingerprintModuleFiles } from "./module-fingerprint.js";
import { compareSaveModels, encodeValue } from "./save-comparison.js";
import { gameProfileRegistry } from "./game/profiles/index.js";

self.addEventListener("message", async ({ data }) => {
  const { id, type = "open", buffer, moduleData } = data;
  const checkpoint = createCheckpoint(progress => self.postMessage({ id, progress }));
  try {
    if (type === "fingerprint-module") {
      self.postMessage({ id, ok: true, fingerprint: fingerprintModuleFiles(data.files) });
      return;
    }
    if (type === "parse-module") {
      const files = data.files;
      const parsed = await parseModuleCooperatively(new Map(Object.entries(files ?? {})), checkpoint);
      if (!parsed.ok) throw new Error(`Module folder is missing: ${parsed.missing.join(", ")}`);
      const fingerprint = fingerprintModuleFiles(files);
      const module = parsed.module;
      module.fingerprint = fingerprint;
      module.unifiedDictionary.module.fingerprint = fingerprint;
      // WMMX exposes resolver functions and is reconstructed on the main thread.
      delete module.metadata;
      delete module.dictionary;
      const cacheBytes = await estimateModuleBytes(module, checkpoint);
      self.postMessage({ id, ok: true, module, fingerprint, cacheBytes });
      return;
    }
    if (type === "open-raw") {
      const parsed = await readRawSections(new Uint8Array(buffer), checkpoint);
      if (parsed.status !== "parsed-raw") {
        self.postMessage({ id, ok: true, rawOpaque: true, reason: parsed.reason, candidatesTried: parsed.candidatesTried, buffer }, [buffer]);
        return;
      }
      self.postMessage({ id, ok: true, rawMode: true, equal: true, game: parsed.game, validationIssues: [], buffer,
        interpretation: { troopInventorySetting: parsed.troopInventorySetting, playerStackCount: parsed.playerStackCount, inferredFactionCount: parsed.inferredFactionCount, candidatesTried: parsed.candidatesTried } }, [buffer]);
      return;
    }
    if (type === "export-raw") {
      const bytes = new Uint8Array(buffer);
      const expected = data.interpretation;
      if (!expected || ![0, 1].includes(expected.troopInventorySetting)
        || !Number.isSafeInteger(expected.playerStackCount) || expected.playerStackCount < 0
        || !Number.isSafeInteger(expected.inferredFactionCount) || expected.inferredFactionCount < 0) {
        throw new Error("The save has no valid previously verified module-independent layout; raw export is blocked.");
      }
      const module = { entities: {}, settings: { dont_load_regular_troop_inventories: expected.troopInventorySetting } };
      const options = { playerStackCount: expected.playerStackCount, inferredFactionCount: expected.inferredFactionCount };
      // The UI only enables raw export for a source already accepted by the
      // unique-layout parser. Revalidate that exact interpretation here rather
      // than repeating its full candidate search before applying edits.
      const sourceCheck = await verifySaveSections(bytes, module, checkpoint, options);
      if (!sourceCheck.equal) throw new Error("The save no longer round-trips under its previously verified raw layout; export is blocked.");
      const parsed = { ...expected, game: sourceCheck.parsed.game };
      const session = new EditorSession({ game: parsed.game, schema: savedGameSchema, schemas: allRecordSchemas, module,
        skipSemanticValidation: true, schemaContext: { playerStackCount: parsed.playerStackCount, inferredFactionCount: parsed.inferredFactionCount } });
      for (const edit of data.edits) session.apply(edit.path, edit.value);
      const output = await writeSaveSections(session.game, module, checkpoint, options);
      if (output.byteLength > MAX_SAVE_FILE_BYTES) throw new RangeError(`Edited save exceeds the ${MAX_SAVE_FILE_BYTES / 1024 / 1024} MiB browser memory limit.`);
      const check = await readRawSections(output, checkpoint);
      if (check.status !== "parsed-raw" || check.troopInventorySetting !== parsed.troopInventorySetting || check.playerStackCount !== parsed.playerStackCount || check.inferredFactionCount !== parsed.inferredFactionCount) {
        throw new Error("Raw export did not retain one unique byte-exact module-independent interpretation.");
      }
      // readRawSections validates byte-exact serialization for every
      // candidate layout and accepts only one interpretation, so a second
      // single-layout round-trip would repeat work already done above.
      self.postMessage({ id, ok: true, buffer, output: output.buffer }, [buffer, output.buffer]);
      return;
    }
    const module = { entities: moduleData.entities, settings: moduleData.settings };
    if (moduleData.metadataText) module.metadata = parseWmmx(moduleData.metadataText, module.entities);
    module.dictionary = createModuleDictionary({ entities: module.entities, metadata: module.metadata ?? null, moduleName: module.settings?.module_name });
    if (type === "compare-saves") {
      const beforeBytes = new Uint8Array(data.beforeBuffer), afterBytes = new Uint8Array(data.afterBuffer);
      if (!beforeBytes.byteLength || !afterBytes.byteLength) throw new Error("Choose both a before save and an after save.");
      if (beforeBytes.byteLength > MAX_SAVE_FILE_BYTES || afterBytes.byteLength > MAX_SAVE_FILE_BYTES) throw new RangeError(`Each save must be no larger than ${MAX_SAVE_FILE_BYTES / 1024 / 1024} MiB.`);
      const beforeParsed = parseSavedGame(beforeBytes, module), afterParsed = parseSavedGame(afterBytes, module);
      const beforeProfile = gameProfileRegistry.evaluate({ profileId: "native", game: beforeParsed.game, module, metadata: module.metadata });
      const afterProfile = gameProfileRegistry.evaluate({ profileId: "native", game: afterParsed.game, module, metadata: module.metadata });
      const comparison = compareSaveModels({ beforeGame: beforeParsed.game, afterGame: afterParsed.game, module, beforeProfile, afterProfile, filters: data.filters ?? {} });
      const report = {
        ...comparison,
        sources: {
          before: { bytes: beforeBytes.byteLength, header: encodeValue(beforeParsed.game.header) },
          after: { bytes: afterBytes.byteLength, header: encodeValue(afterParsed.game.header) },
          moduleName: module.settings?.module_name ?? null,
          moduleFingerprint: moduleData.fingerprint ?? null,
        },
      };
      self.postMessage({ id, ok: true, report });
      return;
    }
    if (type === "export") {
      const parsed = { game: await readSaveSections(new Uint8Array(buffer), module, checkpoint) };
      const session = new EditorSession({ game: parsed.game, schema: savedGameSchema, schemas: allRecordSchemas, module, initialValidation: data.initialValidation });
      for (const edit of data.edits) {
        if (edit.kind === "roster") session.applyPlayerRoster(...edit.value);
        else session.apply(edit.path, edit.value);
      }
      validateObservedCopies(session, module, data.edits);
      const errors = session.newIssues(await validateGameCooperatively(session.game, module, checkpoint));
      if (errors.length) throw new Error(errors.map(({ path, message }) => `${path}: ${message}`).join("; "));
      const output = await writeSaveSections(session.game, module, checkpoint);
      if (output.byteLength > MAX_SAVE_FILE_BYTES) throw new RangeError(`Edited save exceeds the ${MAX_SAVE_FILE_BYTES / 1024 / 1024} MiB browser memory limit.`);
      const check = await verifySaveSections(output, module, checkpoint);
      if (!check.equal) throw new Error(`Export validation failed at byte ${check.difference.offset} (${check.difference.fieldPath}).`);
      self.postMessage({ id, ok: true, buffer, output: output.buffer }, [buffer, output.buffer]);
    } else {
      const check = await verifySaveSections(new Uint8Array(buffer), module, checkpoint);
      const validationIssues = await validateGameCooperatively(check.parsed.game, module, checkpoint);
      self.postMessage({
        id, ok: true, buffer, equal: check.equal, difference: check.difference ?? null,
        game: check.parsed.game, validationIssues,
      }, [buffer]);
    }
  } catch (error) {
    const response = { id, ok: false, ...(buffer ? { buffer } : {}), error: { name: error.name, message: error.message } };
    if (buffer) self.postMessage(response, [buffer]);
    else self.postMessage(response);
  }
});
