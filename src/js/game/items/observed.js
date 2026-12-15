import { sha256Hex } from "../profiles/compatibility.js";
import { itemRecordDefaults } from "./addition.js";

// Diplomacy_4.litdum 1.7 (Big Diff fixture). Pin only the tables used here.
// Neither the folder name, supplied WMMX nor user labels establish identity.
const signatures = {
  troops: "8ce022e4f49dbaef43cb7ac09c55c24b166be35d35bf0bf8f61e046891dd7a96",
  parties: "b50bbc816baafa45d614ef3d6d536cc85bd6b92311a783957827242c859a5954",
  items: "a49c8924930f90e452a1e62f1e79e253b65787bd3542d86d2c753ee0c2a7352d",
};
const digest = (table, fields) => sha256Hex(JSON.stringify(table.map(fields)));
const merchandise = 0x10000n;

export function observedBagEvidence(game, module, dirty = []) {
  const { troops, parties, item_kinds: items } = module?.entities ?? {};
  const party = game?.parties?.items?.[0], player = game?.troops?.[0];
  const leader = party?.stacks?.[0], bag = player?.inventory?.inventory_items;
  if (game?.header?.game_version !== 1174 || game.header.module_version !== 0
    || troops?.length !== 1079 || items?.length !== 1035 || parties?.length !== 251
    || game.troops.length !== troops.length || game.item_kinds?.length !== items.length
    || Number(module.settings?.dont_load_regular_troop_inventories) !== 1
    || !party?.present || party.id !== 0 || leader?.troop_id !== 0 || leader.num_troops !== 1 || leader.flags !== 0
    || !game.header.player_name?.value || party.name?.value !== game.header.player_name.value
    || player?.level !== game.header.player_level || bag?.length !== 96
    || bag.some(row => !Number.isInteger(row.item_kind_id) || row.item_kind_id < -1 || row.item_kind_id >= items.length)
    || !items.every((row, index) => row.index === index)
    || digest(items, row => [row.id, String(row.flags), String(row.allowedModifierMask), row.hitPoints]) !== signatures.items
    || digest(troops, row => [row.id, String(row.flags)]) !== signatures.troops
    || digest(parties, row => row.id) !== signatures.parties) return null;

  const changed = new Set(dirty.map(path => path.split(".").slice(0,5).join(".")));
  const observed = new Map();
  const conflicts = new Set();
  for (let i = 1; i < game.troops.length; i++) {
    const slots = game.troops[i].inventory?.inventory_items;
    if (!Array.isArray(slots)) continue;
    for (let j = 0; j < slots.length; j++) {
      const row = slots[j], id = row.item_kind_id;
      if (id <= 0 || !items[id] || row.modifier !== 0 || !(items[id].flags & merchandise)
        || changed.has(`troops.${i}.inventory.inventory_items.${j}`)) continue;
      const defaults = itemRecordDefaults(items[id], 0);
      if (defaults.error) continue;
      if (row._1 !== 0 || row.hit_points !== defaults.hit_points) conflicts.add(id);
      else if (!observed.has(id)) observed.set(id, { troop: i, slot: j });
    }
  }
  for (const id of conflicts) observed.delete(id);
  return observed;
}

// Recheck the finished batch so later raw changes cannot invalidate its source.
export function validateObservedCopies(session, module, edits) {
  const copies = edits.filter(edit => edit.guard === "inventory.copyObserved");
  if (!copies.length) return;
  const observed = observedBagEvidence(session.game, module, session.dirtyPaths);
  for (const { path } of copies) {
    const index = Number(path[4]);
    const row = session.game.troops[0].inventory?.inventory_items?.[index];
    if (!/^troops\.0\.inventory\.inventory_items\.\d+\.(item_kind_id|modifier|hit_points)$/.test(path.join("."))
      || index >= 30 || !observed?.has(row?.item_kind_id) || row._1 !== 0 || row.modifier !== 0
      || row.hit_points !== itemRecordDefaults(module.entities.item_kinds[row.item_kind_id], 0).hit_points) {
      throw Error("The saved example or destination changed. Undo conflicting changes and preview the item again.");
    }
  }
}
