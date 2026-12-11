import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseWmmx } from "../src/js/wmmx.js";

const ns = "https://int19h.org/WarBender/wmmx.xsd";
test("WMMX reads groups, custom enums, ordered slot overrides and typed values", () => {
  const xml = `<module xmlns="${ns}" name="Test" version="1">
    <enum name="rank"><option name="one" value="1"/></enum>
    <groups of="troop"><group name="$set" range="2 4 8 8"/><group name="$all" range="$set 10 11"/></groups>
    <slots of="troop"><array type="bool"/></slots>
    <slots of="troop" id="$all"><slot index="0" name="rank" type="rank"/><slot index="2"/></slots>
    <slots of="party" template-id="7"><slot index="1" name="by_template"/></slots>
  </module>`;
  const metadata = parseWmmx(xml);
  assert.deepEqual(metadata.groups.troop.$set, [[2, 4], [8, 8]]);
  assert.deepEqual(metadata.groups.troop.$all, [[2, 4], [8, 8], [10, 11]]);
  const slots = metadata.getSlotsFor("troop", { index: 3 }, 4);
  assert.equal(slots.get(0).name, "rank");
  assert.equal(slots.get(0).type, "rank");
  assert.equal(slots.get(1).type, "bool");
  assert.equal(slots.get(2).type, "int64");
  assert.deepEqual(metadata.getSlotAt("troop", { index: 3 }, 0, 4), slots.get(0));
  assert.equal(metadata.getSlotAt("troop", { index: 3 }, 4, 4), undefined);
  assert.equal(metadata.getSlotsFor("troop", { index: 7 }, 4).size, 4, "nonmatching entity receives only the general array definition");
  assert.equal(metadata.getSlotsFor("party", { index: 20, templateIndex: 7 }, 2).get(1).name, "by_template");
  assert.equal(metadata.resolve("int64", "9007199254740993"), 9007199254740993n);
});

test("WMMX accepts namespace prefixes the same way as the upstream XML reader", () => {
  const xml = `<wb:module xmlns:wb="${ns}" name="Prefixed" version="0"><wb:enum name="rank"><wb:option name="one" value="1"/></wb:enum><wb:slots of="troop"><wb:slot index="0" name="rank" type="rank"/></wb:slots></wb:module>`;
  const metadata = parseWmmx(xml);
  assert.equal(metadata.moduleName, "Prefixed");
  assert.deepEqual(metadata.types.rank.options, [{ name: "one", value: 1n }]);
  assert.equal(metadata.getSlotsFor("troop", { index: 0 }, 1).get(0).type, "rank");
});

test("prefixed namespace preserves the complete Native metadata fixture model", async () => {
  const source = await readFile(new URL("fixtures/native_sav_and_module/Native.wmmx", import.meta.url), "utf8");
  const prefixed = source
    .replace(`xmlns="${ns}"`, `xmlns:wb="${ns}"`)
    .replace(/<(\/?)((?:module|slots|array|slot|enum|flags|option|groups|group))(?=[\s/>])/g, "<$1wb:$2");
  const baseline = parseWmmx(source);
  const compared = parseWmmx(prefixed);
  assert.equal(compared.moduleName, baseline.moduleName);
  assert.equal(compared.version, baseline.version);
  assert.deepEqual(compared.types, baseline.types);
  assert.deepEqual(compared.groups, baseline.groups);
  assert.deepEqual(compared.slotSets, baseline.slotSets);
});

test("WMMX rejects custom entities, duplicate slots, and malformed definitions", () => {
  assert.throws(() => parseWmmx(`<!DOCTYPE module [<!ENTITY x "bad">]><module xmlns="${ns}"/>`), /DTD/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><groups of="troop"><group name="$x" range="1 2"/></groups><slots of="troop" id="$missing"><slot index="0"/></slots></module>`), /Unknown WMMX group/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><groups of="troop"><group name="$x" range="$later 1 2"/><group name="$later" range="1 2"/></groups></module>`), /Unknown or forward WMMX group/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><slots of="troop"><slot index="0"/><slot index="0"/></slots></module>`), /Duplicate WMMX slot/);
});

test("WMMX enforces required XSD root fields, lexical names, integer bounds and child choices", () => {
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test"/>`), /Missing module attribute 'version'/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="4294967296"/>`), /unsigned 32-bit/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><unknown/></module>`), /Unexpected <unknown>/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><enum name="bad-name"/></module>`), /Invalid WMMX type name/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><enum name="rank"><option name="one" value="18446744073709551616"/></enum></module>`), /64-bit integer range/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><slots of="troop"><array/><slot index="0"/></slots></module>`), /either one array or individual slot entries/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><slots of="troop" template-id=" "/></module>`), /template-id selector cannot be empty/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><slots of="troop"><slot index="0" name="Salúd"/></slots></module>`), /Invalid WMMX slot name/);
  assert.throws(() => parseWmmx(`<module xmlns="${ns}" name="Test" version="0"><groups of="troop"><group name="$set" range="$missing"/></groups></module>`), /at least two range tokens/);
});
