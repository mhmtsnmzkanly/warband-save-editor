import { changeModuleBindings, getModuleFiles, listModules, listSaveRecords, storeModule } from "./library.js";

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
    document.querySelector("#manage-modules").hidden = !rows.length;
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

export function createBindingDialog({ t, updated, error }) {
  const dialog = document.querySelector("#module-dialog");
  const source = dialog.querySelector("#module-source");
  const target = dialog.querySelector("#module-target");
  const linked = dialog.querySelector("#module-linked");
  const note = dialog.querySelector("#module-note");
  const confirm = dialog.querySelector("#module-confirm");
  const cancel = dialog.querySelector("#module-cancel");
  let versions, records, selected, affected;
  function render() {
    const id = source.value;
    affected = selected ? [selected] : records.filter(record => record.moduleId === id);
    linked.replaceChildren();
    for (const row of affected) {
      const li = document.createElement("li");
      li.textContent = [row.fileName, row.playerName, row.saveName].filter(Boolean).join(" · ");
      linked.append(li);
    }
    note.textContent = affected.length ? "" : t("library.empty");
    target.replaceChildren(new Option(t("library.choose"), ""));
    if (id) target.add(new Option(t("library.none"), "none"));
    for (const entry of versions) if (entry.id !== id) target.add(new Option(moduleLabel(entry), entry.id));
    target.disabled = !affected.length;
    target.hidden = !affected.length;
    dialog.querySelector('label[for="module-target"]').hidden = !affected.length;
    confirm.disabled = Boolean(affected.length);
  }
  source.addEventListener("change", render);
  target.addEventListener("change", () => { confirm.disabled = !target.value; });
  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => { if (cancel.disabled) event.preventDefault(); });
  dialog.querySelector("form").addEventListener("submit", async event => {
    event.preventDefault();
    if (confirm.disabled) return;
    const options = {
      previousId: source.value || null,
      targetId: !affected.length || target.value === "none" ? null : target.value,
      saveIds: affected.map(row => row.id),
      remove: !selected,
    };
    cancel.disabled = confirm.disabled = source.disabled = target.disabled = true;
    try {
      await changeModuleBindings(options);
      dialog.close();
      await updated();
    } catch (reason) {
      if (!dialog.open) error(reason);
      else note.textContent = t("library.retry") + " " + reason.message;
    } finally {
      cancel.disabled = confirm.disabled = false;
      source.disabled = Boolean(selected);
      target.disabled = !affected.length;
    }
  });
  return async (record = null) => {
    try {
      versions = await listModules();
      records = await listSaveRecords();
      selected = record;
      const action = t(record ? "library.change" : "library.remove");
      dialog.querySelector("h2").textContent = confirm.textContent = action;
      confirm.classList.toggle("danger-button", !record);
      source.replaceChildren();
      for (const entry of versions) source.add(new Option(moduleLabel(entry), entry.id));
      if (record) {
        if (!versions.some(row => row.id === record.moduleId)) {
          source.add(new Option(t(record.moduleId ? "library.missing" : "library.none"), record.moduleId ?? ""));
        }
        source.value = record.moduleId ?? "";
      }
      source.disabled = Boolean(record);
      render();
      dialog.showModal();
    } catch (reason) { error(reason); }
  };
}
