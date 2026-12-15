import { allRecordSchemas, savedGameSchema } from "./records.js";
import { encodeText } from "./binary.js";

const integerRanges = Object.freeze({
  int8: [-128, 127], uint8: [0, 255], int16: [-32768, 32767], uint16: [0, 65535],
  int32: [-2147483648, 2147483647], uint32: [0, 4294967295],
});
const wmmxEntityCollections = Object.freeze({ factions: "faction", info_pages: "info_page", item_kinds: "item_kind", map_icons: "map_icon", menus: "menu", meshes: "mesh", particle_systems: "particle_system", parties: "party", party_templates: "party_template", quests: "quest", scenes: "scene", strings: "string", tableau_materials: "tableau_material", troops: "troop" });
const wmmxReferenceCollections = Object.freeze({ faction: "factions", info_page: "info_pages", item_kind: "item_kinds", map_icon: "map_icons", menu: "menus", mesh: "meshes", particle_system: "particle_systems", party: "parties", party_template: "party_templates", quest: "quests", scene: "scenes", string: "strings", tableau_material: "tableau_materials", troop: "troops" });

function valueAtPath(root, path) {
  let value = root;
  for (const part of path) {
    if (part === "items" && value && !Array.isArray(value) && Array.isArray(value.items)) value = value.items;
    else value = value?.[part];
  }
  return value;
}

export function getWmmxSlotInfo(game, module, path) {
  const parts = Array.isArray(path) ? path.map(String) : String(path).split(".");
  const slotPosition = parts.length - 2;
  const metadata = module?.dictionary?.metadataProvider ?? module?.metadata;
  if (!metadata || parts[slotPosition] !== "slots" || !/^\d+$/.test(parts.at(-1))) return null;
  const entityPath = parts.slice(0, slotPosition);
  let categoryPosition = entityPath.length - 2;
  if (entityPath[categoryPosition] === "items") categoryPosition -= 1;
  const collection = entityPath[categoryPosition];
  const entityType = wmmxEntityCollections[collection];
  const entityIndex = Number(entityPath.at(-1));
  const entity = valueAtPath(game, entityPath);
  if (!entityType || !Number.isSafeInteger(entityIndex) || !Array.isArray(entity?.slots)) return null;
  const moduleDefinition = module.entities?.[collection]?.[entityIndex];
  const templateIndex = Number(entity.party_template_id?.value ?? entity.party_template_id);
  const templateDefinition = module.entities?.party_templates?.[templateIndex];
  const entitySelector = {
    index: entityIndex,
    id: moduleDefinition?.id ?? entity.id,
    templateIndex,
    templateId: templateDefinition?.id,
  };
  const slot = metadata.getSlotAt(entityType, entitySelector, Number(parts.at(-1)), entity.slots.length);
  return slot ? { path: parts, entityType, entityIndex, entity, slot, type: metadata.types?.[slot.type] } : null;
}

export function validateWmmxSlotValue(game, module, path, rawValue, info = getWmmxSlotInfo(game, module, path)) {
  if (!info) return null;
  const value = BigInt(rawValue);
  const issuePath = `SavedGame.${info.path.join(".")}`;
  if (info.type?.kind === "enum" && !info.type.options.some((option) => option.value === value)) {
    return { path: issuePath, message: `Value ${value} is not declared by WMMX enum '${info.slot.type}'.` };
  }
  const collection = wmmxReferenceCollections[info.slot.type];
  if (!collection || value < 0n) return null;
  const entities = collection === "parties" ? game?.parties?.items : module.entities?.[collection];
  if (!Array.isArray(entities)) return { path: issuePath, message: `Module data for ${info.slot.type} is unavailable.` };
  if (value >= BigInt(entities.length)) return { path: issuePath, message: `Reference ${value} is outside ${info.slot.type} range (0–${entities.length - 1}).` };
  if (entities[Number(value)]?.present === false) return { path: issuePath, message: `Reference ${value} points to an empty ${info.slot.type} record.` };
  return null;
}

export function validateWmmxSlotEdit(game, module, path, before, nextValue) {
  const info = getWmmxSlotInfo(game, module, path);
  if (!info) return null;
  const value = BigInt(nextValue);
  const issue = validateWmmxSlotValue(game, module, path, value, info);
  if (issue) return issue;
  if (info?.type?.kind === "flags") {
    const mask = info.type.options.reduce((result, option) => result | option.value, 0n);
    const existingUnknown = BigInt(before ?? 0) & ~mask;
    const nextUnknown = value & ~mask;
    if ((nextUnknown & ~existingUnknown) !== 0n) return { path: issue?.path ?? `SavedGame.${info.path.join(".")}`, message: `New flag bits are not declared by WMMX flags '${info.slot.type}'.` };
  }
  return null;
}

function collectValidation(steps) {
  let step;
  do { step = steps.next(); } while (!step.done);
  return step.value;
}

export function validateWmmxSlots(game, module, limit = 100) {
  return collectValidation(wmmxSteps(game, module, limit));
}

