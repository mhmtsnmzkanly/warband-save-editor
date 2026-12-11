const MUTATING_ARRAY_METHODS = new Set(["copyWithin", "fill", "pop", "push", "reverse", "shift", "sort", "splice", "unshift"]);

function readOnly(value, cache = new WeakMap()) {
  if (!value || typeof value !== "object") return value;
  if (value instanceof Uint8Array) return value.slice();
  if (value instanceof ArrayBuffer) return value.slice(0);
  if (cache.has(value)) return cache.get(value);
  const target = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
  if (Array.isArray(value)) target.length = value.length;
  const proxy = new Proxy(target, {
    get(_target, key) {
      if (Array.isArray(value) && MUTATING_ARRAY_METHODS.has(key)) return () => { throw new TypeError("Extension game queries are read-only."); };
      return readOnly(Reflect.get(value, key, value), cache);
    },
    has(_target, key) { return key in value; },
    ownKeys() { return Reflect.ownKeys(value); },
    getOwnPropertyDescriptor(_target, key) {
      const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
      if (!descriptor) return undefined;
      if (Array.isArray(value) && key === "length") return { value: value.length, writable: true, enumerable: false, configurable: false };
      return { value: readOnly(Reflect.get(value, key, value), cache), writable: false, enumerable: descriptor.enumerable, configurable: true };
    },
    getPrototypeOf() { return Object.getPrototypeOf(value); },
    set() { throw new TypeError("Extension game queries are read-only."); },
    deleteProperty() { throw new TypeError("Extension game queries are read-only."); },
    defineProperty() { throw new TypeError("Extension game queries are read-only."); },
    setPrototypeOf() { throw new TypeError("Extension game queries are read-only."); },
  });
  cache.set(value, proxy);
  return proxy;
}

function assertDefinition(item, kind) {
  if (!item || typeof item.id !== "string" || !item.id.trim()) throw new TypeError(`${kind} requires a non-empty id`);
  if (typeof item.title !== "string" || !item.title.trim()) throw new TypeError(`${kind} requires a title`);
}

export class ExtensionRegistry {
  #definitions = new Map();
  #active = new Map();
  #tools = new Map();
  #panels = new Map();
  #categories = new Map();
  #validators = new Map();
  #exporters = new Map();
  #listeners = new Map();
  #getGame;
  #getModule;
  #editor;
  #reservedCategoryIds;

