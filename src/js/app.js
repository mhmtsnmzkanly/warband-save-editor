import { openTransferReview } from "./game/actions/transfer-review.js";
import { partyStrength, nobleForces } from "./game/resolvers/forces.js";
import { openRosterDialog } from "./game/actions/roster-dialog.js";
import { observedBagEvidence } from "./game/items/observed.js";
import { createAddItemDialog } from "./game/items/add-dialog.js";
import { allowsIndependentFields } from "./game/profiles/capabilities.js";
import { createStore, mount } from "lime-csr-js";
import { parseSaveHeader, validateSaveFileSize } from "./save.js";
import { decodeModuleText, readModuleDirectory, REQUIRED_MODULE_FILES, selectModuleFiles } from "./module.js";
import { parseWmmx } from "./wmmx.js";
import { compareSavesInWorker, exportRawSaveInWorker, exportSaveInWorker, fingerprintModuleInWorker, parseModuleInWorker, processSaveInWorker } from "./save-worker-client.js";
import { createModuleDictionary, inspectModuleSources } from "./module-dictionary.js";
import { createModuleAnalysisCacheKey } from "./module-fingerprint.js";
import { createModuleAnalysisCache } from "./module-analysis-cache.js";
import { createSaveWorkerModuleData } from "./save-worker-module-data.js";
import { MODULE_OPCODE_ANALYSIS_VERSION } from "./module-opcodes.js";
import { createGeneratedModuleDictionary, exportModuleDictionaryToWmmx, importModuleDictionary, MODULE_DICTIONARY_LIMITS, serializeModuleDictionary } from "./module-dictionary-io.js";
import { EditorSession } from "./editor.js";
import { allRecordSchemas, savedGameSchema } from "./records.js";
import { gameEnums } from "./enums.js";
import { ExtensionRegistry } from "./extensions.js";
import { createExampleExtension } from "./example-extension.js";
import { generateWmmxFragments } from "./wmmx-generator.js";
import { createOperationProgress } from "./operation-progress.js";
import { createBindingDialog, createModulePicker } from "./module-library-ui.js";
import { createSaveHistory, createSwitchGuard } from "./save-navigation.js";
import { applyTextDictionary, translate } from "./i18n.js";
import { changeModuleBindings, storeModule, cloneBytes, deleteSaveRecord, getSaveRecord, listSaveRecords, migrateLegacySaves, putSaveRecord, saveModifiedVersion } from "./library.js";
import { gameProfileRegistry } from "./game/profiles/index.js";
import { createResolverContextManager } from "./game/resolvers/context.js";
import { createInventoryResolver } from "./game/resolvers/inventory.js";
import { createPlayerResolver } from "./game/resolvers/player.js";
import { createCharacterResolver } from "./game/resolvers/characters.js";
import { createRelationshipResolver } from "./game/resolvers/relationships.js";
import { createKingdomResolver } from "./game/resolvers/kingdoms.js";
import { findModuleIndex } from "./game/resolvers/references.js";
import { createPartyResolver } from "./game/resolvers/parties.js";
import { createEnterpriseResolver } from "./game/resolvers/enterprises.js";
import { createQuestResolver } from "./game/resolvers/quests.js";
import { createGameActionRegistry } from "./game/actions/registry.js";
import { createActionPlan } from "./game/actions/planner.js";
import { executeActionPlan } from "./game/actions/executor.js";
import { createCompositeActionPlan, executeCompositeActionPlan } from "./game/actions/composite.js";
import { registerPlayerActions } from "./game/actions/player.js";
import { inventoryAccess, registerInventoryActions } from "./game/actions/inventory.js";
import { registerPlayerRelationshipActions, evaluatePlayerRelationWriteEligibility } from "./game/actions/relationships.js";
import { registerCharacterRelationshipActions, evaluateCharacterPairWriteEligibility } from "./game/actions/character-relationships.js";
import { registerFactionSettlementActions, evaluateFactionPairWriteEligibility, evaluateSettlementRelationWriteEligibility } from "./game/actions/faction-settlement.js";
import { registerNobilityKingdomActions, evaluateCharacterEditEligibility } from "./game/actions/nobility-kingdom.js";
import { registerPartyStackActions } from "./game/actions/party-stacks.js";
import { createItemCatalog, ITEM_CATEGORY_OPTIONS } from "./game/items/catalog.js";

const strings = Object.freeze({
  openStatus: translate("status.openSave"),
  headerStatus: translate("status.headerRead"),
  errorStatus: translate("status.readError"),
});
const builtInDefinitions = [
  { id: "overview", title: translate("category.overview"), icon: "◫", path: null }, { id: "game_data", title: translate("category.gameData"), icon: "▦", path: null },
  { id: "global_variables", title: translate("category.globalVariables"), icon: "⌗", path: "global_variables" }, { id: "troops", title: translate("category.troops"), icon: "♙", path: "troops", entityType: "troops" },
  { id: "parties", title: translate("category.parties"), icon: "⚑", path: "parties", entityType: "parties" }, { id: "factions", title: translate("category.factions"), icon: "⚐", path: "factions", entityType: "factions" },
  { id: "item_kinds", title: translate("category.itemKinds"), icon: "◇", path: "item_kinds", entityType: "item_kinds" }, { id: "quests", title: translate("category.quests"), icon: "☷", path: "quests", entityType: "quests" },
  { id: "scenes", title: translate("category.scenes"), icon: "⌂", path: "scenes", entityType: "scenes" }, { id: "party_templates", title: translate("category.partyTemplates"), icon: "♧", path: "party_templates", entityType: "party_templates" },
  { id: "triggers", title: translate("category.triggers"), icon: "⟳", path: "triggers" }, { id: "simple_triggers", title: translate("category.simpleTriggers"), icon: "⟳", path: "simple_triggers" },
  { id: "info_pages", title: translate("category.infoPages"), icon: "▤", path: "info_pages", entityType: "info_pages" }, { id: "map_events", title: translate("category.mapEvents"), icon: "⌖", path: "map_events" },
  { id: "map_tracks", title: translate("category.mapTracks"), icon: "⌁", path: "map_tracks" },
];
let definitions = [...builtInDefinitions];
const categoryDefinitions = new Map(builtInDefinitions.map((definition) => [definition.id, definition]));
let saveBytes = null;
let game = null;
let activeModule = null;
let activeModuleFiles = null;
let activeRawInterpretation = null;
let activeProfileEvaluation = null;
const resolverContextManager = createResolverContextManager();
let moduleAnalysisGeneration = 0;
let moduleAnalysisAbortController = null;
const moduleAnalysisCache = createModuleAnalysisCache();
let kingdomResolverContext = null;
const gameActions = registerPartyStackActions(registerNobilityKingdomActions(registerFactionSettlementActions(registerCharacterRelationshipActions(registerInventoryActions(registerPlayerRelationshipActions(registerPlayerActions(createGameActionRegistry())))))));
let itemCatalogModule = null;
let activeItemCatalog = null;
let activeMetadataText = null;
let moduleDictionaryOverrides = [];
let moduleDictionaryOverrideHistory = [[]];
let moduleDictionaryOverrideHistoryIndex = 0;
let importedModuleDictionary = null;
let moduleInspectorDictionary = null;
let saveComparisonReport = null;
let saveComparisonAbortController = null;
let saveComparisonGeneration = 0;
let saveSelectionGeneration = 0;
let saveTasks = new AbortController();
function beginSaveSelection() {
  ++saveSelectionGeneration;
  saveTasks.abort();
  saveTasks = new AbortController();
}
let saveReadRequestGeneration = 0;
let activeParseGeneration = 0;
let exportInProgress = false;
let activeExportController = null;
let editorSession = null;
let validationIssues = [];
let selectedRecordPath = null;
let activeInspectorRow = null;
const pinnedInspectorRows = [];
const expandedPropertyGroups = new Set();
const diagnostics = [];
const inspectorWindows = new Map();
let unsubscribeEditor = null;
const arrayPageOffsets = new Map();
const sharedArrayPageOffsets = new Map();
const extensions = new ExtensionRegistry({ getGame: () => game, getModule: () => activeModule, editor: () => editorSession, reservedCategoryIds: builtInDefinitions.map(({ id }) => id) });
extensions.register(createExampleExtension());
extensions.activate("troop-summary");
syncExtensionCategories();
let cleanupExtensionPanels = null;
let lastWmmxOutput = "";
let referenceSearchGeneration = 0;
let emptyInspectorSequence = 0;
let pendingSaveFile = null;
let pendingModuleFiles = null;
let pendingModuleName = null;
let activeSaveId = null;
let activeSaveVersion = "original";
let activeSaveRecord = null;
let savedRecords = [];
let pendingSavedEntryDeletionId = null;
let uploadInProgress = false;

const uiLocale = navigator.language.split("-")[0];
applyTextDictionary(document, uiLocale);
const cancelled = () => store.set("status", translate("progress.cancelled", uiLocale));
const confirmSwitch = createSwitchGuard(document.querySelector("#switch-dialog"), () => exportSave({ localOnly: true }));

const store = createStore({
  hasFile: false, fileName: "", fileSize: "", headerHex: "", magicText: "", version: "",
  saveName: "", playerName: "", playerLevel: "", saveDate: "", status: strings.openStatus,
  moduleName: "No module selected", moduleReady: false, parsed: false, parseMessage: "",
  summaryMessage: "", selectedCategory: "overview", panelTitle: "Overview", categories: makeCategories({}, "overview"),
  itemRows: [], searchQuery: "", sortMode: "order", selectedId: "", selectedRecordIds: [], listStart: 0, listCount: 40, showData: false, showSummary: false, showWelcome: true,
  emptyProperties: { message: translate("panel.emptySelection") },
  showEmptyProperties: true, showSelectedProperties: false, visibleCount: "", validation: "Not checked",
  tools: extensions.tools.map(({ id, title }) => ({ id, title })), exporters: extensions.exporters.map(({ id, title }) => ({ id, title })),
  showPlayerWorkspace: false, playerSection: "character", playerCharacterActive: false, playerInventoryActive: false, playerRelationshipsActive: false, playerArmyActive: false, charactersManagementActive: false, charactersAllActive: false, charactersRelationshipsActive: false,
  showKingdomWorkspace: false, kingdomManagementActive: false, kingdomSection: "all", kingdomAllActive: true, kingdomNobilityActive: false, kingdomTerritoriesActive: false, kingdomPropertiesActive: false, kingdomDiplomacyActive: false,
  playerSectionCharacter: true, playerSectionInventory: false, playerSectionRelationships: false, playerSectionCharacters: false, playerSectionArmy: false, playerSectionEnterprises: false, playerSectionQuests: false,
  armyVm: { available: false, unavailable: true, heading: "Army & Companions", reason: "Load a save and module to inspect the player party.", stacks: [] }, armyActionPreview: null, armyActionMessage: "",
  enterpriseVm: { available: false, unavailable: true, reason: "Load a Native-compatible save and module to inspect enterprise slot candidates.", rows: [] }, playerEnterprisesActive: false,
  questVm: { available: false, unavailable: true, reason: "Load a Native-compatible save and module to inspect saved quest fields.", rows: [] }, playerQuestsActive: false,
  charactersManagementTab: "all", charactersManagementTabAll: true, charactersManagementTabRelations: false,
  characterManagementRows: [], characterManagementSearch: "", characterManagementRole: "all", characterManagementStaticIdentity: "all", characterManagementOccupation: "all", characterManagementFaction: "all", characterManagementResolution: "all", characterManagementSelectedId: "", characterManagementSourceId: "", characterManagementTargetId: "", characterRelationSearch: "", characterRelationRole: "all", characterRelationSort: "name", characterRelationRows: [],
  characterManagementVm: { available: false, unavailable: true, reason: "Load a save and module to browse characters." },
  characterGoldDraft: "", characterRenownDraft: "", characterAttributeDrafts: { strength: "", agility: "", intelligence: "", charisma: "" }, characterActionPreview: null, characterActionMessage: "", characterActionError: false,
  characterPairDraft: "", characterPairPreview: null, characterPairMessage: "", characterPairError: false,
  bulkPlayerSelection: [], bulkCharacterSelection: [], bulkFactionSelection: [], bulkSettlementSelection: [],
  bulkOperation: "set", bulkValue: "0", bulkActionPreview: null, bulkActionMessage: "",
  relationshipTab: "characters", relationshipTabCharacters: true, relationshipTabFactions: false, relationshipTabSettlements: false,
  relationshipsVm: { available: false, unavailable: true, unavailableMessage: "Load a save and module to resolve player relationships.", compatibility: "UNKNOWN", compatibilityLabel: "UNKNOWN", notice: "" },
  relationshipCharacters: [], relationshipCharacterSearch: "", relationshipRoleFilter: "all", relationshipStaticFilter: "all", relationshipOccupationFilter: "all", relationshipFactionFilter: "all", relationshipStatusFilter: "all", relationshipResolutionFilter: "all", relationshipSort: "name", relationshipSelectedCharacterId: "",
  relationshipFactions: [], relationshipFactionSearch: "", relationshipSelectedFactionId: "",
  factionSourceDraft: "", factionTargetDraft: "", factionRelationDraft: "", factionActionPreview: null, factionActionMessage: "", factionActionError: false,
  factionPairVm: { available: false, status: "UNKNOWN", sourceName: "Unknown", targetName: "Unknown", forward: "Unknown", reverse: "Unknown", symmetry: "Unavailable", reason: "Select two factions to inspect their stored directional values." },
  relationshipBaseDraft: "", relationshipActionPreview: null, relationshipActionMessage: "", relationshipActionError: false,
  relationshipSettlements: [], relationshipSettlementSearch: "", relationshipSettlementType: "all", relationshipSettlementSort: "name", relationshipSelectedSettlementId: "",
  kingdomsVm: { available: false, unavailable: true, reason: "Load a save and module to inspect kingdoms." }, kingdomRows: [], kingdomSearch: "", kingdomClassFilter: "all", kingdomStateFilter: "all", kingdomResolutionFilter: "all", kingdomSort: "name", kingdomSelectedId: "",
  kingdomNameDraft: "", kingdomNameActionPreview: null, kingdomNameActionMessage: "", kingdomNameActionError: false,
  kingdomDetailTab: "overview", kingdomDetailOverview: true, kingdomDetailNobles: false, kingdomDetailTerritories: false, kingdomDetailRelations: false,
  nobilityRows: [], nobilitySearch: "", nobilityKingdomFilter: "all", nobilityRoleFilter: "all", nobilityMembershipFilter: "all", nobilitySelectedId: "",
  kingdomTerritoryRows: [], kingdomTerritorySearch: "", kingdomTerritoryKingdomFilter: "all", kingdomTerritoryTypeFilter: "all", kingdomTerritoryOwnerFilter: "all", kingdomTerritoryStatusFilter: "all", kingdomTerritorySort: "name", kingdomTerritorySelectedId: "",
  kingdomBackAvailable: false, kingdomRawReturn: false,
  kingdomDiplomacyRows: [], kingdomPlayerPoliticalVm: { status: "UNKNOWN", text: "Unknown" },
  settlementRelationDraft: "", settlementActionPreview: null, settlementActionMessage: "", settlementActionError: false,
  playerVm: unavailablePlayerView("Load a save and matching module to resolve the player character."),
  inventoryVm: unavailableInventoryView("Load a save and matching module to resolve player inventory."),
  playerEmptyState: { message: "" },
  playerInventoryRows: [], playerInventorySearch: "", playerInventorySort: "slot", showPlayerEmptySlots: false,
  itemCatalogRows: [], itemCatalogSearch: "", itemCatalogCategory: "all", itemCatalogSort: "name", itemCatalogSelected: null,
  itemCatalogCategories: ITEM_CATEGORY_OPTIONS, inventorySelectedSlot: null, inventoryTargetSlot: "",
  inventoryEquipmentTarget: "weapon_1", inventoryModifierDraft: "0", inventoryActionPreview: null,
  inventoryActionMessage: "", inventoryActionError: false, inventorySelectedIsEquipment: false, selectedInventoryModifiers: [],
  hasSelectedInventorySlot: false, noSelectedInventorySlot: true, inventorySelectionAvailable: false, catalogHasNoResults: false,
  inventoryActionsEnabled: false, inventoryActionsReason: "Load a compatible save and module to check inventory edit support.",
  inventoryActionsBlocked: true,
  playerActionsVm: { enabled: false, reason: "Load a verified Native save to enable character actions.", partial: true },
  playerActionPreview: null, playerActionMessage: "", playerActionSuccess: "", playerActionMessageError: false,
  goldDraft: "", attributeDrafts: { strength: "", agility: "", intelligence: "", charisma: "" },
  attributePointsDraft: "", skillPointsDraft: "", proficiencyPointsDraft: "", renownDraft: "", honorDraft: "", rightToRuleDraft: "",
  toolOutput: translate("dialog.chooseTool"),
});
extensions.on("registry:changed", refreshExtensionRegistrations);
store.computed("visibleRows", ["itemRows", "searchQuery", "selectedId", "sortMode", "selectedRecordIds"], (rows, search, selectedId, sortMode, selectedRecordIds) => {
  const query = search.toLocaleLowerCase();
  const matches = rows.filter((row) => !query || `${row.label} ${row.detail}`.toLocaleLowerCase().includes(query));
  if (sortMode === "name") matches.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base", numeric: true }));
  if (sortMode === "id") matches.sort((a, b) => a.index - b.index);
  return matches.map((row, index) => ({ ...row, position: index + 1, setSize: matches.length, selected: row.id === selectedId, multiSelected: selectedRecordIds.includes(row.id) }));
});
store.computed("visibleCount", ["visibleRows", "itemRows"], (visible, rows) => `${visible.length.toLocaleString()} / ${rows.length.toLocaleString()}`);
store.computed("windowRows", ["visibleRows", "listStart", "listCount"], (rows, start, count) => rows.slice(start, start + count));
store.computed("visiblePlayerInventory", ["playerInventoryRows", "playerInventorySearch", "playerInventorySort", "showPlayerEmptySlots", "inventorySelectedSlot"], (rows, search, sort, showEmpty, selectedSlot) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  const matches = rows.filter((row) => (showEmpty || !row.empty) && (!query || `${row.name} ${row.symbol ?? ""}`.toLocaleLowerCase().includes(query)));
  if (sort === "name") matches.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || a.slotIndex - b.slotIndex);
  else matches.sort((a, b) => a.slotIndex - b.slotIndex);
  return matches.map((row) => ({ ...row, selected: row.slotIndex === selectedSlot }));
});
store.computed("playerInventoryEmpty", ["visiblePlayerInventory"], (rows) => rows.length === 0);
store.computed("visibleItemCatalog", ["itemCatalogRows", "itemCatalogSearch", "itemCatalogCategory", "itemCatalogSort"], (rows, search, category, sort) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  const matching = rows.filter((item) => (category === "all" || item.categoryId === category)
    && (!query || `${item.displayName} ${item.id}`.toLocaleLowerCase().includes(query)));
  if (sort === "index") matching.sort((a, b) => a.index - b.index);
  else if (sort === "price") matching.sort((a, b) => a.value - b.value || a.index - b.index);
  else matching.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
  return matching.slice(0, 120);
});
store.computed("catalogHasNoResults", ["visibleItemCatalog"], (rows) => rows.length === 0);
store.computed("visibleRelationshipCharacters", ["relationshipCharacters", "relationshipCharacterSearch", "relationshipRoleFilter", "relationshipStaticFilter", "relationshipOccupationFilter", "relationshipFactionFilter", "relationshipStatusFilter", "relationshipResolutionFilter", "relationshipSort", "relationshipSelectedCharacterId", "bulkPlayerSelection"], (rows, search, role, staticIdentity, occupation, faction, relationStatus, resolutionStatus, sort, selectedId, bulkSelection) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  const filtered = rows.filter((row) => (!query || `${row.name} ${row.symbol} ${row.staticIdentityText}`.toLocaleLowerCase().includes(query))
    && (role === "all" || row.filterRoles.includes(role))
    && (staticIdentity === "all" || row.staticIdentity.includes(staticIdentity))
    && (occupation === "all" || row.occupation === occupation)
    && (faction === "all" || String(row.factionIndex ?? "") === faction)
    && (relationStatus === "all" || row.effectiveStatus === relationStatus)
    && (resolutionStatus === "all" || row.resolutionStatus === resolutionStatus));
  if (sort === "name") filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
  else if (sort === "index") filtered.sort((a, b) => a.index - b.index);
  else {
    const direction = sort === "lowest" ? 1 : -1;
    filtered.sort((a, b) => a.effectiveValue === null ? (b.effectiveValue === null ? a.index - b.index : 1) : b.effectiveValue === null ? -1 : direction * (a.effectiveValue - b.effectiveValue) || a.index - b.index);
  }
  return filtered.map((row) => ({ ...row, selected: row.id === selectedId, bulkSelected: bulkSelection.includes(row.id), bulkSelectedMark: bulkSelection.includes(row.id) ? "✓" : "+" }));
});
store.computed("relationshipCharacterCounts", ["visibleRelationshipCharacters"], (rows) => ({
  positive: rows.filter((row) => row.effectiveValue !== null && row.effectiveValue > 0).length,
  neutral: rows.filter((row) => row.effectiveValue === 0).length,
  negative: rows.filter((row) => row.effectiveValue !== null && row.effectiveValue < 0).length,
  unknown: rows.filter((row) => row.effectiveValue === null).length,
  filtered: rows.length,
}));
store.computed("selectedRelationshipCharacter", ["relationshipCharacters", "relationshipSelectedCharacterId"], (rows, selected) => rows.find((row) => row.id === selected) ?? null);
store.computed("visibleRelationshipFactions", ["relationshipFactions", "relationshipFactionSearch", "relationshipSelectedFactionId", "bulkFactionSelection"], (rows, search, selectedId, bulkSelection) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  return rows.filter((row) => !query || `${row.name} ${row.symbol}`.toLocaleLowerCase().includes(query)).map((row) => ({ ...row, selected: row.id === selectedId, bulkSelected: bulkSelection.includes(row.id), bulkSelectedMark: bulkSelection.includes(row.id) ? "✓" : "+" }));
});
store.computed("selectedRelationshipFaction", ["relationshipFactions", "relationshipSelectedFactionId"], (rows, selected) => rows.find((row) => row.id === selected) ?? null);
store.computed("visibleRelationshipSettlements", ["relationshipSettlements", "relationshipSettlementSearch", "relationshipSettlementType", "relationshipSettlementSort", "relationshipSelectedSettlementId", "bulkSettlementSelection"], (rows, search, type, sort, selectedId, bulkSelection) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  const filtered = rows.filter((row) => (type === "all" || row.kind === type) && (!query || `${row.name} ${row.symbol}`.toLocaleLowerCase().includes(query)));
  if (sort === "type") filtered.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  else if (sort === "relation-high") filtered.sort((a, b) => a.value === null ? (b.value === null ? a.index - b.index : 1) : b.value === null ? -1 : b.value - a.value || a.index - b.index);
  else filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
  return filtered.map((row) => ({ ...row, selected: row.id === selectedId, bulkSelected: bulkSelection.includes(row.id), bulkSelectedMark: bulkSelection.includes(row.id) ? "✓" : "+" }));
});
store.computed("selectedRelationshipSettlement", ["relationshipSettlements", "relationshipSelectedSettlementId"], (rows, selected) => rows.find((row) => row.id === selected) ?? null);
store.computed("visibleManagedCharacters", ["characterManagementRows", "characterManagementSearch", "characterManagementRole", "characterManagementStaticIdentity", "characterManagementOccupation", "characterManagementFaction", "characterManagementResolution", "characterManagementSelectedId"], (rows, search, role, identity, occupation, faction, resolution, selectedId) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  return rows.filter((row) => (!query || `${row.name} ${row.symbol} ${row.staticText}`.toLocaleLowerCase().includes(query))
    && (role === "all" || row.roles.includes(role)) && (identity === "all" || row.staticGroups.includes(identity))
    && (occupation === "all" || row.occupation === occupation) && (faction === "all" || String(row.factionIndex ?? "") === faction)
    && (resolution === "all" || row.statusKey === resolution)).slice(0, 250).map((row) => ({ ...row, selected: row.id === selectedId }));
});
store.computed("filteredCharacterPairRows", ["characterRelationRows", "characterRelationSearch", "characterRelationRole", "characterRelationSort"], (rows, search, role, sort) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  const filtered = rows.filter((row) => (!query || `${row.name} ${row.symbol} ${row.rolesText}`.toLocaleLowerCase().includes(query)) && (role === "all" || row.roles.includes(role)));
  if (sort === "index") filtered.sort((a, b) => a.index - b.index);
  else if (sort === "highest") filtered.sort((a, b) => a.sortValue === null ? (b.sortValue === null ? a.index - b.index : 1) : b.sortValue === null ? -1 : b.sortValue - a.sortValue || a.index - b.index);
  else if (sort === "lowest") filtered.sort((a, b) => a.sortValue === null ? (b.sortValue === null ? a.index - b.index : 1) : b.sortValue === null ? -1 : a.sortValue - b.sortValue || a.index - b.index);
  else filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
  return filtered;
});
store.computed("visibleCharacterPairRows", ["filteredCharacterPairRows", "characterManagementTargetId", "bulkCharacterSelection"], (rows, selectedId, bulkSelection) => {
  return rows.slice(0, 300).map((row) => ({ ...row, selected: row.id === selectedId, bulkSelected: bulkSelection.includes(row.id), bulkSelectedMark: bulkSelection.includes(row.id) ? "✓" : "+" }));
});
store.computed("selectedManagedCharacter", ["characterManagementRows", "characterManagementSelectedId"], (rows, id) => rows.find((row) => row.id === id) ?? null);
store.computed("selectedCharacterPair", ["characterRelationRows", "characterManagementTargetId"], (rows, id) => rows.find((row) => row.id === id) ?? null);
store.computed("visibleKingdomRows", ["kingdomRows", "kingdomSearch", "kingdomClassFilter", "kingdomStateFilter", "kingdomResolutionFilter", "kingdomSort", "kingdomSelectedId"], (rows, search, classification, state, resolution, sort, selectedId) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  const matches = rows.filter((row) => (!query || `${row.name} ${row.symbol}`.toLocaleLowerCase().includes(query))
    && (classification === "all" || row.classification === classification)
    && (state === "all" || row.state === state)
    && (resolution === "all" || row.resolutionKey === resolution));
  if (sort === "index") matches.sort((a, b) => a.index - b.index);
  else if (sort === "territories") matches.sort((a, b) => (b.territoryCount ?? -1) - (a.territoryCount ?? -1) || a.index - b.index);
  else if (sort === "confirmed") matches.sort((a, b) => (b.confirmedLordCount ?? -1) - (a.confirmedLordCount ?? -1) || a.index - b.index);
  else if (sort === "candidates") matches.sort((a, b) => (b.candidateLordCount ?? -1) - (a.candidateLordCount ?? -1) || a.index - b.index);
  else matches.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
  return matches.map((row) => ({ ...row, selected: row.id === selectedId }));
});
store.computed("selectedKingdomRow", ["kingdomRows", "kingdomSelectedId"], (rows, id) => rows.find((row) => row.id === id) ?? null);
store.computed("selectedKingdomNobility", ["nobilityRows", "kingdomSelectedId"], (rows, kingdomId) => rows.filter((row) => row.kingdomId === kingdomId));
store.computed("selectedKingdomTerritories", ["kingdomTerritoryRows", "kingdomSelectedId", "kingdomTerritorySearch", "kingdomTerritoryTypeFilter"], (rows, kingdomId, search, type) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  return rows.filter((row) => row.kingdomId === kingdomId && (type === "all" || row.kind === type) && (!query || `${row.name} ${row.symbol}`.toLocaleLowerCase().includes(query)));
});
store.computed("visibleNobilityRows", ["nobilityRows", "nobilitySearch", "nobilityKingdomFilter", "nobilityRoleFilter", "nobilityMembershipFilter", "nobilitySelectedId"], (rows, search, kingdom, role, membership, selectedId) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  return rows.filter((row) => (!query || `${row.name} ${row.symbol} ${row.staticFaction} ${row.currentFaction}`.toLocaleLowerCase().includes(query))
    && (kingdom === "all" || row.kingdomId === kingdom)
    && (role === "all" || row.roles.includes(role))
    && (membership === "all" || row.membershipKey === membership))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index)
    .map((row) => ({ ...row, selected: row.id === selectedId }));
});
store.computed("selectedNobilityRow", ["nobilityRows", "nobilitySelectedId"], (rows, id) => rows.find((row) => row.id === id) ?? null);
store.computed("visibleKingdomTerritories", ["kingdomTerritoryRows", "kingdomTerritorySearch", "kingdomTerritoryKingdomFilter", "kingdomTerritoryTypeFilter", "kingdomTerritoryOwnerFilter", "kingdomTerritoryStatusFilter", "kingdomTerritorySort", "kingdomTerritorySelectedId"], (rows, search, kingdom, type, owner, status, sort, selectedId) => {
  const query = String(search ?? "").trim().toLocaleLowerCase();
  const matches = rows.filter((row) => (!query || `${row.name} ${row.symbol}`.toLocaleLowerCase().includes(query))
    && (kingdom === "all" || row.kingdomId === kingdom)
    && (type === "all" || row.kind === type)
    && (owner === "all" || (owner === "owned" ? row.ownerIndex !== null : owner === "player" ? row.playerOwned : owner === "unowned" ? row.unassigned : row.ownerIndex === null && !row.unassigned))
    && (status === "all" || row.statusKey === status));
  if (sort === "type") matches.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  else matches.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
  return matches.map((row) => ({ ...row, selected: row.id === selectedId }));
});
store.computed("selectedKingdomTerritory", ["kingdomTerritoryRows", "kingdomTerritorySelectedId"], (rows, id) => rows.find((row) => row.id === id) ?? null);
store.computed("nobilityKingdomFilterLabel", ["kingdomRows", "nobilityKingdomFilter"], (rows, id) => id === "all" ? "All candidates" : rows.find((row) => row.id === id)?.name ?? "Unknown kingdom");
store.computed("kingdomTerritoryFilterLabel", ["kingdomRows", "kingdomTerritoryKingdomFilter"], (rows, id) => id === "all" ? "All kingdoms" : rows.find((row) => row.id === id)?.name ?? "Unknown kingdom");
store.computed("visibleKingdomDiplomacyRows", ["kingdomDiplomacyRows"], (rows) => rows);

