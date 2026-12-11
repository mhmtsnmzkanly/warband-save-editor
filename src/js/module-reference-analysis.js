const EXAMPLE_LIMIT = 8;

const OPCODE_REFERENCE_TARGETS = Object.freeze({
  item: { file: "item_kinds1.txt", rows: (module) => module?.["item_kinds1.txt"], roleAliases: ["item_kind_id"] },
  troop: { file: "troops.txt", rows: (module) => module?.["troops.txt"], roleAliases: ["troop_id_hero"] },
  faction: { file: "factions.txt", rows: (module) => module?.["factions.txt"] },
  quest: { file: "quests.txt", rows: (module) => module?.["quests.txt"] },
  party_template: { file: "party_templates.txt", rows: (module) => module?.["party_templates.txt"] },
  party: { file: "parties.txt", rows: (module) => module?.["parties.txt"], roleAliases: ["joiner_party_id", "host_party_id"] },
  scene: { file: "scenes.txt", rows: (module) => module?.["scenes.txt"] },
  mission_template: { file: "mission_templates.txt", rows: (module) => module?.["mission_templates.txt"] },
  menu: { file: "menus.txt", rows: (module) => module?.["menus.txt"] },
  script: { file: "scripts.txt", rows: (module) => module?.["scripts.txt"] },
  particle_system: { file: "particle_systems.txt", rows: (module) => module?.["particle_systems.txt"], roleAliases: ["par_sys_id"] },
  scene_prop: { file: "scene_props.txt", rows: (module) => module?.["scene_props.txt"], roleAliases: ["old_scene_prop_id", "new_scene_prop_id"] },
  sound: { file: "sounds.txt", rows: (module) => module?.["sounds.txt"]?.sounds },
  map_icon: { file: "map_icons.txt", rows: (module) => module?.["map_icons.txt"] },
  skill: { file: "skills.txt", rows: (module) => module?.["skills.txt"] },
  mesh: { file: "meshes.txt", rows: (module) => module?.["meshes.txt"] },
  presentation: { file: "presentations.txt", rows: (module) => module?.["presentations.txt"] },
  quick_string: { file: "quick_strings.txt", rows: (module) => module?.["quick_strings.txt"], roleAliases: ["string_id"] },
  track: { file: "music.txt", rows: (module) => module?.["music.txt"] },
  tableau: { file: "tableau_materials.txt", rows: (module) => module?.["tableau_materials.txt"], roleNamespace: "tableau_material" },
  animation: { file: "actions.txt", rows: (module) => module?.["actions.txt"], roleAliases: ["anim_id"] },
  string: { file: "strings.txt", rows: (module) => module?.["strings.txt"] },
});

function opcodeReferenceRole(operand, namespace) {
  const target = OPCODE_REFERENCE_TARGETS[namespace];
  if (!target || operand.kind !== "tagged") return null;
  const role = String(operand.role ?? "").replace(/[<>]/g, "").trim().toLowerCase();
  const roleNamespace = target.roleNamespace ?? namespace;
  return role === `${roleNamespace}_id`
    || role === `destination ${roleNamespace}_id`
    || new RegExp(`^${roleNamespace}_id_[0-9]+$`).test(role)
    || (target.roleAliases ?? []).includes(role)
    ? role
    : null;
}

function roleTargetNamespace(role) {
  for (const [namespace, target] of Object.entries(OPCODE_REFERENCE_TARGETS)) {
    const probe = { kind: "tagged", role };
    if (opcodeReferenceRole(probe, namespace)) return namespace;
  }
  return null;
}

function addReference(relation, reference) {
  relation.observed += 1;
  const resolved = reference.status === "resolved-index-candidate";
  if (resolved) relation.resolvedCandidates += 1;
  else relation.unresolvedCandidates += 1;
  const samples = resolved ? relation.resolvedExamples : relation.unresolvedExamples;
  if (samples.length < EXAMPLE_LIMIT) samples.push(reference);
}

function relation(id, sourceTable, targetTable) {
  return { id, sourceTable, targetTable, observed: 0, resolvedCandidates: 0, unresolvedCandidates: 0, resolvedExamples: [], unresolvedExamples: [] };
}

