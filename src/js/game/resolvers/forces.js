// Keep wounded inside the headcount. Prisoners never contribute to strength.
export function partyStrength(party, troops) {
  if (!party?.present || !Array.isArray(party.stacks)) return null;
  const rows = [];
  let total = 0, wounded = 0;
  for (const stack of party.stacks) {
    if (stack.flags === 1) continue;
    const { num_troops: count, num_wounded_troops: injured, troop_id: index } = stack;
    if (stack.flags !== 0 || !Number.isSafeInteger(count) || count < 0 ||
      !Number.isSafeInteger(injured) || injured < 0 || injured > count || !troops[index]) return null;
    rows.push({ name: troops[index].name.replaceAll("_", " "), count, wounded: injured });
    total += count;
    wounded += injured;
  }
  return { total, wounded, rows };
}

export function nobleForces(character, territories, game, troops) {
  const led = character.ledParty?.value?.index;
  const field = Number.isSafeInteger(led) && led > 0 && !territories.some(t => t.index === led)
    && game.parties.items[led]?.stacks?.some(s => s.troop_id === character.reference.index && s.flags === 0)
    ? led : null;
  const owned = new Map(territories.filter(t => t.ownerIndex === character.reference.index).map(t => [t.index, t]));
  const garrisons = [...owned.values()].map(t => t.strength);
  return {
    field,
    strength: field === null ? null : partyStrength(game.parties.items[field], troops),
    garrisons: garrisons.every(Boolean) ? garrisons.reduce((sum, g) => sum + g.total, 0) : null,
  };
}
