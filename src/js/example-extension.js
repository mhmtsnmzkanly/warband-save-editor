export function createExampleExtension() {
  return {
    id: "troop-summary",
    title: "Troop Summary",
    version: "1.0.0",
    activate(api) {
      api.registerCategory({ id: "troop-analysis", title: "Troop Analysis", icon: "✦", path: "troops", entityType: "troops" });
      api.registerPanel({
        id: "troop-summary-panel",
        title: "Troop Summary",
        render(container, panelApi) {
          const detail = document.createElement("p");
          const count = panelApi.game.getEntities("troops").length;
          detail.textContent = count ? `${count.toLocaleString()} troop records are available for analysis.` : "Load and verify a save to inspect troop records.";
          container.append(detail);
        },
      });
      api.registerTool({
        id: "summarize-troops",
        title: "Summarize Troops",
        execute() {
          const troops = api.game.getEntities("troops");
          const levelTotal = troops.reduce((sum, troop) => sum + (Number.isFinite(troop.level) ? troop.level : 0), 0);
          return {
            troopRecords: troops.length,
            namedRecords: troops.filter((troop) => troop.renamed?.value).length,
            averageLevel: troops.length ? Number((levelTotal / troops.length).toFixed(2)) : 0,
          };
        },
      });
      api.registerExporter({
        id: "troop-summary-json",
        title: "Export Troop Summary (JSON)",
        fileExtension: "json",
        mimeType: "application/json",
        export(game, module) {
          const definitions = module?.entities?.troops ?? [];
          return JSON.stringify(game.troops.map((troop, index) => ({
            index,
            id: definitions[index]?.id ?? `troop_${index}`,
            name: troop.name?.value ?? definitions[index]?.name ?? `Troop ${index}`,
            level: troop.level,
          })), null, 2);
        },
      });
    },
  };
}
