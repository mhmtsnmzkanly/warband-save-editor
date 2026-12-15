import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { decodeModuleText, MAX_MODULE_TEXT_BYTES, ModuleFormatError, parseModule, parseModuleFile, parseModuleIni, readModuleDirectory, REQUIRED_MODULE_FILES, selectModuleFiles, SUPPORTED_OPTIONAL_MODULE_FILES } from "../src/js/module.js";
import { parseWmmx } from "../src/js/wmmx.js";
import { createMetadataProvider, createModuleDictionary } from "../src/js/module-dictionary.js";
import { analyzeModuleOpcodes, decodeModuleOperations, decodeModuleOperand, getModuleOpcode, MODULE_OPCODE_VERSION } from "../src/js/module-opcodes.js";
import { analyzeModuleSlots } from "../src/js/module-slot-analysis.js";
import { analyzeModuleCalls } from "../src/js/module-call-analysis.js";
import { analyzeModuleGroups, parseModuleIdSymbols } from "../src/js/module-group-analysis.js";
import { analyzeModuleReferences } from "../src/js/module-reference-analysis.js";
import { createGeneratedModuleDictionary, decodeCompactTokenSpanPairs, exportModuleDictionaryToWmmx, importModuleDictionary, mergeDictionaryClaims, MODULE_DICTIONARY_LIMITS, resolveModuleDictionaryProvenance, serializeModuleDictionary } from "../src/js/module-dictionary-io.js";
import { createModuleAnalysisCacheKey, fingerprintModuleFiles, MODULE_ANALYSIS_VERSIONS } from "../src/js/module-fingerprint.js";
import { createModuleAnalysisCache } from "../src/js/module-analysis-cache.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";

test("module folder selection keeps only root tables and metadata and checks memory before reading", () => {
  const files = [
    { name: "module.ini", size: 12, webkitRelativePath: "MyMod/module.ini" },
    { name: "troops.txt", size: 20, webkitRelativePath: "MyMod/troops.txt" },
    { name: "troops.txt", size: 4, webkitRelativePath: "MyMod/backup/troops.txt" },
    { name: "banner.dds", size: MAX_MODULE_TEXT_BYTES * 20, webkitRelativePath: "MyMod/Textures/banner.dds" },
    { name: "notes.txt", size: 10, webkitRelativePath: "MyMod/notes.txt" },
  ];
  assert.deepEqual(selectModuleFiles(files), files.slice(0, 2));
  assert.throws(() => selectModuleFiles([
    { name: "troops.txt", size: MAX_MODULE_TEXT_BYTES + 1 },
  ]), /browser memory limit/);
  assert.throws(() => selectModuleFiles([
    { name: "troops.txt", size: 1 }, { name: "troops.txt", size: 1 },
  ]), /More than one module file/);
});

test("module tables and WMMX metadata honor their text encodings", () => {
  const utf8Xml = '<?xml version="1.0" encoding="UTF-8"?><module name="Módulo" />';
  assert.equal(decodeModuleText("mod.wmmx", new TextEncoder().encode(utf8Xml)), utf8Xml);
  const windowsXml = '<?xml version="1.0" encoding="windows-1252"?><module name="Módulo" />';
  const windowsBytes = Uint8Array.from([...windowsXml].map((character) => character.codePointAt(0)));
  assert.equal(decodeModuleText("mod.wmmx", windowsBytes), windowsXml);
  assert.equal(decodeModuleText("troops.txt", new TextEncoder().encode("Mód")), "Mód");
  assert.equal(decodeModuleText("troops.txt", Uint8Array.of(0x4d, 0xf3, 0x64)), "M\uFFFDd");
  assert.equal(decodeModuleText("variables.txt", Uint8Array.of(0xef, 0xbb, 0xbf, 0x4d, 0xc3, 0xb3, 0x64)), "Mód");
});

test("Big Diff module strings follow upstream File.OpenText UTF-8 replacement behavior", async () => {
  const bytes = await readFile("big-diff-module/strings.txt");
  const strings = parseModuleFile("strings.txt", decodeModuleText("strings.txt", bytes));
  assert.match(strings[2967].text, /_-\uFFFD_and_worries/);
  assert.match(strings[2974].text, /woman_\uFFFD-_certainly/);
});

test("directory handle loading resolves only required files and never enumerates the module directory", async () => {
  const reads = [];
  let enumerated = false;
  const available = new Set(REQUIRED_MODULE_FILES.filter((name) => name !== "variables.txt"));
  const directory = {
    name: "Large Mod",
    async getFileHandle(name) {
      reads.push(`lookup:${name}`);
      if (!available.has(name)) throw Object.assign(new Error("missing"), { name: "NotFoundError" });
      return { async getFile() { reads.push(`read:${name}`); return { name }; } };
    },
    async *values() {
      enumerated = true;
      throw new Error("The module directory must not be enumerated.");
    },
  };
  const files = await readModuleDirectory(directory);
  assert.deepEqual(files.map((file) => file.name), REQUIRED_MODULE_FILES.filter((name) => name !== "variables.txt"));
  assert.equal(reads.filter((entry) => entry.startsWith("lookup:")).length, REQUIRED_MODULE_FILES.length + SUPPORTED_OPTIONAL_MODULE_FILES.length);
  assert.equal(enumerated, false);
  assert.deepEqual(reads.filter((entry) => entry.startsWith("read:")).map((entry) => entry.slice(5)), REQUIRED_MODULE_FILES.filter((name) => name !== "variables.txt"));
});

test("module.ini parses comments, whitespace and values containing equals signs", () => {
  const settings = parseModuleIni("  # comment\nversion = 1\na = x=y # note\n");
  assert.equal(settings.version, "1");
  assert.equal(settings.a, "x=y");
  const parsed = parseModule(new Map(REQUIRED_MODULE_FILES.map((name) => [name,
    name === "module.ini" ? "  version = 1 # comment\n  module_name = Fixture\n"
      : name === "variables.txt" ? ""
        : name === "meshes.txt" || name === "tableau_materials.txt" ? "0\n"
          : name === "parties.txt" ? "partiesfile version 1\n0 0\n"
            : `${({ "factions.txt": "factionsfile version 1", "info_pages.txt": "infopagesfile version 1", "item_kinds1.txt": "itemsfile version 3", "map_icons.txt": "map_icons_file version 1", "menus.txt": "menusfile version 1", "particle_systems.txt": "particle_systemsfile version 1", "party_templates.txt": "partytemplatesfile version 1", "quests.txt": "questsfile version 1", "scenes.txt": "scenesfile version 1", "strings.txt": "stringsfile version 1", "troops.txt": "troopsfile version 2" })[name]}\n0\n`,
  ])));
  assert.equal(parsed.ok, true);
  const sources = parsed.module.tableDiagnostics["module.ini"].settings;
  const lines = "  version = 1 # comment\n  module_name = Fixture\n".split("\n");
  for (const setting of sources) {
    const line = lines[setting.source.line - 1];
    assert.equal(line.slice(setting.keyTokenSpan.startColumn - 1, setting.keyTokenSpan.endColumn - 1), setting.key);
    if (setting.valueTokenSpan) assert.equal(line.slice(setting.valueTokenSpan.startColumn - 1, setting.valueTokenSpan.endColumn - 1), setting.value);
  }
});

test("module variable indexes preserve blank lines and StreamReader line endings", () => {
  assert.deepEqual(parseModuleFile("variables.txt", "first\r\n\rsecond\n"), [
    { index: 0, id: "first", idTokenSpan: { startColumn: 1, endColumn: 6 }, source: { file: "variables.txt", line: 1 } },
    { index: 1, id: "", idTokenSpan: null, source: { file: "variables.txt", line: 2 } },
    { index: 2, id: "second", idTokenSpan: { startColumn: 1, endColumn: 7 }, source: { file: "variables.txt", line: 3 } },
  ]);
  assert.deepEqual(parseModuleFile("variables.txt", ""), []);
  assert.deepEqual(parseModuleFile("variables.txt", "first\n"), [{ index: 0, id: "first", idTokenSpan: { startColumn: 1, endColumn: 6 }, source: { file: "variables.txt", line: 1 } }]);
});

test("Native and Big Diff variable IDs occupy their source line and yield exact implicit token spans", async () => {
  for (const path of ["tests/fixtures/native_sav_and_module/variables.txt", "big-diff-module/variables.txt"]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const variables = parseModuleFile("variables.txt", text);
    assert.equal(variables.length, lines.filter((line, index) => line || index < lines.length - 1).length, path);
    for (const variable of variables) {
      const line = lines[variable.source.line - 1];
      assert.equal(variable.id, line, `${path} row ${variable.index} retains its exact line`);
      if (!variable.id) continue;
      assert.doesNotMatch(variable.id, /\s/, `${path} row ${variable.index} remains one token`);
      assert.equal(line.slice(0, variable.id.length), variable.id);
      assert.deepEqual(variable.idTokenSpan, { startColumn: 1, endColumn: variable.id.length + 1 }, `${path} row ${variable.index} carries an exact source token span`);
      assert.equal(line.slice(variable.idTokenSpan.startColumn - 1, variable.idTokenSpan.endColumn - 1), variable.id, `${path} row ${variable.index} token span maps to its source ID`);
      assert.equal(variable.source.line, variable.index + 1);
    }
  }
});

test("faction parser preserves file ordering and reads ids and display names", () => {
  const text = [
    "factionsfile version 1", "2", "fac_player_faction Player 1 255", "1.0 0.0",
    "1 Lord fac_kingdom_1 Kingdom_of_Test 2 65535", "0.0 0.9", "0",
  ].join("\n");
  assert.deepEqual(parseModuleFile("factions.txt", text), [
    {
      index: 0, id: "fac_player_faction", name: "Player", flags: 1, color: 255,
      relations: [1, 0], rawRelations: ["1.0", "0.0"], rawHeaderFields: ["fac_player_faction", "Player", "1", "255"], ranks: ["Lord"],
      rankCountTokenSpan: { startColumn: 1, endColumn: 2 }, ranksTokenSpans: [{ startColumn: 3, endColumn: 7 }],
      rawHeaderTokenSpans: [{ startColumn: 1, endColumn: 19 }, { startColumn: 20, endColumn: 26 }, { startColumn: 27, endColumn: 28 }, { startColumn: 29, endColumn: 32 }],
      relationTokenSpans: [{ startColumn: 1, endColumn: 4 }, { startColumn: 5, endColumn: 8 }],
      source: { file: "factions.txt", line: 3, column: 1 },
      relationSource: { file: "factions.txt", line: 4, column: 1 },
      ranksSource: { file: "factions.txt", line: 5, column: 1 },
    },
    {
      index: 1, id: "fac_kingdom_1", name: "Kingdom_of_Test", flags: 2, color: 65535,
      relations: [0, 0.9], rawRelations: ["0.0", "0.9"], rawHeaderFields: ["fac_kingdom_1", "Kingdom_of_Test", "2", "65535"], ranks: [],
      rankCountTokenSpan: { startColumn: 1, endColumn: 2 }, ranksTokenSpans: [],
      rawHeaderTokenSpans: [{ startColumn: 8, endColumn: 21 }, { startColumn: 22, endColumn: 37 }, { startColumn: 38, endColumn: 39 }, { startColumn: 40, endColumn: 45 }],
      relationTokenSpans: [{ startColumn: 1, endColumn: 4 }, { startColumn: 5, endColumn: 8 }],
      source: { file: "factions.txt", line: 5, column: 8 },
      relationSource: { file: "factions.txt", line: 6, column: 1 },
      ranksSource: { file: "factions.txt", line: 7, column: 1 },
    },
  ]);
  const factions = parseModuleFile("factions.txt", text);
  const rankLines = text.split("\n");
  assert.deepEqual(factions[0].ranksTokenSpans.map((span) => rankLines[4].slice(span.startColumn - 1, span.endColumn - 1)), factions[0].ranks);
  assert.equal(rankLines[4].slice(factions[0].rankCountTokenSpan.startColumn - 1, factions[0].rankCountTokenSpan.endColumn - 1), "1");
});

test("Native and Big Diff faction header, relation and rank spans survive portable import", async () => {
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/factions.txt"], ["Big Diff", "big-diff-module/factions.txt"]]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const factions = parseModuleFile("factions.txt", text);
    assert.ok(factions.length > 0, `${name} has faction rows`);
    for (const faction of factions) {
      const check = (lineNumber, span, raw, field) => {
        const line = lines[lineNumber - 1];
        assert.equal(line.slice(span.startColumn - 1, span.endColumn - 1), raw, `${name} faction ${faction.index} ${field} maps to source`);
      };
      faction.rawHeaderFields.forEach((raw, index) => check(faction.source.line, faction.rawHeaderTokenSpans[index], raw, `header ${index}`));
      faction.rawRelations.forEach((raw, index) => check(faction.relationSource.line, faction.relationTokenSpans[index], raw, `relation ${index}`));
      check(faction.ranksSource.line, faction.rankCountTokenSpan, String(faction.ranks.length), "rank count");
      faction.ranks.forEach((raw, index) => check(faction.ranksSource.line, faction.ranksTokenSpans[index], raw, `rank ${index}`));
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "factions.txt": { status: "parsed", recordCount: factions.length } },
      entities: { factions }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} dictionary re-exports byte-identically`);
    assert.equal(imported.entities.factions.length, factions.length);
    const malformed = JSON.parse(serialized);
    malformed.entities.factions[0].relationTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed faction relation token spans/);
  }
});

test("Native and Big Diff party-template headers and member tuples map to source and reject detached spans", async () => {
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/party_templates.txt"], ["Big Diff", "big-diff-module/party_templates.txt"]]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const templates = parseModuleFile("party_templates.txt", text);
    assert.ok(templates.length > 0, `${name} has party templates`);
    for (const template of templates) {
      const line = lines[template.source.line - 1];
      const check = (span, raw, field) => assert.equal(line.slice(span.startColumn - 1, span.endColumn - 1), raw, `${name} ${template.id} ${field} maps to source`);
      check(template.idTokenSpan, template.id, "id");
      check(template.nameTokenSpan, template.name, "name");
      template.rawFields.forEach((raw, index) => check(template.rawFieldTokenSpans[index], raw, `header ${index}`));
      assert.equal(template.members.length, 6);
      for (const member of template.members) {
        assert.equal(member.tokenSpans.length, member.rawFields.length);
        member.rawFields.forEach((raw, index) => check(member.tokenSpans[index], raw, `member ${member.index} field ${index}`));
      }
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "party_templates.txt": { status: "parsed", recordCount: templates.length } },
      entities: { party_templates: templates }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} dictionary re-exports byte-identically`);
    assert.equal(imported.entities.party_templates.length, templates.length);
    const malformed = JSON.parse(serialized);
    malformed.entities.party_templates[0].members[0].tokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed party-template member token spans/);
  }
});

test("party parser retains every processor-emitted token and source line", async () => {
  for (const directory of ["native_sav_and_module", "../../big-diff-module"]) {
    const text = await readFile(new URL(`./fixtures/${directory}/parties.txt`, import.meta.url), "utf8");
    const parties = parseModuleFile("parties.txt", text);
    const lines = text.split(/\r\n|\n|\r/);
    assert.ok(parties.length > 0);
    for (const party of parties) {
      assert.equal(party.memberFieldStartIndex, 22);
      assert.equal(party.memberCountFieldIndex, 21);
      assert.equal(party.memberFieldWidth, 4);
      assert.equal(party.rawFieldTokenSpans.length, party.rawFields.length);
      assert.equal(party.rawFields.length, party.memberFieldStartIndex + party.memberCount * party.memberFieldWidth);
      assert.equal(Number(party.rawFields[party.memberCountFieldIndex]), party.memberCount);
      const memberCountSpan = party.rawFieldTokenSpans[party.memberCountFieldIndex];
      assert.equal(lines[party.source.line - 1].slice(memberCountSpan.startColumn - 1, memberCountSpan.endColumn - 1), String(party.memberCount));
      const memberSpans = party.rawFieldTokenSpans.slice(party.memberFieldStartIndex);
      assert.equal(memberSpans.length, party.memberCount * party.memberFieldWidth);
      for (let offset = 0; offset < memberSpans.length; offset += party.memberFieldWidth) {
        const tuple = memberSpans.slice(offset, offset + party.memberFieldWidth);
        assert.equal(tuple.length, party.memberFieldWidth);
        for (const span of tuple) {
          assert.equal(lines[party.source.line - 1].slice(span.startColumn - 1, span.endColumn - 1), party.rawFields[party.rawFieldTokenSpans.indexOf(span)]);
        }
      }
    }
    if (directory === "native_sav_and_module") {
      assert.equal(parties.length, 240);
      assert.equal(parties[0].id, "p_main_party");
      assert.equal(parties[0].name, "Main_Party");
      assert.equal(parties[0].memberCount, 1);
      assert.equal(parties[0].rawFields.length, 26);
      assert.deepEqual(parties[0].bearingTokenSpan, { startColumn: 1, endColumn: 9 });
      assert.deepEqual(parties[0].rawFields.slice(-4), ["0", "1", "0", "0"]);
      assert.equal(parties[0].rawBearing, "0.000000");
      assert.deepEqual(parties[0].source, { file: "parties.txt", line: 3, column: 2 });
      assert.equal(parties[0].bearingSource.line, 4);
    }
  }
});

test("party parser rejects malformed member tuple widths", () => {
  const fields = Array.from({ length: 21 }, (_, index) => String(index));
  fields[3] = "p_fixture";
  fields[4] = "Fixture";
  const validRow = [...fields, "1", "7", "8", "9", "10"].join(" ");
  const prefix = "partiesfile version 1\n1 0\n";
  assert.equal(parseModuleFile("parties.txt", `${prefix}${validRow}\n0.0\n`)[0].memberCount, 1);
  assert.throws(() => parseModuleFile("parties.txt", `${prefix}${[...fields, "1", "7", "8", "9"].join(" ")}\n0.0\n`), /Expected 26 party fields, got 25/);
  assert.throws(() => parseModuleFile("parties.txt", `${prefix}${[...fields, "2", "7", "8", "9", "10"].join(" ")}\n0.0\n`), /Expected 30 party fields, got 26/);
});

test("Native and Big Diff party rows preserve every source span and reject invalid portable framing", async () => {
  for (const [name, directory] of [["Native", "native_sav_and_module"], ["Big Diff", "../../big-diff-module"]]) {
    const text = await readFile(new URL(`./fixtures/${directory}/parties.txt`, import.meta.url), "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const parties = parseModuleFile("parties.txt", text);
    assert.ok(parties.length > 0, `${name} has party records`);
    for (const party of parties) {
      const line = lines[party.source.line - 1];
      party.rawFields.forEach((raw, index) => {
        const span = party.rawFieldTokenSpans[index];
        assert.equal(line.slice(span.startColumn - 1, span.endColumn - 1), raw, `${name} ${party.id} raw field ${index}`);
      });
      assert.equal(party.rawFields[party.memberCountFieldIndex], String(party.memberCount));
      assert.equal(party.rawFields.length, party.memberFieldStartIndex + party.memberCount * party.memberFieldWidth);
      const bearingLine = lines[party.bearingSource.line - 1];
      assert.equal(bearingLine.slice(party.bearingTokenSpan.startColumn - 1, party.bearingTokenSpan.endColumn - 1), party.rawBearing, `${name} ${party.id} bearing`);
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "parties.txt": { status: "parsed", recordCount: parties.length } },
      entities: { parties }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} party dictionary re-exports byte-identically`);
    assert.equal(imported.entities.parties.length, parties.length);
    const wrongCount = JSON.parse(serialized);
    wrongCount.entities.parties[0].memberCount += 1;
    assert.throws(() => importModuleDictionary(JSON.stringify(wrongCount)), /Malformed party record token spans or member tuple framing/);
    const wrongSpan = JSON.parse(serialized);
    wrongSpan.entities.parties[0].bearingTokenSpan = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(wrongSpan)), /Malformed party record token spans or member tuple framing/);
  }
});

test("Native and Big Diff quest fields map to source and reject detached portable spans", async () => {
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/quests.txt"], ["Big Diff", "big-diff-module/quests.txt"]]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const quests = parseModuleFile("quests.txt", text);
    assert.ok(quests.length > 0, `${name} has quest definitions`);
    for (const quest of quests) {
      const line = lines[quest.source.line - 1];
      assert.equal(quest.rawFields.length, 4);
      assert.equal(quest.rawFieldTokenSpans.length, 4);
      quest.rawFields.forEach((raw, index) => {
        const span = quest.rawFieldTokenSpans[index];
        assert.equal(line.slice(span.startColumn - 1, span.endColumn - 1), raw, `${name} ${quest.id} field ${index}`);
      });
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "quests.txt": { status: "parsed", recordCount: quests.length } },
      entities: { quests }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} quest dictionary re-exports byte-identically`);
    assert.equal(imported.entities.quests.length, quests.length);
    const malformed = JSON.parse(serialized);
    malformed.entities.quests[0].rawFieldTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed quest definition token spans or raw fields/);
  }
});

test("map icon parser retains raw header fields and parses optional trigger blocks", async () => {
  const text = await readFile(new URL("./fixtures/native_sav_and_module/map_icons.txt", import.meta.url), "utf8");
  const icons = parseModuleFile("map_icons.txt", text);
  assert.equal(icons.length, 189);
  assert.deepEqual(icons[0].rawFields, ["player", "0", "player", "0.150000", "17", "0.150000", "0.173000", "0.000000", "0"]);
  const lines = text.split(/\r\n|\n|\r/);
  const tokenText = (line, span) => line.slice(span.startColumn - 1, span.endColumn - 1);
  assert.deepEqual(icons[0].rawFieldTokenSpans.map((span) => tokenText(lines[icons[0].source.line - 1], span)), icons[0].rawFields);
  const banner = icons.find(({ id }) => id === "custom_banner_01");
  assert.equal(banner.triggerCount, 1);
  assert.equal(banner.triggers.length, 1);
  assert.equal(banner.triggers[0].source.file, "map_icons.txt");
  assert.equal(tokenText(lines[banner.triggers[0].source.line - 1], banner.triggers[0].intervalTokenSpan), banner.triggers[0].rawInterval);
  assert.equal(tokenText(lines[banner.triggers[0].source.line - 1], banner.triggers[0].operationBlockCountSource.tokenSpan), banner.triggers[0].operationBlockCountSource.raw);
  assert.equal(Number(banner.triggers[0].operationBlockCountSource.raw), banner.triggers[0].operations.length);
  assert.deepEqual(banner.source, { file: "map_icons.txt", line: 132, column: 1 });
});

test("Native and Big Diff map-icon header and trigger spans survive portable import", async () => {
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/map_icons.txt"], ["Big Diff", "big-diff-module/map_icons.txt"]]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const icons = parseModuleFile("map_icons.txt", text);
    assert.ok(icons.length > 0, `${name} has map icons`);
    for (const icon of icons) {
      const header = lines[icon.source.line - 1];
      assert.deepEqual(icon.rawFieldTokenSpans.map((span) => header.slice(span.startColumn - 1, span.endColumn - 1)), icon.rawFields, `${name} ${icon.id} header maps to source`);
      assert.equal(Number(icon.rawFields[8]), icon.triggerCount);
      assert.equal(icon.triggers.length, icon.triggerCount);
      for (const trigger of icon.triggers) {
        const row = lines[trigger.source.line - 1];
        assert.equal(row.slice(trigger.intervalTokenSpan.startColumn - 1, trigger.intervalTokenSpan.endColumn - 1), trigger.rawInterval, `${name} ${icon.id} trigger ${trigger.index} maps to source`);
        assert.equal(row.slice(trigger.operationBlockCountSource.tokenSpan.startColumn - 1, trigger.operationBlockCountSource.tokenSpan.endColumn - 1), trigger.operationBlockCountSource.raw, `${name} ${icon.id} declared operation count maps to source`);
        assert.equal(Number(trigger.operationBlockCountSource.raw), trigger.operations.length, `${name} ${icon.id} operation count matches its parsed rows`);
      }
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "map_icons.txt": { status: "parsed", recordCount: icons.length } },
      entities: { map_icons: icons }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} dictionary re-exports byte-identically`);
    assert.equal(imported.entities.map_icons.length, icons.length);
    for (const icon of imported.entities.map_icons) for (const trigger of icon.triggers) {
      const row = lines[trigger.source.line - 1];
      const [raw, span] = trigger.operationBlockCountTokenSource.split("@");
      const [startColumn, endColumn] = span.split(":").map(Number);
      assert.equal(row.slice(startColumn - 1, endColumn - 1), raw, `${name} ${icon.id} portable operation-count token maps to source`);
      assert.equal(Number(raw), trigger.operations.length, `${name} ${icon.id} portable operation count matches rows`);
    }
    const malformed = JSON.parse(serialized);
    malformed.entities.map_icons[0].rawFieldTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed map-icon header token spans or trigger count/);
    const malformedCount = JSON.parse(serialized);
    const iconWithTrigger = malformedCount.entities.map_icons.find((icon) => icon.triggers.length > 0);
    iconWithTrigger.triggers[0].operationBlockCountTokenSource = "999@1:4";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedCount)), /Malformed map-icon operation-block count token source/);
  }
});

test("simple and regular trigger block-count sources survive portable import", async () => {
  const simpleText = "simple_triggers_file version 1\n1\n1.0 1 10 0";
  const regularText = "triggersfile version 1\n1\n1 0 0 1 10 0 1 20 1 3";
  for (const [name, directory] of [["Native", "tests/fixtures/native_sav_and_module"], ["Big Diff", "big-diff-module"]]) {
    const files = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (file) => [file, await readFile(`${directory}/${file}`, "utf8")])));
    files.set("simple_triggers.txt", simpleText);
    files.set("triggers.txt", regularText);
    const parsed = parseModule(files).module;
    const serialized = serializeModuleDictionary(parsed.unifiedDictionary);
    const wire = JSON.parse(serialized);
    const simpleSource = JSON.parse(wire.entities.simpleTriggersSourceJson);
    const regularSource = JSON.parse(wire.entities.triggersSourceJson);
    const simpleLine = simpleText.split(/\r\n|\n|\r/)[simpleSource[0][1] - 1];
    const regularLine = regularText.split(/\r\n|\n|\r/)[regularSource[0][1] - 1];
    const [simpleRaw, simpleSpan] = simpleSource[0][4].split("@");
    const [simpleStart, simpleEnd] = simpleSpan.split(":").map(Number);
    assert.equal(simpleLine.slice(simpleStart - 1, simpleEnd - 1), simpleRaw, `${name} simple-trigger count maps to source`);
    assert.equal(Number(simpleRaw), simpleSource[0][5].length, `${name} simple-trigger count matches operation rows`);
    const [conditionRaw, conditionSpan] = regularSource[0][4].split("@");
    const [conditionStart, conditionEnd] = conditionSpan.split(":").map(Number);
    assert.equal(regularLine.slice(conditionStart - 1, conditionEnd - 1), conditionRaw, `${name} regular-trigger condition count maps to source`);
    assert.equal(Number(conditionRaw), regularSource[0][6].length, `${name} condition count matches operation rows`);
    const [consequenceRaw, consequenceSpan] = regularSource[0][5].split("@");
    const [consequenceStart, consequenceEnd] = consequenceSpan.split(":").map(Number);
    assert.equal(regularLine.slice(consequenceStart - 1, consequenceEnd - 1), consequenceRaw, `${name} regular-trigger consequence count maps to source`);
    assert.equal(Number(consequenceRaw), regularSource[0][7].length, `${name} consequence count matches operation rows`);
    for (const [blockName, rows] of [["simple", simpleSource[0][5]], ["condition", regularSource[0][6]], ["consequence", regularSource[0][7]]]) {
      for (const [lineNumber, opcode, operandCount, operands, spanPairs] of rows) {
        const sourceLine = (blockName === "simple" ? simpleText : regularText).split(/\r\n|\n|\r/)[lineNumber - 1];
        for (const [tokenIndex, token] of [opcode, operandCount, ...operands].entries()) {
          const [start, end] = spanPairs.split(";")[tokenIndex].split(":").map(Number);
          assert.equal(sourceLine.slice(start - 1, end - 1), token, `${name} ${blockName} operation token maps to exact source`);
        }
      }
    }
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} trigger source round-trip is byte-identical`);
    const malformedSimple = structuredClone(wire);
    const malformedSimpleSource = JSON.parse(malformedSimple.entities.simpleTriggersSourceJson);
    malformedSimpleSource[0][4] = "2@5:6";
    malformedSimple.entities.simpleTriggersSourceJson = JSON.stringify(malformedSimpleSource);
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedSimple)), /Malformed packed simple_triggers\.txt trigger source data/);
    const malformedRegular = structuredClone(wire);
    const malformedRegularSource = JSON.parse(malformedRegular.entities.triggersSourceJson);
    malformedRegularSource[0][5] = "2@7:8";
    malformedRegular.entities.triggersSourceJson = JSON.stringify(malformedRegularSource);
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedRegular)), /Malformed packed triggers\.txt trigger source data/);
  }
});