/** Report bounded positional-reference evidence from parsed static module tables. */
export function analyzeModuleReferences(module) {
  const factions = module?.["factions.txt"] ?? [];
  const troops = module?.["troops.txt"] ?? [];
  const items = module?.["item_kinds1.txt"] ?? [];
  const templates = module?.["party_templates.txt"] ?? [];
  const troopFaction = relation("troop.staticFactionIndex", "troops.txt", "factions.txt");
  const itemMerchandiseFaction = relation("item.merchandiseFactions", "item_kinds1.txt", "factions.txt");
  const templateTroop = relation("partyTemplate.memberTroopIndex", "party_templates.txt", "troops.txt");
  templateTroop.basis = "Warband Module System 1.171 module_party_templates.py defines each non-empty stack tuple as troop ID, minimum, maximum and optional member flags; compiled indices remain positional candidates.";

  const opcodeRelations = new Map();
  const roleConflictExamples = [];
  let roleConflictCount = 0;
  for (const operation of module?.operationIR ?? []) {
    for (let operandIndex = 0; operandIndex < (operation.operands?.length ?? 0); operandIndex += 1) {
      const operand = operation.operands[operandIndex];
      const targetDefinition = OPCODE_REFERENCE_TARGETS[operand.namespace];
      const role = opcodeReferenceRole(operand, operand.namespace);
      if (!role) {
        const expectedNamespace = operand.kind === "tagged" ? roleTargetNamespace(operand.role) : null;
        if (!targetDefinition || !expectedNamespace || expectedNamespace === operand.namespace) continue;
        roleConflictCount += 1;
        if (roleConflictExamples.length < EXAMPLE_LIMIT) roleConflictExamples.push({
          opcode: operation.opcode?.name ?? null,
          role: String(operand.role ?? "").replace(/[<>]/g, "").trim(),
          taggedNamespace: operand.namespace,
          expectedNamespace,
          expectedTable: OPCODE_REFERENCE_TARGETS[expectedNamespace].file,
          source: {
            table: operation.file ?? operation.source?.file ?? null,
            identity: operation.identity ?? null,
            operationIndex: operation.index,
            line: operation.source?.line ?? null,
            operandIndex,
            tokenSpan: operation.operandSources?.[operandIndex] ?? null,
          },
          rawToken: operation.rawOperands?.[operandIndex] ?? operand.raw ?? null,
        });
        continue;
      }
      const targetRows = targetDefinition.rows(module);
      const id = `opcode.${operand.namespace}.typedId`;
      let candidate = opcodeRelations.get(id);
      if (!candidate) {
        candidate = {
          ...relation(id, "operationIR", targetDefinition.file),
          basis: "Opcode registry operand role explicitly names an entity ID; numeric index resolution is structural evidence only.",
          notCheckedMissingTable: 0,
          roles: {},
        };
        opcodeRelations.set(id, candidate);
      }
      candidate.roles[role] = (candidate.roles[role] ?? 0) + 1;
      const rawIndex = Number(operand.value);
      const targetIndex = Number.isSafeInteger(rawIndex) ? rawIndex : null;
      const target = targetRows && targetIndex !== null && targetIndex >= 0 ? targetRows[targetIndex] : null;
      const example = {
        role,
        opcode: operation.opcode?.name ?? null,
        source: {
          table: operation.file ?? operation.source?.file ?? null,
          identity: operation.identity ?? null,
          operationIndex: operation.index,
          line: operation.source?.line ?? null,
          operandIndex,
          tokenSpan: operation.operandSources?.[operandIndex] ?? null,
        },
        rawToken: operation.rawOperands?.[operandIndex] ?? operand.raw ?? null,
        target: {
          table: targetDefinition.file,
          index: targetIndex,
          id: target?.id ?? null,
          name: target?.name ?? target?.text ?? null,
        },
      };
      if (!targetRows) {
        candidate.notCheckedMissingTable += 1;
        if (candidate.missingTableExamples === undefined) candidate.missingTableExamples = [];
        if (candidate.missingTableExamples.length < EXAMPLE_LIMIT) candidate.missingTableExamples.push(example);
      } else {
        addReference(candidate, {
          status: target ? "resolved-index-candidate" : "unresolved-index",
          ...example,
        });
      }
    }
  }

  for (const troop of troops) {
    const targetIndex = troop.staticFactionIndex;
    if (!Number.isInteger(targetIndex)) continue;
    const target = targetIndex >= 0 ? factions[targetIndex] : null;
    addReference(troopFaction, {
      status: target ? "resolved-index-candidate" : "unresolved-index",
      source: { table: "troops.txt", index: troop.index, id: troop.id, ...troop.source, tokenSpan: troop.rawHeaderTokenSpans?.[7] ?? null },
      target: { table: "factions.txt", index: targetIndex, id: target?.id ?? null, name: target?.name ?? null },
    });
  }

  for (const item of items) {
    for (let referenceIndex = 0; referenceIndex < (item.merchandiseFactions?.length ?? 0); referenceIndex += 1) {
      const targetIndex = item.merchandiseFactions[referenceIndex];
      const target = Number.isInteger(targetIndex) && targetIndex >= 0 ? factions[targetIndex] : null;
      const sourceLine = item.merchandiseFactionsSource?.line ?? null;
      addReference(itemMerchandiseFaction, {
        status: target ? "resolved-index-candidate" : "unresolved-index",
        source: {
          table: "item_kinds1.txt", index: item.index, id: item.id,
          file: item.merchandiseFactionsSource?.file ?? "item_kinds1.txt", line: sourceLine,
          tokenSpan: item.merchandiseFactionTokenSpans?.[referenceIndex] ?? null,
        },
        target: { table: "factions.txt", index: targetIndex, id: target?.id ?? null, name: target?.name ?? null },
      });
    }
  }

  for (const template of templates) {
    for (const member of template.members ?? []) {
      const rawIndex = member.rawFields?.[0];
      if (rawIndex === undefined || rawIndex === "-1") continue;
      const targetIndex = Number(rawIndex);
      const target = Number.isSafeInteger(targetIndex) && targetIndex >= 0 ? troops[targetIndex] : null;
      addReference(templateTroop, {
        status: target ? "resolved-index-candidate" : "unresolved-index",
        source: {
          table: "party_templates.txt", index: template.index, id: template.id,
          memberIndex: member.index, ...template.source,
          tokenSpan: member.tokenSpans?.[0] ?? null,
        },
        target: { table: "troops.txt", index: Number.isSafeInteger(targetIndex) ? targetIndex : null, id: target?.id ?? null, name: target?.name ?? null },
      });
    }
  }

  return {
    formatVersion: 1,
    evidenceLevel: "positional-index-candidate",
    limitations: ["Index alignment is reported as a candidate and does not establish gameplay meaning, profile identity, or write capability."],
    roleConflicts: { observed: roleConflictCount, omittedExamples: Math.max(0, roleConflictCount - roleConflictExamples.length), examples: roleConflictExamples },
    relations: [troopFaction, itemMerchandiseFaction, templateTroop, ...opcodeRelations.values()],
  };
}
