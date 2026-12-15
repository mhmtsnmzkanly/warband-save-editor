import { getModuleFiles, listModules, storeModule } from "./library.js";

export function moduleLabel(entry) {
  return [entry.name, entry.id.slice(0, 12), entry.hasMetadata && "WMMX"].filter(Boolean).join(" · ");
}

export function createModulePicker({ t, begin, current, selectFiles, report, error }) {
  const select = document.querySelector("#stored-module");
  const save = document.querySelector("#store-module");
  const hint = document.querySelector("#module-choice-info");
  let entries = [];
  let staged = null;
  let refreshNumber = 0;

  function render(value) {
    select.replaceChildren(new Option(t("library.none"), ""));
    for (const entry of entries) {
      const recent = entry === entries[0] && entry.lastUsed ? t("library.recent") + " · " : "";
      select.add(new Option(recent + moduleLabel(entry), entry.id));
    }
    if (staged) select.add(new Option(t("library.new") + " · " + staged.name, "new"));
    select.value = value;
    if (select.selectedIndex < 0) select.value = "";
    hint.textContent = entries.length ? t("library.hint") : "";
    save.disabled = !staged;
  }

  async function refresh() {
    const number = ++refreshNumber;
    const rows = await listModules();
    if (number !== refreshNumber) return;
    entries = rows;
    render(select.value);
  }

  function stage(name, files) {
    staged = { name, files };
    render("new");
  }

  function reset() {
    staged = null;
    selectFiles(null, null);
    render("");
  }

  select.addEventListener("change", async () => {
    const generation = begin();
    const entry = entries.find(row => row.id === select.value);
    if (!entry) return reset();
    select.disabled = true;
    try {
      const files = await getModuleFiles(entry.id);
      if (!current(generation)) return;
      staged = null;
      selectFiles(entry.name, files);
      render(entry.id);
    } catch (reason) {
      if (current(generation)) { reset(); error(reason); }
    } finally { select.disabled = false; }
  });

  save.addEventListener("click", async () => {
    if (!staged) return;
    const upload = staged;
    save.disabled = true;
    try {
      const id = await storeModule(upload.name, upload.files);
      await refresh();
      if (staged !== upload) return;
      staged = null;
      render(id);
      report(t("library.stored"));
    } catch (reason) { error(reason); }
    finally { save.disabled = !staged; }
  });

  return { stage, reset, refresh };
}