test("Native and Big Diff information-page fields map to source and reject detached portable spans", async () => {
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/info_pages.txt"], ["Big Diff", "big-diff-module/info_pages.txt"]]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const pages = parseModuleFile("info_pages.txt", text);
    assert.ok(pages.length > 0, `${name} has information pages`);
    for (const page of pages) {
      const line = lines[page.source.line - 1];
      assert.deepEqual(page.rawFieldTokenSpans.map((span) => line.slice(span.startColumn - 1, span.endColumn - 1)), page.rawFields, `${name} ${page.id} fields map to source`);
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "info_pages.txt": { status: "parsed", recordCount: pages.length } },
      entities: { info_pages: pages }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} dictionary re-exports byte-identically`);
    assert.equal(imported.entities.info_pages.length, pages.length);
    const malformed = JSON.parse(serialized);
    malformed.entities.info_pages[0].rawFieldTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed information-page token spans or raw fields/);
  }
});

test("Native and Big Diff scene header, count, list and terrain spans survive portable import", async () => {
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/scenes.txt"], ["Big Diff", "big-diff-module/scenes.txt"]]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    const scenes = parseModuleFile("scenes.txt", text);
    assert.ok(scenes.length > 0, `${name} has scenes`);
    for (const scene of scenes) {
      const tokenText = (line, span) => lines[line - 1].slice(span.startColumn - 1, span.endColumn - 1);
      assert.deepEqual(scene.rawHeaderTokenSpans.map((span) => tokenText(scene.source.line, span)), scene.rawHeader, `${name} ${scene.id} header maps to source`);
      assert.equal(tokenText(scene.passageSource.line, scene.passageCountTokenSpan), String(scene.passages.length));
      assert.deepEqual(scene.passageTokenSpans.map((span) => tokenText(scene.passageSource.line, span)), scene.passages);
      assert.equal(tokenText(scene.chestSource.line, scene.chestCountTokenSpan), String(scene.chestTroops.length));
      assert.deepEqual(scene.chestTokenSpans.map((span) => tokenText(scene.chestSource.line, span)), scene.chestTroops);
      assert.equal(tokenText(scene.outerTerrainSource.line, scene.outerTerrainTokenSpan), scene.outerTerrain);
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "scenes.txt": { status: "parsed", recordCount: scenes.length } },
      entities: { scenes }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} dictionary re-exports byte-identically`);
    assert.equal(imported.entities.scenes.length, scenes.length);
    const malformed = JSON.parse(serialized);
    malformed.entities.scenes[0].passageCountTokenSpan = "1:3";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed scene header, list or terrain token spans/);
  }
});

test("party-template and quest parsers retain compiled fields and source positions", async () => {
  const templatesText = await readFile(new URL("./fixtures/native_sav_and_module/party_templates.txt", import.meta.url), "utf8");
  const templates = parseModuleFile("party_templates.txt", templatesText);
  assert.equal(templates.length, 63);
  assert.deepEqual(templates[0].members.map(({ rawFields }) => rawFields), Array.from({ length: 6 }, () => ["-1"]));
  const defenders = templates.find(({ id }) => id === "pt_village_defenders");
  assert.deepEqual(defenders.members[0].rawFields, ["25", "10", "20", "0"]);
  assert.equal(defenders.members[0].tokenSpans.length, defenders.members[0].rawFields.length);
  assert.equal(defenders.rawFieldTokenSpans.length, defenders.rawFields.length);
  assert.equal(templates[0].members[0].tokenSpans.length, templates[0].members[0].rawFields.length);
  assert.deepEqual(defenders.source, { file: "party_templates.txt", line: 7, column: 1 });
  for (const path of ["tests/fixtures/native_sav_and_module/party_templates.txt", "big-diff-module/party_templates.txt"]) {
    const text = await readFile(path, "utf8");
    const lines = text.split(/\r\n|\n|\r/);
    for (const template of parseModuleFile("party_templates.txt", text)) {
      const line = lines[template.source.line - 1];
      assert.equal(line.slice(template.idTokenSpan.startColumn - 1, template.idTokenSpan.endColumn - 1), template.id, `${path} template ${template.index} ID`);
      assert.equal(line.slice(template.nameTokenSpan.startColumn - 1, template.nameTokenSpan.endColumn - 1), template.name, `${path} template ${template.index} name`);
      assert.deepEqual(template.rawFieldTokenSpans.map((span) => line.slice(span.startColumn - 1, span.endColumn - 1)), template.rawFields);
    }
  }

  const questsText = await readFile(new URL("./fixtures/native_sav_and_module/quests.txt", import.meta.url), "utf8");
  const quests = parseModuleFile("quests.txt", questsText);
  assert.equal(quests.length, 91);
  assert.equal(quests[0].flags, 2);
  assert.equal(quests[0].rawFieldTokenSpans.length, quests[0].rawFields.length);
  assert.match(quests[0].description, /asked_you_to_take_a_message/);
  assert.deepEqual(quests[0].source, { file: "quests.txt", line: 3 });
  const skills = parseModuleFile("skills.txt", "1\nskl_test Riding 12 10 description");
  assert.deepEqual(skills[0].rawFieldTokenSpans, [
    { startColumn: 1, endColumn: 9 }, { startColumn: 10, endColumn: 16 }, { startColumn: 17, endColumn: 19 }, { startColumn: 20, endColumn: 22 }, { startColumn: 23, endColumn: 34 },
  ]);
});

test("mesh and information-page parsers retain processor fields with source locations", async () => {
  const meshText = await readFile(new URL("./fixtures/native_sav_and_module/meshes.txt", import.meta.url), "utf8");
  const meshes = parseModuleFile("meshes.txt", meshText);
  assert.equal(meshes.length, 555);
  assert.deepEqual(meshes[0], {
    index: 0, id: "mesh_pic_bandits", flags: 0, mesh: "pic_bandits",
    parameters: [0, 0, 0, 0, 0, 0, 1, 1, 1],
    rawParameters: ["0.000000", "0.000000", "0.000000", "0.000000", "0.000000", "0.000000", "1.000000", "1.000000", "1.000000"],
    parameterTokenSpans: [{ startColumn: 32, endColumn: 40 }, { startColumn: 41, endColumn: 49 }, { startColumn: 50, endColumn: 58 }, { startColumn: 59, endColumn: 67 }, { startColumn: 68, endColumn: 76 }, { startColumn: 77, endColumn: 85 }, { startColumn: 86, endColumn: 94 }, { startColumn: 95, endColumn: 103 }, { startColumn: 104, endColumn: 112 }],
    rawFieldTokenSpans: [{ startColumn: 1, endColumn: 17 }, { startColumn: 18, endColumn: 19 }, { startColumn: 20, endColumn: 31 }, { startColumn: 32, endColumn: 40 }, { startColumn: 41, endColumn: 49 }, { startColumn: 50, endColumn: 58 }, { startColumn: 59, endColumn: 67 }, { startColumn: 68, endColumn: 76 }, { startColumn: 77, endColumn: 85 }, { startColumn: 86, endColumn: 94 }, { startColumn: 95, endColumn: 103 }, { startColumn: 104, endColumn: 112 }],
    source: { file: "meshes.txt", line: 2 },
  });
  const bigDiffMeshText = await readFile("big-diff-module/meshes.txt", "utf8");
  for (const [sourceText, records] of [[meshText, meshes], [bigDiffMeshText, parseModuleFile("meshes.txt", bigDiffMeshText)]]) {
    const lines = sourceText.split(/\r\n|\n|\r/);
    for (const mesh of records) {
      const line = lines[mesh.source.line - 1];
      assert.equal(mesh.parameterTokenSpans.length, mesh.rawParameters.length);
      assert.deepEqual(mesh.parameterTokenSpans, mesh.rawFieldTokenSpans.slice(3));
      assert.deepEqual(mesh.parameterTokenSpans.map((span) => line.slice(span.startColumn - 1, span.endColumn - 1)), mesh.rawParameters);
    }
  }

  const postfxText = "postfx_paramsfile version 1\n1\npfx_test 1 10 0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1.0 1.1 1.2";
  const postfxRecords = parseModuleFile("postfx.txt", postfxText);
  const postfxLine = postfxText.split(/\r\n|\n|\r/)[2];
  for (const postfx of postfxRecords) {
    assert.equal(postfx.parameterTokenSpans.length, postfx.rawParameters.length);
    assert.deepEqual(postfx.parameterTokenSpans, postfx.rawFieldTokenSpans.slice(3));
    assert.deepEqual(postfx.parameterTokenSpans.map((span) => postfxLine.slice(span.startColumn - 1, span.endColumn - 1)), postfx.rawParameters);
  }

  const infoText = await readFile(new URL("./fixtures/native_sav_and_module/info_pages.txt", import.meta.url), "utf8");
  const pages = parseModuleFile("info_pages.txt", infoText);
  assert.equal(pages.length, 6);
  assert.equal(pages[0].id, "ip_morale");
  assert.equal(pages[0].title, "Morale");
  assert.match(pages[0].text, /^Morale_represents/);
  assert.deepEqual(pages[0].source, { file: "info_pages.txt", line: 3 });
  assert.equal(pages[0].rawFieldTokenSpans.length, pages[0].rawFields.length);
  assert.deepEqual(pages[0].rawFieldTokenSpans.map((span) => infoText.split(/\r\n|\n|\r/)[2].slice(span.startColumn - 1, span.endColumn - 1)), pages[0].rawFields);
});

test("particle-system parser retains all compiler rows and source lines", async () => {
  const text = await readFile(new URL("./fixtures/native_sav_and_module/particle_systems.txt", import.meta.url), "utf8");
  const systems = parseModuleFile("particle_systems.txt", text);
  assert.equal(systems.length, 60);
  assert.deepEqual(systems[0].rawHeader, ["psys_game_rain", "274", "prtcl_rain", "500", "0.500000", "0.330000", "1.000000", "10.000000", "0.000000"]);
  assert.equal(systems[0].rawCurves.length, 5);
  assert.deepEqual(systems[0].rawEmission, ["8.200000", "8.200000", "0.200000", "0.000000", "0.000000", "-10.000000", "0.000000"]);
  assert.deepEqual(systems[0].rawAngular, ["0.000000", "0.500000"]);
  assert.deepEqual(systems[0].source, { file: "particle_systems.txt", line: 3 });
  assert.equal(systems[0].angularSource.line, 10);
  const lines = text.split(/\r\n|\n|\r/);
  const tokenText = (line, span) => line.slice(span.startColumn - 1, span.endColumn - 1);
  for (const system of systems) {
    assert.deepEqual(system.rawHeaderTokenSpans.map((span) => tokenText(lines[system.source.line - 1], span)), system.rawHeader);
    for (let curve = 0; curve < system.rawCurves.length; curve += 1) {
      assert.deepEqual(system.curveTokenSpans[curve].map((span) => tokenText(lines[system.curveSources[curve].line - 1], span)), system.rawCurves[curve]);
    }
    assert.deepEqual(system.emissionTokenSpans.map((span) => tokenText(lines[system.emissionSource.line - 1], span)), system.rawEmission);
    assert.deepEqual(system.angularTokenSpans.map((span) => tokenText(lines[system.angularSource.line - 1], span)), system.rawAngular);
  }
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/particle_systems.txt"], ["Big Diff", "big-diff-module/particle_systems.txt"]]) {
    const sourceText = await readFile(path, "utf8");
    const sourceLines = sourceText.split(/\r\n|\n|\r/);
    const parsed = parseModuleFile("particle_systems.txt", sourceText);
    for (const system of parsed) {
      const check = (lineNumber, values, spans, label) => assert.deepEqual(spans.map((span) => sourceLines[lineNumber - 1].slice(span.startColumn - 1, span.endColumn - 1)), values, `${name} ${system.id} ${label} maps to source`);
      check(system.source.line, system.rawHeader, system.rawHeaderTokenSpans, "header");
      system.rawCurves.forEach((row, index) => check(system.curveSources[index].line, row, system.curveTokenSpans[index], `curve ${index}`));
      check(system.emissionSource.line, system.rawEmission, system.emissionTokenSpans, "emission");
      check(system.angularSource.line, system.rawAngular, system.angularTokenSpans, "angular");
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "particle_systems.txt": { status: "parsed", recordCount: parsed.length } },
      entities: { particle_systems: parsed }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} dictionary re-exports byte-identically`);
    const malformed = JSON.parse(serialized);
    malformed.entities.particle_systems[0].curveTokenSpans[0][0] = "1:3";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed particle-system header or payload token spans/);
  }
});

test("scene parser retains header, passage/chest lists, terrain token and locations", async () => {
  const text = await readFile(new URL("./fixtures/native_sav_and_module/scenes.txt", import.meta.url), "utf8");
  const scenes = parseModuleFile("scenes.txt", text);
  assert.equal(scenes.length, 554);
  assert.deepEqual(scenes[0].rawHeader, ["scn_random_scene", "random_scene", "1792", "none", "none", "0.000000", "0.000000", "240.000000", "240.000000", "-0.500000", "0x300028000003e8fa0000034e00004b34000059be"]);
  const lines = text.split(/\r\n|\n|\r/);
  const tokenText = (line, span) => line.slice(span.startColumn - 1, span.endColumn - 1);
  assert.deepEqual(scenes[0].rawHeaderTokenSpans.map((span) => tokenText(lines[scenes[0].source.line - 1], span)), scenes[0].rawHeader);
  const inn = scenes.find(({ id }) => id === "scn_the_happy_boar");
  assert.deepEqual(inn.passageTokenSpans.map((span) => tokenText(lines[inn.passageSource.line - 1], span)), inn.passages);
  assert.deepEqual(inn.chestTokenSpans.map((span) => tokenText(lines[inn.chestSource.line - 1], span)), inn.chestTroops);
  assert.equal(tokenText(lines[inn.outerTerrainSource.line - 1], inn.outerTerrainTokenSpan), inn.outerTerrain);
  assert.deepEqual(inn.passages, ["51"]);
  assert.deepEqual(inn.chestTroops, ["822"]);
  assert.equal(inn.outerTerrain, "0");
  assert.equal(inn.source.line, 211);
  assert.equal(inn.outerTerrainSource.line, 214);
});

test("troop parser retains compiled header and five payload rows with source lines", async () => {
  const text = await readFile(new URL("./fixtures/native_sav_and_module/troops.txt", import.meta.url), "utf8");
  const troops = parseModuleFile("troops.txt", text);
  assert.equal(troops.length, 1072);
  assert.equal(troops[0].id, "trp_player");
  assert.deepEqual(troops[0].rawHeaderFields, ["trp_player", "Player", "Player", "0", "268435472", "0", "0", "13", "0", "0"]);
  assert.equal(troops[0].rawHeaderTokenSpans.length, troops[0].rawHeaderFields.length);
  assert.deepEqual(troops[0].rawHeaderTokenSpans.slice(0, 3), [
    { startColumn: 1, endColumn: 11 }, { startColumn: 12, endColumn: 18 }, { startColumn: 19, endColumn: 25 },
  ]);
  assert.equal(troops[0].rawPayloadRows.length, 5);
  assert.match(troops[0].rawPayloadRows[0], /-1 0/);
  assert.deepEqual(troops[0].source, { file: "troops.txt", line: 3 });
  assert.deepEqual(troops[0].payloadSources.map(({ line }) => line), [4, 5, 6, 7, 8]);
  const bigDiffText = await readFile("big-diff-module/troops.txt", "utf8");
  for (const [path, parsed, sourceText] of [["Native", troops, text], ["Big Diff", parseModuleFile("troops.txt", bigDiffText), bigDiffText]]) {
    const lines = sourceText.split(/\r\n|\n|\r/);
    for (const troop of parsed) {
      const headerLine = lines[troop.source.line - 1];
      assert.deepEqual(troop.rawHeaderTokenSpans.map(({ startColumn, endColumn }) => headerLine.slice(startColumn - 1, endColumn - 1)), troop.rawHeaderFields, `${path} ${troop.id} header token lineage`);
      assert.equal(troop.payloadTokenColumns.length, troop.rawPayloadRows.length, `${path} ${troop.id} payload rows`);
      assert.equal(troop.payloadTokenSpans.length, troop.rawPayloadRows.length, `${path} ${troop.id} payload span rows`);
      troop.rawPayloadRows.forEach((row, rowIndex) => {
        const tokens = [...row.matchAll(/\S+/g)];
        const columns = troop.payloadTokenColumns[rowIndex];
        const spans = troop.payloadTokenSpans[rowIndex];
        assert.deepEqual(columns, tokens.map(({ index }) => index + 1), `${path} ${troop.id} row ${rowIndex} start columns`);
        assert.deepEqual(spans, tokens.map(({ index, 0: raw }) => ({ startColumn: index + 1, endColumn: index + raw.length + 1 })), `${path} ${troop.id} row ${rowIndex} exact token spans`);
        assert.deepEqual(columns.map((column, tokenIndex) => row.slice(column - 1, column - 1 + tokens[tokenIndex][0].length)), tokens.map(([token]) => token), `${path} ${troop.id} row ${rowIndex} token text`);
        assert.equal(lines[troop.payloadSources[rowIndex].line - 1], row, `${path} ${troop.id} row ${rowIndex} source line`);
      });
    }
  }
});

test("item parser retains raw definition, stock, triggers and source lines", async () => {
  const text = await readFile(new URL("./fixtures/native_sav_and_module/item_kinds1.txt", import.meta.url), "utf8");
  const items = parseModuleFile("item_kinds1.txt", text);
  assert.equal(items.length, 620);
  assert.equal(items[0].id, "itm_no_item");
  assert.equal(items[0].rawHeaderFields.length, 23);
  assert.equal(items[0].rawHeaderTokenSpans.length, items[0].rawHeaderFields.length);
  assert.deepEqual(items[0].rawHeaderTokenSpans[0], { startColumn: 2, endColumn: 13 });
  assert.deepEqual(items[0].source, { file: "item_kinds1.txt", line: 3 });
  const horse = items.find(({ id }) => id === "itm_steppe_horse");
  assert.deepEqual(horse.merchandiseFactions, [16, 17]);
  assert.equal(horse.merchandiseFactionTokenSpans.length, horse.merchandiseFactions.length);
  assert.deepEqual(horse.merchandiseFactionsSource, { file: "item_kinds1.txt", line: 581, countLine: 580 });
  const triggered = items.find(({ rawTriggers }) => rawTriggers.length);
  assert.equal(triggered.rawTriggers.length, 1);
  assert.equal(triggered.triggerSources[0].line, 1170);
  assert.ok(triggered.rawTriggerTokenSpans[0].length > 0);
  assert.deepEqual(triggered.rawTriggerTokenSpans[0].map((span) => triggered.rawTriggers[0].slice(span.startColumn - 1, span.endColumn - 1)), triggered.rawTriggers[0].trim().split(/\s+/));
  const bigDiffText = await readFile("big-diff-module/item_kinds1.txt", "utf8");
  const bigDiffItems = parseModuleFile("item_kinds1.txt", bigDiffText);
  assert.equal(items.reduce((count, item) => count + item.rawTriggers.length, 0), 32);
  assert.equal(bigDiffItems.reduce((count, item) => count + item.rawTriggers.length, 0), 99);
  for (const [name, sourceItems, sourceText] of [["Native", items, text], ["Big Diff", bigDiffItems, bigDiffText]]) {
    const sourceLines = sourceText.split(/\r\n|\n|\r/);
    for (const item of sourceItems) {
      for (const [countSource, expectedCount] of [[item.merchandiseFactionCountSource, item.merchandiseFactionCount], [item.triggerCountSource, item.triggerCount]]) {
        const line = sourceLines[countSource.line - 1];
        const token = line.slice(countSource.tokenSpan.startColumn - 1, countSource.tokenSpan.endColumn - 1);
        assert.equal(token, String(expectedCount));
      }
      assert.equal(item.merchandiseFactionCount, item.merchandiseFactions.length);
      assert.equal(item.triggerCount, item.rawTriggers.length);
      assert.equal(item.rawTriggerTokenSpans.length, item.rawTriggers.length);
      assert.equal(item.meshVariations.length, Number(item.rawHeaderFields[3]));
      item.meshVariations.forEach((variation, variationIndex) => {
        const meshOffset = 4 + variationIndex * 2;
        const meshSpan = variation.meshTokenSpan;
        const maskSpan = variation.modifierMaskTokenSpan;
        const sourceLine = sourceLines[item.source.line - 1];
        assert.equal(sourceLine.slice(meshSpan.startColumn - 1, meshSpan.endColumn - 1), variation.mesh);
        assert.equal(sourceLine.slice(maskSpan.startColumn - 1, maskSpan.endColumn - 1), variation.modifierMask.toString());
        assert.deepEqual(meshSpan, item.rawHeaderTokenSpans[meshOffset]);
        assert.deepEqual(maskSpan, item.rawHeaderTokenSpans[meshOffset + 1]);
      });
      item.rawTriggers.forEach((raw, triggerIndex) => {
        const tokens = raw.trim() ? raw.trim().split(/\s+/) : [];
        const line = sourceLines[item.triggerSources[triggerIndex].line - 1];
        assert.deepEqual(item.rawTriggerTokenSpans[triggerIndex].map((span) => line.slice(span.startColumn - 1, span.endColumn - 1)), tokens);
      });
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "item_kinds1.txt": { status: "parsed", recordCount: sourceItems.length } },
      entities: { item_kinds: sourceItems }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} item dictionary round-trips byte-identically`);
    const malformed = JSON.parse(serialized);
    malformed.entities.item_kinds[0].rawHeaderTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed item header token spans or projected fields/);
  }
});

test("static faction reference analysis resolves positional candidates and retains exact source spans", () => {
  const result = analyzeModuleReferences({
    "factions.txt": [{ index: 0, id: "fac_a", name: "Faction A" }],
    "troops.txt": [
      { index: 0, id: "trp_a", staticFactionIndex: 0, rawHeaderTokenSpans: Array(8).fill(null).map((_, index) => index === 7 ? { startColumn: 21, endColumn: 22 } : null), source: { file: "troops.txt", line: 4 } },
      { index: 1, id: "trp_bad", staticFactionIndex: 4, rawHeaderTokenSpans: [], source: { file: "troops.txt", line: 10 } },
    ],
    "item_kinds1.txt": [{
      index: 0, id: "itm_a", merchandiseFactions: [0, -1],
      merchandiseFactionTokenSpans: [{ startColumn: 2, endColumn: 3 }, { startColumn: 4, endColumn: 6 }],
      merchandiseFactionsSource: { file: "item_kinds1.txt", line: 8 },
    }],
    "party_templates.txt": [{
      index: 0, id: "pt_a", source: { file: "party_templates.txt", line: 12 },
      members: [
        { index: 0, rawFields: ["0", "2", "4", "0"], tokenSpans: [{ startColumn: 8, endColumn: 9 }] },
        { index: 1, rawFields: ["-1"], tokenSpans: [{ startColumn: 18, endColumn: 20 }] },
        { index: 2, rawFields: ["9", "1", "2", "0"], tokenSpans: [{ startColumn: 25, endColumn: 26 }] },
      ],
    }],
  });
  const [troops, items, templates] = result.relations;
  assert.equal(result.evidenceLevel, "positional-index-candidate");
  assert.deepEqual([troops.observed, troops.resolvedCandidates, troops.unresolvedCandidates], [2, 1, 1]);
  assert.equal(troops.resolvedExamples[0].target.id, "fac_a");
  assert.deepEqual(troops.resolvedExamples[0].source.tokenSpan, { startColumn: 21, endColumn: 22 });
  assert.deepEqual([items.observed, items.resolvedCandidates, items.unresolvedCandidates], [2, 1, 1]);
  assert.deepEqual(items.unresolvedExamples[0].source.tokenSpan, { startColumn: 4, endColumn: 6 });
  assert.equal(items.unresolvedExamples[0].target.id, null);
  assert.deepEqual([templates.observed, templates.resolvedCandidates, templates.unresolvedCandidates], [2, 1, 1], "empty -1 stacks are omitted while invalid troop indices remain visible");
  assert.equal(templates.basis.includes("troop ID, minimum, maximum"), true);
  assert.deepEqual(templates.resolvedExamples[0].source.tokenSpan, { startColumn: 8, endColumn: 9 });
});

