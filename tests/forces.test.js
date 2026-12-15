import test from "node:test";
import assert from "node:assert/strict";
import { nobleForces, partyStrength } from "../src/js/game/resolvers/forces.js";

test("party strength includes wounded once and excludes prisoners", () => {
  const stack = { troop_id: 0, num_troops: 8, num_wounded_troops: 3, flags: 0 };
  const party = { present: true, stacks: [stack, { ...stack, flags: 1 }] };
  const troops = [{ name: "A_B" }];
  assert.deepEqual(partyStrength(party, troops), { total: 8, wounded: 3, rows: [{ name: "A B", count: 8, wounded: 3 }] });
  assert.equal(partyStrength({present:false},troops), null);
  stack.num_wounded_troops = 9;
  assert.equal(partyStrength(party,troops), null);
});

test("field party must contain its lord and cannot also be a garrison", () => {
  const lord = { reference: {index: 1}, ledParty: {value: {index: 2}} };
  const fief = { ownerIndex: 1, index: 3, strength: {total: 44} };
  const game = {parties:{items:[null,null,{present:true, stacks:[{troop_id:1,num_troops:1,num_wounded_troops:0,flags:0}]}]}};
  const result = () => nobleForces(lord,[fief,fief],game,[{}, {name:"Lord"}]);
  assert.equal(result().strength.total,1);
  assert.equal(result().garrisons,44);
  fief.index = 2;
  assert.equal(result().field,null);
  fief.strength = null;
  assert.equal(result().garrisons,null);
});

import { transferReview } from "../src/js/game/actions/transfer-review.js";
test("transfer review separates unassigned, unresolved and unchanged owners without touching villages", () => {
  const castle = { index: 5, ownerIndex: null, unassigned: true };
  const village = Object.freeze({ name: "Village", kind: "village", boundCenterIndex: 5, ownerIndex: 30 });
  const review = () => transferReview(castle, { index: 0 }, [village]);
  assert.deepEqual(review(), { villages: ["Village"], reason: "blocked" });
  castle.unassigned = false;
  assert.equal(review().reason, "unknown");
  castle.ownerIndex = 0;
  assert.equal(review().reason, "same");
});

import { savedPartyIndex } from "../src/js/game/resolvers/characters.js";
test("resolve a field party by unique active ID, independently of storage order", () => {
  const rows = [{ present: false, id: 1 }, { present: true, id: 2 }, { present: true, id: 1 }];
  assert.equal(savedPartyIndex(rows, 1), 2);
  assert.equal(savedPartyIndex(rows, 0), -1);
  rows[0].present = true;
  assert.equal(savedPartyIndex(rows, 1), -1);
});
