const SAMPLE_LIMIT = 8;

function increment(counts, key) {
  const normalized = key || "unknown";
  counts[normalized] = (counts[normalized] ?? 0) + 1;
}

function incrementNested(counts, group, key) {
  counts[group] ??= {};
  increment(counts[group], key);
}

function incrementOperandSource(counts, category, operandKey, file) {
  counts[category] ??= {};
  counts[category][operandKey] ??= {};
  increment(counts[category][operandKey], file);
}

function sortedCounts(counts) {
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function sortedNestedCounts(counts) {
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => [key, sortedCounts(values)]));
}

function compactNestedCounts(counts) {
  const entries = Object.entries(counts).filter(([, values]) => Object.keys(values).length > 0);
  return entries.length ? sortedNestedCounts(Object.fromEntries(entries)) : undefined;
}

function scriptCaller(identity) {
  const parts = String(identity ?? "").split("/");
  return parts[0] === "scripts.txt" && parts.length >= 4 ? `script:${parts[2]}` : `container:${identity ?? "unknown"}`;
}

function stronglyConnectedComponents(nodes, edges) {
  let next = 0;
  const stack = [];
  const onStack = new Set();
  const index = new Map();
  const low = new Map();
  const components = [];
  const visit = (node) => {
    index.set(node, next); low.set(node, next); next += 1;
    stack.push(node); onStack.add(node);
    for (const target of edges.get(node) ?? []) {
      if (!nodes.has(target)) continue;
      if (!index.has(target)) { visit(target); low.set(node, Math.min(low.get(node), low.get(target))); }
      else if (onStack.has(target)) low.set(node, Math.min(low.get(node), index.get(target)));
    }
    if (low.get(node) === index.get(node)) {
      const component = [];
      let member;
      do { member = stack.pop(); onStack.delete(member); component.push(member); } while (member !== node);
      if (component.length > 1 || (edges.get(node) ?? new Set()).has(node)) components.push(component.sort());
    }
  };
  for (const node of nodes) if (!index.has(node)) visit(node);
  return components;
}