mount({
  target: "#app", template: "app", store,
  handlers: {
    selectCategory(id) { activateCategory(id); },
    selectItem(id) { showProperties(id); },
    playerCharacter() { activatePlayerSection("character"); },
    playerInventory() { activatePlayerSection("inventory"); },
    playerRelationships() { activatePlayerSection("relationships"); },
    addSoldiers() { editRoster(false); },
    browseSoldiers() { editRoster(false, true); },
    promoteSoldiers() { editRoster(true); },
    playerArmy() { activatePlayerSection("army"); },
    playerEnterprises() { activatePlayerSection("enterprises"); },
    playerQuests() { activatePlayerSection("quests"); },
    kingdomBack() { restoreKingdomView(); },
    returnToKingdom() {
      if (!store.get("kingdomRawReturn")) return;
      activateKingdomSection(store.get("kingdomSection"), true);
      requestAnimationFrame(() => document.querySelector(".kingdom-top-tabs .active")?.focus());
    },
    kingdomFieldParty() {
      const field = store.get("selectedNobilityRow")?.field;
      if (Number.isSafeInteger(field)) openPlayerRawRecord("parties", field);
    },
    kingdomSection({ element }) { clearKingdomTrail(); activateKingdomSection(element.dataset.kingdomSection); },
    kingdomSelect({ scope }) { if (scope?.row?.id) { store.batch(() => { store.set("kingdomSelectedId", scope.row.id); store.set("kingdomNameActionPreview", null); store.set("kingdomNameActionMessage", ""); store.set("kingdomSection", "all"); store.set("kingdomAllActive", true); store.set("kingdomNobilityActive", false); store.set("kingdomTerritoriesActive", false); store.set("kingdomPropertiesActive", false); store.set("kingdomDiplomacyActive", false); store.set("kingdomDetailTab", "overview"); store.set("kingdomDetailOverview", true); store.set("kingdomDetailNobles", false); store.set("kingdomDetailTerritories", false); store.set("kingdomDetailRelations", false); }); refreshKingdomManagementViewModel(); } },
    kingdomNameSubmit({ event, element }) { event.preventDefault(); const row = store.get("selectedKingdomRow"); if (row && element instanceof HTMLFormElement) prepareKingdomNameAction(row.index, new FormData(element).get("name")); },
    kingdomNameApply() { applyKingdomNamePreview(); },
    kingdomNameCancel() { store.batch(() => { store.set("kingdomNameActionPreview", null); store.set("kingdomNameActionMessage", "Preview cancelled; no save data was changed."); store.set("kingdomNameActionError", false); }); },
    kingdomDetailTab({ element }) { const tab = element.dataset.kingdomDetailTab; if (!["overview", "nobles", "territories", "relations"].includes(tab)) return; store.batch(() => { store.set("kingdomDetailTab", tab); store.set("kingdomDetailOverview", tab === "overview"); store.set("kingdomDetailNobles", tab === "nobles"); store.set("kingdomDetailTerritories", tab === "territories"); store.set("kingdomDetailRelations", tab === "relations"); }); },
    kingdomSetNobilityFilter({ element }) { store.set("nobilityKingdomFilter", element.dataset.kingdomFilter ?? element.dataset.kingdomId ?? "all"); element.closest("details")?.removeAttribute("open"); },
    kingdomSetTerritoryKingdomFilter({ element }) { store.set("kingdomTerritoryKingdomFilter", element.dataset.kingdomFilter ?? element.dataset.kingdomId ?? "all"); element.closest("details")?.removeAttribute("open"); },
    kingdomSelectNoble({ scope }) { if (scope?.row?.id) visitKingdomRecord("nobility", scope.row.id); },
    kingdomSelectTerritory({ scope }) { if (scope?.row?.id) visitKingdomRecord("territories", scope.row.id); },
    kingdomOpenRawFaction({ element }) { openPlayerRawRecord("factions", Number(element.dataset.factionIndex)); },
    kingdomOpenRawTroop({ element }) { openPlayerRawRecord("troops", Number(element.dataset.troopIndex)); },
    armyPreviewStack({ event, element }) { event.preventDefault(); const field = element.dataset.stackField; const actionId = field === "total" ? "party.stack.setCount" : "party.stack.setWounded"; const params = { party: Number(element.dataset.partyIndex), stack: Number(element.dataset.stackIndex), value: new FormData(element).get("value") }; const context = resolverContextManager.current; try { const plan = createActionPlan(gameActions, { actionId, params, context, editor: editorSession, profileEvaluation: activeProfileEvaluation }); if (!plan.applicable) throw new Error(plan.failures.join(" ")); const change = plan.changes[0]; store.set("armyActionPreview", { plan, summary: `${change.path.at(-1) === "num_troops" ? "Total" : "Wounded"}: ${change.before} → ${change.value}` }); store.set("armyActionMessage", "Review the direct save-field change. Nothing has been applied yet."); } catch (error) { store.set("armyActionPreview", null); store.set("armyActionMessage", error.message); } },
    armyApplyStackPreview() { const preview = store.get("armyActionPreview"); if (!preview?.plan) return; try { const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: resolverContextManager.current, profileEvaluation: activeProfileEvaluation }); store.set("armyActionPreview", null); store.set("armyActionMessage", `Applied as one undoable edit (${result.paths.length} field).`); refreshPlayerViewModel(); } catch (error) { store.set("armyActionMessage", error.message); } },
    armyCancelStackPreview() { store.set("armyActionPreview", null); store.set("armyActionMessage", "Preview cancelled; no save data was changed."); },
    kingdomOpenRawParty({ element }) { openPlayerRawRecord("parties", Number(element.dataset.partyIndex)); },
    kingdomOpenCharacter({ element, scope }) { const index = Number(element.dataset.troopIndex ?? scope?.row?.index ?? scope?.row?.rulerIndex ?? scope?.row?.marshalIndex); openCharacterManagementAt(index); },
    kingdomOpenRuler({ scope }) { openCharacterManagementAt(Number(scope?.row?.rulerIndex)); },
    kingdomOpenMarshal({ scope }) { openCharacterManagementAt(Number(scope?.row?.marshalIndex)); },
    kingdomOpenSelectedRuler() { const row = store.get("selectedKingdomRow"); if (row?.rulerIndex !== null && row?.rulerIndex !== undefined) openCharacterManagementAt(row.rulerIndex); },
    kingdomOpenSelectedFaction() { const row = store.get("selectedKingdomRow"); if (row) openPlayerRawRecord("factions", row.index); },
    kingdomOpenSelectedNoble() { const row = store.get("selectedNobilityRow") ?? store.get("nobilityRows").find((candidate) => candidate.id === store.get("nobilitySelectedId")); if (row) openCharacterManagementAt(row.index); },
    kingdomManageSelectedNobleRelationships() { const row = store.get("selectedNobilityRow") ?? store.get("nobilityRows").find((candidate) => candidate.id === store.get("nobilitySelectedId")); if (row) openCharacterRelationshipsAt(row.index); },
    kingdomOpenSelectedNobleRaw() { const row = store.get("selectedNobilityRow") ?? store.get("nobilityRows").find((candidate) => candidate.id === store.get("nobilitySelectedId")); if (row) openPlayerRawRecord("troops", row.index); },
    kingdomOpenTerritoryOwner({ scope }) { const index = scope?.row?.ownerIndex;
      if (store.get("nobilityRows").some(r => r.index === index)) visitKingdomRecord("nobility", "troop:" + index);
      else if (Number.isInteger(index)) openCharacterManagementAt(index); },
    kingdomOpenSelectedTerritoryRaw() { const row = store.get("selectedKingdomTerritory"); if (row) openPlayerRawRecord("parties", row.index); },
    kingdomSelectedChanged({ element }) { const id = element.value; if (!store.get("kingdomRows").some((row) => row.id === id)) return; store.set("kingdomSelectedId", id); refreshKingdomManagementViewModel(); },
    reviewTransfer() {
      openTransferReview({
        center: store.get("selectedKingdomTerritory"), nobles: store.get("nobilityRows"),
        territories: store.get("kingdomTerritoryRows"), playerName: store.get("playerName"),
        t: key => translate("transfer." + key, uiLocale),
      });
    },
    inspectWar({ scope }) {
      const row = scope.row;
      const dialog = document.querySelector("#war-dialog");
      dialog.querySelector("h2").textContent = store.get("selectedKingdomRow").name + " → " + row.name;
      dialog.querySelector("output").textContent = row.timers;
      dialog.showModal();
    },
    kingdomSelectDiplomacyKingdom({ scope }) { const id = scope?.row?.id; if (id && store.get("kingdomRows").some((row) => row.id === id)) { store.set("kingdomSelectedId", id); refreshKingdomManagementViewModel(); } },
    kingdomOpenPlayerRelationships() { activatePlayerSection("relationships"); },
    charactersAll() { activateCharacterManagement("all"); },
    charactersRelationships() { activateCharacterManagement("relationships"); },
    characterManagementTab({ element }) { activateCharacterManagement(element.dataset.managementTab); },
    characterManagementSelect({ scope }) { if (scope?.row?.id) { store.batch(() => { store.set("characterManagementSelectedId", scope.row.id); store.set("characterManagementSourceId", scope.row.id); store.set("characterManagementTargetId", ""); store.set("characterActionPreview", null); store.set("characterActionMessage", ""); store.set("characterPairPreview", null); }); refreshCharacterPairRows(); } },
    characterEditSubmit({ event, element }) { event.preventDefault(); const form = element; const selected = store.get("selectedManagedCharacter"); if (!selected || !(form instanceof HTMLFormElement)) return; const params = { target: selected.index }; for (const [key, value] of new FormData(form).entries()) params[key] = value; prepareCharacterAction(form.dataset.actionId, params); },
    characterEditPreview({ element }) { const selected = store.get("selectedManagedCharacter"); if (selected) prepareCharacterAction(element.dataset.actionId, { target: selected.index, value: element.dataset.value ?? "1000" }); },
    characterActionApply() { applyCharacterActionPreview(); },
    characterActionCancel() { store.batch(() => { store.set("characterActionPreview", null); store.set("characterActionMessage", "Preview cancelled; no save data was changed."); store.set("characterActionError", false); }); },
    characterManagementOpenRelations() { const selected = store.get("selectedManagedCharacter"); if (selected) { store.batch(() => { store.set("characterManagementSourceId", selected.id); store.set("characterManagementTab", "relationships"); store.set("charactersManagementTabAll", false); store.set("charactersManagementTabRelations", true); store.set("charactersAllActive", false); store.set("charactersRelationshipsActive", true); store.set("characterManagementTargetId", ""); store.set("characterPairPreview", null); }); refreshCharacterPairRows(); } },
    characterManagementSourceChange({ element }) { store.batch(() => { store.set("characterManagementSourceId", element.value); store.set("characterManagementTargetId", ""); store.set("characterPairPreview", null); }); refreshCharacterPairRows(); },
    characterManagementSelectTarget({ scope }) { if (scope?.row?.id) { store.batch(() => { store.set("characterManagementTargetId", scope.row.id); store.set("characterPairDraft", String(scope.row.sourceToTarget?.value ?? "")); store.set("characterPairPreview", null); store.set("characterPairMessage", ""); }); updateCharacterPairControls(); } },
    characterManagementPreview({ element }) { previewCharacterPair(element.dataset.operation, element.dataset.operation === "normalizePair" ? document.querySelector(".character-pair-edit form input[data-model='characterPairDraft']")?.value : element.dataset.amount); },
    characterManagementSubmit({ event, element }) { event.preventDefault(); previewCharacterPair("setMutual", element.querySelector("input[data-model='characterPairDraft']")?.value); },
    characterManagementApply() { applyCharacterPairPreview(); },
    characterManagementCancel() { store.batch(() => { store.set("characterPairPreview", null); store.set("characterPairMessage", "Preview cancelled; no save data was changed."); store.set("characterPairError", false); }); },
    characterManagementOpenRawSource() { const index = Number(store.get("characterManagementSourceId").split(":")[1]); openPlayerRawRecord("troops", index); },
    characterManagementOpenRawTarget() { const selected = store.get("selectedCharacterPair"); if (selected) openPlayerRawRecord("troops", selected.index); },
    relationshipTab({ element }) { activateRelationshipTab(element.dataset.relationshipTab); },
    bulkToggle({ element }) { toggleBulkSelection(element.dataset.bulkKind, element.dataset.rowId); },
    bulkSelectVisible({ element }) { selectBulkTargets(element.dataset.bulkKind, "visible"); },
    bulkSelectFiltered({ element }) { selectBulkTargets(element.dataset.bulkKind, "filtered"); },
    bulkClear({ element }) { clearBulkSelection(element.dataset.bulkKind); },
    bulkPrepare({ element }) { prepareBulkRelationshipAction(element.dataset.bulkKind); },
    bulkApply() { applyBulkRelationshipAction(); },
    bulkCancel() { store.batch(() => { store.set("bulkActionPreview", null); store.set("bulkActionMessage", "Preview cancelled; no save data was changed."); }); },
    relationshipSelectCharacter({ scope }) { if (scope?.row?.id) { store.batch(() => { store.set("relationshipSelectedCharacterId", scope.row.id); store.set("relationshipBaseDraft", String(scope.row.baseValue ?? "")); store.set("relationshipActionPreview", null); store.set("relationshipActionMessage", ""); }); updateRelationshipActionControls(); } },
    relationshipPreviewBase({ element }) { previewPlayerRelationship(element.dataset.operation, element.dataset.amount); },
    relationshipSubmitBase({ event }) { event.preventDefault(); previewPlayerRelationship("setBase", store.get("relationshipBaseDraft")); },
    relationshipApplyBase() { applyPlayerRelationshipPreview(); },
    relationshipCancelBase() { store.batch(() => { store.set("relationshipActionPreview", null); store.set("relationshipActionMessage", "Preview cancelled; no save data was changed."); store.set("relationshipActionError", false); }); },
    relationshipSelectFaction({ scope }) { if (scope?.row?.id) { store.batch(() => { store.set("relationshipSelectedFactionId", scope.row.id); store.set("factionTargetDraft", String(scope.row.index)); store.set("factionActionPreview", null); store.set("factionRelationDraft", ""); }); updateFactionActionControls(); } },
    relationshipSelectSettlement({ scope }) { if (scope?.row?.id) { store.batch(() => { store.set("relationshipSelectedSettlementId", scope.row.id); store.set("settlementRelationDraft", String(scope.row.value ?? "")); store.set("settlementActionPreview", null); }); updateSettlementActionControls(); } },
    factionSourceChanged({ element }) { store.batch(() => { store.set("factionSourceDraft", element.value); store.set("factionActionPreview", null); }); updateFactionActionControls(); },
    factionTargetChanged({ element }) { store.batch(() => { store.set("factionTargetDraft", element.value); store.set("factionActionPreview", null); }); updateFactionActionControls(); },
    factionPreview({ element }) { previewFactionRelation(element.dataset.operation, element.dataset.amount); },
    factionSubmit({ event }) { event.preventDefault(); previewFactionRelation("setMutual", store.get("factionRelationDraft")); },
    factionApply() { applyFactionRelationPreview(); },
    factionCancel() { store.batch(() => { store.set("factionActionPreview", null); store.set("factionActionMessage", "Preview cancelled; no save data was changed."); store.set("factionActionError", false); }); },
    settlementPreview({ element }) { previewSettlementRelation(element.dataset.operation, element.dataset.amount); },
    settlementSubmit({ event }) { event.preventDefault(); previewSettlementRelation("setBase", store.get("settlementRelationDraft")); },
    settlementApply() { applySettlementRelationPreview(); },
    settlementCancel() { store.batch(() => { store.set("settlementActionPreview", null); store.set("settlementActionMessage", "Preview cancelled; no save data was changed."); store.set("settlementActionError", false); }); },
    relationshipOpenRawTroop() { const row = store.get("relationshipCharacters").find((item) => item.id === store.get("relationshipSelectedCharacterId")); if (row) openPlayerRawRecord("troops", row.index); },
    relationshipOpenRawFaction() { const row = store.get("relationshipFactions").find((item) => item.id === store.get("relationshipSelectedFactionId")); if (row) openPlayerRawRecord("factions", row.index); },
    relationshipOpenRawSettlement() { const row = store.get("relationshipSettlements").find((item) => item.id === store.get("relationshipSelectedSettlementId")); if (row) openPlayerRawRecord("parties", row.index); },
    openPlayerRawTroop({ element }) { openPlayerRawRecord("troops", Number(element.dataset.troopIndex ?? store.get("playerVm").troopIndex ?? store.get("inventoryVm").troopIndex)); },
    openPlayerRawItem({ element }) { openPlayerRawRecord("item_kinds", Number(element.dataset.itemIndex)); },
    openPlayerRawFallbackView() { openPlayerRawFallback(); },
    playerQuickGold({ element }) { runPlayerAction(element.dataset.actionId, { value: element.dataset.amount }, false); },
    playerValidateGold({ element }) { if (!element.validity.valid) setPlayerActionMessage("Gold must be a whole number between 0 and 4,294,967,295.", true); else setPlayerActionMessage(""); },
    playerSubmitGold({ event }) { submitPlayerFieldAction(event, "goldDraft", "player.setGold", "value"); },
    playerAdjustGold({ event }) { submitPlayerFieldAction(event, "goldDraft", "player.subtractGold", "value"); },
    playerSubmitAttribute({ event }) { submitPlayerFieldAction(event, "attribute", "player.setAttribute", "value"); },
    playerAdjustAttribute({ element }) { runPlayerAction(element.dataset.actionId, { attribute: element.dataset.attribute, value: element.dataset.amount }, false); },
    playerQuickScalar({ element }) { runPlayerAction(element.dataset.actionId, { value: element.dataset.amount }, false); },
    playerSubmitPoints({ event }) { submitPlayerMultiForm(event, "points"); },
    playerSubmitReputation({ event }) { submitPlayerMultiForm(event, "reputation"); },
    playerOpenAttributePreview() { prepareBulkAttributes(); },
    playerApplyPreview() { applyPlayerPreview(); },
    playerCancelPreview() { store.set("playerActionPreview", null); setPlayerActionMessage("Preview cancelled; no save data was changed."); },
    inventorySelectCatalog({ element }) { selectCatalogItem(Number(element.dataset.itemIndex)); },
    inventorySelectSlot({ element }) { selectInventorySlot(Number(element.dataset.inventorySlot)); },
    inventorySelectEquipment({ element }) { selectEquipmentSlot(element.dataset.equipmentSlot); },
    inventoryPreviewRemove() { previewInventoryAction("inventory.removeItem", { slot: store.get("inventorySelectedSlot") }); },
    inventoryPreviewMove() { previewInventoryAction("inventory.moveItem", { sourceSlot: store.get("inventorySelectedSlot"), targetSlot: Number(store.get("inventoryTargetSlot")) }); },
    inventoryPreviewSwap() { previewInventoryAction("inventory.swapItems", { sourceSlot: store.get("inventorySelectedSlot"), targetSlot: Number(store.get("inventoryTargetSlot")) }); },
    inventoryPreviewEquip() { previewInventoryAction("equipment.equipFromInventory", { equipmentSlot: store.get("inventoryEquipmentTarget"), inventorySlot: store.get("inventorySelectedSlot") }); },
    inventoryPreviewUnequip() { previewInventoryAction("equipment.unequipToInventory", { equipmentSlot: store.get("inventoryEquipmentTarget"), inventorySlot: Number(store.get("inventoryTargetSlot")) }); },
    inventoryPreviewReplace() { previewInventoryAction("equipment.replaceItem", { equipmentSlot: store.get("inventoryEquipmentTarget"), inventorySlot: store.get("inventorySelectedSlot") }); },
    inventoryPreviewModifier() { previewInventoryAction(store.get("inventorySelectedIsEquipment") ? "equipment.setModifier" : "inventory.setModifier", store.get("inventorySelectedIsEquipment") ? { equipmentSlot: store.get("inventoryEquipmentTarget"), modifier: Number(store.get("inventoryModifierDraft")) } : { slot: store.get("inventorySelectedSlot"), modifier: Number(store.get("inventoryModifierDraft")) }); },
    inventoryApplyPreview() { applyInventoryPreview(); },
    inventoryCancelPreview() { store.batch(() => { store.set("inventoryActionPreview", null); store.set("inventoryActionMessage", translate("add.cancelled", uiLocale)); store.set("inventoryActionError", false); }); },
    inventoryValidateTarget({ element }) { store.set("inventoryTargetSlot", element.value); },
  },
});

document.querySelector("#delete-save-dialog")?.addEventListener("close", () => {
  pendingSavedEntryDeletionId = null;
  document.querySelector("#confirm-delete-save")?.removeAttribute("disabled");
  document.querySelector("#cancel-delete-save")?.removeAttribute("disabled");
});

document.addEventListener("click", (event) => {
  const closeTab = event.target.closest("[data-close-property-tab]");
  if (closeTab) { closeInspectorTab(closeTab.dataset.closePropertyTab); return; }
  const propertyTab = event.target.closest("[data-property-tab]");
  if (propertyTab) { showPinnedInspectorRecord(propertyTab.dataset.propertyTab); return; }
  const action = event.target.closest("[data-ui-action]")?.dataset.uiAction;
  if (action === "openModuleRawEntity") {
    const button = event.target.closest("[data-ui-action='openModuleRawEntity']");
    const category = button?.dataset.category;
    const index = Number(button?.dataset.index);
    if (game && categoryDefinitions.has(category) && Number.isSafeInteger(index) && index >= 0 && index < categoryEntries(category).length) {
      activateCategory(category);
      showProperties(`${category}:${index}`);
      document.querySelector(".property-fields")?.scrollIntoView({ block: "nearest" });
    }
    return;
  }
  if (action === "runSaveComparison") { runSaveComparison(); return; }
  if (action === "cancelSaveComparison") { cancelSaveComparison(); return; }
  if (action === "downloadSaveComparison") { downloadSaveComparison(); return; }
  if (action === "pinInspectorRecord") { pinInspectorRecord(); return; }
  if (action === "category") activateCategory(event.target.closest("[data-category-id]").dataset.categoryId);
  if (action === "selectItem") {
    const id = event.target.closest("[data-item-id]").dataset.itemId;
    if (event.ctrlKey || event.metaKey) {
      const selected = new Set(store.get("selectedRecordIds"));
      if (selected.has(id)) selected.delete(id); else selected.add(id);
      store.set("selectedRecordIds", [...selected]);
      updateSelectionControls();
    } else {
      store.set("selectedRecordIds", [id]);
      showProperties(id);
      updateSelectionControls();
    }
  }
  if (action === "openSelectedRecords") openSelectedRecordsWindow();
  if (action === "chooseUploadSave") document.querySelector("#save-file").click();
  if (action === "addSaveEntry") addSaveToLibrary();
  if (action === "selectSavedVersion") navigateToSavedVersion(event.target.closest("[data-save-id]")?.dataset.saveId, event.target.closest("[data-save-version]")?.dataset.saveVersion);
  if (action === "deleteSavedEntry") removeSavedEntry(event.target.closest("[data-save-id]")?.dataset.saveId);
  if (action === "cancelDeleteSavedEntry") document.querySelector("#delete-save-dialog")?.close();
  if (action === "confirmDeleteSavedEntry") void confirmRemoveSavedEntry();
  if (action === "selectModule") {
    if (typeof window.showDirectoryPicker === "function") {
      window.showDirectoryPicker({ mode: "read" }).then(async (directory) => {
        const files = await readModuleDirectory(directory);
        if (store.get("showWelcome")) await stageUploadModuleFiles(files, directory.name);
        else await readModuleFiles(files, directory.name);
      }).catch((error) => {
        if (error?.name !== "AbortError") {
          showError(error);
          store.set("status", "Folder access was blocked by the browser. Use Select Module Files and choose the module text tables.");
        }
      });
    } else {
      document.querySelector("#module-files-manual").click();
    }
  }
  if (action === "selectModuleFiles") {
    document.querySelector("#module-files-manual").click();
  }
  if (action === "selectModuleMetadata") {
    if (store.get("showWelcome")) document.querySelector("#module-metadata-file").click();
    else document.querySelector("#module-metadata-file").click();
  }
  if (action === "focusSearch") document.querySelector(".search-field input")?.focus();
  if (action === "openTools") openTools();
  if (action === "closeTools") document.querySelector("#tools-dialog")?.close();
  if (action === "openSettings") openSettings();
  if (action === "closeSettings") document.querySelector("#settings-dialog")?.close();
  if (action === "openAbout") document.querySelector("#about-dialog").showModal();
  if (action === "closeAbout") document.querySelector("#about-dialog")?.close();
  if (action === "openDiagnostics") { renderDiagnostics(); renderDiagnosticSummary(); document.querySelector("#diagnostics-dialog").showModal(); }
  if (action === "closeDiagnostics") document.querySelector("#diagnostics-dialog")?.close();
  if (action === "openValidation") {
    document.querySelector("#validation-dialog").showModal();
    renderValidationReport();
  }
  if (action === "closeValidation") document.querySelector("#validation-dialog")?.close();
  if (action === "copyDiagnostics") copyDiagnostics();
  if (action === "downloadDiagnostics") downloadDiagnostics();
  if (action === "downloadDiagnosticReport") downloadDiagnosticReport();
  if (action === "clearDiagnostics") { diagnostics.length = 0; addDiagnostic("info", "Diagnostic log cleared."); }
  if (action === "openWmmxGenerator") document.querySelector("#wmmx-generator-dialog").showModal();
  if (action === "closeWmmxGenerator") document.querySelector("#wmmx-generator-dialog")?.close();
  if (action === "chooseConstantsFile") document.querySelector("#module-constants-file").click();
  if (action === "downloadWmmxFragments") downloadWmmxFragments();
  if (action === "openInspectorWindow") openInspectorWindow(event.target.closest("[data-record-id]")?.dataset.recordId);
  if (action === "closeInspectorWindow") closeInspectorWindow(event.target.closest("[data-record-id]")?.dataset.recordId);
  if (action === "showRecordInList") showRecordInDataList(event.target.closest("[data-record-id]")?.dataset.recordId);
  if (action === "removeGroupedRecord") removeGroupedWindowRecord(event.target.closest("[data-window-id]")?.dataset.windowId, event.target.closest("[data-record-id]")?.dataset.recordId);
  if (action === "openWindowManager") { renderWindowManager(); document.querySelector("#windows-dialog").showModal(); }
  if (action === "openEmptyInspectorWindow") openRecordWindow([]);
  if (action === "closeWindowManager") document.querySelector("#windows-dialog")?.close();
  if (action === "closeInspectorWindows") closeInspectorWindows();
  if (action === "cascadeInspectorWindows") arrangeInspectorWindows("cascade");
  if (action === "tileInspectorWindowsHorizontal") arrangeInspectorWindows("horizontal");
  if (action === "tileInspectorWindowsVertical") arrangeInspectorWindows("vertical");
  if (action === "focusInspectorWindow") inspectorWindows.get(event.target.closest("[data-record-id]")?.dataset.recordId)?.dialog.focus();
  if (action === "resetField") {
    const path = JSON.parse(event.target.closest("[data-reset-path]").dataset.resetPath);
    if (editorSession?.resetField(path)) { refreshInspector(); updateEditorControls(); }
  }
  if (action === "resetPanelWidths") { panelWidths.left = 230; panelWidths.right = 320; applyPanelWidths(); }
  if (action === "runTool") runTool(event.target.closest("[data-tool-id]")?.dataset.toolId);
  if (action === "runExporter") runExporter(event.target.closest("[data-exporter-id]")?.dataset.exporterId);
  if (action === "chooseModuleDictionary") document.querySelector("#module-dictionary-file").click();
  if (action === "exportModuleDictionary") exportInspectedModuleDictionary();
  if (action === "exportModuleWmmx") exportInspectedModuleWmmx();
  if (action === "reanalyzeModule") reanalyzeActiveModule();
  if (action === "cancelModuleAnalysis") cancelModuleAnalysis();
  if (action === "clearModuleAnalysisCache") { moduleAnalysisCache.clear(); setModuleIntelligenceStatus("In-memory module analysis cache cleared."); }
  if (action === "applyModuleOverride") applyModuleDictionaryOverride();
  if (action === "undoModuleOverride") moveModuleDictionaryOverrideHistory(-1);
  if (action === "redoModuleOverride") moveModuleDictionaryOverrideHistory(1);
});
const startProgress = createOperationProgress(document.querySelector("#operation-progress"), key => translate(key, uiLocale));
document.querySelector("#undo-action").addEventListener("click", () => applyHistory("undo"));
document.querySelector("#redo-action").addEventListener("click", () => applyHistory("redo"));
document.querySelector("#reset-action").addEventListener("click", resetChanges);
document.querySelector("#export-save").addEventListener("click", exportSave);
document.querySelector("#module-constants-file").addEventListener("change", generateWmmxFile);
document.querySelector("#module-metadata-file").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (file && store.get("showWelcome")) await stageUploadMetadataFile(file);
  else if (file) await readModuleMetadataFile(file);
  event.target.value = "";
});
document.querySelector("#module-dictionary-file").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > MODULE_DICTIONARY_LIMITS.maxImportBytes) throw new Error("ModuleDictionary JSON exceeds the 48 MiB import limit.");
    const source = activeModule;
    const imported = importModuleDictionary(await file.text());
    if (activeModule !== source) throw new Error(translate("dialog.comparisonModuleChanged"));
    importedModuleDictionary = imported.dictionary;
    moduleInspectorDictionary = imported.dictionary;
    renderModuleIntelligence();
    if (imported.diagnostics.length) document.querySelector("#module-intelligence-status").append(` · ${imported.diagnostics.length} import diagnostic(s)`);
  } catch (error) { setModuleIntelligenceStatus(`Dictionary import failed: ${error.message}`); }
  event.target.value = "";
});
document.querySelector("#sort-mode").addEventListener("change", (event) => { store.set("sortMode", event.target.value); dataList.scrollTop = 0; store.set("listStart", 0); queueMicrotask(updateListWindow); });
document.querySelector("#player-inventory-sort").addEventListener("change", (event) => store.set("playerInventorySort", event.target.value));
document.querySelector("#module-dictionary-section").addEventListener("change", renderModuleIntelligence);
document.querySelector("#module-dictionary-search").addEventListener("input", renderModuleIntelligence);
document.querySelector("#tools-dialog").addEventListener("close", () => {
  if (saveComparisonAbortController) cancelSaveComparison();
  cleanupExtensionPanels?.(); cleanupExtensionPanels = null;
});
const dataList = document.querySelector(".data-list");
function updateListWindow() {
  const rowHeight = 39, overscan = 8;
  const start = Math.max(0, Math.floor(dataList.scrollTop / rowHeight) - overscan);
  const count = Math.ceil(dataList.clientHeight / rowHeight) + overscan * 2;
  if (store.get("listStart") !== start || store.get("listCount") !== count) store.batch(() => { store.set("listStart", start); store.set("listCount", count); });
  const total = store.get("visibleRows").length;
  const rendered = Math.min(count, Math.max(0, total - start));
  document.querySelector("#list-spacer-before").style.height = `${start * rowHeight}px`;
  document.querySelector("#list-spacer-after").style.height = `${Math.max(0, total - start - rendered) * rowHeight}px`;
}
dataList.addEventListener("scroll", updateListWindow, { passive: true });
window.addEventListener("resize", updateListWindow);
document.addEventListener("input", (event) => {
  if (event.target.matches(".entity-reference-search")) {
    delete event.target.dataset.entityReferenceValue;
    updateReferenceSuggestions(event.target);
  }
  if (event.target.matches(".search-field input")) {
    dataList.scrollTop = 0;
    store.set("listStart", 0);
    queueMicrotask(updateListWindow);
  }
});
document.addEventListener("focusin", (event) => {
  if (event.target.matches(".entity-reference-search")) updateReferenceSuggestions(event.target);
});
document.addEventListener("keydown", (event) => {
  if (!event.target.matches(".entity-reference-search")) return;
  const list = event.target.closest(".entity-reference-control")?.querySelector('[role="listbox"]');
  if (event.key === "Escape") { if (list) list.hidden = true; event.target.setAttribute("aria-expanded", "false"); }
  if (event.key === "Enter" && list && !list.hidden) {
    const option = list.querySelector("[data-ref-option]");
    if (option) { event.preventDefault(); option.click(); }
  }
});
document.addEventListener("dragstart", (event) => {
  const row = event.target.closest(".data-row");
  if (!row || !event.dataTransfer) return;
  event.dataTransfer.setData("application/x-warbender-record", row.dataset.itemId);
  event.dataTransfer.effectAllowed = "link";
});
updateListWindow();
function updateSelectionControls() {
  const ids = store.get("selectedRecordIds");
  const button = document.querySelector("#open-selected-records");
  button.disabled = ids.length < 2;
  button.textContent = translate("panel.openSelectedCount", "en", { count: ids.length });
  button.title = translate("hint.selectMultiple");
}
updateSelectionControls();

function applyTheme(mode) {
  const dark = mode === "dark" || mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches;
  document.body.classList.toggle("dark", dark);
  try { localStorage.setItem("warbender-theme", mode); } catch { /* Storage can be unavailable in file contexts. */ }
}
let savedTheme = "system";
try { savedTheme = localStorage.getItem("warbender-theme") || "system"; } catch { /* Storage can be unavailable in file contexts. */ }
applyTheme(savedTheme);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  try { if (localStorage.getItem("warbender-theme") === "system") applyTheme("system"); } catch { /* Storage can be unavailable in file contexts. */ }
});
document.querySelector("#theme-setting").addEventListener("change", (event) => applyTheme(event.target.value));
function openSettings() {
  let mode = "system";
  try { mode = localStorage.getItem("warbender-theme") || "system"; } catch { /* Storage can be unavailable in file contexts. */ }
  document.querySelector("#theme-setting").value = mode;
  document.querySelector("#settings-dialog").showModal();
}

const panelWidths = { left: 230, right: 320 };
try {
  const stored = JSON.parse(localStorage.getItem("warbender-panel-widths") || "{}");
  if (Number.isFinite(stored.left)) panelWidths.left = Math.max(150, Math.min(400, stored.left));
  if (Number.isFinite(stored.right)) panelWidths.right = Math.max(240, Math.min(600, stored.right));
} catch { /* Storage may be disabled in file contexts. */ }
function applyPanelWidths() {
  document.documentElement.style.setProperty("--left-width", `${panelWidths.left}px`);
  document.documentElement.style.setProperty("--right-width", `${panelWidths.right}px`);
  document.querySelector('[data-resize-panel="left"]')?.setAttribute("aria-valuenow", String(panelWidths.left));
  document.querySelector('[data-resize-panel="right"]')?.setAttribute("aria-valuenow", String(panelWidths.right));
  try { localStorage.setItem("warbender-panel-widths", JSON.stringify(panelWidths)); } catch { /* Storage may be disabled in file contexts. */ }
}
applyPanelWidths();
for (const handle of document.querySelectorAll("[data-resize-panel]")) {
  handle.addEventListener("pointerdown", (event) => { handle.setPointerCapture(event.pointerId); handle.dataset.dragging = "true"; });
  handle.addEventListener("pointermove", (event) => {
    if (handle.dataset.dragging !== "true") return;
    const bounds = document.querySelector(".workspace").getBoundingClientRect();
    if (handle.dataset.resizePanel === "left") panelWidths.left = Math.round(Math.max(150, Math.min(400, event.clientX - bounds.left)));
    else panelWidths.right = Math.round(Math.max(240, Math.min(600, bounds.right - event.clientX)));
    applyPanelWidths();
  });
  const stopResize = () => { delete handle.dataset.dragging; };
  handle.addEventListener("pointerup", stopResize); handle.addEventListener("pointercancel", stopResize);
  handle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const side = handle.dataset.resizePanel;
    panelWidths[side] = Math.max(side === "left" ? 150 : 240, Math.min(side === "left" ? 400 : 600, panelWidths[side] + direction * (side === "left" ? 1 : -1) * 10));
    applyPanelWidths();
  });
}

