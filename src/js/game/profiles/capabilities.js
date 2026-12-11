export const CAPABILITY_STATUSES = Object.freeze({
  READABLE: "READABLE",
  CONDITIONALLY_READABLE: "CONDITIONALLY_READABLE",
  EDIT_PIPELINE_VERIFIED: "EDIT_PIPELINE_VERIFIED",
  IN_GAME_VERIFIED: "IN_GAME_VERIFIED",
  UNSUPPORTED: "UNSUPPORTED",
  NEEDS_RESEARCH: "NEEDS_RESEARCH",
});

export function normalizeCapabilities(definitions = []) {
  if (!Array.isArray(definitions)) throw new TypeError("Profile capabilities must be an array");
  const seen = new Set();
  return Object.freeze(definitions.map((definition) => {
    if (!definition || typeof definition.id !== "string" || !definition.id.trim()) throw new TypeError("Capability requires a non-empty id");
    if (seen.has(definition.id)) throw new TypeError(`Duplicate capability id: ${definition.id}`);
    seen.add(definition.id);
    if (!Object.values(CAPABILITY_STATUSES).includes(definition.status)) throw new TypeError(`Invalid capability status for ${definition.id}`);
    if (!Array.isArray(definition.evidence) || !Array.isArray(definition.dependencies)) throw new TypeError(`Capability ${definition.id} requires evidence and dependencies arrays`);
    return Object.freeze({ ...definition, evidence: Object.freeze([...definition.evidence]), dependencies: Object.freeze([...definition.dependencies]) });
  }));
}

export function resolveCapabilities(profile, compatibility) {
  const compatible = compatibility.state !== "MISMATCH" && compatibility.state !== "UNKNOWN";
  return new Map(profile.capabilities.map((capability) => {
    const dependenciesMatch = capability.dependencies.every((dependency) => compatibility.matchedDependencies.includes(dependency));
    const readyStatus = [CAPABILITY_STATUSES.READABLE, CAPABILITY_STATUSES.CONDITIONALLY_READABLE, CAPABILITY_STATUSES.EDIT_PIPELINE_VERIFIED].includes(capability.status);
    const enabled = compatible && dependenciesMatch && readyStatus;
    return [capability.id, Object.freeze({ ...capability, enabled, reason: enabled ? null : !compatible
      ? "The selected save/module is not compatible with this profile."
      : !dependenciesMatch ? "Required identity evidence is unavailable or mismatched."
        : "This capability is not enabled at its current evidence level." })];
  }));
}