test("typed opcode entity IDs resolve against present module tables and report absent targets separately", () => {
  const result = analyzeModuleReferences({
    "menus.txt": [{ index: 0, id: "menu_a", name: "Menu A" }],
    "item_kinds1.txt": [{ index: 0, id: "itm_a", name: "Item A" }],
    "troops.txt": [{ index: 0, id: "trp_hero", name: "Hero" }],
    "parties.txt": [{ index: 0, id: "p_joiner", name: "Joiner" }],
    "quick_strings.txt": [{ index: 0, id: "qstr_a", text: "Quick" }],
    "particle_systems.txt": [{ index: 0, id: "psys_a" }],
    "scene_props.txt": [{ index: 0, id: "spr_a" }, { index: 1, id: "spr_b" }],
    "actions.txt": [{ index: 0, id: "anim_a" }],
    operationIR: [
      {
        file: "scripts.txt", identity: "scripts.txt/script_a/operations", index: 7,
        opcode: { name: "start_presentation" },
        operands: [{ kind: "tagged", namespace: "menu", role: "<menu_id>", value: "0" }],
        operandSources: [{ startColumn: 12, endColumn: 14 }], source: { file: "scripts.txt", line: 20 },
      },
      {
        file: "scripts.txt", identity: "scripts.txt/script_a/operations", index: 8,
        opcode: { name: "call_script" },
        operands: [{ kind: "tagged", namespace: "script", role: "<script_id>", value: "3" }],
        operandSources: [{ startColumn: 22, endColumn: 24 }], source: { file: "scripts.txt", line: 21 },
      },
      {
        file: "scripts.txt", index: 9, opcode: { name: "store" },
        operands: [{ kind: "tagged", namespace: "menu", role: "<value>", value: "0" }],
      },
      ...[
        ["item", "<item_kind_id>", "0"], ["troop", "<troop_id_hero>", "0"],
        ["party", "<joiner_party_id>", "0"], ["party", "<host_party_id>", "0"],
        ["quick_string", "<string_id>", "0"], ["particle_system", "<par_sys_id>", "0"],
        ["scene_prop", "<old_scene_prop_id>", "0"], ["scene_prop", "<new_scene_prop_id>", "1"],
        ["animation", "<anim_id>", "0"],
      ].map(([namespace, role, value], index) => ({
        file: "scripts.txt", identity: "script_aliases", index: index + 10,
        opcode: { name: "alias_test" }, operands: [{ kind: "tagged", namespace, role, value }],
        rawOperands: [`encoded-${namespace}-${role}`],
        operandSources: [{ startColumn: 1, endColumn: 2 }], source: { file: "scripts.txt", line: index + 30 },
      })),
    ],
  });
  const menuRelation = result.relations.find(({ id }) => id === "opcode.menu.typedId");
  const scriptRelation = result.relations.find(({ id }) => id === "opcode.script.typedId");
  assert.deepEqual([menuRelation.observed, menuRelation.resolvedCandidates, menuRelation.unresolvedCandidates], [1, 1, 0]);
  assert.equal(menuRelation.resolvedExamples[0].target.id, "menu_a");
  assert.deepEqual(menuRelation.resolvedExamples[0].source.tokenSpan, { startColumn: 12, endColumn: 14 });
  assert.deepEqual([scriptRelation.observed, scriptRelation.notCheckedMissingTable], [0, 1]);
  assert.equal(scriptRelation.missingTableExamples[0].target.index, 3);
  for (const namespace of ["item", "troop", "party", "quick_string", "particle_system", "scene_prop", "animation"]) {
    const relation = result.relations.find(({ id }) => id === `opcode.${namespace}.typedId`);
    assert.ok(relation && relation.resolvedCandidates > 0, `${namespace} documented ID-role aliases resolve to their namespace table`);
  }
  assert.equal(result.relations.some(({ id }) => id === "opcode.menu.typedId") && menuRelation.observed === 1, true, "generic value operands are excluded");
});

test("typed entity namespace and opcode ID role conflicts are retained without cross-mapping", () => {
  const result = analyzeModuleReferences({
    "parties.txt": [{ index: 0, id: "p_a" }],
    "troops.txt": [{ index: 0, id: "trp_a" }],
    "quests.txt": [{ index: 0, id: "qst_a" }],
    operationIR: [
      {
        file: "menus.txt", identity: "menu_a/operations", index: 12,
        opcode: { name: "troop_get_slot" },
        operands: [
          { kind: "register", namespace: "register", role: "<destination>", value: "0" },
          { kind: "tagged", namespace: "party", role: "<troop_id>", value: "0" },
          { kind: "literal", namespace: null, role: "<slot_no>", value: "1" },
        ],
        rawOperands: ["reg0", "encoded-party-0", "1"],
        operandSources: [null, { startColumn: 18, endColumn: 32 }, null],
        source: { file: "menus.txt", line: 93 },
      },
      {
        file: "conversation.txt", identity: "dialog_a/operations", index: 3,
        opcode: { name: "party_get_slot" },
        operands: [
          { kind: "register", namespace: "register", role: "<destination>", value: "0" },
          { kind: "tagged", namespace: "quest", role: "<party_id>", value: "0" },
          { kind: "literal", namespace: null, role: "<slot_no>", value: "1" },
        ],
        rawOperands: ["reg0", "encoded-quest-0", "1"],
        operandSources: [null, { startColumn: 11, endColumn: 24 }, null],
        source: { file: "conversation.txt", line: 2239 },
      },
      {
        file: "scripts.txt", identity: "script_a/operations", index: 4,
        opcode: { name: "troop_get_slot" },
        operands: [{ kind: "tagged", namespace: "local_variable", role: "<troop_id>", value: "0" }],
        rawOperands: ["$troop"],
        source: { file: "scripts.txt", line: 30 },
      },
    ],
  });
  assert.equal(result.roleConflicts.observed, 2);
  assert.equal(result.roleConflicts.omittedExamples, 0);
  assert.deepEqual(result.roleConflicts.examples.map(({ taggedNamespace, expectedNamespace, source }) => ({ taggedNamespace, expectedNamespace, table: source.table, line: source.line, operandIndex: source.operandIndex })), [
    { taggedNamespace: "party", expectedNamespace: "troop", table: "menus.txt", line: 93, operandIndex: 1 },
    { taggedNamespace: "quest", expectedNamespace: "party", table: "conversation.txt", line: 2239, operandIndex: 1 },
  ]);
  assert.equal(result.roleConflicts.examples[0].rawToken, "encoded-party-0");
  assert.deepEqual(result.roleConflicts.examples[0].source.tokenSpan, { startColumn: 18, endColumn: 32 });
  assert.equal(result.relations.find(({ id }) => id === "opcode.party.typedId"), undefined, "conflicting operands are not mapped into the tagged namespace table");
  assert.equal(result.relations.find(({ id }) => id === "opcode.quest.typedId"), undefined);
});

test("menu parser retains menu and item operation blocks with source lines", async () => {
  const text = await readFile(new URL("./fixtures/native_sav_and_module/menus.txt", import.meta.url), "utf8");
  const menus = parseModuleFile("menus.txt", text);
  assert.equal(menus.length, 217);
  assert.equal(menus.reduce((total, menu) => total + menu.items.length, 0), 554);
  const start = menus[0];
  assert.equal(start.id, "menu_start_game_0");
  assert.equal(start.items[0].id, "mno_continue");
  assert.equal(start.items[0].consequences[0].opcode, 2060);
  assert.equal(start.source.line, 3);
  assert.equal(start.items[0].source.line, 4);
  assert.ok(menus.some((menu) => menu.conditions.length > 0 || menu.items.some((item) => item.conditions.length > 0)));
  for (const path of ["tests/fixtures/native_sav_and_module/menus.txt", "big-diff-module/menus.txt"]) {
    const source = await readFile(path, "utf8");
    const lines = source.split(/\r\n|\n|\r/);
    const records = parseModuleFile("menus.txt", source);
    for (const menu of records) {
      const line = lines[menu.source.line - 1];
      assert.ok(line.startsWith(menu.id), `${path} menu ${menu.index} ID starts at column 1`);
      assert.doesNotMatch(menu.id, /\s/, `${path} menu ${menu.index} ID is one token`);
      assert.equal(line.slice(menu.idTokenSpan.startColumn - 1, menu.idTokenSpan.endColumn - 1), menu.id, `${path} menu ${menu.index} ID span`);
      assert.deepEqual(menu.rawHeaderTokenSpans.map(({ startColumn, endColumn }) => line.slice(startColumn - 1, endColumn - 1)), menu.rawHeaderFields, `${path} menu ${menu.index} header token spans`);
      for (const [itemIndex, item] of menu.items.entries()) {
        const itemLine = lines[item.source.line - 1];
        assert.equal(itemLine.slice(item.source.column - 1, item.source.column - 1 + item.id.length), item.id, `${path} menu ${menu.index} item ${itemIndex} ID span`);
        assert.equal(itemLine.slice(item.idTokenSpan.startColumn - 1, item.idTokenSpan.endColumn - 1), item.id, `${path} menu ${menu.index} item ${itemIndex} explicit ID span`);
        assert.equal(itemLine.slice(item.textTokenSpan.startColumn - 1, item.textTokenSpan.endColumn - 1), item.rawText, `${path} menu ${menu.index} item ${itemIndex} text token span`);
        assert.equal(itemLine.slice(item.doorTokenSpan.startColumn - 1, item.doorTokenSpan.endColumn - 1), item.rawDoor, `${path} menu ${menu.index} item ${itemIndex} door token span`);
      }
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: path.includes("big-diff-module") ? "Big Diff" : "Native" },
      tableDiagnostics: { "menus.txt": { status: "parsed", recordCount: records.length } },
      entities: { menus: records }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${path} menu dictionary round-trips byte-identically`);
    const malformed = JSON.parse(serialized);
    malformed.entities.menus[0].rawHeaderTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed menu header token spans or item count/);
  }
});

test("strings and tableau parsers retain source lines and raw operation data", async () => {
  const stringsText = await readFile(new URL("./fixtures/native_sav_and_module/strings.txt", import.meta.url), "utf8");
  const strings = parseModuleFile("strings.txt", stringsText);
  assert.equal(strings.length, 3399);
  assert.equal(strings[0].text, "NO_STRING!");
  assert.deepEqual(strings[0].source, { file: "strings.txt", line: 3 });
  for (const [name, path] of [["Native", "tests/fixtures/native_sav_and_module/strings.txt"], ["Big Diff", "big-diff-module/strings.txt"]]) {
    const source = await readFile(path, "utf8");
    const lines = source.split(/\r\n|\n|\r/);
    const records = parseModuleFile("strings.txt", source);
    for (const record of records) {
      const line = lines[record.source.line - 1];
      assert.equal(record.rawFieldTokenSpans.length, record.rawFields.length, `${path} row ${record.index} span count`);
      assert.deepEqual(record.rawFieldTokenSpans.map(({ startColumn, endColumn }) => line.slice(startColumn - 1, endColumn - 1)), record.rawFields, `${path} row ${record.index} tokens`);
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "strings.txt": { status: "parsed", recordCount: records.length } },
      entities: { strings: records }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} string dictionary round-trips byte-identically`);
    const malformed = JSON.parse(serialized);
    malformed.entities.strings[0].rawFieldTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed string-table token spans or raw fields/);
  }
  const tableauText = await readFile(new URL("./fixtures/native_sav_and_module/tableau_materials.txt", import.meta.url), "utf8");
  const tableaus = parseModuleFile("tableau_materials.txt", tableauText);
  assert.equal(tableaus.length, 55);
  assert.equal(tableaus[0].id, "tab_game_character_sheet");
  assert.equal(tableaus[0].rawHeaderFields.length, 9);
  assert.equal(tableaus[0].operations[0].opcode, 23);
  assert.deepEqual(tableaus[0].source, { file: "tableau_materials.txt", line: 2 });
});

test("skin parser preserves framed raw records and reports nested counts", () => {
  const text = "skins_file version 1\n1\nman 0\nbody calf hand\nhead 0\n0\n\n0\n\n0\n0\n2 10 20 1 1 hair_mat beard_mat 30 40 0 2 colorA colorB\n0\nskel 1.0\n0 0\n0\n";
  const skins = parseModuleFile("skins.txt", text);
  const lines = text.split(/\r\n|\n|\r/);
  assert.equal(skins.length, 1);
  assert.equal(skins[0].id, "man");
  assert.equal(skins[0].faceKeyCount, 0);
  assert.equal(skins[0].rawLines.length, 14);
  assert.equal(skins[0].source.line, 3);
  assert.equal(skins[0].faceTextureCount, 2);
  assert.deepEqual(skins[0].faceTextureEntries.map(({ rawFields }) => rawFields), [
    ["10", "20", "1", "1", "hair_mat", "beard_mat"], ["30", "40", "0", "2", "colorA", "colorB"],
  ]);
  const faceTextureLine = lines[11];
  for (const entry of skins[0].faceTextureEntries) {
    assert.deepEqual(entry.tokenSpans.map((span) => faceTextureLine.slice(span.startColumn - 1, span.endColumn - 1)), entry.rawFields);
  }
  for (const { line, tokenSpans } of skins[0].tokenSpansByLine) {
    assert.ok(skins[0].sourceLines.includes(line));
    const rawTokens = lines[line - 1].trim() ? lines[line - 1].trim().split(/\s+/) : [];
    assert.deepEqual(tokenSpans.map((span) => lines[line - 1].slice(span.startColumn - 1, span.endColumn - 1)), rawTokens);
  }
});

test("dialog-state and quick-string tables retain identity, text and line positions", () => {
  assert.deepEqual(parseModuleFile("dialog_states.txt", "start\nclose_window\n"), [
    { index: 0, id: "start", tokenSpan: { startColumn: 1, endColumn: 6 }, source: { file: "dialog_states.txt", line: 1 } },
    { index: 1, id: "close_window", tokenSpan: { startColumn: 1, endColumn: 13 }, source: { file: "dialog_states.txt", line: 2 } },
  ]);
  const quickStringText = "1\nqstr_continue Continue_Now";
  const quickStrings = parseModuleFile("quick_strings.txt", quickStringText);
  assert.deepEqual(quickStrings, [
    { index: 0, id: "qstr_continue", text: "Continue_Now", rawFields: ["qstr_continue", "Continue_Now"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 14 }, { startColumn: 15, endColumn: 27 }], source: { file: "quick_strings.txt", line: 2 } },
  ]);
  assert.deepEqual(quickStrings[0].rawFieldTokenSpans.map((span) => quickStringText.split("\n")[1].slice(span.startColumn - 1, span.endColumn - 1)), quickStrings[0].rawFields);
});

test("Module System diagnostic usage tables retain raw rows and source positions", () => {
  assert.deepEqual(parseModuleFile("variable_uses.txt", "0\n12\n"), [
    { index: 0, uses: 0, raw: "0", tokenSpan: { startColumn: 1, endColumn: 2 }, source: { file: "variable_uses.txt", line: 1 } },
    { index: 1, uses: 12, raw: "12", tokenSpan: { startColumn: 1, endColumn: 3 }, source: { file: "variable_uses.txt", line: 2 } },
  ]);
  assert.deepEqual(parseModuleFile("tag_uses.txt", "1 8 3;2 9 4;\n"), [
    { index: 0, raw: "1 8 3;2 9 4;", entries: [
      { tagIndex: 1, objectIndex: 8, useCount: 3, raw: "1 8 3", tokenSpans: [{ startColumn: 1, endColumn: 2 }, { startColumn: 3, endColumn: 4 }, { startColumn: 5, endColumn: 6 }], source: { file: "tag_uses.txt", line: 1 } },
      { tagIndex: 2, objectIndex: 9, useCount: 4, raw: "2 9 4", tokenSpans: [{ startColumn: 7, endColumn: 8 }, { startColumn: 9, endColumn: 10 }, { startColumn: 11, endColumn: 12 }], source: { file: "tag_uses.txt", line: 1 } },
    ], source: { file: "tag_uses.txt", line: 1 } },
  ]);
});

test("module reader reports missing required files and malformed records with source location", () => {
  const result = parseModule(new Map());
  assert.equal(result.ok, false);
  assert.deepEqual(result.missing, REQUIRED_MODULE_FILES);
  assert.throws(() => parseModuleFile("quests.txt", "questsfile version 1\n-1"), (error) =>
    error instanceof ModuleFormatError && /Unreasonable entity count/.test(error.message));
});

test("complete module table set exposes schema-ready entity arrays and settings", () => {
  const headers = {
    "factions.txt": "factionsfile version 1", "info_pages.txt": "infopagesfile version 1",
    "item_kinds1.txt": "itemsfile version 3", "map_icons.txt": "map_icons_file version 1",
    "menus.txt": "menusfile version 1", "particle_systems.txt": "particle_systemsfile version 1",
    "parties.txt": "partiesfile version 1", "party_templates.txt": "partytemplatesfile version 1",
    "quests.txt": "questsfile version 1", "scenes.txt": "scenesfile version 1",
    "strings.txt": "stringsfile version 1", "troops.txt": "troopsfile version 2",
  };
  const files = new Map(REQUIRED_MODULE_FILES.map((name) => [name,
    name === "module.ini" ? "dont_load_regular_troop_inventories = 1\n"
      : name === "variables.txt" ? ""
        : name === "meshes.txt" || name === "tableau_materials.txt" ? "0\n"
        : name === "parties.txt" ? "partiesfile version 1\n0 0\n"
          : `${headers[name]}\n0\n`,
  ]));
  files.set("scripts.txt", "scriptsfile version 1\n1\nscript_fixture -1\n1 1 1 936748722493063168\n");
  const result = parseModule(files);
  assert.equal(result.ok, true);
  assert.deepEqual(result.module.entities.factions, []);
  assert.deepEqual(result.module.entities.troops, []);
  assert.equal(result.module.settings.dont_load_regular_troop_inventories, "1");
  assert.equal(result.module.tableDiagnostics["module.ini"].keySources.dont_load_regular_troop_inventories, 1);
  const iniSources = result.module.tableDiagnostics["module.ini"].settings;
  const iniLines = "dont_load_regular_troop_inventories = 1\n".split("\n");
  assert.equal(iniSources.length, 1);
  assert.equal(iniLines[0].slice(iniSources[0].keyTokenSpan.startColumn - 1, iniSources[0].keyTokenSpan.endColumn - 1), "dont_load_regular_troop_inventories");
  assert.equal(iniLines[0].slice(iniSources[0].valueTokenSpan.startColumn - 1, iniSources[0].valueTokenSpan.endColumn - 1), "1");
  assert.deepEqual(result.module.variables, []);
  assert.equal(result.module.optionalModuleFiles["scripts.txt"].status, "parsed");
  assert.equal(result.module.optionalModuleFiles["scripts.txt"].records[0].id, "script_fixture");
  assert.equal(result.module.operationIR.length, 1);
  assert.equal(result.module.operationIR[0].opcode.name, "call_script");
  assert.equal(result.module.operationIR[0].file, "scripts.txt");
  assert.match(result.module.operationIR[0].identity, /script_fixture/);
  assert.equal(result.module.scriptAnalysis.calls[0].target, "script:script_fixture");
  assert.equal(result.module.scriptAnalysis.counts.unresolvedCalls, 0);
  assert.equal(result.module.unifiedDictionary.format, "warbender-module-dictionary");
  assert.equal(result.module.unifiedDictionary.scripts[0].id, "script_fixture");
  assert.doesNotThrow(() => JSON.stringify(result.module.unifiedDictionary));
  assert.equal(result.module.dictionary.generated, result.module.unifiedDictionary);
  const context = createResolverContext({ game: {}, module: result.module });
  assert.equal(context.snapshot.dictionary.generated.format, "warbender-module-dictionary");
  assert.throws(() => context.snapshot.dictionary.generated.slots.push({}), /read-only/);
  assert.equal(result.module.optionalModuleFiles["simple_triggers.txt"].status, "missing");
  assert.deepEqual(result.module.tableDiagnostics["troops.txt"], {
    file: "troops.txt", status: "parsed", formatVersion: 2, recordCount: 0,
    formatVersionSource: { file: "troops.txt", line: 1, tokenSpan: { startColumn: 20, endColumn: 21 } },
    recordCountSource: { file: "troops.txt", line: 2, tokenSpan: { startColumn: 1, endColumn: 2 } },
    identifiedCount: 0, sourceLocatedCount: 0, nestedCounts: {}, nestedCountSources: {}, keySources: {},
  });
  assert.equal(result.module.tableDiagnostics["scripts.txt"].status, "parsed");
  assert.equal(result.module.tableDiagnostics["skins.txt"].status, "missing");
});

test("ModuleDictionary gives WMMX a replaceable provider while preserving its legacy API", () => {
  const source = parseWmmx('<?xml version="1.0"?><module xmlns="https://int19h.org/WarBender/wmmx.xsd" name="Example" version="0"><slots of="troop"><slot index="0" name="health" type="int64"/></slots></module>');
  const dictionary = createModuleDictionary({ entities: {}, metadata: source, moduleName: "Example" });
  assert.equal(dictionary.format, "warbender-module-dictionary");
  assert.equal(dictionary.formatVersion, 1);
  assert.equal(dictionary.metadataProvider.source, "wmmx");
  assert.equal(dictionary.metadataProvider.getSlotAt("troop", { index: 0 }, 0, 1).name, "health");
  assert.equal(source.getSlotAt("troop", { index: 0 }, 0, 1).name, "health");
  assert.equal(Object.isFrozen(dictionary), true);
});

test("empty metadata provider permits raw module use without inventing slot semantics", () => {
  const provider = createMetadataProvider();
  assert.equal(provider.source, "none");
  assert.equal(provider.getSlotAt("troop", { index: 0 }, 0, 1), undefined);
  assert.equal(provider.getSlotsFor("troop", { index: 0 }, 1).size, 0);
});

test("source-framed script parser retains raw operation operands and source token positions", () => {
  const parsed = parseModuleFile("scripts.txt", [
    "scriptsfile version 1", "2", "script_empty -1", "0", "script_demo -1", " 2 10 2 -1 4 20 0",
  ].join("\n"));
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0].operations, []);
  assert.equal(parsed[1].id, "script_demo");
  assert.deepEqual(parsed[1].rawHeaderTokenSpans, [{ startColumn: 1, endColumn: 12 }, { startColumn: 13, endColumn: 15 }]);
  assert.deepEqual(parsed[1].rawHeaderTokenSpans.map((span) => "script_demo -1".slice(span.startColumn - 1, span.endColumn - 1)), ["script_demo", "-1"]);
  assert.equal(parsed[1].operations.length, 2);
  assert.deepEqual(parsed[1].operations[0], {
    index: 0, opcode: 10, rawOpcode: "10", operandCount: 2, operands: ["-1", "4"],
    source: {
      file: "scripts.txt", line: 6, column: 4, endColumn: 13,
      tokens: { opcode: { startColumn: 4, endColumn: 6 }, operandCount: { startColumn: 7, endColumn: 8 }, operands: [{ startColumn: 9, endColumn: 11 }, { startColumn: 12, endColumn: 13 }] },
    },
  });
  assert.deepEqual(decodeModuleOperations(parsed[1].operations)[0].operandSources, [
    { startColumn: 9, endColumn: 11 }, { startColumn: 12, endColumn: 13 },
  ]);
  assert.equal(parsed[1].source.bodyLine, 6);
  assert.deepEqual(parsed[1].operationBlockCountSource, { raw: "2", tokenSpan: { startColumn: 2, endColumn: 3 } });
  const wideOperand = parseModuleFile("scripts.txt", "scriptsfile version 1\n1\nscript_wide -1\n 1 10 1 9007199254740993\n");
  assert.equal(wideOperand[0].operations[0].operands[0], "9007199254740993");
});

test("Native 1.171 operation IR decodes known opcodes, modifiers, tagged operands and preserves unknowns", () => {
  assert.equal(MODULE_OPCODE_VERSION, "Warband Module System 1.171");
  assert.deepEqual(getModuleOpcode("call_script"), { opcode: 1, name: "call_script", operandCount: null, operandRange: { min: 1, max: null }, operandRoles: ["<script_id>"] });
  assert.equal(getModuleOpcode("troop_set_faction").opcode, 1550);
  assert.equal(decodeModuleOperand("1224979098644774912").kind, "local");
  assert.equal(decodeModuleOperand("144115188075856755").namespace, "global_variable");
  assert.deepEqual(decodeModuleOperand("9007199254740993"), { raw: "9007199254740993", kind: "literal", role: null, value: "9007199254740993", namespace: null });
  const [known, conditional, unknown] = decodeModuleOperations([
    { index: 0, opcode: 1, rawOpcode: "1", operandCount: 1, operands: ["360287970189639680"], source: { file: "scripts.txt", line: 4, column: 1 } },
    { index: 1, opcode: 1073741855, rawOpcode: "1073741855", operandCount: 2, operands: ["1", "2"], source: { file: "scripts.txt", line: 4, column: 5 } },
    { index: 2, opcode: 987654, rawOpcode: "987654", operandCount: 1, operands: ["42"], source: { file: "custom.txt", line: 8, column: 1 } },
  ], { identity: "script_demo" });
  assert.equal(known.opcode.name, "call_script");
  assert.equal(known.operands[0].kind, "tagged");
  assert.equal(conditional.opcode.name, "eq");
  assert.equal(conditional.opcode.modifiers.thisOrNext, true);
  assert.equal(conditional.arityMatches, true);
  assert.equal(unknown.opcode.name, null);
  assert.equal(unknown.arityMatches, null);
  assert.equal(unknown.rawOperands[0], "42");
  assert.equal(unknown.operands[0].value, "42");
});

