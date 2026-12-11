const SLOT_NAMESPACES = new Set(["troop", "party", "faction", "item", "quest", "scene", "party_template", "agent", "player", "team", "scene_prop"]);
const SAMPLE_LIMIT = 8;
const ASSIGN_TRACE_LIMIT = 8;
const SOURCE_VERIFIED_DESTINATION_CLOBBERS = new Map([
  ["store_agent_hit_points", { destinationIndex: 0, expectedOperands: [2, 3], sourceLine: 783 }],
  ["store_random_in_range", { destinationIndex: 0, expectedOperands: [3], sourceLine: 1197 }],
  ["store_random_party_of_template", { destinationIndex: 0, expectedOperands: [2], sourceLine: 1294 }],
  ["create_listbox_overlay", { destinationIndex: 0, expectedOperands: [1], sourceLine: 402 }],
  ["party_prisoner_stack_get_troop_id", { destinationIndex: 0, expectedOperands: [3], sourceLine: 702 }],
  ["party_prisoner_stack_get_size", { destinationIndex: 0, expectedOperands: [3], sourceLine: 703 }],
  ["agent_get_time_elapsed_since_removed", { destinationIndex: 0, expectedOperands: [2], sourceLine: 832 }],
  ["prop_instance_get_scene_prop_kind", { destinationIndex: 0, expectedOperands: [2], sourceLine: 939 }],
  ["store_num_regular_prisoners", { destinationIndex: 0, expectedOperands: [2], sourceLine: 1212 }],
]);
const SOURCE_VERIFIED_ARITHMETIC_TRANSFERS = new Map([
  ["val_lshift", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1136 }],
  ["val_rshift", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1137 }],
  ["val_add", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1140 }],
  ["val_sub", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1142 }],
  ["val_mul", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1144 }],
  ["val_div", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1146 }],
  ["val_mod", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1147 }],
  ["val_min", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1149 }],
  ["val_max", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1151 }],
  ["val_clamp", { destinationIndex: 0, readIndices: [0, 1, 2], expectedOperands: 3, sourceLine: 1153 }],
  ["val_abs", { destinationIndex: 0, readIndices: [0], expectedOperands: 1, sourceLine: 1155 }],
  ["val_or", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1157 }],
  ["val_and", { destinationIndex: 0, readIndices: [0, 1], expectedOperands: 2, sourceLine: 1159 }],
  ["store_or", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1161 }],
  ["store_and", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1163 }],
  ["store_mod", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1166 }],
  ["store_add", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1169 }],
  ["store_sub", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1171 }],
  ["store_mul", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1172 }],
  ["store_div", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1174 }],
  ["store_sqrt", { destinationIndex: 0, readIndices: [1], expectedOperands: 2, sourceLine: 1181 }],
  ["store_pow", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1182 }],
  ["store_sin", { destinationIndex: 0, readIndices: [1], expectedOperands: 2, sourceLine: 1184 }],
  ["store_cos", { destinationIndex: 0, readIndices: [1], expectedOperands: 2, sourceLine: 1185 }],
  ["store_tan", { destinationIndex: 0, readIndices: [1], expectedOperands: 2, sourceLine: 1186 }],
  ["convert_to_fixed_point", { destinationIndex: 0, readIndices: [0], expectedOperands: 1, sourceLine: 1188 }],
  ["convert_from_fixed_point", { destinationIndex: 0, readIndices: [0], expectedOperands: 1, sourceLine: 1189 }],
  ["store_asin", { destinationIndex: 0, readIndices: [1], expectedOperands: 2, sourceLine: 1199 }],
  ["store_acos", { destinationIndex: 0, readIndices: [1], expectedOperands: 2, sourceLine: 1200 }],
  ["store_atan", { destinationIndex: 0, readIndices: [1], expectedOperands: 2, sourceLine: 1201 }],
  ["store_atan2", { destinationIndex: 0, readIndices: [1, 2], expectedOperands: 3, sourceLine: 1202 }],
]);