document.querySelector("#save-file").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (store.get("showWelcome")) {
    pendingSaveFile = file ?? null;
    document.querySelector("#upload-save-name").textContent = file ? `${file.name} (${file.size.toLocaleString()} bytes)` : translate("panel.noUploadSave");
    document.querySelector("#add-save-entry").disabled = !pendingSaveFile;
    if (file && !pendingModuleFiles) store.set("status", "Save selected. Add it now to read its header, then attach the matching module to decode the body.");
  } else await readSaveFile(file);
  event.target.value = "";
});
async function readSaveFile(file) {
  if (!file) return;
  try { validateSaveFileSize(file.size); }
  catch (error) { showError(error); return; }
  if (!await confirmSwitch(editorSession)) return;
  const readRequestGeneration = ++saveReadRequestGeneration;
  const generation = beginModuleAnalysisRequest();
  const reading = startProgress("file", () => { ++saveReadRequestGeneration; cancelled(); });
  try {
    const selectedBytes = new Uint8Array(await file.arrayBuffer());
    reading.finish();
    const stale = () => readRequestGeneration !== saveReadRequestGeneration || generation !== moduleAnalysisGeneration;
    if (stale()) return;
    const record = createLibraryRecord(selectedBytes, file.name, store.get("moduleName"), activeModuleFiles ?? {}, activeMetadataText);
    const prepared = await prepareReplacement(selectedBytes, activeModule, activeMetadataText);
    if (stale()) return;
    await putSaveRecord(record);
    const entries = await listSaveRecords();
    if (stale()) return;
    setSaveAddress(record.id);
    savedRecords = entries;
    activeSaveId = record.id;
    activeSaveVersion = "original";
    activeSaveRecord = record;
    refreshSavedLibraryUI();
    await displaySaveBytes(selectedBytes, file.name, prepared);
  } catch (error) { if (generation === moduleAnalysisGeneration) showError(error); }
  finally { reading.finish(); }
}
async function displaySaveBytes(selectedBytes, fileName, prepared) {
  try {
    closeManagementViews();
    beginSaveSelection();
    activeRawInterpretation = null;
    closeInspectorWindows();
    saveBytes = selectedBytes;
    resolverContextManager.clear();
    game = null;
    activeProfileEvaluation = null;
    editorSession = null;
    refreshPlayerViewModel();
    unsubscribeEditor?.(); unsubscribeEditor = null;
    selectedRecordPath = null;
    const { header } = parseSaveHeader(saveBytes);
    const headerHex = [...saveBytes.subarray(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join(" ").toUpperCase();
    store.batch(() => {
      store.set("hasFile", true); store.set("fileName", fileName);
      store.set("fileSize", `${selectedBytes.byteLength.toLocaleString()} bytes`); store.set("headerHex", headerHex);
      store.set("magicText", `WRDR (0x${(header.magic_number >>> 0).toString(16).toUpperCase()})`);
      store.set("version", String(header.game_version)); store.set("saveName", header.savegame_name.value ?? "(unreadable text)");
      store.set("playerName", header.player_name.value ?? "(unreadable text)"); store.set("playerLevel", String(header.player_level));
      store.set("saveDate", String(header.date.value)); store.set("showWelcome", false);
      store.set("showData", false); store.set("showSummary", true); store.set("parsed", false); store.set("summaryMessage", activeModule ? "Header parsed. The selected module is decoding the save body." : "Header parsed. Checking whether the save body has one safe module-independent layout.");
      store.set("parseMessage", "The file is held in browser memory. No data is uploaded.");
      store.set("status", activeModule ? "Parsing save with selected module…" : strings.headerStatus);
      store.set("validation", "Not checked");
    });
    validationIssues = [];
    addDiagnostic("info", `Save header read: ${fileName} (${selectedBytes.byteLength.toLocaleString()} bytes, game version ${header.game_version}).`);
    parseLoadedSave(prepared);
  } catch (error) { showError(error); }
}

document.querySelector("#module-files-manual").addEventListener("change", async (event) => {
  const files = [...(event.target.files ?? [])];
  const isUploadStage = store.get("showWelcome");
  if (isUploadStage && files.length) document.querySelector("#add-save-entry").disabled = true;
  try {
    if (isUploadStage) await stageUploadModuleFiles(files);
    else await readModuleFiles(files);
  } finally {
    if (isUploadStage) document.querySelector("#add-save-entry").disabled = !pendingSaveFile;
    event.target.value = "";
  }
});
async function analyzeModuleFiles(texts, { metadataText = null, generation = ++moduleAnalysisGeneration } = {}) {
  if (generation !== moduleAnalysisGeneration) return { stale: true };
  moduleAnalysisAbortController?.abort();
  const abortController = new AbortController();
  moduleAnalysisAbortController = abortController;
  const progress = startProgress("module", () => { cancelModuleAnalysis(); cancelled(); });
  const files = Object.fromEntries(texts);
  if (metadataText !== null && !Object.keys(files).some((name) => name.toLowerCase().endsWith(".wmmx"))) files["selected.wmmx"] = metadataText;
  try {
    setModuleIntelligenceStatus("Fingerprinting selected module files in the worker…");
    const fingerprintResponse = await fingerprintModuleInWorker(files, { signal: abortController.signal });
    if (generation !== moduleAnalysisGeneration) return { ok: false, stale: true, missing: [], module: null };
    if (!fingerprintResponse.ok) throw new Error(fingerprintResponse.error?.message ?? "Module fingerprint failed in the worker.");
    const fingerprint = fingerprintResponse.fingerprint;
    const profileVersion = gameProfileRegistry.list().map(({ id, version }) => `${id}@${version}`).sort().join(",");
    const cacheKey = createModuleAnalysisCacheKey({ fingerprint, profileVersion, engineRegistryVersion: MODULE_OPCODE_ANALYSIS_VERSION });
    let module = moduleAnalysisCache.get(cacheKey);
    if (!module) {
      setModuleIntelligenceStatus("Parsing and analyzing module tables in the worker…");
      const response = await parseModuleInWorker(files, { signal: abortController.signal, onProgress: progress.update });
      if (generation !== moduleAnalysisGeneration) return { ok: false, stale: true, missing: [], module: null };
      if (!response.ok) throw new Error(response.error?.message ?? "Module analysis failed in the worker.");
      if (response.fingerprint !== fingerprint) throw new Error("Module changed while it was being analyzed; retry the module selection.");
      module = response.module;
      moduleAnalysisCache.set(cacheKey, module, response.cacheBytes);
    }
    if (generation !== moduleAnalysisGeneration) return { ok: false, stale: true, missing: [], module: null };
    const sourceMetadataText = Object.entries(files).find(([name]) => name.toLowerCase().endsWith(".wmmx"))?.[1] ?? null;
    module.metadata = sourceMetadataText === null ? null : parseWmmx(sourceMetadataText, module.entities);
    module.dictionary = createModuleDictionary({ entities: module.entities, metadata: module.metadata, moduleName: module.settings?.module_name ?? null, generatedDictionary: module.unifiedDictionary });
    module.fingerprint = fingerprint;
    return { ok: true, stale: false, missing: [], module, metadata: module.metadata, files };
  } catch (error) {
    if (generation !== moduleAnalysisGeneration || error?.name === "AbortError") return { ok: false, stale: true, missing: [], module: null };
    throw error;
  } finally {
    progress.finish();
    if (moduleAnalysisAbortController === abortController) moduleAnalysisAbortController = null;
  }
}
let replacementController = null;
function beginModuleAnalysisRequest() {
  activeExportController?.abort();
  replacementController?.abort();
  moduleAnalysisAbortController?.abort();
  return ++moduleAnalysisGeneration;
}
function cancelModuleAnalysis() {
  if (!moduleAnalysisAbortController) { setModuleIntelligenceStatus("No module analysis is running."); return; }
  moduleAnalysisAbortController.abort();
  moduleAnalysisAbortController = null;
  moduleAnalysisGeneration += 1;
  setModuleIntelligenceStatus("Module analysis cancelled. The active module and save were not changed.");
}
async function reanalyzeActiveModule() {
  if (!activeModule || !activeModuleFiles) { setModuleIntelligenceStatus("Load a compiled module before reanalyzing."); return; }
  const generation = beginModuleAnalysisRequest();
  try {
    const parsed = await analyzeModuleFiles(new Map(Object.entries(activeModuleFiles)), { generation });
    if (parsed.stale) return;
    resolverContextManager.clear();
    activeModule = parsed.module;
    activeModuleFiles = parsed.files;
    activeMetadataText = Object.entries(parsed.files).find(([name]) => name.toLowerCase().endsWith(".wmmx"))?.[1] ?? null;
    if (game) {
      activeProfileEvaluation = gameProfileRegistry.evaluate({ profileId: "native", game, module: activeModule, metadata: activeModule.metadata });
      resolverContextManager.activate({ game, module: activeModule, metadata: activeModule.metadata, profileEvaluation: activeProfileEvaluation });
    }
    refreshModuleInspectorDictionary();
    refreshPlayerViewModel();
    setModuleIntelligenceStatus("Module analysis refreshed. Save data and edit history were preserved.");
  } catch (error) { setModuleIntelligenceStatus(`Module reanalysis failed: ${error.message}`); }
}
const modulePicker = createModulePicker({
  t: key => translate(key, uiLocale),
  begin: beginModuleAnalysisRequest,
  current: generation => generation === moduleAnalysisGeneration,
  report: message => store.set("status", message),
  error: showError,
  selectFiles(name, files) {
    pendingModuleName = name;
    pendingModuleFiles = files;
    document.querySelector("#upload-module-name").textContent = name ?? translate("panel.noUploadModule");
    const metadata = document.querySelector("#select-module-metadata");
    metadata.hidden = !files;
    metadata.textContent = translate(files?.["selected.wmmx"] ? "toolbar.replaceMetadata" : "toolbar.selectMetadata");
    document.querySelector("#add-save-entry").disabled = !pendingSaveFile;
  },
});

const openModuleDialog = createBindingDialog({
  t: key => translate(key, uiLocale),
  error: showError,
  async updated() {
    modulePicker.reset();
    await modulePicker.refresh();
    savedRecords = await listSaveRecords();
    refreshSavedLibraryUI();
    store.set("status", translate("library.updated", uiLocale));
  },
});
document.querySelector("#manage-modules").addEventListener("click", () => openModuleDialog());

async function stageUploadModuleFiles(files, moduleName = null) {
  if (!files.length) return;
  const generation = beginModuleAnalysisRequest();
  const progress = startProgress("file", () => { beginModuleAnalysisRequest(); cancelled(); });
  try {
    const texts = new Map();
    const selected = selectModuleFiles(files);
    for (const file of selected) {
      const name = file.name.toLowerCase();
      texts.set(name, decodeModuleText(name, new Uint8Array(await file.arrayBuffer())));
      if (generation !== moduleAnalysisGeneration) return;
      progress.update({ phase: "file", done: texts.size, total: selected.length });
    }
    const parsed = await analyzeModuleFiles(texts, { generation });
    if (parsed.stale) return;
    if (!parsed.ok) throw new Error(`Module folder is missing: ${parsed.missing.join(", ")}`);
    pendingModuleFiles = Object.fromEntries(texts);
    pendingModuleName = moduleName ?? files.find((file) => file.webkitRelativePath)?.webkitRelativePath.split("/")[0] ?? parsed.module.settings?.module_name ?? "Selected module";
    modulePicker.stage(pendingModuleName, pendingModuleFiles);
    const metadataFile = files.find((file) => file.name.toLowerCase().endsWith(".wmmx"));
    document.querySelector("#upload-module-name").textContent = `${pendingModuleName} · ${texts.size} required/metadata file(s)`;
    document.querySelector("#select-module-metadata").hidden = Boolean(parsed.module.metadata);
    document.querySelector("#add-save-entry").disabled = !pendingSaveFile;
    const statusMessage = `Module ready: ${pendingModuleName}${metadataFile ? ` with ${metadataFile.name}` : ""}. Use Save module or add a save.`;
    store.set("status", statusMessage);
    addDiagnostic("info", statusMessage);
  } catch (error) {
    if (generation !== moduleAnalysisGeneration) return;
    modulePicker.reset();
    document.querySelector("#upload-module-name").textContent = translate("panel.noUploadModule");
    document.querySelector("#add-save-entry").disabled = true;
    showError(error);
  } finally { progress.finish(); }
}

async function stageUploadMetadataFile(file) {
  const generation = beginModuleAnalysisRequest();
  try {
    if (!pendingModuleFiles) throw new Error("Select the module text files before its WMMX metadata.");
    const name = file.name.toLowerCase();
    if (!name.endsWith(".wmmx")) throw new Error("Choose one .wmmx metadata file.");
    const metadataText = decodeModuleText(name, new Uint8Array(await file.arrayBuffer()));
    const moduleTexts = new Map(Object.entries(pendingModuleFiles));
    for (const existing of [...moduleTexts.keys()]) if (existing.endsWith(".wmmx")) moduleTexts.delete(existing);
    moduleTexts.set(name, metadataText);
    const parsed = await analyzeModuleFiles(moduleTexts, { generation });
    if (parsed.stale) return;
    pendingModuleFiles = Object.fromEntries(moduleTexts);
    modulePicker.stage(pendingModuleName, pendingModuleFiles);
    document.querySelector("#upload-module-name").textContent = `${pendingModuleName} · WMMX ${file.name}`;
    document.querySelector("#select-module-metadata").hidden = false;
    document.querySelector("#select-module-metadata").textContent = translate("toolbar.replaceMetadata");
    document.querySelector("#add-save-entry").disabled = !pendingSaveFile;
    store.set("status", `WMMX metadata ready: ${file.name}.`);
  } catch (error) { showError(error); }
}

function makeSaveId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16); crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function createLibraryRecord(bytes, fileName, moduleName, moduleFiles, metadataText) {
    const { header } = parseSaveHeader(bytes);
    return {
      id: makeSaveId(), fileName: fileName, originalBytes: cloneBytes(bytes), modifiedBytes: null,
      moduleName, moduleFiles,
      metadataText,
      saveName: header.savegame_name.value ?? "", playerName: header.player_name.value ?? "",
      gameVersion: header.game_version, createdAt: Date.now(), updatedAt: Date.now(),
    };
}

async function addSaveToLibrary() {
  if (uploadInProgress || !pendingSaveFile || document.querySelector("#stored-module").disabled) return;
  uploadInProgress = true;
  const file = pendingSaveFile;
  const moduleFiles = pendingModuleFiles ?? {};
  const moduleName = pendingModuleName ?? "No module selected";
  let stopped = false;
  const reading = startProgress("file", () => { stopped = true; cancelled(); });
  const button = document.querySelector("#add-save-entry"); button.disabled = true;
  try {
    validateSaveFileSize(file.size);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (stopped || file !== pendingSaveFile) return;
    reading.finish();
    const metadata = Object.entries(moduleFiles).find(([name]) => name.endsWith(".wmmx"))?.[1] ?? null;
    const record = createLibraryRecord(bytes, file.name, moduleName, moduleFiles, metadata);
    await putSaveRecord(record);
    savedRecords = await listSaveRecords(); refreshSavedLibraryUI();
    pendingSaveFile = null; modulePicker.reset();
    await modulePicker.refresh();
    document.querySelector("#upload-save-name").textContent = translate("panel.noUploadSave");
    document.querySelector("#upload-module-name").textContent = translate("panel.noUploadModule");
    navigateToSavedVersion(record.id, "original", true);
  } catch (error) { showError(error); button.disabled = false; }
  finally { reading.finish(); uploadInProgress = false; button.disabled = !pendingSaveFile; }
}

function refreshSavedLibraryUI() {
  const select = document.querySelector("#save-version-select");
  const current = activeSaveId ? `${activeSaveId}|${activeSaveVersion}` : "";
  select.replaceChildren(new Option(translate(savedRecords.length ? "toolbar.selectSavedGame" : "toolbar.noSaves"), ""));
  const list = document.querySelector("#saved-game-list"); list.replaceChildren();
  for (const record of savedRecords) {
    const originalValue = `${record.id}|original`;
    select.add(new Option(`${record.fileName} · Original`, originalValue));
    const hasModified = Boolean(record.hasModifiedSave || record.modifiedBytes);
    if (hasModified) select.add(new Option(`${record.fileName} · Modified`, `${record.id}|modified`));
    const entry = document.createElement("article"); entry.className = "saved-game-entry";
    const title = document.createElement("span"); title.textContent = `${record.fileName}${record.playerName ? ` · ${record.playerName}` : ""}`;
    const versions = document.createElement("span"); versions.className = "saved-game-versions";
    for (const version of hasModified ? ["original", "modified"] : ["original"]) {
      const button = document.createElement("button"); button.type = "button"; button.dataset.uiAction = "selectSavedVersion";
      button.dataset.saveId = record.id; button.dataset.saveVersion = version; button.textContent = version === "original" ? "Original" : "Modified";
      versions.append(button);
    }
    if (Object.hasOwn(record, "moduleId")) {
      const binding = document.createElement("button");
      binding.type = "button";
      binding.textContent = translate("library.change", uiLocale);
      binding.addEventListener("click", () => openModuleDialog(record));
      versions.append(binding);
      if (record.moduleId) title.textContent += ` · ${record.moduleName} · ${record.moduleId.slice(0, 12)}`;
    }
    const remove = document.createElement("button"); remove.type = "button"; remove.dataset.uiAction = "deleteSavedEntry";
    remove.dataset.saveId = record.id; remove.textContent = translate("panel.removeSave"); remove.title = translate("panel.removeSaveHint");
    entry.append(title, versions, remove); list.append(entry);
  }
  select.add(new Option(translate("toolbar.manageSaves"), "library"));
  document.querySelector("#library-empty-message").hidden = savedRecords.length > 0;
  select.value = current && [...select.options].some((option) => option.value === current) ? current : "";
}

async function navigateToSavedVersion(id, version = "original", replace = false) {
  if (!await confirmSwitch(editorSession)) return;
  await openSavedVersion(id, version, replace);
}

async function openSavedVersion(id, version = "original", replace = true) {
  if (!id) return;
  const generation = beginModuleAnalysisRequest();
  store.set("status", "Loading saved game from this browser…");
  try {
    const record = await getSaveRecord(id);
    if (generation !== moduleAnalysisGeneration) return;
    if (!record) throw new Error("This saved game is no longer in the browser library.");
    if (version === "modified" && !record.modifiedBytes) version = "original";
    const moduleFiles = record.moduleFiles ?? {};
    const hasCompleteModule = REQUIRED_MODULE_FILES.every((name) => Object.keys(moduleFiles).some((selected) => selected.toLowerCase() === name));
    let moduleResult = null;
    if (hasCompleteModule) {
      moduleResult = await analyzeModuleFiles(new Map(Object.entries(moduleFiles)), { metadataText: record.metadataText, generation });
      if (moduleResult.stale) return;
      if (!moduleResult.ok) throw new Error(`Stored module is invalid: ${moduleResult.missing.join(", ")}`);
    }
    const data = version === "modified" ? record.modifiedBytes : record.originalBytes;
    const bytes = new Uint8Array(data).slice(); // Worker transfer detaches the parsing buffer.
    parseSaveHeader(bytes);
    const prepared = await prepareReplacement(bytes, moduleResult?.module, record.metadataText);
    if (generation !== moduleAnalysisGeneration) return false;
    if (replace !== null) setSaveAddress(record.id, version, replace);
    resolverContextManager.clear();
    activeSaveId = record.id; activeSaveVersion = version; activeSaveRecord = record; activeModule = moduleResult?.module ?? null; activeModuleFiles = moduleResult?.files ?? null; activeRawInterpretation = null;
    refreshModuleInspectorDictionary({ resetOverrides: true });
    activeMetadataText = activeModule ? record.metadataText ?? null : null;
    document.querySelector("#select-module-metadata").hidden = !activeModule || Boolean(activeModule.metadata);
    store.set("moduleName", activeModule ? record.moduleName : "No module selected"); store.set("moduleReady", Boolean(activeModule));

    refreshSavedLibraryUI();
    addDiagnostic("info", `Opened saved entry ${record.id} (${version}).`);
    await displaySaveBytes(bytes, version === "modified" ? (record.modifiedFileName ?? record.fileName.replace(/\.sav$/i, "") + "-edited.sav") : record.fileName, prepared);
    return true;
  } catch (error) {
    if (generation !== moduleAnalysisGeneration) return;
    refreshSavedLibraryUI();
    showError(error);
    return false;
  }
}

function removeSavedEntry(id) {
  const record = savedRecords.find((entry) => entry.id === id);
  if (!record) return;
  pendingSavedEntryDeletionId = id;
  document.querySelector("#delete-save-name").textContent = record.fileName;
  document.querySelector("#delete-save-dirty-warning").hidden = !(activeSaveId === id && editorSession?.isDirty);
  document.querySelector("#delete-save-status").textContent = "";
  const dialog = document.querySelector("#delete-save-dialog");
  if (!dialog?.open) dialog?.showModal();
  document.querySelector("#cancel-delete-save")?.focus();
}

async function confirmRemoveSavedEntry() {
  const id = pendingSavedEntryDeletionId;
  if (!id) return;
  const confirm = document.querySelector("#confirm-delete-save");
  const cancel = document.querySelector("#cancel-delete-save");
  const status = document.querySelector("#delete-save-status");
  if (confirm) confirm.disabled = true;
  if (cancel) cancel.disabled = true;
  status.textContent = translate("dialog.removingSave");
  try {
    await deleteSaveRecord(id);
    savedRecords = await listSaveRecords();
    refreshSavedLibraryUI();
    if (activeSaveId === id) {
      resetToLibrary();
    }
    document.querySelector("#delete-save-dialog")?.close();
  } catch (error) {
    status.textContent = `${translate("dialog.removeSaveFailed")} ${error.message}`;
    if (confirm) confirm.disabled = false;
    if (cancel) cancel.disabled = false;
  }
}

function startSaveLibrary() {
  const params = new URL(location.href).searchParams;
  const id = params.get("save"), version = params.get("version") === "modified" ? "modified" : "original";
  void modulePicker.refresh().catch(showError);
  listSaveRecords().then((records) => {
    savedRecords = records; refreshSavedLibraryUI();
    if (id) void openSavedVersion(id, version);
    if (records.some(record => !Object.hasOwn(record, "moduleId"))) {
      void migrateLegacySaves().then(listSaveRecords).then(entries => { savedRecords = entries; refreshSavedLibraryUI(); return modulePicker.refresh(); }).catch(showError);
    }
  }).catch(showError);
}

const setSaveAddress = createSaveHistory(window, async params => {
  if (!await confirmSwitch(editorSession)) return false;
  const id = params.get("save");
  if (id) return openSavedVersion(id, params.get("version") === "modified" ? "modified" : "original", null);
  resetToLibrary(false);
  return true;
});

document.querySelector("#save-version-select").addEventListener("change", (event) => {
  const value = event.target.value;
  refreshSavedLibraryUI();
  if (!value) return;
  if (value === "library") { void openSaveLibraryScreen(); return; }
  const [id, version] = value.split("|");
  void navigateToSavedVersion(id, version);
});

async function openSaveLibraryScreen() {
  if (await confirmSwitch(editorSession)) resetToLibrary();
}

function resetToLibrary(pushHistory = true) {
  beginModuleAnalysisRequest();
  beginSaveSelection();
  ++activeParseGeneration;
  closeManagementViews();
  closeInspectorWindows();
  clearProperties();
  activeMetadataText = null;
  activeRawInterpretation = null;
  activeProfileEvaluation = null;
  activeSaveId = null; activeSaveVersion = "original"; activeSaveRecord = null; activeModule = null; activeModuleFiles = null;
  resolverContextManager.clear();
  saveBytes = null; game = null; editorSession = null;
  unsubscribeEditor?.(); unsubscribeEditor = null;
  modulePicker.reset();
  void modulePicker.refresh().catch(showError);
  if (pushHistory) setSaveAddress(null);
  store.batch(() => {
    store.set("showWelcome", true); store.set("showData", false); store.set("showSummary", false);
    store.set("hasFile", false); store.set("moduleName", "No module selected");
    store.set("parsed", false); store.set("moduleReady", false); store.set("status", "Choose a save and module files to add another game.");
  });
  refreshSavedLibraryUI();
}

async function attachModule(texts, moduleName, generation) {
  const result = await analyzeModuleFiles(texts, { generation });
  if (result.stale) return;
  if (!result.ok) throw new Error(`Module folder is missing: ${result.missing.join(", ")}`);
  const moduleFiles = result.files;
  const metadataText = Object.entries(moduleFiles).find(([name]) => name.endsWith(".wmmx"))?.[1] ?? null;
  const record = activeSaveRecord;
  const prepared = await prepareReplacement(saveBytes, result.module, metadataText);
  if (generation !== moduleAnalysisGeneration) return;
  if (record) {
    const moduleId = await storeModule(moduleName, moduleFiles, metadataText);
    if (generation !== moduleAnalysisGeneration) return;
    if (moduleId !== record.moduleId) {
      await changeModuleBindings({ previousId: record.moduleId, targetId: moduleId, saveIds: [record.id] });
      const entries = await listSaveRecords();
      if (generation !== moduleAnalysisGeneration) return;
      savedRecords = entries;
    }
    Object.assign(record, { moduleName, moduleId, moduleFiles, metadataText });
    refreshSavedLibraryUI();
  }
  closeInspectorWindows();
  resolverContextManager.clear();
  activeModule = result.module;
  activeModuleFiles = moduleFiles;
  activeMetadataText = metadataText;
  activeRawInterpretation = null;
  activeProfileEvaluation = null;
  refreshModuleInspectorDictionary({ resetOverrides: true });
  const metadata = document.querySelector("#select-module-metadata");
  metadata.hidden = false;
  metadata.textContent = translate(activeModule.metadata ? "toolbar.replaceMetadata" : "toolbar.selectMetadata");
  store.set("moduleName", moduleName);
  store.set("moduleReady", true);
  store.set("status", `Module loaded: ${moduleName}.`);
  addDiagnostic("info", `Module loaded: ${moduleName}.`);
  refreshPlayerViewModel();
  if (saveBytes) parseLoadedSave(prepared);
  else updateEditorControls();
}

async function readModuleFiles(files, selectedModuleName = null) {
  if (!files.length || !await confirmSwitch(editorSession)) return;
  const generation = beginModuleAnalysisRequest();
  try {
    const texts = new Map();
    for (const file of selectModuleFiles(files)) {
      const name = file.name.toLowerCase();
      texts.set(name, decodeModuleText(name, new Uint8Array(await file.arrayBuffer())));
      if (generation !== moduleAnalysisGeneration) return;
    }
    const moduleName = selectedModuleName ?? files.find(file => file.webkitRelativePath)?.webkitRelativePath.split("/")[0] ?? "Selected module";
    await attachModule(texts, moduleName, generation);
  } catch (error) { if (generation === moduleAnalysisGeneration) showError(error); }
}

async function readModuleMetadataFile(file) {
  if (!activeModule) { showError(new Error("Select a module before its WMMX metadata.")); return; }
  const generation = beginModuleAnalysisRequest();
  try {
    const [selected] = selectModuleFiles([file]);
    if (!selected || !selected.name.toLowerCase().endsWith(".wmmx")) throw new Error("Choose one .wmmx metadata file.");
    const metadataText = decodeModuleText(selected.name, new Uint8Array(await selected.arrayBuffer()));
    if (generation !== moduleAnalysisGeneration || !await confirmSwitch(editorSession)) return;
    const moduleFiles = new Map(Object.entries(activeModuleFiles ?? {}));
    for (const existing of moduleFiles.keys()) if (existing.toLowerCase().endsWith(".wmmx")) moduleFiles.delete(existing);
    moduleFiles.set(selected.name.toLowerCase(), metadataText);
    await attachModule(moduleFiles, store.get("moduleName"), generation);
  } catch (error) { if (generation === moduleAnalysisGeneration) showError(error); }
}

document.addEventListener("dragover", (event) => {
  if ([...(event.dataTransfer?.types ?? [])].includes("Files")) {
    event.preventDefault();
    document.body.classList.add("file-dragging");
  }
});
document.addEventListener("dragleave", (event) => {
  if (!event.relatedTarget || event.relatedTarget === document.documentElement) document.body.classList.remove("file-dragging");
});
document.addEventListener("drop", async (event) => {
  if (![...(event.dataTransfer?.types ?? [])].includes("Files")) return;
  event.preventDefault();
  document.body.classList.remove("file-dragging");
  const file = [...(event.dataTransfer?.files ?? [])].find((entry) => entry.name.toLowerCase().endsWith(".sav"));
  if (!file) { showError(new Error("Drop a .sav file to open a save.")); return; }
  await readSaveFile(file);
});

// Keep a working editor and its original buffer intact until the next worker
// has finished verification. Only the candidate copy is transferred.
async function prepareReplacement(bytes, module, metadata) {
  if (!editorSession || !bytes) return null;
  const controller = new AbortController();
  replacementController = controller;
  const progress = startProgress("read", () => { beginModuleAnalysisRequest(); cancelled(); });
  const source = editorSession;
  const revision = source.pendingEdits;
  try {
    const moduleData = module ? createSaveWorkerModuleData(module, metadata) : null;
    const result = await processSaveInWorker(bytes.slice(), moduleData, controller.signal, progress.update);
    if (!result.ok || result.equal === false) throw new Error(result.error?.message ?? "Save verification failed.");
    const encode = edits => JSON.stringify(edits, (_key, item) => typeof item === "bigint" ? item + "n" : item);
    if (editorSession !== source || encode(source.pendingEdits) !== encode(revision)) {
      throw new Error("Edits changed during loading. Select the save again.");
    }
    return result;
  } finally {
    if (replacementController === controller) replacementController = null;
    progress.finish();
  }
}

async function parseLoadedSave(prepared = null) {
  if (!saveBytes) return;
  const bytes = saveBytes;
  const moduleAtStart = activeModule;
  const selectionGeneration = saveSelectionGeneration;
  const parseGeneration = ++activeParseGeneration;
  const moduleData = !prepared && moduleAtStart ? createSaveWorkerModuleData(moduleAtStart, activeMetadataText) : null;
  const progress = startProgress(prepared ? "render" : "read", prepared ? null : () => {
    resetToLibrary();
    cancelled();
  });
  saveBytes = null;
  store.set("status", "Parsing and verifying save in background…");
  try {
    const result = prepared ?? await processSaveInWorker(bytes, moduleData, saveTasks.signal, progress.update);
    if (selectionGeneration !== saveSelectionGeneration) return;
    saveBytes = new Uint8Array(result.buffer);
    if (parseGeneration !== activeParseGeneration || moduleAtStart !== activeModule) {
      parseLoadedSave();
      return;
    }
    if (!result.ok) throw new Error(result.error?.message ?? "The background parser failed.");
    if (result.rawOpaque) {
      activeRawInterpretation = null;
      store.batch(() => {
        store.set("showData", false); store.set("showSummary", true); store.set("parsed", false);
        store.set("summaryMessage", "The header is readable. The body is preserved exactly but its record boundaries are ambiguous without module tables.");
        store.set("parseMessage", `Module-independent parsing found no unique layout after ${result.candidatesTried ?? 0} bounded candidate(s) (${result.reason}). Attach the matching module to decode records.`);
        store.set("status", "Save body layout is ambiguous; exact bytes are preserved until a module is attached.");
        store.set("validation", "Body layout unresolved");
      });
      updateEditorControls();
      addDiagnostic("warning", `Module-independent raw parsing remained opaque (${result.reason}; ${result.candidatesTried ?? 0} candidates). Original save bytes were preserved.`);
      return;
    }
    progress.update({ phase: "render" });
    await new Promise(resolve => setTimeout(resolve, 20));
    if (selectionGeneration !== saveSelectionGeneration || parseGeneration !== activeParseGeneration) return;
    activeRawInterpretation = result.rawMode ? result.interpretation : null;
    presentParsedSave({ equal: result.equal, difference: result.difference, parsed: { game: result.game } }, result.validationIssues, activeRawInterpretation);
  } catch (error) {
    if (selectionGeneration !== saveSelectionGeneration) return;
    if (bytes.byteLength) saveBytes = bytes;
    showSaveParseError(error);
  } finally { progress.finish(); }
}

function presentParsedSave(check, issues, rawInterpretation = null) {
  try {
    game = check.parsed.game;
    store.set("inventoryActionPreview", null);
    store.set("inventoryActionMessage", "");
    try {
      activeProfileEvaluation = gameProfileRegistry.evaluate({ profileId: "native", game, module: activeModule, metadata: activeModule?.metadata ?? null });
      extensions.emit("profile:evaluated", activeProfileEvaluation.compatibility);
    } catch (error) {
      activeProfileEvaluation = null;
      addDiagnostic("warning", `Game Profile evaluation was unavailable; the save remains open with existing behavior. ${error.message}`);
    }
    validationIssues = issues;
    const moduleMismatch = validationIssues.some((issue) => issue.path !== "module" && issue.path !== "header.magic_number" && !issue.path.startsWith("SavedGame."));
    unsubscribeEditor?.(); unsubscribeEditor = null;
    const rawSchemaModule = rawInterpretation ? { entities: {}, settings: { dont_load_regular_troop_inventories: rawInterpretation.troopInventorySetting } } : null;
    const editorModule = activeModule ?? rawSchemaModule;
    editorSession = check.equal && !moduleMismatch && editorModule ? new EditorSession({ game, schema: savedGameSchema, schemas: allRecordSchemas,
      module: editorModule, initialValidation: validationIssues, skipSemanticValidation: Boolean(rawInterpretation),
      schemaContext: rawInterpretation ? { playerStackCount: rawInterpretation.playerStackCount, inferredFactionCount: rawInterpretation.inferredFactionCount } : {} }) : null;
    const resolverContext = resolverContextManager.activate({ game, module: activeModule ?? rawSchemaModule, metadata: activeModule?.metadata ?? null, profileEvaluation: activeProfileEvaluation });
    try {
      extensions.emit("resolver:ready", Object.freeze({ player: createPlayerResolver(resolverContext), inventory: createInventoryResolver(resolverContext) }));
    } catch (error) {
      addDiagnostic("warning", `A resolver listener failed; save parsing remains available. ${error.message}`);
    }
    if (editorSession) unsubscribeEditor = editorSession.subscribe((change) => {
      store.set("relationshipActionPreview", null);
      store.set("factionActionPreview", null);
      store.set("settlementActionPreview", null);
      store.set("bulkActionPreview", null);
      refreshPlayerViewModel();
      const changedPaths = change.paths ?? (change.path ? [change.path] : []);
      const historyReplay = change.type === "undo" || change.type === "redo";
      if (historyReplay || changedPaths.some((path) => String(path).startsWith("factions."))) {
        const source = Number(store.get("factionSourceDraft")), target = Number(store.get("factionTargetDraft"));
        const context = resolverContextManager.current;
        const pair = context && Number.isSafeInteger(source) && Number.isSafeInteger(target) ? createRelationshipResolver(context).getFactionRelation(source, target).value : null;
        if (pair?.sourceToTarget?.value !== undefined) store.set("factionRelationDraft", String(pair.sourceToTarget.value));
      }
      if (historyReplay || changedPaths.some((path) => String(path).startsWith("parties."))) {
        const selected = store.get("selectedRelationshipSettlement");
        if (selected?.value !== null && selected?.value !== undefined) store.set("settlementRelationDraft", String(selected.value));
      }
      updateEditorControls();
      try { extensions.emit("data:changed", change); }
      catch (error) { addDiagnostic("warning", `A data-change observer failed after the edit committed: ${error.message}`); }
      addDiagnostic("info", `${change.type}: ${change.path ?? "session"}${change.dirty ? " (unsaved changes)" : ""}; undo ${editorSession?.canUndo ? "available" : "empty"}.`);
    });
    const counts = categoryCounts(game);
    store.batch(() => {
      store.set("parsed", true); store.set("showData", true); store.set("showSummary", false); store.set("selectedCategory", "overview");
      store.set("relationshipSelectedCharacterId", ""); store.set("relationshipSelectedFactionId", ""); store.set("relationshipSelectedSettlementId", "");
      store.set("relationshipTab", "characters"); store.set("relationshipTabCharacters", true); store.set("relationshipTabFactions", false); store.set("relationshipTabSettlements", false);
      store.set("relationshipCharacterSearch", ""); store.set("relationshipFactionSearch", ""); store.set("relationshipSettlementSearch", "");
      store.set("relationshipActionPreview", null); store.set("relationshipActionMessage", ""); store.set("relationshipBaseDraft", "");
      store.set("factionSourceDraft", ""); store.set("factionTargetDraft", ""); store.set("factionRelationDraft", ""); store.set("factionActionPreview", null); store.set("factionActionMessage", ""); store.set("factionActionError", false);
      store.set("settlementRelationDraft", ""); store.set("settlementActionPreview", null); store.set("settlementActionMessage", ""); store.set("settlementActionError", false);
      store.set("bulkPlayerSelection", []); store.set("bulkCharacterSelection", []); store.set("bulkFactionSelection", []); store.set("bulkSettlementSelection", []); store.set("bulkActionPreview", null); store.set("bulkActionMessage", ""); store.set("bulkOperation", "set"); store.set("bulkValue", "0");
      store.set("relationshipRoleFilter", "all"); store.set("relationshipStaticFilter", "all"); store.set("relationshipOccupationFilter", "all"); store.set("relationshipFactionFilter", "all"); store.set("relationshipStatusFilter", "all"); store.set("relationshipResolutionFilter", "all");
      store.set("characterManagementRows", []); store.set("characterRelationRows", []); store.set("characterManagementSearch", ""); store.set("characterRelationSearch", ""); store.set("characterManagementSelectedId", ""); store.set("characterManagementSourceId", ""); store.set("characterManagementTargetId", ""); store.set("characterPairPreview", null); store.set("characterPairMessage", ""); store.set("characterManagementTab", "all"); store.set("charactersManagementTabAll", true); store.set("charactersManagementTabRelations", false);
      store.set("characterActionPreview", null); store.set("characterActionMessage", ""); store.set("characterGoldDraft", ""); store.set("characterRenownDraft", ""); store.set("characterAttributeDrafts", { strength: "", agility: "", intelligence: "", charisma: "" });
      store.set("kingdomNameActionPreview", null); store.set("kingdomNameActionMessage", ""); store.set("kingdomNameDraft", ""); store.set("kingdomSelectedId", ""); store.set("kingdomNameActionError", false);
      store.set("panelTitle", "Overview"); store.set("categories", makeCategories(counts, "overview"));
      store.set("itemRows", overviewRows(counts)); store.set("summaryMessage", rawInterpretation ? "Save body has one unique byte-exact layout. Module references and game semantics remain unresolved." : "Save body parsed with the selected module.");
      const warningText = validationIssues.length ? ` ${validationIssues.length} existing validation warning(s) will be preserved; new invalid values block export.` : "";
      const mismatchText = validationIssues.filter((issue) => !issue.path.startsWith("SavedGame.")).slice(0, 4).map((issue) => `${issue.path}: ${issue.message}`).join("; ");
      const moduleBlocked = check.equal && moduleMismatch;
      store.set("parseMessage", !check.equal
        ? `Round-trip mismatch at byte ${check.difference.offset}: expected ${check.difference.expected}, produced ${check.difference.actual} in ${check.difference.fieldPath}. Editing and export are blocked.`
        : rawInterpretation
          ? "Byte-exact raw layout verified. Module references and semantic validation remain unavailable until module tables are attached."
        : moduleBlocked
          ? `Selected module definitions do not match this save. Editing and export are blocked. ${mismatchText}`
          : `Byte-exact round-trip verified.${warningText} Changes are validated and exported as a new file.`);
      store.set("validation", !check.equal ? "Round-trip failed" : moduleBlocked ? "Module validation failed" : validationIssues.length ? `${validationIssues.length} pre-existing warnings` : "Round-trip passed");
      store.set("status", !check.equal ? `Round-trip mismatch at byte ${check.difference.offset}.` : moduleBlocked ? "Selected module does not match the save; opened read-only." : validationIssues.length ? `Save parsed; ${validationIssues.length} existing warning(s), new edit errors are blocked.` : "Save parsed; round-trip is byte-exact.");
    });
    queueMicrotask(updateListWindow);
    extensions.emit("game:opened", { fileName: store.get("fileName"), gameVersion: game.header.game_version });
    addDiagnostic(check.equal && !moduleMismatch ? "info" : "error", `Save ${check.equal ? "parsed and byte-round-tripped" : `round-trip mismatch at byte ${check.difference.offset}`} with ${validationIssues.length} validation issue(s).`);
    updateEditorControls();
    refreshPlayerViewModel();
  } catch (error) {
    showSaveParseError(error);
  }
}

function showSaveParseError(error) {
    game = null;
    activeProfileEvaluation = null;
    resolverContextManager.clear();
    refreshPlayerViewModel();
    unsubscribeEditor?.(); unsubscribeEditor = null;
    editorSession = null;
    validationIssues = [];
    store.set("showData", false); store.set("showSummary", true); store.set("parsed", false);
    store.set("parseMessage", `Could not safely parse this save: ${error.message}`);
    store.set("summaryMessage", "The save header is readable, but the body could not be safely decoded.");
    store.set("status", `Save parsing failed: ${error.message}`);
    store.set("validation", "Parsing failed");
    addDiagnostic("error", `Save parsing failed: ${error.message}`);
    updateEditorControls();
}

function categoryCounts(data) {
  const root = data;
  return Object.fromEntries(definitions.map(({ id, path }) => {
    const value = path ? path.split(".").reduce((part, key) => part?.[key], root) : null;
    const entries = Array.isArray(value) ? value : value?.items;
    return [id, entries?.length ?? (id === "game_data" ? 1 : 0)];
  }));
}
function refreshExtensionRegistrations() {
  syncExtensionCategories();
  store.batch(() => {
    store.set("categories", makeCategories(game ? categoryCounts(game) : {}, store.get("selectedCategory")));
    store.set("tools", extensions.tools.map(({ id, title }) => ({ id, title })));
    store.set("exporters", extensions.exporters.map(({ id, title }) => ({ id, title })));
  });
  if (game && !categoryDefinitions.has(store.get("selectedCategory"))) activateCategory("overview");
  else if (game && store.get("selectedCategory") !== "overview") activateCategory(store.get("selectedCategory"));
}
function syncExtensionCategories() {
  definitions = [...builtInDefinitions, ...extensions.categories.map((category) => ({ ...category, icon: category.icon || "◇" }))];
  categoryDefinitions.clear();
  for (const definition of definitions) categoryDefinitions.set(definition.id, definition);
}
function makeCategories(counts, activeId) {
  return definitions.map(({ id, title, icon }) => ({ id, title, icon, count: counts[id]?.toLocaleString() ?? "", active: id === activeId }));
}
function unavailablePlayerView(message) {
  return { available: false, unavailable: true, unavailableMessage: message, name: "Player", identityLabel: "", levelLabel: "", conditional: false, showCompatibilityNotice: false, compatibilityNotice: "", summary: {}, attributes: [], development: [], skills: [], proficiencies: [], political: [], sourceNote: "", rawActionLabel: "" };
}
function unavailableInventoryView(message) {
  return { available: false, unavailable: true, unavailableMessage: message, name: "Player", summary: "", gold: "—", showCompatibilityNotice: false, compatibilityNotice: "", equipment: [], equipmentCount: "", capacityNote: "", countLabel: "", sourceNote: "", troopIndex: -1 };
}
function displayValue(field, fallback = "Unknown") {
  if (!field || field.value === undefined || field.value === null) return fallback;
  const value = field.value;
  if (typeof value === "bigint") return value.toLocaleString("en-US");
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString("en-US") : value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return String(value);
}
function displayEntityName(name) { return typeof name === "string" ? name.replaceAll("_", " ") : name; }
function isConditionalStatus(status) { return status === "CONDITIONAL"; }
function compatibilityNotice() {
  const compatibility = activeProfileEvaluation?.compatibility;
  if (!compatibility || compatibility.state === "MATCHED_REFERENCE") return "";
  return `${compatibility.state.replaceAll("_", " ")}: ${compatibility.warnings?.join(" ") || "Profile evidence is incomplete; values are conditional."}`;
}
function unavailableRelationships(message = "Relationships are unavailable until a compatible player and module are verified.") {
  const compatibility = activeProfileEvaluation?.compatibility?.state ?? "UNKNOWN";
  return { available: false, unavailable: true, unavailableMessage: message, compatibility, compatibilityLabel: compatibility.replaceAll("_", " "), notice: compatibilityNotice() };
}
function relationshipField(field, fallback = "Unknown") {
  const value = field?.value;
  const known = value !== undefined && value !== null;
  return {
    value: known ? String(value) : null,
    display: known ? String(value) : field?.status === "UNAVAILABLE" ? "Unavailable" : field?.status === "INVALID_REFERENCE" ? "Invalid reference" : field?.status === "UNSUPPORTED" ? "Unsupported" : fallback,
    status: field?.status ?? "UNKNOWN", sourcePath: field?.sourcePath ?? "", reason: field?.reason ?? field?.resolutionReason ?? "",
  };
}
function relationshipViewStatus(status) {
  if (status === "RESOLVED") return "Resolved";
  if (status === "CONDITIONAL") return "Conditional";
  if (status === "INVALID_REFERENCE") return "Invalid reference";
  if (status === "UNSUPPORTED") return "Unsupported";
  if (status === "UNAVAILABLE") return "Unavailable";
  return "Unknown";
}
function relationshipIndicator(field) {
  const value = field?.value === null || field?.value === undefined ? null : Number(field.value);
  const state = value === null ? (field?.status === "INVALID_REFERENCE" ? "invalid" : field?.status === "UNAVAILABLE" ? "unavailable" : field?.status === "UNSUPPORTED" ? "unsupported" : "unknown")
    : value > 0 ? "positive" : value < 0 ? "negative" : "neutral";
  return { value: Number.isFinite(value) ? value : null, display: Number.isFinite(value) ? String(value) : field?.display ?? "Unknown", icon: ({ positive: "↑", negative: "↓", neutral: "•", invalid: "!" })[state] ?? "?", positive: state === "positive", negative: state === "negative", neutral: state === "neutral", unknown: state === "unknown", unavailable: state === "unavailable" || state === "unsupported", invalid: state === "invalid", state, status: field?.status ?? "UNKNOWN", sourcePath: field?.sourcePath ?? "" };
}
function refreshRelationshipsViewModel(context, identity, player, compatibility) {
  if (!context || !identity?.value || !activeModule || !activeProfileEvaluation) {
    store.batch(() => { store.set("relationshipsVm", unavailableRelationships(identity?.issues?.join(" ") || "Native relationship data is unavailable for this save and module.")); store.set("relationshipCharacters", []); store.set("relationshipFactions", []); store.set("relationshipSettlements", []); store.set("relationshipSelectedCharacterId", ""); store.set("relationshipSelectedFactionId", ""); store.set("relationshipSelectedSettlementId", ""); store.set("characterManagementRows", []); store.set("characterRelationRows", []); store.set("characterManagementVm", { available: false, unavailable: true, reason: "Character identity/profile context is unavailable for this save." }); store.set("characterManagementSourceId", ""); store.set("characterManagementTargetId", ""); store.set("characterPairPreview", null); });
    updateRelationshipActionControls();
    updateFactionActionControls();
    updateSettlementActionControls();
    return;
  }
  const characterResolver = createCharacterResolver(context);
  const relationResolver = createRelationshipResolver(context);
  const query = characterResolver.query();
  if (!Array.isArray(query.value)) {
    store.batch(() => { store.set("relationshipsVm", unavailableRelationships(query.issues?.join(" ") || "The active profile does not allow Native character classification.")); store.set("relationshipCharacters", []); store.set("relationshipFactions", []); store.set("relationshipSettlements", []); store.set("characterManagementRows", []); store.set("characterRelationRows", []); store.set("characterManagementVm", { available: false, unavailable: true, reason: query.issues?.join(" ") || "Character classification is unavailable for this profile." }); store.set("characterPairPreview", null); });
    updateRelationshipActionControls();
    updateFactionActionControls();
    updateSettlementActionControls();
    return;
  }
  if (store.get("charactersManagementActive")) refreshCharacterManagementViewModel(context, characterResolver, relationResolver, query.value);
  const supportedTags = new Set(["ruler", "lord-vassal", "lady", "companion", "claimant", "village-elder-candidate", "merchant-candidate", "guild-master-candidate", "other-npc", "other-npc-candidate", "lord-candidate", "lady-candidate", "claimant-candidate"]);
  const identifiedRoleTags = new Set(["ruler", "lord-vassal", "lady", "companion", "claimant", "village-elder-candidate", "merchant-candidate", "guild-master-candidate", "lord-candidate", "lady-candidate", "claimant-candidate"]);
  const specificNativeGroups = new Set(["$trp_npcs", "$trp_kingdom_lords", "$trp_kingdom_pretenders", "$trp_kingdom_ladies", "$trp_village_elders", "$trp_town_merchants", "$trp_town_horse_merchants", "$trp_town_mayors"]);
  const supported = query.value.filter((character) => character.reference.index !== identity.value.troopIndex
    && !character.roleTags.includes("system-troop") && !character.roleTags.includes("regular-soldier")
    && (character.roleTags.some((tag) => identifiedRoleTags.has(tag))
      || (character.hero.value === true && character.staticIdentity.groups.some((group) => specificNativeGroups.has(group)))
      || (character.hero.value === true && character.currentOccupation.value === "kingdom-hero")));
  const roleLabel = (tag) => ({ ruler: "Ruler", "lord-vassal": "Lord / Vassal", lady: "Lady", companion: "Companion", claimant: "Claimant", "village-elder-candidate": "Village Elder candidate", "merchant-candidate": "Merchant candidate", "guild-master-candidate": "Guild Master candidate", "other-npc": "Other NPC", "other-npc-candidate": "Other NPC candidate", "lord-candidate": "Lord identity candidate", "lady-candidate": "Lady identity candidate", "claimant-candidate": "Claimant identity candidate", "hero-candidate": "Hero identity candidate" })[tag] ?? tag.replaceAll("-", " ");
  const characterRows = supported.map((character) => {
    const index = character.reference.index;
    const resolved = relationResolver.getPlayerRelation(index);
    const relation = resolved.value;
    const writeEligibility = evaluatePlayerRelationWriteEligibility({ targetTroop: character.reference.index, context, editor: editorSession, profileEvaluation: activeProfileEvaluation });
    const fallbackRelationField = { status: resolved.status, reason: resolved.issues?.[0] };
    const base = relationshipField(relation?.baseRelation ?? fallbackRelationField, "Unavailable");
    const effective = relationshipField(relation?.effectiveRelation ?? fallbackRelationField, "Unknown");
    const effectiveValue = effective.value === null ? null : Number(effective.value);
    const effectiveState = effectiveValue === null ? (relation?.effectiveRelation?.status === "UNAVAILABLE" ? "unavailable" : relation?.effectiveRelation?.status === "INVALID_REFERENCE" ? "invalid" : relation?.effectiveRelation?.status === "UNSUPPORTED" ? "unsupported" : "unknown")
      : effectiveValue > 0 ? "positive" : effectiveValue < 0 ? "negative" : "neutral";
    const tags = character.roleTags.filter((tag) => supportedTags.has(tag));
    const staticGroups = (character.staticIdentity.groups ?? []).filter((group) => group !== "$trp_kingdom_heroes_including_player");
    const currentRoles = tags.filter((tag) => ["ruler", "lord-vassal", "lady", "companion", "claimant"].includes(tag));
    const otherRoles = tags.filter((tag) => !["ruler", "lord-vassal", "lady", "companion", "claimant"].includes(tag));
    const unclassified = character.hero.value === true && currentRoles.length === 0 && otherRoles.length === 0;
    const filterRoles = [
      ...(tags.includes("ruler") ? ["rulers"] : []), ...(tags.some((tag) => ["lord-vassal", "lord-candidate"].includes(tag)) ? ["lords"] : []),
      ...(tags.some((tag) => ["lady", "lady-candidate"].includes(tag)) ? ["ladies"] : []), ...(tags.includes("companion") ? ["companions"] : []),
      ...(tags.some((tag) => ["claimant", "claimant-candidate"].includes(tag)) ? ["claimants"] : []), ...(otherRoles.length ? ["other"] : []), ...(unclassified ? ["unclassified"] : []),
    ];
    const faction = character.currentFaction?.value;
    const factionName = faction ? displayEntityName(activeModule.entities.factions?.[faction.index]?.name) ?? faction.symbol ?? `Faction ${faction.index}` : "Unknown faction";
    const familyText = (link, label) => link?.value ? `${activeModule.entities.troops?.[link.value.index]?.name ?? link.value.symbol ?? `Troop ${link.value.index}`} (${relationshipViewStatus(link.status)}; reciprocal ${link.reciprocal ?? "unknown"})` : relationshipViewStatus(link?.status ?? "UNKNOWN");
    const ruler = relationResolver.getRulerRelation(index);
    const party = character.ledParty?.value;
    const partyName = party ? party.name ?? activeModule.entities.parties?.[party.id]?.name ?? `Party ${party.id}` : relationshipViewStatus(character.ledParty?.status ?? "UNKNOWN");
    return {
      id: `troop:${index}`, index, symbol: character.symbolicId ?? `troop_${index}`,
      name: displayEntityName(character.displayName) ?? character.symbolicId ?? `Character ${index}`,
      roleTags: tags, roleLabels: tags.map(roleLabel), rolesText: tags.length ? tags.map(roleLabel).join(" · ") : "Unclassified character candidate",
      staticIdentity: staticGroups, staticIdentityText: staticGroups.map(roleLabel).join(" · ") || "No specific static group",
      occupation: character.currentOccupation.value ?? "Unknown", hero: character.hero.value,
      factionIndex: faction?.index ?? null, factionName, factionStatus: faction ? "Stored faction candidate" : relationshipViewStatus(character.currentFaction?.status ?? "UNKNOWN"),
      baseDisplay: base.display, baseStatus: base.status,
      effectiveValue: Number.isFinite(effectiveValue) ? effectiveValue : null, effectiveDisplay: effective.display,
      baseValue: base.value === null ? null : String(base.value), writeEnabled: writeEligibility.enabled, writeReason: writeEligibility.reason ?? "Direct base relation edits are available.",
      effectiveStatus: effectiveState, resolutionStatus: resolved.status.toLowerCase(), resolutionLabel: relationshipViewStatus(resolved.status), isConditional: resolved.status === "CONDITIONAL",
      baseIndicator: relationshipIndicator(base), effectiveIndicator: relationshipIndicator(effective),
      relationshipLabel: effectiveValue === null ? effective.display : effectiveValue > 0 ? "Positive" : effectiveValue < 0 ? "Negative" : "Neutral",
      filterRoles, statusLabel: resolved.status === "CONDITIONAL" ? "Conditional · Native profile partial" : relationshipViewStatus(resolved.status),
      details: {
        symbolicId: character.symbolicId ?? "Unknown", name: displayEntityName(character.displayName) ?? "Unnamed character",
        roleText: tags.length ? tags.map(roleLabel).join(" · ") : "Unclassified hero candidate", staticIdentityText: staticGroups.map(roleLabel).join(" · ") || "No specific static identity group",
        occupation: character.currentOccupation.value ?? "Unknown", occupationStatus: relationshipViewStatus(character.currentOccupation.status),
        hero: character.hero.value === null ? "Unknown" : character.hero.value ? "Yes" : "No", heroFlagsDisagree: character.hero.flagsDisagree,
        factionName, factionStatus: faction ? "Candidate only; not verified current political membership" : relationshipViewStatus(character.currentFaction?.status ?? "UNKNOWN"),
        base, effective, baseDisplay: base.display, effectiveDisplay: effective.display,
        baseIndicator: relationshipIndicator(base), effectiveIndicator: relationshipIndicator(effective),
        honor: relationshipField(relation?.components?.honor, "Unknown"), reputation: relationshipField(relation?.components?.reputation, "Unknown"),
        relationStatus: relationshipViewStatus(relation?.effectiveRelation?.status ?? resolved.status),
        relationReason: relation?.effectiveRelation?.reason ?? resolved.issues?.join(" ") ?? "",
        ruler: ruler.value ? `${ruler.value.ruler.symbol ?? `Troop ${ruler.value.ruler.index}`} · ${relationshipViewStatus(ruler.status)}` : ruler.issues?.[0] ?? "Unknown",
        party: partyName, spouse: familyText(character.family?.spouse, "Spouse"), betrothed: familyText(character.family?.betrothed, "Betrothed"),
        sourceBase: relation?.baseRelation?.sourcePath ?? "", sourceEffective: relation?.effectiveRelation?.sourcePath ?? "Native troop_get_player_relation",
        compatibility, limitations: [...(relation?.limitations ?? []), ...(character.limitations ?? [])],
        limitationsText: [...(relation?.limitations ?? []), ...(character.limitations ?? [])].join(" "),
      },
    };
  });
  const political = player.getPoliticalStatus().value ?? {};
  const playerFaction = political.playerFaction?.value;
  const supportersFaction = political.supportersFaction?.value;
  const factionDef = (reference, id) => reference ? { index: reference.index, symbol: reference.symbol ?? activeModule.entities.factions?.[reference.index]?.id ?? null, name: displayEntityName(activeModule.entities.factions?.[reference.index]?.name) ?? reference.symbol ?? `Faction ${reference.index}` } : null;
  const playerFactionInfo = factionDef(playerFaction, "player");
  const supportersInfo = factionDef(supportersFaction, "supporters");
  const factions = (activeModule.entities.factions ?? []).map((definition) => {
    const fromPlayer = playerFactionInfo ? relationResolver.getFactionRelation(definition.index, playerFactionInfo.index) : null;
    const fromSupporters = supportersInfo ? relationResolver.getFactionRelation(definition.index, supportersInfo.index) : null;
    const factionRecord = fromPlayer?.value?.source ? game.factions?.[definition.index] : null;
    const row = {
      id: `faction:${definition.index}`, index: definition.index, symbol: definition.id,
      name: displayEntityName(factionRecord?.renamed?.value ? factionRecord.name : definition.name) ?? definition.name ?? definition.id,
      type: definition.id === "fac_player_faction" ? "Player faction" : definition.id === "fac_player_supporters_faction" ? "Player supporters faction" : "Module faction",
      state: "Not resolved by current faction relationship API",
      playerToFaction: fromPlayer?.value?.targetToSource?.value, factionToPlayer: fromPlayer?.value?.sourceToTarget?.value,
      playerToFactionDisplay: fromPlayer?.value?.targetToSource?.value === undefined ? relationshipViewStatus(fromPlayer?.status ?? "UNKNOWN") : String(fromPlayer.value.targetToSource.value),
      factionToPlayerDisplay: fromPlayer?.value?.sourceToTarget?.value === undefined ? relationshipViewStatus(fromPlayer?.status ?? "UNKNOWN") : String(fromPlayer.value.sourceToTarget.value),
      playerSymmetry: fromPlayer?.value?.symmetry ?? "Unavailable", playerStatus: relationshipViewStatus(fromPlayer?.status ?? "UNKNOWN"),
      supportersToFaction: fromSupporters?.value?.targetToSource?.value, factionToSupporters: fromSupporters?.value?.sourceToTarget?.value,
      supportersToFactionDisplay: fromSupporters?.value?.targetToSource?.value === undefined ? relationshipViewStatus(fromSupporters?.status ?? "UNKNOWN") : String(fromSupporters.value.targetToSource.value),
      factionToSupportersDisplay: fromSupporters?.value?.sourceToTarget?.value === undefined ? relationshipViewStatus(fromSupporters?.status ?? "UNKNOWN") : String(fromSupporters.value.sourceToTarget.value),
      supportersSymmetry: fromSupporters?.value?.symmetry ?? "Unavailable", supportersStatus: relationshipViewStatus(fromSupporters?.status ?? "UNKNOWN"),
      details: { symbolicId: definition.id, type: definition.id === "fac_player_faction" ? "Player faction" : definition.id === "fac_player_supporters_faction" ? "Player supporters faction" : "Module faction", state: "Unavailable from current resolver", playerFaction: playerFactionInfo, supporters: supportersInfo, compatibility, status: relationshipViewStatus(fromPlayer?.status ?? "UNKNOWN"), limitations: ["Faction relation values are raw directional matrix entries, not war/peace state.", "No kingdom state or ownership resolver is part of this screen."] },
    };
    row.playerForwardDisplay = row.playerToFactionDisplay;
    row.playerReverseDisplay = row.factionToPlayerDisplay;
    row.supportersForwardDisplay = row.supportersToFactionDisplay;
    row.supportersReverseDisplay = row.factionToSupportersDisplay;
    row.supportersSummary = `${row.supportersToFactionDisplay} / ${row.factionToSupportersDisplay}`;
    return row;
  });
  const settlementRows = [];
  for (const definition of activeModule.entities.parties ?? []) {
    const resolved = relationResolver.getSettlementRelation(definition.index);
    if (!resolved.value) continue; // Absent, invalid and non-center parties are not listed as settlements.
    const field = resolved.value.playerRelation;
    settlementRows.push({
      id: `settlement:${definition.index}`, index: definition.index, symbol: definition.id,
      name: displayEntityName(definition.name) ?? definition.id, kind: resolved.value.settlement.kind,
      value: field.value ?? null, valueDisplay: field.value === undefined ? relationshipViewStatus(field.status) : String(field.value), indicator: relationshipIndicator(relationshipField(field)),
      kindLabel: ({ town: "Town", castle: "Castle", village: "Village" })[resolved.value.settlement.kind] ?? resolved.value.settlement.kind,
      relationStatus: field.status.toLowerCase(), resolutionLabel: relationshipViewStatus(resolved.status),
      details: { name: displayEntityName(definition.name) ?? definition.id, symbol: definition.id, kind: resolved.value.settlement.kind, kindLabel: ({ town: "Town", castle: "Castle", village: "Village" })[resolved.value.settlement.kind] ?? resolved.value.settlement.kind, relation: relationshipField(field), indicator: relationshipIndicator(relationshipField(field)), interpretation: resolved.value.interpretation, compatibility, status: relationshipViewStatus(resolved.status), sourcePath: field.sourcePath, limitations: ["This is the center-side player relation, not the relation to its owner.", "Owner and faction are not resolved by this screen."] },
    });
  }
  const selectedCharacter = store.get("relationshipSelectedCharacterId");
  const selectedFaction = store.get("relationshipSelectedFactionId");
  const selectedSettlement = store.get("relationshipSelectedSettlementId");
  store.batch(() => {
    store.set("relationshipsVm", { available: true, unavailable: false, unavailableMessage: "", compatibility, compatibilityLabel: compatibility.replaceAll("_", " "), conditional: compatibility !== "MATCHED_REFERENCE", notice: compatibilityNotice(), playerFaction: playerFactionInfo, supportersFaction: supportersInfo, playerFactionLabel: playerFactionInfo ? `${playerFactionInfo.name} (${playerFactionInfo.symbol ?? `faction_${playerFactionInfo.index}`})` : "Unknown", supportersFactionLabel: supportersInfo ? `${supportersInfo.name} (${supportersInfo.symbol ?? `faction_${supportersInfo.index}`})` : "Unknown", factionOptions: [...new Map(factions.map((row) => [String(row.index), { value: String(row.index), label: `${row.name} · candidate` }])).values()], factionPairOptions: [...new Map(factions.map((row) => [String(row.index), { value: String(row.index), label: `${row.name} · module record` }])).values()], staticIdentityOptions: [...new Set(characterRows.flatMap((row) => row.staticIdentity))].map((value) => ({ value, label: roleLabel(value) })), occupationOptions: [...new Set(characterRows.map((row) => row.occupation).filter((value) => value && value !== "Unknown"))].map((value) => ({ value, label: value.replaceAll("-", " ") })), storedKingdom: political.playersKingdom?.value === undefined ? "Unknown; zero is not interpreted as independence or rule" : `${String(political.playersKingdom.value)} · political meaning not inferred` });
    store.set("relationshipCharacters", characterRows);
    store.set("relationshipFactions", factions);
    store.set("relationshipSettlements", settlementRows);
    if (!characterRows.some((row) => row.id === selectedCharacter)) store.set("relationshipSelectedCharacterId", characterRows[0]?.id ?? "");
    if (!factions.some((row) => row.id === selectedFaction)) store.set("relationshipSelectedFactionId", playerFactionInfo ? `faction:${playerFactionInfo.index}` : factions[0]?.id ?? "");
    if (!settlementRows.some((row) => row.id === selectedSettlement)) store.set("relationshipSelectedSettlementId", settlementRows[0]?.id ?? "");
    if (!store.get("settlementRelationDraft")) {
      const initialSettlement = settlementRows.find((row) => row.id === store.get("relationshipSelectedSettlementId"));
      store.set("settlementRelationDraft", String(initialSettlement?.value ?? ""));
    }
    if (!store.get("factionTargetDraft") || !factions.some((row) => String(row.index) === store.get("factionTargetDraft"))) store.set("factionTargetDraft", String(factions.find((row) => row.id !== `faction:${playerFactionInfo?.index}`)?.index ?? ""));
    if (!store.get("factionSourceDraft") || !factions.some((row) => String(row.index) === store.get("factionSourceDraft"))) store.set("factionSourceDraft", String(playerFactionInfo?.index ?? factions[0]?.index ?? ""));
  });
  const activeSelection = characterRows.find((row) => row.id === store.get("relationshipSelectedCharacterId"));
  if (activeSelection && !store.get("relationshipActionPreview")) store.set("relationshipBaseDraft", activeSelection.baseValue ?? "");
  updateRelationshipActionControls();
  updateFactionActionControls();
  updateSettlementActionControls();
}

function refreshCharacterManagementViewModel(context, characterResolver, relationResolver, characters) {
  const module = context.snapshot?.module ?? activeModule;
  const playerSymbol = module?.entities?.troops?.find((row) => row.id === "trp_player");
  const playerIndex = playerSymbol?.index ?? -1;
  const profile = context.snapshot?.profileEvaluation?.profile;
  const roleNames = { player: "Player", ruler: "Ruler", "lord-vassal": "Lord / Vassal", companion: "Companion", lady: "Lady", claimant: "Claimant", "village-elder-candidate": "Village elder candidate", "merchant-candidate": "Merchant candidate", "guild-master-candidate": "Guild master candidate", "other-npc": "Other NPC", "other-npc-candidate": "Other NPC candidate", "lord-candidate": "Lord candidate", "lady-candidate": "Lady candidate", "claimant-candidate": "Claimant candidate", "hero-candidate": "Hero candidate", "regular-soldier": "Regular soldier", "system-troop": "System troop" };
  const candidates = new Set(["player", "ruler", "lord-vassal", "companion", "lady", "claimant", "other-npc", "other-npc-candidate", "lord-candidate", "lady-candidate", "claimant-candidate", "hero-candidate", "merchant-candidate", "village-elder-candidate", "guild-master-candidate"]);
  const rows = characters.map((character) => {
    const index = character.reference.index;
    const characterStatus = characterResolver.getCharacter(index).status;
    const definition = module.entities.troops?.[index];
    const troop = context.snapshot.game.troops?.[index];
    const factionIndex = character.currentFaction.value?.index ?? null;
    const factionDefinition = factionIndex === null ? null : module.entities.factions?.[factionIndex];
    const roleTags = [...character.roleTags];
    const roleText = roleTags.length ? roleTags.map((tag) => roleNames[tag] ?? tag.replaceAll("-", " ")).join(" · ") : "Unclassified";
    const staticGroups = [...character.staticIdentity.groups];
    const profileSkills = profile?.skills ?? [];
    const profileProficiencies = profile?.proficiencies ?? [];
    const skills = Object.entries(troop?.skills ?? {}).filter(([name]) => name !== "_1").map(([name, value], slot) => {
      const definition = profileSkills[slot];
      const displayName = typeof definition === "string" ? definition : definition?.field ?? definition?.id ?? name;
      return { name: displayName.replace(/^skl_/, "").replaceAll("_", " "), technicalId: definition?.id ?? name, field: name, rank: String(fieldInputValue(value) ?? "Unknown"), reserved: definition?.reserved ?? displayName.startsWith("reserved_") };
    });
    const proficiencies = Object.entries(troop?.proficiencies ?? {}).map(([name, value], slot) => {
      const definition = profileProficiencies[slot];
      const displayName = typeof definition === "string" ? definition : definition?.field ?? definition?.id ?? name;
      return { name: displayName.replace(/^wpt_/, "").replaceAll("_", " "), technicalId: definition?.id ?? name, value: String(fieldInputValue(value) ?? "Unknown") };
    });
    const renownSlot = profile?.slots?.troop?.renown?.value;
    const renown = Number.isSafeInteger(renownSlot) ? troop?.slots?.[renownSlot] : undefined;
    const nameOverridden = troop?.renamed?.value === true;
    const ownedFiefs = (store.get("kingdomTerritoryRows") ?? []).filter((territory) => territory.ownerIndex === index).map((territory) => territory.name);
    return {
      id: `troop:${index}`, index, symbol: character.symbolicId ?? definition?.id ?? `troop_${index}`,
      name: displayEntityName(character.displayName) ?? displayEntityName(definition?.name) ?? definition?.id ?? `Troop ${index}`,
      roles: roleTags, rolesText: roleText, staticGroups,
      staticText: staticGroups.map((group) => group.replaceAll("$trp_", "").replaceAll("_", " ")).join(" · ") || "No static group",
      occupation: character.currentOccupation.value ?? "unknown",
      occupationText: character.currentOccupation.value?.replaceAll("-", " ") ?? "Unknown",
      factionIndex, factionName: factionDefinition ? `${displayEntityName(factionDefinition.name) ?? factionDefinition.id} · candidate` : "Unknown",
      factionStatus: character.currentFaction.status, status: relationshipViewStatus(characterStatus), statusKey: characterStatus.toLowerCase(),
      candidate: roleTags.some((tag) => candidates.has(tag)) && !roleTags.includes("regular-soldier") && !roleTags.includes("system-troop"),
      hero: character.hero.value === true ? "Hero" : character.hero.value === false ? "Non-hero" : "Unknown",
      level: troop?.level ?? null, gold: troop?.inventory?.gold ?? null,
      attributes: Object.fromEntries(["strength", "agility", "intelligence", "charisma"].map((name) => [name, fieldInputValue(troop?.attributes?.[name]) ?? null])),
      experience: fieldInputValue(troop?.inventory?.experience) ?? null, health: fieldInputValue(troop?.inventory?.health) ?? null,
      renown: typeof renown === "bigint" ? renown.toString() : renown === undefined ? null : String(fieldInputValue(renown)),
      personality: character.reputation?.value?.symbol?.replace(/^lrep_/, "").replaceAll("_", " ") ?? "Unknown / unresolved",
      skills, proficiencies, ledParty: character.ledParty?.value?.name ?? character.ledParty?.value?.symbolicId ?? "Unknown / absent",
      ownedFiefs: ownedFiefs.length ? ownedFiefs : null, ownedFiefsLabel: ownedFiefs.length ? ownedFiefs.join(", ") : "None resolved / ownership may be incomplete",
      rulerName: "Not resolved until this character is selected",
      levelLabel: troop?.level === undefined ? "Unavailable" : String(troop.level),
      goldLabel: troop?.inventory?.gold === undefined ? "Unavailable" : String(fieldInputValue(troop.inventory.gold)),
      renownLabel: renown === undefined ? "Unavailable" : String(fieldInputValue(renown)),
      attributeLabels: Object.fromEntries(["strength", "agility", "intelligence", "charisma"].map((name) => [name, String(fieldInputValue(troop?.attributes?.[name]) ?? "Unavailable")])),
      experienceLabel: troop?.inventory?.experience === undefined ? "Unavailable" : String(fieldInputValue(troop.inventory.experience)),
      healthLabel: troop?.inventory?.health === undefined ? "Unavailable" : String(fieldInputValue(troop.inventory.health)),
      editableName: nameOverridden && typeof troop?.name?.value === "string",
      compatibility: character.compatibility,
    };
  });
  const player = createPlayerResolver(context).getIdentity();
  const usableSources = rows.filter((row) => row.candidate);
  let sourceId = store.get("characterManagementSourceId");
  if (!usableSources.some((row) => row.id === sourceId)) {
    const nativeStart = profile?.slots?.troop?.relationsReservedStart?.value ?? 165;
    const defaultSource = usableSources.find((row) => row.index !== playerIndex && row.index >= nativeStart) ?? usableSources.find((row) => row.index === playerIndex) ?? usableSources[0];
    sourceId = defaultSource?.id ?? "";
  }
  const sourceIndex = Number(sourceId.split(":")[1]);
  const source = rows.find((row) => row.id === sourceId) ?? null;
  const pairRows = [];
  if (source && Number.isSafeInteger(sourceIndex)) {
    for (const target of usableSources) {
      if (target.index === sourceIndex) continue;
      let result;
      let write;
      let playerPair = sourceIndex === playerIndex || target.index === playerIndex;
      if (playerPair) {
        const other = sourceIndex === playerIndex ? target : source;
        result = relationResolver.getPlayerRelation(other.index);
        write = evaluatePlayerRelationWriteEligibility({ targetTroop: other.index, context, editor: editorSession, profileEvaluation: activeProfileEvaluation });
      } else {
        result = relationResolver.getCharacterRelation(sourceIndex, target.index);
        write = evaluateCharacterPairWriteEligibility({ source: sourceIndex, target: target.index, context, editor: editorSession, profileEvaluation: activeProfileEvaluation });
      }
      const relation = result.value;
      const first = playerPair ? relation?.baseRelation : relation?.sourceToTarget;
      const second = playerPair ? relation?.effectiveRelation : relation?.targetToSource;
      const firstValue = first?.value === undefined ? null : Number(first.value);
      const secondValue = second?.value === undefined ? null : Number(second.value);
      pairRows.push({
        id: `pair:${Math.min(sourceIndex, target.index)}:${Math.max(sourceIndex, target.index)}`,
        index: target.index, symbol: target.symbol, name: target.name, roles: target.roles, rolesText: target.rolesText,
        factionName: target.factionName, occupation: target.occupation, factionIndex: target.factionIndex,
        first: relationshipIndicator(relationshipField(first)), second: relationshipIndicator(relationshipField(second)),
        sourceToTarget: first, targetToSource: second, firstValue, secondValue,
        sortValue: firstValue === null ? null : firstValue, status: result.status, statusLabel: relationshipViewStatus(result.status),
        symmetry: playerPair ? "PLAYER_SPECIAL" : relation?.status ?? "UNAVAILABLE",
        symmetryLabel: playerPair ? "Player-specific relation" : relation?.status === "ASYMMETRIC" ? "Asymmetric" : relation?.status === "SYMMETRIC" ? "Symmetric" : relationshipViewStatus(result.status),
        playerPair, relationType: playerPair ? "Player base / effective relation" : "Stored pairwise relation",
        writeEnabled: Boolean(write?.enabled), writeReason: write?.reason ?? "Select a supported pair.",
        writeLabel: write?.enabled ? "Available" : "Unavailable",
        reason: result.issues?.join(" ") || write?.reason || "",
      });
    }
  }
  const currentTarget = store.get("characterManagementTargetId");
  const sorted = pairRows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
  const targetId = sorted.some((row) => row.id === currentTarget) ? currentTarget : sorted.find((row) => row.sourceToTarget?.value !== undefined || row.writeEnabled)?.id ?? sorted[0]?.id ?? "";
  const rulerResult = source ? relationResolver.getRulerRelation(source.index) : null;
  const rulerValue = rulerResult?.value;
  const rulerDef = rulerValue?.ruler?.index === undefined ? null : module.entities.troops?.[rulerValue.ruler.index];
  const rulerDisplay = rulerValue ? {
    available: true,
    faction: rulerValue.faction?.symbol ? `${rulerValue.faction.symbol} · candidate` : "Faction candidate",
    ruler: rulerDef ? `${displayEntityName(rulerDef.name) ?? rulerDef.id} · candidate` : `Troop ${rulerValue.ruler.index} · candidate`,
    status: relationshipViewStatus(rulerResult.status),
    first: relationshipIndicator(relationshipField(rulerValue.relation?.sourceToTarget ?? rulerValue.relation?.relation)),
    second: relationshipIndicator(relationshipField(rulerValue.relation?.targetToSource ?? rulerValue.relation?.relation)),
    reason: rulerValue.politicalMembership?.reason ?? rulerResult.issues?.join(" ") ?? "Current membership remains a candidate; this is not a loyalty score.",
  } : { available: false, faction: "Unknown", ruler: "Unknown", status: relationshipViewStatus(rulerResult?.status ?? "UNKNOWN"), reason: rulerResult?.issues?.join(" ") || "No confirmed active faction and ruler link." };
  const selectedManaged = rows.find((row) => row.id === store.get("characterManagementSelectedId")) ?? source;
  if (selectedManaged) {
    const rulerCandidate = relationResolver.getRulerRelation(selectedManaged.index);
    const rulerIndex = rulerCandidate?.value?.ruler?.index;
    const rulerDefinition = Number.isSafeInteger(rulerIndex) ? module.entities.troops?.[rulerIndex] : null;
    selectedManaged.rulerName = rulerDefinition ? `${displayEntityName(rulerDefinition.name) ?? rulerDefinition.id} · candidate` : rulerCandidate?.issues?.[0] ?? "Unknown / no verified ruler";
  }
  const actionEligibility = selectedManaged ? Object.fromEntries(["gold", "attributes", "renown", "skill-write"].map((field) => [field, evaluateCharacterEditEligibility({ target: selectedManaged.index, field, context, editor: editorSession, profileEvaluation: activeProfileEvaluation })])) : {};
  store.batch(() => {
    store.set("characterManagementRows", rows);
    store.set("characterRelationRows", sorted);
    store.set("characterManagementSourceId", sourceId);
    store.set("characterManagementTargetId", targetId);
    store.set("characterManagementVm", {
      available: true, unavailable: false, reason: "", compatibility: activeProfileEvaluation?.compatibility?.state ?? "UNKNOWN",
      compatibilityNotice: compatibilityNotice(), conditional: activeProfileEvaluation?.compatibility?.state !== "MATCHED_REFERENCE",
      sourceName: source?.name ?? "No character selected", sourceSymbol: source?.symbol ?? "", sourceRoles: source?.rolesText ?? "",
      sourceStatic: source?.staticText ?? "", sourceOccupation: source?.occupationText ?? "Unknown", sourceFaction: source?.factionName ?? "Unknown",
      sourceHero: source?.hero ?? "Unknown", sourceIndex: source?.index ?? -1, totalCharacters: rows.length, pairCount: sorted.length,
      writeMode: sourceIndex === playerIndex || sorted.find((row) => row.id === targetId)?.playerPair ? "PLAYER_SPECIAL" : "NPC_PAIRWISE",
      firstLabel: sourceIndex === playerIndex || sorted.find((row) => row.id === targetId)?.playerPair ? "Stored player base" : `${source?.name ?? "Source"} → target`,
      secondLabel: sourceIndex === playerIndex || sorted.find((row) => row.id === targetId)?.playerPair ? "Effective player relation" : `Target → ${source?.name ?? "source"}`,
      ruler: rulerDisplay,
      actions: Object.fromEntries(Object.entries(actionEligibility).map(([field, result]) => [field, { enabled: result.enabled, reason: result.failures.join(" ") || "Eligible for a direct saved-field edit; profile compatibility remains conditional." }])),
      roleOptions: [...new Set(rows.flatMap((row) => row.roles))].map((value) => ({ value, label: roleNames[value] ?? value.replaceAll("-", " ") })),
      sourceOptions: usableSources.map((row) => ({ value: row.id, label: `${row.name} · ${row.symbol}` })),
      staticOptions: [...new Set(rows.flatMap((row) => row.staticGroups))].map((value) => ({ value, label: value.replaceAll("$trp_", "").replaceAll("_", " ") })),
      occupationOptions: [...new Set(rows.map((row) => row.occupation).filter((value) => value && value !== "unknown"))].map((value) => ({ value, label: value.replaceAll("-", " ") })),
      factionOptions: [...new Map(rows.filter((row) => row.factionIndex !== null).map((row) => [String(row.factionIndex), { value: String(row.factionIndex), label: row.factionName }])).values()],
    });
    if (!rows.some((row) => row.id === store.get("characterManagementSelectedId"))) store.set("characterManagementSelectedId", sourceId);
    if (selectedManaged) {
      store.set("characterGoldDraft", String(selectedManaged.gold ?? "")); store.set("characterRenownDraft", String(selectedManaged.renown ?? ""));
      store.set("characterAttributeDrafts", Object.fromEntries(["strength", "agility", "intelligence", "charisma"].map((name) => [name, String(selectedManaged.attributes?.[name] ?? "")])));
    }
    if (store.get("characterActionPreview")?.plan?.revision !== editorSession?.revision) store.set("characterActionPreview", null);
    if (targetId) {
      const row = sorted.find((item) => item.id === targetId);
      store.set("characterPairDraft", String(row?.sourceToTarget?.value ?? ""));
    }
    if (store.get("characterPairPreview") && store.get("characterPairPreview").plan?.revision !== editorSession?.revision) store.set("characterPairPreview", null);
  });
  const sourceSelect = document.querySelector("#character-source-select");
  if (sourceSelect) sourceSelect.value = sourceId;
  updateCharacterManagementActionControls();
  updateCharacterPairControls();
}

function updateCharacterManagementActionControls() {
  const actions = store.get("characterManagementVm")?.actions ?? {};
  for (const control of document.querySelectorAll("[data-character-edit-control]")) {
    const result = actions[control.dataset.characterEditControl];
    control.disabled = !result?.enabled;
  }
  for (const reason of document.querySelectorAll("[data-character-edit-reason]")) {
    reason.textContent = actions[reason.dataset.characterEditReason]?.reason ?? "Select a supported hero character to inspect write eligibility.";
  }
}

function updateKingdomNameControls() {
  const row = store.get("selectedKingdomRow");
  const cap = activeProfileEvaluation?.capabilities?.get("kingdom.name");
  const enabled = Boolean(row && row.kingdomFamily && cap?.enabled && allowsIndependentFields(activeProfileEvaluation?.compatibility));
  for (const control of document.querySelectorAll("[data-kingdom-name-control]")) control.disabled = !enabled;
}

function refreshCharacterPairRows() {
  const context = resolverContextManager.current;
  if (!context || !activeModule || !activeProfileEvaluation || !game) return;
  const query = createCharacterResolver(context).query();
  if (Array.isArray(query.value)) refreshCharacterManagementViewModel(context, createCharacterResolver(context), createRelationshipResolver(context), query.value);
}
function kingdomManagementHeading(section = store.get("kingdomSection")) {
  return ({ all: "Kingdom Management", nobility: "Nobility", territories: "Territories", properties: "Player Properties & Settlements", diplomacy: "Diplomacy" })[section] ?? "Kingdom Management";
}
function refreshKingdomManagementViewModel() {
  const context = resolverContextManager.current;
  if (!context || !game || !activeModule || !activeProfileEvaluation) {
    clearKingdomTrail();
    kingdomResolverContext = null;
    store.batch(() => {
      store.set("kingdomsVm", { available: false, unavailable: true, reason: "Load a save and module to resolve Native kingdom data.", compatibility: "UNKNOWN", notice: "", heading: kingdomManagementHeading() });
      store.set("kingdomRows", []); store.set("nobilityRows", []); store.set("kingdomTerritoryRows", []); store.set("kingdomDiplomacyRows", []);
      store.set("kingdomSelectedId", ""); store.set("nobilitySelectedId", ""); store.set("kingdomTerritorySelectedId", "");
      store.set("kingdomPlayerPoliticalVm", { status: "UNKNOWN", text: "Unknown" });
    });
    return;
  }
  if (kingdomResolverContext !== context) {
    clearKingdomTrail();
    kingdomResolverContext = context;
    store.batch(() => {
      store.set("kingdomSelectedId", ""); store.set("nobilitySelectedId", ""); store.set("kingdomTerritorySelectedId", "");
      store.set("kingdomSearch", ""); store.set("kingdomClassFilter", "all"); store.set("kingdomStateFilter", "all"); store.set("kingdomResolutionFilter", "all"); store.set("kingdomSort", "name");
      store.set("nobilitySearch", ""); store.set("nobilityKingdomFilter", "all"); store.set("nobilityRoleFilter", "all"); store.set("nobilityMembershipFilter", "all");
      store.set("kingdomTerritorySearch", ""); store.set("kingdomTerritoryKingdomFilter", "all"); store.set("kingdomTerritoryTypeFilter", "all"); store.set("kingdomTerritoryOwnerFilter", "all"); store.set("kingdomTerritoryStatusFilter", "all"); store.set("kingdomTerritorySort", "name");
    });
  }
  const resolver = createKingdomResolver(context);
  const listed = resolver.listKingdoms();
  const compatibility = activeProfileEvaluation.compatibility?.state ?? "UNKNOWN";
  if (!Array.isArray(listed.value) || listed.status === "UNAVAILABLE") {
    store.batch(() => {
      store.set("kingdomsVm", { available: false, unavailable: true, reason: listed.issues?.join(" ") || "Native kingdom semantics are unavailable for this save and module.", compatibility, notice: compatibilityNotice(), heading: kingdomManagementHeading() });
      store.set("kingdomRows", []); store.set("nobilityRows", []); store.set("kingdomTerritoryRows", []); store.set("kingdomDiplomacyRows", []);
      store.set("kingdomSelectedId", ""); store.set("nobilitySelectedId", ""); store.set("kingdomTerritorySelectedId", "");
      store.set("kingdomPlayerPoliticalVm", { status: "UNKNOWN", text: "Unknown" });
    });
    return;
  }
  const kingdomRecords = listed.value;
  const rows = [];
  const territoryRows = [];
  const candidateLists = new Map();
  for (const identity of kingdomRecords) {
    const index = identity.reference.index;
    const ruler = resolver.getRuler(index);
    const marshal = resolver.getMarshal(index);
    const members = resolver.getMembers(index);
    const territories = resolver.getTerritories(index);
    const relations = resolver.getRelationships(index);
    const memberData = members.value;
    const territoryData = territories.value;
    const candidateMembers = memberData?.candidates ?? [];
    candidateLists.set(index, candidateMembers);
    const staticName = displayEntityName(identity.staticDisplayName) ?? identity.symbolicId ?? `Faction ${index}`;
    const name = displayEntityName(identity.displayName) ?? staticName;
    const rulerValue = ruler.value;
    const marshalValue = marshal.value;
    const rulerName = rulerValue?.displayName ?? (ruler.status === "UNKNOWN" ? "Unassigned / unknown" : relationshipViewStatus(ruler.status));
    const marshalName = marshalValue?.assigned === false ? "Unassigned" : marshalValue?.displayName ?? relationshipViewStatus(marshal.status);
    const territoryCounts = territoryData?.counts ?? {};
    const candidateLordCount = memberData?.counts?.candidateLords;
    const row = {
      id: `faction:${index}`, index, symbol: identity.symbolicId ?? `faction_${index}`, name, staticName, kingdomFamily: identity.isKingdomFamily === true, savedName: identity.savedDisplayName ?? "",
      classification: identity.classification, classificationLabel: identity.classification.replaceAll("-", " "),
      state: identity.state.value ?? "unknown", stateLabel: identity.state.value?.replaceAll("-", " ") ?? relationshipViewStatus(identity.state.status),
      stateStatus: identity.state.status, resolutionKey: (identity.status ?? listed.status).toLowerCase(), resolution: relationshipViewStatus(identity.status ?? listed.status),
      rulerName, rulerSymbol: rulerValue?.reference?.symbol ?? "", rulerIndex: rulerValue?.reference?.index ?? null, rulerStatus: relationshipViewStatus(ruler.status), rulerAssigned: Boolean(rulerValue), rulerReason: ruler.issues?.join(" ") ?? "",
      marshalName, marshalSymbol: marshalValue?.reference?.symbol ?? "", marshalIndex: marshalValue?.reference?.index ?? null, marshalStatus: relationshipViewStatus(marshal.status), marshalAssigned: marshalValue?.assigned === true, marshalReason: marshal.issues?.join(" ") ?? "",
      confirmedLordCount: null, confirmedCountLabel: "Unknown", candidateLordCount: Number.isFinite(candidateLordCount) ? candidateLordCount : null, candidateCountLabel: Number.isFinite(candidateLordCount) ? candidateLordCount.toLocaleString() : "Unknown",
      townCount: territoryCounts.towns ?? null, castleCount: territoryCounts.castles ?? null, villageCount: territoryCounts.villages ?? null, territoryCount: territoryCounts.total ?? null,
      territories: territoryData, members: memberData, ruler, marshal, relations, compatibility,
      limitations: [...(identity.limitations ?? []), ...(memberData?.limitations ?? []), ...(territories.issues ?? [])],
    };
    rows.push(row);
    const playerTroopIndex = findModuleIndex(activeModule, "troops", "trp_player");
    for (const [kind, records] of Object.entries({ town: territoryData?.towns ?? [], castle: territoryData?.castles ?? [], village: territoryData?.villages ?? [] })) {
      for (const territory of records) {
        const ownerIndex = territory.owner?.value?.index ?? null;
        const strength = partyStrength(game.parties.items[territory.reference.index], activeModule.entities.troops);
        territoryRows.push({
          strength, strengthLabel: forceLabel(strength), breakdown: forceBreakdown(strength),
          hasOwner: ownerIndex !== null, missingOwner: ownerIndex === null, unassigned: territory.owner?.rawValue === -1,
          id: `party:${territory.reference.index}`, index: territory.reference.index, symbol: territory.reference.symbol ?? `party_${territory.reference.index}`,
          name: displayEntityName(territory.displayName) ?? territory.reference.symbol ?? `Settlement ${territory.reference.index}`, kind,
          kindLabel: kind[0].toUpperCase() + kind.slice(1), kingdomId: row.id, kingdomName: name, kingdomSymbol: row.symbol,
          factionName: name, factionStatus: relationshipViewStatus(territory.faction?.status ?? "UNKNOWN"),
          ownerName: territory.owner?.value?.displayName ?? (territory.owner?.rawValue === -1 ? "Unassigned" : relationshipViewStatus(territory.owner?.status ?? "UNKNOWN")),
          ownerSymbol: territory.owner?.value?.symbol ?? "", ownerIndex, playerOwned: ownerIndex === playerTroopIndex, ownerStatus: relationshipViewStatus(territory.owner?.status ?? "UNKNOWN"),
          boundCenterName: territory.boundCenter?.value?.displayName ?? relationshipViewStatus(territory.boundCenter?.status ?? "UNSUPPORTED"),
          boundCenterSymbol: territory.boundCenter?.value?.symbol ?? "", boundCenterIndex: territory.boundCenter?.value?.index ?? null,
          ownerFactionComparison: territory.ownerFactionComparison?.value ?? "unknown", statusKey: (territory.typeStatus ?? "UNKNOWN").toLowerCase(), status: relationshipViewStatus(territory.typeStatus ?? "UNKNOWN"),
          limitations: territory.limitations ?? [], sourcePaths: territory.sourcePaths,
        });
      }
    }
  }
  const kingdomByIndex = new Map(rows.map((row) => [row.index, row]));
  const characterResolver = createCharacterResolver(context);
  const characterQuery = characterResolver.query();
  const characterRows = [];
  if (Array.isArray(characterQuery.value)) {
    for (const character of characterQuery.value) {
      const roles = character.roleTags ?? [];
      if (!roles.some((tag) => ["ruler", "lord-vassal", "lady", "claimant", "companion"].includes(tag))) continue;
      const currentFaction = character.currentFaction?.value;
      const staticFaction = character.staticIdentity?.moduleFaction?.value;
      const currentKingdom = currentFaction ? kingdomByIndex.get(currentFaction.index) : null;
      const staticKingdom = staticFaction ? kingdomByIndex.get(staticFaction.index) : null;
      let membershipKey = "unknown", membership = "Unknown membership", kingdomId = "all";
      if (character.currentFaction?.status === "INVALID_REFERENCE") { membershipKey = "invalid"; membership = "Invalid save faction reference"; }
      else if (currentKingdom) { membershipKey = "candidate"; membership = `Candidate · ${currentKingdom.name}`; kingdomId = currentKingdom.id; }
      else if (staticKingdom) { membershipKey = "candidate"; membership = `Static origin candidate · ${staticKingdom.name}`; kingdomId = staticKingdom.id; }
      else if (currentFaction) { membershipKey = "unknown"; membership = `Unknown membership · faction candidate: ${currentFaction.displayName ?? currentFaction.symbol ?? "Unknown"}`; }
      const rulerCandidate = currentFaction ? resolver.getRulerRelationship(character.reference.index) : null;
      const rulerInfo = rulerCandidate?.value?.ruler;
      const nestedRelation = rulerCandidate?.value?.relationship?.relation;
      const forces = nobleForces(character, territoryRows, game, activeModule.entities.troops);
      const ownedFiefs = territoryRows.filter(entry => entry.ownerIndex === character.reference.index);
      const staticFactionName = staticFaction?.displayName ?? staticFaction?.symbol ?? relationshipViewStatus(character.staticIdentity?.moduleFaction?.status ?? "UNKNOWN");
      const currentFactionName = currentFaction?.displayName ?? currentFaction?.symbol ?? relationshipViewStatus(character.currentFaction?.status ?? "UNKNOWN");
      characterRows.push({
        id: `troop:${character.reference.index}`, index: character.reference.index, symbol: character.symbolicId ?? `troop_${character.reference.index}`,
        name: displayEntityName(character.displayName) ?? character.symbolicId ?? `Character ${character.reference.index}`,
        roles, rolesText: roles.map((tag) => tag.replaceAll("-", " ")).join(" · ") || "Unclassified", occupation: character.currentOccupation.value ?? "Unknown",
        staticFaction: staticFactionName, staticFactionIndex: staticFaction?.index ?? null, staticFactionStatus: relationshipViewStatus(character.staticIdentity?.moduleFaction?.status ?? "UNKNOWN"),
        currentFaction: currentFactionName, currentFactionIndex: currentFaction?.index ?? null, currentFactionStatus: relationshipViewStatus(character.currentFaction?.status ?? "UNKNOWN"),
        membership, membershipKey, kingdomId, rulerName: rulerInfo?.displayName ?? (rulerCandidate?.issues?.[0] ?? "Unknown"), rulerSymbol: rulerInfo?.reference?.symbol ?? "", rulerIndex: rulerInfo?.reference?.index ?? null,
        rulerStatus: relationshipViewStatus(rulerCandidate?.status ?? "UNKNOWN"), rulerRelationForward: nestedRelation?.sourceToTarget?.value ?? null, rulerRelationReverse: nestedRelation?.targetToSource?.value ?? null,
        rulerRelationSymmetry: nestedRelation?.status ?? "Unavailable", rulerRelationStatus: relationshipViewStatus(nestedRelation?.status ?? rulerCandidate?.status ?? "UNKNOWN"),
        hasField: forces.field !== null, field: forces.field, fieldLabel: forceLabel(forces.strength), fieldBreakdown: forceBreakdown(forces.strength),
        garrisonCount: forces.garrisons ?? "?", ownedFiefs, ownedFiefSummary: ownedFiefs.length ? ownedFiefs.map((fief) => fief.name).join(", ") : "None resolved", compatibility: character.compatibility,
      });
    }
  }
  const playerPolitical = resolver.getPlayerPoliticalStatus();
  const political = playerPolitical.value;
  const politicalText = political?.status === "UNKNOWN" ? "Unknown — zero stored kingdom value does not prove independence" : `${political?.status?.replaceAll("_", " ") ?? "Unknown"}${political?.playersKingdom?.faction?.symbol ? ` · ${political.playersKingdom.faction.symbol}` : ""}`;
  const selectedId = store.get("kingdomSelectedId");
  const selectedNobleId = store.get("nobilitySelectedId");
  const selectedPartyId = store.get("kingdomTerritorySelectedId");
  const politicalVm = {
    status: political?.status ?? "UNKNOWN", text: politicalText,
    playerFaction: political?.storedTroopFaction?.value?.symbol ?? "Unknown",
    supportersFaction: political?.supportersFaction?.value?.symbol ?? "Unknown",
    kingdom: political?.playersKingdom?.faction?.symbol ?? "Unknown",
    ruler: political?.playersKingdom?.ruler?.reference?.symbol ?? "Unknown",
    limitations: political?.limitations?.join(" ") ?? playerPolitical.issues?.join(" ") ?? "Political membership is unresolved.",
  };
  const notice = compatibilityNotice();
  store.batch(() => {
    const heading = kingdomManagementHeading();
    store.set("kingdomsVm", { available: true, unavailable: false, reason: "", compatibility, conditional: compatibility !== "MATCHED_REFERENCE", notice, kingdomCount: rows.length, political: politicalVm, heading });
    store.set("kingdomRows", rows); store.set("nobilityRows", characterRows); store.set("kingdomTerritoryRows", territoryRows);
    const selected = rows.find((row) => row.id === selectedId) ?? rows.find((row) => row.classification === "npc-kingdom") ?? rows[0];
    store.set("kingdomSelectedId", selected?.id ?? "");
    if (!characterRows.some((row) => row.id === selectedNobleId)) store.set("nobilitySelectedId", characterRows[0]?.id ?? "");
    if (!territoryRows.some((row) => row.id === selectedPartyId)) store.set("kingdomTerritorySelectedId", territoryRows[0]?.id ?? "");
    store.set("kingdomPlayerPoliticalVm", politicalVm);
    store.set("nobilityVm", { available: true, candidateCount: characterRows.filter((row) => row.membershipKey === "candidate").length, unknownCount: characterRows.filter((row) => row.membershipKey === "unknown").length, confirmedCount: null, kingdomOptions: rows.map((row) => ({ value: row.id, label: `${row.name} · ${row.symbol}` })) });
    store.set("kingdomTerritoryVm", { available: true, total: territoryRows.length, kingdoms: rows.map((row) => ({ value: row.id, label: row.name })), counts: { town: territoryRows.filter((row) => row.kind === "town").length, castle: territoryRows.filter((row) => row.kind === "castle").length, village: territoryRows.filter((row) => row.kind === "village").length } });
    const selectedKingdom = rows.find((row) => row.id === store.get("kingdomSelectedId"));
    if (selectedKingdom) store.set("kingdomNameDraft", selectedKingdom.name);
    if (store.get("kingdomNameActionPreview")?.plan?.revision !== editorSession?.revision) store.set("kingdomNameActionPreview", null);
    store.set("kingdomDiplomacyRows", (selectedKingdom?.relations?.value ?? []).map(entry => {
      const forward = entry.relation?.sourceToTarget?.value ?? null;
      const reverse = entry.relation?.targetToSource?.value ?? null;
      const timer = key => [entry.outgoing[key], entry.incoming[key]].map(n => n ?? "?").join(" / ");
      const statusKey = forward == null || reverse == null || (forward < 0) !== (reverse < 0) ? "unknown"
        : forward < 0 ? "hostile" : entry.outgoing.truce > 0 && entry.incoming.truce > 0 ? "truce" : "unknown";
      return {
        id: entry.target.symbol ?? `faction:${entry.target.index}`, index: entry.target.index, symbol: entry.target.symbol,
        name: displayEntityName(entry.displayName) ?? entry.target.symbol, forward, reverse,
        forwardText: String(forward ?? "?"), reverseText: String(reverse ?? "?"),
        symmetry: entry.relation?.symmetry ?? "Unavailable", status: relationshipViewStatus(entry.status),
        timers: translate("war.timers", uiLocale, { truce: timer("truce"), cause: timer("provocation") }),
        diplomaticState: translate("war." + statusKey, uiLocale), inspect: translate("war.title", uiLocale),
        limitations: entry.relation?.limitations ?? entry.issues ?? [],
      };
    }));
  });
  updateKingdomNameControls();
}
function refreshPlayerViewModel() {
  if (store.get("showKingdomWorkspace")) refreshKingdomManagementViewModel();
  const context = resolverContextManager.current;
  if (!context || !game || !activeModule || !activeProfileEvaluation) {
    store.batch(() => {
      store.set("playerVm", unavailablePlayerView("Player identity could not be verified for the active save and module. Open raw data to inspect records directly."));
      store.set("inventoryVm", unavailableInventoryView("Player inventory is unavailable until a compatible player identity is verified."));
      store.set("playerInventoryRows", []);
      store.set("playerActionsVm", { enabled: false, disabled: true, reason: "Load a save and module with verified Native player evidence before editing these fields.", partial: false });
      store.set("playerActionPreview", null);
      store.set("inventoryActionsEnabled", false); store.set("inventoryActionsBlocked", true); store.set("inventoryActionsReason", "Inventory actions require a verified Native profile and player identity.");
      store.set("relationshipsVm", unavailableRelationships("Load a save and module to resolve player relationships.")); store.set("relationshipCharacters", []); store.set("relationshipFactions", []); store.set("relationshipSettlements", []);
      store.set("relationshipActionPreview", null);
      store.set("armyVm", { available: false, unavailable: true, heading: "Army & Companions", reason: "Load a save and module to inspect the player party.", stacks: [] });
    });
    updateInventoryActionControls();
    updateRelationshipActionControls();
    updateBulkControls();
    return;
  }

  // Both entry points refresh after showing the panel. Avoid constructing
  // all character, relationship and catalog rows behind the raw viewer.
  if (!store.get("showPlayerWorkspace")) return;

  if (store.get("playerSection") === "army") {
    const partyResult = createPartyResolver(context).getMainParty();
    if (partyResult.value) {
      const stacks = partyResult.value.stacks.map((stack) => ({
        id: `stack:${stack.index}`, index: stack.index, partyIndex: partyResult.value.reference.index,
        name: stack.troop.value?.name ?? stack.troop.value?.symbol ?? `Unknown troop ${stack.troop.rawValue ?? ""}`,
        symbol: stack.troop.value?.symbol ?? "", troopIndex: stack.troop.value?.index ?? null,
        total: stack.total.value ?? "Unknown", wounded: stack.wounded.value ?? "Unknown",
        kind: stack.prisoner.value === true ? "Prisoner stack candidate" : stack.prisoner.value === false ? "Party stack" : "Stack kind unknown",
        flags: stack.flags.value ?? "Unknown", status: stack.troop.status,
        countEditable: stack.troop.value?.index != null && !(Number(activeModule.entities.troops[stack.troop.value.index]?.flags) & 16),
      }));
      store.set("armyVm", { available: true, unavailable: false, heading: "Army & Companions", partyName: partyResult.value.name ?? "Main party", partyStatus: partyResult.status, stackCount: stacks.length, troops: stacks.filter((row) => row.kind === "Party stack").length, prisoners: stacks.filter((row) => row.kind === "Prisoner stack candidate").length, stacks, limitations: partyResult.value.limitations.join(" ") });
    } else store.set("armyVm", { available: false, unavailable: true, heading: "Army & Companions", reason: partyResult.issues?.join(" ") ?? "Player party is unavailable.", stacks: [] });
  }

  if (store.get("playerSection") === "enterprises") {
    const result = createEnterpriseResolver(context).listEnterpriseCandidates();
    if (result.value) {
      const rows = result.value.map((row) => ({ id: row.id, name: row.settlementName, kind: row.settlementKind, symbol: row.party.symbol, owner: row.owner.value?.displayName ?? row.owner.rawValue ?? "Unknown", produced: row.producedItem.itemSymbol ?? `Raw ${String(row.producedItem.rawValue)}`, values: ["producedItem", "productionOrder", "daysUntilComplete", "balance", "inputPrice", "outputPrice"].map((key) => `${key}=${String(row.slots[key].rawValue ?? "Unavailable")}`).join(" · "), status: row.classification }));
      store.set("enterpriseVm", { available: true, unavailable: false, rows, reason: result.issues.join(" ") });
    } else store.set("enterpriseVm", { available: false, unavailable: true, rows: [], reason: result.issues?.join(" ") ?? "Enterprise candidates are unavailable." });
  }
  if (store.get("playerSection") === "quests") {
    const result = createQuestResolver(context).listQuests();
    if (result.value) {
      const rows = result.value.map((row) => ({ id: row.id, index: row.index, symbol: row.symbol ?? "Unknown quest identity", title: row.title || "Unnamed saved quest", giver: row.giver || "Unknown", giverSymbol: row.giverReference.symbol ?? "Unresolved", progression: String(row.progression), number: String(row.number), startDate: String(row.startDate), status: row.status, reason: row.reason }));
      store.set("questVm", { available: true, unavailable: false, rows, reason: result.issues.join(" ") });
    } else store.set("questVm", { available: false, unavailable: true, rows: [], reason: result.issues?.join(" ") ?? "Quest data is unavailable." });
  }

  const player = createPlayerResolver(context);
  const characterResult = player.getCharacter();
  const identityResult = player.getIdentity();
  const compatibility = activeProfileEvaluation.compatibility?.state ?? "UNKNOWN";
  const notice = compatibilityNotice();
  if (!characterResult.value || !identityResult.value) {
    const unavailable = unavailablePlayerView(identityResult.issues?.join(" ") || "Player identity is unavailable under the active profile.");
    unavailable.compatibilityLabel = compatibility.replaceAll("_", " ");
    unavailable.showCompatibilityNotice = Boolean(notice);
    unavailable.compatibilityNotice = notice;
    const inventory = unavailableInventoryView("Inventory resolution requires a verified player identity.");
    inventory.showCompatibilityNotice = Boolean(notice); inventory.compatibilityNotice = notice;
    store.batch(() => { store.set("playerVm", unavailable); store.set("inventoryVm", inventory); store.set("playerInventoryRows", []); store.set("playerActionsVm", { enabled: false, disabled: true, reason: "Player identity is not verified; character actions are unavailable.", partial: false }); store.set("playerActionPreview", null); store.set("inventoryActionsEnabled", false); store.set("inventoryActionsBlocked", true); store.set("inventoryActionsReason", "Inventory actions require a verified Native profile and player identity."); });
    refreshRelationshipsViewModel(context, identityResult, player, compatibility);
    updateInventoryActionControls();
    updateBulkControls();
    return;
  }

  const character = characterResult.value;
  const troopIndex = identityResult.value.troopIndex;
  const shortId = `${identityResult.value.symbolicId} · ${troopIndex}`;
  const toMetric = (field) => displayValue(field, "Unknown");
  const attrs = Object.entries(character.attributes ?? {}).map(([id, field]) => ({
    id, label: ({ strength: "Strength", agility: "Agility", intelligence: "Intelligence", charisma: "Charisma" })[id] ?? id,
    icon: ({ strength: "✦", agility: "➶", intelligence: "⌘", charisma: "♛" })[id] ?? "•", value: toMetric(field),
  }));
  const dev = [
    ["troop-level", "Troop level", character.development.troopLevel], ["header-level", "Header level", character.development.headerLevel],
    ["experience", "Stored experience", character.development.experience], ["attribute-points", "Attribute points", character.points.attribute],
    ["skill-points", "Skill points", character.points.skill], ["proficiency-points", "Proficiency points", character.points.proficiency],
    ["health", "Stored health", character.development.storedHealth],
  ].map(([id, label, field]) => ({ id, label, value: toMetric(field) }));
  const skills = (character.development.skills ?? []).map((entry, index) => ({
    id: entry.id ?? entry.field ?? `skill-${index}`, name: entry.displayName ?? entry.field ?? `Skill ${index + 1}`,
    technicalId: entry.id ?? "", value: displayValue({ value: entry.value }, "Unknown"), troopIndex,
  }));
  const proficiencies = (character.development.proficiencies ?? []).map((entry, index) => ({
    id: entry.id ?? entry.field ?? `proficiency-${index}`, name: entry.displayName ?? entry.field ?? `Proficiency ${index + 1}`,
    technicalId: entry.id ?? "", value: displayValue({ value: entry.value }, "Unknown"),
  }));
  const politicalValue = character.political ?? {};
  const political = [
    { id: "stored-faction", label: "Stored troop faction", value: politicalValue.storedTroopFaction?.value?.symbol ?? "Unknown", detail: politicalValue.storedTroopFaction?.interpretation ?? "" },
    { id: "player-faction", label: "Player faction", value: politicalValue.playerFaction?.value?.symbol ?? "Unknown", detail: "Static module reference" },
    { id: "supporters", label: "Supporters faction", value: politicalValue.supportersFaction?.value?.symbol ?? "Unknown", detail: "Static module reference" },
    { id: "kingdom", label: "Players kingdom (stored)", value: politicalValue.playersKingdom?.value === undefined ? "Unknown" : `Stored value ${displayValue(politicalValue.playersKingdom)}`, detail: "Current membership or independence is not inferred" },
  ];
  const levelMismatch = character.development.troopLevel?.value !== undefined && character.development.headerLevel?.value !== undefined && character.development.troopLevel.value !== character.development.headerLevel.value;
  const playerVm = {
    available: true, unavailable: false, name: identityResult.value.displayName || "Unnamed character", identityLabel: shortId,
    levelLabel: `Level ${toMetric(character.development.troopLevel)}`, compatibilityLabel: compatibility.replaceAll("_", " "),
    conditional: compatibility !== "MATCHED_REFERENCE", showCompatibilityNotice: Boolean(notice), compatibilityNotice: notice,
    summary: { gold: toMetric(character.gold), renown: toMetric(character.reputation.renown), honor: toMetric(character.reputation.honor), rightToRule: toMetric(character.reputation.rightToRule) },
    attributes: attrs, development: dev, skills, proficiencies, political,
    skillCount: `${skills.length} stored`, levelMismatch,
    levelWarning: "Header level and troop level differ. Both stored values are shown separately.",
    sourceNote: `Resolved from ${identityResult.value.symbolicId} and ${identityResult.value.party.symbolicId}; profile evidence: ${compatibility}.`,
    rawActionLabel: "Open raw troop record", troopIndex,
  };

  const probeAction = (actionId, params) => {
    try {
      const plan = createActionPlan(gameActions, { actionId, params, context, editor: editorSession, profileEvaluation: activeProfileEvaluation });
      return { ok: plan.applicable, reason: plan.failures[0] ?? "" };
    } catch (error) { return { ok: false, reason: error.message }; }
  };
  const actionChecks = [
    probeAction("player.setGold", { value: String(character.gold?.value ?? "") }),
    probeAction("player.setAttribute", { value: String(character.attributes?.strength?.value ?? ""), attribute: "strength" }),
    probeAction("player.setAvailablePoints", { attributePoints: character.points?.attribute?.value, skillPoints: character.points?.skill?.value, proficiencyPoints: character.points?.proficiency?.value }),
    probeAction("player.setReputation", { renown: String(character.reputation?.renown?.value ?? ""), honor: String(character.reputation?.honor?.value ?? ""), rightToRule: String(character.reputation?.rightToRule?.value ?? "") }),
  ];
  const actionAllowed = Boolean(editorSession) && actionChecks.every((check) => check.ok);
  const actionReason = !editorSession ? "This save is read-only because its round-trip or module validation did not pass." : actionChecks.find((check) => !check.ok)?.reason ?? "";
  const playerActionsVm = { enabled: actionAllowed, disabled: !actionAllowed, reason: actionAllowed && compatibility !== "MATCHED_REFERENCE" ? notice : actionReason, partial: actionAllowed && compatibility !== "MATCHED_REFERENCE" };

  const inventoryResolver = createInventoryResolver(context);
  const inventoryResult = inventoryResolver.getInventory();
  const equipmentResult = inventoryResolver.getEquipment();
  const itemLabels = {
    weapon_1: ["Weapon 1", "⚔"], weapon_2: ["Weapon 2", "⚔"], weapon_3: ["Weapon 3", "⚔"], weapon_4: ["Weapon 4", "⚔"],
    head: ["Head", "◉"], body: ["Body", "▣"], gloves: ["Gloves", "◌"], foot: ["Feet", "⌁"], horse: ["Horse", "♞"], food: ["Food", "◇"],
  };
  const equipment = Object.entries(equipmentResult.value?.slots ?? {}).map(([id, item]) => {
    const [label, icon] = itemLabels[id] ?? [id, "◇"];
    const invalid = item.status === "INVALID_REFERENCE";
    const empty = item.empty === true;
    return {
      id, label, icon, empty, invalid, hasReference: !empty && !invalid && Number.isSafeInteger(item.itemKindIndex) && item.itemKindIndex >= 0,
      name: invalid ? "Invalid item reference" : empty ? "Empty" : displayEntityName(item.displayName) ?? item.symbolicId ?? "Unnamed item",
      modifier: item.modifier?.symbol ? item.modifier.symbol.replace(/^imod_/, "").replaceAll("_", " ") : item.modifier?.value === 0 ? "Plain" : "Modifier unknown",
      modifierValue: item.modifier?.value,
      symbol: item.symbolicId ?? (invalid ? `item index ${item.itemKindIndex}` : ""), statusLabel: invalid ? "Invalid reference" : empty ? "Empty" : "Stored",
      note: id === "food" && item.activation?.configuredDisabled === true ? "Configured disabled by module" : id === "food" && item.activation?.configuredDisabled === null ? "Food slot configuration unknown" : "",
      itemIndex: item.itemKindIndex, configuredDisabled: id === "food" && item.activation?.configuredDisabled === true,
    };
  });
  const inventorySlots = inventoryResult.value?.slots ?? [];
  const inventoryRows = inventorySlots.map((item) => {
    const invalid = item.status === "INVALID_REFERENCE";
    const empty = item.empty === true;
    return {
      id: `inventory-${item.slotIndex}`, slotIndex: item.slotIndex, itemIndex: item.itemKindIndex, empty, invalid,
      hasReference: !empty && !invalid && Number.isSafeInteger(item.itemKindIndex) && item.itemKindIndex >= 0,
      name: invalid ? "Invalid item reference" : empty ? "Empty slot" : displayEntityName(item.displayName) ?? item.symbolicId ?? "Unnamed item",
      modifier: item.modifier?.symbol ? item.modifier.symbol.replace(/^imod_/, "").replaceAll("_", " ") : item.modifier?.value === 0 ? "Plain" : "Modifier unknown",
      modifierValue: item.modifier?.value,
      symbol: item.symbolicId ?? (invalid ? `item index ${item.itemKindIndex}` : ""), slotLabel: `Slot ${item.slotIndex}`, statusLabel: invalid ? "Invalid reference" : empty ? "Empty" : "Stored",
      icon: invalid ? "!" : empty ? "·" : "◇",
    };
  });
  if (itemCatalogModule !== context.snapshot.module) {
    itemCatalogModule = context.snapshot.module;
    activeItemCatalog = createItemCatalog(itemCatalogModule);
  }
  const catalogRows = activeItemCatalog?.items?.filter((item) => !item.systemItem).map((item) => ({
    index: item.index, id: item.id, displayName: item.displayName, categoryId: item.category.id,
    categoryTitle: item.category.title, value: item.value, knownType: item.category.known,
  })) ?? [];
  const playerInventoryVm = {
    available: Boolean(inventoryResult.value && equipmentResult.value), unavailable: !(inventoryResult.value && equipmentResult.value),
    unavailableMessage: inventoryResult.issues?.join(" ") || equipmentResult.issues?.join(" ") || "The active profile does not permit inventory resolution.",
    name: playerVm.name, summary: `${inventoryResult.value?.occupiedCount ?? 0} occupied records · ${inventoryResult.value?.serializedSlotCount ?? 0} serialized slots`,
    gold: toMetric(character.gold), showCompatibilityNotice: Boolean(notice), compatibilityNotice: notice,
    equipment, equipmentCount: `${equipment.length} slots`, catalogCount: `${activeItemCatalog?.count ?? 0} module items`, capacityNote: "Serialized records are shown; usable capacity and item quantity are unknown.",
    countLabel: `${inventoryResult.value?.occupiedCount ?? 0} occupied`, sourceNote: `Inventory data for ${identityResult.value.symbolicId}; profile evidence: ${compatibility}.`, troopIndex,
  };
  store.batch(() => {
    store.set("playerVm", playerVm); store.set("inventoryVm", playerInventoryVm);
    store.set("playerInventoryRows", inventoryRows);
    const selectedSlot = store.get("inventorySelectedSlot");
    const selectedRow = inventoryRows.find((row) => row.slotIndex === selectedSlot && row.hasReference);
    if (!selectedRow) store.set("inventorySelectedSlot", null);
    const selectedEquipment = equipment.find((entry) => entry.id === store.get("inventoryEquipmentTarget"));
    const equipmentSelection = Boolean(store.get("inventorySelectedIsEquipment") && selectedEquipment && !selectedEquipment.empty && !selectedEquipment.invalid);
    if (!equipmentSelection) store.set("inventorySelectedIsEquipment", false);
    const hasSelection = Boolean(selectedRow || equipmentSelection);
    store.set("hasSelectedInventorySlot", Number.isInteger(store.get("inventorySelectedSlot")));
    store.set("noSelectedInventorySlot", !Number.isInteger(store.get("inventorySelectedSlot")));
    store.set("inventorySelectionAvailable", hasSelection);
    store.set("itemCatalogRows", catalogRows);
    if (!catalogRows.some((item) => item.index === store.get("itemCatalogSelected")?.index)) store.set("itemCatalogSelected", null);
    store.set("playerActionsVm", playerActionsVm);
    store.set("goldDraft", String(character.gold?.value ?? ""));
    store.set("attributeDrafts", Object.fromEntries(Object.entries(character.attributes ?? {}).map(([key, field]) => [key, String(field?.value ?? "")])));
    store.set("attributePointsDraft", String(character.points?.attribute?.value ?? ""));
    store.set("skillPointsDraft", String(character.points?.skill?.value ?? ""));
    store.set("proficiencyPointsDraft", String(character.points?.proficiency?.value ?? ""));
    store.set("renownDraft", String(character.reputation?.renown?.value ?? ""));
    store.set("honorDraft", String(character.reputation?.honor?.value ?? ""));
    store.set("rightToRuleDraft", String(character.reputation?.rightToRule?.value ?? ""));
    store.set("playerActionPreview", null);
  });
  refreshRelationshipsViewModel(context, identityResult, player, compatibility);
  const { failures } = inventoryAccess({ context, editor: editorSession, profileEvaluation: activeProfileEvaluation });
  store.batch(() => {
    store.set("inventoryActionsEnabled", !failures);
    store.set("inventoryActionsBlocked", Boolean(failures));
    store.set("inventoryActionsReason", failures?.[0] ?? translate("add.ready", uiLocale, { compatibility }));
  });
  updateInventoryActionControls();
  updateBulkControls();
}

function setPlayerActionMessage(message, isError = false) {
  const text = String(message ?? "");
  store.batch(() => { store.set("playerActionMessage", text); store.set("playerActionSuccess", isError ? "" : text); store.set("playerActionMessageError", Boolean(isError)); });
}
function updateInventoryActionControls() {
  const enabled = store.get("inventoryActionsEnabled");
  for (const button of document.querySelectorAll("[data-inventory-action]")) {
    button.disabled = !enabled;
    button.title = enabled ? "Creates a preview and applies as one undoable edit." : store.get("inventoryActionsReason");
  }
}
function updateRelationshipActionControls() {
  const selected = store.get("selectedRelationshipCharacter");
  const enabled = Boolean(selected?.writeEnabled);
  const reason = selected?.writeReason ?? "Select a supported character after loading a compatible save and module.";
  for (const control of document.querySelectorAll("[data-relationship-write-control]")) {
    control.disabled = !enabled;
    control.title = enabled ? "Creates a preview, then applies one undoable direct base-relation edit." : reason;
  }
  const reasonNode = document.querySelector("[data-relationship-write-reason]");
  if (reasonNode) reasonNode.textContent = enabled ? "Direct base relation editing is available for this target. Effective relation remains read-only." : reason;
}
function updateBulkControls() {
  const compatibility = activeProfileEvaluation?.compatibility?.state;
  const enabled = Boolean(editorSession && activeProfileEvaluation?.profile?.id === "native" && allowsIndependentFields(activeProfileEvaluation?.compatibility));
  for (const control of document.querySelectorAll("[data-bulk-control]")) {
    control.disabled = !enabled;
    control.title = enabled ? "Uses registered single-target actions and one all-or-nothing preview." : `Bulk semantic edits are unavailable for ${compatibility ?? "unknown"} profile compatibility or a read-only save.`;
  }
  for (const toolbar of document.querySelectorAll(".bulk-toolbar[data-bulk-kind]")) {
    const normalize = toolbar.querySelector('[data-model="bulkOperation"] option[value="normalize"]');
    if (normalize) normalize.disabled = !["character", "faction"].includes(toolbar.dataset.bulkKind);
  }
  const apply = document.querySelector("[data-bulk-apply]");
  if (apply) apply.disabled = !enabled || store.get("bulkActionPreview")?.applicable !== true;
}
function updateCharacterPairControls() {
  const selected = store.get("selectedCharacterPair");
  const enabled = Boolean(selected?.writeEnabled);
  const reason = selected?.writeReason ?? "Select a character pair with both supported relation slots.";
  for (const control of document.querySelectorAll("[data-character-pair-control]")) {
    const operation = control.dataset.operation;
    const playerPair = selected?.playerPair;
    const asymmetricDelta = selected?.symmetry === "ASYMMETRIC" && ["addMutual", "subtractMutual"].includes(operation);
    control.disabled = !enabled || (playerPair && operation === "normalizePair") || asymmetricDelta;
    control.title = control.disabled ? (playerPair && operation === "normalizePair" ? "Player relations do not use the mutual pairwise slot mechanism." : asymmetricDelta ? "This pair is asymmetric. Choose an explicit mutual value to normalize it before adding or subtracting." : reason) : "Creates a preview; apply is one undoable direct save edit.";
  }
  const reasonNode = document.querySelector("[data-character-pair-write-reason]");
  if (reasonNode) reasonNode.textContent = enabled
    ? selected.playerPair ? "Player uses the existing player base-relation action; base and effective values remain separate." : "Both relation slots are present. This direct edit will not run Native campaign side effects."
    : reason;
}
function updateFactionActionControls() {
  const source = Number(store.get("factionSourceDraft")), target = Number(store.get("factionTargetDraft"));
  const context = resolverContextManager.current;
  const relation = Number.isSafeInteger(source) && Number.isSafeInteger(target) && context?.active
    ? createRelationshipResolver(context).getFactionRelation(source, target) : null;
  const sourceDefinition = activeModule?.entities?.factions?.[source], targetDefinition = activeModule?.entities?.factions?.[target];
  const sourceName = displayEntityName(sourceDefinition?.name) ?? sourceDefinition?.id ?? `Faction ${source}`;
  const targetName = displayEntityName(targetDefinition?.name) ?? targetDefinition?.id ?? `Faction ${target}`;
  store.set("factionPairVm", relation?.value ? {
    available: true, status: relationshipViewStatus(relation.status), sourceName, targetName,
    forward: String(relation.value.sourceToTarget.value), reverse: String(relation.value.targetToSource.value),
    symmetry: relation.value.symmetry, reason: (relation.value.limitations ?? []).join(" "),
  } : { available: false, status: relationshipViewStatus(relation?.status ?? "UNKNOWN"), sourceName, targetName, forward: "Unavailable", reverse: "Unavailable", symmetry: "Unavailable", reason: relation?.issues?.join(" ") || "Select two factions to inspect their stored directional values." });
  const eligibility = Number.isSafeInteger(source) && Number.isSafeInteger(target) && activeProfileEvaluation && editorSession
    ? evaluateFactionPairWriteEligibility({ source, target, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation })
    : { enabled: false, reason: "Select two faction records after loading a compatible save and module." };
  for (const control of document.querySelectorAll("[data-faction-write-control]")) {
    const operation = control.dataset.operation;
    const asymmetryBlocks = !eligibility.enabled || (!eligibility.symmetric && ["addMutual", "subtractMutual"].includes(operation));
    control.disabled = asymmetryBlocks;
    control.title = asymmetryBlocks ? (!eligibility.enabled ? eligibility.reason : "The pair is asymmetric. Choose an explicit shared value to normalize it before adding or subtracting.") : "Direct stored Float32 pair edit; this does not change diplomatic state.";
  }
  const reason = document.querySelector("[data-faction-write-reason]");
  if (reason) reason.textContent = eligibility.enabled ? "Both raw matrix entries are present. This direct edit does not execute Native diplomacy." : eligibility.reason;
}
function updateSettlementActionControls() {
  const selected = store.get("selectedRelationshipSettlement");
  const eligibility = selected && activeProfileEvaluation && editorSession
    ? evaluateSettlementRelationWriteEligibility({ settlement: selected.index, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation })
    : { enabled: false, reason: "Select a present town or village to check direct relation editing." };
  for (const control of document.querySelectorAll("[data-settlement-write-control]")) {
    control.disabled = !eligibility.enabled;
    control.title = eligibility.enabled ? "Direct center-side relation edit; this does not run Native script side effects." : eligibility.reason;
  }
  const reason = document.querySelector("[data-settlement-write-reason]");
  if (reason) reason.textContent = eligibility.enabled ? "Direct center relation editing is available for this town or village." : eligibility.reason;
}

function previewFactionRelation(operation, input) {
  const source = Number(store.get("factionSourceDraft")), target = Number(store.get("factionTargetDraft"));
  const actionSuffix = operation === "setMutual" ? "setMutual" : operation === "normalizePair" ? "normalizePair" : operation;
  try {
    const plan = createActionPlan(gameActions, { actionId: `relationship.faction.${actionSuffix}`, params: { source, target, value: input }, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation });
    if (!plan.applicable) throw new Error(plan.failures.join(" "));
    store.batch(() => { store.set("factionActionPreview", { plan, source: plan.details.source.symbol ?? `Faction ${source}`, target: plan.details.target.symbol ?? `Faction ${target}`, beforeA: String(plan.details.previous.sourceToTarget), beforeB: String(plan.details.previous.targetToSource), after: String(plan.details.next.sourceToTarget), warnings: plan.warnings.join(" ") }); store.set("factionActionMessage", "Review this direct stored pair edit. No save data has changed yet."); store.set("factionActionError", false); });
  } catch (error) { store.batch(() => { store.set("factionActionPreview", null); store.set("factionActionMessage", error.message); store.set("factionActionError", true); }); }
}
function applyFactionRelationPreview() {
  const preview = store.get("factionActionPreview");
  if (!preview || !editorSession) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    store.batch(() => { store.set("factionActionPreview", null); store.set("factionRelationDraft", String(preview.plan.details.next.sourceToTarget)); store.set("factionActionMessage", `Updated both stored faction relation entries in one undoable edit. Use Export Save to create a new file.${result.observerErrors.length ? ` ${result.observerErrors.length} UI observer notification(s) failed after commit.` : ""}`); store.set("factionActionError", false); });
    store.set("relationshipSelectedFactionId", `faction:${preview.plan.details.target.index}`);
  } catch (error) { store.batch(() => { store.set("factionActionMessage", error.message); store.set("factionActionError", true); }); }
}
function previewSettlementRelation(operation, input) {
  const selected = store.get("selectedRelationshipSettlement");
  const actionSuffix = operation === "setBase" ? "setBase" : operation;
  if (!selected) { store.set("settlementActionMessage", "Select a settlement first."); store.set("settlementActionError", true); return; }
  try {
    const plan = createActionPlan(gameActions, { actionId: `relationship.settlement.${actionSuffix}`, params: { settlement: selected.index, value: input }, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation });
    if (!plan.applicable) throw new Error(plan.failures.join(" "));
    store.batch(() => { store.set("settlementActionPreview", { plan, name: selected.name, kind: selected.kindLabel, before: String(plan.details.previous), after: String(plan.details.next), warnings: plan.warnings.join(" ") }); store.set("settlementActionMessage", "Review this direct center relation edit. No save data has changed yet."); store.set("settlementActionError", false); });
  } catch (error) { store.batch(() => { store.set("settlementActionPreview", null); store.set("settlementActionMessage", error.message); store.set("settlementActionError", true); }); }
}
function applySettlementRelationPreview() {
  const preview = store.get("settlementActionPreview");
  if (!preview || !editorSession) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    store.batch(() => { store.set("settlementActionPreview", null); store.set("settlementRelationDraft", String(preview.plan.details.next)); store.set("settlementActionMessage", `Updated the settlement relation in one undoable edit. Use Export Save to create a new file.${result.observerErrors.length ? ` ${result.observerErrors.length} UI observer notification(s) failed after commit.` : ""}`); store.set("settlementActionError", false); });
    store.set("relationshipSelectedSettlementId", `settlement:${preview.plan.details.settlement.index}`);
  } catch (error) { store.batch(() => { store.set("settlementActionMessage", error.message); store.set("settlementActionError", true); }); }
}
function previewCharacterPair(operation, input) {
  const selected = store.get("selectedCharacterPair");
  const sourceId = store.get("characterManagementSourceId");
  const sourceIndex = Number(sourceId.split(":")[1]);
  if (!selected || !Number.isSafeInteger(sourceIndex)) { store.set("characterPairMessage", "Select a source and target character first."); store.set("characterPairError", true); return; }
  const playerIndex = activeModule?.entities?.troops?.find((entry) => entry.id === "trp_player")?.index ?? -1;
  let actionId, params;
  if (selected.playerPair) {
    if (operation === "normalizePair") { store.set("characterPairMessage", "Player relations use the separate player base/effective mechanism and cannot be normalized as a mutual pair."); store.set("characterPairError", true); return; }
    const relationAction = operation === "setMutual" ? "setBase" : operation === "addMutual" ? "addBase" : operation === "subtractMutual" ? "subtractBase" : null;
    if (!relationAction) return;
    actionId = `relationship.player.${relationAction}`;
    params = { target: sourceIndex === playerIndex ? selected.index : sourceIndex, value: String(input ?? "") };
  } else {
    const relationAction = { setMutual: "setMutual", addMutual: "addMutual", subtractMutual: "subtractMutual", normalizePair: "normalizePair" }[operation];
    actionId = `relationship.character.${relationAction}`;
    params = { source: sourceIndex, target: selected.index, value: String(input ?? "") };
  }
  try {
    const plan = createActionPlan(gameActions, { actionId, params, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation });
    if (!plan.applicable) throw new Error(plan.failures.join(" ") || "This character relationship action is unavailable.");
    const display = (value) => value === undefined ? "Unknown" : String(value);
    const detail = plan.details;
    const beforeA = detail?.previous?.sourceToTarget ?? plan.changes[0]?.before;
    const beforeB = detail?.previous?.targetToSource ?? (plan.changes.length > 1 ? plan.changes[1].before : undefined);
    const afterA = detail?.next?.sourceToTarget ?? plan.changes[0]?.value;
    const afterB = detail?.next?.targetToSource ?? (plan.changes.length > 1 ? plan.changes[1].value : undefined);
    store.batch(() => {
      store.set("characterPairPreview", { plan, source: store.get("characterManagementVm").sourceName, target: selected.name, beforeA: display(beforeA), beforeB: display(beforeB), afterA: display(afterA), afterB: display(afterB), pathA: plan.changes[0]?.path.join("."), pathB: plan.changes[1]?.path.join(".") ?? "Player-specific slot", compatibility: activeProfileEvaluation.compatibility.state, warnings: plan.warnings.join(" "), playerPair: selected.playerPair });
      store.set("characterPairMessage", "Review the direct stored relationship edit. The save has not changed.");
      store.set("characterPairError", false);
    });
  } catch (error) {
    store.batch(() => { store.set("characterPairPreview", null); store.set("characterPairMessage", error.message); store.set("characterPairError", true); });
  }
}
function applyCharacterPairPreview() {
  const preview = store.get("characterPairPreview");
  if (!preview?.plan) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    store.batch(() => { store.set("characterPairPreview", null); store.set("characterPairMessage", `Updated the relationship as one undoable editor change. Use Export Save to create a new file.${result.observerErrors.length ? ` ${result.observerErrors.length} UI observer notification(s) failed after commit.` : ""}`); store.set("characterPairError", false); });
    refreshPlayerViewModel();
  } catch (error) {
    store.batch(() => { store.set("characterPairMessage", error.message); store.set("characterPairError", true); });
  }
}
const BULK_SELECTION_KEYS = Object.freeze({ player: "bulkPlayerSelection", character: "bulkCharacterSelection", faction: "bulkFactionSelection", settlement: "bulkSettlementSelection" });
function bulkSelectionKey(kind) { return BULK_SELECTION_KEYS[kind] ?? null; }
function toggleBulkSelection(kind, id) {
  const key = bulkSelectionKey(kind);
  if (!key || !id) return;
  const current = store.get(key) ?? [];
  store.batch(() => { store.set(key, current.includes(id) ? current.filter((value) => value !== id) : [...current, id]); store.set("bulkActionPreview", null); store.set("bulkActionMessage", ""); });
}
function bulkRowsFor(kind) {
  const computed = { player: "visibleRelationshipCharacters", character: "filteredCharacterPairRows", faction: "visibleRelationshipFactions", settlement: "visibleRelationshipSettlements" }[kind];
  return computed ? store.get(computed) ?? [] : [];
}
function selectBulkTargets(kind, scope) {
  const key = bulkSelectionKey(kind);
  if (!key) return;
  const ids = scope === "visible"
    ? [...document.querySelectorAll(`.bulk-row-toggle[data-bulk-kind="${kind}"]`)].filter((element) => {
      const rect = element.getBoundingClientRect();
      const container = element.closest(".relationship-grid-body");
      const bounds = container?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
      return element.getClientRects().length > 0 && rect.bottom > bounds.top && rect.top < bounds.bottom && rect.bottom > 0 && rect.top < innerHeight;
    }).map((element) => element.dataset.rowId).filter(Boolean)
    : bulkRowsFor(kind).map((row) => row.id);
  store.batch(() => { store.set(key, [...new Set([...(store.get(key) ?? []), ...ids])]); store.set("bulkActionPreview", null); store.set("bulkActionMessage", ""); });
}
function clearBulkSelection(kind) {
  const key = bulkSelectionKey(kind);
  if (key) store.batch(() => { store.set(key, []); store.set("bulkActionPreview", null); store.set("bulkActionMessage", ""); });
}
function parseBulkIndex(id, namespace) {
  const match = new RegExp(`^${namespace}:(\\d+)$`).exec(String(id));
  return match ? Number(match[1]) : -1;
}
function bulkRequestsFor(kind, ids, operation, value) {
  if (operation === "normalize" && !["character", "faction"].includes(kind)) {
    throw new Error("Explicit normalization is available only for character-pair and faction-pair relations.");
  }
  if (kind === "player") {
    const suffix = operation === "add" ? "addBase" : operation === "subtract" ? "subtractBase" : "setBase";
    return ids.map((id) => ({ actionId: `relationship.player.${suffix}`, params: { target: parseBulkIndex(id, "troop"), value } }));
  }
  if (kind === "character") {
    const source = parseBulkIndex(store.get("characterManagementSourceId"), "troop");
    if (source < 0) throw new Error("Choose a source character before planning character-pair changes.");
    const suffix = operation === "add" ? "addMutual" : operation === "subtract" ? "subtractMutual" : operation === "normalize" ? "normalizePair" : "setMutual";
    const playerIndex = activeModule?.entities?.troops?.find(({ id }) => id === "trp_player")?.index ?? -1;
    const families = new Set();
    const requests = ids.map((id) => {
      const target = store.get("characterRelationRows").find((row) => row.id === id)?.index ?? -1;
      if (source === playerIndex || target === playerIndex) {
        if (operation === "normalize") throw new Error("Player-specific relations do not use mutual pair normalization; choose Set to set the stored player base relation.");
        families.add("player");
        return { actionId: `relationship.player.${operation === "add" ? "addBase" : operation === "subtract" ? "subtractBase" : "setBase"}`, params: { target: source === playerIndex ? target : source, value } };
      }
      families.add("pair");
      return { actionId: `relationship.character.${suffix}`, params: { source, target, value } };
    });
    if (families.size > 1) throw new Error("This selection mixes player-specific and NPC pair relation scales. Separate those target types before planning.");
    return requests;
  }
  if (kind === "faction") {
    const source = Number(store.get("factionSourceDraft"));
    if (!Number.isSafeInteger(source)) throw new Error("Choose a source faction before planning faction changes.");
    const suffix = operation === "add" ? "addMutual" : operation === "subtract" ? "subtractMutual" : operation === "normalize" ? "normalizePair" : "setMutual";
    return ids.map((id) => ({ actionId: `relationship.faction.${suffix}`, params: { source, target: parseBulkIndex(id, "faction"), value } }));
  }
  if (kind === "settlement") {
    const suffix = operation === "add" ? "addBase" : operation === "subtract" ? "subtractBase" : "setBase";
    return ids.map((id) => ({ actionId: `relationship.settlement.${suffix}`, params: { settlement: parseBulkIndex(id, "settlement"), value } }));
  }
  throw new Error("Unknown bulk relationship target category.");
}
function bulkChildLabel(child) {
  const details = child.details ?? {};
  if (details.source?.name && details.target?.name) return `${details.source.name} ↔ ${details.target.name}`;
  if (details.target?.name) return details.target.name;
  if (details.sourceSymbol && details.targetSymbol) return `${details.sourceSymbol} ↔ ${details.targetSymbol}`;
  if (details.settlement?.symbol) return details.settlement.symbol;
  return child.targetEntityId ?? child.actionId;
}
function bulkChildRow(child, index) {
  const changes = child.changes ?? [];
  return {
    id: `${child.targetEntityId ?? child.actionId}:${index}`, target: bulkChildLabel(child),
    before: changes.map((change) => String(change.before)).join(" / ") || "—",
    after: changes.map((change) => String(change.value)).join(" / ") || "—",
    state: child.applicable ? "Ready" : "Blocked", reason: child.failures?.join(" ") ?? "",
  };
}
function prepareBulkRelationshipAction(kind) {
  const key = bulkSelectionKey(kind);
  if (!key) return;
  try {
    const ids = [...new Set(store.get(key) ?? [])];
    if (!ids.length) throw new Error("Select one or more targets first.");
    const requests = bulkRequestsFor(kind, ids, store.get("bulkOperation"), store.get("bulkValue"));
    const plan = createCompositeActionPlan(gameActions, { requests, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation });
    const preview = {
      plan, kind, targetCount: ids.length, applicableCount: plan.applicableCount, invalidCount: plan.invalidCount,
      noOpCount: plan.noOpCount, changeCount: plan.changes.length, applicable: plan.applicable, status: plan.status,
      rows: plan.childPlans.map(bulkChildRow), failures: plan.failures.join(" "), warnings: plan.warnings.join(" "),
      actionLabel: store.get("bulkOperation").replaceAll("-", " ").toUpperCase(),
      scale: kind === "faction" ? "Raw Float32 faction values; fixture-observed −1..1" : kind === "settlement" ? "Stored center relation; Native script-backed −100..99" : "Stored integer character relation; source-backed −100..100",
    };
    store.batch(() => { store.set("bulkActionPreview", preview); store.set("bulkActionMessage", plan.applicable ? "Review this all-or-nothing preview. No save data has changed." : "This plan cannot be applied. Review blocked targets; no save data has changed."); });
    updateBulkControls();
  } catch (error) { store.batch(() => { store.set("bulkActionPreview", null); store.set("bulkActionMessage", error.message); }); }
}
function applyBulkRelationshipAction() {
  const preview = store.get("bulkActionPreview");
  if (!preview?.applicable || !preview.plan) return;
  try {
    const result = executeCompositeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    store.batch(() => { store.set("bulkActionPreview", null); store.set("bulkActionMessage", `Applied ${result.targetCount} target(s), ${result.paths.length} field change(s), as one undoable edit.${result.observerErrors.length ? ` ${result.observerErrors.length} observer notification(s) failed after commit.` : ""}`); });
    refreshPlayerViewModel(); refreshCharacterPairRows();
  } catch (error) { store.set("bulkActionMessage", error.message); }
}

