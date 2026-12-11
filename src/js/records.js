import { array, bits, enumValue, flagsValue, nullable, optionalRecord, record, reference, value } from "./schema.js";
import { saveHeaderSchema } from "./header.js";
import { gameEnums, gameFlags } from "./enums.js";

const v = value;
const nested = (schema) => typeof schema === "string" ? ({ kind: "recordRef", name: schema }) : record(schema.fields);
const slots = () => array(v("int64"));
const fixed = (type, length) => array(type, { length });
const prefixed = (type, maxLength = 2_000_000) => array(type, { maxLength });
const dynamic = (type) => array(type, { dynamicCount: true });
const ref = (type, entity) => reference(type, entity);
const rec = (fields) => record(fields);

export const recordSchemas = Object.freeze({
  Trigger: rec([
    { name: "status", type: v("int32") }, { name: "check_timer", type: v("int64") },
    { name: "delay_timer", type: v("int64") }, { name: "rearm_timer", type: v("int64") },
  ]),
  SimpleTrigger: rec([{ name: "check_timer", type: v("int64") }]),
  MapTrack: rec([
    { name: "position_x", type: v("float32") }, { name: "position_y", type: v("float32") },
    { name: "position_z", type: v("float32") }, { name: "rotation", type: v("float32") },
    { name: "age", type: v("float32") }, { name: "party_size", type: v("uint8") },
    { name: "party_template_id", type: ref("uint8", "party_templates") },
    { name: "strength", type: v("uint8") }, { name: "flags", type: flagsValue("uint8", { options: gameEnums.MapTrackFlags }) },
  ]),
  Note: rec([
    { name: "text", type: v("string") }, { name: "value", type: v("int32") },
    { name: "tableau_material_id", type: ref("int32", "tableau_materials") },
    { name: "available", type: v("bool") },
  ]),
  InfoPage: rec([{ name: "notes", type: fixed(nested("Note"), 16) }]),
  Scene: rec([{ name: "slots", type: slots() }]),
  Quest: rec([
    { name: "progression", type: v("int32") }, { name: "giver_troop_id", type: ref("int32", "troops") },
    { name: "number", type: v("int32") }, { name: "start_date", type: v("float32") },
    { name: "title", type: v("string") }, { name: "text", type: v("string") }, { name: "giver", type: v("string") },
    { name: "notes", type: fixed(nested("Note"), 16) }, { name: "slots", type: slots() },
  ]),
  Faction: rec([
    { name: "slots", type: slots() },
    { name: "relations", type: array(v("float32"), { getLength: (ctx) => ctx.module?.entities?.factions?.length ?? ctx.inferredFactionCount ?? requireEntities(ctx, "factions").length }) },
    { name: "name", type: v("string") }, { name: "renamed", type: v("bool") }, { name: "color", type: v("int32", { editor: "argb-color" }) },
    { name: "_1", type: v("int32") }, { name: "notes", type: fixed(nested("Note"), 16) },
  ]),
  PartyTemplate: rec([
    { name: "num_parties_created", type: v("int32") }, { name: "num_parties_destroyed", type: v("int32") },
    { name: "num_parties_destroyed_by_player", type: v("int32") }, { name: "slots", type: slots() },
  ]),
  TroopStack: rec([
    { name: "troop_id", type: ref("int32", "troops") }, { name: "num_troops", type: v("int32") },
    { name: "num_wounded_troops", type: v("int32") }, { name: "flags", type: v("int32") },
  ]),
  PlayerPartyTroopStack: rec([
    { name: "experience", type: v("float32"), when: (_r, ctx) => ctx.indexStack[ctx.indexStack.length - 1] < eligiblePlayerStackCount(ctx) },
    { name: "num_upgradeable", type: v("int32"), when: (_r, ctx) => ctx.indexStack[ctx.indexStack.length - 1] < eligiblePlayerStackCount(ctx) },
    { name: "troop_dnas", type: fixed(v("int32"), 32), when: (_r, ctx) => ctx.indexStack[ctx.indexStack.length - 1] < 32 },
  ]),
  Party: optionalRecord([
    { name: "raw_id", type: v("int32") }, { name: "id", type: v("int32") }, { name: "party_id", type: v("string") },
    { name: "name", type: v("string") }, { name: "flags", type: flagsValue("int64", { options: gameFlags.PartyFlags }) },
    { name: "menu_id", type: ref("int32", "menus") }, { name: "party_template_id", type: ref("int32", "party_templates") },
    { name: "faction_id", type: nullable(ref("int32", "factions")) }, { name: "personality", type: v("int32") },
    { name: "default_behavior", type: nullable(enumValue("int32", { options: gameEnums.AIBehavior })) },
    { name: "current_behavior", type: enumValue("int32", { options: gameEnums.AIBehavior }) },
    { name: "default_behavior_object_id", type: v("int32") }, { name: "current_behavior_object_id", type: v("int32") },
    { name: "initial_position_x", type: v("float32") }, { name: "initial_position_y", type: v("float32") },
    { name: "target_position_x", type: v("float32") }, { name: "target_position_y", type: v("float32") },
    { name: "position_x", type: v("float32") }, { name: "position_y", type: v("float32") },
    { name: "position_z", type: v("float32") }, { name: "stacks", type: prefixed(nested("TroopStack")) },
    { name: "bearing", type: v("float32") }, { name: "renamed", type: v("bool") }, { name: "extra_text", type: v("string") },
    { name: "morale", type: v("float32") }, { name: "hunger", type: v("float32") }, { name: "_1", type: v("float32") },
    { name: "patrol_radius", type: v("float32") }, { name: "initiative", type: v("float32") }, { name: "helpfulness", type: v("float32") },
    { name: "label_visible", type: v("int32") }, { name: "bandit_attraction", type: v("float32") },
    { name: "marshall", type: v("int32"), versions: [[900, 999], [1020, Infinity]] },
    { name: "ignore_player_timer", type: v("int64") }, { name: "banner_map_icon_id", type: ref("int32", "map_icons") },
    { name: "extra_map_icon_id", type: ref("int32", "map_icons"), versions: [[1137, Infinity]] },
    { name: "extra_map_icon_up_down_distance", type: v("float32"), versions: [[1137, Infinity]] },
    { name: "extra_map_icon_up_down_frequency", type: v("float32"), versions: [[1137, Infinity]] },
    { name: "extra_map_icon_rotate_frequency", type: v("float32"), versions: [[1137, Infinity]] },
    { name: "extra_map_icon_fade_frequency", type: v("float32"), versions: [[1137, Infinity]] },
    { name: "attached_to_party_id", type: ref("int32", "parties") },
    { name: "_2", type: v("int32"), versions: [[1162, Infinity]] }, { name: "is_attached", type: v("bool") },
    { name: "attached_party_ids", type: prefixed(ref("int32", "parties")) },
    { name: "particle_system_ids", type: prefixed(ref("int32", "particle_systems")) },
    { name: "notes", type: fixed(nested("Note"), 16) }, { name: "slots", type: slots() },
  ]),
  MapEvent: optionalRecord([
    { name: "id", type: v("int32") }, { name: "text", type: v("string") }, { name: "type", type: v("int32") },
    { name: "position_x", type: v("float32") }, { name: "position_y", type: v("float32") },
    { name: "land_position_x", type: v("float32") }, { name: "land_position_y", type: v("float32") },
    { name: "_1", type: v("float32") }, { name: "_2", type: v("float32") },
    { name: "attacker_party_id", type: ref("int32", "parties") }, { name: "defender_party_id", type: ref("int32", "parties") },
    { name: "battle_simulation_timer", type: v("int64") }, { name: "next_battle_simulation", type: v("float32") },
  ]),
  ItemKind: rec([{ name: "slots", type: slots() }]),
  Item: rec([
    { name: "item_kind_id", type: ref("int32", "item_kinds") }, { name: "hit_points", type: v("uint16") },
    { name: "_1", type: v("uint8") }, { name: "modifier", type: enumValue("uint8", { options: gameEnums.ItemModifier }) },
  ]),
  EquippedItems: rec([
    ...["item_0", "item_1", "item_2", "item_3", "head", "body", "foot", "gloves", "horse", "food"]
      .map((name) => ({ name, type: nested("Item") })),
  ]),
  Inventory: rec([
    { name: "gold", type: v("uint32") }, { name: "experience", type: v("int32") }, { name: "health", type: v("float32") },
    { name: "faction_id", type: ref("int32", "factions") }, { name: "inventory_items", type: fixed(nested("Item"), 96) },
    { name: "equipped_items", type: nested("EquippedItems") }, { name: "face_keys", type: fixed(v("uint64"), 4) },
  ]),
  Attributes: rec(["strength", "agility", "intelligence", "charisma"].map((name) => ({ name, type: v("int32") }))),
  Proficiencies: rec(["one_handed_weapon", "two_handed_weapon", "polearm", "archery", "crossbow", "throwing", "firearm"]
    .map((name) => ({ name, type: v("float32") }))),
  Skills: rec([
    "trade", "leadership", "prisoner_management", "reserved_1", "reserved_2", "reserved_3", "reserved_4", "persuasion",
    "engineer", "first_aid", "surgery", "wound_treatment", "inventory_management", "spotting", "pathfinding", "tactics",
    "tracking", "trainer", "reserved_5", "reserved_6", "reserved_7", "reserved_8", "looting", "horse_archery", "riding",
    "athletics", "shield", "weapon_master", "reserved_9", "reserved_10", "reserved_11", "reserved_12", "reserved_13",
    "power_draw", "power_throw", "power_strike", "ironflesh", "reserved_14", "reserved_15", "reserved_16", "reserved_17", "reserved_18",
  ].map((name) => ({ name, type: bits(4) })).concat([{ name: "_1", type: fixed(v("uint8"), 3) }])),
  Troop: rec([
    { name: "slots", type: slots() }, { name: "attributes", type: nested("Attributes") }, { name: "proficiencies", type: nested("Proficiencies") },
    { name: "skills", type: nested("Skills") }, { name: "notes", type: fixed(nested("Note"), 16) }, { name: "flags", type: flagsValue("int64", { options: gameFlags.TroopFlags }) },
    { name: "site_id_and_entry_no", type: v("int32") }, { name: "skill_points", type: v("int32") },
    { name: "attribute_points", type: v("int32") }, { name: "proficiency_points", type: v("int32") }, { name: "level", type: v("int32") },
    { name: "inventory", type: nested("Inventory"), when: (row, ctx) => hasTroopInventory(row, ctx) },
    { name: "renamed", type: v("bool"), when: (row, ctx) => hasTroopInventory(row, ctx) },
    { name: "name", type: v("string"), when: (row) => row.renamed?.value },
    { name: "name_plural", type: v("string"), when: (row) => row.renamed?.value },
    { name: "class_no", type: v("int32") },
  ]),
});

