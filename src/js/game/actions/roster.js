import { allowsIndependentFields } from "../profiles/capabilities.js";

const hero = troop => (BigInt(troop.flags) & 16n) !== 0n;
const technical = /_(mercenaries_end|messenger|deserter|prison_guard|castle_guard|kidnapped_girl)$/;

export function soldierCatalog(module) {
  const troops = module.entities.troops;
  const start = troops.findIndex(t => t.id === "trp_farmer");
  const end = troops.findIndex(t => t.id === "trp_town_walker_1");
  const rows = troops.filter(t => t.index > 0 && !hero(t) && !technical.test(t.id)
    && (start < 0 || end <= start || (t.index >= start && t.index < end)));
  const ids = new Set(rows.map(t => t.index));
  return rows.map(t => ({
    index: t.index, id: t.id, name: t.name, faction: t.staticFactionIndex,
    level: Number(t.rawPayloadRows?.[1]?.trim().split(/\s+/)[4]),
    upgrades: [...new Set((t.rawHeaderFields ?? []).slice(8, 10).map(Number)
      .filter(i => i !== t.index && ids.has(i)))],
  }));
}

// Native 1.171 game_get_party_companion_limit. Prisoners use a separate limit.
export function rosterLimit(player, slot) {
  const fields = [player.skills.leadership, player.attributes.charisma, player.slots[slot]].map(Number);
  if (!fields.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 2147483647)) throw Error("capacity");
  return 30 + 5 * fields[0] + fields[1] + Math.trunc(fields[2] / 25);
}

export function planRoster(game, module, evaluation, { target, source = null, amount }) {
  const { profile, compatibility } = evaluation ?? {};
  if (profile?.id !== "native" || !allowsIndependentFields(compatibility)
    || !["table:troops", "table:parties"].every(key => compatibility.matchedDependencies.includes(key))
    || !evaluation.capabilities.get("player.renown")?.enabled
    || module.entities.parties[0]?.id !== "p_main_party" || module.entities.troops[0]?.id !== "trp_player"
    || !game.parties.items[0]?.present) throw Error("profile");
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 2147483647) throw Error("amount");
  const catalog = soldierCatalog(module);
  if (!catalog.some(t => t.index === target)) throw Error("target");
  const stacks = structuredClone(game.parties.items[0].stacks);
  const supplements = structuredClone(game.player_party_troop_stacks);
  const members = stacks.filter(s => s.flags === 0);
  const ordinary = s => !hero(module.entities.troops[s.troop_id]);
  if (members[0]?.troop_id !== 0 || members[0].num_troops !== 1
    || stacks.some((s, i) => s.flags !== Number(i >= members.length) || !module.entities.troops[s.troop_id]
      || s.num_troops < 1 || s.num_wounded_troops < 0 || s.num_wounded_troops > s.num_troops)
    || new Set(members.map(s => s.troop_id)).size !== members.length
    || stacks.filter(ordinary).length !== supplements.length || supplements.length > 32) throw Error("layout");
  const limit = rosterLimit(game.troops[0], profile.slots.troop.renown.value);
  const total = members.reduce((sum, s) => sum + s.num_troops, 0);
  const destination = members.find(s => s.troop_id === target);
  const previous = destination?.num_troops ?? 0;
  const auxIndex = row => stacks.filter(ordinary).indexOf(row);
  function checkExperience(row) {
    const aux = supplements[auxIndex(row)];
    if (aux?.experience?.value !== 0 || aux.num_upgradeable !== 0) throw Error("experience");
  }
  if (destination) checkExperience(destination);
  let remaining = null;
  if (source === null) {
    if (total + amount > limit) throw Error("capacity");
  } else {
    const row = members.find(s => s.troop_id === source);
    if (!row || !catalog.find(t => t.index === source)?.upgrades.includes(target)) throw Error("branch");
    if (row.num_troops - row.num_wounded_troops < amount) throw Error("healthy");
    checkExperience(row);
    remaining = row.num_troops -= amount;
    if (!remaining) {
      supplements.splice(auxIndex(row), 1);
      stacks.splice(stacks.indexOf(row), 1);
    }
  }
  if (previous + amount > 2147483647) throw Error("amount");
  if (destination) destination.num_troops += amount;
  else {
    if (supplements.length >= 32) throw Error("layout");
    const row = { troop_id: target, num_troops: amount, num_wounded_troops: 0, flags: 0 };
    stacks.splice(stacks.filter(s => !s.flags).length, 0, row);
    // Explicit editor default, no attempt to simulate the engine's random faces.
    supplements.splice(auxIndex(row), 0, { experience: { value: 0, bits: 0 }, num_upgradeable: 0, troop_dnas: Array(32).fill(0) });
  }
  return { stacks, supplements, limit, total, previous, remaining };
}