function previewPlayerRelationship(operation, input) {
  const selected = store.get("selectedRelationshipCharacter");
  if (!selected) { store.set("relationshipActionMessage", "Select a relationship target first."); store.set("relationshipActionError", true); return; }
  const actionId = operation === "setBase" ? "relationship.player.setBase" : operation === "addBase" ? "relationship.player.addBase" : "relationship.player.subtractBase";
  try {
    const plan = createActionPlan(gameActions, { actionId, params: { target: selected.index, value: String(input ?? "") }, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation });
    if (!plan.applicable) throw new Error(plan.failures.join(" ") || "This relationship action is unavailable.");
    const change = plan.changes[0];
    const displayValue = (value) => typeof value === "bigint" ? value.toString() : String(value);
    store.batch(() => {
      store.set("relationshipActionPreview", {
        plan,
        target: selected.name,
        before: displayValue(change.before), after: displayValue(change.value),
        path: change.path.join("."), honor: selected.details.honor.display,
        reputation: selected.details.reputation.display,
        effective: selected.details.effective.display,
        effectiveAfter: "Unknown until the resolver can safely evaluate Native division and clamp behavior.",
        warnings: plan.warnings.join(" "),
      });
      store.set("relationshipActionMessage", "Review the direct base-relation edit. Save data has not changed.");
      store.set("relationshipActionError", false);
    });
  } catch (error) {
    store.batch(() => { store.set("relationshipActionPreview", null); store.set("relationshipActionMessage", error.message); store.set("relationshipActionError", true); });
  }
}
function applyPlayerRelationshipPreview() {
  const preview = store.get("relationshipActionPreview");
  if (!preview?.plan) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    store.batch(() => {
      store.set("relationshipActionPreview", null);
      store.set("relationshipActionMessage", `Updated ${preview.target}'s stored base relationship as one undoable edit. Use Export Save to write a new file.${result.observerErrors.length ? ` ${result.observerErrors.length} UI observer notification(s) failed after commit.` : ""}`);
      store.set("relationshipActionError", false);
    });
    refreshPlayerViewModel();
  } catch (error) {
    store.batch(() => { store.set("relationshipActionMessage", error.message); store.set("relationshipActionError", true); });
  }
}
function playerActionContext() {
  const context = resolverContextManager.current;
  if (!context || !editorSession || !activeProfileEvaluation) throw new Error("No editable save session is active.");
  return context;
}
function makePlayerActionPlan(actionId, params) {
  return createActionPlan(gameActions, { actionId, params, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation });
}
function selectCatalogItem(index) {
  const item = activeItemCatalog?.getByIndex(index);
  if (!item) return;
  store.set("itemCatalogSelected", {
    index: item.index, id: item.id, displayName: item.displayName, category: item.category.title,
    flags: item.flags.toString(), capabilities: item.capabilities.toString(), value: item.value, weight: item.weight, abundance: item.abundance,
    headArmor: item.headArmor, bodyArmor: item.bodyArmor, legArmor: item.legArmor, difficulty: item.difficulty,
    hitPoints: item.hitPoints, speedRating: item.speedRating, missileSpeed: item.missileSpeed,
    weaponLength: item.weaponLength, maxAmmo: item.maxAmmo, meshVariationCount: item.meshVariations.length,
    thrustDamage: `${item.thrust.amount} ${item.thrust.type} (raw ${item.thrust.raw})`, swingDamage: `${item.swing.amount} ${item.swing.type} (raw ${item.swing.raw})`,
    modifiers: item.modifiers.map(({ value, name }) => ({ value, name: name.replace(/^imod_/, "").replaceAll("_", " ") })),
    modifierSummary: item.modifiers.map(({ name }) => name.replace(/^imod_/, "").replaceAll("_", " ")).join(", ") || "Plain only",
  });
}
function selectInventorySlot(slot) {
  const row = store.get("playerInventoryRows").find((entry) => entry.slotIndex === slot);
  if (!row || row.empty || row.invalid) return;
  store.batch(() => {
    store.set("inventorySelectedSlot", slot); store.set("inventorySelectedIsEquipment", false);
    store.set("hasSelectedInventorySlot", true); store.set("noSelectedInventorySlot", false); store.set("inventorySelectionAvailable", true);
    const item = activeItemCatalog?.getByIndex(row.itemIndex);
    const modifiers = [...(item?.modifiers ?? [])];
    if (Number.isInteger(row.modifierValue) && !modifiers.some(({ value }) => value === row.modifierValue)) {
      const name = gameEnums.ItemModifier.find(({ value }) => value === row.modifierValue)?.name;
      modifiers.push({ value: row.modifierValue, name: `Current stored value (${name ?? row.modifierValue})` });
    }
    store.set("selectedInventoryModifiers", modifiers);
    store.set("inventoryModifierDraft", String(row.modifierValue ?? 0));
    store.set("inventoryActionPreview", null);
  });
}
function selectEquipmentSlot(slot) {
  const item = store.get("inventoryVm").equipment?.find((entry) => entry.id === slot);
  if (!item) return;
  store.batch(() => {
    store.set("inventoryEquipmentTarget", slot); store.set("inventorySelectedSlot", null); store.set("inventorySelectedIsEquipment", !item.empty && !item.invalid);
    store.set("hasSelectedInventorySlot", false); store.set("noSelectedInventorySlot", true);
    store.set("inventorySelectionAvailable", !item.empty && !item.invalid);
    const definition = activeItemCatalog?.getByIndex(item.itemIndex);
    const modifiers = [...(definition?.modifiers ?? [])];
    if (Number.isInteger(item.modifierValue) && !modifiers.some(({ value }) => value === item.modifierValue)) {
      const name = gameEnums.ItemModifier.find(({ value }) => value === item.modifierValue)?.name;
      modifiers.push({ value: item.modifierValue, name: `Current stored value (${name ?? item.modifierValue})` });
    }
    store.set("selectedInventoryModifiers", modifiers);
    store.set("inventoryModifierDraft", String(item.modifierValue ?? 0));
    store.set("inventoryActionPreview", null);
  });
}
function inventoryActionRows(plan) {
  return plan.changes.map((change) => {
    const path = change.path.join("."), field = change.path.at(-1);
    const value = (input) => field === "item_kind_id" && input >= 0 ? (plan.actionId === "inventory.copyObserved" ? activeModule.entities.item_kinds[input]?.id : activeItemCatalog?.getByIndex(input)?.displayName) ?? `Item ${input}` : String(input);
    const slot = change.path.at(-2);
    if (plan.details?.targets) {
      const title = translate(field === "modifier" ? "add.mod" : "add." + field, uiLocale);
      const before = field === "item_kind_id" && change.before === -1 ? translate("add.vacant", uiLocale) : value(change.before);
      return { path, label: `#${slot} · ${title}`, before, after: value(change.value) };
    }
    return { path, label: field === "item_kind_id" ? "Item" : field === "_1" ? "Raw field" : field === "hit_points" ? "Raw hit points" : "Modifier", before: value(change.before), after: value(change.value) };
  });
}
function editRoster(promote, browse = false) {
  const editor = editorSession, module = activeModule;
  openRosterDialog({
    editor, module, evaluation: activeProfileEvaluation, promote, browse,
    current: () => editor === editorSession && module === activeModule,
    t: key => translate("roster." + key, uiLocale),
    applied() {
      store.set("armyActionPreview", null);
      store.set("armyActionMessage", translate("roster.done", uiLocale));
      refreshPlayerViewModel();
    },
  });
}

