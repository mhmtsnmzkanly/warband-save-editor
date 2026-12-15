import { planRoster, soldierCatalog } from "./roster.js";

export function openRosterDialog({ editor, module, evaluation, promote, browse, t, current, applied }) {
  if (!editor || !module) return;
  const dialog = document.querySelector("#roster-dialog");
  const form = dialog.querySelector("form");
  const { source, search, faction, level, target, amount } = form.elements;
  const submit = form.querySelector('[type="submit"]');
  const output = form.querySelector("output");
  const revision = editor.revision;
  const catalog = soldierCatalog(module);
  const members = (editor.game.parties.items[0]?.stacks ?? []).filter(s => !s.flags);
  const candidates = catalog.filter(t => t.upgrades.length && members.some(s => s.troop_id === t.index));
  form.reset();
  submit.hidden = browse;
  amount.parentElement.hidden = browse;
  form.querySelector(".muted").hidden = browse;
  form.querySelector("h2").textContent = t(browse ? "browse" : promote ? "promote" : "add");
  source.parentElement.hidden = !promote;
  source.replaceChildren(...candidates.map(row => new Option(row.name, row.index)));
  function preview() {
    submit.disabled = true;
    try {
      if (!current() || editor.revision !== revision) throw Error("stale");
      if (promote && !source.value) throw Error("source");
      if (!target.value) throw Error("empty");
      if (browse) throw Error("profile");
      const n = Number(amount.value);
      const result = planRoster(editor.game, module, evaluation, {
        amount: n, source: promote ? Number(source.value) : null, target: Number(target.value),
      });
      const from = promote ? source.selectedOptions[0].text + " " + (result.remaining + n) + " → " + result.remaining + " · " : "";
      output.textContent = from + target.selectedOptions[0].text + " " + result.previous + " → " + (result.previous + n)
        + " · " + t("total") + " " + (result.total + (promote ? 0 : n)) + "/" + result.limit;
      submit.disabled = false;
      return result;
    } catch (error) { output.textContent = t(error.message); }
  }
  const previous = form.querySelector("[data-prev]");
  const next = form.querySelector("[data-next]");
  const pageSize = 80;
  let choices, matches, offset;
  function render() {
    target.replaceChildren(...matches.slice(offset, offset + pageSize).map(row => new Option(row.name + " · " + row.id, row.index)));
    target.selectedIndex = matches.length ? 0 : -1;
    previous.disabled = offset === 0;
    next.disabled = offset + pageSize >= matches.length;
    form.querySelector("small").textContent = `${matches.length ? offset + 1 : 0}–${offset + target.options.length} / ${matches.length}`;
    preview();
  }
  previous.onclick = () => { offset -= pageSize; render(); };
  next.onclick = () => { offset += pageSize; render(); };
  function filter() {
    const query = search.value.trim().toLowerCase();
    matches = choices.filter(row => (!faction.value || String(row.faction) === faction.value)
      && (!level.value || String(row.level) === level.value)
      && (row.name + " " + row.id).toLowerCase().includes(query));
    offset = 0;
    render();
  }
  function branches() {
    const upgrades = candidates.find(row => row.index === Number(source.value))?.upgrades;
    choices = promote ? catalog.filter(row => upgrades?.includes(row.index)) : catalog;
    search.value = "";
    const distinct = key => [...new Set(choices.map(row => row[key]).filter(Number.isInteger))].sort((a,b) => a-b);
    faction.replaceChildren(new Option(t("all"), ""), ...distinct("faction").map(i => new Option(module.entities.factions[i]?.name ?? i, i)));
    level.replaceChildren(new Option(t("all"), ""), ...distinct("level").map(i => new Option(String(i), i)));
    filter();
  }
  source.onchange = branches;
  search.oninput = faction.onchange = level.onchange = filter;
  target.onchange = amount.oninput = preview;
  form.querySelector("[data-close]").onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const result = preview();
    if (!result) return;
    try { editor.applyPlayerRoster(result.stacks, result.supplements); }
    catch { output.textContent = t("layout"); return; }
    dialog.close();
    applied();
  };
  dialog.onclose = () => {
    source.onchange = search.oninput = faction.onchange = level.onchange = target.onchange = amount.oninput = form.onsubmit = null;
    previous.onclick = next.onclick = null;
    dialog.onclose = null;
  };
  branches();
  dialog.showModal();
  (promote ? source : search).focus();
}
