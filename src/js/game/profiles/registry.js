import { resolveCapabilities } from "./capabilities.js";
import { CAPABILITY_STATUSES } from "./capabilities.js";

const PROFILE_ID = /^[a-z0-9][a-z0-9._-]*$/;

function freezeDefinition(value, seen = new WeakSet()) {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) freezeDefinition(value[key], seen);
  return Object.freeze(value);
}

export function validateProfileDefinition(profile) {
  const errors = [];
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return ["Profile must be an object"];
  if (typeof profile.id !== "string" || !PROFILE_ID.test(profile.id)) errors.push("Profile id must be a lowercase stable identifier");
  if (typeof profile.title !== "string" || !profile.title.trim()) errors.push("Profile title is required");
  if (typeof profile.version !== "string" || !profile.version.trim()) errors.push("Profile version is required");
  if (!profile.source || typeof profile.source.version !== "string" || !profile.source.version.trim()) errors.push("Profile source version is required");
  if (!profile.identities || !profile.slots || !profile.enums || !Array.isArray(profile.capabilities)) errors.push("Profile identities, slots, enums, and capabilities are required");
  if (!profile.referenceTables || typeof profile.referenceTables !== "object") errors.push("Profile referenceTables are required");
  if (!profile.compatibility || !Array.isArray(profile.compatibility.gameVersions) || !Array.isArray(profile.compatibility.moduleVersions)
    || !Array.isArray(profile.compatibility.moduleNames) || !Array.isArray(profile.compatibility.metadataNames) || !Array.isArray(profile.compatibility.metadataVersions)) errors.push("Profile compatibility constraints are required");
  if (profile.referenceTables && typeof profile.referenceTables === "object") {
    for (const [table, reference] of Object.entries(profile.referenceTables)) {
      if (!reference || !Number.isSafeInteger(reference.count) || reference.count < 0 || !/^[a-f0-9]{64}$/.test(reference.sha256 ?? "")) errors.push(`Reference table '${table}' requires a non-negative count and SHA-256 fingerprint`);
    }
  }
  if (Array.isArray(profile.capabilities)) {
    const ids = new Set();
    for (const capability of profile.capabilities) {
      if (!capability || typeof capability.id !== "string" || !capability.id.trim()) errors.push("Every capability needs an id");
      else if (ids.has(capability.id)) errors.push(`Duplicate capability id: ${capability.id}`);
      else ids.add(capability.id);
      if (capability && (!Array.isArray(capability.evidence) || !Array.isArray(capability.dependencies))) errors.push(`Capability ${capability?.id ?? "?"} needs evidence and dependencies arrays`);
      if (capability && !Object.values(CAPABILITY_STATUSES).includes(capability.status)) errors.push(`Capability ${capability.id ?? "?"} has an invalid status`);
      if (capability && (!Array.isArray(capability.evidence) || capability.evidence.some((entry) => typeof entry !== "string"))) errors.push(`Capability ${capability.id ?? "?"} has invalid evidence labels`);
    }
  }
  return errors;
}

export function createProfileRegistry({ evaluateCompatibility } = {}) {
  const profiles = new Map();
  return Object.freeze({
    register(profile) {
      const errors = validateProfileDefinition(profile);
      if (errors.length) throw new TypeError(`Invalid profile: ${errors.join("; ")}`);
      if (profiles.has(profile.id)) throw new Error(`Profile already registered: ${profile.id}`);
      const immutable = freezeDefinition(profile);
      profiles.set(immutable.id, immutable);
      return immutable;
    },
    get(id) { return profiles.get(id) ?? null; },
    list() { return Object.freeze([...profiles.values()]); },
    validate(profile) { return Object.freeze(validateProfileDefinition(profile)); },
    evaluate({ profileId, game = null, module = null, metadata = module?.metadata ?? null } = {}) {
      const profile = profiles.get(profileId);
      if (!profile) {
        const compatibility = Object.freeze({ profileId, state: "UNKNOWN", summary: "No built-in profile is registered for this ID.", matched: Object.freeze([]), mismatched: Object.freeze([]), warnings: Object.freeze([`Unknown game profile '${profileId ?? ""}'.`]), matchedDependencies: Object.freeze([]) });
        return Object.freeze({ profile: null, compatibility, capabilities: new Map() });
      }
      if (typeof evaluateCompatibility !== "function") throw new Error("Profile registry requires a compatibility evaluator");
      const compatibility = evaluateCompatibility(profile, { game, module, metadata });
      return Object.freeze({ profile, compatibility, capabilities: resolveCapabilities(profile, compatibility) });
    },
  });
}
