import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { REQUIRED_MODULE_FILES, decodeModuleText, parseModule } from "../src/js/module.js";
import { verifySaveRoundTrip } from "../src/js/save.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { createQuestResolver } from "../src/js/game/resolvers/quests.js";

const dir = "tests/fixtures/native_sav_and_module";
const metadata = await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8");
const tables = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`${dir}/${name}`))));
const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, tables[i]])), { metadataText: metadata }).module;
const save = new Uint8Array(await readFile(`${dir}/sg00.sav`));
const game = verifySaveRoundTrip(save, module).parsed.game;
const resolver = (model, activeModule, profileId = "native") => {
  const profileEvaluation = gameProfileRegistry.evaluate({ profileId, game: model, module: activeModule, metadata: activeModule.metadata });
  return createQuestResolver(createResolverContext({ game: model, module: activeModule, metadata: activeModule.metadata, profileEvaluation }));
};

test("quest resolver pairs saved and compiled rows and leaves lifecycle state unknown", () => {
  const result = resolver(game, module).listQuests();
  assert.equal(result.status, "CONDITIONAL", result.issues.join("; "));
  assert.equal(result.value.length, game.quests.length);
  assert.ok(result.value.every((row) => row.status === "UNKNOWN" && row.classification === "RAW_QUEST_CANDIDATE"));
  assert.ok(result.value.every((row) => row.reason.includes("campaign transition evidence")));
});

test("quest resolver disables Native labels for Big Diff and unknown profiles", async () => {
  const bytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
  const otherTables = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`big-diff-module/${name}`))));
  const otherModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, otherTables[i]]))).module;
  const otherGame = verifySaveRoundTrip(bytes, otherModule).parsed.game;
  assert.equal(resolver(otherGame, otherModule).listQuests().status, "UNAVAILABLE");
  assert.equal(resolver(game, module, "unknown-profile").listQuests().status, "UNAVAILABLE");
});
