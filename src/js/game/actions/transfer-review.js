// Preview only. The Native grant and faction-change scripts have different effects.
export function transferReview(center, target, territories) {
  const linked = territories.filter(row => row.kind === "village" && row.boundCenterIndex === center.index);
  return {
    villages: linked.map(row => row.name),
    reason: !target ? "choose" : target.index === center.ownerIndex ? "same"
      : center.ownerIndex === null && !center.unassigned ? "unknown" : "blocked",
  };
}

export function openTransferReview({ center, nobles, territories, playerName, t }) {
  if (!center) return;
  const dialog = document.querySelector("#transfer-review");
  const search = dialog.querySelector("input");
  const select = dialog.querySelector("select");
  const candidates = [{ index: 0, name: playerName + " · " + t("player") },
    ...nobles.filter(row => row.index > 0 && row.roles.some(role => ["ruler", "lord-vassal"].includes(role)))];
  const output = dialog.querySelector("output");
  function preview() {
    const target = candidates.find(row => String(row.index) === select.value);
    const result = transferReview(center, target, territories);
    output.textContent = center.ownerName + " → " + (target?.name ?? "…");
    dialog.querySelector("p").textContent = t("linked") + " · " + (result.villages.join(", ") || "—");
    dialog.querySelector("small").textContent = t(result.reason);
  }
  function filter() {
    const query = search.value.trim().toLowerCase();
    const matching = candidates.filter(row => row.name.toLowerCase().includes(query));
    select.replaceChildren(...matching.map(row => new Option(row.name, row.index)));
    select.selectedIndex = matching.length ? 0 : -1;
    preview();
  }
  dialog.querySelector("h2").textContent = t("title") + " · " + center.name;
  search.value = "";
  search.oninput = filter;
  select.onchange = preview;
  dialog.onclose = () => { search.oninput = select.onchange = dialog.onclose = null; };
  filter();
  dialog.showModal();
  search.focus();
}