for (const dialog of document.querySelectorAll("#add-item-dialog, #roster-dialog, #transfer-review")) {
  dialog.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      dialog.close();
    }
  });
}

const openAddItem = createAddItemDialog({
  t: (key, values) => translate(key, uiLocale, values),
  preview: (params, copy) => previewInventoryAction(copy ? "inventory.copyObserved" : "inventory.addItem", { ...params, locale: uiLocale }),
});
document.querySelector("#add-item").addEventListener("click", () => {
  const native = Boolean(editorSession && store.get("inventoryActionsEnabled"));
  const observed = editorSession && !native ? observedBagEvidence(game, activeModule, editorSession.dirtyPaths) : null;
  const index = observed ? 0 : store.get("inventoryVm")?.troopIndex;
  openAddItem({ module: activeModule, troop: game?.troops?.[index],
    enabled: native || Boolean(observed), observed,
    selected: store.get("itemCatalogSelected") });
});

function previewInventoryAction(actionId, params) {
  try {
    const plan = createActionPlan(gameActions, { actionId, params, context: playerActionContext(), editor: editorSession, profileEvaluation: activeProfileEvaluation });
    if (!plan.applicable) throw new Error(plan.failures.join(" ") || "This inventory action is unavailable.");
    store.batch(() => {
      store.set("inventoryActionPreview", { plan, rows: inventoryActionRows(plan), warnings: plan.warnings.map((text, index) => ({ id: `warning-${index}`, text })) });
      store.set("inventoryActionMessage", "");
      store.set("inventoryActionError", false);
    });
  } catch (error) {
    store.batch(() => { store.set("inventoryActionMessage", error.message); store.set("inventoryActionError", true); store.set("inventoryActionPreview", null); });
    return error.message;
  }
}
function applyInventoryPreview() {
  const preview = store.get("inventoryActionPreview");
  if (!preview?.plan) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    const message = translate("add.applied", uiLocale, { count: result.paths.length });
    const warning = result.observerErrors.length ? " " + translate("add.refresh", uiLocale, { count: result.observerErrors.length }) : "";
    store.batch(() => {
      store.set("inventoryActionPreview", null);
      store.set("inventoryActionMessage", message + warning);
      store.set("inventoryActionError", false);
    });
    refreshPlayerViewModel();
  } catch (error) {
    store.batch(() => { store.set("inventoryActionMessage", error.message); store.set("inventoryActionError", true); });
  }
}
function actionPlanRows(plan) {
  const labels = { gold: "Gold", strength: "Strength", agility: "Agility", intelligence: "Intelligence", charisma: "Charisma", attribute_points: "Attribute points", skill_points: "Skill points", proficiency_points: "Proficiency points", renown: "Renown", global_variables: "Reputation value" };
  return plan.changes.map((change) => ({
    path: change.path.join("."), label: labels[change.path.at(-1)] ?? change.path.at(-1),
    before: displayValue({ value: change.before }), after: displayValue({ value: change.value }),
  }));
}
function runPlayerAction(actionId, params, preview = false) {
  try {
    const plan = makePlayerActionPlan(actionId, params);
    if (!plan.applicable) throw new Error(plan.failures.join(" ") || "This action is unavailable.");
    if (preview) {
      store.set("playerActionPreview", { rows: actionPlanRows(plan), warning: plan.warnings.join(" "), plan });
      setPlayerActionMessage("Review the proposed changes. The save has not changed.");
      return;
    }
    const result = executeActionPlan({ plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    const note = result.observerErrors.length ? ` The change was applied, but ${result.observerErrors.length} UI observer notification(s) failed.` : "";
    setPlayerActionMessage(`Applied ${result.paths.length} field change${result.paths.length === 1 ? "" : "s"} as one undoable edit.${note}`);
    refreshPlayerViewModel();
  } catch (error) { setPlayerActionMessage(error.message, true); }
}
function submitPlayerFieldAction(event, kind, actionId, valueKey) {
  const form = event?.target?.closest?.("form") ?? event?.currentTarget;
  const values = new FormData(form);
  const params = { [valueKey]: values.get(valueKey) };
  if (kind === "attribute") params.attribute = values.get("attribute");
  runPlayerAction(actionId, params, false);
}
function submitPlayerMultiForm(_event, kind) {
  if (kind === "points") runPlayerAction("player.setAvailablePoints", { attributePoints: store.get("attributePointsDraft"), skillPoints: store.get("skillPointsDraft"), proficiencyPoints: store.get("proficiencyPointsDraft") }, true);
  else runPlayerAction("player.setReputation", { renown: store.get("renownDraft"), honor: store.get("honorDraft"), rightToRule: store.get("rightToRuleDraft") }, true);
}
function prepareBulkAttributes() {
  runPlayerAction("player.setAttributes", store.get("attributeDrafts"), true);
}
function applyPlayerPreview() {
  const preview = store.get("playerActionPreview");
  if (!preview?.plan) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: playerActionContext(), profileEvaluation: activeProfileEvaluation });
    store.set("playerActionPreview", null);
    setPlayerActionMessage(`Applied ${result.paths.length} field changes as one undoable edit.${result.observerErrors.length ? ` ${result.observerErrors.length} UI observer notification(s) failed after commit.` : ""}`);
    refreshPlayerViewModel();
  } catch (error) { setPlayerActionMessage(error.message, true); }
}
function prepareCharacterAction(actionId, params) {
  try {
    const context = resolverContextManager.current;
    const plan = createActionPlan(gameActions, { actionId, params, context, editor: editorSession, profileEvaluation: activeProfileEvaluation });
    const labels = { gold: "Gold", strength: "Strength", agility: "Agility", intelligence: "Intelligence", charisma: "Charisma", renown: "Renown" };
    const selected = store.get("selectedManagedCharacter");
    const preview = {
      plan, applicable: plan.applicable, actionLabel: gameActions.get(actionId)?.title ?? actionId,
      target: selected?.name ?? `Troop ${params.target}`, warnings: plan.warnings.join(" "), failures: plan.failures.join(" "),
      rows: plan.changes.map((change) => ({ id: change.path.join("."), label: labels[change.path.at(-1)] ?? change.path.at(-1), path: change.path.join("."), before: displayValue({ value: change.before }), after: displayValue({ value: change.value }) })),
    };
    store.batch(() => { store.set("characterActionPreview", preview); store.set("characterActionMessage", plan.applicable ? "Review the proposed direct save-field changes. Nothing has been applied yet." : preview.failures); store.set("characterActionError", !plan.applicable); });
  } catch (error) { store.batch(() => { store.set("characterActionPreview", { applicable: false, failures: error.message, rows: [], warnings: "" }); store.set("characterActionMessage", error.message); store.set("characterActionError", true); }); }
}
function applyCharacterActionPreview() {
  const preview = store.get("characterActionPreview");
  if (!preview?.plan || !preview.plan.applicable) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: resolverContextManager.current, profileEvaluation: activeProfileEvaluation });
    store.batch(() => { store.set("characterActionPreview", null); store.set("characterActionMessage", `Applied ${result.paths.length} field change${result.paths.length === 1 ? "" : "s"} as one undoable edit.${result.observerErrors.length ? ` ${result.observerErrors.length} UI observer notification(s) failed after commit.` : ""}`); store.set("characterActionError", false); });
    refreshPlayerViewModel(); refreshCharacterPairRows(); refreshKingdomManagementViewModel();
  } catch (error) { store.batch(() => { store.set("characterActionMessage", error.message); store.set("characterActionError", true); }); }
}
function prepareKingdomNameAction(faction, name) {
  try {
    const plan = createActionPlan(gameActions, { actionId: "kingdom.setName", params: { faction, name }, context: resolverContextManager.current, editor: editorSession, profileEvaluation: activeProfileEvaluation });
    const labels = { name: "Saved faction name", renamed: "Use saved name" };
    const preview = { plan, applicable: plan.applicable, name: String(name ?? ""), symbol: plan.details?.symbol ?? store.get("selectedKingdomRow")?.symbol ?? "", warnings: plan.warnings.join(" "), failures: plan.failures.join(" "), rows: plan.changes.map((change) => ({ id: change.path.join("."), path: change.path.join("."), label: labels[change.path.at(-1)] ?? change.path.at(-1), before: displayValue({ value: change.before }), after: displayValue({ value: change.value }) })) };
    store.batch(() => { store.set("kingdomNameActionPreview", preview); store.set("kingdomNameActionMessage", plan.applicable ? "Review the direct saved-name change. The module identity stays the same." : preview.failures); store.set("kingdomNameActionError", !plan.applicable); });
  } catch (error) { store.batch(() => { store.set("kingdomNameActionPreview", { applicable: false, failures: error.message, rows: [], warnings: "" }); store.set("kingdomNameActionMessage", error.message); store.set("kingdomNameActionError", true); }); }
}
function applyKingdomNamePreview() {
  const preview = store.get("kingdomNameActionPreview");
  if (!preview?.plan || !preview.plan.applicable) return;
  try {
    const result = executeActionPlan({ plan: preview.plan, registry: gameActions, editor: editorSession, context: resolverContextManager.current, profileEvaluation: activeProfileEvaluation });
    store.batch(() => { store.set("kingdomNameActionPreview", null); store.set("kingdomNameActionMessage", `Updated ${result.paths.length} saved faction fields in one undoable edit. Export Save writes a new file.`); store.set("kingdomNameActionError", false); });
    refreshKingdomManagementViewModel();
  } catch (error) { store.batch(() => { store.set("kingdomNameActionMessage", error.message); store.set("kingdomNameActionError", true); }); }
}
function setPlayerSectionState(section) {
  document.querySelector(".workspace")?.classList.remove("kingdom-mode");
  document.querySelector(".workspace")?.classList.add("player-mode");
  store.batch(() => {
    store.set("showKingdomWorkspace", false); store.set("kingdomManagementActive", false); store.set("kingdomPropertiesActive", false);
    store.set("playerSection", section); store.set("showPlayerWorkspace", true);
    store.set("playerSectionCharacter", section === "character"); store.set("playerSectionInventory", section === "inventory"); store.set("playerSectionRelationships", section === "relationships"); store.set("playerSectionCharacters", section === "characters"); store.set("playerSectionArmy", section === "army"); store.set("playerSectionEnterprises", section === "enterprises"); store.set("playerSectionQuests", section === "quests");
    store.set("playerCharacterActive", section === "character"); store.set("playerInventoryActive", section === "inventory"); store.set("playerRelationshipsActive", section === "relationships"); store.set("playerArmyActive", section === "army"); store.set("playerEnterprisesActive", section === "enterprises"); store.set("playerQuestsActive", section === "quests"); store.set("charactersManagementActive", section === "characters");
    store.set("charactersAllActive", section === "characters" && store.get("charactersManagementTab") === "all"); store.set("charactersRelationshipsActive", section === "characters" && store.get("charactersManagementTab") === "relationships");
  });
}
function forceLabel(strength) {
  return strength ? translate("forces.count", uiLocale, strength) : "?";
}
function forceBreakdown(strength) {
  return strength?.rows.map(row => row.name + " × " + row.count + " (" + row.wounded + ")").join(" · ") ?? "?";
}

