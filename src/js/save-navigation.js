// Only move the history cursor back on cancellation. Replacing the destination
// would destroy the user's previous or next entry.
export function createSaveHistory(browser, onVisit) {
  const { history, location } = browser;
  let position = history.state?.savePosition ?? 0;
  let restoring = false;
  let visit = 0;
  history.replaceState({ ...history.state, savePosition: position }, "", location.href);
  browser.addEventListener("popstate", async event => {
    const target = event.state?.savePosition ?? 0;
    if (restoring && target === position) {
      restoring = false;
      return;
    }
    const request = ++visit;
    const accepted = await onVisit(new URL(location.href).searchParams);
    if (request !== visit) return;
    if (accepted) position = target;
    else if (position !== target) {
      restoring = true;
      history.go(position - target);
    }
  });
  return (id, version = "original", replace = false) => {
    const url = new URL(location.href);
    if (id) url.searchParams.set("save", id);
    else url.searchParams.delete("save");
    if (version === "modified") url.searchParams.set("version", version);
    else url.searchParams.delete("version");
    const next = replace ? position : position + 1;
    history[replace ? "replaceState" : "pushState"]({ savePosition: next, save: id, version }, "", url);
    ++visit;
    position = next;
  };
}

export function createSwitchGuard(dialog, saveCopy) {
  let pending = false;
  return async session => {
    if (pending) return false;
    if (!session?.isDirty) return true;
    pending = true;
    try {
      const choice = await new Promise(resolve => {
        const finish = event => {
          event.preventDefault();
          dialog.removeEventListener("submit", finish);
          dialog.removeEventListener("cancel", finish);
          dialog.close();
          resolve(event.submitter?.value ?? "cancel");
        };
        dialog.addEventListener("submit", finish);
        dialog.addEventListener("cancel", finish);
        dialog.showModal();
      });
      if (choice === "save") return await saveCopy();
      return choice === "discard";
    } finally { pending = false; }
  };
}
