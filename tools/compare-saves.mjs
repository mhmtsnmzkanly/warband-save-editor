#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile, readdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fingerprintModuleFiles } from "../src/js/module-fingerprint.js";
import { decodeModuleText, parseModule, REQUIRED_MODULE_FILES } from "../src/js/module.js";
import { parseSavedGame, validateSaveFileSize } from "../src/js/save.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { compareSaveModels, encodeValue, matchesFilters } from "../src/js/save-comparison.js";
export { compareSaveModels } from "../src/js/save-comparison.js";


export async function loadComparisonInputs({ beforePath, afterPath, modulePath, metadataPath = null, controlPath = null }) {
  const moduleDirectory = path.resolve(modulePath);
  const moduleFiles = new Map();
  for (const name of REQUIRED_MODULE_FILES) {
    const fullPath = path.join(moduleDirectory, name);
    try { moduleFiles.set(name, decodeModuleText(name, await readFile(fullPath))); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  if (!metadataPath) {
    const candidates = (await readdir(moduleDirectory)).filter(name => name.toLowerCase().endsWith(".wmmx"));
    if (candidates.length > 1) throw new Error("More than one WMMX file is present; choose one explicitly with --metadata.");
    if (candidates.length === 1) metadataPath = path.join(moduleDirectory, candidates[0]);
  }
  const metadataBytes = metadataPath ? await readFile(metadataPath) : null;
  const metadataText = metadataBytes ? decodeModuleText("metadata.wmmx", metadataBytes) : null;
  const parsedModule = parseModule(moduleFiles, { metadataText });
  if (!parsedModule.ok) throw new Error(`Compiled module is missing required tables: ${parsedModule.missing.join(", ")}`);
  const load = async file => {
    const bytes = await readFile(file);
    validateSaveFileSize(bytes.byteLength);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const { game } = parseSavedGame(bytes, parsedModule.module);
    const profile = gameProfileRegistry.evaluate({ profileId: "native", game, module: parsedModule.module, metadata: parsedModule.module.metadata });
    const source = { path: path.resolve(file), bytes: bytes.byteLength, sha256, header: encodeValue(game.header) };
    return { game, profile, source };
  };
  const before = await load(beforePath);
  // Keep one shared baseline. Release each comparison model before loading the next.
  const compare = async file => {
    const next = await load(file);
    const report = compareSaveModels({ beforeGame: before.game, afterGame: next.game, module: parsedModule.module,
      beforeProfile: before.profile, afterProfile: next.profile });
    return { report, source: next.source };
  };
  const after = await compare(afterPath);
  const control = controlPath ? await compare(controlPath) : null;
  for (const { source } of [before, after, ...(control ? [control] : [])]) {
    if (createHash("sha256").update(await readFile(source.path)).digest("hex") !== source.sha256) {
      throw new Error("A source save changed while comparison was running; refusing to report an unstable result.");
    }
  }
  return {
    ...after.report,
    ...(control ? { control: { ...control.report, overlap: compareControlPaths(after.report, control.report) } } : {}),
    sources: {
      before: before.source, after: after.source,
      ...(control ? { control: control.source } : {}),
      modulePath: moduleDirectory,
      requiredModuleFingerprint: fingerprintModuleFiles(moduleFiles),
      metadataSha256: metadataBytes ? createHash("sha256").update(metadataBytes).digest("hex") : null,
      moduleName: parsedModule.module.settings?.module_name ?? null,
      moduleCounts: Object.fromEntries(Object.entries(parsedModule.module.entities).map(([name, rows]) => [name, rows.length]).concat([["variables", parsedModule.module.variables.length]])),
      idFingerprints: Object.fromEntries(Object.entries(parsedModule.module.entities).map(([name, rows]) => [name, createHash("sha256").update(rows.map((row) => row.id).join("\n")).digest("hex")]).concat([["variables", createHash("sha256").update(parsedModule.module.variables.map((row) => row.id).join("\n")).digest("hex")]])),
    },
  };
}

// Compare paths, never infer causality or discard either set of differences.
export function compareControlPaths(action, control) {
  const groups = { actionOnly: [], controlOnly: [], both: [], uncertain: [] };
  const paths = new Map();
  for (const [report, bit] of [[action, 1], [control, 2]]) {
    for (const difference of report.differences) {
      const { path, identityConfidence } = difference;
      const mask = paths.get(path) ?? 0;
      const uncertain = identityConfidence === "duplicate-dynamic-party-id" ||
        identityConfidence === "unmatched-dynamic-party" || (mask & bit);
      paths.set(path, mask | bit | (uncertain ? 4 : 0));
    }
  }
  for (const [path, mask] of paths) {
    const key = mask & 4 ? "uncertain" : mask === 3 ? "both" : mask === 2 ? "controlOnly" : "actionOnly";
    groups[key].push(path);
  }
  return groups;
}

function parseArguments(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) throw new Error(`Unexpected argument '${token}'.`);
    const key = token.slice(2);
    if (["relations-only", "inventory-only", "troop-only", "faction-only", "party-only"].includes(key)) args[key.replaceAll("-", "")] = true;
    else {
      const value = argv[++index];
      if (!value || value.startsWith("--")) throw new Error(`Option --${key} requires a value.`);
      args[key.replaceAll("-", "")] = value;
    }
  }
  for (const required of ["before", "after", "module"]) if (!args[required]) throw new Error(`Missing required --${required} path.`);
  return args;
}

async function main(argv) {
  const args = parseArguments(argv);
  const beforePath = path.resolve(args.before), afterPath = path.resolve(args.after), modulePath = path.resolve(args.module);
  const report = await loadComparisonInputs({ beforePath, afterPath, modulePath, controlPath: args.control, metadataPath: args.metadata ? path.resolve(args.metadata) : null });
  const filters = {
    ...(args.only ? { only: args.only } : {}), ...(args.troop ? { troop: args.troop } : {}),
    ...(args.kingdom ? { kingdom: args.kingdom } : {}), ...(args.slot ? { slot: args.slot } : {}),
    ...(args.variable ? { variable: args.variable } : {}), relationsOnly: Boolean(args.relationsonly), inventoryOnly: Boolean(args.inventoryonly),
    troopOnly: Boolean(args.trooponly), factionOnly: Boolean(args.factiononly), partyOnly: Boolean(args.partyonly),
  };
  for (const key of Object.keys(filters)) if (filters[key] === false || filters[key] === undefined) delete filters[key];
  if (Object.keys(filters).length) {
    const filtered = report.differences.filter((difference) => matchesFilters(difference, filters, {}));
    report.filters = filters;
    report.counts.filteredDifferences = filtered.length;
    report.filteredDifferences = filtered;
  }
  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  if (args.output) {
    const outputPath = path.resolve(args.output);
    const sourcePaths = await Promise.all([beforePath, afterPath, ...(args.control ? [args.control] : [])].map(file => realpath(file)));
    const outputReal = await realpath(path.dirname(outputPath)).then((dir) => path.join(dir, path.basename(outputPath)));
    if (sourcePaths.some((source) => path.resolve(source) === outputReal)) throw new Error("Output path must not overwrite either source save or the control save.");
    await writeFile(outputPath, serialized, { encoding: "utf8", flag: "wx" });
    process.stdout.write(`Wrote ${report.counts.allDifferences} differences to ${outputPath}\n`);
  } else process.stdout.write(serialized);
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (invokedPath === import.meta.url) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`compare-saves: ${error.message}\n`);
    process.exitCode = 1;
  });
}
