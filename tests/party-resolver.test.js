import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { REQUIRED_MODULE_FILES, decodeModuleText, parseModule } from "../src/js/module.js";
import { verifySaveRoundTrip } from "../src/js/save.js";
import { gameProfileRegistry } from "../src/js/game/profiles/index.js";
import { createResolverContext } from "../src/js/game/resolvers/context.js";
import { createPartyResolver } from "../src/js/game/resolvers/parties.js";

const fixture = "tests/fixtures/native_sav_and_module";
const moduleTexts = new Map(await Promise.all(REQUIRED_MODULE_FILES.map(async (name) => [name, decodeModuleText(name, await readFile(`${fixture}/${name}`))])));
const module = parseModule(moduleTexts, { metadataText: await readFile("tests/fixtures/native_sav_and_module/Native.wmmx", "utf8") }).module;
const bytes = new Uint8Array(await readFile(`${fixture}/sg00.sav`));
const game = verifySaveRoundTrip(bytes, module).parsed.game;
function resolver(model = game) {
  const evaluation = gameProfileRegistry.evaluate({ profileId: "native", game: model, module, metadata: module.metadata });
  return createPartyResolver(createResolverContext({ game: model, module, metadata: module.metadata, profileEvaluation: evaluation }));
}

test("party resolver distinguishes present and absent rows and keeps saved stacks separate from module troops", () => {
  const r = resolver();
  const present = r.listParties();
  const absent = r.listParties({ present: false });
  assert.equal(present.value.length, 453);
  assert.equal(absent.value.length, 27);
  const main = r.getMainParty();
  assert.equal(main.status, "CONDITIONAL");
  assert.equal(main.value.reference.symbol, "p_main_party");
  assert.equal(main.value.presence.value, "present");
  assert.ok(main.value.stacks.every((stack) => stack.troop.status === "CONDITIONAL"));
  assert.ok(main.value.stacks.every((stack) => Number.isSafeInteger(stack.total.value)));
  assert.match(main.value.limitations.join(" "), /not compiled troop definitions/i);
});

test("party stack counts, wounded shape, prisoner bit and raw behavior remain explicit", () => {
  const model = structuredClone(game);
  const party = model.parties.items.findIndex((entry) => entry.present && entry.stacks?.length > 0);
  model.parties.items[party].stacks[0].num_troops = 1;
  model.parties.items[party].stacks[0].num_wounded_troops = 2;
  model.parties.items[party].stacks[0].flags = 1;
  const result = resolver(model).getParty(party);
  const stack = result.value.stacks[0];
  assert.equal(stack.countsCheck.status, "UNKNOWN");
  assert.match(stack.countsCheck.reason, /wounded exceeds total/);
  assert.equal(stack.prisoner.value, true);
  assert.equal(result.value.stackSummary.prisonerRows, 1);
  assert.equal(result.value.behavior.interpretation.includes("no AI behavior is inferred"), true);
});

test("party resolver disables Native interpretation for MISMATCH and does not extend absent records", () => {
  const model = structuredClone(game);
  const evaluation = gameProfileRegistry.evaluate({ profileId: "native", game: model, module, metadata: module.metadata });
  const mismatched = { ...evaluation, compatibility: { ...evaluation.compatibility, state: "MISMATCH" } };
  const blocked = createPartyResolver(createResolverContext({ game: model, module, metadata: module.metadata, profileEvaluation: mismatched }));
  assert.equal(blocked.getMainParty().status, "UNAVAILABLE");
  const absentIndex = model.parties.items.findIndex((entry) => entry.present === false);
  assert.equal(resolver(model).getParty(absentIndex).status, "UNAVAILABLE");
  assert.equal(model.parties.items[absentIndex].present, false);
});