test("unknown opcode diagnostics list candidate IDs without labeling them engine extensions", () => {
  const operations = decodeModuleOperations([
    { index: 0, opcode: 987654, rawOpcode: "987654", operandCount: 1, operands: ["42"] },
    { index: 1, opcode: 987654, rawOpcode: "987654", operandCount: 0, operands: [] },
    { index: 2, opcode: 3, rawOpcode: "3", operandCount: 0, operands: [] },
    { index: 3, opcode: 31, rawOpcode: "31", operandCount: 3, operands: ["1", "2", "3"] },
    { index: 4, opcode: 1910, rawOpcode: "1910", operandCount: 1, operands: ["42"] },
  ]);
  assert.deepEqual(analyzeModuleOpcodes(operations), {
    operationCount: 5,
    recognizedOperationCount: 3,
    unknownOperationCount: 2,
    unknownOpcodeIds: [{ opcode: 987654, count: 2 }],
    arityMismatchCount: 2,
    arityMismatchesByOpcode: [
      { opcode: 31, name: "eq", declaredArity: 2, operationCount: 1, observedOperandCounts: { 3: 1 } },
      { opcode: 1910, name: "jump_to_scene", declaredArity: 2, operationCount: 1, observedOperandCounts: { 1: 1 } },
    ],
    executable: false,
  });
});

test("slot analysis keeps namespace, entity scope and fixed versus dynamic slot evidence distinct", () => {
  const operations = decodeModuleOperations([
    { index: 0, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "22", "-1"], source: { file: "scripts.txt", line: 2 } },
    { index: 1, opcode: 520, rawOpcode: "520", operandCount: 3, operands: ["144115188075856755", "3", "22"], source: { file: "scripts.txt", line: 3 } },
    { index: 2, opcode: 542, rawOpcode: "542", operandCount: 3, operands: ["3", "22", "4"], source: { file: "scripts.txt", line: 4 } },
    { index: 3, opcode: 501, rawOpcode: "501", operandCount: 3, operands: ["1224979098644774912", "1224979098644774912", "7"], source: { file: "scripts.txt", line: 5 } },
    { index: 4, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "22", "1224979098644774912"], source: { file: "scripts.txt", line: 6 } },
    { index: 5, opcode: 507, rawOpcode: "507", operandCount: 3, operands: ["3", "22", "1"], source: { file: "scripts.txt", line: 7 } },
    { index: 6, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["360287970189639683", "22", "1"], source: { file: "scripts.txt", line: 8 } },
  ]);
  const analysis = analyzeModuleSlots(operations);
  const troopSlot = analysis.slots.find((slot) => slot.namespace === "troop" && slot.slotIndex === 22);
  assert.equal(troopSlot.scope.expression, "3");
  assert.deepEqual(troopSlot.accessCounts, { read: 1, write: 2, compare: 0 });
  assert.deepEqual(troopSlot.sourceFileCounts, { "scripts.txt": 3 });
  assert.equal(troopSlot.sentinelCandidates, 1);
  assert.deepEqual(troopSlot.conflicts, ["observed-value-representation-varies"]);
  assert.equal(analysis.slots.some((slot) => slot.namespace === "faction" && slot.slotIndex === 22), true);
  assert.equal(analysis.slots.some((slot) => slot.namespace === "item" && slot.slotIndex === 22), true);
  assert.equal(analysis.slots.some((slot) => slot.namespace === "troop" && slot.scope.kind === "tagged-entity-candidate" && slot.scope.index === "3"), true);
  assert.equal(analysis.counts.dynamicSlotUses, 1);
  assert.equal(analysis.dynamicSlotUses.length, 1);
  assert.equal(analysis.dynamicSlotUses[0].slot.kind, "dynamic-expression");
  assert.deepEqual(analysis.dynamicSlotUses[0].sourceFileCounts, { "scripts.txt": 1 });
  assert.equal(analysis.executable, false);
  assert.equal(analysis.counts.recognizedOperations, 7);
  assert.doesNotThrow(() => JSON.stringify(analysis));
});

test("slot flow is invalidated by unknown operations and incomplete slot signatures stay diagnostic", () => {
  const operations = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: ["1224979098644774912", "3", "22"], source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 987654, rawOpcode: "987654", operandCount: 0, operands: [], source: { file: "scripts.txt", line: 2 } },
    { index: 2, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", "1224979098644774912"], source: { file: "scripts.txt", line: 3 } },
    { index: 3, opcode: 500, rawOpcode: "500", operandCount: 2, operands: ["3", "22"], source: { file: "scripts.txt", line: 4 } },
  ], { identity: "scripts.txt/script_unknown" });
  const analysis = analyzeModuleSlots(operations);
  assert.equal(analysis.counts.directSlotDataFlows, 0);
  assert.equal(analysis.diagnostics.length, 1);
  assert.equal(analysis.diagnostics[0].kind, "truncated-slot-operation");
});

test("slot flow does not cross control-flow or script-call boundaries", () => {
  const getSlot = { opcode: 520, rawOpcode: "520", operandCount: 3, operands: ["1224979098644774912", "3", "22"] };
  const setSlot = { opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", "1224979098644774912"] };
  const boundaryOperations = decodeModuleOperations([
    { ...getSlot, index: 0, source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 4, rawOpcode: "4", operandCount: 0, operands: [], source: { file: "scripts.txt", line: 2 } },
    { ...setSlot, index: 2, source: { file: "scripts.txt", line: 3 } },
  ], { identity: "scripts.txt/script_control_boundary" });
  const acrossBranch = analyzeModuleSlots(boundaryOperations);
  assert.equal(boundaryOperations[1].flowHint, "block-boundary");
  assert.equal(acrossBranch.counts.directSlotDataFlows, 0);
  assert.equal(acrossBranch.counts.flowBoundaryBarriers, 1);

  const acrossLoop = analyzeModuleSlots(decodeModuleOperations([
    { ...getSlot, index: 0, source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 6, rawOpcode: "6", operandCount: 3, operands: ["0", "10", "1"], source: { file: "scripts.txt", line: 2 } },
    { ...setSlot, index: 2, source: { file: "scripts.txt", line: 3 } },
  ], { identity: "scripts.txt/script_loop_boundary" }));
  assert.equal(acrossLoop.counts.directSlotDataFlows, 0);
  assert.equal(acrossLoop.counts.flowBoundaryBarriers, 1);

  const inBranch = analyzeModuleSlots(decodeModuleOperations([
    { index: 0, opcode: 4, rawOpcode: "4", operandCount: 0, operands: [], source: { file: "scripts.txt", line: 1 } },
    { ...getSlot, index: 1, source: { file: "scripts.txt", line: 2 } },
    { ...setSlot, index: 2, source: { file: "scripts.txt", line: 3 } },
  ], { identity: "scripts.txt/script_in_branch" }));
  assert.equal(inBranch.counts.directSlotDataFlows, 1);
  assert.equal(inBranch.counts.flowBoundaryBarriers, 1);

  const acrossCall = analyzeModuleSlots(decodeModuleOperations([
    { ...getSlot, index: 0, source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 1, rawOpcode: "1", operandCount: 1, operands: ["936748722493063169"], source: { file: "scripts.txt", line: 2 } },
    { ...setSlot, index: 2, source: { file: "scripts.txt", line: 3 } },
  ], { identity: "scripts.txt/script_call_boundary" }));
  assert.equal(acrossCall.counts.directSlotDataFlows, 0);
  assert.equal(acrossCall.counts.flowBoundaryBarriers, 1);
});

test("slot flow honors source-declared destination clobbers without clearing unrelated values", () => {
  const getSlot = { opcode: 520, rawOpcode: "520", operandCount: 3, operands: ["1224979098644774912", "3", "22"] };
  const setSlot = { opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", "1224979098644774912"] };
  const overwriteSame = analyzeModuleSlots(decodeModuleOperations([
    { ...getSlot, index: 0, source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 21, rawOpcode: "21", operandCount: 1, operands: ["1224979098644774912"], source: { file: "scripts.txt", line: 2 } },
    { ...setSlot, index: 2, source: { file: "scripts.txt", line: 3 } },
  ], { identity: "scripts.txt/script_destination_clobber" }));
  assert.equal(overwriteSame.counts.directSlotDataFlows, 0);

  const overwriteOther = analyzeModuleSlots(decodeModuleOperations([
    { ...getSlot, index: 0, source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 21, rawOpcode: "21", operandCount: 1, operands: ["1224979098644774913"], source: { file: "scripts.txt", line: 2 } },
    { ...setSlot, index: 2, source: { file: "scripts.txt", line: 3 } },
  ], { identity: "scripts.txt/script_destination_other" }));
  assert.equal(overwriteOther.counts.directSlotDataFlows, 1);
});

test("source-verified clobbers target only their destination and reject unsupported arities", () => {
  const local0 = "1224979098644774912";
  const local1 = "1224979098644774913";
  const analyzeClobber = (clobber) => analyzeModuleSlots(decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local1, "3", "24"], source: { file: "scripts.txt", line: 2 } },
    { index: 2, ...clobber, source: { file: "scripts.txt", line: 3 } },
    { index: 3, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", local1], source: { file: "scripts.txt", line: 4 } },
    { index: 4, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "25", local0], source: { file: "scripts.txt", line: 5 } },
  ], { identity: "scripts.txt/script_unregistered_destination" }));
  for (const clobber of [
    { opcode: 1720, rawOpcode: "1720", operandCount: 2, expectedSourceLine: 783, operands: [local0, "1"] },
    { opcode: 1720, rawOpcode: "1720", operandCount: 3, expectedSourceLine: 783, operands: [local0, "1", "1"] },
    { opcode: 2136, rawOpcode: "2136", operandCount: 3, expectedSourceLine: 1197, operands: [local0, "0", "10"] },
    { opcode: 2311, rawOpcode: "2311", operandCount: 2, expectedSourceLine: 1294, operands: [local0, "144115188075855873"] },
    { opcode: 943, rawOpcode: "943", operandCount: 1, expectedSourceLine: 402, operands: [local0] },
    { opcode: 1656, rawOpcode: "1656", operandCount: 3, expectedSourceLine: 702, operands: [local0, "3", "0"] },
    { opcode: 1657, rawOpcode: "1657", operandCount: 3, expectedSourceLine: 703, operands: [local0, "3", "0"] },
    { opcode: 1760, rawOpcode: "1760", operandCount: 2, expectedSourceLine: 832, operands: [local0, "0"] },
    { opcode: 1853, rawOpcode: "1853", operandCount: 2, expectedSourceLine: 939, operands: [local0, "0"] },
    { opcode: 2159, rawOpcode: "2159", operandCount: 2, expectedSourceLine: 1212, operands: [local0, "3"] },
  ]) {
    const analysis = analyzeClobber(clobber);
    assert.equal(analysis.counts.directSlotDataFlows, 1);
    assert.equal(analysis.counts.sourceVerifiedDestinationClobberCount, 1);
    assert.equal(analysis.sourceVerifiedDestinationClobbers.length, 1);
    const clobberEvidence = analysis.sourceVerifiedDestinationClobbers[0];
    assert.equal(clobberEvidence.opcode, getModuleOpcode(Number(clobber.rawOpcode)).name);
    assert.equal(clobberEvidence.signatureSource.moduleSystem, "Warband Module System 1.171");
    assert.equal(clobberEvidence.signatureSource.line, clobber.expectedSourceLine);
    assert.equal(analysis.dataFlows[0].from.endsWith("|24"), true);
  }

  const invalidArity = analyzeModuleSlots(decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local1, "3", "24"], source: { file: "scripts.txt", line: 1 } },
    { index: 1, opcode: 1720, rawOpcode: "1720", operandCount: 1, operands: [local0], source: { file: "scripts.txt", line: 2 } },
    { index: 2, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", local1], source: { file: "scripts.txt", line: 3 } },
  ], { identity: "scripts.txt/script_bad_clobber_arity" }));
  assert.equal(invalidArity.counts.directSlotDataFlows, 0);
  assert.equal(invalidArity.counts.sourceVerifiedDestinationClobberCount, 0);
  assert.equal(invalidArity.diagnostics[0].kind, "unsupported-destination-clobber-arity");
});

test("call analysis resolves script-tag IDs, keeps dynamic targets open and identifies recursion", () => {
  const rawScript1 = "936748722493063169";
  const operations = [
    ...decodeModuleOperations([
      { index: 0, opcode: 1, rawOpcode: "1", operandCount: 2, operands: [rawScript1, "7"], source: { file: "scripts.txt", line: 2 } },
      { index: 1, opcode: 1, rawOpcode: "1", operandCount: 1, operands: ["1224979098644774912"], source: { file: "scripts.txt", line: 3 } },
      { index: 2, opcode: 987654, rawOpcode: "987654", operandCount: 0, operands: [], source: { file: "scripts.txt", line: 4 } },
    ], { identity: "scripts.txt/0/script_alpha/operations" }),
    ...decodeModuleOperations([
      { index: 0, opcode: 1, rawOpcode: "1", operandCount: 1, operands: [rawScript1], source: { file: "scripts.txt", line: 6 } },
      { index: 1, opcode: 1, rawOpcode: "1", operandCount: 1, operands: ["936748722493063267"], source: { file: "scripts.txt", line: 7 } },
    ], { identity: "scripts.txt/1/script_beta/operations" }),
    ...decodeModuleOperations([
      { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: ["1224979098644774913", "3", "22"], source: { file: "triggers.txt", line: 10 } },
    ], { identity: "triggers.txt/0/0/conditions" }),
  ];
  const analysis = analyzeModuleCalls(operations, [{ index: 0, id: "script_alpha" }, { index: 1, id: "script_beta" }]);
  assert.equal(analysis.counts.calls, 2);
  assert.equal(analysis.counts.unresolvedCalls, 2);
  assert.equal(analysis.calls[0].target, "script:script_beta");
  assert.equal(analysis.calls[0].argumentCount, 1);
  assert.deepEqual(analysis.calls[0].rawArguments, ["7"]);
  assert.deepEqual(analysis.recursiveComponents, [["script:script_beta"]]);
  assert.equal(analysis.unresolvedCalls.some((call) => call.reason === "dynamic-script-target"), true);
  assert.equal(analysis.unresolvedCalls.some((call) => call.reason === "script-index-out-of-range"), true);
  const triggerNode = analysis.nodes.find((node) => node.id === "container:triggers.txt/0/0/conditions");
  assert.equal(triggerNode.conditionOperationCount, 1);
  assert.deepEqual(triggerNode.sourceFileCounts, { "triggers.txt": 1 });
  assert.deepEqual(triggerNode.conditionSourceFileCounts, { "triggers.txt": 1 });
  assert.equal(triggerNode.operandUses.writeCandidates["local:local_variable"], 1);
  assert.deepEqual(triggerNode.operandUses.sourceFileCounts.writeCandidates["local:local_variable"], { "triggers.txt": 1 });
  assert.equal(analysis.nodes.find((node) => node.id === "script:script_alpha").unknownOpcodeCount, 1);
  assert.deepEqual(analysis.nodes.find((node) => node.id === "script:script_alpha").unknownOpcodeSourceFileCounts, { "scripts.txt": 1 });
  assert.deepEqual(analysis.nodes.find((node) => node.id === "script:script_alpha").callSourceFileCounts, { "scripts.txt": 2 });
  assert.equal(analysis.executable, false);
});

test("entity group and flag analysis keeps prefixes, namespaces, disjoint ranges and raw bit candidates", () => {
  const result = analyzeModuleGroups({
    "troops.txt": [
      { index: 0, id: "trp_swadian_a", flags: 2n },
      { index: 1, id: "trp_vaegir_a", flags: 0n },
      { index: 2, id: "trp_swadian_b", flags: 10n },
    ],
    "item_kinds1.txt": [
      { index: 0, id: "itm_swadian_shield", flags: 2n, capabilities: 1n },
      { index: 1, id: "itm_swadian_sword", flags: 4n, capabilities: 3n },
    ],
  });
  const troopGroup = result.groups.find((group) => group.namespace === "troops" && group.label === "shared-prefix:swadian");
  const itemGroup = result.groups.find((group) => group.namespace === "items" && group.label === "shared-prefix:swadian");
  assert.deepEqual(troopGroup.memberIndices, [0, 2]);
  assert.deepEqual(troopGroup.ranges, [{ start: 0, endExclusive: 1 }, { start: 2, endExclusive: 3 }]);
  assert.notEqual(troopGroup.key, itemGroup.key);
  assert.equal(troopGroup.sourceVerifiedBoundary, false);
  assert.equal(result.flagCandidates.find((flag) => flag.namespace === "troops" && flag.bitIndex === 3).setCount, 1);
  assert.equal(result.executable, false);
  assert.doesNotThrow(() => JSON.stringify(result));
  const enumCandidates = analyzeModuleGroups({ slotAnalysis: { slots: [{ namespace: "troop", scope: { kind: "constant-entity-index", expression: "0" }, slotIndex: 2, comparisonLiterals: [{ raw: "1", count: 5, candidateKind: "enum-flag-threshold-or-sentinel" }] }] } }).enumCandidates;
  assert.deepEqual(enumCandidates.map((candidate) => [candidate.rawValue, candidate.occurrences, candidate.evidenceKind]), [["1", 5, "compiled-slot-comparison"]]);
});

test("numeric ID source audit checks compiled ordering and retains boundary markers without assigning membership", () => {
  const audit = parseModuleIdSymbols("trp_none = 0\ntrp_bandits_begin = 1\ntrp_bandits_end = 3\ntrp_tail = 4\n", {
    namespace: "troops",
    compiledRows: [{ id: "trp_none" }, { id: "trp_bandits_begin" }, { id: "trp_other" }, { id: "trp_bandits_end" }, { id: "trp_tail" }],
  });
  assert.equal(audit.counts.aligned, 4);
  assert.equal(audit.counts.boundaries, 2);
  assert.equal(audit.symbols[1].line, 2);
  assert.equal(audit.formatVersion, 2);
  assert.deepEqual(audit.symbols[1].tokenSpans, { id: { startColumn: 1, endColumn: 18 }, value: { startColumn: 21, endColumn: 22 } });
  const symbolLine = "trp_bandits_begin = 1";
  assert.equal(symbolLine.slice(audit.symbols[1].tokenSpans.id.startColumn - 1, audit.symbols[1].tokenSpans.id.endColumn - 1), "trp_bandits_begin");
  assert.equal(symbolLine.slice(audit.symbols[1].tokenSpans.value.startColumn - 1, audit.symbols[1].tokenSpans.value.endColumn - 1), "1");
  assert.equal(audit.boundaries[0].marker, "begin-candidate");
  assert.equal(audit.boundaries[1].marker, "end-candidate");
  assert.match(audit.limitations[0], /not assumed/);
});

test("unified dictionary export is deterministic, lossless for BigInt, and preserves unknown fields", () => {
  assert.equal(MODULE_DICTIONARY_LIMITS.maxImportBytes, 48 * 1024 * 1024);
  const sourceEntities = { troops: [{ index: 0, id: "trp_fixture", flags: 9007199254740993n }] };
  const dictionary = createGeneratedModuleDictionary({
    parsedModule: {
      settings: { module_name: "Fixture" },
      tableDiagnostics: { "troops.txt": { status: "parsed", formatVersion: 2, recordCount: 1 } },
      entities: sourceEntities,
      variables: [{ index: 0, id: "$g_fixture" }],
      "scripts.txt": [{ index: 0, id: "script_fixture", source: { file: "scripts.txt", line: 3 }, operations: [] }],
      slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] },
      scriptAnalysis: { calls: [], unresolvedCalls: [] },
    },
    overrides: [{ targetKey: "troop.0", label: "Fixture hero", description: "Local display correction" }],
  });
  assert.equal(dictionary.entities, sourceEntities, "runtime dictionary reuses canonical module entities");
  const first = serializeModuleDictionary(dictionary);
  const second = serializeModuleDictionary(createGeneratedModuleDictionary({
    parsedModule: {
      settings: { module_name: "Fixture" },
      tableDiagnostics: { "troops.txt": { status: "parsed", formatVersion: 2, recordCount: 1 } },
      entities: { troops: [{ index: 0, id: "trp_fixture", flags: 9007199254740993n }] },
      variables: [{ index: 0, id: "$g_fixture" }], "scripts.txt": [{ index: 0, id: "script_fixture", source: { file: "scripts.txt", line: 3 }, operations: [] }],
      slotAnalysis: { slots: [], diagnostics: [] }, groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    },
    overrides: [{ targetKey: "troop.0", label: "Fixture hero", description: "Local display correction" }],
  }));
  assert.equal(first, second);
  assert.equal(first, `${JSON.stringify(JSON.parse(first))}\n`, "portable dictionary JSON stays compact so large modules remain importable within the byte limit");
  assert.match(first, /"\$type":"bigint"/);
  const imported = importModuleDictionary(first);
  assert.equal(imported.dictionary.entities.troops[0].flags, 9007199254740993n);
  assert.equal(serializeModuleDictionary(imported.dictionary), first);
  const withUnknown = JSON.parse(first);
  withUnknown.futureMetadata = { value: "kept" };
  const reimported = importModuleDictionary(JSON.stringify(withUnknown));
  assert.deepEqual(reimported.diagnostics, [{ kind: "unknown-fields-preserved", paths: ["futureMetadata"] }]);
  assert.deepEqual(reimported.dictionary.futureMetadata, { value: "kept" });
  const largePayload = JSON.parse(first);
  largePayload.futurePayload = Array(1_400_000).fill(0);
  const largeJson = JSON.stringify(largePayload);
  assert.throws(() => importModuleDictionary(largeJson, { maxNodes: 1_350_000 }), /item limit/);
  const largeImport = importModuleDictionary(largeJson).dictionary;
  assert.equal(largeImport.futurePayload.length, 1_400_000, "default import bound supports large module dictionaries without dropping unknown data");
  const overOldLimit = JSON.parse(first);
  overOldLimit.futureLargeModulePayload = Array.from({ length: 33 }, () => "x".repeat(1024 * 1024));
  const largeModuleJson = JSON.stringify(overOldLimit);
  assert.ok(Buffer.byteLength(largeModuleJson) > 32 * 1024 * 1024);
  assert.ok(Buffer.byteLength(largeModuleJson) < MODULE_DICTIONARY_LIMITS.maxImportBytes);
  assert.equal(importModuleDictionary(largeModuleJson).dictionary.futureLargeModulePayload.length, 33);
  assert.throws(() => importModuleDictionary(first, { maxBytes: 1 }), /size limit/);
});

test("tableau material header token columns map every Native and Big Diff record back to source", async () => {
  for (const [name, path] of [
    ["Native", "tests/fixtures/native_sav_and_module/tableau_materials.txt"],
    ["Big Diff", "big-diff-module/tableau_materials.txt"],
  ]) {
    const text = await readFile(path, "utf8");
    const records = parseModuleFile("tableau_materials.txt", text);
    const lines = text.split(/\r\n|\n|\r/);
    assert.ok(records.length > 0, `${name} fixture should contain tableau materials`);
    for (const record of records) {
      const sourceLine = lines[record.source.line - 1];
      assert.equal(record.rawHeaderTokenSpans.length, record.rawHeaderFields.length, `${name} row ${record.index} token count`);
      assert.deepEqual(record.rawHeaderTokenSpans.map(({ startColumn, endColumn }) => sourceLine.slice(startColumn - 1, endColumn - 1)), record.rawHeaderFields, `${name} row ${record.index} header tokens`);
    }
    const serialized = serializeModuleDictionary(createGeneratedModuleDictionary({ parsedModule: {
      settings: { module_name: name }, tableDiagnostics: { "tableau_materials.txt": { status: "parsed", recordCount: records.length } },
      entities: { tableau_materials: records }, variables: [], "scripts.txt": [], slotAnalysis: { slots: [], diagnostics: [] },
      groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] }, scriptAnalysis: { calls: [], unresolvedCalls: [] },
    } }));
    const imported = importModuleDictionary(serialized).dictionary;
    assert.equal(serializeModuleDictionary(imported), serialized, `${name} tableau dictionary round-trips byte-identically`);
    const malformed = JSON.parse(serialized);
    malformed.entities.tableau_materials[0].rawHeaderTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformed)), /Malformed tableau-material header token spans/);
  }
});

test("dictionary claims report conflicts without last-write-wins and reject unsafe metadata", () => {
  const same = mergeDictionaryClaims([
    { key: "slot", field: "label", value: "Leader", sourceId: "profile" },
    { key: "slot", field: "label", value: "Leader", sourceId: "wmmx" },
  ]);
  assert.equal(same.claims[0].status, "AGREED");
  assert.deepEqual(same.claims[0].sourceIds, ["profile", "wmmx"]);
  const conflict = mergeDictionaryClaims([
    { key: "slot", field: "label", value: "Leader", sourceId: "profile" },
    { key: "slot", field: "label", value: "Marshal", sourceId: "override" },
  ]);
  assert.equal(conflict.claims.length, 0);
  assert.equal(conflict.conflicts[0].status, "CONFLICT");
  assert.throws(() => createGeneratedModuleDictionary({ parsedModule: {}, overrides: [{ targetKey: "x", label: "Y", action: "enable" }] }), /display label and description/);
  assert.throws(() => importModuleDictionary('{"format":"warbender-module-dictionary","formatVersion":1,"value":9007199254740993}'), /Unsafe JSON integer/);
  assert.throws(() => importModuleDictionary('{"format":"warbender-module-dictionary","formatVersion":1,"__proto__":{}}'), /forbidden key/);
  assert.throws(() => importModuleDictionary('{"format":"warbender-module-dictionary","formatVersion":99}'), /Unsupported ModuleDictionary version/);
});