function* wmmxSteps(game, module, limit) {
  const errors = [];
  const metadata = module?.dictionary?.metadataProvider ?? module?.metadata;
  if (!metadata) return errors;
  for (const [collection, entityType] of Object.entries(wmmxEntityCollections)) {
    const entities = collection === "parties" ? game?.parties?.items : game?.[collection];
    if (!Array.isArray(entities)) continue;
    for (let entityIndex = 0; entityIndex < entities.length && errors.length < limit; entityIndex += 1) {
      if (entityIndex % 16 === 0) yield [collection, entityIndex, entities.length];
      const entity = entities[entityIndex];
      if (!entity || entity.present === false || !Array.isArray(entity.slots)) continue;
      const prefix = collection === "parties" ? ["parties", "items", entityIndex] : [collection, entityIndex];
      const definitions = module.entities?.[collection];
      const moduleDefinition = definitions?.[entityIndex];
      const templateIndex = Number(entity.party_template_id?.value ?? entity.party_template_id);
      const templateDefinition = module.entities?.party_templates?.[templateIndex];
      const entitySelector = {
        index: entityIndex, id: moduleDefinition?.id ?? entity.id, templateIndex, templateId: templateDefinition?.id,
      };
      for (let slotIndex = 0; slotIndex < entity.slots.length && errors.length < limit; slotIndex += 1) {
        const slot = metadata.getSlotAt(entityType, entitySelector, slotIndex, entity.slots.length);
        if (!slot) continue;
        const definition = metadata.types?.[slot.type];
        if (definition?.kind !== "enum" && !wmmxReferenceCollections[slot.type]) continue;
        const path = [...prefix, "slots", slotIndex];
        const issue = validateWmmxSlotValue(game, module, path, entity.slots[slotIndex], { path, entityType, entityIndex, entity, slot, type: definition });
        if (issue) errors.push(issue);
        if (errors.length >= limit) break;
      }
    }
    if (errors.length >= limit) break;
  }
  return errors;
}

export function validatePrimitiveEdit(type, current, input, { encoding = "windows-1252" } = {}) {
  const errors = [];
  if (type.kind === "nullable") return validatePrimitiveEdit(type.inner, current, input, { encoding });
  if (type.kind === "bits") {
    let value;
    try { value = BigInt(input); } catch { return { ok: false, errors: ["Enter a whole number for this bit field."] }; }
    const min = type.signed ? -(1n << BigInt(type.width - 1)) : 0n;
    const max = type.signed ? (1n << BigInt(type.width - 1)) - 1n : (1n << BigInt(type.width)) - 1n;
    if (value < min || value > max) errors.push(`Value must be between ${min} and ${max}.`);
    return { ok: errors.length === 0, value, errors };
  }
  if (type.kind !== "value") return { ok: false, errors: ["This value is not a directly editable primitive."] };
  const codec = type.codec;
  if (codec === "string") {
    if (input == null) return { ok: false, errors: ["Text cannot be empty input."] };
    const value = String(input);
    try {
      const bytes = encodeText(value, encoding);
      if (new TextDecoder(encoding, { fatal: true }).decode(bytes) !== value) errors.push(`Text contains characters not supported by ${encoding}.`);
    } catch (error) { errors.push(error.message); }
    return { ok: errors.length === 0, value, errors };
  }
  if (codec === "bool") {
    if (typeof input !== "boolean") return { ok: false, errors: ["Choose true or false for this boolean value."] };
    return { ok: true, value: input, errors };
  }
  if (integerRanges[codec]) {
    const value = typeof input === "number" ? input : Number(input);
    const [min, max] = integerRanges[codec];
    if (!Number.isSafeInteger(value) || value < min || value > max) errors.push(`Enter an integer between ${min} and ${max}.`);
    else validateEnumAndFlagEdit(type, current, value, errors);
    return { ok: errors.length === 0, value, errors };
  }
  if (codec === "int64" || codec === "uint64") {
    let value;
    try { value = BigInt(input); } catch { return { ok: false, errors: ["Enter a whole number."] }; }
    const min = codec === "int64" ? -(1n << 63n) : 0n;
    const max = codec === "int64" ? (1n << 63n) - 1n : (1n << 64n) - 1n;
    if (value < min || value > max) errors.push(`Value must be between ${min} and ${max}.`);
    else validateEnumAndFlagEdit(type, current, value, errors);
    return { ok: errors.length === 0, value, errors };
  }
  if (codec === "float32" || codec === "float64") {
    const value = typeof input === "number" ? input : Number(input);
    if (!Number.isFinite(value)) errors.push("Enter a finite number.");
    else if (codec === "float32" && !Number.isFinite(Math.fround(value))) errors.push("Value is outside the finite float32 range.");
    return { ok: errors.length === 0, value, errors };
  }
  return { ok: false, errors: [`Editing ${codec} values is not supported yet.`] };
}

