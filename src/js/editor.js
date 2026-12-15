import { getWmmxSlotInfo, validateGameModel, validatePrimitiveEdit, validateWmmxSlotEdit, validateWmmxSlotValue } from "./validation.js";
import { validateSchemaValue } from "./schema.js";

const rosterKeys = ["parties.items.0.stacks", "player_party_troop_stacks"];
function clone(value) {
  if (value instanceof Uint8Array) return value.slice();
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
  return value;
}
function immutableIssues(issues) { return Object.freeze(issues.map((issue) => Object.freeze({ ...issue }))); }
let nextSessionId = 1;

function getPath(root, path) {
  let value = root;
  for (const part of path) {
    if (part === "items" && value && !Array.isArray(value) && Array.isArray(value.items)) value = value.items;
    else value = value?.[part];
  }
  return value;
}

function setPath(root, path, value) {
  const parent = getPath(root, path.slice(0, -1));
  const last = path[path.length - 1];
  if (!parent || !Object.prototype.hasOwnProperty.call(parent, last)) throw new Error(`Unknown editable path: ${path.join(".")}`);
  parent[last] = value;
}

function resolveSchema(schema, path, schemas) {
  let current = schema;
  for (let i = 0; i < path.length; i += 1) {
    const part = path[i];
    if (current.kind === "recordRef") current = schemas[current.name];
    if (current?.kind === "optionalRecord") current = { kind: "record", fields: current.fields };
    if (current?.kind === "record") {
      current = current.fields.find((field) => field.name === String(part))?.type;
      if (!current) throw new Error(`Unknown schema path: ${path.slice(0, i + 1).join(".")}`);
      continue;
    }
    if (current?.kind === "array") {
      if (part === "items") continue;
      if (!Number.isInteger(Number(part))) throw new Error(`Expected an array index at ${path.slice(0, i + 1).join(".")}`);
      current = current.item;
      continue;
    }
    if (current?.kind === "nullable") { current = current.inner; i -= 1; continue; }
    throw new Error(`Path continues beyond a primitive at ${path.slice(0, i).join(".")}`);
  }
  if (current?.kind === "recordRef") current = schemas[current.name];
  return current;
}

function defaultRecordValue(schema, schemas, context, depth = 0) {
  if (depth > 32) throw new RangeError("Optional record default exceeds the schema nesting limit.");
  const result = {};
  context.recordStack ??= [];
  context.recordStack.push(result);
  try {
    for (const field of schema.fields) {
      if (field.versions && !field.versions.some(([min, max = Infinity]) => context.gameVersion >= min && context.gameVersion <= max)) continue;
      if (field.when && !field.when(result, context)) continue;
      result[field.name] = defaultSchemaValue(field.type, schemas, context, depth + 1);
    }
  } finally { context.recordStack.pop(); }
  return result;
}

function defaultSchemaValue(type, schemas, context, depth = 0) {
  if (depth > 32) throw new RangeError("Optional record default exceeds the schema nesting limit.");
  if (type.kind === "nullable") return defaultSchemaValue(type.inner, schemas, context, depth + 1);
  if (type.kind === "value") {
    if (type.codec === "bool") return { value: false, raw: 0 };
    if (type.codec === "string") return { value: "", originalValue: null, rawBytes: null, byteLength: 0, encoding: context.encoding ?? "windows-1252" };
    if (type.codec === "float32") return { value: 0, bits: 0 };
    if (type.codec === "float64") return { value: 0, bits: 0n };
    if (type.codec === "int64" || type.codec === "uint64") return 0n;
    if (type.codec === "bytes") return new Uint8Array(type.length ?? 0);
    return 0;
  }
  if (type.kind === "bits") return 0n;
  if (type.kind === "recordRef") {
    const schema = schemas[type.name];
    if (!schema) throw new TypeError(`Missing record schema: ${type.name}`);
    return defaultSchemaValue(schema, schemas, context, depth + 1);
  }
  if (type.kind === "record") return defaultRecordValue(type, schemas, context, depth + 1);
  if (type.kind === "optionalRecord") return { ...defaultRecordValue({ fields: type.fields }, schemas, context, depth + 1), present: true, originalPresent: false, presenceRaw: 0 };
  if (type.kind === "array") {
    const parent = context.recordStack.at(-1);
    const length = typeof type.length === "number" ? type.length : type.getLength ? type.getLength(context, parent) : 0;
    if (!Number.isSafeInteger(length) || length < 0 || length > type.maxLength) throw new RangeError(`Cannot create optional record array of length ${length}.`);
    const items = Array.from({ length }, () => defaultSchemaValue(type.item, schemas, context, depth + 1));
    return type.dynamicCount ? { items, dynamicItemCount: 0 } : items;
  }
  if (type.kind === "custom") throw new TypeError("Cannot create a default for a custom schema field.");
  throw new TypeError(`Cannot create a default for schema type '${type.kind}'.`);
}

