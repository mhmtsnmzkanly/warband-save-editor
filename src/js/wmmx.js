const NS = "https://int19h.org/WarBender/wmmx.xsd";
const TYPES = new Set(["bool", "color", "imod", "int64", "faction", "info_page", "item_kind", "map_icon", "menu", "mesh", "particle_system", "party", "party_template", "quest", "scene", "string", "tableau_material", "troop"]);
const ENTITIES = Object.freeze({ faction: "factions", info_page: "info_pages", item_kind: "item_kinds", map_icon: "map_icons", menu: "menus", mesh: "meshes", particle_system: "particle_systems", party: "parties", party_template: "party_templates", quest: "quests", scene: "scenes", string: "strings", tableau_material: "tableau_materials", troop: "troops" });
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
const GROUP_NAME = /^\$[A-Za-z_][A-Za-z0-9_]*$/;
const UINT32_MAX = 0xffff_ffff;

function assertAttributes(node, allowed, required = []) {
  for (const name of Object.keys(node.attrs)) if (!allowed.includes(name)) throw new Error(`Unexpected ${node.name} attribute '${name}'`);
  for (const name of required) if (!Object.hasOwn(node.attrs, name)) throw new Error(`Missing ${node.name} attribute '${name}'`);
}
function assertChildren(node, allowed) {
  for (const child of node.children) if (!allowed.includes(child.name)) throw new Error(`Unexpected <${child.name}> inside <${node.name}>`);
}
function identifier(value, label) {
  if (!IDENTIFIER.test(value ?? "")) throw new Error(`Invalid ${label}: ${value}`);
  return value;
}
function unsignedInt(value, label) {
  if (!/^\+?\d+$/.test(value ?? "")) throw new Error(`Invalid ${label}: ${value}`);
  const n = BigInt(value);
  if (n > BigInt(UINT32_MAX)) throw new Error(`${label} is outside unsigned 32-bit range`);
  return Number(n);
}
function wmmxInteger(value, label) {
  let parsed;
  if (/^0x[\da-f]{1,16}$/i.test(value ?? "")) parsed = BigInt(value);
  else if (/^[+-]?\d+$/.test(value ?? "")) parsed = BigInt(value);
  else throw new Error(`Invalid ${label}: ${value}`);
  if (parsed < -(1n << 63n) || parsed > (1n << 64n) - 1n) throw new Error(`${label} is outside the WMMX 64-bit integer range`);
  return parsed;
}

function decodeXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    if (e === "amp") return "&"; if (e === "lt") return "<"; if (e === "gt") return ">"; if (e === "quot") return '"'; if (e === "apos") return "'";
    const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    if (!Number.isInteger(n) || n < 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) throw new Error("Invalid XML character reference");
    return String.fromCodePoint(n);
  }).replace(/&[^;\s]+;/g, (x) => { throw new Error(`Unsupported XML entity ${x}`); });
}

