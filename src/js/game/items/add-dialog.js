import { createItemCatalog } from "./catalog.js";
import { availableBagSlots, itemRecordDefaults } from "./addition.js";

export function createAddItemDialog({ t, preview }) {
  const dialog = document.querySelector("#add-item-dialog");
  const form = dialog.querySelector("form");
  const { search, category, modifier, count, slot } = form.elements;
  const item = form.elements.namedItem("item");
  const note = dialog.querySelector("output");
  const submit = dialog.querySelector('[type="submit"]');
  const previous = dialog.querySelector("[data-prev]");
  const next = dialog.querySelector("[data-next]");
  const pageSize = 80;
  const verified = form.elements.verified;
  let examples, catalog, free, blocked, offset, matches;

  const categoryLabel = id => t("add.category." + id);

  function check() {
    const definition = item.value ? catalog.getByIndex(Number(item.value)) : null;
    const defaults = definition && itemRecordDefaults(definition, Number(modifier.value));
    const needed = Number(count.value) - free.length;
    const problem = !definition ? t("add.empty") : blocked || (examples && !examples.has(definition.index) && t("add.unobserved")) || (defaults.error && t("add." + defaults.error))
      || (!count.validity.valid && t("add.count")) || (needed > 0 && t("add.space", { needed }));
    submit.disabled = Boolean(problem);
    note.textContent = problem || t("add.summary", { name: definition.displayName, count: count.value, slot: slot.value });
  }

  function selectItem() {
    const definition = item.value && catalog.getByIndex(Number(item.value));
    modifier.replaceChildren();
    for (const option of definition?.modifiers ?? []) {
      const row = new Option(t("add." + option.name), option.value);
      row.disabled = (examples && option.value !== 0) || Boolean(itemRecordDefaults(definition, option.value).error);
      modifier.add(row);
    }
    modifier.value = "0";
    dialog.querySelector("code").textContent = definition ? definition.id + " · " + categoryLabel(definition.category.id) : "";
    check();
  }

  function render() {
    item.replaceChildren();
    for (const definition of matches.slice(offset, offset + pageSize)) {
      const special = ["special", "placeholder"].includes(itemRecordDefaults(definition, 0).error);
      const label = [definition.index, definition.displayName, definition.id, categoryLabel(definition.category.id), special && t("add.technical")];
      item.add(new Option(label.filter(value => value !== false).join(" · "), definition.index));
    }
    if (item.options.length) item.selectedIndex = 0;
    previous.disabled = offset === 0;
    next.disabled = offset + pageSize >= matches.length;
    dialog.querySelector("[data-range]").textContent = `${matches.length ? offset + 1 : 0}–${offset + item.options.length} / ${matches.length}`;
    selectItem();
  }
  function filter() {
    matches = catalog.search({ query: search.value, category: category.value, sort: "index", includeSystem: true });
    if (examples && verified.checked) matches = matches.filter(row => examples.has(row.index));
    offset = 0;
    render();
  }

  previous.onclick = () => { offset = Math.max(0, offset - pageSize); render(); };
  next.onclick = () => { offset += pageSize; render(); };
  verified.onchange = search.oninput = category.onchange = filter;
  item.onchange = selectItem;
  count.oninput = slot.onchange = modifier.onchange = check;
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    check();
    if (submit.disabled) return;
    const failure = preview({ itemIndex: Number(item.value), count: Number(count.value), slot: Number(slot.value), modifier: Number(modifier.value) }, Boolean(examples));
    if (failure) { note.textContent = failure; return; }
    dialog.close();
    requestAnimationFrame(() => {
      const panel = document.querySelector(".inventory-action-preview");
      panel.scrollIntoView({ block: "center" });
      panel.querySelector("button").focus({ preventScroll: true });
    });
  };
  dialog.addEventListener("close", () => { examples = catalog = matches = null; });
  return ({ module, troop, enabled, selected, observed }) => {
    examples = observed;
    verified.checked = false;
    dialog.querySelector("[data-observed]").hidden = !examples;
    catalog = createItemCatalog(module, { categoryLabel });
    if (!catalog.available) return;
    blocked = enabled ? "" : t("add.blocked");
    free = availableBagSlots(troop);
    slot.replaceChildren(...free.map(index => new Option(String(index), index)));
    category.replaceChildren(new Option(t("add.all"), "all"));
    const categories = new Map(catalog.items.map(row => [row.category.id, categoryLabel(row.category.id)]));
    for (const [id, title] of categories) category.add(new Option(title, id));
    search.value = selected?.id ?? "";
    count.value = "1";
    filter();
    dialog.showModal();
    search.focus();
    search.select();
  };
}