function requireEntities(context, name) {
  const entities = context.module?.entities?.[name] ?? context.module?.[`${name}.txt`];
  if (!Array.isArray(entities)) throw new Error(`Module data is required for ${name} references and computed lengths`);
  return entities;
}

function hasTroopInventory(troop, context) {
  const settings = context.module?.settings ?? context.module?.["module.ini"];
  if (!settings || !Object.prototype.hasOwnProperty.call(settings, "dont_load_regular_troop_inventories")) {
    throw new Error("Module setting dont_load_regular_troop_inventories is required to parse troop records safely");
  }
  const flags = BigInt(troop.flags);
  return Number(settings.dont_load_regular_troop_inventories) === 0 || (flags & 0x10n) !== 0n;
}

function eligiblePlayerStackCount(context) {
  if (Number.isSafeInteger(context.playerStackCount)) return context.playerStackCount;
  const root = context.recordStack?.[0];
  const firstParty = root?.parties?.items?.[0];
  if (!firstParty?.present) throw new Error(`First party data is required to determine player-party troop stack count (party=${Boolean(firstParty)}, present=${firstParty?.present})`);
  const troops = requireEntities(context, "troops");
  return firstParty.stacks.filter((stack) => {
    const definition = troops[stack.troop_id];
    if (!definition) throw new Error(`Invalid troop reference ${stack.troop_id} in player party`);
    return (BigInt(definition.flags) & 0x10n) === 0n;
  }).length;
}

