import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { REQUIRED_MODULE_FILES, decodeModuleText, parseModule } from "../src/js/module.js";
import { verifySaveRoundTrip } from "../src/js/save.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { createEnterpriseResolver } from "../src/js/game/resolvers/enterprises.js";

const dir = "tests/fixtures/native_sav_and_module";
const metadata = await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8");
const tables = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`${dir}/${name}`))));
const module = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, tables[i]])), { metadataText: metadata }).module;
const save = new Uint8Array(await readFile(`${dir}/sg00.sav`));
const game = verifySaveRoundTrip(save, module).parsed.game;
const resolver = (model, activeModule, profileId = "native") => {
  const profileEvaluation = gameProfileRegistry.evaluate({ profileId, game: model, module: activeModule, metadata: activeModule.metadata });
  return createEnterpriseResolver(createResolverContext({ game: model, module: activeModule, metadata: activeModule.metadata, profileEvaluation }));
};

test("enterprise resolver exposes raw Native center candidates without inferring active state or owner", () => {
  const result = resolver(game, module).listEnterpriseCandidates();
  assert.equal(result.status, "CONDITIONAL");
  assert.ok(result.value.length > 0);
  assert.ok(result.value.every((row) => row.classification === "CANDIDATE_ONLY"));
  assert.ok(result.value.every((row) => row.slots.producedItem.status === "OBSERVED"));
  assert.ok(result.value.every((row) => /not established/.test(row.reason)));
  assert.ok(result.value.every((row) => row.owner));
});

test("enterprise candidates are disabled for Big Diff and unknown profiles", async () => {
  const bigBytes = new Uint8Array(await readFile("tests/fixtures/sg00-big-diff-module.sav"));
  const bigTables = await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => decodeModuleText(name, await readFile(`big-diff-module/${name}`))));
  const bigModule = parseModule(new Map(REQUIRED_MODULE_FILES.map((name, i) => [name, bigTables[i]]))).module;
  const bigGame = verifySaveRoundTrip(bigBytes, bigModule).parsed.game;
  assert.equal(resolver(bigGame, bigModule).listEnterpriseCandidates().status, "UNAVAILABLE");
  assert.equal(resolver(game, module, "unknown-profile").listEnterpriseCandidates().status, "UNAVAILABLE");
});
