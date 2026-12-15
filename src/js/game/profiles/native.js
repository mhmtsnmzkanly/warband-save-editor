import { CAPABILITY_STATUSES } from "./capabilities.js";

const source = { name: "Mount & Blade: Warband Native Module System", version: "1.171", archive: "mb_warband_module_system_1171.zip" };
const symbol = (namespace, id, file) => ({ namespace, id, source: file, sourceVersion: source.version, evidence: ["SOURCE_VERIFIED", "SAVE_VERIFIED"], reference: "docs/v2/06-entity-identity-map.md" });
const slot = (value, file = "module_constants.py") => ({ value, source: file, sourceVersion: source.version, valueType: "int64", evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED"], reference: "docs/v2/07-game-data-map.md" });
const enumValues = (file, values) => Object.fromEntries(Object.entries(values).map(([id, value]) => [id, { value, source: file, sourceVersion: source.version, evidence: ["SOURCE_VERIFIED"] }]));

const capability = (id, group, status, dependencies, evidence, note = "") => ({ id, group, title: id.split(".").at(-1), status, dependencies, evidence, reference: "docs/v2/15-resolver-readiness.md", note });
const R = CAPABILITY_STATUSES.READABLE, C = CAPABILITY_STATUSES.CONDITIONALLY_READABLE, E = CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED, N = CAPABILITY_STATUSES.NEEDS_RESEARCH;
const caps = [
  capability("player.identity", "Player", C, ["symbol:troops:trp_player"], ["SOURCE_VERIFIED", "SAVE_VERIFIED"], "Resolve the module troop symbol; never assume index zero."),
  capability("player.name", "Player", C, ["symbol:troops:trp_player", "structure:player-main-party"], ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Header, troop and party names are separate fields."),
  capability("player.gold", "Player", E, ["symbol:troops:trp_player", "structure:player-main-party", "structure:player-gold"], ["SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Field editing pipeline verified; no in-game behavior claim."),
  ...[["attributes", E],["attribute-points",E],["skill-points",E],["proficiency-points",E],["skills",C],["proficiencies",C],["level",C],["experience",C],["health",C]].map(([name,status]) => capability(`player.${name}`, "Player", status, ["symbol:troops:trp_player"], status === E ? ["SAVE_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"] : ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], name === "level" ? "Troop and header levels are independent save fields." : "Requires the module-resolved player troop.")),
  ...[["renown",E],["honor",E],["right-to-rule",E]].map(([name,status]) => capability(`player.${name}`, "Player", status, [name === "renown" ? "symbol:troops:trp_player" : "table:variables",], name === "renown" ? ["SOURCE_VERIFIED", "SAVE_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"] : ["SOURCE_VERIFIED", "SAVE_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Controlled scalar field path verified; no Game Action is exposed.")),
  capability("inventory.item-reference-resolution", "Inventory", R, ["table:item_kinds"], ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Item IDs map through the compiled item-kind index."),
  capability("inventory.equipment-reading", "Inventory", C, ["symbol:troops:trp_player", "table:item_kinds"], ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Ten equipment fields parse; in-game slot semantics are not verified."),
  capability("inventory.inventory-reading", "Inventory", R, ["symbol:troops:trp_player", "table:item_kinds"], ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Stored inventory records are readable; their count is not usable capacity."),
  capability("inventory.item-modifiers", "Inventory", C, ["table:item_kinds"], ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Modifier values are parsed; unknown values must be preserved."),
  capability("inventory.existing-record-edits", "Inventory", E, ["table:item_kinds", "table:troops", "symbol:troops:trp_player", "symbol:parties:p_main_party", "structure:troops", "structure:player-main-party"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Only transfers, swaps, removals and modifier-byte edits of existing records are tested. No spawn, automatic capacity selection, amount editing, or in-game behavior is implied."),
  capability("inventory.item-amount", "Inventory", N, ["symbol:troops:trp_player", "table:item_kinds"], ["UNKNOWN"], "_1 amount/stack semantics were not established."),
  capability("inventory.usable-capacity", "Inventory", N, ["symbol:troops:trp_player"], ["UNKNOWN"], "Capacity depends on engine rules and Inventory Management."),
  capability("relationships.player-base-relation", "Relationships", C, ["symbol:troops:trp_player"], ["SOURCE_VERIFIED", "SAVE_VERIFIED"], "Raw slot 22 only; does not include honor/reputation adjustments."),
  capability("relationships.player-base-write", "Relationships", E, ["table:troops", "symbol:troops:trp_player"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Direct slot 22 edits are tested through parse, serialize, undo/redo and export. This is not the Native gameplay script and carries no in-game verification."),
  capability("characters.classification", "Characters", C, ["table:troops", "table:factions", "table:parties", "symbol:troops:trp_player"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Native groups, flags and occupation produce conditional role candidates; stored faction is not proof of current political membership."),
  ...[["gold", "table:troops"], ["attributes", "table:troops"], ["renown", "table:troops"]].map(([name, dependency]) => capability(`characters.${name}`, "Characters", E, [dependency], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Direct save-field pipeline verified for eligible Native hero records; game-script behavior is not asserted.")),
  capability("characters.skill-write", "Characters", E, ["table:troops"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Direct edits to existing non-reserved four-bit skill fields on eligible Native heroes; no point spending, dependency validation or gameplay behavior."),
  capability("kingdom.name", "Kingdoms", E, ["table:factions"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Direct faction name/renamed fields are verified through save edit and export; this does not execute faction_set_name or verify all in-game name displays."),
  capability("relationships.settlement-player", "Relationships", C, ["table:parties", "table:factions"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Center player relation is readable on profile-confirmed Native settlement parties only."),
  capability("relationships.player-effective-relation", "Relationships", N, ["symbol:troops:trp_player"], ["SOURCE_VERIFIED", "INFERRED"], "Integer rounding/runtime behavior remains unverified."),
  capability("relationships.character-pair", "Relationships", C, ["symbol:troops:trp_player"], ["SOURCE_VERIFIED", "SAVE_VERIFIED"], "Guard relation range and slot-array bounds; never extend arrays."),
  capability("relationships.character-pair-write", "Relationships", E, ["table:troops"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Controlled direct writes to both present NPC pair slots are validated through reparse, rollback, undo/redo and export. No Native gameplay-equivalent or in-game behavior is implied."),
  capability("relationships.faction-matrix", "Relationships", R, ["table:factions"], ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Each direction is read independently; symmetry is not assumed."),
  capability("relationships.faction-pair-write", "Relationships", E, ["table:factions"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Direct finite Float32 pair writes in the observed [-1,1] save range are verified through controlled tests. Engine scale, set_relation equivalence, diplomacy and in-game behavior remain unverified."),
  capability("relationships.settlement-player-write", "Relationships", E, ["table:parties"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Direct slot 26 edits are tested for present town and village records only. Castle writes and Native script side effects are not enabled."),
  capability("parties.existing-stack-write", "Parties", E, ["table:parties", "table:troops"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED", "ROUNDTRIP_VERIFIED", "EDIT_REPARSE_VERIFIED", "UNDO_REDO_VERIFIED", "EXPORT_VERIFIED"], "Direct edits to existing non-hero stack counts and bounded wounded counts only; no party lifecycle semantics."),
  capability("relationships.lord-ruler", "Relationships", N, ["table:factions", "symbol:troops:trp_player"], ["UNKNOWN"], "Role and ruler transition behavior needs campaign fixtures."),
  ...[["identification",C],["state",C],["leader",C],["marshal",C],["membership",N],["territories",C],["player-political-status",N],["relationships",C]].map(([name,status]) => capability(`kingdoms.${name}`, "Kingdoms", status, name === "territories" ? ["table:factions", "table:parties"] : name === "relationships" ? ["table:factions"] : ["table:factions"], status === N ? ["INFERRED", "UNKNOWN"] : ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"], status === N ? "Native political transition semantics lack campaign-transition fixtures; no certainty is asserted." : "Native mapping is conditional on matching profile tables; save provenance and gameplay behavior are not proven.")),
  ...[["classification",R],["owner",C],["faction",C],["bound-center",R]].map(([name,status]) => capability(`settlements.${name}`, "Settlements", status, ["table:parties"], status === R ? ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"] : ["SOURCE_VERIFIED", "SAVE_VERIFIED", "INFERRED"], "Read-only relation mapping; ownership changes are out of scope.")),
  ...[["identification",N],["type",N],["state",N],["ownership",N]].map(([name,status]) => capability(`enterprises.${name}`, "Enterprises", status, ["table:parties"], ["SOURCE_VERIFIED", "UNKNOWN"], "No owned-enterprise fixture verifies sentinel or lifecycle semantics.")),
  capability("enterprises.candidate-reading", "Enterprises", C, ["table:parties", "table:item_kinds"], ["SOURCE_VERIFIED", "SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Expose raw Native center slots 137–142 and item reference candidate only; no active-enterprise or ownership classification."),
  capability("quests.candidate-reading", "Quests", C, ["table:troops"], ["SCHEMA_VERIFIED", "SAVE_VERIFIED"], "Expose saved quest fields and index-paired module candidates without inferring quest lifecycle state."),
];

export const nativeProfile = Object.freeze({
  id: "native",
  title: "Mount & Blade: Warband Native",
  version: "1.171-reference.1",
  source: { ...source, archiveSha256: "b8d5095031ed2b9df0a4020097bea06b6137022a52cd24a9d5c6b575444b16e1" },
  compatibility: {
    gameVersions: [1174], moduleVersions: [0], moduleNames: ["Native"], metadataNames: ["Native"], metadataVersions: [0],
    note: "Reference fingerprints identify table order only, not script behavior or save provenance.",
  },
  referenceTables: {
    troops: { count: 1072, sha256: "5af0185af1aabe14e7ca54dd7c70bc30274cee783c40b22a2b415409207e99df" },
    factions: { count: 34, sha256: "57b95f2ad9c9e85f4faf18a2ae6cbec169323137f038d4a59c5459ce0002c924" },
    parties: { count: 240, sha256: "b40b4f659245d5a284d6d069c9c50606ea454d87d9692415343a3259a7c7cb6e" },
    item_kinds: { count: 620, sha256: "6d1e66a995acf7a3bb873dab6a17a90dfb79cb54d65b43f05a89b8d5f43bd962" },
    party_templates: { count: 63, sha256: "56d07e009d6600843ff80e4892f4bef3935217efb08eee225e1ddec523aba850" },
    variables: { count: 1259, sha256: "2b8b5f070aafb7ccce2f78edc055102613e2ebaaebb19e3e2b7d4d0e4c5f2e2b" },
  },
  identities: {
    troops: { player: symbol("troops", "trp_player", "ID_troops.py") },
    parties: { mainParty: symbol("parties", "p_main_party", "ID_parties.py") },
    factions: {
      playerFaction: symbol("factions", "fac_player_faction", "ID_factions.py"),
      playerSupportersFaction: symbol("factions", "fac_player_supporters_faction", "ID_factions.py"),
    },
    variables: {
      playerHonor: symbol("variables", "player_honor", "module_variables.py"),
      playerRightToRule: symbol("variables", "player_right_to_rule", "module_variables.py"),
      playersKingdom: symbol("variables", "players_kingdom", "module_variables.py"),
    },
  },
  slots: {
    troop: {
      renown: slot(7), occupation: slot(2), leadedParty: slot(10), currentCenter: slot(12), originalFaction: slot(14), playerRelation: slot(22), spouse: slot(30), betrothed: slot(34), lordReputationType: slot(52), relationsBegin: slot(0), relationsReservedStart: slot(165),
    },
    faction: { marshal: slot(8), leader: slot(11), state: slot(21) },
    party: { type: slot(0), townLord: slot(7), villageBoundCenter: slot(120), centerPlayerRelation: slot(26) },
    enterprise: {
      producedItem: slot(137), productionOrder: slot(138), consumptionOrder: slot(139), daysUntilComplete: slot(139), balance: slot(140), inputPrice: slot(141), outputPrice: slot(142),
    },
  },
  enums: {
    troopOccupation: enumValues("module_constants.py", { slto_inactive: 0, slto_kingdom_hero: 2, slto_player_companion: 5, slto_kingdom_lady: 6, slto_kingdom_seneschal: 7, slto_robber_knight: 8, slto_inactive_pretender: 9, slto_retirement: 11 }),
    factionState: enumValues("module_constants.py", { sfs_active: 0, sfs_defeated: 1, sfs_inactive: 2, sfs_inactive_rebellion: 3, sfs_beginning_rebellion: 4 }),
    partyType: enumValues("module_constants.py", { spt_castle: 2, spt_town: 3, spt_village: 4, spt_kingdom_caravan: 11, spt_kingdom_hero_party: 13, spt_village_farmer: 15, spt_ship: 16, spt_cattle_herd: 17, spt_bandit_lair: 18 }),
    lordReputation: enumValues("module_constants.py", { lrep_none: 0, lrep_martial: 1, lrep_quarrelsome: 2, lrep_selfrighteous: 3, lrep_cunning: 4, lrep_debauched: 5, lrep_goodnatured: 6, lrep_upstanding: 7, lrep_roguish: 8, lrep_benefactor: 9, lrep_custodian: 10, lrep_conventional: 21, lrep_adventurous: 22, lrep_otherworldly: 23, lrep_ambitious: 24, lrep_moralist: 25 }),
    troopFlags: enumValues("header_troops.py", { tf_male: 0, tf_female: 1, tf_hero: 16, tf_inactive: 32, tf_is_merchant: 4096 }),
    partyStackFlags: enumValues("header_parties.py", { pmf_is_prisoner: 1 }),
  },
  skills: ["trade", "leadership", "prisoner_management", "reserved_1", "reserved_2", "reserved_3", "reserved_4", "persuasion", "engineer", "first_aid", "surgery", "wound_treatment", "inventory_management", "spotting", "pathfinding", "tactics", "tracking", "trainer", "reserved_5", "reserved_6", "reserved_7", "reserved_8", "looting", "horse_archery", "riding", "athletics", "shield", "weapon_master", "reserved_9", "reserved_10", "reserved_11", "reserved_12", "reserved_13", "power_draw", "power_throw", "power_strike", "ironflesh", "reserved_14", "reserved_15", "reserved_16", "reserved_17", "reserved_18"]
    .map((name, index) => ({ index, id: `skl_${name}`, field: name, source: "header_skills.py", sourceVersion: source.version, evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED"], reserved: name.startsWith("reserved_") })),
  proficiencies: ["one_handed_weapon", "two_handed_weapon", "polearm", "archery", "crossbow", "throwing", "firearm"]
    .map((name, index) => ({ index, id: `wpt_${name}`, field: name, source: "header_troops.py", sourceVersion: source.version, evidence: ["SOURCE_VERIFIED", "SCHEMA_VERIFIED"] })),
  groups: {
    troops: { source: "Native.wmmx", ranges: { "$trp_trainers": [161,165], "$trp_kingdom_heroes_including_player": [193,462], "$trp_npcs": [194,209], "$trp_kingdom_lords": [210,215], "$trp_knights": [216,335], "$trp_kingdom_pretenders": [336,341], "$trp_kingdom_ladies": [342,462], "$trp_town_seneschals": [464,485], "$trp_castle_seneschals": [486,533], "$trp_town_arena_masters": [534,555], "$trp_town_armorers": [556,577], "$trp_town_weaponsmiths": [578,599], "$trp_town_tavernkeepers": [600,621], "$trp_town_merchants": [622,643], "$trp_town_horse_merchants": [645,666], "$trp_town_mayors": [667,688], "$trp_village_elders": [689,798], "$trp_town_master_craftsmen": [800,821], "$trp_chests": [822,828], "$trp_temp_arrays": [829,831], "$trp_multiplayer_ai": [851,868], "$trp_multiplayer": [869,886], "$trp_quick_battle_troops": [897,908], "$trp_startup_merchants": [918,923] }, symbolRanges: { "$trp_soldiers": { start: "trp_farmer", endExclusive: "trp_town_walker_1", source: "module_constants.py:soldiers_begin/soldiers_end" } } },
    parties: { source: "Native.wmmx", ranges: { "$p_towns": [21,42], "$p_castles": [43,90], "$p_villages": [91,200], "$p_centers": [21,200] }, symbolRanges: { towns: { start: "p_town_1", endExclusive: "p_castle_1", source: "module_constants.py:towns_begin/castles_begin" }, castles: { start: "p_castle_1", endExclusive: "p_village_1", source: "module_constants.py:castles_begin/villages_begin" }, villages: { start: "p_village_1", endExclusive: "p_salt_mine", source: "module_constants.py:villages_begin/villages_end" } } },
    factions: { source: "module_constants.py:kingdoms_begin/npc_kingdoms_begin", symbolRanges: { kingdoms: { start: "fac_player_supporters_faction", endExclusive: "fac_kingdoms_end" }, npcKingdoms: { start: "fac_kingdom_1", endExclusive: "fac_kingdoms_end" } }, groups: { playerFaction: ["fac_player_faction"], playerSupportersFaction: ["fac_player_supporters_faction"], system: ["fac_no_faction", "fac_commoners", "fac_outlaws", "fac_neutral", "fac_innocents", "fac_merchants", "fac_dark_knights"] } },
  },
  flags: { troop: "header_troops.py", partyStack: "header_parties.py" },
  evidenceReferences: ["docs/v2/05-native-source-index.md", "docs/v2/06-entity-identity-map.md", "docs/v2/07-game-data-map.md", "docs/v2/09-unresolved-native-data.md", "docs/v2/10-native-fixture-inventory.md", "docs/v2/11-save-mapping-validation.md", "docs/v2/13-controlled-edit-results.md", "docs/v2/15-resolver-readiness.md"],
  limitations: ["Native profile only describes Module System 1.171 reference data.", "ID-sequence equality is not proof of module provenance or equivalent scripts.", "Game version 1174 and module version 0 match the inspected fixtures; other versions need evidence.", "Enterprise aliases at slot 139 are source-defined; the consumption-order alias is marked not used.", "No IN_GAME_VERIFIED evidence is available."],
  capabilities: caps,
});
