import test from "node:test";
import assert from "node:assert/strict";
import { compiledRows, inspectModuleSources } from "../src/js/module-dictionary.js";

test("a claimed module hash and user labels cannot supersede compiled row identities", () => {
  const fingerprint = "a".repeat(64);
  const module = { fingerprint, entities: { troops: [{ id: "trp_player", index: 0 }] } };
  const dictionary = { module: { fingerprint }, entities: structuredClone(module.entities), overrides: [{ targetKey: "identity", label: "player" }] };
  const inspect = () => inspectModuleSources({ module, dictionary, imported: true });
  assert.equal(inspect().identity, "matched");
  dictionary.entities.troops[0].id = "trp_other";
  assert.equal(inspect().identity, "mismatch");
  assert.equal(inspect().conflicts[0].kind, "entity-order");
  assert.equal(compiledRows(module, "troops")[0].id, "trp_player");
  dictionary.module.fingerprint = "b".repeat(64);
  assert.equal(inspect().conflicts[0].kind, "fingerprint");
  assert.equal(inspectModuleSources({ dictionary, imported: true }).identity, "unverified");
});
