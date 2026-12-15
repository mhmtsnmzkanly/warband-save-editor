// Each operation owns its updates. A delayed completion cannot hide a newer task.
export function createOperationProgress(panel, t) {
  const label = panel.querySelector("output");
  const cancel = panel.querySelector("button");
  let active;
  cancel.addEventListener("click", () => active?.cancel());
  return (phase, onCancel) => {
    const job = {
      update({ phase, section, done, total }) {
        if (active !== job) return;
        const title = t("progress." + phase);
        const table = phase === "module" ? section?.replace(/\.txt$/, "").replace(/^item_kinds1$/, "item_kinds") : section;
        const key = "progress." + table;
        const translated = table ? t(key) : "";
        const name = translated === key ? section : translated;
        label.textContent = [title, name, Number.isFinite(done) ? (total == null ? done : `${done} / ${total}`) : ""].filter(Boolean).join(" · ");
      },
      cancel() {
        if (active !== job || !onCancel) return;
        job.finish();
        onCancel();
      },
      finish() {
        if (active !== job) return;
        active = null;
        panel.hidden = true;
      },
    };
    active = job;
    cancel.hidden = !onCancel;
    panel.hidden = false;
    job.update({ phase });
    return job;
  };
}
