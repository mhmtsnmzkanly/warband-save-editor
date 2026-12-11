import { evaluateProfileCompatibility } from "./compatibility.js";
import { nativeProfile } from "./native.js";
import { createProfileRegistry } from "./registry.js";

export const gameProfileRegistry = createProfileRegistry({ evaluateCompatibility: evaluateProfileCompatibility });
gameProfileRegistry.register(nativeProfile);

export { CAPABILITY_STATUSES, normalizeCapabilities } from "./capabilities.js";
export { evaluateProfileCompatibility, fingerprintIds, sha256Hex } from "./compatibility.js";
export { createProfileRegistry, validateProfileDefinition } from "./registry.js";
export { nativeProfile } from "./native.js";
