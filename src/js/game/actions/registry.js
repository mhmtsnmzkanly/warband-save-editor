const ACTION_ID = /^[a-z][A-Za-z0-9]*(?:[.-][A-Za-z0-9]+)+$/;

export function createGameActionRegistry() {
  const actions = new Map();
  return Object.freeze({
    register(action) {
      if (!action || typeof action !== "object" || !ACTION_ID.test(action.id ?? "") || !action.id.includes(".")) throw new TypeError("Game action requires a stable namespaced ID.");
      for (const key of ["title", "description"]) if (typeof action[key] !== "string" || !action[key].trim()) throw new TypeError(`Game action '${action.id}' requires ${key}.`);
      if (!Array.isArray(action.parameters) || !Array.isArray(action.capabilities) || !Array.isArray(action.profileRequirements) || !Array.isArray(action.limitations) || typeof action.plan !== "function") throw new TypeError(`Game action '${action.id}' has an invalid definition.`);
      if (actions.has(action.id)) throw new Error(`Game action already registered: ${action.id}`);
      const validation = Object.freeze({ ...(action.validation ?? {}), parameters: Object.freeze([...(action.validation?.parameters ?? action.parameters)]) });
      const immutable = Object.freeze({ ...action, validation, parameters: Object.freeze(action.parameters.map((p) => Object.freeze({ ...p }))), capabilities: Object.freeze([...action.capabilities]), profileRequirements: Object.freeze([...action.profileRequirements]), limitations: Object.freeze([...action.limitations]) });
      actions.set(immutable.id, immutable); return immutable;
    },
    get(id) { return actions.get(id) ?? null; },
    list() { return Object.freeze([...actions.values()]); },
  });
}