const kingdomTrail = [];
function clearKingdomTrail() {
  store.set("kingdomRawReturn", false);
  kingdomTrail.length = 0;
  store.set("kingdomBackAvailable", false);
}
function visitKingdomRecord(section, id) {
  const key = section === "nobility" ? "nobilitySelectedId" : "kingdomTerritorySelectedId";
  const from = store.get("kingdomSection");
  if (from !== section && !(from === "properties" && section === "territories")) {
    const keys = ["kingdomSection", "nobilitySelectedId", "kingdomTerritorySelectedId",
      "nobilitySearch", "nobilityKingdomFilter", "nobilityRoleFilter", "nobilityMembershipFilter",
      "kingdomTerritorySearch", "kingdomTerritoryKingdomFilter", "kingdomTerritoryTypeFilter",
      "kingdomTerritoryOwnerFilter", "kingdomTerritoryStatusFilter"];
    kingdomTrail.push(Object.fromEntries(keys.map(k => [k, store.get(k)])));
    if (kingdomTrail.length > 20) kingdomTrail.shift();
    store.batch(() => {
      store.set("kingdomBackAvailable", true);
      const prefix = section === "nobility" ? "nobility" : "kingdomTerritory";
      for (const k of keys.filter(k => k.startsWith(prefix) && !k.endsWith("Id"))) store.set(k, k.endsWith("Search") ? "" : "all");
      store.set(key, id);
    });
    activateKingdomSection(section);
  } else store.set(key, id);
}
function restoreKingdomView() {
  const state = kingdomTrail.pop();
  if (!state) return;
  activateKingdomSection(state.kingdomSection);
  store.batch(() => {
    for (const [key, value] of Object.entries(state)) store.set(key, value);
    store.set("kingdomBackAvailable", kingdomTrail.length > 0);
  });
}
function activateKingdomSection(section = "all", restoring = false) {
  store.set("kingdomRawReturn", false);
  const selected = ["all", "nobility", "territories", "properties", "diplomacy"].includes(section) ? section : "all";
  const workspace = document.querySelector(".workspace");
  workspace?.classList.remove("player-mode"); workspace?.classList.add("kingdom-mode");
  store.batch(() => {
    store.set("showPlayerWorkspace", false); store.set("showKingdomWorkspace", true); store.set("kingdomManagementActive", true);
    store.set("playerCharacterActive", false); store.set("playerInventoryActive", false); store.set("playerRelationshipsActive", false); store.set("playerArmyActive", false);
    store.set("charactersManagementActive", false); store.set("charactersAllActive", false); store.set("charactersRelationshipsActive", false);
    store.set("kingdomSection", selected); store.set("kingdomAllActive", selected === "all"); store.set("kingdomNobilityActive", selected === "nobility");
    store.set("kingdomTerritoriesActive", selected === "territories" || selected === "properties"); store.set("kingdomPropertiesActive", selected === "properties"); store.set("kingdomDiplomacyActive", selected === "diplomacy");
    if (!restoring && selected === "properties") { store.set("kingdomTerritoryKingdomFilter", "all"); store.set("kingdomTerritoryOwnerFilter", "player"); }
  });
  refreshKingdomManagementViewModel();
}
function activatePlayerSection(section) {
  if (!game) { store.set("status", "Load a save and module before opening Player management."); return; }
  setPlayerSectionState(["inventory", "relationships", "army", "enterprises", "quests"].includes(section) ? section : "character");
  refreshPlayerViewModel();
}
function openCharacterManagementAt(index, tab = "all") {
  if (!Number.isSafeInteger(index) || index < 0) return;
  activateCharacterManagement(tab);
  store.batch(() => { store.set("characterManagementSelectedId", `troop:${index}`); store.set("characterManagementSourceId", `troop:${index}`); store.set("characterManagementTargetId", ""); store.set("characterActionPreview", null); });
  refreshCharacterPairRows();
}
function openCharacterRelationshipsAt(index) { openCharacterManagementAt(index, "relationships"); }
function activateCharacterManagement(tab = "all") {
  if (!game) { store.set("status", "Load a save and module before opening character management."); return; }
  setPlayerSectionState("characters");
  const selected = tab === "relationships" ? "relationships" : "all";
  store.batch(() => { store.set("charactersManagementTab", selected); store.set("charactersManagementTabAll", selected === "all"); store.set("charactersManagementTabRelations", selected === "relationships"); store.set("charactersAllActive", selected === "all"); store.set("charactersRelationshipsActive", selected === "relationships"); store.set("characterPairPreview", null); store.set("characterPairMessage", ""); });
  refreshPlayerViewModel();
  refreshCharacterPairRows();
}
function activateRelationshipTab(tab) {
  if (!["characters", "factions", "settlements"].includes(tab)) return;
  store.batch(() => {
    store.set("relationshipTab", tab); store.set("relationshipTabCharacters", tab === "characters");
    store.set("relationshipTabFactions", tab === "factions"); store.set("relationshipTabSettlements", tab === "settlements");
  });
  updateFactionActionControls();
  updateSettlementActionControls();
}
function openPlayerRawRecord(category, index) {
  if (!game || !Number.isSafeInteger(index) || index < 0) return;
  const fromKingdom = store.get("showKingdomWorkspace");
  activateCategory(category);
  store.set("kingdomRawReturn", fromKingdom);
  const id = `${category}:${index}`;
  showProperties(id);
}
function openPlayerRawFallback() {
  if (!game) return;
  activateCategory("overview");
}
function categoryEntries(id) {
  if (!game) return [];
  if (id === "game_data") return [game];
  const path = categoryDefinitions.get(id)?.path;
  if (!path) return [];
  const value = path.split(".").reduce((part, key) => part?.[key], game);
  return Array.isArray(value) ? value : value?.items ?? [];
}
function itemName(item, index, category) {
  if (category === "game_data") return "Saved Game State";
  if (item?.present === false) return `[${index}] Empty`;
  const name = item?.name?.value ?? item?.title?.value ?? item?.party_id?.value ?? item?.text?.value ?? item?.id;
  const moduleType = categoryDefinitions.get(category)?.entityType ?? category;
  const moduleDef = activeModule?.entities?.[moduleType]?.[index];
  const displayName = [name, moduleDef?.name, moduleDef?.id].find((candidate) => candidate != null && String(candidate).trim() !== "");
  return String(displayName ?? `${category} ${index}`);
}
function closeManagementViews() {
  store.set("showPlayerWorkspace", false);
  store.set("showKingdomWorkspace", false); store.set("kingdomManagementActive", false);
  document.querySelector(".workspace")?.classList.remove("player-mode", "kingdom-mode");
  store.set("playerCharacterActive", false); store.set("playerInventoryActive", false); store.set("playerRelationshipsActive", false); store.set("playerArmyActive", false);
}

function activateCategory(id) {
  store.set("kingdomRawReturn", false);
  const definition = categoryDefinitions.get(id);
  if (!definition || !game) return;
  closeManagementViews();
  const counts = categoryCounts(game);
  const entries = categoryEntries(id);
  const changedPaths = editorSession?.dirtyPaths ?? [];
  const rows = id === "overview" ? overviewRows(counts) : entries.map((item, index) => {
    const label = id === "global_variables" ? activeModule?.variables?.[index]?.id ?? `Variable ${index}` : itemName(item, index, id);
    const prefix = getEntryPath(id, index).join(".");
    return { id: `${id}:${index}`, label, detail: `#${index}`, index, category: id, changed: changedPaths.some((path) => path === prefix || path.startsWith(`${prefix}.`)) };
  });
  store.batch(() => {
    store.set("selectedCategory", id); store.set("panelTitle", definition.title); store.set("categories", makeCategories(counts, id));
    store.set("itemRows", rows); store.set("selectedId", ""); store.set("selectedRecordIds", []);
  });
  updateSelectionControls();
  dataList.scrollTop = 0; store.set("listStart", 0); queueMicrotask(updateListWindow);
  clearProperties();
}
function overviewRows(counts) {
  return definitions.filter(({ id }) => id !== "overview").map(({ id, title }) => ({
    id: `overview:${id}`, label: title, detail: `${(counts[id] ?? 0).toLocaleString()} records`, index: 0, category: id,
  }));
}
function showProperties(id) {
  const row = store.get("itemRows").find((item) => item.id === id);
  if (!row) return;
  if (row.id.startsWith("overview:")) { activateCategory(row.category); return; }
  const item = categoryEntries(row.category)[row.index];
  if (item === undefined) return;
  activeInspectorRow = row;
  selectedRecordPath = getEntryPath(row.category, row.index);
  store.batch(() => { store.set("selectedId", id); store.set("showEmptyProperties", false); store.set("showSelectedProperties", true); });
  renderProperties(item, row, selectedRecordPath);
}
function renderProperties(item, row, basePath) {
  const container = document.querySelector(".property-fields");
  container.replaceChildren();
  const heading = document.createElement("div"); heading.className = "property-titlebar";
  const title = document.createElement("h3"); title.textContent = row.label;
  const open = document.createElement("button"); open.type = "button"; open.dataset.uiAction = "openInspectorWindow"; open.dataset.recordId = row.id;
  open.textContent = inspectorWindows.has(row.id) ? "Window open" : "Open window"; open.disabled = inspectorWindows.has(row.id);
  open.setAttribute("aria-label", inspectorWindows.has(row.id) ? `${row.label} window open` : `Open ${row.label} in window`);
  const pin = document.createElement("button"); pin.type = "button"; pin.dataset.uiAction = "pinInspectorRecord";
  const isPinned = pinnedInspectorRows.some((entry) => entry.id === row.id);
  pin.textContent = isPinned ? "Pinned" : "Pin record"; pin.disabled = isPinned; pin.setAttribute("aria-label", isPinned ? `${row.label} pinned` : `Pin ${row.label} in inspector`);
  heading.append(title, open, pin); container.append(heading);
  if (pinnedInspectorRows.length) renderInspectorTabs(container, row.id);
  renderRecordFields(item, row, basePath, container);
}