test("ModuleDictionary field provenance resolves through table and analysis sources and rejects dangling references", () => {
  const parsedModule = {
    settings: { module_name: "Fixture" },
    tableDiagnostics: {
      "module.ini": { status: "parsed" }, "troops.txt": { status: "parsed", recordCount: 1 },
      "variables.txt": { status: "parsed", recordCount: 1 }, "scripts.txt": { status: "parsed", recordCount: 1 },
      "menus.txt": { status: "parsed", recordCount: 1 },
    },
    entities: { troops: [{ index: 0, id: "trp_fixture", name: "Fixture Hero" }] },
    variables: [{ index: 0, id: "$g_fixture" }],
    "scripts.txt": [{ index: 0, id: "script_fixture", source: { file: "scripts.txt", line: 1 }, operations: [] }],
    slotAnalysis: { slots: [{ key: "faction|literal|0|2", namespace: "faction", scope: { kind: "literal", expression: "0" }, slotIndex: 2, accessCounts: { read: 1, write: 0, compare: 0 }, sourceFileCounts: { "menus.txt": 2 }, valueKinds: { "numeric-literal": 1 }, valueCandidates: ["enum"], comparisonLiterals: [], sentinelCandidates: 0, conflicts: [], examples: [{ file: "menus.txt", source: { file: "menus.txt", line: 9, column: 3 } }] }], diagnostics: [] }, groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] },
    scriptAnalysis: { calls: [], unresolvedCalls: [] },
  };
  const dictionary = createGeneratedModuleDictionary({ parsedModule, overrides: [{ targetKey: "troop.0", label: "Fixture Hero" }] });
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/entities/troops/0/id"), ["source:module-file:troops.txt"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/globals/0/id"), ["source:module-file:variables.txt"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/scripts/0/id"), ["source:generated-analysis:0.1.0", "source:module-file:scripts.txt"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/slots/0/generatedKey"), ["source:generated-analysis:0.1.0", "source:module-file:menus.txt"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/evidence/0/examples/0/source/line"), ["source:generated-analysis:0.1.0", "source:module-file:menus.txt"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/overrides/0/label"), ["source:user-override"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/module/name"), ["source:module-file:module.ini"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/module/fingerprint"), [
    "source:module-file:menus.txt", "source:module-file:module.ini", "source:module-file:scripts.txt", "source:module-file:troops.txt", "source:module-file:variables.txt",
  ]);
  const scriptsFileIndex = dictionary.module.files.findIndex((file) => file.name === "scripts.txt");
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, `/module/files/${scriptsFileIndex}/status`), ["source:module-file:scripts.txt"]);
  const missingSource = structuredClone(dictionary);
  missingSource.fieldProvenance[0].sourceIds = ["not-declared"];
  assert.throws(() => serializeModuleDictionary(missingSource), /Unknown ModuleDictionary field provenance source/);
  const invalidEvidenceSource = structuredClone(dictionary);
  invalidEvidenceSource.evidence[0].sourceIds = ["not-declared"];
  assert.throws(() => serializeModuleDictionary(invalidEvidenceSource), /Unknown ModuleDictionary evidence source list/);
  const legacy = structuredClone(dictionary);
  delete legacy.fieldProvenance;
  assert.deepEqual(importModuleDictionary(serializeModuleDictionary(legacy)).diagnostics, [
    { kind: "field-provenance-missing", policy: "preserve-without-inference" },
  ]);
  const invalidEvidence = structuredClone(dictionary);
  invalidEvidence.slots = [{ namespace: "troop", index: 1, generatedKey: "troop.slot.1", evidenceRefs: ["not-declared"] }];
  assert.throws(() => serializeModuleDictionary(invalidEvidence), /Invalid slot evidence reference/);
});

test("enum candidate provenance names matching comparison files and source tokens", () => {
  const local0 = ((17n << 56n) | 0n).toString();
  const slotAnalysis = analyzeModuleSlots(decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "4"], source: { file: "scripts.txt", line: 8 } },
    { index: 0, opcode: 540, rawOpcode: "540", operandCount: 3, operands: ["3", "4", "1"], source: { file: "menus.txt", line: 9, tokens: { operands: [null, null, { startColumn: 5, endColumn: 6 }] } } },
    { index: 0, opcode: 540, rawOpcode: "540", operandCount: 3, operands: ["3", "4", "1"], source: { file: "triggers.txt", line: 10, tokens: { operands: [null, null, { startColumn: 5, endColumn: 6 }] } } },
  ]));
  const cappedExamples = analyzeModuleSlots(decodeModuleOperations(Array.from({ length: 10 }, (_, index) => ({
    index, opcode: 540, rawOpcode: "540", operandCount: 3, operands: ["3", "4", "1"],
    source: { file: `comparison-${index}.txt`, line: index + 1, tokens: { operands: [null, null, { startColumn: 5, endColumn: 6 }] } },
  }))));
  assert.equal(cappedExamples.slots[0].comparisonLiterals[0].sourceExamples.length, 8);
  assert.equal(cappedExamples.slots[0].comparisonLiterals[0].sourceExampleOverflow, 2);
  assert.equal(Object.keys(cappedExamples.slots[0].comparisonLiterals[0].sourceFileCounts).length, 10);
  const groupAnalysis = analyzeModuleGroups({ slotAnalysis });
  assert.deepEqual(slotAnalysis.slots[0].sourceFileCounts, { "menus.txt": 1, "scripts.txt": 1, "triggers.txt": 1 });
  assert.deepEqual(slotAnalysis.slots[0].comparisonLiterals[0].sourceFileCounts, { "menus.txt": 1, "triggers.txt": 1 });
  assert.deepEqual(groupAnalysis.enumCandidates[0].sourceFileCounts, { "menus.txt": 1, "triggers.txt": 1 });
  assert.deepEqual(groupAnalysis.enumCandidates[0].sourceExamples.map(({ file, line }) => [file, line]), [["menus.txt", 9], ["triggers.txt", 10]]);
  const parsedModule = {
    settings: { module_name: "Fixture" },
    tableDiagnostics: {
      "module.ini": { status: "parsed" }, "menus.txt": { status: "parsed" }, "scripts.txt": { status: "parsed" }, "triggers.txt": { status: "parsed" },
    },
    entities: {}, variables: [], "scripts.txt": [],
    slotAnalysis,
    groupAnalysis,
    scriptAnalysis: { calls: [], unresolvedCalls: [] },
  };
  const dictionary = createGeneratedModuleDictionary({ parsedModule });
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/enums/0"), ["source:generated-analysis:0.1.0", "source:module-file:menus.txt", "source:module-file:triggers.txt"]);
  assert.deepEqual(dictionary.enums[0].sourceIds, ["source:generated-analysis:0.1.0", "source:module-file:menus.txt", "source:module-file:triggers.txt"]);
  assert.equal(dictionary.enums[0].sourceIds.includes("source:module-file:scripts.txt"), false);
  const rawLines = { "menus.txt": "3 4 1", "triggers.txt": "3 4 1" };
  for (const example of dictionary.enums[0].sourceExamples) {
    assert.equal(rawLines[example.file].slice(example.tokenSpan.startColumn - 1, example.tokenSpan.endColumn - 1), dictionary.enums[0].rawValue);
  }
});

test("ModuleDictionary conflict provenance separates observed slot evidence from override conflicts", () => {
  const parsedModule = {
    settings: { module_name: "Fixture" },
    tableDiagnostics: { "module.ini": { status: "parsed" }, "menus.txt": { status: "parsed" }, "scripts.txt": { status: "parsed" } },
    entities: {}, variables: [], "scripts.txt": [],
    slotAnalysis: { slots: [{
      key: "troop|constant-entity-index|2|4", namespace: "troop", scope: { kind: "constant-entity-index", expression: "2" }, slotIndex: 4,
      sourceFileCounts: { "menus.txt": 1, "scripts.txt": 1 },
      valueKindSourceFileCounts: { "numeric-literal": { "menus.txt": 1 }, "dynamic-expression": { "scripts.txt": 1 } },
      accessCounts: { read: 1, write: 1, compare: 0 }, valueKinds: { "numeric-literal": 1, "dynamic-expression": 1 },
      valueCandidates: [], comparisonLiterals: [], sentinelCandidates: 0,
      conflicts: ["observed-value-representation-varies"], examples: [],
    }], diagnostics: [] },
    groupAnalysis: { groups: [], flagCandidates: [], enumCandidates: [] },
    scriptAnalysis: { calls: [], unresolvedCalls: [] },
  };
  const dictionary = createGeneratedModuleDictionary({ parsedModule, overrides: [
    { targetKey: "display.slot", label: "First" }, { targetKey: "display.slot", label: "Second" },
  ] });
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/conflicts/0"), [
    "source:generated-analysis:0.1.0", "source:module-file:menus.txt", "source:module-file:scripts.txt",
  ]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/conflicts/1"), ["source:user-override"]);
  assert.deepEqual(resolveModuleDictionaryProvenance(dictionary, "/conflicts/1/values/0"), ["source:user-override"]);
  assert.equal(dictionary.conflicts[0].sourceIds.includes("source:user-override"), false);
});

