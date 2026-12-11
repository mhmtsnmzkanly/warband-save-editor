import { parseSavedGame, serializeSavedGame } from "../../src/js/save.js";
import { allRecordSchemas, savedGameSchema } from "../../src/js/records.js";

function makeRecord(schema, context) {
  const data = {};
  context.recordStack.push(data);
  try {
    for (const field of schema.fields) {
      if (field.versions && !field.versions.some(([min, max = Infinity]) => context.gameVersion >= min && context.gameVersion <= max)) continue;
      if (field.when && !field.when(data, context)) continue;
      data[field.name] = makeValue(field.type, field.name, context, data);
    }
  } finally { context.recordStack.pop(); }
  return data;
}

function makeValue(type, name, context, owner) {
  if (type.kind === "value") {
    if (type.codec === "string") return { value: "", originalValue: "", rawBytes: new Uint8Array(), byteLength: 0, encoding: "windows-1252" };
    if (type.codec === "bool") return { value: false, raw: 0 };
    if (type.codec === "float32") return { value: 0, bits: 0 };
    if (type.codec === "float64") return { value: 0, bits: 0n };
    if (type.codec === "int64" || type.codec === "uint64") return 0n;
    return 0;
  }
  if (type.kind === "bits") return 0n;
  if (type.kind === "nullable") return makeValue(type.inner, name, context, owner);
  if (type.kind === "record") return makeRecord(type, context);
  if (type.kind === "recordRef") {
    const target = context.schemas[type.name];
    const value = target.kind === "optionalRecord"
      ? makeRecord({ fields: target.fields }, context)
      : makeRecord(target, context);
    return target.kind === "optionalRecord" ? { ...value, present: true, originalPresent: true, presenceRaw: 1 } : value;
  }
  if (type.kind === "optionalRecord") {
    const value = makeRecord({ fields: type.fields }, context);
    return { ...value, present: true, originalPresent: true, presenceRaw: 1 };
  }
  if (type.kind === "array") {
    if (type.dynamicCount && name === "parties") {
      const party = makeValue(type.item, "party", context, owner);
      return { items: [party], dynamicItemCount: 1 };
    }
    const length = typeof type.length === "number" ? type.length : type.getLength ? type.getLength(context, owner) : 0;
    return type.dynamicCount
      ? { items: Array.from({ length }, (_, index) => makeValue(type.item, String(index), context, owner)), dynamicItemCount: length }
      : Array.from({ length }, (_, index) => makeValue(type.item, String(index), context, owner));
  }
  throw new Error(`Unhandled schema type ${type.kind}`);
}

export function createSyntheticSave(module = { entities: { factions: [], troops: [] }, settings: { dont_load_regular_troop_inventories: "1" } }, gameVersion = 1174) {
  const context = { module, schemas: allRecordSchemas, gameVersion, recordStack: [] };
  const game = makeRecord(savedGameSchema, context);
  game.header.magic_number = 0x52445257;
  game.header.game_version = gameVersion;
  if (module.entities?.troops?.length) {
    game.troops = module.entities.troops.map(() => makeRecord(allRecordSchemas.Troop, context));
  }
  return { game, bytes: serializeSavedGame(game, module) };
}

export function createAmbiguousLayoutSave() {
  const module = { entities: { factions: [], troops: [{ flags: 0n }] }, settings: { dont_load_regular_troop_inventories: "0" } };
  const { game } = createSyntheticSave(module);
  game.troops[0].renamed = { value: true, raw: 1 };
  const makeString = (value) => ({ value, originalValue: "", rawBytes: new Uint8Array(), byteLength: 0, encoding: "windows-1252" });
  game.troops[0].name = makeString("abc");
  game.troops[0].name_plural = makeString("");

  const bytes = serializeSavedGame(game, module);
  const parsed = parseSavedGame(bytes, module);
  const inventory = parsed.context.fieldRanges.find(({ path }) => path === "troops.0.inventory");
  if (!inventory) throw new Error("Synthetic troop inventory boundary was not produced.");

  // Under setting 1, the inventory bytes become three ItemKind slot arrays.
  // Their encoded lengths end exactly after setting 0's inventory, names,
  // class number, and fixed root array, creating two byte-exact boundaries.
  const ambiguous = bytes.slice();
  const view = new DataView(ambiguous.buffer, ambiguous.byteOffset, ambiguous.byteLength);
  view.setInt32(inventory.start + 172, 3, true);
  view.setInt32(inventory.start + 176, 112, true);
  view.setInt32(inventory.start + 1076, 0, true);
  view.setInt32(inventory.start + 1080, 0, true);
  return ambiguous;
}

export function createCandidateCappedSave() {
  const module = { entities: { factions: [], troops: [{ flags: 0n }] }, settings: { dont_load_regular_troop_inventories: "1" } };
  const { game } = createSyntheticSave(module);
  const context = { module, schemas: allRecordSchemas, gameVersion: game.header.game_version, recordStack: [] };
  game.parties.items[0].stacks = Array.from({ length: 128 }, () => makeRecord(allRecordSchemas.TroopStack, context));
  context.playerStackCount = 128;
  game.player_party_troop_stacks = Array.from({ length: 128 }, (_, index) => {
    context.indexStack = [index];
    const record = makeRecord(allRecordSchemas.PlayerPartyTroopStack, context);
    context.indexStack = [];
    return record;
  });
  return serializeSavedGame(game, module);
}