function storedEdit(type, before, value) {
  if (type.kind === "value" && type.codec === "string") return { ...before, value };
  if (type.kind === "value" && type.codec === "bool") return { ...before, value, raw: value ? 1 : 0 };
  if (type.kind === "value" && type.codec === "float32") {
    const buffer = new ArrayBuffer(4); const view = new DataView(buffer); view.setFloat32(0, value, true);
    return { ...before, value: view.getFloat32(0, true), bits: view.getUint32(0, true) };
  }
  if (type.kind === "value" && type.codec === "float64") {
    const buffer = new ArrayBuffer(8); const view = new DataView(buffer); view.setFloat64(0, value, true);
    return { ...before, value: view.getFloat64(0, true), bits: view.getBigUint64(0, true) };
  }
  if (type.kind === "value" && (type.codec === "int64" || type.codec === "uint64")) return value;
  if (type.kind === "bits") return value;
  return value;
}

export class EditorSession {
  #game;
  #schema;
  #schemas;
  #module;
  #undo = [];
  #redo = [];
  #baseline = new Map();
  #validationBaseline = new Set();
  #validationCache = null;
  #listeners = new Set();
  #revision = 0;
  #sessionId;
  #skipSemanticValidation;
  #schemaContext;

  constructor({ game, schema, schemas, module, initialValidation = null, skipSemanticValidation = false, schemaContext = {} }) {
    if (!game || !schema || !schemas || !module) throw new TypeError("EditorSession requires game, schema, schemas, and module data");
    this.#game = game; this.#schema = schema; this.#schemas = schemas; this.#module = module;
    this.#skipSemanticValidation = Boolean(skipSemanticValidation);
    this.#schemaContext = schemaContext;
    this.#sessionId = `editor-session-${nextSessionId++}`;
    this.#validationCache = immutableIssues(initialValidation ?? (this.#skipSemanticValidation ? [] : validateGameModel(game, module)));
    for (const issue of this.#validationCache) this.#validationBaseline.add(`${issue.path}\u0000${issue.message}`);
  }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }
  get revision() { return this.#revision; }
  get sessionId() { return this.#sessionId; }
  get isDirty() { return this.dirtyPaths.length > 0; }
  get dirtyPaths() { return [...this.#baseline].filter(([key, baseline]) =>
    !rosterKeys.some(parent => this.#baseline.has(parent) && key.startsWith(parent + ".")) &&
    !this.#same(baseline, getPath(this.#game, key.split(".")))).map(([key]) => key); }
  get pendingEdits() {
    const dirty = this.dirtyPaths;
    const guards = new Map();
    for (const entry of this.#undo) {
      for (const command of entry.commands ?? [entry]) {
        const key = command.path.join(".");
        if (command.guard) guards.set(key, command.guard);
        else guards.delete(key);
      }
    }
    const edits = dirty.filter(key => !rosterKeys.includes(key)).map((key) => {
      const path = key.split(".");
      const value = getPath(this.#game, path);
      const type = resolveSchema(this.#schema, path, this.#schemas);
      const input = type?.kind === "value" && value && typeof value === "object" && Object.hasOwn(value, "value") ? value.value : value;
      return { path, value: clone(input), ...(guards.has(key) ? { guard: guards.get(key) } : {}) };
    });
    if (dirty.some(key => rosterKeys.includes(key))) {
      edits.push({ kind: "roster", value: rosterKeys.map(key => clone(this.get(key.split(".")))) });
    }
    return edits;
  }
  get game() { return this.#game; }
  get(path) { return getPath(this.#game, Array.isArray(path) ? path.map(String) : String(path).split(".")); }
  schemaAt(path) { return resolveSchema(this.#schema, Array.isArray(path) ? path.map(String) : String(path).split("."), this.#schemas); }
  subscribe(listener) { this.#listeners.add(listener); return () => this.#listeners.delete(listener); }

  apply(path, input) {
    const normalizedPath = Array.isArray(path) ? path.map(String) : String(path).split(".");
    const type = resolveSchema(this.#schema, normalizedPath, this.#schemas);
    const before = getPath(this.#game, normalizedPath);
    if (type?.kind === "optionalRecord") {
      if (!input || typeof input !== "object" || typeof input.present !== "boolean") throw new TypeError("Optional record edits must include a boolean present state.");
      const after = input.present ? clone(input) : {
        present: false,
        originalPresent: before?.originalPresent ?? input.originalPresent ?? false,
        presenceRaw: before?.presenceRaw ?? input.presenceRaw ?? 0,
      };
      validateSchemaValue(type, after, {
        ...this.#schemaContext,
        module: this.#module,
        schemas: this.#schemas,
        encoding: "windows-1252",
        gameVersion: this.#game.header?.game_version ?? 0,
      });
      const key = normalizedPath.join(".");
      if (this.#same(before, after)) return { value: before, dirty: this.isDirty };
      if (!this.#baseline.has(key)) this.#baseline.set(key, clone(before));
      const command = { path: normalizedPath, before: clone(before), after: clone(after), label: `${after.present ? "Create" : "Empty"} ${key}` };
      this.#applyCommand(command, "after");
      this.#refreshValidationPath(normalizedPath);
      this.#undo.push(command); this.#redo.length = 0; this.#revision += 1;
      this.#emit({ type: "change", path: key, dirty: this.isDirty });
      return { value: getPath(this.#game, normalizedPath), dirty: this.isDirty };
    }
    const current = type?.kind === "value" && before && typeof before === "object" && "value" in before ? before.value : before;
    const validation = validatePrimitiveEdit(type, current, input, { encoding: before?.encoding ?? "windows-1252" });
    if (!validation.ok) throw new RangeError(validation.errors.join(" "));
    const wmmxIssue = validateWmmxSlotEdit(this.#game, this.#module, normalizedPath, before, validation.value);
    if (wmmxIssue) throw new RangeError(wmmxIssue.message);
    const after = storedEdit(type, before, validation.value);
    const key = normalizedPath.join(".");
    if (!this.#baseline.has(key)) this.#baseline.set(key, clone(before));
    const command = { path: normalizedPath, before: clone(before), after: clone(after), label: `Edit ${key}` };
    this.#applyCommand(command, "after");
    this.#refreshValidationPath(normalizedPath);
    this.#undo.push(command); this.#redo.length = 0; this.#revision += 1;
    this.#emit({ type: "change", path: key, dirty: this.isDirty });
    return { value: getPath(this.#game, normalizedPath), dirty: this.isDirty };
  }

  setOptionalRecordPresent(path, present) {
    if (typeof present !== "boolean") throw new TypeError("Optional record present state must be boolean.");
    const normalizedPath = Array.isArray(path) ? path.map(String) : String(path).split(".");
    const type = resolveSchema(this.#schema, normalizedPath, this.#schemas);
    if (type?.kind !== "optionalRecord") throw new TypeError(`Schema path ${normalizedPath.join(".")} is not an optional record.`);
    const before = getPath(this.#game, normalizedPath);
    if (!before || typeof before !== "object") throw new TypeError("Optional record data is unavailable.");
    if (Boolean(before.present) === present) return false;
    const after = present
      ? { ...defaultRecordValue({ fields: type.fields }, this.#schemas, {
          gameVersion: this.#game.header?.game_version ?? 0,
          module: this.#module,
          schemas: this.#schemas,
          encoding: "windows-1252",
          recordStack: [this.#game],
          indexStack: [],
        ...this.#schemaContext,
        }), present: true, originalPresent: before.originalPresent ?? false, presenceRaw: before.presenceRaw ?? 0 }
      : { present: false, originalPresent: before.originalPresent ?? false, presenceRaw: before.presenceRaw ?? 0 };
    this.apply(normalizedPath, after);
    return true;
  }

  applyBatch(edits) {
    if (!Array.isArray(edits) || edits.length < 2) throw new TypeError("applyBatch requires at least two edits");
    const seen = new Set();
    const commands = edits.map(({ path, value: input }) => {
      const normalizedPath = Array.isArray(path) ? path.map(String) : String(path).split(".");
      const key = normalizedPath.join(".");
      if (seen.has(key)) throw new RangeError(`Duplicate path in batch: ${key}`);
      seen.add(key);
      const type = resolveSchema(this.#schema, normalizedPath, this.#schemas);
      const before = getPath(this.#game, normalizedPath);
      if (before === undefined) throw new RangeError(`Cannot batch edit unavailable field: ${key}`);
      const current = type?.kind === "value" && before && typeof before === "object" && "value" in before ? before.value : before;
      const validation = validatePrimitiveEdit(type, current, input, { encoding: before?.encoding ?? "windows-1252" });
      if (!validation.ok) throw new RangeError(`${key}: ${validation.errors.join(" ")}`);
      const wmmxIssue = validateWmmxSlotEdit(this.#game, this.#module, normalizedPath, before, validation.value);
      if (wmmxIssue) throw new RangeError(`${key}: ${wmmxIssue.message}`);
      return { path: normalizedPath, before: clone(before), after: clone(storedEdit(type, before, validation.value)), label: `Edit ${key}` };
    });
    return this.#commitAtomicCommands(commands, `Edit ${commands.length} matching fields`, { notify: "throw" });
  }

  // Game Actions use this entry point after building an immutable plan. All
  // values are validated before mutation, and an internal failure restores the
  // model, baselines, validation cache and history. Listener failures happen
  // after commit and are returned separately from the applied result.
  applyAtomicBatch(edits, { label = "Game action", guard } = {}) {
    if (!Array.isArray(edits) || edits.length < 1) throw new TypeError("applyAtomicBatch requires at least one edit");
    const seen = new Set();
    const commands = edits.map(({ path, value: input }) => {
      const normalizedPath = Array.isArray(path) ? path.map(String) : String(path).split(".");
      const key = normalizedPath.join(".");
      if (seen.has(key)) throw new RangeError(`Duplicate path in batch: ${key}`);
      seen.add(key);
      const type = resolveSchema(this.#schema, normalizedPath, this.#schemas);
      const before = getPath(this.#game, normalizedPath);
      if (before === undefined) throw new RangeError(`Cannot edit unavailable field: ${key}`);
      const current = type?.kind === "value" && before && typeof before === "object" && "value" in before ? before.value : before;
      const validation = validatePrimitiveEdit(type, current, input, { encoding: before?.encoding ?? "windows-1252" });
      if (!validation.ok) throw new RangeError(`${key}: ${validation.errors.join(" ")}`);
      const wmmxIssue = validateWmmxSlotEdit(this.#game, this.#module, normalizedPath, before, validation.value);
      if (wmmxIssue) throw new RangeError(`${key}: ${wmmxIssue.message}`);
      return { guard, path: normalizedPath, before: clone(before), after: clone(storedEdit(type, before, validation.value)), label: `Edit ${key}` };
    });
    return this.#commitAtomicCommands(commands, label, { notify: "collect" });
  }

  applyPlayerRoster(stacks, supplements) {
    if (this.#skipSemanticValidation || !this.#game.parties.items[0]?.present) throw Error("Player roster requires module data");
    const root = { parties: { items: [{ present: true, stacks }] } };
    const commands = [stacks, supplements].map((after, index) => {
      const path = rosterKeys[index].split(".");
      validateSchemaValue(this.schemaAt(path), after, {
        module: this.#module, schemas: this.#schemas, recordStack: [root],
      });
      return { path, before: clone(this.get(path)), after: clone(after) };
    });
    return this.#commitAtomicCommands(commands, "Player roster", { notify: "collect" });
  }

  #commitAtomicCommands(commands, label, { notify }) {
    const baselineBefore = new Map(this.#baseline);
    const validationBefore = this.#validationCache;
    const undoLength = this.#undo.length, redoBefore = [...this.#redo], revisionBefore = this.#revision;
    const batch = { commands, label };
    const applied = [];
    try {
      for (const command of commands) { setPath(this.#game, command.path, clone(command.after)); applied.push(command); }
      for (const command of commands) {
        const key = command.path.join(".");
        if (!this.#baseline.has(key)) {
          const original = clone(command.before);
          // A scalar edit can precede a structural edit that shifts its row.
          if (rosterKeys.includes(key)) {
            for (const [child, value] of this.#baseline) {
              if (child.startsWith(key + ".")) setPath(original, child.slice(key.length + 1).split("."), clone(value));
            }
          }
          this.#baseline.set(key, original);
        }
        this.#refreshValidationPath(command.path);
      }
      this.#undo.push(batch); this.#redo.length = 0; this.#revision += 1;
    } catch (error) {
      const rollbackErrors = [];
      for (const command of applied.reverse()) {
        try { setPath(this.#game, command.path, clone(command.before)); }
        catch (rollbackError) { rollbackErrors.push(rollbackError); }
      }
      this.#baseline = baselineBefore;
      this.#validationCache = validationBefore;
      this.#undo.length = undoLength; this.#redo = redoBefore; this.#revision = revisionBefore;
      if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], "Atomic edit failed and rollback was incomplete.");
      throw error;
    }
    const event = { type: "change", path: commands.length === 1 ? commands[0].path.join(".") : label, paths: commands.map((command) => command.path.join(".")), dirty: this.isDirty, label };
    if (notify === "collect") {
      const observerErrors = [];
      for (const listener of this.#listeners) { try { listener(event, this); } catch (error) { observerErrors.push(error); } }
      return { values: commands.map((command) => getPath(this.#game, command.path)), dirty: this.isDirty, revision: this.#revision, observerErrors };
    }
    this.#emit(event);
    return { values: commands.map((command) => getPath(this.#game, command.path)), dirty: this.isDirty };
  }

  undo() {
    const command = this.#undo.pop();
    if (!command) return false;
    this.#applyCommand(command, "before"); this.#redo.push(command);
    this.#revision += 1;
    const commands = command.commands ?? [command];
    for (const item of commands) { this.#refreshValidationPath(item.path); this.#recomputeDirty(item.path); }
    this.#emit({ type: "undo", path: command.path?.join(".") ?? command.label, paths: commands.map((item) => item.path.join(".")), dirty: this.isDirty });
    return true;
  }
  redo() {
    const command = this.#redo.pop();
    if (!command) return false;
    this.#applyCommand(command, "after"); this.#undo.push(command);
    this.#revision += 1;
    const commands = command.commands ?? [command];
    for (const item of commands) { this.#refreshValidationPath(item.path); this.#recomputeDirty(item.path); }
    this.#emit({ type: "redo", path: command.path?.join(".") ?? command.label, paths: commands.map((item) => item.path.join(".")), dirty: this.isDirty });
    return true;
  }
  resetField(path) {
    const normalizedPath = Array.isArray(path) ? path.map(String) : String(path).split(".");
    const key = normalizedPath.join(".");
    if (rosterKeys.some(parent => this.#baseline.has(parent) && (key === parent || key.startsWith(parent + ".")))) return false;
    if (!this.#baseline.has(key)) return false;
    const baseline = clone(this.#baseline.get(key));
    const command = { path: normalizedPath, before: clone(getPath(this.#game, normalizedPath)), after: baseline, label: `Reset ${key}` };
    this.#applyCommand(command, "after"); this.#undo.push(command); this.#redo.length = 0;
    this.#revision += 1;
    this.#refreshValidationPath(normalizedPath);
    this.#recomputeDirty(normalizedPath);
    this.#emit({ type: "reset", path: key, dirty: this.isDirty });
    return true;
  }
  resetSession() {
    while (this.#undo.length) this.undo();
    this.#redo.length = 0; this.#baseline.clear();
    this.#emit({ type: "reset-session", dirty: false });
  }
  validate({ fresh = false } = {}) {
    if (this.#skipSemanticValidation) return [];
    if (fresh || this.#validationCache === null) this.#validationCache = immutableIssues(validateGameModel(this.#game, this.#module));
    return this.#validationCache;
  }
  validationWarnings(options) { return this.validate(options).filter((issue) => this.#validationBaseline.has(`${issue.path}\u0000${issue.message}`)); }
  validateChanges(options) { return this.newIssues(this.validate(options)); }
  newIssues(issues) { return issues.filter((issue) => !this.#validationBaseline.has(`${issue.path}\u0000${issue.message}`)); }

  #refreshValidationPath(path) {
    if (this.#skipSemanticValidation) return;
    if (this.#validationCache === null) return;
    const key = path.join(".");
    if (rosterKeys.includes(key)) { this.#validationCache = null; return; }
    let issue = null;
    const type = resolveSchema(this.#schema, path, this.#schemas);
    if (type?.kind === "optionalRecord") {
      this.#validationCache = immutableIssues(validateGameModel(this.#game, this.#module));
      return;
    }
    let primitive = type;
    while (primitive?.kind === "nullable") primitive = primitive.inner;
    let validationPath = key;
    if (key === "header.magic_number") {
      const magic = getPath(this.#game, path);
      if (magic !== 0x52445257) issue = { path: key, message: "Save magic is invalid." };
    } else if (primitive?.kind === "value" && primitive.entityType) {
      validationPath = `SavedGame.${key}`;
      const field = getPath(this.#game, path);
      const index = field && typeof field === "object" && Object.hasOwn(field, "value") ? field.value : field;
      if (Number.isInteger(index) && index >= 0) {
        const entities = primitive.entityType === "parties" ? this.#game.parties?.items : this.#module.entities?.[primitive.entityType];
        if (!Array.isArray(entities)) issue = { path: validationPath, message: `Module data for ${primitive.entityType} is unavailable.` };
        else if (index >= entities.length) issue = { path: validationPath, message: `Reference ${index} is outside ${primitive.entityType} range (0–${entities.length - 1}).` };
        else if (entities[index]?.present === false) issue = { path: validationPath, message: `Reference ${index} points to an empty ${primitive.entityType} record.` };
      }
    } else if (getWmmxSlotInfo(this.#game, this.#module, path)) {
      validationPath = `SavedGame.${key}`;
      issue = validateWmmxSlotValue(this.#game, this.#module, path, getPath(this.#game, path));
    } else return;
    const next = this.#validationCache.filter((entry) => entry.path !== validationPath);
    if (issue) next.push(issue);
    this.#validationCache = immutableIssues(next);
  }

  #applyCommand(command, property) {
    if (command.commands) { for (const item of command.commands) this.#applyCommand(item, property); return; }
    setPath(this.#game, command.path, clone(command[property]));
  }
  #recomputeDirty(_path) { /* Dirtiness is derived from original baselines and current values. */ }
  #same(a, b) { return JSON.stringify(a, (_key, value) => typeof value === "bigint" ? `${value}n` : value) === JSON.stringify(b, (_key, value) => typeof value === "bigint" ? `${value}n` : value); }
  #emit(event) { for (const listener of this.#listeners) listener(event, this); }
}