function addFileCount(counts, file) {
  const key = typeof file === "string" && file ? file : "unknown";
  counts[key] = (counts[key] ?? 0) + 1;
}
function sortedCounts(counts) {
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function comparisonSourceExample(operation, valueIndex) {
  const source = operation.source ?? {};
  return {
    file: operation.file ?? source.file ?? "unknown",
    identity: operation.identity ?? null,
    index: operation.index ?? null,
    line: source.line ?? null,
    opcode: operation.opcode?.name ?? null,
    tokenSpan: operation.operandSources?.[valueIndex] ?? null,
  };
}

function classifyOperand(operand) {
  if (!operand) return { kind: "missing", raw: null };
  if (["register", "global", "local"].includes(operand.kind)) return { kind: "dynamic-expression", raw: operand.raw, namespace: operand.namespace };
  if (operand.kind === "tagged") return { kind: "tagged-reference-candidate", raw: operand.raw, namespace: operand.namespace, value: operand.value };
  if (operand.kind === "literal") {
    let numeric = null;
    try { numeric = BigInt(operand.raw); } catch { /* retained as opaque literal */ }
    return { kind: "numeric-literal", raw: operand.raw, numeric: numeric?.toString() ?? null, sentinelCandidate: numeric === -1n };
  }
  return { kind: "unknown", raw: operand.raw, namespace: operand.namespace ?? null };
}

function targetScope(operand, entityNamespace) {
  const target = classifyOperand(operand);
  if (target.kind === "tagged-reference-candidate") return { kind: "tagged-entity-candidate", namespace: entityNamespace, raw: target.raw, index: target.value, expression: `${target.namespace}:${target.value}` };
  if (target.kind === "numeric-literal") return { kind: "constant-entity-index", namespace: entityNamespace, raw: target.raw, expression: target.raw };
  return { kind: "dynamic-entity-expression", namespace: entityNamespace, raw: target.raw, expression: target.raw };
}

function valueCandidates(value, access) {
  if (!value) return [];
  if (value.kind === "tagged-reference-candidate") return ["reference-or-object-index"];
  if (value.kind === "dynamic-expression") return ["computed-or-variable-value"];
  if (value.kind !== "numeric-literal") return ["unclassified"];
  return access === "compare"
    ? ["literal", "enum", "flag", "reference", "threshold", "sentinel"]
    : ["literal", "enum", "flag", "reference", "bitfield", "fixed-point-or-float", "sentinel"];
}

function operationShape(name) {
  for (const namespace of [...SLOT_NAMESPACES].sort((a, b) => b.length - a.length)) {
    if (name === `${namespace}_set_slot`) return { namespace, access: "write", entityIndex: 0, slotIndex: 1, valueIndex: 2, expectedOperands: 3 };
    if (name === `${namespace}_get_slot`) return { namespace, access: "read", entityIndex: 1, slotIndex: 2, destinationIndex: 0, expectedOperands: 3 };
    if (name === `${namespace}_slot_eq` || name === `${namespace}_slot_ge`) return { namespace, access: "compare", entityIndex: 0, slotIndex: 1, valueIndex: 2, expectedOperands: 3 };
  }
  return null;
}

function isStorageOperand(operand) {
  return ["register", "global", "local"].includes(operand?.kind);
}

/** Collect slot-use evidence only; this analysis never assigns meanings or write permission. */
export function analyzeModuleSlots(operationIR = []) {
  const groups = new Map();
  const dynamicGroups = new Map();
  const flowGroups = new Map();
  const reachingSlotReads = new Map();
  const sourceVerifiedDestinationClobberCounts = new Map();
  let dynamicSlotUseCount = 0;
  let flowBoundaryCount = 0;
  const diagnostics = [];
  let recognizedOperations = 0;

  for (const operation of operationIR) {
    const shape = operationShape(operation.opcode?.name);
    const blockKey = operation.identity ?? `${operation.file ?? ""}:${operation.source?.line ?? ""}`;
    const reaching = reachingSlotReads.get(blockKey) ?? new Map();
    if (operation.flowHint) {
      // The IR marks branch/loop boundaries and script calls. We do not model
      // their paths or side effects, so never carry a slot read across them.
      reaching.clear();
      flowBoundaryCount += 1;
    }
    if (!shape) {
      const arithmetic = SOURCE_VERIFIED_ARITHMETIC_TRANSFERS.get(operation.opcode?.name);
      if (arithmetic && operation.opcode?.known === true) {
        const operands = operation.operands ?? [];
        if (operands.length !== arithmetic.expectedOperands) {
          diagnostics.push({ kind: "unsupported-arithmetic-transfer-arity", operation: operation.opcode.name, source: operation.source, expectedOperands: arithmetic.expectedOperands, actualOperands: operands.length });
          reaching.clear();
        } else {
          const destination = operands[arithmetic.destinationIndex];
          const trackedInputs = [...new Set(arithmetic.readIndices.map((index) => operands[index]).filter(isStorageOperand).map(({ raw }) => raw))]
            .map((raw) => ({ raw, value: reaching.get(raw) })).filter(({ value }) => value);
          if (isStorageOperand(destination)) {
            reaching.delete(destination.raw);
            if (trackedInputs.length === 1) {
              const input = trackedInputs[0];
              const transferCount = input.value.transferCount + 1;
              const transfer = {
                kind: "arithmetic", file: operation.file ?? operation.source?.file ?? "unknown",
                identity: operation.identity ?? null, index: operation.index ?? null,
                source: operation.source ?? null, opcode: operation.opcode.name,
                signatureSource: { moduleSystem: "Warband 1.171", file: "header_operations.py", line: arithmetic.sourceLine },
                destinationRaw: destination.raw,
                destinationTokenSpan: operation.operandSources?.[arithmetic.destinationIndex] ?? null,
                operandRaws: operands.map(({ raw }) => raw),
                operandTokenSpans: operation.operandSources ?? [],
              };
              const transfers = [...input.value.transfers, transfer].slice(-ASSIGN_TRACE_LIMIT);
              reaching.set(destination.raw, {
                ...input.value, transfers, transferCount,
                omittedTransferCount: transferCount - transfers.length,
              });
            } else if (trackedInputs.length > 1) {
              diagnostics.push({ kind: "multiple-tracked-arithmetic-inputs", operation: operation.opcode.name, source: operation.source, inputCount: trackedInputs.length });
            }
          }
        }
        reachingSlotReads.set(blockKey, reaching);
        continue;
      }
      // Warband 1.171 header_operations.py declares assign as
      // (assign, <destination>, <value>). Follow only this exact copy form;
      // arithmetic and other unmodeled operations still invalidate evidence.
      if (operation.opcode?.name === "assign" && operation.opcode.known === true) {
        const [destination, source] = operation.operands ?? [];
        if ((operation.operands?.length ?? 0) !== 2) {
          diagnostics.push({ kind: "unsupported-assign-arity", source: operation.source, actualOperands: operation.operands?.length ?? 0 });
          reaching.clear();
        } else if (isStorageOperand(destination)) {
          const reachingSource = isStorageOperand(source) ? reaching.get(source.raw) : null;
          reaching.delete(destination.raw);
          if (reachingSource) {
            const transfer = {
              file: operation.file ?? operation.source?.file ?? "unknown",
              identity: operation.identity ?? null,
              index: operation.index ?? null,
              source: operation.source ?? null,
              opcode: operation.opcode.name,
              destinationRaw: destination.raw,
              destinationTokenSpan: operation.operandSources?.[0] ?? null,
              valueRaw: source.raw,
              valueTokenSpan: operation.operandSources?.[1] ?? null,
            };
            const transferCount = reachingSource.transferCount + 1;
            const transfers = [...reachingSource.transfers, transfer].slice(-ASSIGN_TRACE_LIMIT);
            reaching.set(destination.raw, {
              ...reachingSource,
              transfers,
              transferCount,
              omittedTransferCount: transferCount - transfers.length,
            });
          }
        }
        reachingSlotReads.set(blockKey, reaching);
        continue;
      }
      const verifiedClobber = SOURCE_VERIFIED_DESTINATION_CLOBBERS.get(operation.opcode?.name);
      if (verifiedClobber && operation.opcode?.known === true) {
        const operands = operation.operands ?? [];
        if (!verifiedClobber.expectedOperands.includes(operands.length)) {
          diagnostics.push({ kind: "unsupported-destination-clobber-arity", operation: operation.opcode.name, source: operation.source, expectedOperands: verifiedClobber.expectedOperands, actualOperands: operands.length });
          reaching.clear();
        } else {
          const destination = operands[verifiedClobber.destinationIndex];
          sourceVerifiedDestinationClobberCounts.set(operation.opcode.name, (sourceVerifiedDestinationClobberCounts.get(operation.opcode.name) ?? 0) + 1);
          if (isStorageOperand(destination)) reaching.delete(destination.raw);
          else reaching.clear();
        }
        reachingSlotReads.set(blockKey, reaching);
        continue;
      }
      if (!operation.opcode?.known || (operation.operands.length && (operation.arityMatches !== true || operation.operands.some((operand) => !operand.role)))) reaching.clear();
      else for (const operand of operation.operands) if (operand.role?.includes("destination")) reaching.delete(operand.raw);
      reachingSlotReads.set(blockKey, reaching);
      continue;
    }
    recognizedOperations += 1;
    if (operation.operands.length < shape.expectedOperands) {
      diagnostics.push({ kind: "truncated-slot-operation", operation: operation.opcode.name, source: operation.source, actualOperands: operation.operands.length });
      continue;
    }
    const slot = classifyOperand(operation.operands[shape.slotIndex]);
    const scope = targetScope(operation.operands[shape.entityIndex], shape.namespace);
    const evidence = {
      file: operation.file,
      identity: operation.identity,
      index: operation.index,
      source: operation.source,
      tokenSources: operation.operandSources ? {
        entity: operation.operandSources[shape.entityIndex] ?? null,
        slot: operation.operandSources[shape.slotIndex] ?? null,
        value: shape.valueIndex === undefined ? null : operation.operandSources[shape.valueIndex] ?? null,
        destination: shape.destinationIndex === undefined ? null : operation.operandSources[shape.destinationIndex] ?? null,
      } : null,
      opcode: operation.opcode.name,
      access: shape.access,
      slotRaw: slot.raw,
      scope,
      value: shape.valueIndex === undefined ? null : classifyOperand(operation.operands[shape.valueIndex]),
      destination: shape.destinationIndex === undefined ? null : classifyOperand(operation.operands[shape.destinationIndex]),
    };
    evidence.valueCandidates = valueCandidates(evidence.value, shape.access);

    const valueOperand = shape.valueIndex === undefined ? null : operation.operands[shape.valueIndex];
    if (operation.arityMatches === true && valueOperand && reaching.has(valueOperand.raw)) {
      const from = reaching.get(valueOperand.raw);
      const to = slot.kind === "numeric-literal" && BigInt(slot.numeric) >= 0n
        ? `${shape.namespace}|${scope.kind}|${scope.expression}|${slot.numeric}` : `dynamic:${shape.namespace}:${slot.raw}`;
      const key = `${from.slot}=>${to}`;
      let flow = flowGroups.get(key);
      if (!flow) { flow = { from: from.slot, to, count: 0, sourceFileCounts: {}, sinkFileCounts: {}, examples: [] }; flowGroups.set(key, flow); }
      flow.count += 1;
      addFileCount(flow.sourceFileCounts, from.evidence.file);
      addFileCount(flow.sinkFileCounts, evidence.file);
      if (flow.examples.length < SAMPLE_LIMIT) flow.examples.push({
        source: from.evidence,
        transfers: from.transfers,
        transferCount: from.transferCount,
        omittedTransferCount: from.omittedTransferCount,
        sink: evidence,
      });
    }

    for (const operand of operation.operands) {
      if (operand.role?.includes("destination")) reaching.delete(operand.raw);
    }
    if (operation.arityMatches === true && shape.access === "read" && shape.destinationIndex !== undefined && slot.kind === "numeric-literal" && BigInt(slot.numeric) >= 0n) {
      const destination = operation.operands[shape.destinationIndex];
      if (["register", "global", "local"].includes(destination.kind)) {
        reaching.set(destination.raw, { slot: `${shape.namespace}|${scope.kind}|${scope.expression}|${slot.numeric}`, evidence, transfers: [], transferCount: 0, omittedTransferCount: 0 });
      }
    }
    reachingSlotReads.set(blockKey, reaching);

    if (slot.kind !== "numeric-literal" || BigInt(slot.numeric) < 0n || BigInt(slot.numeric) > BigInt(Number.MAX_SAFE_INTEGER)) {
      dynamicSlotUseCount += 1;
      const dynamicKey = `${shape.namespace}|${slot.kind}|${slot.raw}`;
      let dynamicGroup = dynamicGroups.get(dynamicKey);
      if (!dynamicGroup) {
        dynamicGroup = { namespace: shape.namespace, slot, count: 0, sourceFileCounts: {}, examples: [] };
        dynamicGroups.set(dynamicKey, dynamicGroup);
      }
      dynamicGroup.count += 1;
      addFileCount(dynamicGroup.sourceFileCounts, operation.file);
      if (dynamicGroup.examples.length < SAMPLE_LIMIT) dynamicGroup.examples.push(evidence);
      continue;
    }
    const slotIndex = Number(BigInt(slot.numeric));
    const key = `${shape.namespace}|${scope.kind}|${scope.expression}|${slotIndex}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, namespace: shape.namespace, scope, slotIndex, count: 0, accessCounts: { read: 0, write: 0, compare: 0 }, valueKinds: {}, valueKindSourceFileCounts: {}, valueCandidates: [], comparisonLiterals: {}, comparisonLiteralOverflow: 0, sentinelCandidates: 0, sourceFileCounts: {}, examples: [] };
      groups.set(key, group);
    }
    group.count += 1;
    addFileCount(group.sourceFileCounts, operation.file);
    group.accessCounts[shape.access] += 1;
    if (evidence.value) {
      group.valueKinds[evidence.value.kind] = (group.valueKinds[evidence.value.kind] ?? 0) + 1;
      group.valueKindSourceFileCounts[evidence.value.kind] ??= {};
      addFileCount(group.valueKindSourceFileCounts[evidence.value.kind], operation.file);
      group.valueCandidates = [...new Set([...group.valueCandidates, ...evidence.valueCandidates])].sort();
      if (evidence.value.sentinelCandidate) group.sentinelCandidates += 1;
      if (shape.access === "compare" && evidence.value.kind === "numeric-literal") {
        const comparison = group.comparisonLiterals[evidence.value.raw];
        if (comparison) {
          comparison.count += 1;
          addFileCount(comparison.sourceFileCounts, operation.file);
          const sourceFile = operation.file || "unknown";
          if (!comparison.sourceExampleFiles.has(sourceFile)) {
            comparison.sourceExampleFiles.add(sourceFile);
            if (comparison.sourceExamples.length < SAMPLE_LIMIT) comparison.sourceExamples.push(comparisonSourceExample(operation, shape.valueIndex));
          }
        }
        else if (Object.keys(group.comparisonLiterals).length < 32) {
          const sourceFile = operation.file || "unknown";
          group.comparisonLiterals[evidence.value.raw] = {
            raw: evidence.value.raw, count: 1, candidateKind: "enum-flag-threshold-or-sentinel",
            sourceFileCounts: { [sourceFile]: 1 }, sourceExampleFiles: new Set([sourceFile]),
            sourceExamples: [comparisonSourceExample(operation, shape.valueIndex)],
          };
        }
        else group.comparisonLiteralOverflow += 1;
      }
    }
    if (group.examples.length < SAMPLE_LIMIT) group.examples.push(evidence);
  }

  const slots = [...groups.values()].sort((a, b) => a.namespace.localeCompare(b.namespace) || a.scope.expression.localeCompare(b.scope.expression) || a.slotIndex - b.slotIndex)
    .map((group) => ({ ...group, sourceFileCounts: sortedCounts(group.sourceFileCounts), valueKindSourceFileCounts: Object.fromEntries(Object.entries(group.valueKindSourceFileCounts).sort(([a], [b]) => a.localeCompare(b)).map(([kind, counts]) => [kind, sortedCounts(counts)])), comparisonLiterals: Object.values(group.comparisonLiterals).map(({ sourceExampleFiles, ...literal }) => ({ ...literal, sourceFileCounts: sortedCounts(literal.sourceFileCounts), sourceExampleOverflow: Math.max(0, sourceExampleFiles.size - literal.sourceExamples.length) })).sort((a, b) => a.raw.localeCompare(b.raw)), conflicts: Object.keys(group.valueKinds).length > 1 ? ["observed-value-representation-varies"] : [] }));
  const dynamicSlotUses = [...dynamicGroups.values()].sort((a, b) => a.namespace.localeCompare(b.namespace) || String(a.slot.raw).localeCompare(String(b.slot.raw)))
    .map((group) => ({ ...group, sourceFileCounts: sortedCounts(group.sourceFileCounts) }));
  const dataFlows = [...flowGroups.values()].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
    .map((flow) => ({ ...flow, sourceFileCounts: sortedCounts(flow.sourceFileCounts), sinkFileCounts: sortedCounts(flow.sinkFileCounts) }));
  return {
    format: "warbender-module-slot-analysis",
    formatVersion: 3,
    source: "compiled-operation-ir",
    executable: false,
    counts: { inputOperations: operationIR.length, recognizedOperations, fixedSlotGroups: slots.length, dynamicSlotUses: dynamicSlotUseCount, dynamicSlotGroups: dynamicSlotUses.length, directSlotDataFlows: dataFlows.reduce((sum, flow) => sum + flow.count, 0), dataFlowGroups: dataFlows.length, flowBoundaryBarriers: flowBoundaryCount, sourceVerifiedDestinationClobberCount: [...sourceVerifiedDestinationClobberCounts.values()].reduce((sum, count) => sum + count, 0) },
    sourceVerifiedDestinationClobbers: [...sourceVerifiedDestinationClobberCounts].sort(([a], [b]) => a.localeCompare(b)).map(([opcode, count]) => ({ opcode, count, signatureSource: { moduleSystem: "Warband Module System 1.171", file: "header_operations.py", line: SOURCE_VERIFIED_DESTINATION_CLOBBERS.get(opcode).sourceLine } })),
    slots,
    dynamicSlotUses,
    dataFlows,
    diagnostics,
    limitations: ["Slot labels and semantics are not inferred.", "Numeric values do not establish enum, reference, flag, float or sentinel meaning.", "Branch/loop boundaries and script calls clear tracked reads; control-flow paths and call side effects are not modeled.", "Destination clobbers are source-verified only for a subset of operations; unknown signatures conservatively clear tracked reads.", "No result grants save write capability."],
  };
}