function renderRecordFields(item, row, basePath, container) {
  const rootType = editorSession?.schemaAt(basePath);
  if (rootType && rootType.kind !== "record" && rootType.kind !== "recordRef" && rootType.kind !== "optionalRecord") {
    renderPropertyNode(container, row.label, item, rootType, basePath, 0);
    return;
  }
  const moduleCollection = categoryDefinitions.get(row.category)?.entityType;
  const entityType = ({ factions: "faction", info_pages: "info_page", item_kinds: "item_kind", map_icons: "map_icon", menus: "menu", meshes: "mesh", particle_systems: "particle_system", parties: "party", party_templates: "party_template", quests: "quest", scenes: "scene", strings: "string", tableau_materials: "tableau_material", troops: "troop" })[moduleCollection];
  const moduleEntities = entityType && activeModule?.entities?.[moduleCollection];
  const templateIndex = Number(item.party_template_id?.value ?? item.party_template_id);
  const templateDefinition = activeModule?.entities?.party_templates?.[templateIndex];
  const entity = { index: row.index, id: moduleEntities?.[row.index]?.id ?? item.id, templateIndex, templateId: templateDefinition?.id };
  const metadataSlots = entityType && activeModule?.metadata ? activeModule.metadata.getSlotsFor(entityType, entity, item.slots?.length ?? 0) : null;
  appendOptionalRecordPresenceControl(container, row.label, basePath, item);
  if (item?.present === false) return;
  for (const [key, value] of Object.entries(item)) {
    if (["originalValue", "rawBytes", "bits", "raw", "presenceRaw", "originalPresent", "present"].includes(key)) continue;
    const path = [...basePath, key];
    renderPropertyNode(container, key, value, editorSession?.schemaAt(path), path, 0, null, metadataSlots);
  }
}
function appendOptionalRecordPresenceControl(container, label, path, value) {
  if (editorSession?.schemaAt(path)?.kind !== "optionalRecord") return;
  const line = document.createElement("div"); line.className = "property-row optional-record-row";
  const fieldLabel = document.createElement("span"); fieldLabel.className = "property-label"; fieldLabel.textContent = "Record presence";
  const button = document.createElement("button"); button.type = "button"; button.className = "optional-record-toggle";
  button.dataset.optionalRecordPath = JSON.stringify(path); button.dataset.optionalRecordPresent = String(value?.present !== true);
  button.textContent = value?.present === true ? "Make record empty" : "Create record";
  button.setAttribute("aria-label", value?.present === true ? `Make ${label} empty` : `Create record for ${label}`);
  line.append(fieldLabel, button); container.append(line);
}

function renderInspectorTabs(container, activeId) {
  const tabs = document.createElement("nav"); tabs.className = "property-tabs"; tabs.setAttribute("aria-label", "Pinned property records");
  for (const row of pinnedInspectorRows) {
    const tab = document.createElement("div"); tab.className = "property-tab-wrap";
    const select = document.createElement("button"); select.type = "button"; select.className = "property-tab"; select.dataset.propertyTab = row.id; select.setAttribute("aria-current", row.id === activeId ? "page" : "false"); select.textContent = row.label;
    const close = document.createElement("button"); close.type = "button"; close.className = "property-tab-close"; close.dataset.closePropertyTab = row.id; close.setAttribute("aria-label", `Close ${row.label}`); close.textContent = "×";
    tab.append(select, close); tabs.append(tab);
  }
  container.append(tabs);
}
function showPinnedInspectorRecord(id) {
  const row = pinnedInspectorRows.find((entry) => entry.id === id);
  if (!row) return;
  const item = categoryEntries(row.category)[row.index];
  if (item === undefined) return;
  activeInspectorRow = row; selectedRecordPath = getEntryPath(row.category, row.index);
  store.batch(() => { store.set("selectedId", row.id); store.set("showEmptyProperties", false); store.set("showSelectedProperties", true); });
  renderProperties(item, row, selectedRecordPath);
}
function refreshInspector() {
  if (activeInspectorRow && editorSession && selectedRecordPath) {
    const item = editorSession.get(selectedRecordPath);
    renderProperties(item, activeInspectorRow, selectedRecordPath);
  }
  refreshInspectorWindows();
}
function pinInspectorRecord() {
  if (!activeInspectorRow || pinnedInspectorRows.some((row) => row.id === activeInspectorRow.id)) return;
  if (pinnedInspectorRows.length >= 12) { store.set("status", "The inspector can pin up to 12 records."); return; }
  pinnedInspectorRows.push(activeInspectorRow);
  refreshInspector();
}
function closeInspectorTab(id) {
  const index = pinnedInspectorRows.findIndex((row) => row.id === id);
  if (index < 0) return;
  pinnedInspectorRows.splice(index, 1);
  if (activeInspectorRow?.id === id) {
    const next = pinnedInspectorRows.at(-1);
    if (next) showPinnedInspectorRecord(next.id);
    else clearProperties();
  } else refreshInspector();
}