test("Native and Big Diff ModuleDictionaries preserve source provenance through bounded JSON round-trip", async () => {
  const nativeFiles = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, await readFile(`tests/fixtures/native_sav_and_module/${name}`, "utf8")])));
  const bigDiffNames = await readdir("big-diff-module");
  const bigDiffFiles = new Map(await Promise.all(bigDiffNames.map(async (name) => [name, await readFile(`big-diff-module/${name}`, "utf8")])));
  const optionalFixtures = {
    "skills.txt": "1\nskl_test Riding 12 10 description",
    "music.txt": "1\ntrack_test.ogg 1 3",
    "postfx.txt": "postfx_paramsfile version 1\n1\npfx_test 1 10 0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1.0 1.1 1.2",
    "actions.txt": "1\nwalk 1 2 2\n0.5 anim_human 10 20 30 40 0 0.0 0.0 0.0\n0.75 anim_human 11 21 31 41 1 0.1 0.2 0.3",
    "dialog_states.txt": "state_test",
    "quick_strings.txt": "1\nqstr_test Hello_world",
    "skins.txt": "skins_file version 1\n1\nman 0\nbody calf hand\nhead 0\n0\n\n0\n\n0\n0\n2 10 20 1 1 hair_mat beard_mat 30 40 0 2 colorA colorB\n0\nskel 1.0\n0 0\n0\n",
    "sounds.txt": "soundsfile version 3\n1\nsample.ogg 1\n1\nsnd_test 8 1 0 10",
    "scripts.txt": "scriptsfile version 1\n1\nscript_test -1\n1 3 0",
    "presentations.txt": "presentationsfile version 1\n1\nprsnt_test 1 53 1\n0.5 1 10 1 42",
    "scene_props.txt": "scene_propsfile version 1\n1\nspr_test 3 100 mesh_none bo_body 1\n0.0 1 20 1 7",
    "mission_templates.txt": ["missionsfile version 1", "1", "mst_fixture mst_fixture 3 4", "fixture_description", "", "1 0 1 0 2 1 1 5", "1", "-1.0 0.0 0.0 1 10 0 1 20 1 3", "", ""].join("\n"),
    "conversation.txt": "dialogsfile version 2\n1\ndlga_intro 0 1 1 10 1 2 hello_there 3 1 20 1 4 voice_intro",
    "variable_uses.txt": "3\n 12 ",
    "tag_uses.txt": "0 1 2; 3 4 5\n\n",
  };
  for (const files of [nativeFiles, bigDiffFiles]) for (const [name, contents] of Object.entries(optionalFixtures)) files.set(name, contents);
  for (const [name, sourceFiles] of [["Native", nativeFiles], ["Big Diff", bigDiffFiles]]) {
    const parsedModule = parseModule(sourceFiles).module;
    const json = serializeModuleDictionary(parsedModule.unifiedDictionary);
    assert.ok(Buffer.byteLength(json) < 32 * 1024 * 1024, `${name} dictionary should remain below the import byte limit`);
    const wire = JSON.parse(json);
    // Each negative case mutates just one namespace. Still submit the full
    // dictionary to the importer, including all other tables and diagnostics.
    function copyForMutation(key) {
      const entities = { ...wire.entities, [key]: structuredClone(wire.entities[key]) };
      return { ...wire, entities };
    }
    assert.equal(wire.formatVersion, 2);
    assert.equal(wire.entities.variable_uses.length, 2, `${name} variable-use rows are portable`);
    assert.equal(wire.entities.tag_uses.length, 2, `${name} tag-use rows, including empty rows, are portable`);
    const variableUseRows = JSON.parse(wire.entities.variableUsesSourceJson);
    const variableSpan = variableUseRows[0][4].split(":").map(Number);
    const variableLine = sourceFiles.get("variable_uses.txt").split(/\r\n|\n|\r/)[variableUseRows[0][1] - 1];
    assert.equal(variableLine.slice(variableSpan[0] - 1, variableSpan[1] - 1), String(variableUseRows[0][2]), `${name} variable-use count span maps to source`);
    const tagUseRows = JSON.parse(wire.entities.tagUsesSourceJson);
    const tagLine = sourceFiles.get("tag_uses.txt").split(/\r\n|\n|\r/)[tagUseRows[0][1] - 1];
    for (const entry of tagUseRows[0][3]) for (const [tokenIndex, token] of entry[3].split(/\s+/).entries()) {
      const [start, end] = entry[4].split(";")[tokenIndex].split(":").map(Number);
      assert.equal(tagLine.slice(start - 1, end - 1), token, `${name} tag-use token span maps to source`);
    }
    const malformedVariableUsage = copyForMutation("variableUsesSourceJson");
    const malformedVariableRows = JSON.parse(malformedVariableUsage.entities.variableUsesSourceJson);
    malformedVariableRows[0][4] = "1:1";
    malformedVariableUsage.entities.variableUsesSourceJson = JSON.stringify(malformedVariableRows);
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedVariableUsage)), /Malformed packed variable-use row/);
    const malformedTagUsage = copyForMutation("tagUsesSourceJson");
    const malformedTagRows = JSON.parse(malformedTagUsage.entities.tagUsesSourceJson);
    malformedTagRows[0][3][0][4] = "1:2;1:2;1:2";
    malformedTagUsage.entities.tagUsesSourceJson = JSON.stringify(malformedTagRows);
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedTagUsage)), /Malformed packed tag-use token spans/);
    const sumCounts = (counts) => Object.values(counts ?? {}).reduce((sum, count) => sum + count, 0);
    const callGraph = wire.diagnostics.callGraph;
    const analysisSourceId = wire.sources.find(({ kind }) => kind === "generated-analysis").id;
    const declaredSourceIds = new Set(wire.sources.map(({ id }) => id));
    const scriptRows = JSON.parse(wire.entities.scriptsOperationSourceJson);
    assert.equal(scriptRows.length, parsedModule["scripts.txt"].length, `${name} portable script payload covers every script`);
    let scriptTokenChecks = 0;
    const scriptSourceLines = sourceFiles.get("scripts.txt").split(/\r\n|\n|\r/);
    for (const [scriptIndex, row] of scriptRows.entries()) {
      const [index, headerLine, bodyLine, id, parameter, headerPairs, countToken, operations] = row;
      assert.equal(index, scriptIndex);
      assert.equal(id, parsedModule["scripts.txt"][scriptIndex].id);
      assert.equal(Number(countToken.slice(0, countToken.indexOf("@"))), operations.length);
      const headerSpans = headerPairs.split(";").map((pair) => pair.split(":").map(Number));
      for (const [fieldIndex, raw] of [id, parameter].entries()) {
        const [start, end] = headerSpans[fieldIndex];
        assert.equal(scriptSourceLines[headerLine - 1].slice(start - 1, end - 1), raw, `${name} script header token maps to exact source`);
        scriptTokenChecks += 1;
      }
      const [countRaw, countSpan] = countToken.split("@");
      const [countStart, countEnd] = countSpan.split(":").map(Number);
      assert.equal(scriptSourceLines[bodyLine - 1].slice(countStart - 1, countEnd - 1), countRaw, `${name} script operation count maps to exact source`);
      scriptTokenChecks += 1;
      for (const [lineNumber, opcode, operandCount, operands, spanPairs] of operations) {
        const line = scriptSourceLines[lineNumber - 1];
        for (const [tokenIndex, token] of [opcode, operandCount, ...operands].entries()) {
          const [start, end] = spanPairs.split(";")[tokenIndex].split(":").map(Number);
          assert.equal(line.slice(start - 1, end - 1), token, `${name} script operation token maps to exact source`);
          scriptTokenChecks += 1;
        }
      }
    }
    assert.ok(scriptTokenChecks > 0, `${name} script payload has exact source-token checks`);
    const detachedScriptSource = copyForMutation("scriptsOperationSourceJson");
    const detachedScriptRows = JSON.parse(detachedScriptSource.entities.scriptsOperationSourceJson);
    detachedScriptRows[0][7][0][4] = "1:2";
    detachedScriptSource.entities.scriptsOperationSourceJson = JSON.stringify(detachedScriptRows);
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedScriptSource)), /Malformed packed script operation rows/);
    assert.equal(callGraph.length, parsedModule.scriptAnalysis.nodes.length, `${name} portable dictionary retains call-graph dependency summaries`);
    for (const node of callGraph) {
      assert.equal(sumCounts(node.sourceFileCounts), node.operationCount, `${name} ${node.id} operation dependencies sum to its aggregate`);
      if (node.operationCount) assert.equal(Object.keys(node.sourceFileCounts).length, 1, `${name} ${node.id} aggregate categories have one source-file dependency`);
      const contributingFiles = Object.keys(node.sourceFileCounts ?? {});
      if (!contributingFiles.length && node.type === "script") contributingFiles.push("scripts.txt");
      const expectedSourceIds = [...new Set([analysisSourceId, ...contributingFiles.map((file) => `source:module-file:${file}`)])].sort();
      assert.deepEqual(node.sourceIds, expectedSourceIds, `${name} ${node.id} has exact generated-analysis and source-file links`);
      assert.ok(node.sourceIds.every((sourceId) => declaredSourceIds.has(sourceId)), `${name} ${node.id} source links resolve in the dictionary`);
    }
    assert.equal(wire.entities.troops[0].rawHeaderTokenSpans[0], "1:11", `${name} spans use compact column pairs on the wire`);
    assert.match(wire.entities.troops[0].payloadTokenSpanPairs[0][0], /^\d+:\d+$/, `${name} payload spans use one compact pair per token on the wire`);
    assert.equal(Object.hasOwn(wire.entities.troops[0], "payloadTokenColumns"), false, `${name} portable payload omits the duplicate start-column array`);
    const malformedPayloadSpan = copyForMutation("troops");
    malformedPayloadSpan.entities.troops[0].payloadTokenSpanPairs[0][0] = "1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedPayloadSpan)), /Malformed troop payload token span/, `${name} rejects a payload span that does not map to its raw token`);
    const malformedTroopHeaderSpan = copyForMutation("troops");
    malformedTroopHeaderSpan.entities.troops[0].rawHeaderTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedTroopHeaderSpan)), /Malformed troop header token spans/, `${name} rejects header spans detached from raw fields`);
    const mismatchedFactionProjection = copyForMutation("troops");
    mismatchedFactionProjection.entities.troops[0].rawHeaderFields[7] = "14";
    assert.throws(() => importModuleDictionary(JSON.stringify(mismatchedFactionProjection)), /Troop static faction projection disagrees/, `${name} rejects a detached static faction projection`);
    const mismatchedNameProjection = copyForMutation("troops");
    mismatchedNameProjection.entities.troops[0].name = "Detached name";
    assert.throws(() => importModuleDictionary(JSON.stringify(mismatchedNameProjection)), /Troop name projection disagrees/, `${name} rejects a detached troop name projection`);
    const mismatchedFlagsProjection = copyForMutation("troops");
    mismatchedFlagsProjection.entities.troops[0].flags += 1;
    assert.throws(() => importModuleDictionary(JSON.stringify(mismatchedFlagsProjection)), /Troop flags projection disagrees/, `${name} rejects a detached troop flags projection`);
    assert.throws(() => decodeCompactTokenSpanPairs("speaker=1:1;bad"), /Malformed compact token span/, `${name} rejects malformed named dialog-field spans`);
    const malformedDialogSpan = copyForMutation("conversation");
    malformedDialogSpan.entities.conversation[0].fieldTokenSpanPairs = "speaker=1:1;bad";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedDialogSpan)), /Malformed compact token span/, `${name} import rejects malformed compact dialog spans`);
    assert.equal(wire.globals[0].idTokenSpan, `1:${wire.globals[0].id.length + 1}`, `${name} global ID spans use compact wire strings`);
    const iniWire = wire.module.files.find((file) => file.name === "module.ini");
    assert.ok(iniWire.settings.every(({ keyTokenSpan, valueTokenSpan }) => typeof keyTokenSpan === "string" && typeof valueTokenSpan === "string"), `${name} module.ini spans use compact wire strings`);
    const countNodes = (value) => value && typeof value === "object" && !Array.isArray(value) && value.$type === "bigint" ? 1
      : 1 + (Array.isArray(value) ? value.reduce((sum, child) => sum + countNodes(child), 0)
      : value && typeof value === "object" ? Object.values(value).reduce((sum, child) => sum + countNodes(child), 0) : 0);
    assert.throws(() => importModuleDictionary(json, { maxNodes: countNodes(wire) - 1 }), /node limit/, `${name} portable import enforces the node limit`);
    const imported = importModuleDictionary(json).dictionary;
    const internedSpans = new Map();
    const checkInternedSpans = (value) => {
      if (Array.isArray(value)) { value.forEach(checkInternedSpans); return; }
      if (!value || typeof value !== "object") return;
      if (Number.isSafeInteger(value.startColumn) && Number.isSafeInteger(value.endColumn)) {
        const key = `${value.startColumn}:${value.endColumn}`;
        if (internedSpans.has(key)) assert.strictEqual(value, internedSpans.get(key), `${name} repeated immutable spans are shared`);
        else internedSpans.set(key, value);
        assert.equal(Object.isFrozen(value), true, `${name} interned source spans are immutable`);
        return;
      }
      Object.values(value).forEach(checkInternedSpans);
    };
    checkInternedSpans(imported);
    assert.equal(imported.entities.skills[0].id, "skl_test", `${name} optional skill records are portable`);
    assert.deepEqual(imported.entities.skills[0].rawFieldsJson, JSON.stringify(parsedModule["skills.txt"][0].rawFields), `${name} skills preserve compact raw token values`);
    assert.equal(Object.keys(decodeCompactTokenSpanPairs(imported.entities.skills[0].fieldTokenSpanPairs)).length, 5, `${name} skills preserve every field span`);
    const skillSourceLine = sourceFiles.get("skills.txt").split(/\r\n|\n|\r/)[parsedModule["skills.txt"][0].source.line - 1];
    const skillSpans = decodeCompactTokenSpanPairs(imported.entities.skills[0].fieldTokenSpanPairs);
    for (const [index, field] of ["id", "name", "attribute", "maxLevel", "description"].entries()) {
      assert.equal(skillSourceLine.slice(skillSpans[field].startColumn - 1, skillSpans[field].endColumn - 1), JSON.parse(imported.entities.skills[0].rawFieldsJson)[index], `${name} skill ${field} span maps to its source token`);
    }
    const malformedSkillSpan = copyForMutation("skills");
    malformedSkillSpan.entities.skills[0].fieldTokenSpanPairs = "id=1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedSkillSpan)), /Malformed portable skill token spans|Malformed compact token span/, `${name} rejects incomplete skill token lineage`);
    const mismatchedSkillProjection = copyForMutation("skills");
    mismatchedSkillProjection.entities.skills[0].attribute += 1;
    assert.throws(() => importModuleDictionary(JSON.stringify(mismatchedSkillProjection)), /Portable skill projection disagrees/, `${name} rejects a skill projection detached from raw tokens`);
    assert.equal(Object.keys(decodeCompactTokenSpanPairs(imported.entities.music[0].fieldTokenSpanPairs)).length, 3, `${name} music preserves all three field spans`);
    const musicLine = sourceFiles.get("music.txt").split(/\r\n|\n|\r/)[parsedModule["music.txt"][0].source.line - 1];
    const musicSpans = decodeCompactTokenSpanPairs(imported.entities.music[0].fieldTokenSpanPairs);
    for (const [index, field] of parsedModule["music.txt"][0].fields.entries()) {
      const span = musicSpans[`f${index}`];
      assert.equal(musicLine.slice(span.startColumn - 1, span.endColumn - 1), field, `${name} music field ${index} span maps to its source token`);
    }
    const malformedMusicSpan = copyForMutation("music");
    malformedMusicSpan.entities.music[0].fieldTokenSpanPairs = "f0=1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedMusicSpan)), /Malformed compact token span|Malformed portable music token spans/, `${name} rejects incomplete music token lineage`);
    assert.equal(Object.keys(decodeCompactTokenSpanPairs(imported.entities.quick_strings[0].fieldTokenSpanPairs)).length, 2, `${name} quick strings preserve ID and text spans`);
    const quickStringLine = sourceFiles.get("quick_strings.txt").split(/\r\n|\n|\r/)[parsedModule["quick_strings.txt"][0].source.line - 1];
    const quickStringSpans = decodeCompactTokenSpanPairs(imported.entities.quick_strings[0].fieldTokenSpanPairs);
    assert.equal(quickStringLine.slice(quickStringSpans.id.startColumn - 1, quickStringSpans.id.endColumn - 1), imported.entities.quick_strings[0].id, `${name} quick-string ID span maps to source`);
    assert.equal(quickStringLine.slice(quickStringSpans.text.startColumn - 1, quickStringSpans.text.endColumn - 1), imported.entities.quick_strings[0].text, `${name} quick-string text span maps to source`);
    const malformedQuickStringSpan = copyForMutation("quick_strings");
    malformedQuickStringSpan.entities.quick_strings[0].fieldTokenSpanPairs = "id=1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedQuickStringSpan)), /Malformed compact token span|Malformed portable quick-string token spans/, `${name} rejects incomplete quick-string token lineage`);
    assert.equal(imported.entities.sounds[0].id, "snd_test", `${name} optional sound records are portable`);
    assert.equal(imported.entities.sound_samples[0].file, "sample.ogg", `${name} sound samples are portable`);
    const soundLines = sourceFiles.get("sounds.txt").split(/\r\n|\n|\r/);
    for (const [namespace, projectionFields] of [["sounds", ["id", "flags", "variantCount"]], ["sound_samples", ["file", "flags"]]]) {
      for (const entry of imported.entities[namespace]) {
        const rawFields = JSON.parse(entry.rawFieldsJson);
        const spans = decodeCompactTokenSpanPairs(entry.fieldTokenSpanPairs);
        const line = soundLines[entry.sourceLine - 1];
        for (const [index, raw] of rawFields.entries()) {
          const span = spans[`f${index}`];
          assert.equal(line.slice(span.startColumn - 1, span.endColumn - 1), raw, `${name} ${namespace} row ${entry.index} token ${index} maps to source`);
        }
        for (const [index, field] of projectionFields.entries()) {
          if (field === "variantCount") assert.equal(Number(rawFields[index]), entry[field], `${name} sound variant count agrees with raw data`);
          else if (field === "flags") assert.equal(Number(rawFields[index]), entry[field], `${name} ${namespace} flags agree with raw data`);
          else assert.equal(rawFields[index], entry[field], `${name} ${namespace} identity agrees with raw data`);
        }
      }
    }
    const malformedSoundSpans = copyForMutation("sounds");
    malformedSoundSpans.entities.sounds[0].fieldTokenSpanPairs = "f0=1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedSoundSpans)), /Malformed compact token span|Malformed portable sound/, `${name} rejects incomplete sound token spans`);
    const detachedSampleProjection = copyForMutation("sound_samples");
    detachedSampleProjection.entities.sound_samples[0].file += ".detached";
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedSampleProjection)), /Portable sound-sample projection disagrees/, `${name} rejects sound sample identity detached from raw fields`);
    const skinLines = sourceFiles.get("skins.txt").split(/\r\n|\n|\r/);
    let skinTokenCount = 0;
    for (const skin of imported.entities.skins) {
      const rawLines = JSON.parse(skin.rawLinesJson);
      const spanRows = JSON.parse(skin.tokenSpansByLineJson);
      assert.deepEqual(JSON.parse(skin.rawConstraintsJson), parsedModule["skins.txt"][skin.index].rawConstraints, `${name} skin constraints survive portable export`);
      assert.equal(rawLines[skin.beardCountSourceLine - skin.sourceLine].trim(), String(parsedModule["skins.txt"][skin.index].beardMeshCount), `${name} beard count source line is retained`);
      for (const row of spanRows) {
        const sourceLine = skinLines[row.line - 1];
        const rawLine = rawLines[row.line - skin.sourceLine];
        for (const [index, span] of row.tokenSpans.entries()) {
          assert.equal(sourceLine.slice(span.startColumn - 1, span.endColumn - 1), rawLine.slice(span.startColumn - 1, span.endColumn - 1), `${name} skin ${skin.id} line ${row.line} token ${index} maps to original source`);
          skinTokenCount += 1;
        }
      }
    }
    assert.ok(skinTokenCount > 0, `${name} skin tokens are mapped through portable data`);
    const malformedSkinSpans = copyForMutation("skins");
    malformedSkinSpans.entities.skins[0].tokenSpansByLineJson = "{}";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedSkinSpans)), /Malformed portable skin/, `${name} rejects malformed skin token maps`);
    const malformedSkinConstraints = copyForMutation("skins");
    malformedSkinConstraints.entities.skins[0].rawConstraintsJson = "[[\"0\",\"0\",\"0\"]]";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedSkinConstraints)), /Portable skin constraints disagree/, `${name} rejects detached skin constraints`);
    const detachedSkinProjection = copyForMutation("skins");
    detachedSkinProjection.entities.skins[0].id += "_detached";
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedSkinProjection)), /Portable skin identity disagrees/, `${name} rejects skin IDs detached from source header`);
    assert.equal(imported.scripts.some(({ id }) => id === "script_test"), true, `${name} script graph retains the script identity without duplicating its entity payload`);
    assert.equal(imported.entities.scripts, undefined, `${name} script IDs are already represented by the generated call graph`);
    assert.equal(parsedModule["conversation.txt"][0].text, "hello_there", `${name} parser retains full conversation data in memory`);
    assert.equal(imported.entities.conversation[0].text, "hello_there", `${name} portable conversation projection retains dialog identity and text`);
    assert.equal(imported.entities.conversation[0].voiceover, "voice_intro", `${name} portable conversation projection retains voiceover identity`);
    const speakerSpan = decodeCompactTokenSpanPairs(imported.entities.conversation[0].fieldTokenSpanPairs).speaker;
    const dialogSourceLine = sourceFiles.get("conversation.txt").split(/\r\n|\n|\r/)[parsedModule["conversation.txt"][0].source.line - 1];
    assert.equal(dialogSourceLine.slice(speakerSpan.startColumn - 1, speakerSpan.endColumn - 1), "0", `${name} portable dialog speaker span maps to its exact source token`);
    assert.equal(typeof wire.entities.conversation[0].fieldTokenSpanPairs, "string", `${name} portable dialog token spans stay packed to preserve expanded-node headroom`);
    assert.equal(Object.hasOwn(imported.entities.conversation[0], "conditions"), false, `${name} portable conversation projection omits operation bodies`);
    assert.deepEqual(resolveModuleDictionaryProvenance(imported, "/entities/conversation/0"), ["source:module-file:conversation.txt"], `${name} conversation projections link to their source table`);
    assert.equal(imported.entities.actions[0].frameCount, 2, `${name} action projection retains animation-frame count`);
    const dialogState = imported.entities.dialog_states[0];
    const dialogStateSpan = decodeCompactTokenSpanPairs(dialogState.fieldTokenSpanPairs).id;
    const dialogStateLine = sourceFiles.get("dialog_states.txt").split(/\r\n|\n|\r/)[dialogState.sourceLine - 1];
    assert.equal(dialogStateLine.slice(dialogStateSpan.startColumn - 1, dialogStateSpan.endColumn - 1), dialogState.id, `${name} portable dialog-state ID maps to its source token`);
    const malformedDialogStateSpan = copyForMutation("dialog_states");
    malformedDialogStateSpan.entities.dialog_states[0].fieldTokenSpanPairs = "id=1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedDialogStateSpan)), /Malformed compact token span|Malformed portable dialog-state/, `${name} rejects malformed dialog-state source spans`);
    const actionEntries = imported.entities.actions;
    const actionLines = sourceFiles.get("actions.txt").split(/\r\n|\n|\r/);
    let actionHeaderTokenCount = 0;
    for (const action of actionEntries) {
      const rawHeaderFields = JSON.parse(action.rawHeaderFieldsJson);
      const actionSpans = decodeCompactTokenSpanPairs(action.fieldTokenSpanPairs);
      const fields = rawHeaderFields.length === 3 ? ["id", "flags", "type"] : ["id", "flags", "type", "frameCount"];
      const sourceLine = actionLines[action.sourceLine - 1];
      for (const [index, field] of fields.entries()) {
        const span = actionSpans[field];
        assert.equal(sourceLine.slice(span.startColumn - 1, span.endColumn - 1), rawHeaderFields[index], `${name} action ${action.id} ${field} span maps to its exact source token`);
      }
      actionHeaderTokenCount += fields.length;
      const frames = JSON.parse(action.framesJson);
      assert.equal(frames.length, action.frameCount, `${name} portable action frames match the declared count`);
      for (const [frameIndex, [lineNumber, rawTokens, packedSpans]] of frames.entries()) {
        const frameLine = actionLines[lineNumber - 1];
        assert.equal(rawTokens.length, 10, `${name} action ${action.id} frame ${frameIndex} retains all raw fields`);
        for (const [tokenIndex, token] of rawTokens.entries()) {
          const [start, end] = packedSpans[tokenIndex].split(":").map(Number);
          assert.equal(frameLine.slice(start - 1, end - 1), token, `${name} action ${action.id} frame ${frameIndex} token ${tokenIndex} maps to exact source text`);
        }
      }
    }
    assert.equal(actionHeaderTokenCount, parsedModule["actions.txt"].reduce((count, action) => count + action.rawFields.length, 0), `${name} action header token coverage is complete`);
    const malformedActionHeader = copyForMutation("actions");
    malformedActionHeader.entities.actions[0].fieldTokenSpanPairs = "id=1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedActionHeader)), /Malformed compact token span|Malformed portable action/, `${name} rejects incomplete action header spans`);
    const detachedActionProjection = copyForMutation("actions");
    detachedActionProjection.entities.actions[0].id += "_detached";
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedActionProjection)), /Portable action projection disagrees/, `${name} rejects action IDs detached from raw header fields`);
    const malformedActionFrames = copyForMutation("actions");
    malformedActionFrames.entities.actions[0].framesJson = "not-json";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedActionFrames)), /Malformed portable action frame JSON/, `${name} rejects malformed portable action frames`);
    const detachedActionFrameSpan = copyForMutation("actions");
    const frameRows = JSON.parse(detachedActionFrameSpan.entities.actions[0].framesJson);
    frameRows[0][2][0] = "1:2";
    detachedActionFrameSpan.entities.actions[0].framesJson = JSON.stringify(frameRows);
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedActionFrameSpan)), /token span disagrees/, `${name} rejects spans detached from action frame tokens`);
    assert.equal(imported.entities.presentations[0].triggerCount, 1, `${name} presentation projection retains trigger count`);
    const presentation = imported.entities.presentations[0];
    const presentationRaw = JSON.parse(presentation.rawHeaderFieldsJson);
    const presentationSpans = decodeCompactTokenSpanPairs(presentation.fieldTokenSpanPairs);
    const presentationLine = sourceFiles.get("presentations.txt").split(/\r\n|\n|\r/)[presentation.sourceLine - 1];
    for (const [index, field] of ["id", "flags", "mesh", "triggerCount"].entries()) {
      const span = presentationSpans[field];
      assert.equal(presentationLine.slice(span.startColumn - 1, span.endColumn - 1), presentationRaw[index], `${name} presentation ${field} maps to exact source token`);
    }
    const malformedPresentationSpan = copyForMutation("presentations");
    malformedPresentationSpan.entities.presentations[0].fieldTokenSpanPairs = "id=1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedPresentationSpan)), /Malformed compact token span|Malformed portable presentation/, `${name} rejects incomplete presentation header spans`);
    const detachedPresentationMesh = copyForMutation("presentations");
    detachedPresentationMesh.entities.presentations[0].mesh += 1;
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedPresentationMesh)), /Portable presentation projection disagrees/, `${name} rejects detached presentation mesh projection`);
    const presentationTriggerSource = JSON.parse(imported.entities.presentationsTriggerSourceJson);
    for (const [, triggers] of presentationTriggerSource) for (const trigger of triggers) {
      const triggerLine = sourceFiles.get("presentations.txt").split(/\r\n|\n|\r/)[trigger[1] - 1];
      const [intervalText, countText] = trigger[3].split("|");
      const [intervalStart, intervalEnd] = intervalText.split(":").map(Number);
      assert.equal(triggerLine.slice(intervalStart - 1, intervalEnd - 1), trigger[2], `${name} presentation trigger interval maps to source`);
      const [countRaw, countSpan] = countText.split("@");
      const [countStart, countEnd] = countSpan.split(":").map(Number);
      assert.equal(triggerLine.slice(countStart - 1, countEnd - 1), countRaw, `${name} presentation operation-count token maps to source`);
      assert.equal(Number(countRaw), trigger[4].length, `${name} presentation declared operation count matches parsed rows`);
      for (const operation of trigger[4]) {
          const operationLine = sourceFiles.get("presentations.txt").split(/\r\n|\n|\r/)[operation[0] - 1];
          assert.deepEqual(operation[4].split(";").map((pair) => {
            const [start, end] = pair.split(":").map(Number);
            return operationLine.slice(start - 1, end - 1);
          }), [operation[1], operation[2], ...operation[3]], `${name} presentation operation tokens map to source`);
      }
    }
    const malformedPresentationOperation = copyForMutation("presentationsTriggerSourceJson");
    const presentationTriggers = JSON.parse(malformedPresentationOperation.entities.presentationsTriggerSourceJson);
    presentationTriggers[0][1][0][4][0][1] += "x";
    malformedPresentationOperation.entities.presentationsTriggerSourceJson = JSON.stringify(presentationTriggers);
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedPresentationOperation)), /Malformed packed presentation trigger (source data|interval or operations)/, `${name} rejects malformed presentation operations`);
    assert.equal(imported.entities.scene_props[0].triggerCount, 1, `${name} scene-prop projection retains trigger count`);
    const scenePropHeaderLineage = JSON.parse(imported.entities.scene_propsHeaderTokenLineageJson);
    const scenePropHeader = scenePropHeaderLineage[0];
    const scenePropSourceLine = sourceFiles.get("scene_props.txt").split(/\r\n|\n|\r/)[scenePropHeader[1] - 1];
    assert.deepEqual(scenePropHeader[2].map((raw, index) => {
      const [start, end] = scenePropHeader[3].split(";")[index].split(":").map(Number);
      return scenePropSourceLine.slice(start - 1, end - 1);
    }), scenePropHeader[2], `${name} packed scene-prop header spans map to exact source tokens`);
    const detachedScenePropHeader = copyForMutation("scene_propsHeaderTokenLineageJson");
    const alteredScenePropHeader = JSON.parse(detachedScenePropHeader.entities.scene_propsHeaderTokenLineageJson);
    alteredScenePropHeader[0][2][0] += "_detached";
    detachedScenePropHeader.entities.scene_propsHeaderTokenLineageJson = JSON.stringify(alteredScenePropHeader);
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedScenePropHeader)), /Packed scene-prop source fields disagree/, `${name} rejects detached packed scene-prop header values`);
    const scenePropTriggerSource = JSON.parse(imported.entities.scene_propsTriggerSourceJson);
    for (const [, triggers] of scenePropTriggerSource) for (const trigger of triggers) {
      const triggerLine = sourceFiles.get("scene_props.txt").split(/\r\n|\n|\r/)[trigger[1] - 1];
      const [intervalText, countText] = trigger[3].split("|");
      const [intervalStart, intervalEnd] = intervalText.split(":").map(Number);
      assert.equal(triggerLine.slice(intervalStart - 1, intervalEnd - 1), trigger[2], `${name} scene-prop trigger interval maps to its source token`);
      const [countRaw, countSpan] = countText.split("@");
      const [countStart, countEnd] = countSpan.split(":").map(Number);
      assert.equal(triggerLine.slice(countStart - 1, countEnd - 1), countRaw, `${name} scene-prop operation-count token maps to source`);
      assert.equal(Number(countRaw), trigger[4].length, `${name} scene-prop declared operation count matches parsed rows`);
      for (const operation of trigger[4]) {
          const operationLine = sourceFiles.get("scene_props.txt").split(/\r\n|\n|\r/)[operation[0] - 1];
          assert.deepEqual(operation[4].split(";").map((pair) => {
            const [start, end] = pair.split(":").map(Number);
            return operationLine.slice(start - 1, end - 1);
          }), [operation[1], operation[2], ...operation[3]], `${name} scene-prop operation tokens map to source`);
      }
    }
    const malformedScenePropOperation = copyForMutation("scene_propsTriggerSourceJson");
    const alteredScenePropTriggers = JSON.parse(malformedScenePropOperation.entities.scene_propsTriggerSourceJson);
    alteredScenePropTriggers[0][1][0][4][0][1] += "x";
    malformedScenePropOperation.entities.scene_propsTriggerSourceJson = JSON.stringify(alteredScenePropTriggers);
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedScenePropOperation)), /Malformed packed scene-prop trigger (source data|interval or operations)/, `${name} rejects malformed packed scene-prop opcodes`);
    assert.equal(imported.entities.mission_templates[0].entryGroupCount, 1, `${name} mission-template projection retains entry-group count`);
    assert.equal(imported.entities.mission_templates[0].triggerCount, 1, `${name} mission-template projection retains trigger count`);
    const mission = imported.entities.mission_templates[0];
    const missionRawHeader = JSON.parse(mission.rawHeaderFieldsJson);
    const missionHeaderSpans = decodeCompactTokenSpanPairs(mission.fieldTokenSpanPairs);
    const missionSourceLines = sourceFiles.get("mission_templates.txt").split(/\r\n|\n|\r/);
    const missionDescriptionSpan = mission.descriptionSourceLineTokenSpan.split(":").map(Number);
    assert.deepEqual(Object.values(missionHeaderSpans).map((span, index) => missionSourceLines[mission.sourceLine - 1].slice(span.startColumn - 1, span.endColumn - 1)), missionRawHeader, `${name} mission header spans map to exact source tokens`);
    assert.equal(missionSourceLines[missionDescriptionSpan[0] - 1].slice(missionDescriptionSpan[1] - 1, missionDescriptionSpan[2] - 1), mission.description, `${name} mission description span maps to exact source line`);
    const detachedMissionDescription = copyForMutation("mission_templates");
    detachedMissionDescription.entities.mission_templates[0].descriptionSourceLineTokenSpan = `${mission.sourceLine}:1:${mission.description.length + 2}`;
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedMissionDescription)), /Portable mission-template projection disagrees/, `${name} rejects detached mission description source spans`);
    const conversationMetadata = JSON.parse(imported.entities.conversationMetadataJson);
    const dialog = conversationMetadata[0];
    const portableDialogSourceLine = sourceFiles.get("conversation.txt").split(/\r\n|\n|\r/)[dialog[1] - 1];
    const dialogSpans = decodeCompactTokenSpanPairs(dialog[8]);
    for (const [fieldIndex, field] of ["id", "speaker", "inputState", "text", "outputState", "voiceover"].entries()) {
      const span = dialogSpans[field], raw = dialog[fieldIndex + 2];
      assert.equal(portableDialogSourceLine.slice(span.startColumn - 1, span.endColumn - 1), raw, `${name} conversation ${field} span maps to source`);
    }
    const conversationOperations = JSON.parse(imported.entities.conversationOperationSourceJson);
    assert.equal(conversationOperations.length, imported.entities.conversation.length, `${name} conversation operation payload covers every dialog`);
    let conversationOperationTokenCount = 0;
    for (const [dialogIndex, [dialogId, conditionCount, conditionRows, consequenceCount, consequenceRows]] of conversationOperations.entries()) {
      const sourceDialog = imported.entities.conversation[dialogIndex];
      assert.equal(dialogId, sourceDialog.index);
      for (const [countToken, operationRows, blockName] of [[conditionCount, conditionRows, "conditions"], [consequenceCount, consequenceRows, "consequences"]]) {
        const [countRaw, countSpan] = countToken.split("@");
        const [countStart, countEnd] = countSpan.split(":").map(Number);
        const sourceLine = sourceFiles.get("conversation.txt").split(/\r\n|\n|\r/)[sourceDialog.sourceLine - 1];
        assert.equal(sourceLine.slice(countStart - 1, countEnd - 1), countRaw, `${name} conversation ${blockName} count token maps to source`);
        assert.equal(Number(countRaw), operationRows.length, `${name} conversation ${blockName} declared count matches operations`);
        for (const [lineNumber, opcode, operandCount, operands, spanPairs] of operationRows) {
          assert.equal(lineNumber, sourceDialog.sourceLine);
          const rawTokens = [opcode, operandCount, ...operands];
          const spans = spanPairs.split(";").map((pair) => pair.split(":").map(Number));
          for (const [tokenIndex, token] of rawTokens.entries()) {
            const [start, end] = spans[tokenIndex];
            assert.equal(sourceLine.slice(start - 1, end - 1), token, `${name} conversation ${blockName} token maps to exact source`);
            conversationOperationTokenCount += 1;
          }
        }
      }
    }
    assert.ok(conversationOperationTokenCount > 0, `${name} conversation operation tokens are retained`);
    const malformedConversationOperation = copyForMutation("conversationOperationSourceJson");
    malformedConversationOperation.entities.conversationOperationSourceJson = "not-json";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedConversationOperation)), /Malformed packed conversation operation source data/);
    const detachedConversationOperation = copyForMutation("conversationOperationSourceJson");
    const detachedOperationRows = JSON.parse(detachedConversationOperation.entities.conversationOperationSourceJson);
    detachedOperationRows[0][2][0][4] = "1:2;1:2";
    detachedConversationOperation.entities.conversationOperationSourceJson = JSON.stringify(detachedOperationRows);
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedConversationOperation)), /Malformed packed conversation operation blocks or count tokens/);
    const detachedConversation = copyForMutation("conversationMetadataJson");
    const alteredConversation = JSON.parse(detachedConversation.entities.conversationMetadataJson);
    alteredConversation[0][5] += "_detached";
    detachedConversation.entities.conversationMetadataJson = JSON.stringify(alteredConversation);
    assert.throws(() => importModuleDictionary(JSON.stringify(detachedConversation)), /Packed conversation metadata disagrees/, `${name} rejects detached conversation text`);
    assert.deepEqual(resolveModuleDictionaryProvenance(imported, "/entities/scene_props/0"), [`source:module-file:scene_props.txt`], `${name} optional entity namespaces link to their source table`);
    assert.deepEqual({ observed: imported.references.roleConflicts.observed, omittedExamples: imported.references.roleConflicts.omittedExamples, examples: imported.references.roleConflicts.examples.map(({ sourceIds, ...example }) => example) }, parsedModule.referenceAnalysis.roleConflicts, `${name} typed-role conflict counts and examples survive dictionary round-trip`);
    if (imported.references.roleConflicts.examples.length) {
      assert.deepEqual(resolveModuleDictionaryProvenance(imported, "/references/roleConflicts/examples/0/source/tokenSpan"), ["source:generated-analysis:0.1.0", `source:module-file:${imported.references.roleConflicts.examples[0].source.table}`].sort(), `${name} typed-role conflict provenance identifies analyzer and source table`);
    }
    assert.deepEqual(imported.references.relations.map(({ id, observed, resolvedCandidates, unresolvedCandidates }) => ({ id, observed, resolvedCandidates, unresolvedCandidates })), parsedModule.referenceAnalysis.relations.map(({ id, observed, resolvedCandidates, unresolvedCandidates }) => ({ id, observed, resolvedCandidates, unresolvedCandidates })), `${name} positional reference counts survive dictionary round-trip`);
    for (const [relationIndex, relation] of imported.references.relations.entries()) {
      const sample = relation.resolvedExamples[0];
      if (!sample) continue;
      const sourceFile = sample.source.file ?? sample.source.table;
      const expectedSources = [...new Set(["source:generated-analysis:0.1.0", `source:module-file:${sourceFile}`, `source:module-file:${sample.target.table}`])].sort();
      assert.deepEqual(resolveModuleDictionaryProvenance(imported, `/references/relations/${relationIndex}/resolvedExamples/0/source/tokenSpan`), expectedSources, `${name} reference examples retain analyzer and source-table provenance`);
      const referenceLine = sourceFiles.get(sourceFile).split(/\r\n|\n|\r/)[sample.source.line - 1];
      assert.equal(referenceLine.slice(sample.source.tokenSpan.startColumn - 1, sample.source.tokenSpan.endColumn - 1), sample.rawToken ?? String(sample.target.index), `${name} reference span maps to its raw source token`);
    }
    for (const [fileName, diagnostic] of Object.entries(parsedModule.tableDiagnostics)) {
      if (!diagnostic.formatVersionSource) continue;
      const source = imported.module.files.find((file) => file.name === fileName).formatVersionSource;
      const line = sourceFiles.get(fileName).split(/\r\n|\n|\r/)[source.line - 1];
      assert.equal(line.slice(source.tokenSpan.startColumn - 1, source.tokenSpan.endColumn - 1), String(diagnostic.formatVersion), `${name} ${fileName} version token maps to its source`);
      assert.equal(wire.module.files.find((file) => file.name === fileName).formatVersionSource.tokenSpan, `${source.tokenSpan.startColumn}:${source.tokenSpan.endColumn}`, `${name} ${fileName} version span is compact on the wire`);
    }
    assert.deepEqual(imported.globals[0].idTokenSpan, parsedModule.variables[0].idTokenSpan, `${name} global ID token span survives dictionary round-trip`);
    assert.deepEqual(imported.entities.troops[0].payloadTokenSpanPairs[0], parsedModule.entities.troops[0].payloadTokenSpans[0].map(({ startColumn, endColumn }) => `${startColumn}:${endColumn}`), `${name} payload token spans survive dictionary round-trip`);
    const meshWithParameters = parsedModule.entities.meshes.find(({ rawParameters }) => rawParameters.length > 0);
    const importedMesh = imported.entities.meshes.find(({ index }) => index === meshWithParameters.index);
    const wireMesh = wire.entities.meshes.find(({ index }) => index === meshWithParameters.index);
    assert.deepEqual(importedMesh.parameterTokenSpans, meshWithParameters.parameterTokenSpans, `${name} mesh parameter spans survive dictionary round-trip`);
    assert.equal(wireMesh.parameterTokenSpans[0], `${meshWithParameters.parameterTokenSpans[0].startColumn}:${meshWithParameters.parameterTokenSpans[0].endColumn}`, `${name} mesh parameter spans are compact on the wire`);
    const malformedMeshSpan = copyForMutation("meshes");
    malformedMeshSpan.entities.meshes.find(({ index }) => index === meshWithParameters.index).parameterTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedMeshSpan)), /Malformed meshes parameter token span/, `${name} import rejects parameter spans detached from raw header span positions`);
    const postfxWithParameters = parsedModule.entities.postfx.find(({ rawParameters }) => rawParameters.length > 0);
    const importedPostfx = imported.entities.postfx.find(({ index }) => index === postfxWithParameters.index);
    const wirePostfx = wire.entities.postfx.find(({ index }) => index === postfxWithParameters.index);
    assert.deepEqual(importedPostfx.parameterTokenSpans, postfxWithParameters.parameterTokenSpans, `${name} postfx parameter spans survive dictionary round-trip`);
    assert.equal(wirePostfx.parameterTokenSpans[0], `${postfxWithParameters.parameterTokenSpans[0].startColumn}:${postfxWithParameters.parameterTokenSpans[0].endColumn}`, `${name} postfx parameter spans are compact on the wire`);
    const malformedPostfxSpan = copyForMutation("postfx");
    malformedPostfxSpan.entities.postfx.find(({ index }) => index === postfxWithParameters.index).parameterTokenSpans[0] = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedPostfxSpan)), /Malformed postfx parameter token span/, `${name} import rejects postfx spans detached from raw header span positions`);
    const variationItem = parsedModule.entities.item_kinds.find(({ meshVariations }) => meshVariations.length > 0);
    const importedVariationItem = imported.entities.item_kinds.find(({ index }) => index === variationItem.index);
    const wireVariationItem = wire.entities.item_kinds.find(({ index }) => index === variationItem.index);
    assert.deepEqual(importedVariationItem.meshVariations.map(({ meshTokenSpan, modifierMaskTokenSpan }) => ({ meshTokenSpan, modifierMaskTokenSpan })), variationItem.meshVariations.map(({ meshTokenSpan, modifierMaskTokenSpan }) => ({ meshTokenSpan, modifierMaskTokenSpan })), `${name} item mesh-variation spans restore on dictionary import`);
    assert.equal(wireVariationItem.meshVariations[0].meshTokenSpan, `${variationItem.meshVariations[0].meshTokenSpan.startColumn}:${variationItem.meshVariations[0].meshTokenSpan.endColumn}`, `${name} mesh token span is compact on the wire`);
    const malformedVariationSpan = copyForMutation("item_kinds");
    malformedVariationSpan.entities.item_kinds.find(({ index }) => index === variationItem.index).meshVariations[0].meshTokenSpan = "1:2";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedVariationSpan)), /Malformed item mesh-variation token span/, `${name} import rejects variation spans detached from their raw header tokens`);
    for (const party of [wire.entities.parties[0], imported.entities.parties[0]]) {
      assert.equal(party.memberCountFieldIndex, 21, `${name} party member-count index survives dictionary export/import`);
      assert.equal(party.memberFieldStartIndex, 22, `${name} party tuple start survives dictionary export/import`);
      assert.equal(party.memberFieldWidth, 4, `${name} party tuple width survives dictionary export/import`);
    }
    const expectedCallGraph = parsedModule.scriptAnalysis.nodes.map(({ examples, callSourceFileCounts, unknownOpcodeSourceFileCounts, conditionSourceFileCounts, operationEffectSourceFileCounts, operandUses, ...summary }) => {
      const contributingFiles = Object.keys(summary.sourceFileCounts ?? {});
      if (!contributingFiles.length && summary.type === "script") contributingFiles.push("scripts.txt");
      return {
        ...summary,
        sourceIds: [...new Set([analysisSourceId, ...contributingFiles.map((file) => `source:module-file:${file}`)])].sort(),
        operandUses: { readCandidates: operandUses.readCandidates, writeCandidates: operandUses.writeCandidates, unclassified: operandUses.unclassified },
      };
    });
    assert.deepEqual(imported.diagnostics.callGraph, JSON.parse(JSON.stringify(expectedCallGraph)), `${name} call-graph summaries round-trip their compact dependency data`);
    assert.deepEqual(imported.entities.troops[0].rawHeaderTokenSpans[0], { startColumn: 1, endColumn: 11 }, `${name} import restores the in-memory span API`);
    const soundDiagnostics = parsedModule.tableDiagnostics["sounds.txt"];
    const soundWire = wire.module.files.find((file) => file.name === "sounds.txt");
    const soundImported = imported.module.files.find((file) => file.name === "sounds.txt");
    assert.equal(soundWire.status, soundDiagnostics.status, `${name} preserves optional sound-table availability`);
    if (soundDiagnostics.status === "parsed") {
      assert.deepEqual(soundWire.nestedCounts, soundDiagnostics.nestedCounts, `${name} carries actual sound section counts on the wire`);
      assert.deepEqual(soundImported.nestedCounts, soundDiagnostics.nestedCounts, `${name} restores sound section counts after JSON import`);
      assert.deepEqual(soundImported.nestedCountSources, soundDiagnostics.nestedCountSources, `${name} restores sound section count spans after JSON import`);
      const soundLines = sourceFiles.get("sounds.txt").split(/\r\n|\n|\r/);
      for (const section of ["samples", "sounds"]) {
        const source = soundImported.nestedCountSources[section];
        const span = source.tokenSpan;
        assert.equal(soundLines[source.line - 1].slice(span.startColumn - 1, span.endColumn - 1), String(soundImported.nestedCounts[section]), `${name} ${section} count maps to its real source token`);
      }
    } else {
      assert.equal(soundWire.nestedCounts, undefined, `${name} does not invent counts for a missing optional sound table`);
      assert.equal(soundImported.nestedCounts, undefined, `${name} keeps a missing optional sound table count-free after import`);
    }
    const sourceItems = imported.entities.item_kinds;
    const triggeredItem = sourceItems.find(({ triggerCount }) => triggerCount > 0);
    assert.ok(triggeredItem, `${name} dictionary retains an item with triggers`);
    assert.equal(wire.entities.item_kinds.find(({ id }) => id === triggeredItem.id).triggerCountSource.tokenSpan, "1:2", `${name} trigger-count span is compacted on the wire`);
    const itemLines = sourceFiles.get("item_kinds1.txt").split(/\r\n|\n|\r/);
    for (const item of sourceItems) {
      for (const [source, count] of [[item.merchandiseFactionCountSource, item.merchandiseFactionCount], [item.triggerCountSource, item.triggerCount]]) {
        const line = itemLines[source.line - 1];
        assert.equal(line.slice(source.tokenSpan.startColumn - 1, source.tokenSpan.endColumn - 1), String(count), `${name} ${item.id} count span survives JSON import`);
      }
    }
    const settingsFile = imported.module.files.find((file) => file.name === "module.ini");
    assert.ok(settingsFile.settings.every(({ keyTokenSpan, valueTokenSpan }) => keyTokenSpan && valueTokenSpan), `${name} dictionary retains module.ini setting spans`);
    const countTables = {
      "factions.txt": 2, "info_pages.txt": 2, "item_kinds1.txt": 2, "map_icons.txt": 2,
      "menus.txt": 2, "meshes.txt": 1, "particle_systems.txt": 2, "parties.txt": 2,
      "party_templates.txt": 2, "quests.txt": 2, "scenes.txt": 2, "strings.txt": 2,
      "tableau_materials.txt": 1, "troops.txt": 2,
    };
    for (const [fileName, lineNumber] of Object.entries(countTables)) {
      const wireFile = wire.module.files.find((file) => file.name === fileName);
      const importedFile = imported.module.files.find((file) => file.name === fileName);
      assert.equal(wireFile.recordCountSource.line, lineNumber, `${name} ${fileName} count-row line`);
      assert.equal(typeof wireFile.recordCountSource.tokenSpan, "string", `${name} ${fileName} count-row compact span`);
      const line = sourceFiles.get(fileName).split(/\r\n|\n|\r/)[lineNumber - 1];
      const span = importedFile.recordCountSource.tokenSpan;
      assert.equal(line.slice(span.startColumn - 1, span.endColumn - 1), String(importedFile.recordCount), `${name} ${fileName} count-row token`);
    }
    const iniLines = sourceFiles.get("module.ini").split(/\r\n|\n|\r/);
    for (const setting of settingsFile.settings) {
      const line = iniLines[setting.source.line - 1];
      assert.equal(line.slice(setting.keyTokenSpan.startColumn - 1, setting.keyTokenSpan.endColumn - 1), setting.key, `${name} ${setting.key} key span`);
      if (setting.valueTokenSpan) assert.equal(line.slice(setting.valueTokenSpan.startColumn - 1, setting.valueTokenSpan.endColumn - 1), setting.value, `${name} ${setting.key} value span`);
    }
    assert.equal(serializeModuleDictionary(imported), json, `${name} dictionary should round-trip deterministically`);
    assert.deepEqual(resolveModuleDictionaryProvenance(imported, "/entities/troops/0/id"), ["source:module-file:troops.txt"]);
    const malformedSpan = copyForMutation("troops");
    malformedSpan.entities.troops[0].rawHeaderTokenSpans[0] = "1:1";
    assert.throws(() => importModuleDictionary(JSON.stringify(malformedSpan)), /Malformed compact token span/);
  }
});