const playerTroopStacks = array(nested("PlayerPartyTroopStack"), { getLength: (ctx) => eligiblePlayerStackCount(ctx) });

export const savedGameSchema = record([
  { name: "header", type: nested(saveHeaderSchema), capture: (header, _root, ctx) => { ctx.gameVersion = header.game_version; } },
  { name: "game_time", type: v("uint64") }, { name: "random_seed", type: v("int32") }, { name: "save_mode", type: v("int32") },
  { name: "combat_difficulty", type: v("int32"), versions: [[1137, Infinity]] },
  { name: "combat_difficulty_friendlies", type: v("int32"), versions: [[1137, Infinity]] },
  { name: "reduce_combat_ai", type: v("int32"), versions: [[1137, Infinity]] },
  { name: "reduce_campaign_ai", type: v("int32"), versions: [[1137, Infinity]] },
  { name: "combat_speed", type: v("int32"), versions: [[1137, Infinity]] },
  { name: "date_timer", type: v("int64") }, ...["hour", "day", "week", "month", "year", "_1"].map((name) => ({ name, type: v("int32") })),
  ...["global_cloud_amount", "global_haze_amount", "average_difficulty", "average_difficulty_period"].map((name) => ({ name, type: v("float32") })),
  { name: "_2", type: v("string") }, { name: "_3", type: v("bool") },
  ...["tutorial_flags", "default_prisoner_price", "encountered_party_1_id", "encountered_party_2_id"].map((name) => ({ name, type: v("int32") })),
  { name: "current_menu_id", type: ref("int32", "menus") },
  ...["current_site_id", "current_entry_no", "current_mission_template_id", "party_creation_min_random_value", "party_creation_max_random_value"].map((name) => ({ name, type: v("int32") })),
  { name: "game_log", type: v("string") }, { name: "_4", type: fixed(v("int32"), 6) }, { name: "_5", type: v("int64") },
  { name: "rest_period", type: v("float32") },
  ...["rest_time_speed", "rest_is_interactive", "rest_remain_attackable"].map((name) => ({ name, type: v("int32") })),
  { name: "class_names", type: fixed(v("string"), 9) }, { name: "global_variables", type: prefixed(v("int64")) },
  { name: "triggers", type: prefixed(nested("Trigger")) }, { name: "simple_triggers", type: prefixed(nested("SimpleTrigger")) },
  { name: "quests", type: prefixed(nested("Quest")) }, { name: "info_pages", type: prefixed(nested("InfoPage")) },
  { name: "scenes", type: prefixed(nested("Scene")) }, { name: "factions", type: array(nested("Faction"), { captureLength: (ctx, length) => { ctx.inferredFactionCount = length; } }) },
  { name: "map_tracks", type: prefixed(nested("MapTrack")) }, { name: "party_templates", type: prefixed(nested("PartyTemplate")) },
  { name: "parties", type: dynamic(nested("Party")) }, { name: "player_party_troop_stacks", type: playerTroopStacks },
  { name: "map_events", type: dynamic(nested("MapEvent")) }, { name: "troops", type: prefixed(nested("Troop")) },
  { name: "_6", type: fixed(v("int32"), 42) }, { name: "item_kinds", type: prefixed(nested("ItemKind")) },
  { name: "player_face_keys0", type: v("uint64") }, { name: "player_face_keys1", type: v("uint64") },
  ...["player_kill_count", "player_wounded_count", "player_own_troop_kill_count", "player_own_troop_wounded_count"].map((name) => ({ name, type: v("int32") })),
]);

export const allRecordSchemas = Object.freeze({ ...recordSchemas, GameHeader: saveHeaderSchema, SavedGame: savedGameSchema });
