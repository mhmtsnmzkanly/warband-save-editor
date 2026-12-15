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
