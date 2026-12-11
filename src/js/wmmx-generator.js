const MAX_TOKENS = 256;
const MAX_BITS = 256;

function tokenize(source) {
  const tokens = [];
  const pattern = /\s*(0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:0|[1-9][\d_]*|[A-Za-z_]\w*)|<<|>>|\/\/|[()+\-~*/%&^|])/y;
  let offset = 0;
  while (offset < source.length) {
    pattern.lastIndex = offset;
    const match = pattern.exec(source);
    if (!match) throw new SyntaxError(`Unsupported token at character ${offset + 1}.`);
    tokens.push(match[1]);
    offset = pattern.lastIndex;
    if (tokens.length > MAX_TOKENS) throw new RangeError("Integer expression is too long.");
  }
  return tokens;
}

function parseIntegerExpression(source, values) {
  const tokens = tokenize(source.trim());
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];
  const guarded = (value) => {
    if (value.toString(2).replace("-", "").length > MAX_BITS) throw new RangeError("Integer expression exceeds the supported bit width.");
    return value;
  };
  const primary = () => {
    const token = take();
    if (token === "(") {
      const value = bitOr();
      if (take() !== ")") throw new SyntaxError("Missing closing parenthesis.");
      return value;
    }
    if (/^0[xX]/.test(token)) return BigInt(token.replaceAll("_", ""));
    if (/^0[bB]/.test(token)) return BigInt(token.replaceAll("_", ""));
    if (/^0[oO]/.test(token)) return BigInt(token.replaceAll("_", ""));
    if (/^\d/.test(token)) return BigInt(token.replaceAll("_", ""));
    if (/^[A-Za-z_]/.test(token)) {
      if (!values.has(token)) throw new ReferenceError(`Unknown constant ${token}.`);
      return values.get(token);
    }
    throw new SyntaxError(`Expected an integer literal, constant, or parenthesized expression; received ${token ?? "end of input"}.`);
  };
  const unary = () => {
    if (peek() === "+") { take(); return unary(); }
    if (peek() === "-") { take(); return guarded(-unary()); }
    if (peek() === "~") { take(); return guarded(~unary()); }
    return primary();
  };
  const multiply = () => {
    let left = unary();
    while (["*", "//", "%"].includes(peek())) {
      const operator = take(), right = unary();
      if ((operator === "//" || operator === "%") && right === 0n) throw new RangeError("Division by zero.");
      if (operator === "*") left = guarded(left * right);
      else if (operator === "//") {
        let quotient = left / right;
        if (left % right !== 0n && (left < 0n) !== (right < 0n)) quotient -= 1n;
        left = guarded(quotient);
      } else {
        let remainder = left % right;
        if (remainder !== 0n && (left < 0n) !== (right < 0n)) remainder += right;
        left = guarded(remainder);
      }
    }
    return left;
  };
  const add = () => {
    let left = multiply();
    while (["+", "-"].includes(peek())) { const operator = take(), right = multiply(); left = guarded(operator === "+" ? left + right : left - right); }
    return left;
  };
  const shift = () => {
    let left = add();
    while (["<<", ">>"].includes(peek())) {
      const operator = take(), right = add();
      if (right < 0n || right > BigInt(MAX_BITS)) throw new RangeError("Shift count is outside the supported range.");
      left = guarded(operator === "<<" ? left << right : left >> right);
    }
    return left;
  };
  const bitAnd = () => { let left = shift(); while (peek() === "&") { take(); left = guarded(left & shift()); } return left; };
  const bitXor = () => { let left = bitAnd(); while (peek() === "^") { take(); left = guarded(left ^ bitAnd()); } return left; };
  const bitOr = () => { let left = bitXor(); while (peek() === "|") { take(); left = guarded(left | bitXor()); } return left; };
  if (!tokens.length) throw new SyntaxError("Expected an integer expression.");
  const result = bitOr();
  if (position !== tokens.length) throw new SyntaxError(`Unsupported operator ${tokens[position]}.`);
  return result;
}

const escapeXml = (value) => String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function generateWmmxFragments(source) {
  if (typeof source !== "string") throw new TypeError("Module constants must be supplied as text.");
  const values = new Map();
  const fragments = [];
  const diagnostics = [];
  const lines = source.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    if (!raw.trim() || raw.trimStart().startsWith("#")) continue;
    if (/^\s/.test(raw)) {
      diagnostics.push({ line: index + 1, name: null, message: "Unsupported indented Python statement; only top-level integer assignments are processed." });
      continue;
    }
    const line = raw.replace(/#.*$/, "").trim();
    const assignment = /^([A-Za-z_]\w*)\s*=\s*(.*?)\s*;?$/.exec(line);
    if (!assignment) {
      diagnostics.push({ line: index + 1, name: null, message: "Unsupported Python statement; only top-level integer assignments are processed." });
      continue;
    }
    const [, name, expression] = assignment;
    try {
      const value = parseIntegerExpression(expression.replace(/;$/, "").trim(), values);
      values.set(name, value);
      if (name.startsWith("__")) continue;
      if (name.startsWith("slot_")) fragments.push({ line: index + 1, name, value, xml: `<slot index="${value}" name="${escapeXml(name.slice(5))}" />` });
      else fragments.push({ line: index + 1, name, value, xml: `<option name="${escapeXml(name)}" value="${value}" />` });
    } catch (error) {
      diagnostics.push({ line: index + 1, name, message: error.message });
    }
  }
  return { fragments, diagnostics };
}