  constructor({ getGame, getModule, editor, reservedCategoryIds = [] }) {
    if (typeof getGame !== "function" || typeof getModule !== "function") throw new TypeError("ExtensionRegistry requires game and module getters");
    this.#getGame = getGame; this.#getModule = getModule; this.#editor = editor;
    this.#reservedCategoryIds = new Set(reservedCategoryIds);
  }
  register(definition) {
    assertDefinition(definition, "Extension");
    if (this.#definitions.has(definition.id)) throw new Error(`Extension already registered: ${definition.id}`);
    if (typeof definition.activate !== "function") throw new TypeError("Extension activate(api) must be a function");
    this.#definitions.set(definition.id, Object.freeze({ ...definition }));
    return () => this.unregister(definition.id);
  }
  get tools() { return [...this.#tools.values()]; }
  get panels() { return [...this.#panels.values()]; }
  get categories() { return [...this.#categories.values()]; }
  get validators() { return [...this.#validators.values()]; }
  get exporters() { return [...this.#exporters.values()]; }

  activate(id) {
    if (this.#active.has(id)) return this.#active.get(id).api;
    const definition = this.#definitions.get(id);
    if (!definition) throw new Error(`Unknown extension: ${id}`);
    const owned = { tools: [], panels: [], categories: [], validators: [], exporters: [], cleanups: [] };
    const getEditor = this.#editor;
    const addUnique = (collection, list, item, kind) => {
      assertDefinition(item, kind);
      if (collection.has(item.id)) throw new Error(`${kind} already registered: ${item.id}`);
      if (kind === "Category") {
        if (this.#reservedCategoryIds.has(item.id)) throw new Error(`Category id is reserved by the application: ${item.id}`);
        if (typeof item.path !== "string" || !/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(item.path)
          || item.path.split(".").some((part) => ["__proto__", "prototype", "constructor"].includes(part))) {
          throw new TypeError("Category requires a safe game-data path such as 'troops' or 'parties.items'.");
        }
      }
      collection.set(item.id, Object.freeze({ ...item, extensionId: id }));
      list.push(item.id);
      this.emit("registry:changed", { action: "register", kind, id: item.id });
      return () => {
        if (!collection.delete(item.id)) return false;
        this.emit("registry:changed", { action: "unregister", kind, id: item.id });
        return true;
      };
    };
    const api = Object.freeze({
      game: Object.freeze({
        getEntities: (category) => readOnly(this.#entities(category)),
        find: (query, options) => readOnly(this.#find(query, options)),
        get: () => readOnly(this.#getGame()),
      }),
      editor: Object.freeze({
        apply: (path, value) => {
          if (!this.#editor) throw new Error("No editable save session is active.");
          return this.#editor().apply(path, value);
        },
        get isDirty() { return Boolean(getEditor?.()?.isDirty); },
      }),
      registerTool: (tool) => addUnique(this.#tools, owned.tools, tool, "Tool"),
      registerPanel: (panel) => {
        if (typeof panel.render !== "function") throw new TypeError("Panel requires render(container, api)");
        return addUnique(this.#panels, owned.panels, panel, "Panel");
      },
      registerCategory: (category) => addUnique(this.#categories, owned.categories, category, "Category"),
      registerValidator: (validator) => {
        if (typeof validator.validate !== "function") throw new TypeError("Validator requires validate(game, module)");
        return addUnique(this.#validators, owned.validators, validator, "Validator");
      },
      registerExporter: (exporter) => {
        if (typeof exporter.export !== "function") throw new TypeError("Exporter requires export(game, module)");
        return addUnique(this.#exporters, owned.exporters, exporter, "Exporter");
      },
      on: (eventName, listener) => {
        if (typeof listener !== "function") throw new TypeError("Event listener must be a function");
        const off = this.on(eventName, listener); owned.cleanups.push(off); return off;
      },
      emit: (eventName, payload) => this.emit(eventName, payload),
    });
    try {
      const cleanup = definition.activate(api);
      if (typeof cleanup === "function") owned.cleanups.push(cleanup);
    } catch (error) {
      for (const cleanup of owned.cleanups.reverse()) cleanup();
      for (const [collectionName, collection] of [["tools", this.#tools], ["panels", this.#panels], ["categories", this.#categories], ["validators", this.#validators], ["exporters", this.#exporters]]) {
        for (const entryId of owned[collectionName]) collection.delete(entryId);
      }
      throw error;
    }
    this.#active.set(id, { api, owned });
    return api;
  }
  deactivate(id) {
    const active = this.#active.get(id);
    if (!active) return false;
    for (const cleanup of active.owned.cleanups.reverse()) cleanup();
    for (const [collectionName, collection] of [["tools", this.#tools], ["panels", this.#panels], ["categories", this.#categories], ["validators", this.#validators], ["exporters", this.#exporters]]) {
      for (const entryId of active.owned[collectionName]) {
        const kind = { tools: "Tool", panels: "Panel", categories: "Category", validators: "Validator", exporters: "Exporter" }[collectionName];
        if (collection.delete(entryId)) this.emit("registry:changed", { action: "unregister", kind, id: entryId });
      }
    }
    this.#active.delete(id);
    return true;
  }
  unregister(id) {
    this.deactivate(id);
    return this.#definitions.delete(id);
  }
  async executeTool(id, input) {
    const tool = this.#tools.get(id);
    if (!tool || typeof tool.execute !== "function") throw new Error(`Unknown tool: ${id}`);
    return tool.execute(input, this.#apiContext());
  }
  async runValidators() {
    const game = readOnly(this.#getGame());
    const module = readOnly(this.#getModule());
    const results = [];
    for (const validator of this.#validators.values()) {
      try {
        const result = await validator.validate(game, module);
        if (Array.isArray(result)) results.push(...result.map((entry) => typeof entry === "string"
          ? ({ validatorId: validator.id, severity: "warning", message: entry })
          : ({ ...entry, validatorId: validator.id })));
      } catch (error) { results.push({ validatorId: validator.id, severity: "error", message: error.message }); }
    }
    return results;
  }
  async exportWith(id, options) {
    const exporter = this.#exporters.get(id);
    if (!exporter) throw new Error(`Unknown exporter: ${id}`);
    return exporter.export(readOnly(this.#getGame()), readOnly(this.#getModule()), options);
  }
  mountPanels(container) {
    const mounted = [];
    for (const panel of this.#panels.values()) {
      const section = document.createElement("section");
      section.className = "extension-panel";
      const heading = document.createElement("h3"); heading.textContent = panel.title;
      section.append(heading); container.append(section);
      try {
        const cleanup = panel.render(section, this.#apiContext());
        if (typeof cleanup === "function") mounted.push(cleanup);
      } catch (error) {
        const message = document.createElement("p"); message.textContent = `Panel failed: ${error.message}`; section.append(message);
      }
      mounted.push(() => section.remove());
    }
    return () => { for (const cleanup of mounted.reverse()) cleanup(); };
  }
  on(eventName, listener) {
    const listeners = this.#listeners.get(eventName) ?? new Set();
    listeners.add(listener); this.#listeners.set(eventName, listeners);
    return () => { listeners.delete(listener); if (listeners.size === 0) this.#listeners.delete(eventName); };
  }
  emit(eventName, payload) {
    for (const listener of [...(this.#listeners.get(eventName) ?? [])]) listener(payload);
  }
  #entities(category) {
    const game = this.#getGame();
    if (!game) return [];
    const value = game[category];
    return Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : [];
  }
  #find(query, { categories = Object.keys(this.#getGame() ?? {}), limit = 200 } = {}) {
    const needle = String(query ?? "").trim().toLocaleLowerCase();
    const max = Math.max(0, Math.min(Number.isSafeInteger(limit) ? limit : 200, 2000));
    if (!needle || max === 0) return [];
    const found = [];
    for (const category of categories) {
      const rows = this.#entities(category);
      rows.forEach((row, index) => {
        if (found.length >= max) return;
        const fields = [row?.id, row?.name, row?.title, row?.party_id, row?.text].map((value) => value?.value ?? value).filter((value) => ["string", "number"].includes(typeof value));
        if (fields.some((value) => String(value).toLocaleLowerCase().includes(needle))) found.push({ category, index, item: readOnly(row) });
      });
      if (found.length >= max) break;
    }
    return found;
  }
  #apiContext() {
    const getEditor = this.#editor;
    return Object.freeze({
      game: Object.freeze({ get: () => readOnly(this.#getGame()), getEntities: (category) => readOnly(this.#entities(category)), find: (query, options) => readOnly(this.#find(query, options)) }),
      module: () => readOnly(this.#getModule()),
      editor: Object.freeze({ apply: (path, value) => {
        if (!getEditor) throw new Error("Editor API is unavailable.");
        return getEditor()?.apply(path, value);
      } }),
    });
  }
}
