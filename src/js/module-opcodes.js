import { MODULE_OPCODE_DATA } from "./module-opcode-data.js";

const VALUE_BITS = 56n;
const VALUE_MASK = (1n << VALUE_BITS) - 1n;
const MODIFIER_MASK = 0xc0000000n;
const NEGATION = 0x80000000n;
const THIS_OR_NEXT = 0x40000000n;
const BY_OPCODE = new Map(MODULE_OPCODE_DATA.opcodes.map((entry) => [entry.opcode, entry]));
const BY_NAME = new Map(MODULE_OPCODE_DATA.opcodes.map((entry) => [entry.name, entry]));

export const MODULE_OPCODE_VERSION = MODULE_OPCODE_DATA.version;
export const MODULE_OPCODE_ANALYSIS_VERSION = `${MODULE_OPCODE_VERSION}:diagnostics-v2`;

/** Summarize unresolved opcode IDs without claiming that they are engine extensions. */
export function analyzeModuleOpcodes(operationIR = []) {
  const unresolved = new Map();
  const arityMismatches = new Map();
  let recognizedOperationCount = 0;
  let unknownOperationCount = 0;
  let arityMismatchCount = 0;
  for (const operation of operationIR) {
    if (operation.opcode?.known === false) {
      unknownOperationCount += 1;
    }
    if (operation.opcode?.known === false && Number.isSafeInteger(operation.opcode.value)) {
      const entry = unresolved.get(operation.opcode.value) ?? { opcode: operation.opcode.value, count: 0 };
      entry.count += 1;
      unresolved.set(entry.opcode, entry);
    } else if (operation.opcode?.known) recognizedOperationCount += 1;
    if (operation.arityMatches === false) {
      arityMismatchCount += 1;
      const opcode = operation.opcode?.value;
      if (Number.isSafeInteger(opcode)) {
        const entry = arityMismatches.get(opcode) ?? {
          opcode,
          name: operation.opcode?.name ?? null,
          declaredArity: operation.arity ?? null,
          operationCount: 0,
          observedOperandCounts: {},
        };
        entry.operationCount += 1;
        entry.observedOperandCounts[operation.operandCount] = (entry.observedOperandCounts[operation.operandCount] ?? 0) + 1;
        arityMismatches.set(opcode, entry);
      }
    }
  }
  const candidates = [...unresolved.values()].sort((a, b) => a.opcode - b.opcode);
  return {
    operationCount: operationIR.length,
    recognizedOperationCount,
    unknownOperationCount,
    unknownOpcodeIds: candidates,
    arityMismatchCount,
    arityMismatchesByOpcode: [...arityMismatches.values()].sort((a, b) => a.opcode - b.opcode),
    executable: false,
  };
}

/** Decode one compiled integer operand while retaining its exact source token. */
export function decodeModuleOperand(raw, role = null) {
  let value;
  try { value = BigInt(raw); } catch {
    return { raw, kind: "unknown", role, value: null, namespace: null };
  }
  if (value < 0n || value < (1n << VALUE_BITS)) {
    return { raw, kind: "literal", role, value: raw, namespace: null };
  }
  const tag = Number(value >> VALUE_BITS);
  const namespace = MODULE_OPCODE_DATA.tags[tag] ?? null;
  return {
    raw,
    kind: namespace ? (tag === 1 ? "register" : tag === 2 ? "global" : tag === 17 ? "local" : "tagged") : "unknown-tagged",
    role,
    value: (value & VALUE_MASK).toString(),
    namespace,
  };
}

/** Convert preserved operation rows into a non-executable, source-located IR. */
export function decodeModuleOperations(operations, { file = null, identity = null } = {}) {
  return operations.map((operation) => {
    const encoded = BigInt(operation.rawOpcode ?? operation.opcode);
    const flags = encoded & MODIFIER_MASK;
    const baseValue = encoded & ~MODIFIER_MASK;
    const baseOpcode = baseValue <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(baseValue) : null;
    const definition = baseOpcode === null ? null : BY_OPCODE.get(baseOpcode) ?? null;
    const operandTypes = definition?.operandRoles ?? [];
    const decodedOperands = operation.operands.map((raw, index) => decodeModuleOperand(raw, operandTypes[index] ?? null));
    const range = definition?.operandRange ?? null;
    const hasArity = definition && (definition.operandCount !== null || range !== null);
    const arityMatches = !hasArity ? null : range
      ? operation.operandCount >= range.min && (range.max === null || operation.operandCount <= range.max)
      : definition.operandCount === operation.operandCount;
    const name = definition?.name ?? null;
    return {
      kind: "operation",
      file: file ?? operation.source?.file ?? null,
      identity,
      index: operation.index,
      source: operation.source ?? null,
      opcode: { raw: operation.rawOpcode ?? String(operation.opcode), value: baseOpcode, name, known: Boolean(definition), modifiers: { negation: (flags & NEGATION) !== 0n, thisOrNext: (flags & THIS_OR_NEXT) !== 0n } },
      operandCount: operation.operandCount,
      operands: decodedOperands,
      operandSources: operation.source?.tokens?.operands ?? null,
      arity: definition?.operandCount ?? range,
      arityMatches,
      flowHint: name === "call_script" ? "script-call" : name?.startsWith("try_for_") ? "loop-boundary" : ["try_begin", "else_try", "try_end"].includes(name) ? "block-boundary" : null,
      rawOperands: operation.operands,
    };
  });
}

export function getModuleOpcode(nameOrNumber) {
  return typeof nameOrNumber === "string" ? BY_NAME.get(nameOrNumber) : BY_OPCODE.get(nameOrNumber);
}

/** Traverse parsed module tables without executing or rewriting their operation blocks. */
export function buildModuleOperationIR(module) {
  const result = [];
  const visit = (value, path = []) => {
    if (Array.isArray(value)) {
      if (value.length && value.every((item) => item && Number.isInteger(item.opcode) && Array.isArray(item.operands) && item.source)) {
        result.push(...decodeModuleOperations(value, { file: value[0].source.file, identity: path.join("/") }));
        return;
      }
      value.forEach((item, index) => visit(item, [...path, String(index)]));
    } else if (value && typeof value === "object") {
      const objectPath = typeof value.id === "string" ? [...path, value.id] : path;
      for (const [key, child] of Object.entries(value)) visit(child, [...objectPath, key]);
    }
  };
  for (const [fileName, table] of Object.entries(module)) {
    if (fileName.endsWith(".txt")) visit(table, [fileName]);
  }
  return result;
}