test("ModuleDictionary v1 imports migrate expanded token spans to the v2 model", () => {
  const v1 = createGeneratedModuleDictionary({
    parsedModule: {
      settings: { module_name: "Legacy" }, tableDiagnostics: {},
      entities: { troops: [{ index: 0, id: "trp_legacy", rawHeaderTokenSpans: [{ startColumn: 1, endColumn: 12 }] }] },
      variables: [], "scripts.txt": [],
      slotAnalysis: { slots: [], diagnostics: [] }, groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] },
      scriptAnalysis: { calls: [], unresolvedCalls: [] },
    },
  });
  v1.formatVersion = 1;
  delete v1.fieldProvenance;
  v1.futureRootExtension = { retained: true };
  const migrated = importModuleDictionary(JSON.stringify(v1));
  assert.equal(migrated.dictionary.formatVersion, 2);
  assert.deepEqual(migrated.dictionary.entities.troops[0].rawHeaderTokenSpans[0], { startColumn: 1, endColumn: 12 });
  assert.deepEqual(migrated.dictionary.futureRootExtension, { retained: true });
  assert.deepEqual(migrated.diagnostics, [
    { kind: "format-version-migrated", from: 1, to: 2, policy: "preserved-expanded-token-spans" },
    { kind: "unknown-fields-preserved", paths: ["futureRootExtension"] },
    { kind: "legacy-v1-field-provenance-missing", policy: "preserve-without-inference" },
  ]);
  const v2Json = serializeModuleDictionary(migrated.dictionary);
  const v2Wire = JSON.parse(v2Json);
  assert.equal(v2Wire.entities.troops[0].rawHeaderTokenSpans[0], "1:12");
  assert.equal(serializeModuleDictionary(importModuleDictionary(v2Json).dictionary), v2Json);
});

test("WMMX dictionary projection exports deterministic metadata with explicit extension loss report", async () => {
  const source = parseWmmx(await readFile(new URL("fixtures/native_sav_and_module/Native.wmmx", import.meta.url), "utf8"));
  const dictionary = createGeneratedModuleDictionary({ parsedModule: { settings: { module_name: "Native" }, tableDiagnostics: {}, entities: {}, variables: [], "scripts.txt": [] }, wmmxMetadata: source });
  const exported = exportModuleDictionaryToWmmx(dictionary);
  assert.equal(exported.xml, exportModuleDictionaryToWmmx(dictionary).xml);
  assert.ok(exported.lossReport.omittedPaths.includes("evidence"));
  assert.ok(exported.lossReport.omittedPaths.includes("overrides"));
  assert.ok(exported.lossReport.omittedPaths.includes("fieldProvenance"));
  const roundTrip = parseWmmx(exported.xml);
  assert.equal(roundTrip.moduleName, source.moduleName);
  assert.equal(roundTrip.version, source.version);
  assert.deepEqual(roundTrip.types, source.types);
  assert.deepEqual(roundTrip.groups, source.groups);
  assert.deepEqual(roundTrip.slotSets, source.slotSets);
});

test("module fingerprints and analysis cache keys include normalized files and pipeline inputs", () => {
  assert.deepEqual(MODULE_ANALYSIS_VERSIONS, {
    parser: "compiled-module-v20", analyzer: "mie-09.10", dictionary: "warbender-module-dictionary-v32",
  });
  const first = new Map([["troops.txt", "troopsfile version 2\n0"], ["module.ini", "module_name = A"]]);
  const reordered = new Map([...first].reverse());
  const fingerprint = fingerprintModuleFiles(first);
  assert.equal(fingerprintModuleFiles(reordered), fingerprint);
  assert.notEqual(fingerprintModuleFiles(new Map([...first, ["scripts.txt", "scriptsfile version 1\n0"]])), fingerprint);
  const withWmmx = new Map([...first, ["Native.wmmx", "<module name=\"A\"/>\n"]]);
  const wmmxFingerprint = fingerprintModuleFiles(withWmmx);
  assert.notEqual(wmmxFingerprint, fingerprint);
  assert.notEqual(fingerprintModuleFiles(new Map([...first, ["native.wmmx", "<module name=\"B\"/>\n"]])), wmmxFingerprint);
  assert.notEqual(fingerprintModuleFiles(new Map([["troops.txt", "troopsfile version 2\n0"], ["other.ini", "module_name = A"]])), fingerprint);
  assert.notEqual(createModuleAnalysisCacheKey({ fingerprint }), createModuleAnalysisCacheKey({ fingerprint, engineRegistryVersion: "custom-engine-1" }));
  assert.notEqual(createModuleAnalysisCacheKey({ fingerprint }), createModuleAnalysisCacheKey({ fingerprint, wmmxFingerprint: "wmmx-a" }));
  assert.notEqual(createModuleAnalysisCacheKey({ fingerprint }), createModuleAnalysisCacheKey({ fingerprint, overrideFingerprint: "override-a" }));
  const cache = createModuleAnalysisCache({ maxEntries: 1, maxBytes: 4096 });
  assert.equal(cache.set("one", { data: [1n, 2n] }), true);
  assert.deepEqual(cache.get("one"), { data: [1n, 2n] });
  cache.set("two", { value: "replacement" });
  assert.equal(cache.get("one"), null);
  assert.equal(cache.get("two").value, "replacement");
  cache.clear();
  assert.equal(cache.size, 0);
});

test("Native compiled tables and MIE observations are identical with optional WMMX present or absent", async () => {
  const files = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, await readFile(new URL(`./fixtures/native_sav_and_module/${name}`, import.meta.url), "utf8")])));
  const wmmxText = await readFile(new URL("fixtures/native_sav_and_module/Native.wmmx", import.meta.url), "utf8");
  const withoutWmmx = parseModule(files).module;
  const withWmmx = parseModule(files, { metadataText: wmmxText }).module;
  for (const namespace of ["troops", "factions", "item_kinds", "parties"]) assert.deepEqual(withWmmx.entities[namespace], withoutWmmx.entities[namespace]);
  assert.equal(withWmmx.operationIR.length, withoutWmmx.operationIR.length);
  assert.deepEqual(withWmmx.slotAnalysis, withoutWmmx.slotAnalysis);
  assert.deepEqual(withWmmx.scriptAnalysis, withoutWmmx.scriptAnalysis);
  assert.deepEqual(withWmmx.groupAnalysis, withoutWmmx.groupAnalysis);
  assert.deepEqual(withWmmx.unifiedDictionary.slots, withoutWmmx.unifiedDictionary.slots);
  assert.equal(withWmmx.dictionary.metadataProvider.source, "wmmx");
  assert.equal(withoutWmmx.dictionary.metadataProvider.source, "none");
  assert.notEqual(withWmmx.unifiedDictionary.metadata, null);
  assert.equal(withoutWmmx.unifiedDictionary.metadata, null);
});

test("slot analysis reports a direct slot-read to slot-write flow with both source locations", () => {
  const operations = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: ["1224979098644774912", "3", "22"], source: { file: "scripts.txt", line: 12, tokens: { operands: [{ startColumn: 5, endColumn: 23 }, { startColumn: 24, endColumn: 25 }, { startColumn: 26, endColumn: 28 }] } } },
    { index: 1, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", "1224979098644774912"], source: { file: "scripts.txt", line: 13, tokens: { operands: [{ startColumn: 5, endColumn: 6 }, { startColumn: 7, endColumn: 9 }, { startColumn: 10, endColumn: 28 }] } } },
  ], { identity: "scripts.txt/script_copy" });
  const analysis = analyzeModuleSlots(operations);
  assert.equal(analysis.formatVersion, 3);
  assert.equal(analysis.counts.directSlotDataFlows, 1);
  assert.equal(analysis.dataFlows[0].from, "troop|constant-entity-index|3|22");
  assert.equal(analysis.dataFlows[0].to, "troop|constant-entity-index|3|23");
  assert.equal(analysis.dataFlows[0].examples[0].source.source.line, 12);
  assert.equal(analysis.dataFlows[0].examples[0].sink.source.line, 13);
  assert.deepEqual(analysis.dataFlows[0].examples[0].source.tokenSources, {
    entity: { startColumn: 24, endColumn: 25 }, slot: { startColumn: 26, endColumn: 28 }, value: null, destination: { startColumn: 5, endColumn: 23 },
  });
  assert.deepEqual(analysis.dataFlows[0].examples[0].sink.tokenSources, {
    entity: { startColumn: 5, endColumn: 6 }, slot: { startColumn: 7, endColumn: 9 }, value: { startColumn: 10, endColumn: 28 }, destination: null,
  });
  assert.deepEqual(analysis.dataFlows[0].sourceFileCounts, { "scripts.txt": 1 });
  assert.deepEqual(analysis.dataFlows[0].sinkFileCounts, { "scripts.txt": 1 });
  assert.equal(analysis.dataFlows[0].examples[0].transferCount, 0);
  assert.deepEqual(analysis.dataFlows[0].examples[0].transfers, []);
});

test("slot data flow records exact bounded Native assign paths and rejects unsupported copy arity", () => {
  const local0 = ((17n << 56n) | 0n).toString();
  const local1 = ((17n << 56n) | 1n).toString();
  const local2 = ((17n << 56n) | 2n).toString();
  const operations = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 12, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 26 }, { startColumn: 27, endColumn: 29 }] } } },
    { index: 1, opcode: 2133, rawOpcode: "2133", operandCount: 2, operands: [local1, local0], source: { file: "scripts.txt", line: 13, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 44 }] } } },
    { index: 2, opcode: 2133, rawOpcode: "2133", operandCount: 2, operands: [local2, local1], source: { file: "scripts.txt", line: 14, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 44 }] } } },
    { index: 3, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", local2], source: { file: "scripts.txt", line: 15, tokens: { operands: [{ startColumn: 5, endColumn: 6 }, { startColumn: 7, endColumn: 9 }, { startColumn: 10, endColumn: 29 }] } } },
  ], { identity: "scripts.txt/script_copy" });
  const analysis = analyzeModuleSlots(operations);
  assert.equal(analysis.counts.directSlotDataFlows, 1);
  assert.equal(analysis.dataFlows[0].from, "troop|constant-entity-index|3|22");
  assert.equal(analysis.dataFlows[0].to, "troop|constant-entity-index|3|23");
  assert.equal(analysis.dataFlows[0].examples[0].source.source.line, 12);
  assert.equal(analysis.dataFlows[0].examples[0].sink.source.line, 15);
  assert.equal(analysis.dataFlows[0].examples[0].transferCount, 2);
  assert.equal(analysis.dataFlows[0].examples[0].omittedTransferCount, 0);
  assert.deepEqual(analysis.dataFlows[0].examples[0].transfers.map(({ source, destinationRaw, valueRaw, destinationTokenSpan, valueTokenSpan }) => ({
    line: source.line, destinationRaw, valueRaw, destinationTokenSpan, valueTokenSpan,
  })), [
    { line: 13, destinationRaw: local1, valueRaw: local0, destinationTokenSpan: { startColumn: 5, endColumn: 24 }, valueTokenSpan: { startColumn: 25, endColumn: 44 } },
    { line: 14, destinationRaw: local2, valueRaw: local1, destinationTokenSpan: { startColumn: 5, endColumn: 24 }, valueTokenSpan: { startColumn: 25, endColumn: 44 } },
  ]);

  const malformed = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 20 } },
    { index: 1, opcode: 2133, rawOpcode: "2133", operandCount: 3, operands: [local1, local0, "0"], source: { file: "scripts.txt", line: 21 } },
    { index: 2, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", local0], source: { file: "scripts.txt", line: 22 } },
  ], { identity: "scripts.txt/script_bad_copy" });
  const malformedAnalysis = analyzeModuleSlots(malformed);
  assert.equal(malformedAnalysis.counts.directSlotDataFlows, 0);
  assert.deepEqual(malformedAnalysis.diagnostics, [{ kind: "unsupported-assign-arity", source: malformed[1].source, actualOperands: 3 }]);

  const locals = Array.from({ length: 11 }, (_, index) => ((17n << 56n) | BigInt(index)).toString());
  const longChain = [
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [locals[0], "3", "22"], source: { file: "scripts.txt", line: 30 } },
    ...Array.from({ length: 10 }, (_, index) => ({
      index: index + 1, opcode: 2133, rawOpcode: "2133", operandCount: 2,
      operands: [locals[index + 1], locals[index]], source: { file: "scripts.txt", line: index + 31 },
    })),
    { index: 11, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", locals[10]], source: { file: "scripts.txt", line: 41 } },
  ];
  const longAnalysis = analyzeModuleSlots(decodeModuleOperations(longChain, { identity: "scripts.txt/script_long_copy" }));
  const longExample = longAnalysis.dataFlows[0].examples[0];
  assert.equal(longExample.transferCount, 10);
  assert.equal(longExample.transfers.length, 8);
  assert.equal(longExample.omittedTransferCount, 2);
  assert.deepEqual(longExample.transfers.map(({ source }) => source.line), [33, 34, 35, 36, 37, 38, 39, 40]);
});

test("slot data flow follows source-defined arithmetic transfers with exact operands and bounded ambiguity", () => {
  const local0 = ((17n << 56n) | 0n).toString();
  const local1 = ((17n << 56n) | 1n).toString();
  const operations = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 50, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 26 }, { startColumn: 27, endColumn: 29 }] } } },
    { index: 1, opcode: 2105, rawOpcode: "2105", operandCount: 2, operands: [local0, "5"], source: { file: "scripts.txt", line: 51, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 26 }] } } },
    { index: 2, opcode: 2121, rawOpcode: "2121", operandCount: 3, operands: [local1, local0, "3"], source: { file: "scripts.txt", line: 52, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 44 }, { startColumn: 45, endColumn: 46 }] } } },
    { index: 3, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", local1], source: { file: "scripts.txt", line: 53, tokens: { operands: [{ startColumn: 5, endColumn: 6 }, { startColumn: 7, endColumn: 9 }, { startColumn: 10, endColumn: 29 }] } } },
  ], { identity: "scripts.txt/script_arithmetic_flow" });
  const analysis = analyzeModuleSlots(operations);
  const example = analysis.dataFlows[0].examples[0];
  assert.equal(analysis.counts.directSlotDataFlows, 1);
  assert.equal(example.transferCount, 2);
  assert.deepEqual(example.transfers.map(({ kind, opcode, signatureSource, destinationRaw, destinationTokenSpan, operandRaws, operandTokenSpans }) => ({
    kind, opcode, signatureSource, destinationRaw, destinationTokenSpan, operandRaws, operandTokenSpans,
  })), [
    { kind: "arithmetic", opcode: "val_add", signatureSource: { moduleSystem: "Warband 1.171", file: "header_operations.py", line: 1140 }, destinationRaw: local0, destinationTokenSpan: { startColumn: 5, endColumn: 24 }, operandRaws: [local0, "5"], operandTokenSpans: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 26 }] },
    { kind: "arithmetic", opcode: "store_sub", signatureSource: { moduleSystem: "Warband 1.171", file: "header_operations.py", line: 1171 }, destinationRaw: local1, destinationTokenSpan: { startColumn: 5, endColumn: 24 }, operandRaws: [local1, local0, "3"], operandTokenSpans: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 44 }, { startColumn: 45, endColumn: 46 }] },
  ]);

  for (const [opcode, sourceLine, rawOpcode, expectedOperands, operands] of [
    ["val_sub", 1142, "2106", 2, [local0, "2"]],
    ["val_mul", 1144, "2107", 2, [local0, "2"]],
    ["val_div", 1146, "2108", 2, [local0, "2"]],
    ["store_add", 1169, "2120", 3, [local1, local0, "2"]],
  ]) {
    const dest = operands[0];
    const moved = operands[0] === local0 ? local0 : local1;
    const traced = decodeModuleOperations([
      { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 80 } },
      { index: 1, opcode: Number(rawOpcode), rawOpcode, operandCount: expectedOperands, operands, source: { file: "scripts.txt", line: 81 } },
      { index: 2, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", moved], source: { file: "scripts.txt", line: 82 } },
    ], { identity: "scripts.txt/" + opcode + "_flow" });
    const tracedExample = analyzeModuleSlots(traced).dataFlows[0].examples[0];
    assert.equal(tracedExample.transferCount, 1, opcode + " preserves a single traced input");
    assert.deepEqual(tracedExample.transfers[0].signatureSource, { moduleSystem: "Warband 1.171", file: "header_operations.py", line: sourceLine }, opcode + " has a source-line citation");
    assert.equal(tracedExample.transfers[0].destinationRaw, dest);
  }

  const malformed = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 60 } },
    { index: 1, opcode: 2105, rawOpcode: "2105", operandCount: 3, operands: [local1, local0, "2"], source: { file: "scripts.txt", line: 61 } },
    { index: 2, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", local0], source: { file: "scripts.txt", line: 62 } },
  ], { identity: "scripts.txt/script_bad_arithmetic_arity" });
  const malformedAnalysis = analyzeModuleSlots(malformed);
  assert.equal(malformedAnalysis.counts.directSlotDataFlows, 0);
  assert.deepEqual(malformedAnalysis.diagnostics, [{ kind: "unsupported-arithmetic-transfer-arity", operation: "val_add", source: malformed[1].source, expectedOperands: 2, actualOperands: 3 }]);

  const ambiguous = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 70 } },
    { index: 1, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local1, "3", "23"], source: { file: "scripts.txt", line: 71 } },
    { index: 2, opcode: 2120, rawOpcode: "2120", operandCount: 3, operands: ["1224979098644774914", local0, local1], source: { file: "scripts.txt", line: 72 } },
    { index: 3, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "24", "1224979098644774914"], source: { file: "scripts.txt", line: 73 } },
  ], { identity: "scripts.txt/script_ambiguous_arithmetic_inputs" });
  const ambiguousAnalysis = analyzeModuleSlots(ambiguous);
  assert.equal(ambiguousAnalysis.counts.directSlotDataFlows, 0);
  assert.deepEqual(ambiguousAnalysis.diagnostics, [{ kind: "multiple-tracked-arithmetic-inputs", operation: "store_add", source: ambiguous[2].source, inputCount: 2 }]);
});

test("slot data flow follows additional source-defined unary, bounded, shift, bitwise and fixed-point transfers", () => {
  const local0 = ((17n << 56n) | 0n).toString();
  const local1 = ((17n << 56n) | 1n).toString();
  const cases = [
    ["val_lshift", 2100, 1136, [local0, "2"]],
    ["val_rshift", 2101, 1137, [local0, "2"]],
    ["val_mod", 2109, 1147, [local0, "7"]],
    ["val_min", 2110, 1149, [local0, "7"]],
    ["val_max", 2111, 1151, [local0, "7"]],
    ["val_clamp", 2112, 1153, [local0, "1", "100"]],
    ["val_abs", 2113, 1155, [local0]],
    ["val_or", 2114, 1157, [local0, "4"]],
    ["val_and", 2115, 1159, [local0, "4"]],
    ["store_or", 2116, 1161, [local1, local0, "4"]],
    ["store_and", 2117, 1163, [local1, local0, "4"]],
    ["store_mod", 2119, 1166, [local1, local0, "7"]],
    ["store_mul", 2122, 1172, [local1, local0, "2"]],
    ["store_div", 2123, 1174, [local1, local0, "2"]],
    ["store_sqrt", 2125, 1181, [local1, local0]],
    ["store_pow", 2126, 1182, [local1, local0, "2"]],
    ["store_sin", 2127, 1184, [local1, local0]],
    ["store_cos", 2128, 1185, [local1, local0]],
    ["store_tan", 2129, 1186, [local1, local0]],
    ["convert_to_fixed_point", 2130, 1188, [local0]],
    ["convert_from_fixed_point", 2131, 1189, [local0]],
    ["store_asin", 2140, 1199, [local1, local0]],
    ["store_acos", 2141, 1200, [local1, local0]],
    ["store_atan", 2142, 1201, [local1, local0]],
    ["store_atan2", 2143, 1202, [local1, local0, "2"]],
  ];
  for (const [name, opcode, sourceLine, operands] of cases) {
    const destination = operands[0];
    const sourceOperands = [
      { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 20 } },
      { index: 1, opcode, rawOpcode: String(opcode), operandCount: operands.length, operands, source: { file: "scripts.txt", line: 21 } },
      { index: 2, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", destination], source: { file: "scripts.txt", line: 22 } },
    ];
    const analysis = analyzeModuleSlots(decodeModuleOperations(sourceOperands, { identity: `scripts.txt/script_${name}_flow` }));
    assert.equal(analysis.dataFlows.length, 1, `${name} produces one tracked flow`);
    const transfer = analysis.dataFlows[0].examples[0].transfers[0];
    assert.equal(transfer.opcode, name);
    assert.deepEqual(transfer.signatureSource, { moduleSystem: "Warband 1.171", file: "header_operations.py", line: sourceLine });
  }
});

