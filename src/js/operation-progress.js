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
        const key = "progress." + section;
        const name = section ? (t(key) === key ? section.replaceAll("_", " ") : t(key)) : "";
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