function validateEnumAndFlagEdit(type, current, value, errors) {
  if (type.enum && type.options && !type.options.some((option) => BigInt(option.value) === BigInt(value))) {
    errors.push("Choose a value declared by this enum.");
  }
  if (type.flags && type.options) {
    const mask = type.options.reduce((result, option) => result | BigInt(option.value), 0n);
    const nextUnknown = BigInt(value) & ~mask;
    const existingUnknown = BigInt(current ?? 0) & ~mask;
    if ((nextUnknown & ~existingUnknown) !== 0n) errors.push("New flag bits are not declared by this schema.");
  }
}

export function validateGameModel(game, module, schema = savedGameSchema) {
  return collectValidation(modelSteps(game, module, schema));
}

export async function validateGameCooperatively(game, module, checkpoint) {
  const steps = modelSteps(game, module, savedGameSchema);
  for (let step = steps.next(); ; step = steps.next()) {
    if (step.done) return step.value;
    const pause = checkpoint("validate", ...step.value);
    if (pause) await pause;
  }
}

function* modelSteps(game, module, schema) {
  yield [];
  const errors = [];
  if (!game?.header || game.header.magic_number !== 0x52445257) errors.push({ path: "header.magic_number", message: "Save magic is invalid." });
  if (!module?.entities || !module?.settings) errors.push({ path: "module", message: "A parsed module is required." });
  for (const [section, entity] of [["factions", "factions"], ["info_pages", "info_pages"], ["quests", "quests"], ["scenes", "scenes"], ["party_templates", "party_templates"], ["troops", "troops"], ["item_kinds", "item_kinds"]]) {
    const actual = game?.[section]?.length ?? 0;
    const definitions = module?.entities?.[entity];
    if (Array.isArray(definitions) && definitions.length !== actual) {
      errors.push({ path: section, message: `Save has ${actual} records but selected module defines ${definitions.length}.` });
    }
  }
  if (errors.length < 100) errors.push(...(yield* referenceSteps(game, module, schema, 100 - errors.length)));
  if (errors.length < 100) errors.push(...(yield* wmmxSteps(game, module, 100 - errors.length)));
  return errors;
}
export function validateEntityReferences(game, module, schema = savedGameSchema, limit = 100) {
  return collectValidation(referenceSteps(game, module, schema, limit));
}

function* referenceSteps(game, module, schema, limit) {
  const errors = [];
  const entities = { ...module?.entities, parties: game?.parties?.items };
  const context = { module, schemas: allRecordSchemas, gameVersion: game?.header?.game_version };
  const addError = (path, message) => { if (errors.length < limit) errors.push({ path, message }); };
  function walk(type, value, path, depth = 0) {
    if (errors.length >= limit || depth > 32 || value == null) return;
    if (type.kind === "nullable") return walk(type.inner, value, path, depth + 1);
    if (type.kind === "recordRef") {
      const target = context.schemas[type.name];
      if (!target) return addError(path, `Missing schema for ${type.name}.`);
      return walk(target, value, path, depth + 1);
    }
    if (type.kind === "optionalRecord") {
      if (value.present) walk({ kind: "record", fields: type.fields }, value, path, depth + 1);
      return;
    }
    if (type.kind === "record") {
      for (const field of type.fields) {
        if (!Object.prototype.hasOwnProperty.call(value, field.name)) continue;
        walk(field.type, value[field.name], `${path}.${field.name}`, depth + 1);
        if (errors.length >= limit) return;
      }
      return;
    }
    if (type.kind === "array") {
      const items = Array.isArray(value) ? value : value.items;
      if (!Array.isArray(items)) return addError(path, "Expected an array in the save model.");
      if (items.length > type.maxLength) return addError(path, `Array exceeds schema limit ${type.maxLength}.`);
      if (type.item.kind === "value" && !type.item.entityType) return;
      for (let index = 0; index < items.length; index += 1) {
        walk(type.item, items[index], `${path}.${index}`, depth + 1);
        if (errors.length >= limit) return;
      }
      return;
    }
    if (type.kind === "value") {
      const index = value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "value") ? value.value : value;
      if (type.entityType) {
        if (!Number.isInteger(index) || index < 0) return;
        const definitions = entities[type.entityType];
        if (!Array.isArray(definitions)) return addError(path, `Module data for ${type.entityType} is unavailable.`);
        if (index >= definitions.length) addError(path, `Reference ${index} is outside ${type.entityType} range (0–${definitions.length - 1}).`);
        else if (definitions[index]?.present === false) addError(path, `Reference ${index} points to an empty ${type.entityType} record.`);
      }
    }
  }
  if (schema.kind !== "record" || game == null) walk(schema, game, "SavedGame");
  else for (const { name, type } of schema.fields) {
    if (errors.length >= limit) break;
    if (!Object.hasOwn(game, name)) continue;
    const value = game[name];
    const items = Array.isArray(value) ? value : value?.items;
    const path = "SavedGame." + name;
    if (type.kind !== "array" || !Array.isArray(items) || items.length > type.maxLength || type.item.kind === "value") {
      walk(type, value, path, 1);
      continue;
    }
    for (let i = 0; i < items.length && errors.length < limit; i++) {
      if (i % 16 === 0) yield [name, i, items.length];
      walk(type.item, items[i], path + "." + i, 2);
    }
  }
  return errors;
}