// A deliberately small XML reader for the WMMX vocabulary. It rejects DTDs,
// processing instructions other than the declaration, and unknown entities.
function parseXml(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("WMMX DTDs and custom entities are not supported");
  const root = { name: "#document", qName: "#document", namespaces: Object.create(null), attrs: {}, children: [] }, stack = [root];
  const tokens = xml.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<[^>]*>|[^<]+/g) || [];
  let consumed = tokens.join("").length;
  if (consumed !== xml.length) throw new Error("Malformed WMMX XML");
  for (const token of tokens) {
    if (token.startsWith("<!--")) continue;
    if (token.startsWith("<?")) { if (!/^<\?xml\s[^?]*\?>$/i.test(token)) throw new Error("Unsupported XML processing instruction"); continue; }
    if (token.startsWith("</")) {
      const n = token.slice(2, -1).trim(); if (stack.length === 1 || stack.pop().qName !== n) throw new Error("Mismatched WMMX XML closing tag"); continue;
    }
    if (token.startsWith("<!")) throw new Error("Unsupported WMMX XML declaration");
    if (token.startsWith("<")) {
      const self = /\/>$/.test(token), body = token.slice(1, self ? -2 : -1).trim();
      const m = /^([\w:.-]+)([\s\S]*)$/.exec(body); if (!m) throw new Error("Malformed WMMX XML tag");
      const qName = m[1], node = { name: "", qName, namespaces: { ...stack.at(-1).namespaces, xml: "http://www.w3.org/XML/1998/namespace" }, attrs: Object.create(null), children: [] };
      const rest = m[2]; const re = /\s+([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/gy; let pos = 0;
      const rawAttributes = Object.create(null);
      while (pos < rest.length) { if (!rest.slice(pos).trim()) { pos = rest.length; break; } re.lastIndex = pos; const a = re.exec(rest); if (!a) throw new Error("Malformed WMMX XML attribute"); if (Object.hasOwn(rawAttributes, a[1])) throw new Error(`Duplicate XML attribute ${a[1]}`); rawAttributes[a[1]] = decodeXml(a[3] ?? a[4]); pos = re.lastIndex; }
      for (const [name, value] of Object.entries(rawAttributes)) {
        if (name === "xmlns") node.namespaces[""] = value;
        else if (name.startsWith("xmlns:")) node.namespaces[name.slice(6)] = value;
        else node.attrs[name] = value;
      }
      const colon = qName.indexOf(":");
      const prefix = colon < 0 ? "" : qName.slice(0, colon);
      node.name = colon < 0 ? qName : qName.slice(colon + 1);
      if (!node.name || (colon >= 0 && (!prefix || qName.indexOf(":", colon + 1) >= 0))) throw new Error("Malformed WMMX XML qualified name");
      if (node.namespaces[prefix] !== NS) throw new Error(`Unexpected WMMX XML namespace on <${qName}>`);
      stack.at(-1).children.push(node); if (!self) stack.push(node);
    } else if (token.trim()) throw new Error("Unexpected WMMX XML text");
  }
  if (stack.length !== 1) throw new Error("Unclosed WMMX XML element");
  const element = root.children[0]; if (!element || root.children.length !== 1) throw new Error("WMMX must contain one root element");
  if (element.name !== "module") throw new Error("Expected WMMX module root and namespace");
  return element;
}
function children(node, name) { return node.children.filter((x) => x.name === name); }
function typedValue(token, type, entities) {
  if (ENTITIES[type]) {
    const list = entities[ENTITIES[type]] || [];
    const n = /^-?\d+$/.test(token) ? Number(token) : null;
    return list.find((e) => e.id === token || (n !== null && e.index === n)) || { id: token, unresolved: true };
  }
  if (type === "bool") return token !== "0";
  if (type === "color") return Number(token) >>> 0;
  if (type === "int64") return BigInt(token);
  if (type === "imod") return token;
  if (type === "enum" || type === "flags") return token;
  return token;
}

export function parseWmmx(xml, entities = {}) {
  const root = parseXml(xml), types = Object.create(null), groups = Object.create(null), slotSets = [];
  assertAttributes(root, ["name", "version"], ["name", "version"]);
  const version = unsignedInt(root.attrs.version, "WMMX version");
  assertChildren(root, ["slots", "enum", "flags", "groups"]);
  for (const node of [...children(root, "enum"), ...children(root, "flags")]) {
    assertAttributes(node, ["name"], ["name"]); assertChildren(node, ["option"]);
    const name = identifier(node.attrs.name, "WMMX type name");
    if (TYPES.has(name) || types[name]) throw new Error(`Invalid or duplicate WMMX type '${name}'`);
    const optionNames = new Set();
    const options = children(node, "option").map((o) => {
      assertAttributes(o, ["name", "value"], ["name", "value"]); assertChildren(o, []);
      const optionName = identifier(o.attrs.name, "WMMX option name");
      if (optionNames.has(optionName)) throw new Error(`Duplicate WMMX option '${optionName}' in type '${name}'`);
      optionNames.add(optionName);
      return { name: optionName, value: wmmxInteger(o.attrs.value, `option '${optionName}' value`) };
    });
    types[name] = { kind: node.name, options };
  }
  const validType = (t) => TYPES.has(t) || Object.hasOwn(types, t);
  for (const node of children(root, "groups")) {
    assertAttributes(node, ["of"], ["of"]); assertChildren(node, ["group"]);
    const of = node.attrs.of; if (!ENTITIES[of]) throw new Error(`Unknown WMMX group entity type '${of}'`);
    const groupMap = groups[of] ||= Object.create(null);
    for (const g of children(node, "group")) {
      assertAttributes(g, ["name", "range"], ["name", "range"]); assertChildren(g, []);
      const name = g.attrs.name; if (!GROUP_NAME.test(name ?? "") || groupMap[name]) throw new Error(`Invalid or duplicate WMMX group '${name}'`);
      const tokens = (g.attrs.range || "").trim().split(/\s+/).filter(Boolean);
      if (tokens.length < 2) throw new Error(`Group ${name} requires at least two range tokens`);
      const ranges = [];
      for (let i = 0; i < tokens.length;) {
        if (tokens[i].startsWith("$")) {
          if (!GROUP_NAME.test(tokens[i])) throw new Error(`Invalid group reference ${tokens[i]}`);
          const prior = groupMap[tokens[i]]; if (!prior) throw new Error(`Unknown or forward WMMX group ${tokens[i]}`);
          ranges.push(...prior); i += 1; continue;
        }
        const start = unsignedInt(tokens[i++], "group range");
        if (start < 0 || i >= tokens.length || tokens[i].startsWith("$")) throw new Error(`Group ${name} requires inclusive start/end pairs`);
        const end = unsignedInt(tokens[i++], "group range");
        if (end < start) throw new Error(`Invalid range for ${name}`);
        ranges.push([start, end]);
      }
      if (!ranges.length) throw new Error(`Group ${name} requires at least one range`);
      groupMap[name] = ranges;
    }
  }
  for (const node of children(root, "slots")) {
    assertAttributes(node, ["of", "id", "template-id"], ["of"]);
    assertChildren(node, ["slot", "array"]);
    const of = node.attrs.of; if (!ENTITIES[of]) throw new Error(`Unknown WMMX slot entity type '${of}'`);
    const selectors = { ids: parseSelectors(node.attrs.id), templateIds: parseSelectors(node.attrs["template-id"]) };
    if (Object.hasOwn(node.attrs, "template-id") && selectors.templateIds.length === 0) throw new Error("WMMX template-id selector cannot be empty");
    for (const selector of [...selectors.ids, ...selectors.templateIds]) {
      if (typeof selector === "string" && selector.startsWith("$") && !groups[of]?.[selector]) throw new Error(`Unknown WMMX group ${selector}`);
    }
    let slots;
    const array = children(node, "array")[0];
    if (array) {
      if (children(node, "array").length !== 1 || children(node, "slot").length) throw new Error("WMMX slots must define either one array or individual slot entries");
      assertAttributes(array, ["type"]); assertChildren(array, []);
      const type = array.attrs.type || "int64"; if (!validType(type)) throw new Error(`Unknown WMMX type '${type}'`); slots = { arrayType: type };
    } else slots = { entries: children(node, "slot").map((s) => {
      assertAttributes(s, ["index", "name", "type"], ["index"]); assertChildren(s, []);
      const type = s.attrs.type || "int64"; if (!validType(type)) throw new Error(`Unknown WMMX type '${type}'`);
      const name = s.attrs.name == null ? null : identifier(s.attrs.name, "WMMX slot name");
      return { index: unsignedInt(s.attrs.index, "slot index"), name, type };
    }) };
    if (slots.entries && new Set(slots.entries.map((s) => s.index)).size !== slots.entries.length) throw new Error(`Duplicate WMMX slot in ${of}`);
    slotSets.push({ of, ...selectors, ...slots });
  }
  return Object.freeze({ moduleName: root.attrs.name, version, types, groups, slotSets,
    getSlotsFor(entityType, entity, count = 0) {
      const out = new Map();
      for (const set of slotSets) {
        if (!slotSetMatches(set, entityType, entity, groups)) continue;
        if (set.arrayType) for (let i=0;i<count;i++) out.set(i,{ index:i, name:null, type:set.arrayType });
        else for (const item of set.entries) out.set(item.index,item);
      }
      return out;
    },
    getSlotAt(entityType, entity, index, count = 0) {
      if (!Number.isSafeInteger(index) || index < 0 || index >= count) return undefined;
      let match;
      for (const set of slotSets) {
        if (!slotSetMatches(set, entityType, entity, groups)) continue;
        if (set.arrayType) match = { index, name: null, type: set.arrayType };
        else {
          const item = set.entries.find((entry) => entry.index === index);
          if (item) match = item;
        }
      }
      return match;
    },
    resolve(type, value) { return typedValue(String(value), type, entities); },
  });
}

function parseSelectors(value = "") {
  return value.trim().split(/\s+/).filter(Boolean).map((token) => {
    if (/^\d+$/.test(token)) return unsignedInt(token, "WMMX entity selector");
    if (token.startsWith("$")) { if (!GROUP_NAME.test(token)) throw new Error(`Invalid WMMX group selector '${token}'`); return token; }
    return identifier(token, "WMMX entity selector");
  });
}
function slotSetMatches(set, entityType, entity, groups) {
  if (set.of !== entityType) return false;
  const anySelector = set.ids.length || set.templateIds.length;
  return !anySelector || selectorMatches(set.ids, entity, groups[entityType]) || selectorMatches(set.templateIds, { id: entity?.templateId, index: entity?.templateIndex }, groups[entityType]);
}
function selectorMatches(selectors, entity, groups) {
  return selectors.some((selector) => {
    if (typeof selector === "string" && selector.startsWith("$")) return (groups?.[selector] || []).some(([start, end]) => entity?.index >= start && entity?.index <= end);
    return selector === entity?.index || selector === entity?.id;
  });
}

export { NS as WMMX_NAMESPACE };
