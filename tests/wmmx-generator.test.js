import test from "node:test";
import assert from "node:assert/strict";
import { generateWmmxFragments } from "../src/js/wmmx-generator.js";

test("WMMX fragment generator resolves safe integer constants and slot assignments", () => {
  const result = generateWmmxFragments(`
from header_common import *
slot_troop_rank = 0x10
slot_troop_next_rank = slot_troop_rank + 1
ai_bhvr_follow = (2 << 2) | 1
`);
  assert.deepEqual(result.fragments.map(({ name, value }) => [name, value]), [
    ["slot_troop_rank", 16n], ["slot_troop_next_rank", 17n], ["ai_bhvr_follow", 9n],
  ]);
  assert.match(result.fragments[0].xml, /<slot index="16" name="troop_rank" \/>/);
  assert.match(result.fragments[2].xml, /<option name="ai_bhvr_follow" value="9" \/>/);
  assert.equal(result.diagnostics.length, 1, "unresolved imports are reported instead of silently producing incomplete metadata");
  assert.match(result.diagnostics[0].message, /Unsupported Python statement/);
});

test("generator reports unsupported Python expressions and never evaluates source", () => {
  const result = generateWmmxFragments(`
import os
safe_number = 2
unsafe_value = __import__("os").getcwd()
later = unsafe_value + 1
`);
  assert.deepEqual(result.fragments.map(({ name }) => name), ["safe_number"]);
  assert.equal(result.diagnostics.length, 3);
  assert.match(result.diagnostics[0].message, /Unsupported Python statement/);
  assert.match(result.diagnostics[1].message, /Unsupported token|Expected an integer/);
  assert.match(result.diagnostics[2].message, /Unknown constant/);
});

test("generator reports indented statements instead of silently dropping their assignments", () => {
  const result = generateWmmxFragments("if enabled:\n    slot_hidden = 7\nslot_visible = 8");
  assert.deepEqual(result.fragments.map(({ name, value }) => [name, value]), [["slot_visible", 8n]]);
  assert.equal(result.diagnostics.length, 2);
  assert.match(result.diagnostics[0].message, /Unsupported Python statement/);
  assert.equal(result.diagnostics[1].line, 2);
  assert.match(result.diagnostics[1].message, /Unsupported indented Python statement/);
});

test("generator applies Python floor division and modulo sign rules", () => {
  const { fragments } = generateWmmxFragments("negative_quotient = -7 // 3\nnegative_remainder = -7 % 3");
  assert.deepEqual(fragments.map(({ value }) => value), [-3n, 2n]);
});