/** Build static call/reference and operand-effect summaries; never invokes a script. */
export function analyzeModuleCalls(operationIR = [], scriptRecords = []) {
  const scriptsByIndex = new Map(scriptRecords.map((script, index) => [index, script]));
  const nodes = new Map();
  const edges = new Map();
  const calls = [];
  const unresolvedCalls = [];
  const getNode = (id, type, label) => {
    if (!nodes.has(id)) nodes.set(id, { id, type, label, operationCount: 0, callCount: 0, unknownOpcodeCount: 0, conditionOperationCount: 0, sourceFileCounts: {}, callSourceFileCounts: {}, unknownOpcodeSourceFileCounts: {}, conditionSourceFileCounts: {}, operandUses: { readCandidates: {}, writeCandidates: {}, unclassified: {}, sourceFileCounts: { readCandidates: {}, writeCandidates: {}, unclassified: {} } }, operationEffects: {}, operationEffectSourceFileCounts: {}, examples: [] });
    return nodes.get(id);
  };
  for (const script of scriptRecords) getNode(`script:${script.id}`, "script", script.id);

  for (const operation of operationIR) {
    const caller = scriptCaller(operation.identity);
    const node = getNode(caller, caller.startsWith("script:") ? "script" : "container", caller.replace(/^(script|container):/, ""));
    node.operationCount += 1;
    const sourceFile = operation.file ?? operation.source?.file ?? "unknown";
    increment(node.sourceFileCounts, sourceFile);
    if (!operation.opcode?.known) { node.unknownOpcodeCount += 1; increment(node.unknownOpcodeSourceFileCounts, sourceFile); }
    if (String(operation.identity).includes("conditions")) { node.conditionOperationCount += 1; increment(node.conditionSourceFileCounts, sourceFile); }
    const name = operation.opcode?.name;
    if (name) {
      const effect = name.match(/^(troop|party|faction|item|quest|scene|party_template|agent|player|team|scene_prop)_(set|get)_slot$/)?.[2]
        ?? name.match(/^(troop|party|faction|item|quest|scene|party_template|agent|player|team|scene_prop)_slot_(eq|ge)$/)?.[2]
        ?? null;
      if (effect) {
        const key = `slot-${effect}`;
        node.operationEffects[key] = (node.operationEffects[key] ?? 0) + 1;
        incrementNested(node.operationEffectSourceFileCounts, key, sourceFile);
      }
    }
    for (const operand of operation.operands ?? []) {
      if (!["register", "global", "local"].includes(operand.kind)) continue;
      const target = operand.role?.includes("destination") ? node.operandUses.writeCandidates : operand.role ? node.operandUses.readCandidates : node.operandUses.unclassified;
      const key = `${operand.kind}:${operand.namespace}`;
      target[key] = (target[key] ?? 0) + 1;
      const targetName = operand.role?.includes("destination") ? "writeCandidates" : operand.role ? "readCandidates" : "unclassified";
      incrementOperandSource(node.operandUses.sourceFileCounts, targetName, key, sourceFile);
    }
    if (node.examples.length < SAMPLE_LIMIT && (!operation.opcode?.known || operation.opcode?.name === "call_script")) {
      node.examples.push({ identity: operation.identity, source: operation.source, opcode: operation.opcode, rawOperands: operation.rawOperands });
    }
    if (name !== "call_script") continue;
    node.callCount += 1;
    increment(node.callSourceFileCounts, sourceFile);
    const operand = operation.operands[0];
    let target = null;
    let reason = null;
    if (operand?.kind === "tagged" && operand.namespace === "script") {
      const index = Number(operand.value);
      if (Number.isSafeInteger(index) && scriptsByIndex.has(index)) target = `script:${scriptsByIndex.get(index).id}`;
      else reason = "script-index-out-of-range";
    } else reason = operand?.kind === "local" || operand?.kind === "global" || operand?.kind === "register" ? "dynamic-script-target" : "operand-not-tagged-as-script";
    const call = { from: caller, target, targetIndex: operand?.namespace === "script" ? operand.value : null, resolution: target ? "resolved-static" : "unresolved", reason, argumentCount: Math.max(0, operation.operandCount - 1), rawTarget: operand?.raw ?? null, rawArguments: (operation.rawOperands ?? []).slice(1), source: operation.source, identity: operation.identity };
    if (target) {
      calls.push(call);
      const targets = edges.get(caller) ?? new Set(); targets.add(target); edges.set(caller, targets);
    } else {
      unresolvedCalls.push(call);
    }
  }

  const scriptNodes = new Set(scriptRecords.map((script) => `script:${script.id}`));
  return {
    format: "warbender-module-call-analysis",
    formatVersion: 1,
    source: "compiled-operation-ir",
    executable: false,
    counts: { scripts: scriptRecords.length, nodes: nodes.size, calls: calls.length, unresolvedCalls: unresolvedCalls.length, recursiveComponents: 0, unknownOperations: [...nodes.values()].reduce((sum, node) => sum + node.unknownOpcodeCount, 0) },
    nodes: [...nodes.values()].sort((a, b) => a.id.localeCompare(b.id)).map((node) => {
      const operandSources = Object.fromEntries(Object.entries(node.operandUses.sourceFileCounts)
        .map(([category, operands]) => [category, compactNestedCounts(operands)])
        .filter(([, counts]) => counts));
      const operationEffectSources = compactNestedCounts(node.operationEffectSourceFileCounts);
      return {
        ...node,
        ...(Object.keys(node.sourceFileCounts).length ? { sourceFileCounts: sortedCounts(node.sourceFileCounts) } : {}),
        ...(Object.keys(node.callSourceFileCounts).length ? { callSourceFileCounts: sortedCounts(node.callSourceFileCounts) } : {}),
        ...(Object.keys(node.unknownOpcodeSourceFileCounts).length ? { unknownOpcodeSourceFileCounts: sortedCounts(node.unknownOpcodeSourceFileCounts) } : {}),
        ...(Object.keys(node.conditionSourceFileCounts).length ? { conditionSourceFileCounts: sortedCounts(node.conditionSourceFileCounts) } : {}),
        ...(operationEffectSources ? { operationEffectSourceFileCounts: operationEffectSources } : {}),
        operandUses: { ...node.operandUses, ...(Object.keys(operandSources).length ? { sourceFileCounts: Object.fromEntries(Object.entries(operandSources).sort(([a], [b]) => a.localeCompare(b))) } : {}) },
      };
    }),
    calls,
    unresolvedCalls,
    recursiveComponents: stronglyConnectedComponents(scriptNodes, edges),
    limitations: ["A tagged script operand is resolved only against the selected compiled scripts table order.", "Operand summaries are syntactic and do not establish complete reads, writes, side effects, or branch reachability.", "Unknown operations and calls remain unresolved; no module instruction is executed."],
  };
}