function openInspectorWindow(id) {
  if (!activeInspectorRow || activeInspectorRow.id !== id || !editorSession || inspectorWindows.has(id)) return;
  openRecordWindow([activeInspectorRow]);
}
function openSelectedRecordsWindow() {
  const selectedIds = store.get("selectedRecordIds");
  if (selectedIds.length < 2 || !editorSession) return;
  const rows = store.get("itemRows").filter((row) => selectedIds.includes(row.id));
  if (rows.length < 2) return;
  openRecordWindow(rows);
}
function openRecordWindow(rows) {
  const orderedRows = [...rows];
  const id = orderedRows.length === 1 ? orderedRows[0].id : orderedRows.length ? `selection:${orderedRows.map((row) => row.id).sort().join("|")}` : `empty:${++emptyInspectorSequence}`;
  if (inspectorWindows.has(id)) { inspectorWindows.get(id).dialog.focus(); return; }
  const title = orderedRows.length === 1 ? orderedRows[0].label : orderedRows.length ? groupedRecordTitle(orderedRows.length) : "Empty property window";
  const dialog = document.createElement("dialog"); dialog.className = "record-window"; dialog.dataset.recordId = id;
  const titlebar = document.createElement("div"); titlebar.className = "record-window-titlebar";
  const heading = document.createElement("h3"); heading.textContent = title;
  const close = document.createElement("button"); close.type = "button"; close.dataset.uiAction = "closeInspectorWindow"; close.dataset.recordId = id; close.setAttribute("aria-label", `Close ${title} window`); close.textContent = "×";
  titlebar.append(heading, close);
  const fields = document.createElement("div"); fields.className = "record-window-fields";
  dialog.append(titlebar, fields);
  const position = inspectorWindows.size % 8;
  dialog.style.left = `${24 + position * 28}px`; dialog.style.top = `${70 + position * 28}px`;
  document.body.append(dialog);
  const records = orderedRows.map((row) => ({ row, path: getEntryPath(row.category, row.index) }));
  inspectorWindows.set(id, { rows: orderedRows, records, title, dialog, fields });
  dialog.addEventListener("dragover", (event) => {
    if ([...(event.dataTransfer?.types ?? [])].includes("application/x-warbender-record")) { event.preventDefault(); event.dataTransfer.dropEffect = "link"; }
  });
  dialog.addEventListener("drop", (event) => {
    const recordId = event.dataTransfer?.getData("application/x-warbender-record");
    const row = store.get("itemRows").find((item) => item.id === recordId);
    if (!row) return;
    event.preventDefault(); addGroupedWindowRecord(id, row);
  });
  dialog.addEventListener("close", () => {
    if (inspectorWindows.get(id)?.dialog === dialog) inspectorWindows.delete(id);
    dialog.remove();
    renderWindowManager(); refreshInspector();
  });
  enableWindowDragging(dialog, titlebar);
  dialog.show();
  renderInspectorWindowFields(inspectorWindows.get(id));
  renderWindowManager();
}
function renderInspectorWindowFields(windowEntry) {
  if (!editorSession || !windowEntry) return;
  const { records, fields } = windowEntry;
  windowEntry.renderGeneration = (windowEntry.renderGeneration ?? 0) + 1;
  const renderGeneration = windowEntry.renderGeneration;
  fields.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("p"); empty.className = "muted"; empty.textContent = "Drag a record from the data list into this window."; fields.append(empty);
  }
  if (records.length > 1) {
    const sharedHost = document.createElement("div"); sharedHost.className = "shared-properties-host"; fields.append(sharedHost);
    requestAnimationFrame(() => {
      if (!sharedHost.isConnected || windowEntry.renderGeneration !== renderGeneration
        || inspectorWindows.get(windowEntry.dialog.dataset.recordId) !== windowEntry) return;
      renderSharedPropertyFields(records, sharedHost);
    });
  }
  if (records.length === 1) {
    const show = document.createElement("button"); show.type = "button"; show.dataset.uiAction = "showRecordInList";
    show.dataset.recordId = records[0].row.id; show.textContent = "Show in data list"; show.className = "record-window-show-in-list";
    fields.append(show);
  }
  for (const { row, path } of records) {
    const host = document.createElement(records.length > 1 ? "details" : "div");
    if (records.length > 1) {
      host.className = "grouped-record"; host.open = true;
      const summary = document.createElement("summary"); summary.textContent = row.label; host.append(summary);
      const show = document.createElement("button"); show.type = "button"; show.dataset.uiAction = "showRecordInList";
      show.dataset.recordId = row.id; show.textContent = "Show in data list"; show.setAttribute("aria-label", `Show ${row.label} in data list`); host.append(show);
      const remove = document.createElement("button"); remove.type = "button"; remove.dataset.uiAction = "removeGroupedRecord";
      remove.dataset.windowId = windowEntry.dialog.dataset.recordId; remove.dataset.recordId = row.id;
      remove.textContent = "Remove from window"; remove.setAttribute("aria-label", `Remove ${row.label} from this window`); host.append(remove);
    }
    const recordFields = document.createElement("div");
    if (records.length > 1) recordFields.className = "grouped-record-fields";
    const render = () => {
      if (!host.isConnected || !fields.isConnected || !editorSession || windowEntry.renderGeneration !== renderGeneration
        || inspectorWindows.get(windowEntry.dialog.dataset.recordId) !== windowEntry) return;
      renderRecordFields(editorSession.get(path), row, path, recordFields);
    };
    host.append(recordFields); fields.append(host);
    if (records.length > 1) requestAnimationFrame(render);
    else render();
  }
}
function fieldInputValue(value) {
  return value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "value") ? value.value : value;
}
function fieldValuesEqual(left, right) {
  const a = fieldInputValue(left), b = fieldInputValue(right);
  return Object.is(a, b);
}
function editorTypeSignature(type) {
  const inner = type?.kind === "nullable" ? type.inner : type;
  if (!inner || inner.kind !== "value") return null;
  return JSON.stringify({ kind: type.kind, codec: inner.codec, editor: inner.editor, entityType: inner.entityType, enum: inner.enum, flags: inner.flags,
    options: inner.options?.map(({ name, value }) => [name, String(value)]) });
}
function sharedRecordType(type) {
  if (type?.kind === "nullable") return sharedRecordType(type.inner);
  if (type?.kind === "optionalRecord") return { kind: "record", fields: type.fields };
  if (type?.kind === "recordRef") return allRecordSchemas[type.name] ?? null;
  return type?.kind === "record" ? type : null;
}
function isEditorMetadataKey(key) {
  return ["originalValue", "rawBytes", "bits", "raw", "presenceRaw", "originalPresent", "present"].includes(key);
}
function renderSharedPropertyFields(records, container) {
  const first = records[0];
  const firstValue = editorSession.get(first.path);
  if (firstValue?.present === false) return;
  const shared = document.createElement("details"); shared.className = "shared-properties"; shared.open = true;
  const summary = document.createElement("summary"); summary.textContent = `Shared fields · edits apply to ${records.length} records`; shared.append(summary);
  const body = document.createElement("div"); body.className = "shared-properties-fields";
  function renderSharedFields(paths, types, labelPrefix = "", depth = 0) {
    if (depth > 8) return;
    const arrayTypes = types.map((type) => type?.kind === "nullable" ? type.inner : type);
    const arrayValues = paths.map((path) => editorSession.get(path));
    if (arrayTypes.every((type) => type?.kind === "array") && arrayValues.every(Array.isArray)
      && paths[0].at(-1) !== "slots") {
      const length = arrayValues[0].length;
      if (!arrayValues.every((value) => value.length === length)) return;
      const arrayKey = paths.map((path) => path.join(".")).join("|");
      const start = sharedArrayPageOffsets.get(arrayKey) ?? 0;
      const end = Math.min(length, start + 16);
      const arrayLabel = labelPrefix || "array";
      for (let index = start; index < end; index += 1) {
        renderSharedFields(paths.map((path) => [...path, index]), arrayTypes.map((type) => type.item), `${arrayLabel}[${index}]`, depth + 1);
      }
      if (end < length) {
        const more = document.createElement("button"); more.type = "button"; more.className = "shared-array-more";
        more.dataset.sharedArrayKey = arrayKey; more.dataset.sharedArrayNext = String(end);
        more.textContent = `Show next 16 shared entries (${(length - end).toLocaleString()} remaining)`;
        body.append(more);
      }
      return;
    }
    const firstRecord = sharedRecordType(types[0]);
    if (!firstRecord) {
      const signature = editorTypeSignature(types[0]);
      if (!signature || types[0]?.kind !== "value") return;
      const mixed = arrayValues.some((value) => !fieldValuesEqual(arrayValues[0], value));
      const line = document.createElement("div"); line.className = "property-row shared-property-row";
      const label = document.createElement("span"); label.className = "property-label"; label.textContent = labelPrefix;
      const control = createEditorControl(labelPrefix, mixed ? undefined : arrayValues[0], types[0], paths[0]);
      const editControl = control.matches("[data-editor-path]") ? control : control.querySelector("[data-editor-path]") ?? control;
      editControl.dataset.editorPaths = JSON.stringify(paths);
      editControl.setAttribute("aria-label", `${labelPrefix} · ${records.length} selected records`);
      if (mixed) {
        editControl.dataset.mixedValues = "true";
        if (editControl instanceof HTMLSelectElement) {
          const option = document.createElement("option"); option.value = ""; option.textContent = "Mixed values"; editControl.prepend(option); editControl.value = "";
        } else if (editControl.type === "checkbox") {
          editControl.checked = false; editControl.indeterminate = true;
        } else {
          editControl.value = ""; editControl.placeholder = "Mixed values";
        }
      }
      line.append(label, control); body.append(line);
      return;
    }
    for (const { name: key } of firstRecord.fields) {
      if (isEditorMetadataKey(key)) continue;
      const fieldPaths = paths.map((path) => [...path, key]);
      const values = fieldPaths.map((path) => editorSession.get(path));
      if (values.some((value) => value === undefined || value?.present === false)) continue;
      const fieldTypes = fieldPaths.map((path) => editorSession.schemaAt(path));
      if (key !== "slots" && fieldTypes.every((type) => type?.kind === "array") && values.every(Array.isArray)) {
        renderSharedFields(fieldPaths, fieldTypes, labelPrefix ? `${labelPrefix}.${key}` : key, depth + 1);
        continue;
      }
      const resolvedRecord = sharedRecordType(fieldTypes[0]);
      if (resolvedRecord && fieldTypes.every((type) => sharedRecordType(type)?.fields === resolvedRecord.fields)
        && values.every((value) => value && typeof value === "object")) {
        renderSharedFields(fieldPaths, fieldTypes, labelPrefix ? `${labelPrefix}.${key}` : key, depth + 1);
        continue;
      }
      const signature = editorTypeSignature(fieldTypes[0]);
      if (!signature || fieldTypes.some((type) => editorTypeSignature(type) !== signature)) continue;
      const mixed = values.some((value) => !fieldValuesEqual(values[0], value));
      const labelText = labelPrefix ? `${labelPrefix}.${key}` : key;
      const line = document.createElement("div"); line.className = "property-row shared-property-row";
      const label = document.createElement("span"); label.className = "property-label"; label.textContent = labelText;
      const control = createEditorControl(key, mixed ? undefined : values[0], fieldTypes[0], fieldPaths[0]);
      const editControl = control.matches("[data-editor-path]") ? control : control.querySelector("[data-editor-path]") ?? control;
      const editPaths = JSON.stringify(fieldPaths);
      if (control.classList.contains("flag-editor")) {
        for (const input of control.querySelectorAll("input[data-editor-path]")) input.dataset.editorPaths = editPaths;
      } else editControl.dataset.editorPaths = editPaths;
      editControl.setAttribute("aria-label", `${labelText} · ${records.length} selected records`);
      if (mixed) {
        editControl.dataset.mixedValues = "true";
        if (control.classList.contains("flag-editor")) {
          for (const input of control.querySelectorAll("input[data-wmmx-option]")) {
            input.dataset.editorPaths = editPaths;
            const flag = BigInt(input.dataset.wmmxOption);
            const matches = values.map((value) => {
              const raw = BigInt(fieldInputValue(value) ?? 0);
              return flag === 0n ? raw === 0n : (raw & flag) === flag;
            });
            input.checked = matches.every(Boolean);
            input.indeterminate = matches.some(Boolean) && !matches.every(Boolean);
          }
        } else if (editControl instanceof HTMLSelectElement) {
          const option = document.createElement("option"); option.value = ""; option.textContent = "Mixed values"; editControl.prepend(option); editControl.value = "";
        } else if (editControl.type === "checkbox") {
          editControl.checked = false; editControl.indeterminate = true;
        } else if (editControl.type === "color") {
          editControl.value = "#000000"; editControl.title = "Mixed values";
        } else {
          editControl.value = ""; editControl.placeholder = "Mixed values";
        }
      }
      line.append(label);
      if (mixed && editControl.type === "color") { const badge = document.createElement("span"); badge.className = "mixed-value-badge"; badge.textContent = "Mixed values"; line.append(badge); }
      line.append(control); body.append(line);
    }
  }
  const rootPaths = records.map(({ path }) => path);
  const rootTypes = rootPaths.map((path) => editorSession.schemaAt(path));
  renderSharedFields(rootPaths, rootTypes);
  shared.append(body); container.append(shared);
}
function groupedRecordTitle(count) { return `${count} selected ${count === 1 ? "record" : "records"}`; }
function addGroupedWindowRecord(windowId, row) {
  const entry = inspectorWindows.get(windowId);
  if (!entry || entry.rows.some((existing) => existing.id === row.id)) return;
  entry.rows.push(row); entry.records.push({ row, path: getEntryPath(row.category, row.index) });
  entry.title = groupedRecordTitle(entry.rows.length);
  entry.dialog.querySelector(".record-window-titlebar h3").textContent = entry.title;
  entry.dialog.querySelector(".record-window-titlebar button").setAttribute("aria-label", `Close ${entry.title} window`);
  renderInspectorWindowFields(entry); renderWindowManager();
}
function removeGroupedWindowRecord(windowId, recordId) {
  const entry = inspectorWindows.get(windowId);
  if (!entry || entry.rows.length < 2) return;
  entry.rows = entry.rows.filter((row) => row.id !== recordId);
  entry.records = entry.records.filter(({ row }) => row.id !== recordId);
  entry.title = groupedRecordTitle(entry.rows.length);
  entry.dialog.querySelector(".record-window-titlebar h3").textContent = entry.title;
  renderInspectorWindowFields(entry); renderWindowManager();
}
function showRecordInDataList(id) {
  const row = store.get("itemRows").find((item) => item.id === id)
    ?? [...inspectorWindows.values()].flatMap((entry) => entry.rows).find((item) => item.id === id);
  if (!row) return;
  if (store.get("selectedCategory") !== row.category) activateCategory(row.category);
  store.set("searchQuery", "");
  dataList.scrollTop = 0; store.set("listStart", 0);
  store.set("selectedRecordIds", [id]);
  showProperties(id);
  updateSelectionControls();
  const position = store.get("visibleRows").findIndex((item) => item.id === id);
  if (position >= 0) dataList.scrollTop = position * 39;
  requestAnimationFrame(() => {
    updateListWindow();
    document.querySelector(`.data-row[data-item-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
  });
}
function enableWindowDragging(dialog, titlebar) {
  let drag = null;
  titlebar.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    const rect = dialog.getBoundingClientRect();
    drag = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    titlebar.setPointerCapture(event.pointerId);
  });
  titlebar.addEventListener("pointermove", (event) => {
    if (!drag) return;
    dialog.style.left = `${Math.max(0, Math.min(innerWidth - 120, event.clientX - drag.x))}px`;
    dialog.style.top = `${Math.max(0, Math.min(innerHeight - 60, event.clientY - drag.y))}px`;
  });
  titlebar.addEventListener("pointerup", () => { drag = null; });
  titlebar.addEventListener("pointercancel", () => { drag = null; });
}
function refreshInspectorWindows() {
  if (!editorSession) return;
  for (const entry of inspectorWindows.values()) {
    const { dialog } = entry;
    if (!dialog.open) continue;
    renderInspectorWindowFields(entry);
  }
}
function closeInspectorWindows() {
  const windows = [...inspectorWindows.values()];
  inspectorWindows.clear();
  for (const { dialog } of windows) { if (dialog.open) dialog.close(); else dialog.remove(); }
  refreshInspector(); renderWindowManager();
}
function closeInspectorWindow(id) {
  const entry = inspectorWindows.get(id);
  if (entry?.dialog.open) entry.dialog.close();
}
function arrangeInspectorWindows(mode) {
  const windows = [...inspectorWindows.values()].filter(({ dialog }) => dialog.open);
  if (!windows.length) return;
  const margin = 12, top = 60, width = innerWidth - margin * 2, height = innerHeight - top - margin;
  windows.forEach(({ dialog }, index) => {
    if (mode === "horizontal") {
      dialog.style.left = `${margin}px`; dialog.style.top = `${top + height * index / windows.length}px`;
      dialog.style.width = `${width}px`; dialog.style.height = `${height / windows.length}px`;
    } else if (mode === "vertical") {
      dialog.style.left = `${margin + width * index / windows.length}px`; dialog.style.top = `${top}px`;
      dialog.style.width = `${width / windows.length}px`; dialog.style.height = `${height}px`;
    } else {
      const offset = (index % 8) * 28;
      dialog.style.left = `${margin + offset}px`; dialog.style.top = `${top + offset}px`;
      dialog.style.width = "440px"; dialog.style.height = "560px";
    }
  });
}
function renderWindowManager() {
  const host = document.querySelector("#inspector-window-list");
  if (!host) return;
  host.replaceChildren();
  for (const [id, { title, dialog }] of inspectorWindows) {
    if (!dialog.open) continue;
    const entry = document.createElement("div"); entry.className = "tool-entry"; entry.dataset.recordId = id;
    const name = document.createElement("strong"); name.textContent = title;
    const focus = document.createElement("button"); focus.type = "button"; focus.dataset.uiAction = "focusInspectorWindow"; focus.dataset.recordId = id; focus.textContent = "Focus";
    const close = document.createElement("button"); close.type = "button"; close.dataset.uiAction = "closeInspectorWindow"; close.dataset.recordId = id; close.textContent = "Close";
    entry.append(name, focus, close); host.append(entry);
  }
  if (!host.children.length) { const empty = document.createElement("p"); empty.textContent = "No property windows are open."; host.append(empty); }
}

function renderPropertyNode(container, key, value, type, path, depth, slot = null, metadataSlots = null) {
  if (!type) return;
  if (type.kind === "nullable") type = type.inner;
  if (type.kind === "recordRef") type = allRecordSchemas[type.name];
  if (type?.kind === "optionalRecord") {
    appendOptionalRecordPresenceControl(container, key, path, value);
    if (!value?.present) return;
    type = { kind: "record", fields: type.fields };
  }
  if (type?.kind === "record") {
    if (depth > 8) { appendReadOnly(container, key, "Nested record (depth limit)"); return; }
    const details = document.createElement("details"); details.className = "property-group";
    const summary = document.createElement("summary"); summary.textContent = key; details.append(summary);
    const body = document.createElement("div"); body.className = "property-group-body";
    const populate = () => {
      for (const field of type.fields) {
        if (!value || !Object.prototype.hasOwnProperty.call(value, field.name) || ["rawBytes", "originalValue", "bits", "raw", "presenceRaw", "originalPresent"].includes(field.name)) continue;
        const childPath = [...path, field.name];
        renderPropertyNode(body, field.name, value[field.name], editorSession?.schemaAt(childPath), childPath, depth + 1, null, metadataSlots);
      }
    };
    details.append(body); configurePropertyGroup(details, body, path, populate); container.append(details); return;
  }
  if (type?.kind === "array") {
    const values = Array.isArray(value) ? value : value?.items;
    if (!Array.isArray(values)) { appendReadOnly(container, key, "Unavailable array"); return; }
    const details = document.createElement("details"); details.className = "property-group";
    const summary = document.createElement("summary"); summary.textContent = `${key} (${values.length.toLocaleString()})`; details.append(summary);
    const body = document.createElement("div"); body.className = "property-group-body";
    const populate = () => {
      const pageKey = path.join("."); const start = arrayPageOffsets.get(pageKey) ?? 0;
      const end = Math.min(values.length, start + 100);
      for (let index = start; index < end; index += 1) {
        const childPath = [...path, index];
        const slot = key === "slots" ? metadataSlots?.get(index) : null;
        const slotLabel = slot ? `${slot.name || `Slot ${index}`} · ${slot.type}` : `[${index}]`;
        renderPropertyNode(body, slotLabel, values[index], type.item, childPath, depth + 1, slot, metadataSlots);
      }
      if (end < values.length) {
        const more = document.createElement("button"); more.type = "button"; more.className = "array-more";
        more.dataset.arrayPath = JSON.stringify(path); more.textContent = `Show next 100 (${(values.length - end).toLocaleString()} remaining)`; body.append(more);
      }
    };
    details.append(body); configurePropertyGroup(details, body, path, populate); container.append(details); return;
  }
  if (isEditableType(type) && editorSession) {
    const line = document.createElement("div"); line.className = "property-row";
    const label = document.createElement("div"); label.className = "property-label property-label-actions";
    const name = document.createElement("span"); name.textContent = key; label.append(name);
    if (editorSession.dirtyPaths.includes(path.join("."))) {
      const reset = document.createElement("button"); reset.type = "button"; reset.className = "field-reset";
      reset.dataset.uiAction = "resetField"; reset.dataset.resetPath = JSON.stringify(path);
      reset.setAttribute("aria-label", `Revert ${key} to original value`); reset.textContent = "Revert"; label.append(reset);
    }
    line.append(label, createEditorControl(key, value, type, path, slot)); container.append(line); return;
  }
  appendReadOnly(container, key, formatValue(value));
}
function configurePropertyGroup(details, body, path, populate) {
  const key = JSON.stringify(path);
  const load = () => {
    if (body.dataset.loaded === "true") return;
    body.dataset.loaded = "true";
    populate();
  };
  details.open = expandedPropertyGroups.has(key);
  details.addEventListener("toggle", () => {
    if (details.open) { expandedPropertyGroups.add(key); load(); }
    else expandedPropertyGroups.delete(key);
  });
  if (details.open) load();
}
function appendReadOnly(container, key, value) {
  const line = document.createElement("div"); line.className = "property-row";
  const label = document.createElement("span"); label.className = "property-label"; label.textContent = key;
  const output = document.createElement("pre"); output.className = "property-value"; output.textContent = value;
  line.append(label, output); container.append(line);
}

function getEntryPath(category, index) {
  if (category === "game_data") return [];
  const definition = categoryDefinitions.get(category);
  if (definition?.extensionId) return [...definition.path.split("."), String(index)];
  if (category === "global_variables") return ["global_variables", index];
  const prefix = category === "parties" || category === "map_events" ? [category, "items"] : [category];
  return [...prefix, index];
}
function isEditableType(type) {
  return type.kind === "bits" || type.kind === "value" && ["string", "bool", "int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64", "float32", "float64"].includes(type.codec)
    || type.kind === "nullable" && isEditableType(type.inner);
}
function entityReferenceEntries(entityType) {
  if (entityType === "parties") return (editorSession?.game.parties?.items ?? []).flatMap((party, index) => party?.present === false ? [] : [{ index, id: party.party_id?.value ?? party.id ?? `party_${index}`, name: party.name?.value ?? party.party_id?.value ?? `Party ${index}` }]);
  return activeModule?.entities?.[entityType] ?? [];
}
function createEntityReferenceControl(key, current, path, entityType, nullable = false) {
  const wrapper = document.createElement("div"); wrapper.className = "entity-reference-control";
  const input = document.createElement("input"); input.type = "search"; input.className = "property-input entity-reference-search";
  input.dataset.editorPath = JSON.stringify(path); input.dataset.editorControl = "entity-reference"; input.dataset.entityType = entityType; input.dataset.nullable = String(nullable);
  input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list"); input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-label", key); input.autocomplete = "off";
  const list = document.createElement("div"); list.className = "entity-reference-results"; list.setAttribute("role", "listbox"); list.hidden = true;
  const selectedIndex = current == null ? -1 : Number(current);
  const entries = entityReferenceEntries(entityType);
  const selected = entries.find((entry) => entry.index === selectedIndex);
  if (nullable && selectedIndex === -1) { input.value = "(None)"; input.dataset.entityReferenceValue = "-1"; }
  else if (selected) { input.value = `${selected.name ?? selected.id} (${selected.id ?? selected.index})`; input.dataset.entityReferenceValue = String(selected.index); }
  else { input.value = current == null ? "" : `Unknown reference (${current})`; input.dataset.entityReferenceValue = String(current ?? -1); }
  wrapper.append(input, list); return wrapper;
}
function updateReferenceSuggestions(input) {
  const wrapper = input.closest(".entity-reference-control");
  const list = wrapper?.querySelector('[role="listbox"]'); if (!list) return;
  list.replaceChildren();
  const query = input.value.trim().toLocaleLowerCase();
  const entries = entityReferenceEntries(input.dataset.entityType);
  const matches = [];
  if (input.dataset.nullable === "true" && (query === "" || "(none)".includes(query) || "-1".includes(query))) matches.push({ index: -1, id: "-1", name: "(None)" });
  const generation = ++referenceSearchGeneration;
  const showMatches = () => {
    list.replaceChildren();
    for (const entry of matches) {
      const button = document.createElement("button"); button.type = "button"; button.role = "option";
      button.dataset.refOption = "true"; button.dataset.refValue = String(entry.index);
      button.textContent = entry.index < 0 ? "(None)" : `${entry.name ?? entry.id} (${entry.id ?? entry.index})`;
      list.append(button);
    }
    if (!matches.length) {
      const empty = document.createElement("div"); empty.className = "entity-reference-empty"; empty.textContent = "No matches"; list.append(empty);
    }
    list.hidden = false; list.removeAttribute("aria-busy"); input.setAttribute("aria-expanded", "true");
  };
  if (!query) {
    for (const entry of entries) { matches.push(entry); if (matches.length >= 50) break; }
    showMatches(); return;
  }
  list.hidden = false; list.setAttribute("aria-busy", "true"); input.setAttribute("aria-expanded", "true");
  const searching = document.createElement("div"); searching.className = "entity-reference-empty"; searching.textContent = "Searching…"; list.append(searching);
  const chunkSize = 1500;
  let index = 0;
  const scan = () => {
    if (generation !== referenceSearchGeneration || !input.isConnected) return;
    const end = Math.min(entries.length, index + chunkSize);
    for (; index < end; index += 1) {
      const entry = entries[index];
      const label = `${entry.name ?? ""} ${entry.id ?? ""} ${entry.index}`;
      if (label.toLocaleLowerCase().includes(query)) matches.push(entry);
      if (matches.length >= 50) break;
    }
    if (matches.length >= 50 || index >= entries.length) { showMatches(); return; }
    setTimeout(scan, 0);
  };
  setTimeout(scan, 0);
}
function createEditorControl(key, value, type, path, slot = null) {
  const nullable = type.kind === "nullable";
  if (type.kind === "nullable") type = type.inner;
  const current = value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "value") ? value.value : value;
  const slotType = slot?.type;
  if (slotType === "color") return createEditorControl(key, current, { kind: "value", codec: "int64", editor: "argb-color" }, path);
  if (type.kind === "value" && type.editor === "argb-color") {
    const control = document.createElement("input"); control.type = "color"; control.className = "property-input color-input";
    control.dataset.editorPath = JSON.stringify(path); control.dataset.editorControl = "argb-color";
    control.setAttribute("aria-label", key);
    control.value = `#${(Number(current ?? 0) >>> 0).toString(16).padStart(8, "0").slice(-6)}`;
    return control;
  }
  if (type.flags && type.options) {
    const group = document.createElement("fieldset"); group.className = "flag-editor";
    const raw = BigInt(current ?? 0);
    for (const entry of type.options) {
      const label = document.createElement("label"); label.className = "flag-option";
      const input = document.createElement("input"); input.type = "checkbox"; input.dataset.editorPath = JSON.stringify(path);
      input.dataset.wmmxType = "flags"; input.dataset.wmmxOption = String(entry.value); input.setAttribute("aria-label", `${entry.name} · ${key}`);
      input.checked = BigInt(entry.value) === 0n ? raw === 0n : (raw & BigInt(entry.value)) === BigInt(entry.value);
      const text = document.createElement("span"); text.textContent = entry.name;
      label.append(input, text); group.append(label);
    }
    return group;
  }
  if (type.enum && type.options) {
    const select = document.createElement("select"); select.className = "property-input"; select.dataset.editorPath = JSON.stringify(path);
    select.setAttribute("aria-label", key);
    for (const entry of type.options) {
      const option = document.createElement("option"); option.value = String(entry.value); option.textContent = `${entry.name} (${entry.value})`; select.append(option);
    }
    if (!type.options.some((entry) => String(entry.value) === String(current))) {
      const unknown = document.createElement("option"); unknown.value = String(current); unknown.textContent = `Unknown value (${current})`; select.append(unknown);
    }
    select.value = String(current); return select;
  }
  if (slotType === "imod") {
    const select = document.createElement("select"); select.className = "property-input";
    select.dataset.editorPath = JSON.stringify(path); select.dataset.wmmxType = "int64"; select.setAttribute("aria-label", key);
    const numericCurrent = BigInt(current ?? 0).toString();
    for (const entry of gameEnums.ItemModifier) {
      const option = document.createElement("option"); option.value = String(entry.value); option.textContent = `${entry.name} (${entry.value})`; select.append(option);
    }
    if (!gameEnums.ItemModifier.some((entry) => String(entry.value) === numericCurrent)) {
      const unknown = document.createElement("option"); unknown.value = numericCurrent; unknown.textContent = `Unknown value (${numericCurrent})`; select.append(unknown);
    }
    select.value = numericCurrent; return select;
  }
  const slotDefinition = slotType && activeModule?.metadata?.types?.[slotType];
  if (slotType === "bool") {
    const control = document.createElement("input"); control.type = "checkbox"; control.checked = BigInt(current ?? 0) !== 0n;
    control.className = "property-input"; control.dataset.editorPath = JSON.stringify(path); control.dataset.wmmxType = "bool"; control.setAttribute("aria-label", key); return control;
  }
  if (slotDefinition?.kind === "enum") {
    const select = document.createElement("select"); select.className = "property-input"; select.dataset.editorPath = JSON.stringify(path); select.dataset.wmmxType = "int64"; select.setAttribute("aria-label", key);
    for (const entry of slotDefinition.options) { const option = document.createElement("option"); option.value = String(entry.value); option.textContent = `${entry.name} (${entry.value})`; select.append(option); }
    if (!slotDefinition.options.some((entry) => entry.value === BigInt(current ?? 0))) { const option = document.createElement("option"); option.value = String(current); option.textContent = `Unknown value (${current})`; select.append(option); }
    select.value = String(current); return select;
  }
  if (slotDefinition?.kind === "flags") {
    const group = document.createElement("fieldset"); group.className = "flag-editor";
    const raw = BigInt(current ?? 0);
    for (const entry of slotDefinition.options) {
      const option = document.createElement("label"); option.className = "flag-option";
      const input = document.createElement("input"); input.type = "checkbox"; input.dataset.editorPath = JSON.stringify(path); input.dataset.wmmxType = "flags"; input.dataset.wmmxOption = String(entry.value); input.setAttribute("aria-label", `${entry.name} · ${slotType}`);
      input.checked = entry.value === 0n ? raw === 0n : (raw & entry.value) === entry.value;
      const text = document.createElement("span"); text.textContent = `${entry.name} (${entry.value})`;
      option.append(input, text); group.append(option);
    }
    return group;
  }
  const referenceLists = { faction: "factions", info_page: "info_pages", item_kind: "item_kinds", map_icon: "map_icons", menu: "menus", mesh: "meshes", particle_system: "particle_systems", party: "parties", party_template: "party_templates", quest: "quests", scene: "scenes", string: "strings", tableau_material: "tableau_materials", troop: "troops" };
  if (referenceLists[slotType]) {
    const entityListKey = referenceLists[slotType];
    const control = createEntityReferenceControl(key, current, path, slotType === "party" ? "parties" : entityListKey);
    const input = control.querySelector("input"); input.dataset.wmmxType = "int64"; return control;
  }
  if (type.kind === "value" && type.entityType) {
    return createEntityReferenceControl(key, current, path, type.entityType, nullable);
  }
  const multiline = path.length === 1 && path[0] === "game_log";
  const control = document.createElement(multiline ? "textarea" : "input");
  control.className = "property-input";
  if (multiline) { control.classList.add("multiline"); control.rows = 6; }
  control.dataset.editorPath = JSON.stringify(path);
  control.setAttribute("aria-label", key);
  if (multiline) {
    control.value = String(current ?? "");
  } else if (type.kind === "value" && type.codec === "bool") {
    control.type = "checkbox"; control.checked = Boolean(current);
  } else {
    control.type = type.kind === "value" && type.codec === "string" || type.codec === "int64" || type.codec === "uint64" || type.kind === "bits" ? "text" : "number";
    if (control.type === "number") control.step = type.codec?.startsWith("float") ? "any" : "1";
    control.value = String(current ?? "");
  }
  return control;
}

document.addEventListener("change", (event) => {
  if (exportInProgress) return;
  const control = event.target.closest("[data-editor-path]");
  if (!control || !editorSession) return;
  const path = JSON.parse(control.dataset.editorPath);
  const paths = control.dataset.editorPaths ? JSON.parse(control.dataset.editorPaths) : [path];
  const type = editorSession.schemaAt(path);
  let input = control.type === "checkbox" ? control.checked : control.value;
  if (control.dataset.editorControl === "entity-reference") {
    if (control.dataset.entityReferenceValue == null) return;
    input = control.dataset.entityReferenceValue;
  }
  if (control.dataset.editorControl === "argb-color") {
    const rgb = Number.parseInt(control.value.slice(1), 16) & 0xffffff;
    const colorEdits = paths.map((editPath) => {
      const before = Number(editorSession.get(editPath)) >>> 0;
      const argb = ((before & 0xff000000) | rgb) >>> 0;
      return { path: editPath, value: argb >= 0x80000000 ? argb - 0x100000000 : argb };
    });
    input = paths.length > 1 ? colorEdits : colorEdits[0].value;
  } else if (control.dataset.wmmxType === "bool") input = input ? "1" : "0";
  if (control.dataset.wmmxType === "flags") {
    const group = control.closest(".flag-editor");
    const options = [...group.querySelectorAll("input[data-wmmx-option]")];
    const allMask = options.reduce((mask, option) => mask | BigInt(option.dataset.wmmxOption), 0n);
    if (paths.length > 1) {
      const option = BigInt(control.dataset.wmmxOption);
      input = paths.map((editPath) => {
        const before = BigInt(editorSession.get(editPath));
        const after = option === 0n
          ? (control.checked ? before & ~allMask : before)
          : (control.checked ? before | option : before & ~option);
        return { path: editPath, value: after.toString() };
      });
    } else {
      const before = BigInt(editorSession.get(path));
      let value = before & ~allMask;
      for (const option of options) if (option.checked && BigInt(option.dataset.wmmxOption) !== 0n) value |= BigInt(option.dataset.wmmxOption);
      if (options.some((option) => BigInt(option.dataset.wmmxOption) === 0n && option.checked) && !options.some((option) => option.checked && BigInt(option.dataset.wmmxOption) !== 0n)) value &= ~allMask;
      input = value.toString();
    }
  }
  try {
    if (Array.isArray(input)) editorSession.applyBatch(input);
    else if (paths.length > 1) editorSession.applyBatch(paths.map((editPath) => ({ path: editPath, value: input })));
    else editorSession.apply(path, input);
    refreshInspector();
    updateEditorControls();
    const message = control.closest(".property-row")?.querySelector(".validation-message");
    message?.remove();
  } catch (error) {
    addDiagnostic("error", `Edit failed at ${paths.map((editPath) => editPath.join(".")).join(", ")}: ${error.message}`);
    control.setAttribute("aria-invalid", "true");
    const line = control.closest(".property-row");
    let message = line?.querySelector(".validation-message");
    if (!message && line) { message = document.createElement("small"); message.className = "validation-message"; line.append(message); }
    if (message) message.textContent = error.message;
    control.focus();
  }
});
document.addEventListener("click", (event) => {
  const sharedArrayButton = event.target.closest("[data-shared-array-key]");
  if (sharedArrayButton) {
    sharedArrayPageOffsets.set(sharedArrayButton.dataset.sharedArrayKey, Number(sharedArrayButton.dataset.sharedArrayNext));
    refreshInspectorWindows();
    return;
  }
  const presenceButton = event.target.closest("[data-optional-record-path]");
  if (presenceButton && editorSession) {
    try {
      editorSession.setOptionalRecordPresent(JSON.parse(presenceButton.dataset.optionalRecordPath), presenceButton.dataset.optionalRecordPresent === "true");
      refreshInspector(); updateEditorControls();
    } catch (error) {
      addDiagnostic("error", `Optional record edit failed: ${error.message}`);
      presenceButton.setAttribute("aria-invalid", "true");
    }
    return;
  }
  const refOption = event.target.closest("[data-ref-option]");
  if (refOption) {
    const input = refOption.closest(".entity-reference-control")?.querySelector("input[data-editor-control='entity-reference']");
    if (input) {
      input.value = refOption.textContent; input.dataset.entityReferenceValue = refOption.dataset.refValue;
      const list = input.closest(".entity-reference-control").querySelector('[role="listbox"]'); list.hidden = true; input.setAttribute("aria-expanded", "false");
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return;
  }
  const button = event.target.closest(".array-more");
  if (!button) return;
  const path = JSON.parse(button.dataset.arrayPath);
  const key = path.join("."); arrayPageOffsets.set(key, (arrayPageOffsets.get(key) ?? 0) + 100);
  refreshInspector();
});

function updateEditorControls() {
  const undo = document.querySelector("#undo-action");
  const redo = document.querySelector("#redo-action");
  const reset = document.querySelector("#reset-action");
  const exportButton = document.querySelector("#export-save");
  if (undo) undo.disabled = !editorSession?.canUndo;
  if (redo) redo.disabled = !editorSession?.canRedo;
  if (reset) reset.disabled = !editorSession?.isDirty;
  if (exportButton) exportButton.disabled = exportInProgress || !editorSession || editorSession.validateChanges().length > 0;
  const status = document.querySelector(".status-right");
  if (status) {
    const warnings = editorSession?.validationWarnings().length ?? validationIssues.length;
    const state = activeRawInterpretation
      ? editorSession?.isDirty ? `${editorSession.dirtyPaths.length} changed field(s) · raw layout only` : "Raw layout verified · semantics unresolved"
      : editorSession?.isDirty ? `${editorSession.dirtyPaths.length} changed field(s)` : editorSession ? "No changes · validated" : "Read-only";
    status.textContent = warnings ? `${state} · ${warnings} existing warning(s)` : state;
  }
  if (editorSession) {
    const dirty = editorSession.dirtyPaths;
    store.set("itemRows", store.get("itemRows").map((row) => {
      if (!row.category || row.category === "overview") return { ...row, changed: false };
      if (row.category === "game_data") return { ...row, changed: dirty.length > 0 };
      const prefix = getEntryPath(row.category, row.index).join(".");
      const changed = dirty.some((path) => path === prefix || path.startsWith(`${prefix}.`));
      if (!changed && !row.changed) return { ...row, changed: false };
      const item = categoryEntries(row.category)[row.index];
      return { ...row, label: item ? itemName(item, row.index, row.category) : row.label, changed };
    }));
  }
}
function applyHistory(action) {
  if (!editorSession) return;
  if (editorSession[action]()) {
    refreshAfterHistory();
  }
}
function resetChanges() {
  if (!editorSession?.isDirty) return;
  if (!window.confirm("Reset all edited fields to their original values?")) return;
  editorSession.resetSession();
  refreshInspector();
  updateEditorControls();
}
function refreshAfterHistory() {
  if (!editorSession) return;
  refreshInspector();
  updateEditorControls();
}
async function exportSave({ localOnly = false } = {}) {
  if (!editorSession || exportInProgress || (localOnly && !activeSaveRecord)) return false;
  const sourceRecord = activeSaveRecord;
  const outputName = store.get("fileName").replace(/\.sav$/i, "") + "-edited.sav";
  const sourceSession = editorSession;
  const sourceModule = activeModule;
  const sourceGeneration = saveSelectionGeneration;
  const exportController = new AbortController();
  activeExportController = exportController;
  const signal = exportController.signal;
  const selection = saveTasks.signal;
  const abortExport = () => exportController.abort();
  selection.addEventListener("abort", abortExport, { once: true });
  const progress = startProgress("export", () => { abortExport(); cancelled(); });
  const onProgress = progress.update;
  const edits = sourceSession.pendingEdits;
  const initialValidation = sourceSession.validationWarnings();
  exportInProgress = true;
  updateEditorControls();
  store.set("status", "Preparing verified copy in background…");
  try {
    const extensionIssues = await extensions.runValidators();
    const blockingIssues = extensionIssues.filter((issue) => issue.severity === "error");
    if (blockingIssues.length) throw new Error(blockingIssues.map((issue) => `${issue.validatorId}: ${issue.message}`).join("; "));
    const ensureSnapshotCurrent = () => {
      signal.throwIfAborted();
      const encode = (value) => JSON.stringify(value, (_key, item) => typeof item === "bigint" ? `${item}n` : item);
      if (activeSaveRecord !== sourceRecord || editorSession !== sourceSession || activeModule !== sourceModule || saveSelectionGeneration !== sourceGeneration || encode(sourceSession.pendingEdits) !== encode(edits)) {
        throw new Error("The save or edits changed while the verified copy was being prepared. Please export again.");
      }
    };
    ensureSnapshotCurrent();
    const result = activeRawInterpretation
      ? await exportRawSaveInWorker(saveBytes.slice(), { interpretation: activeRawInterpretation, edits, signal, onProgress })
      : await exportSaveInWorker(saveBytes.slice(), { moduleData: createSaveWorkerModuleData(sourceModule, activeMetadataText, { observed: edits.some(edit => edit.guard === "inventory.copyObserved") }), edits, initialValidation, signal, onProgress });
    ensureSnapshotCurrent();
    if (!result.ok) throw new Error(result.error?.message ?? "The background export failed.");
    const output = new Uint8Array(result.output);
    if (sourceRecord) {
      const changes = { modifiedBytes: cloneBytes(output), modifiedFileName: outputName, updatedAt: Date.now() };
      await saveModifiedVersion(sourceRecord.id, changes);
      ensureSnapshotCurrent();
      Object.assign(sourceRecord, changes);
      savedRecords = savedRecords.map(record => record.id === sourceRecord.id
        ? { ...record, hasModifiedSave: true, modifiedFileName: outputName, updatedAt: changes.updatedAt }
        : record);
      refreshSavedLibraryUI();
    }
    if (localOnly) return true;
    const url = URL.createObjectURL(new Blob([output], { type: "application/octet-stream" }));
    const link = document.createElement("a");
    link.href = url; link.download = outputName;
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.set("status", `Validated copy exported (${output.length.toLocaleString()} bytes).${extensionIssues.length ? ` ${extensionIssues.length} extension warning(s).` : ""}`);
    addDiagnostic("info", `Verified edited copy exported (${output.length.toLocaleString()} bytes).`);
  } catch (error) {
    if (signal.aborted) return false;
    showError(localOnly ? new Error(`${translate("switch.failed", uiLocale)} ${error.message}`) : error);
    return false;
  }
  finally {
    progress.finish();
    selection.removeEventListener("abort", abortExport);
    activeExportController = null;
    exportInProgress = false;
    if (editorSession === sourceSession) refreshInspector();
    updateEditorControls();
  }
}
async function runTool(id) {
  if (!id) return;
  store.set("toolOutput", "Running…");
  try {
    const result = await extensions.executeTool(id);
    store.set("toolOutput", JSON.stringify(result, (_key, value) => typeof value === "bigint" ? `${value}n` : value, 2).slice(0, 8000));
  } catch (error) { store.set("toolOutput", `Tool failed: ${error.message}`); }
}
async function runExporter(id) {
  const exporter = extensions.exporters.find((entry) => entry.id === id);
  if (!exporter) return;
  store.set("toolOutput", `Preparing ${exporter.title}…`);
  try {
    const result = await extensions.exportWith(id);
    const extension = /^[a-z0-9]{1,12}$/i.test(exporter.fileExtension ?? "") ? exporter.fileExtension : "json";
    const mimeType = typeof exporter.mimeType === "string" ? exporter.mimeType : extension === "json" ? "application/json" : "text/plain;charset=utf-8";
    const payload = typeof result === "string" || result instanceof Blob || result instanceof ArrayBuffer || ArrayBuffer.isView(result)
      ? result
      : JSON.stringify(result, (_key, value) => typeof value === "bigint" ? `${value}n` : value, 2);
    if (payload == null) throw new TypeError("The exporter returned no data.");
    const blob = payload instanceof Blob ? payload : new Blob([payload], { type: mimeType });
    const baseName = id.replace(/[^a-z0-9_-]/gi, "-").slice(0, 80) || "export";
    const fileName = `${baseName}.${extension}`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = fileName; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.set("toolOutput", `Downloaded ${fileName} (${blob.size.toLocaleString()} bytes).`);
  } catch (error) { store.set("toolOutput", `Exporter failed: ${error.message}`); }
}
function openTools() {
  const dialog = document.querySelector("#tools-dialog");
  if (dialog.open) return;
  const host = document.querySelector("#extension-panels");
  host.replaceChildren();
  cleanupExtensionPanels = extensions.mountPanels(host);
  if (activeModule && !importedModuleDictionary) refreshModuleInspectorDictionary();
  renderModuleIntelligence();
  updateSaveComparisonControls();
  dialog.showModal();
}
document.querySelector("#comparison-before-file").addEventListener("change", updateSaveComparisonControls);
document.querySelector("#comparison-after-file").addEventListener("change", updateSaveComparisonControls);
function updateSaveComparisonControls() {
  const hasFiles = Boolean(document.querySelector("#comparison-before-file")?.files?.length && document.querySelector("#comparison-after-file")?.files?.length);
  document.querySelector("[data-ui-action='runSaveComparison']")?.toggleAttribute("disabled", !activeModule || !hasFiles || Boolean(saveComparisonAbortController));
  document.querySelector("[data-ui-action='cancelSaveComparison']")?.toggleAttribute("disabled", !saveComparisonAbortController);
  document.querySelector("[data-ui-action='downloadSaveComparison']")?.toggleAttribute("disabled", !saveComparisonReport);
}
function comparisonFiltersFromUi() {
  const only = document.querySelector("#comparison-only").value.split(",").map((entry) => entry.trim()).filter(Boolean);
  return {
    ...(only.length ? { only: only.join(",") } : {}),
    ...(document.querySelector("#comparison-slot").value.trim() ? { slot: document.querySelector("#comparison-slot").value.trim() } : {}),
    ...(document.querySelector("#comparison-relations").checked ? { relationsOnly: true } : {}),
    ...(document.querySelector("#comparison-inventory").checked ? { inventoryOnly: true } : {}),
  };
}
async function runSaveComparison() {
  const beforeFile = document.querySelector("#comparison-before-file").files?.[0];
  const afterFile = document.querySelector("#comparison-after-file").files?.[0];
  if (!activeModule || !beforeFile || !afterFile) return;
  try {
    validateSaveFileSize(beforeFile.size);
    validateSaveFileSize(afterFile.size);
  } catch (error) {
    document.querySelector("#save-comparison-status").textContent = error.message;
    return;
  }
  saveComparisonAbortController?.abort();
  const controller = new AbortController();
  saveComparisonAbortController = controller;
  const generation = ++saveComparisonGeneration;
  const moduleFingerprint = activeModule.fingerprint;
  saveComparisonReport = null;
  document.querySelector("#save-comparison-status").textContent = translate("dialog.comparisonReading");
  document.querySelector("#save-comparison-output").textContent = "";
  updateSaveComparisonControls();
  try {
    const [beforeBuffer, afterBuffer] = await Promise.all([beforeFile.arrayBuffer(), afterFile.arrayBuffer()]);
    if (controller.signal.aborted || generation !== saveComparisonGeneration) return;
    const result = await compareSavesInWorker(new Uint8Array(beforeBuffer), new Uint8Array(afterBuffer), {
      moduleData: createSaveWorkerModuleData(activeModule, activeMetadataText, { comparison: true }),
      filters: comparisonFiltersFromUi(), signal: controller.signal,
    });
    if (controller.signal.aborted || generation !== saveComparisonGeneration) return;
    if (activeModule?.fingerprint !== moduleFingerprint) throw new Error(translate("dialog.comparisonModuleChanged"));
    if (!result.ok) throw new Error(result.error?.message ?? translate("dialog.comparisonWorkerFailed"));
    saveComparisonReport = result.report;
    const visible = saveComparisonReport.filteredDifferences ?? saveComparisonReport.differences;
    document.querySelector("#save-comparison-status").textContent = translate("dialog.comparisonComplete", "en", {
      all: saveComparisonReport.counts.allDifferences.toLocaleString(), filtered: saveComparisonReport.counts.filteredDifferences.toLocaleString(),
    });
    document.querySelector("#save-comparison-output").textContent = JSON.stringify({
      compatibility: saveComparisonReport.compatibility,
      counts: saveComparisonReport.counts,
      preview: visible.slice(0, 40),
      previewLimit: 40,
    }, null, 2);
  } catch (error) {
    if (error?.name !== "AbortError") document.querySelector("#save-comparison-status").textContent = translate("dialog.comparisonFailed", "en", { message: error.message });
  } finally {
    if (saveComparisonAbortController === controller) saveComparisonAbortController = null;
    updateSaveComparisonControls();
  }
}
function cancelSaveComparison() {
  if (!saveComparisonAbortController) return;
  saveComparisonGeneration++;
  saveComparisonAbortController.abort();
  saveComparisonAbortController = null;
  document.querySelector("#save-comparison-status").textContent = translate("dialog.comparisonCancelled");
  updateSaveComparisonControls();
}
function downloadSaveComparison() {
  if (!saveComparisonReport) return;
  const blob = new Blob([`${JSON.stringify(saveComparisonReport, null, 2)}\n`], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a"); link.href = url; link.download = "warbender-save-comparison.json"; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function refreshModuleInspectorDictionary({ resetOverrides = false } = {}) {
  if (resetOverrides) {
    moduleDictionaryOverrides = [];
    moduleDictionaryOverrideHistory = [[]];
    moduleDictionaryOverrideHistoryIndex = 0;
    importedModuleDictionary = null;
  }
  if (!activeModule) moduleInspectorDictionary = importedModuleDictionary;
  else if (!moduleDictionaryOverrides.length && activeModule.unifiedDictionary) {
    moduleInspectorDictionary = activeModule.unifiedDictionary;
  } else {
    moduleInspectorDictionary = createGeneratedModuleDictionary({ parsedModule: activeModule, wmmxMetadata: activeModule.metadata, overrides: moduleDictionaryOverrides });
  }
  if (document.querySelector("#tools-dialog").open) renderModuleIntelligence();
}
function setModuleIntelligenceStatus(message) {
  const status = document.querySelector("#module-intelligence-status");
  if (status) status.textContent = String(message);
}
function moduleDictionaryRows(dictionary, section) {
  if (!dictionary) return [];
  if (section === "moduleFiles") return dictionary.module?.files ?? [];
  if (section === "entities") return Object.entries(dictionary.entities ?? {}).flatMap(([namespace, records]) => (Array.isArray(records) ? records : []).map((record) => ({ namespace, ...record })));
  if (section === "references") return [
    ...(dictionary.references?.roleConflicts?.examples ?? []).map((example) => ({ recordType: "role-conflict", ...example })),
    ...(dictionary.references?.roleConflicts?.observed ? [{
      recordType: "role-conflict-summary",
      observed: dictionary.references.roleConflicts.observed,
      omittedExamples: dictionary.references.roleConflicts.omittedExamples ?? 0,
    }] : []),
    ...(dictionary.references?.relations ?? []).flatMap(({ resolvedExamples = [], unresolvedExamples = [], missingTableExamples = [], ...relation }) => [
    { recordType: "relation-summary", ...relation },
    ...resolvedExamples.map((example) => ({ recordType: "resolved-example", relation: relation.id, ...example })),
    ...unresolvedExamples.map((example) => ({ recordType: "unresolved-example", relation: relation.id, ...example })),
    ...missingTableExamples.map((example) => ({ recordType: "missing-table-example", relation: relation.id, ...example })),
  ])];
  const value = dictionary[section];
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.entries(value).map(([key, entry]) => ({ key, ...(entry && typeof entry === "object" ? entry : { value: entry }) }));
  return [];
}
function renderModuleIntelligence() {
  const dictionary = moduleInspectorDictionary;
  const output = document.querySelector("#module-dictionary-output");
  if (!output) return;
  const importedOnly = Boolean(importedModuleDictionary && importedModuleDictionary === dictionary);
  document.querySelector("[data-ui-action='exportModuleWmmx']")?.toggleAttribute("disabled", !dictionary?.metadata);
  document.querySelector("[data-ui-action='exportModuleDictionary']")?.toggleAttribute("disabled", !dictionary);
  document.querySelector("[data-ui-action='applyModuleOverride']")?.toggleAttribute("disabled", !activeModule);
  document.querySelector("[data-ui-action='undoModuleOverride']")?.toggleAttribute("disabled", moduleDictionaryOverrideHistoryIndex <= 0);
  document.querySelector("[data-ui-action='redoModuleOverride']")?.toggleAttribute("disabled", moduleDictionaryOverrideHistoryIndex >= moduleDictionaryOverrideHistory.length - 1);
  if (!dictionary) {
    output.textContent = "";
    document.querySelector("#module-dictionary-count").textContent = "";
    setModuleIntelligenceStatus(translate("moduleIntelligence.noModule"));
    return;
  }
  const section = document.querySelector("#module-dictionary-section").value;
  const query = document.querySelector("#module-dictionary-search").value.trim().toLocaleLowerCase();
  const sources = inspectModuleSources({ module: activeModule, evaluation: activeProfileEvaluation, dictionary, imported: importedOnly });
  const rows = section === "conflicts" ? sources.conflicts : moduleDictionaryRows(dictionary, section);
  const matches = query ? rows.filter((row) => JSON.stringify(row, (_key, value) => typeof value === "bigint" ? `${value}n` : value).toLocaleLowerCase().includes(query)) : rows;
  const shown = matches.slice(0, 100);
  output.textContent = JSON.stringify(shown, (_key, value) => typeof value === "bigint" ? { $type: "bigint", value: value.toString() } : value, 2);
  const rawLinks = document.querySelector("#module-dictionary-raw-links");
  rawLinks?.replaceChildren();
  const rawCategoryByNamespace = { troops: "troops", factions: "factions", parties: "parties", item_kinds: "item_kinds", quests: "quests", scenes: "scenes", party_templates: "party_templates", info_pages: "info_pages" };
  if (rawLinks && game && activeModule && !importedOnly && section === "entities") {
    const candidates = shown.flatMap((row) => {
      const category = rawCategoryByNamespace[row.namespace];
      if (!category || !Number.isSafeInteger(row.index) || row.index < 0 || row.index >= categoryEntries(category).length) return [];
      return [{ category, index: row.index, namespace: row.namespace, symbol: row.id ?? row.symbol }];
    });
    if (candidates.length) {
      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = "These links open the same schema table index in the loaded save; they do not assert that module and save identities match.";
      rawLinks.append(note);
      for (const candidate of candidates) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.uiAction = "openModuleRawEntity";
        button.dataset.category = candidate.category;
        button.dataset.index = String(candidate.index);
        button.textContent = `Open raw ${candidate.namespace} record ${candidate.symbol ?? candidate.index} at index ${candidate.index}`;
        rawLinks.append(button);
      }
    }
  }
  document.querySelector("#module-dictionary-count").textContent = `Showing ${shown.length} of ${matches.length} matching ${section} records${matches.length > 100 ? " (first 100)" : ""}.`;
  const fingerprint = dictionary.module?.fingerprint;
  const source = importedOnly ? translate("dictionary." + sources.identity, uiLocale) : `Module ${dictionary.module?.name ?? "unknown"}${fingerprint ? ` · SHA-256 ${fingerprint}` : ""}`;
  setModuleIntelligenceStatus(`${source}. ${sources.conflicts.length} conflict(s) · ${dictionary.evidence?.length ?? 0} evidence record(s).`);
}
function downloadModuleArtifact(name, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a"); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportInspectedModuleDictionary() {
  if (!moduleInspectorDictionary) return;
  try { downloadModuleArtifact("warbender-module-dictionary.json", serializeModuleDictionary(moduleInspectorDictionary), "application/json;charset=utf-8"); }
  catch (error) { setModuleIntelligenceStatus(`Dictionary export failed: ${error.message}`); }
}
function exportInspectedModuleWmmx() {
  if (!moduleInspectorDictionary) return;
  try {
    const { xml, lossReport } = exportModuleDictionaryToWmmx(moduleInspectorDictionary);
    downloadModuleArtifact("warbender-module-metadata.wmmx", xml, "application/xml;charset=utf-8");
    downloadModuleArtifact("warbender-module-metadata-loss-report.json", `${JSON.stringify(lossReport, null, 2)}\n`, "application/json;charset=utf-8");
    setModuleIntelligenceStatus(`WMMX exported. ${lossReport.omittedPaths.length} dictionary extension categories were omitted; the loss report was downloaded separately.`);
  } catch (error) { setModuleIntelligenceStatus(`WMMX export unavailable: ${error.message}`); }
}
function applyModuleDictionaryOverride() {
  if (!activeModule) return;
  const targetKey = document.querySelector("#module-override-key").value.trim();
  const label = document.querySelector("#module-override-label").value.trim();
  const description = document.querySelector("#module-override-description").value.trim();
  if (!targetKey || !label) { setModuleIntelligenceStatus("Enter a target key and display label. This does not change save data or action capability."); return; }
  const nextOverrides = moduleDictionaryOverrides.filter((override) => override.targetKey !== targetKey);
  nextOverrides.push({ targetKey, label, ...(description ? { description } : {}) });
  try {
    const nextDictionary = createGeneratedModuleDictionary({ parsedModule: activeModule, wmmxMetadata: activeModule.metadata, overrides: nextOverrides });
    moduleDictionaryOverrides = nextOverrides;
    moduleDictionaryOverrideHistory = moduleDictionaryOverrideHistory.slice(0, moduleDictionaryOverrideHistoryIndex + 1);
    moduleDictionaryOverrideHistory.push(structuredClone(nextOverrides));
    moduleDictionaryOverrideHistoryIndex++;
    moduleInspectorDictionary = nextDictionary;
    document.querySelector("#module-override-diff").textContent = `Generated target: ${targetKey} · user display label: ${label}${description ? ` · ${description}` : ""}.`;
    renderModuleIntelligence();
  } catch (error) { setModuleIntelligenceStatus(`Override rejected: ${error.message}`); }
}
function moveModuleDictionaryOverrideHistory(direction) {
  const nextIndex = moduleDictionaryOverrideHistoryIndex + direction;
  if (!activeModule || nextIndex < 0 || nextIndex >= moduleDictionaryOverrideHistory.length) return;
  const nextOverrides = structuredClone(moduleDictionaryOverrideHistory[nextIndex]);
  try {
    const nextDictionary = createGeneratedModuleDictionary({ parsedModule: activeModule, wmmxMetadata: activeModule.metadata, overrides: nextOverrides });
    moduleDictionaryOverrides = nextOverrides;
    moduleDictionaryOverrideHistoryIndex = nextIndex;
    moduleInspectorDictionary = nextDictionary;
    document.querySelector("#module-override-diff").textContent = direction < 0 ? "Metadata override change undone." : "Metadata override change redone.";
    renderModuleIntelligence();
  } catch (error) { setModuleIntelligenceStatus(`Override history unavailable: ${error.message}`); }
}
function formatValue(value) {
  if (typeof value === "bigint") return `${value}n`;
  if (value instanceof Uint8Array) return `${value.length} bytes`;
  if (Array.isArray(value)) return `${value.length} entries`;
  if (value && typeof value === "object") {
    if (Object.prototype.hasOwnProperty.call(value, "value")) return formatValue(value.value);
    if (Object.prototype.hasOwnProperty.call(value, "items")) return `${value.items.length} entries`;
    if (Object.prototype.hasOwnProperty.call(value, "present")) return value.present ? "Present" : "Empty";
    return "Nested record";
  }
  return String(value);
}
function clearProperties() {
  if (pinnedInspectorRows.length) { showPinnedInspectorRecord(pinnedInspectorRows.at(-1).id); return; }
  activeInspectorRow = null; selectedRecordPath = null;
  document.querySelector(".property-fields")?.replaceChildren();
  store.batch(() => { store.set("showEmptyProperties", true); store.set("showSelectedProperties", false); store.set("selectedId", ""); });
}
function showError(error) {
  store.set("status", `${strings.errorStatus} ${error.message}`);
  store.set("parseMessage", error.message);
  console.error(error);
  addDiagnostic("error", error.message);
}

function addDiagnostic(level, message) {
  diagnostics.push({ time: new Date().toISOString(), level, message: String(message) });
  if (diagnostics.length > 500) diagnostics.splice(0, diagnostics.length - 500);
  const output = document.querySelector("#diagnostics-output");
  if (output) renderDiagnostics();
}
function formatDiagnostics() {
  return diagnostics.map(({ time, level, message }) => `${time} [${level.toUpperCase()}] ${message}`).join("\n");
}
function renderDiagnostics() {
  const output = document.querySelector("#diagnostics-output");
  if (output) { output.textContent = formatDiagnostics() || "No diagnostic events yet."; output.scrollTop = output.scrollHeight; }
}
function buildDiagnosticSummary() {
  const tables = activeModule?.tableDiagnostics ?? {};
  const tableRows = Object.entries(tables).map(([name, result]) => ({ name, status: result.status, recordCount: result.recordCount ?? null }));
  const capabilities = [...(activeProfileEvaluation?.capabilities?.values?.() ?? [])];
  const operations = activeModule?.operationIR ?? [];
  const opcodeAnalysis = activeModule?.opcodeAnalysis;
  const modelIssues = editorSession ? editorSession.validate() : validationIssues;
  const existing = editorSession?.validationWarnings() ?? validationIssues;
  const blocking = editorSession?.validateChanges() ?? [];
  return {
    reportVersion: 1,
    environment: { app: "WarBender Web", interface: "Lime CSR JS", standaloneHtml: true },
    save: { parsed: Boolean(game), rawLayoutOnly: Boolean(activeRawInterpretation), semanticValidationAvailable: Boolean(activeModule), editorSessionAvailable: Boolean(editorSession), compatibility: activeProfileEvaluation?.compatibility?.state ?? "UNKNOWN", modelIssueCount: modelIssues.length, existingWarningCount: existing.length, newBlockingIssueCount: blocking.length, dirtyFieldCount: editorSession?.dirtyPaths.length ?? 0, exportAvailable: Boolean(editorSession && blocking.length === 0 && !exportInProgress) },
    module: { loaded: Boolean(activeModule), name: activeModule?.settings?.module_name ?? null, fingerprint: activeModule?.fingerprint ?? null, files: tableRows, fileCounts: { parsed: tableRows.filter((row) => row.status === "parsed").length, missing: tableRows.filter((row) => row.status === "missing").length, failed: tableRows.filter((row) => row.status === "error" || row.status === "failed").length }, operationCount: operations.length, unknownOpcodeCount: opcodeAnalysis?.unknownOperationCount ?? 0, unknownOpcodeIds: opcodeAnalysis?.unknownOpcodeIds ?? [], unknownOpcodeInterpretation: "Unresolved against the bundled Warband Module System registry; these IDs are candidates only and are not classified as custom engine opcodes.", opcodeArityMismatchCount: opcodeAnalysis?.arityMismatchCount ?? 0, opcodeArityMismatches: opcodeAnalysis?.arityMismatchesByOpcode ?? [], slotAnalysisDiagnosticCount: activeModule?.slotAnalysis?.diagnostics?.length ?? 0, slotAnalysisCounts: activeModule?.slotAnalysis?.counts ?? null, sourceVerifiedDestinationClobbers: activeModule?.slotAnalysis?.sourceVerifiedDestinationClobbers ?? [], unresolvedCallCount: activeModule?.scriptAnalysis?.unresolvedCalls?.length ?? 0, referenceRoleConflictCount: activeModule?.referenceAnalysis?.roleConflicts?.observed ?? 0, referenceCandidates: (activeModule?.referenceAnalysis?.relations ?? []).map(({ id, observed, resolvedCandidates, unresolvedCandidates, notCheckedMissingTable }) => ({ id, observed, resolvedCandidates, unresolvedCandidates, notCheckedMissingTable: notCheckedMissingTable ?? 0 })) },
    profile: { id: activeProfileEvaluation?.profile?.id ?? null, compatibility: activeProfileEvaluation?.compatibility?.state ?? "UNKNOWN", matchedDependencyCount: activeProfileEvaluation?.compatibility?.matchedDependencies?.length ?? 0, mismatchCount: activeProfileEvaluation?.compatibility?.mismatched?.length ?? 0, capabilityCount: capabilities.length, enabledCapabilityCount: capabilities.filter((entry) => entry.enabled).length, disabledCapabilityCount: capabilities.filter((entry) => !entry.enabled).length },
    dictionary: { conflictCount: moduleInspectorDictionary?.conflicts?.length ?? 0, evidenceCount: moduleInspectorDictionary?.evidence?.length ?? 0 },
    diagnosticEventCount: diagnostics.length,
    privacy: "No save field values, save contents, local file paths or save/library identifiers are included.",
  };
}
function renderDiagnosticSummary() {
  const report = buildDiagnosticSummary();
  const output = document.querySelector("#diagnostics-summary");
  if (output) output.textContent = JSON.stringify(report, null, 2);
  return report;
}
function downloadDiagnosticReport() {
  const report = renderDiagnosticSummary();
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(report, null, 2)}\n`], { type: "application/json;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "warbender-technical-report.json"; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function renderValidationReport() {
  const summary = document.querySelector("#validation-summary");
  const host = document.querySelector("#validation-issues");
  host.replaceChildren();
  summary.textContent = "Checking save and extension rules…";
  const modelIssues = editorSession ? editorSession.validate() : validationIssues;
  const existing = new Set((editorSession?.validationWarnings() ?? validationIssues).map((issue) => `${issue.path}\u0000${issue.message}`));
  const newIssues = editorSession?.validateChanges() ?? [];
  let extensionIssues = [];
  if (editorSession) {
    try { extensionIssues = await extensions.runValidators(); }
    catch (error) { extensionIssues = [{ validatorId: "extension-validation", severity: "error", message: error.message }]; }
  }
  const issues = [
    ...modelIssues.map((issue) => ({ ...issue, kind: "model" })),
    ...extensionIssues.map((issue) => ({
      path: `Extension: ${issue.validatorId || "validator"}`,
      message: String(issue.message ?? "No message provided."),
      kind: "extension",
      severity: issue.severity === "error" ? "error" : "warning",
    })),
  ];
  summary.textContent = editorSession
    ? `${issues.length.toLocaleString()} issue(s) · ${existing.size.toLocaleString()} existing warning(s) · ${newIssues.length.toLocaleString()} new blocking issue(s) · ${extensionIssues.length.toLocaleString()} extension finding(s)${activeRawInterpretation ? " · semantic reference validation unavailable without module tables" : ""}`
    : `${issues.length.toLocaleString()} issue(s) reported while parsing this save.`;
  if (!issues.length) {
    const success = document.createElement("p"); success.className = "validation-clear";
    success.textContent = activeRawInterpretation
      ? "One raw layout round-trips byte-for-byte. Module-reference and game-semantic checks are unavailable until module tables are attached."
      : editorSession ? "No validation issues. The save model and extension rules passed current checks." : "No model validation report is available.";
    host.append(success); return;
  }
  for (const issue of issues) {
    const isExisting = issue.kind === "model" && existing.has(`${issue.path}\u0000${issue.message}`);
    const isWarning = isExisting || (issue.kind === "extension" && issue.severity !== "error");
    const entry = document.createElement("article"); entry.className = `validation-entry ${isWarning ? "is-warning" : "is-error"}`; entry.setAttribute("role", "listitem");
    const heading = document.createElement("div"); heading.className = "validation-entry-heading";
    const severity = document.createElement("strong");
    severity.textContent = isExisting ? "Existing warning" : issue.kind === "extension" ? (issue.severity === "error" ? "Extension blocking issue" : "Extension warning") : "New blocking issue";
    const path = document.createElement("code"); path.textContent = issue.path;
    const message = document.createElement("p"); message.textContent = issue.message;
    heading.append(severity, path); entry.append(heading, message); host.append(entry);
  }
}
async function copyDiagnostics() {
  try { await navigator.clipboard.writeText(formatDiagnostics()); store.set("status", "Diagnostic log copied to clipboard."); }
  catch (error) { store.set("status", `Could not copy diagnostic log: ${error.message}`); }
}
function downloadDiagnostics() {
  const url = URL.createObjectURL(new Blob([formatDiagnostics()], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "warbender-diagnostics.txt";
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function generateWmmxFile(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  const status = document.querySelector("#wmmx-generation-status");
  const output = document.querySelector("#wmmx-fragment-output");
  const warnings = document.querySelector("#wmmx-generator-warnings");
  const download = document.querySelector("#download-wmmx-fragments");
  lastWmmxOutput = ""; output.textContent = ""; warnings.replaceChildren(); download.disabled = true;
  try {
    if (file.size > 10 * 1024 * 1024) throw new RangeError("Module constants file exceeds the 10 MiB safety limit.");
    const source = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    const result = generateWmmxFragments(source);
    lastWmmxOutput = result.fragments.map((fragment) => fragment.xml).join("\n");
    output.textContent = lastWmmxOutput || "No supported integer assignments were found.";
    for (const issue of result.diagnostics) {
      const line = document.createElement("div"); line.textContent = `Line ${issue.line}${issue.name ? ` · ${issue.name}` : " · statement"}: ${issue.message}`; warnings.append(line);
    }
    status.textContent = `Generated ${result.fragments.length} XML fragment(s); ${result.diagnostics.length} unsupported line(s).`;
    download.disabled = result.fragments.length === 0;
    addDiagnostic("info", `WMMX fragment generation: ${result.fragments.length} supported constant(s), ${result.diagnostics.length} unsupported line(s); Python source was not executed.`);
  } catch (error) {
    status.textContent = `Could not generate fragments: ${error.message}`;
    addDiagnostic("warning", `WMMX fragment generation failed: ${error.message}`);
  }
}
function downloadWmmxFragments() {
  if (!lastWmmxOutput) return;
  const url = URL.createObjectURL(new Blob([lastWmmxOutput], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "wmmx-fragments.txt";
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener("keydown", (event) => {
  const editingText = event.target.matches?.("input, textarea, select, [contenteditable='true']");
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !editingText && event.key.toLowerCase() === "z") {
    event.preventDefault(); applyHistory(event.shiftKey ? "redo" : "undo"); return;
  }
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !editingText && event.key.toLowerCase() === "y") {
    event.preventDefault(); applyHistory("redo"); return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === ",") {
    event.preventDefault();
    document.querySelector(".search-field input")?.focus() ?? document.querySelector("#save-file").focus();
  }
});
window.addEventListener("beforeunload", (event) => {
  if (!editorSession?.isDirty) return;
  event.preventDefault();
  event.returnValue = "";
});
startSaveLibrary();
