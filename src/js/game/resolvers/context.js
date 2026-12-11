const MUTATING_ARRAY_METHODS = new Set(["copyWithin", "fill", "pop", "push", "reverse", "shift", "sort", "splice", "unshift"]);

function readOnly(value, cache) {
  if (!value || typeof value !== "object") return value;
  if (value instanceof Uint8Array) return value.slice();
  if (value instanceof ArrayBuffer) return value.slice(0);
  if (cache.has(value)) return cache.get(value);
  const target = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
  if (Array.isArray(value)) target.length = value.length;
  const proxy = new Proxy(target, {
    get(_target, key) {
      if (Array.isArray(value) && MUTATING_ARRAY_METHODS.has(key)) return () => { throw new TypeError("Resolver data is read-only."); };
      return readOnly(Reflect.get(value, key, proxy), cache);
    },
    has(_target, key) { return key in value; },
    ownKeys() { return Reflect.ownKeys(value); },
    getOwnPropertyDescriptor(_target, key) {
      const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
      if (!descriptor) return undefined;
      if (Array.isArray(value) && key === "length") return { value: value.length, writable: true, enumerable: false, configurable: false };
      return { value: readOnly(Reflect.get(value, key, proxy), cache), writable: false, enumerable: descriptor.enumerable, configurable: true };
    },
    getPrototypeOf() { return Object.getPrototypeOf(value); },
    set() { throw new TypeError("Resolver data is read-only."); },
    deleteProperty() { throw new TypeError("Resolver data is read-only."); },
    defineProperty() { throw new TypeError("Resolver data is read-only."); },
    setPrototypeOf() { throw new TypeError("Resolver data is read-only."); },
  });
  cache.set(value, proxy);
  return proxy;
}

function readOnlyEvaluation(evaluation) {
  if (!evaluation) return null;
  const capabilities = evaluation.capabilities;
  const capabilityView = capabilities instanceof Map ? Object.freeze({
    get: (id) => capabilities.get(id),
    has: (id) => capabilities.has(id),
    entries: () => capabilities.entries(),
    keys: () => capabilities.keys(),
    values: () => capabilities.values(),
    forEach: (callback, thisArg) => capabilities.forEach((value, key) => callback.call(thisArg, value, key, capabilityView)),
    get size() { return capabilities.size; },
    [Symbol.iterator]: () => capabilities[Symbol.iterator](),
  }) : capabilities;
  return Object.freeze({ ...evaluation, capabilities: capabilityView });
}

function snapshotFor(context) {
  if (!context.active) return null;
  return Object.freeze({
    game: readOnly(context.game, context.proxyCache),
    module: readOnly(context.module, context.proxyCache),
    dictionary: readOnly(context.dictionary, context.proxyCache),
    metadata: readOnly(context.metadata, context.proxyCache),
    profileEvaluation: readOnlyEvaluation(context.profileEvaluation),
  });
}

export function createResolverContext({ game, module, metadata = module?.metadata ?? null, profileEvaluation = null } = {}) {
  if (!game || typeof game !== "object") throw new TypeError("Resolver context requires a parsed game model");
  if (!module || typeof module !== "object") throw new TypeError("Resolver context requires compiled module data");
  const state = { game, module, metadata, dictionary: module.dictionary ?? null, profileEvaluation, active: true, proxyCache: new WeakMap() };
  const context = {
    get active() { return state.active; },
    get snapshot() { return snapshotFor(state); },
    matchesGame(candidate) { return state.active && state.game === candidate; },
    invalidate() { state.active = false; },
  };
  return Object.freeze(context);
}

// Owns only references to the canonical game/module objects. Replacing a save
// invalidates old resolver instances instead of leaving them bound to old data.
export function createResolverContextManager() {
  let current = null;
  return Object.freeze({
    activate(input) {
      current?.invalidate();
      current = createResolverContext(input);
      return current;
    },
    get current() { return current; },
    clear() { current?.invalidate(); current = null; },
  });
}