test("ModuleDictionary persists bounded slot-flow paths with source-linked compact token spans", () => {
  const local0 = ((17n << 56n) | 0n).toString();
  const operations = decodeModuleOperations([
    { index: 0, opcode: 520, rawOpcode: "520", operandCount: 3, operands: [local0, "3", "22"], source: { file: "scripts.txt", line: 9, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 26 }, { startColumn: 27, endColumn: 29 }] } } },
    { index: 1, opcode: 2105, rawOpcode: "2105", operandCount: 2, operands: [local0, "5"], source: { file: "scripts.txt", line: 10, tokens: { operands: [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 26 }] } } },
    { index: 2, opcode: 500, rawOpcode: "500", operandCount: 3, operands: ["3", "23", local0], source: { file: "scripts.txt", line: 11, tokens: { operands: [{ startColumn: 5, endColumn: 6 }, { startColumn: 7, endColumn: 9 }, { startColumn: 10, endColumn: 29 }] } } },
  ], { identity: "scripts.txt/script_portable_flow" });
  const slotAnalysis = analyzeModuleSlots(operations);
  const dictionary = createGeneratedModuleDictionary({
    parsedModule: {
      settings: { module_name: "Flow fixture" },
      tableDiagnostics: { "scripts.txt": { file: "scripts.txt", status: "parsed", formatVersion: 1, recordCount: 1 } },
      entities: {}, variables: [], "scripts.txt": [{ id: "script_portable_flow", index: 0, source: { file: "scripts.txt", line: 3 }, operations: [] }],
      slotAnalysis, groupAnalysis: { groups: [], enumCandidates: [], flagCandidates: [] },
      scriptAnalysis: { calls: [], unresolvedCalls: [] },
    },
  });
  const json = serializeModuleDictionary(dictionary);
  const wire = JSON.parse(json);
  const flow = wire.evidence.find(({ id }) => id === "slot-flow:0");
  assert.ok(flow, "direct slot flow is included in portable evidence");
  assert.equal(flow.examples[0].transfers[0].destinationTokenSpan, "5:24");
  assert.deepEqual(flow.examples[0].transfers[0].operandTokenSpans, ["5:24", "25:26"]);
  const imported = importModuleDictionary(json).dictionary;
  const restored = imported.evidence.find(({ id }) => id === "slot-flow:0");
  const restoredIndex = imported.evidence.findIndex(({ id }) => id === "slot-flow:0");
  assert.deepEqual(restored.examples[0].transfers[0].destinationTokenSpan, { startColumn: 5, endColumn: 24 });
  assert.deepEqual(restored.examples[0].transfers[0].operandTokenSpans, [{ startColumn: 5, endColumn: 24 }, { startColumn: 25, endColumn: 26 }]);
  assert.deepEqual(resolveModuleDictionaryProvenance(imported, `/evidence/${restoredIndex}/examples/0/transfers/0/signatureSource`), [
    "source:engine-registry:warband-ms-1.171", "source:generated-analysis:0.1.0", "source:module-file:scripts.txt",
  ]);
  assert.equal(serializeModuleDictionary(imported), json);
});

test("simple and regular trigger parsers preserve condition/consequence blocks without executing them", () => {
  const simple = parseModuleFile("simple_triggers.txt", "simple_triggers_file version 1\n1\n24.0 1 10 1 -5\n");
  assert.equal(simple[0].interval, 24);
  assert.deepEqual(simple[0].intervalTokenSpan, { startColumn: 1, endColumn: 5 });
  assert.deepEqual(simple[0].operations[0].operands, ["-5"]);
  const regular = parseModuleFile("triggers.txt", "triggersfile version 1\n1\n-1.0 0.0 0.0 1 10 0 1 20 2 3 4\n");
  assert.deepEqual(regular[0].timingTokenSpans, [{ startColumn: 1, endColumn: 5 }, { startColumn: 6, endColumn: 9 }, { startColumn: 10, endColumn: 13 }]);
  assert.deepEqual(regular[0].conditions[0].operands, []);
  assert.deepEqual(regular[0].consequences[0].operands, ["3", "4"]);
  assert.deepEqual(regular[0].rawTiming, ["-1.0", "0.0", "0.0"]);
});

test("optional script and trigger tables are discoverable and malformed operation counts are rejected", () => {
  const selected = selectModuleFiles([
    { name: "scripts.txt", size: 12, webkitRelativePath: "Native/scripts.txt" },
    { name: "skills.txt", size: 12, webkitRelativePath: "Native/skills.txt" },
    { name: "unrelated.txt", size: 12, webkitRelativePath: "Native/unrelated.txt" },
  ]);
  assert.deepEqual(selected.map(({ name }) => name), ["scripts.txt", "skills.txt"]);
  assert.deepEqual(SUPPORTED_OPTIONAL_MODULE_FILES, ["scripts.txt", "simple_triggers.txt", "triggers.txt", "conversation.txt", "mission_templates.txt", "skills.txt", "sounds.txt", "presentations.txt", "scene_props.txt", "music.txt", "postfx.txt", "actions.txt", "skins.txt", "dialog_states.txt", "quick_strings.txt", "variable_uses.txt", "tag_uses.txt"]);
  assert.deepEqual(parseModuleFile("skills.txt", "1\nskl_riding Riding 12 10 enhances_horse_speed"), [
    { index: 0, id: "skl_riding", name: "Riding", attribute: 12, maxLevel: 10, description: "enhances_horse_speed", rawFields: ["skl_riding", "Riding", "12", "10", "enhances_horse_speed"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 11 }, { startColumn: 12, endColumn: 18 }, { startColumn: 19, endColumn: 21 }, { startColumn: 22, endColumn: 24 }, { startColumn: 25, endColumn: 45 }], source: { file: "skills.txt", line: 2 } },
  ]);
  assert.throws(() => parseModuleFile("skills.txt", "1\nskl_bad Skill invalid 10 description"), /Expected skill attribute integer/);
  assert.deepEqual(parseModuleFile("sounds.txt", "soundsfile version 3\n2\n sample.ogg 1\nother.ogg 2\n1\nsnd_test 8 2 0 10 1 3"), {
    samples: [
      { index: 0, file: "sample.ogg", flags: 1, rawFields: ["sample.ogg", "1"], rawFieldTokenSpans: [{ startColumn: 2, endColumn: 12 }, { startColumn: 13, endColumn: 14 }], source: { file: "sounds.txt", line: 3 } },
      { index: 1, file: "other.ogg", flags: 2, rawFields: ["other.ogg", "2"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 10 }, { startColumn: 11, endColumn: 12 }], source: { file: "sounds.txt", line: 4 } },
    ],
    sounds: [{ index: 0, id: "snd_test", flags: 8, variants: [{ sampleIndex: 0, weight: 10, rawFields: ["0", "10"], tokenSpans: [{ startColumn: 14, endColumn: 15 }, { startColumn: 16, endColumn: 18 }] }, { sampleIndex: 1, weight: 3, rawFields: ["1", "3"], tokenSpans: [{ startColumn: 19, endColumn: 20 }, { startColumn: 21, endColumn: 22 }] }], rawFields: ["snd_test", "8", "2", "0", "10", "1", "3"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 9 }, { startColumn: 10, endColumn: 11 }, { startColumn: 12, endColumn: 13 }, { startColumn: 14, endColumn: 15 }, { startColumn: 16, endColumn: 18 }, { startColumn: 19, endColumn: 20 }, { startColumn: 21, endColumn: 22 }], source: { file: "sounds.txt", line: 6 } }],
    countSources: {
      samples: { file: "sounds.txt", line: 2, tokenSpan: { startColumn: 1, endColumn: 2 } },
      sounds: { file: "sounds.txt", line: 5, tokenSpan: { startColumn: 1, endColumn: 2 } },
    },
  });
  assert.throws(() => parseModuleFile("sounds.txt", "soundsfile version 3\n0\n1\nsnd_bad 0 1 0"), /Expected 5 sound fields, got 4/);
  assert.deepEqual(parseModuleFile("presentations.txt", "presentationsfile version 1\n1\nprsnt_test 1 53 1\n0.5 1 10 1 42"), [
    {
      index: 0, id: "prsnt_test", flags: 1, mesh: 53, rawFields: ["prsnt_test", "1", "53", "1"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 11 }, { startColumn: 12, endColumn: 13 }, { startColumn: 14, endColumn: 16 }, { startColumn: 17, endColumn: 18 }],
      triggers: [{ index: 0, interval: 0.5, rawInterval: "0.5", intervalTokenSpan: { startColumn: 1, endColumn: 4 }, operations: [
        { index: 0, opcode: 10, rawOpcode: "10", operandCount: 1, operands: ["42"], source: { file: "presentations.txt", line: 4, column: 7, endColumn: 14, tokens: { opcode: { startColumn: 7, endColumn: 9 }, operandCount: { startColumn: 10, endColumn: 11 }, operands: [{ startColumn: 12, endColumn: 14 }] } } },
      ], operationBlockCountSources: [{ raw: "1", tokenSpan: { startColumn: 5, endColumn: 6 } }], source: { file: "presentations.txt", line: 4 } }],
      source: { file: "presentations.txt", line: 3 },
    },
  ]);
  assert.deepEqual(parseModuleFile("scene_props.txt", "scene_propsfile version 1\n1\nspr_test 3 100 mesh_none bo_body 1\n0.0 1 20 1 7"), [
    {
      index: 0, id: "spr_test", flags: 3, hitPoints: 100, mesh: "mesh_none", body: "bo_body", rawFields: ["spr_test", "3", "100", "mesh_none", "bo_body", "1"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 9 }, { startColumn: 10, endColumn: 11 }, { startColumn: 12, endColumn: 15 }, { startColumn: 16, endColumn: 25 }, { startColumn: 26, endColumn: 33 }, { startColumn: 34, endColumn: 35 }],
      triggers: [{ index: 0, interval: 0, rawInterval: "0.0", intervalTokenSpan: { startColumn: 1, endColumn: 4 }, operations: [
        { index: 0, opcode: 20, rawOpcode: "20", operandCount: 1, operands: ["7"], source: { file: "scene_props.txt", line: 4, column: 7, endColumn: 13, tokens: { opcode: { startColumn: 7, endColumn: 9 }, operandCount: { startColumn: 10, endColumn: 11 }, operands: [{ startColumn: 12, endColumn: 13 }] } } },
      ], operationBlockCountSources: [{ raw: "1", tokenSpan: { startColumn: 5, endColumn: 6 } }], source: { file: "scene_props.txt", line: 4 } }],
      source: { file: "scene_props.txt", line: 3 },
    },
  ]);
  assert.deepEqual(parseModuleFile("music.txt", "2\ntrack_a.ogg 1 3\ntrack_b.ogg 2 6"), [
    { index: 0, fields: ["track_a.ogg", "1", "3"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 12 }, { startColumn: 13, endColumn: 14 }, { startColumn: 15, endColumn: 16 }], source: { file: "music.txt", line: 2 } },
    { index: 1, fields: ["track_b.ogg", "2", "6"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 12 }, { startColumn: 13, endColumn: 14 }, { startColumn: 15, endColumn: 16 }], source: { file: "music.txt", line: 3 } },
  ]);
  const postfx = parseModuleFile("postfx.txt", "postfx_paramsfile version 1\n1\npfx_test 1 10 0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1.0 1.1 1.2");
  assert.equal(postfx[0].id, "pfx_test");
  assert.deepEqual(postfx[0].parameters, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2]);
  assert.equal(postfx[0].rawFields.length, 15);
  assert.equal(postfx[0].parameterTokenSpans.length, postfx[0].rawParameters.length);
  assert.deepEqual(postfx[0].parameterTokenSpans, postfx[0].rawFieldTokenSpans.slice(3));
  assert.deepEqual(postfx[0].rawFieldTokenSpans.map((span) => "pfx_test 1 10 0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1.0 1.1 1.2".slice(span.startColumn - 1, span.endColumn - 1)), postfx[0].rawFields);
  assert.deepEqual(parseModuleFile("actions.txt", "2\nwalk 1 2 1\n0.5 anim_human 10 20 30 40 0 0.0 0.0 0.0\nnone 0 0"), [
    {
      index: 0, id: "walk", flags: "1", type: "2", rawFields: ["walk", "1", "2", "1"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 5 }, { startColumn: 6, endColumn: 7 }, { startColumn: 8, endColumn: 9 }, { startColumn: 10, endColumn: 11 }],
      frames: [{ index: 0, fields: ["0.5", "anim_human", "10", "20", "30", "40", "0", "0.0", "0.0", "0.0"], tokenSpans: [{ startColumn: 1, endColumn: 4 }, { startColumn: 5, endColumn: 15 }, { startColumn: 16, endColumn: 18 }, { startColumn: 19, endColumn: 21 }, { startColumn: 22, endColumn: 24 }, { startColumn: 25, endColumn: 27 }, { startColumn: 28, endColumn: 29 }, { startColumn: 30, endColumn: 33 }, { startColumn: 34, endColumn: 37 }, { startColumn: 38, endColumn: 41 }], source: { file: "actions.txt", line: 3, column: 1 } }],
      source: { file: "actions.txt", line: 2 },
    },
    { index: 1, id: "none", flags: "0", type: "0", rawFields: ["none", "0", "0"], rawFieldTokenSpans: [{ startColumn: 1, endColumn: 5 }, { startColumn: 6, endColumn: 7 }, { startColumn: 8, endColumn: 9 }], frames: [], source: { file: "actions.txt", line: 4 } },
  ]);
  assert.throws(() => parseModuleFile("scripts.txt", "scriptsfile version 1\n1\nscript_bad -1\n1 10 2 7\n"), /Truncated script operation/);
  assert.throws(() => parseModuleFile("triggers.txt", "triggersfile version 1\n1\n0 0 0 0 1 0 0 99\n"), /Unexpected tokens after trigger operations/);
});

test("optional table diagnostics retain explicit table-level count token sources", async () => {
  const files = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, await readFile(`tests/fixtures/native_sav_and_module/${name}`, "utf8")])));
  files.set("scripts.txt", "scriptsfile version 1\n1\nscript_test -1\n0\n");
  files.set("skins.txt", "skins_file version 1\n0\n");
  files.set("sounds.txt", "soundsfile version 3\n0\n0\n");
  const parsed = parseModule(files).module;
  const source = parsed.tableDiagnostics["scripts.txt"].recordCountSource;
  assert.deepEqual(source, { file: "scripts.txt", line: 2, tokenSpan: { startColumn: 1, endColumn: 2 } });
  const scriptsFile = parsed.unifiedDictionary.module.files.find(({ name }) => name === "scripts.txt");
  assert.deepEqual(parsed.tableDiagnostics["scripts.txt"].formatVersionSource, { file: "scripts.txt", line: 1, tokenSpan: { startColumn: 21, endColumn: 22 } });
  assert.equal(scriptsFile.recordCountSource.line, 2);
  assert.deepEqual(scriptsFile.formatVersionSource, parsed.tableDiagnostics["scripts.txt"].formatVersionSource);
  const skinsSource = parsed.tableDiagnostics["skins.txt"].recordCountSource;
  assert.deepEqual(skinsSource, { file: "skins.txt", line: 2, tokenSpan: { startColumn: 1, endColumn: 2 } });
  assert.equal(parsed.unifiedDictionary.module.files.find(({ name }) => name === "skins.txt").recordCountSource.line, 2);
  const soundSources = parsed.tableDiagnostics["sounds.txt"].nestedCountSources;
  assert.deepEqual(soundSources, {
    samples: { file: "sounds.txt", line: 2, tokenSpan: { startColumn: 1, endColumn: 2 } },
    sounds: { file: "sounds.txt", line: 3, tokenSpan: { startColumn: 1, endColumn: 2 } },
  });
  const wire = JSON.parse(serializeModuleDictionary(parsed.unifiedDictionary));
  const wireSounds = wire.module.files.find(({ name }) => name === "sounds.txt");
  assert.deepEqual(wireSounds.nestedCountSources, {
    samples: { file: "sounds.txt", line: 2, tokenSpan: "1:2" },
    sounds: { file: "sounds.txt", line: 3, tokenSpan: "1:2" },
  });
  assert.deepEqual(wireSounds.nestedCounts, { samples: 0, sounds: 0 });
  const imported = importModuleDictionary(JSON.stringify(wire)).dictionary;
  const importedSounds = imported.module.files.find(({ name }) => name === "sounds.txt");
  assert.deepEqual(importedSounds.nestedCountSources, soundSources);
  assert.deepEqual(importedSounds.nestedCounts, { samples: 0, sounds: 0 });
  const wireScripts = wire.module.files.find(({ name }) => name === "scripts.txt");
  assert.equal(wireScripts.formatVersionSource.tokenSpan, "21:22");
  assert.deepEqual(importModuleDictionary(JSON.stringify(wire)).dictionary.module.files.find(({ name }) => name === "scripts.txt").formatVersionSource, scriptsFile.formatVersionSource);
});

test("conversation parser keeps dialog identities, raw text, voiceover and both operation blocks", () => {
  const dialogs = parseModuleFile("conversation.txt", [
    "dialogsfile version 2", "2",
    "dlga_intro 0 1 1 10 1 2 hello_there 3 1 20 1 4 voice_intro",
    "dlga_empty 1 2 0 NO_TEXT 3 0 NO_VOICEOVER",
  ].join("\n"));
  assert.equal(dialogs[0].speaker, 0);
  assert.deepEqual(dialogs[0].conditions[0].operands, ["2"]);
  assert.equal(dialogs[0].conditionCountSource.raw, "1");
  assert.equal(dialogs[0].text, "hello_there");
  assert.deepEqual(dialogs[0].consequences[0].operands, ["4"]);
  assert.equal(dialogs[0].consequenceCountSource.raw, "1");
  assert.equal(dialogs[0].voiceover, "voice_intro");
  const dialogLine = "dlga_intro 0 1 1 10 1 2 hello_there 3 1 20 1 4 voice_intro";
  const tokenText = (span) => dialogLine.slice(span.startColumn - 1, span.endColumn - 1);
  assert.deepEqual(Object.fromEntries(Object.entries(dialogs[0].fieldTokenSpans).map(([key, span]) => [key, tokenText(span)])), {
    id: "dlga_intro", speaker: "0", inputState: "1", text: "hello_there", outputState: "3", voiceover: "voice_intro",
  });
  assert.equal(dialogs[1].text, "");
  assert.equal(dialogs[1].voiceover, null);
});

test("mission-template parser preserves nested count-token source spans through dictionary round-trip", async () => {
  const missionText = [
    "missionsfile version 1", "1", "mst_fixture mst_fixture 3 4", "fixture_description", "",
    "1 0 1 0 2 1 1 5", "1", "-1.0 0.0 0.0 1 10 0 1 20 1 3", "", "",
  ].join("\n");
  const missions = parseModuleFile("mission_templates.txt", missionText);
  assert.equal(missions[0].id, "mst_fixture");
  assert.equal(missions[0].flags, 3);
  assert.equal(missions[0].type, 4);
  assert.deepEqual(missions[0].descriptionLineSpan, { startColumn: 1, endColumn: 20 });
  assert.deepEqual(missions[0].entryGroups[0].itemOverrides, ["5"]);
  const lines = ["missionsfile version 1", "1", "mst_fixture mst_fixture 3 4", "fixture_description", "", "1 0 1 0 2 1 1 5", "1", "-1.0 0.0 0.0 1 10 0 1 20 1 3"];
  const tokenText = (line, span) => line.slice(span.startColumn - 1, span.endColumn - 1);
  assert.deepEqual(missions[0].rawFieldTokenSpans.map((span) => tokenText(lines[2], span)), missions[0].rawFields);
  assert.equal(tokenText(lines[3], missions[0].descriptionLineSpan), missions[0].description);
  assert.deepEqual(missions[0].entryGroups[0].tokenSpans.map((span) => tokenText(lines[5], span)), missions[0].entryGroups[0].rawFields);
  assert.deepEqual(missions[0].entryGroupCountSource, { file: "mission_templates.txt", line: 6, tokenSpan: { startColumn: 1, endColumn: 2 } });
  assert.deepEqual(missions[0].triggerCountSource, { file: "mission_templates.txt", line: 7, tokenSpan: { startColumn: 1, endColumn: 2 } });
  assert.equal(tokenText(lines[5], missions[0].entryGroupCountSource.tokenSpan), "1");
  assert.equal(tokenText(lines[6], missions[0].triggerCountSource.tokenSpan), "1");
  assert.deepEqual(missions[0].triggers[0].rawTimingTokenSpans.map((span) => tokenText(lines[7], span)), missions[0].triggers[0].rawTiming);
  assert.deepEqual(missions[0].triggers[0].consequences[0].operands, ["3"]);

  const moduleFiles = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, await readFile(`tests/fixtures/native_sav_and_module/${name}`, "utf8")])));
  moduleFiles.set("mission_templates.txt", missionText);
  const module = parseModule(moduleFiles).module;
  const portable = serializeModuleDictionary(module.unifiedDictionary);
  const wireSources = JSON.parse(portable).module.files.find(({ name }) => name === "mission_templates.txt").recordTokenSources[0];
  assert.equal(wireSources.entryGroupCountSource.tokenSpan, "1:2");
  assert.equal(wireSources.triggerCountSource.tokenSpan, "1:2");
  const imported = importModuleDictionary(portable).dictionary;
  const restoredSources = imported.module.files.find(({ name }) => name === "mission_templates.txt").recordTokenSources[0];
  assert.deepEqual(restoredSources.entryGroupCountSource.tokenSpan, { startColumn: 1, endColumn: 2 });
  assert.deepEqual(restoredSources.triggerCountSource.tokenSpan, { startColumn: 1, endColumn: 2 });
  const nestedSource = JSON.parse(imported.entities.mission_templatesNestedSourceJson);
  const sourceRows = missionText.split(/\r\n|\n|\r/);
  const fixtureMission = nestedSource[0];
  for (const group of fixtureMission[1]) {
    const spans = group[3].split(";");
    assert.deepEqual(group[2].map((raw, index) => {
      const [start, end] = spans[index].split(":").map(Number);
      return sourceRows[group[1] - 1].slice(start - 1, end - 1);
    }), group[2]);
  }
  for (const trigger of fixtureMission[2]) {
    const [timingSpanText, ...countTexts] = trigger[3].split("|");
    const spans = timingSpanText.split(";");
    assert.deepEqual(trigger[2].map((raw, index) => {
      const [start, end] = spans[index].split(":").map(Number);
      return sourceRows[trigger[1] - 1].slice(start - 1, end - 1);
    }), trigger[2]);
    for (const [blockIndex, operations] of trigger[4].entries()) {
      const [countRaw, countSpan] = countTexts[blockIndex].split("@");
      const [countStart, countEnd] = countSpan.split(":").map(Number);
      assert.equal(sourceRows[trigger[1] - 1].slice(countStart - 1, countEnd - 1), countRaw);
      assert.equal(Number(countRaw), operations.length);
      for (const operation of operations) {
        const opSpans = operation[4].split(";");
        assert.deepEqual(opSpans.map((pair) => {
          const [start, end] = pair.split(":").map(Number);
          return sourceRows[operation[0] - 1].slice(start - 1, end - 1);
        }), [operation[1], operation[2], ...operation[3]]);
      }
    }
  }
  const detachedMissionTrigger = JSON.parse(portable);
  const detachedNestedData = JSON.parse(detachedMissionTrigger.entities.mission_templatesNestedSourceJson);
  detachedNestedData[0][1][0][2][0] += "_detached";
  detachedMissionTrigger.entities.mission_templatesNestedSourceJson = JSON.stringify(detachedNestedData);
  assert.throws(() => importModuleDictionary(JSON.stringify(detachedMissionTrigger)), /Malformed packed mission-template entry-group source data/);
});

test("optional WMMX metadata is consumed through the module loader", () => {
  const headers = {
    "factions.txt": "factionsfile version 1", "info_pages.txt": "infopagesfile version 1",
    "item_kinds1.txt": "itemsfile version 3", "map_icons.txt": "map_icons_file version 1",
    "menus.txt": "menusfile version 1", "particle_systems.txt": "particle_systemsfile version 1",
    "parties.txt": "partiesfile version 1", "party_templates.txt": "partytemplatesfile version 1",
    "quests.txt": "questsfile version 1", "scenes.txt": "scenesfile version 1",
    "strings.txt": "stringsfile version 1", "troops.txt": "troopsfile version 2",
  };
  const files = new Map(REQUIRED_MODULE_FILES.map((name) => [name,
    name === "module.ini" || name === "variables.txt" ? ""
      : name === "meshes.txt" || name === "tableau_materials.txt" ? "0\n"
        : name === "parties.txt" ? "partiesfile version 1\n0 0\n"
          : `${headers[name]}\n0\n`,
  ]));
  files.set("test.wmmx", `<module xmlns="https://int19h.org/WarBender/wmmx.xsd" name="Test" version="0"><slots of="troop"><slot index="0" name="health"/></slots></module>`);
  const result = parseModule(files);
  assert.equal(result.ok, true);
  assert.equal(result.module.metadata.moduleName, "Test");
  assert.equal(result.module.metadata.getSlotsFor("troop", { index: 0 }, 1).get(0).name, "health");
});

test("Native WMMX fixture parses with its groups, slots and custom types", async () => {
  const source = await readFile(new URL("fixtures/native_sav_and_module/Native.wmmx", import.meta.url), "utf8");
  const metadata = parseWmmx(source);
  assert.equal(metadata.moduleName, "Native");
  assert.equal(Object.keys(metadata.groups.troop).length, 25);
  assert.equal(metadata.slotSets.length, 19);
  assert.equal(Object.keys(metadata.types).length, 35);
});
