import test from "node:test";
import assert from "node:assert/strict";
import { BinaryReader, BinaryWriter, compareBytes } from "../src/js/binary.js";
import { array, bits, nullable, optionalRecord, readRecord, record, value, writeRecord } from "../src/js/schema.js";
import { recordSchemas } from "../src/js/records.js";

test("declarative schema reads and writes nested records, fixed arrays and bit fields", () => {
  const schema = record([
    { name: "kind", type: value("uint8") },
    { name: "flags", type: record([
      { name: "first", type: bits(3) },
      { name: "second", type: bits(5) },
    ]) },
    { name: "values", type: array(value("int16"), { length: 2 }) },
  ]);
  const bytes = Uint8Array.of(7, 0b10110110, 0x34, 0x12, 0xfe, 0xff);
  const data = readRecord(schema, new BinaryReader(bytes));
  assert.equal(data.kind, 7);
  assert.equal(data.flags.first, 6n);
  assert.equal(data.flags.second, 22n);
  assert.deepEqual(data.values, [0x1234, -2]);
  const writer = new BinaryWriter();
  writeRecord(schema, writer, data);
  assert.equal(compareBytes(bytes, writer.finish()).equal, true);
});

test("schema conditions use shared version metadata and conditional records", () => {
  const schema = record([
    { name: "base", type: value("int32") },
    { name: "extra", type: value("uint8"), versions: [[1137, Infinity]] },
  ]);
  const bytes = Uint8Array.of(5, 0, 0, 0, 9);
  const parsed = readRecord(schema, new BinaryReader(bytes), { gameVersion: 1174 });
  assert.deepEqual(parsed, { base: 5, extra: 9 });
  const writer = new BinaryWriter();
  writeRecord(schema, writer, parsed, { gameVersion: 1174 });
  assert.equal(compareBytes(bytes, writer.finish()).equal, true);
  assert.deepEqual(readRecord(schema, new BinaryReader(bytes.subarray(0, 4)), { gameVersion: 900 }), { base: 5 });
});

test("source record version gates include exact lower/upper boundaries", () => {
  const partyFields = recordSchemas.Party.fields;
  const cases = [
    { name: "marshall", active: [900, 999, 1020, 1174], inactive: [899, 1000, 1019] },
    { name: "extra_map_icon_id", active: [1137, 1162, 1174], inactive: [1136] },
    { name: "_2", active: [1162, 1174], inactive: [1161] },
  ];
  for (const { name, active, inactive } of cases) {
    const field = partyFields.find((entry) => entry.name === name);
    assert.ok(field, `source Party schema contains ${name}`);
    const schema = record([field]);
    for (const gameVersion of active) {
      const parsed = readRecord(schema, new BinaryReader(Uint8Array.of(42, 0, 0, 0)), { gameVersion });
      assert.equal(parsed[name], 42, `${name} should be read for version ${gameVersion}`);
      const writer = new BinaryWriter(); writeRecord(schema, writer, parsed, { gameVersion });
      assert.deepEqual([...writer.finish()], [42, 0, 0, 0]);
    }
    for (const gameVersion of inactive) {
      const parsed = readRecord(schema, new BinaryReader(new Uint8Array()), { gameVersion });
      assert.equal(Object.hasOwn(parsed, name), false, `${name} should be absent for version ${gameVersion}`);
      const writer = new BinaryWriter(); writeRecord(schema, writer, parsed, { gameVersion });
      assert.deepEqual([...writer.finish()], []);
    }
  }
});

test("schema rejects missing fields and invalid collection sizes", () => {
  const schema = record([{ name: "items", type: array(value("uint8"), { maxLength: 4 }) }]);
  assert.throws(() => readRecord(schema, new BinaryReader(Uint8Array.of(5, 0, 0, 0))), /Invalid schema collection length 5/);
  assert.throws(() => writeRecord(record([{ name: "required", type: value("uint8") }]), new BinaryWriter(), {}), /Missing schema field/);
});

test("schema enforces one aggregate collection-entry budget across nested records", () => {
  const schema = record([
    { name: "first", type: array(value("uint8"), { maxLength: 8 }) },
    { name: "second", type: array(value("uint8"), { maxLength: 8 }) },
  ]);
  const bytes = Uint8Array.of(2, 0, 0, 0, 1, 2, 2, 0, 0, 0, 3, 4);
  assert.throws(() => readRecord(schema, new BinaryReader(bytes), { maxTotalCollectionEntries: 3 }), /Total collection entry limit 3 exceeded at second/);
  const context = { maxTotalCollectionEntries: 4 };
  assert.deepEqual(readRecord(schema, new BinaryReader(bytes), context), { first: [1, 2], second: [3, 4] });
  assert.equal(context.collectionEntriesRead, 4);
});

test("schema preserves dynamic collection metadata and computes dependent lengths", () => {
  const schema = record([
    { name: "stackCount", type: value("uint8") },
    { name: "stacks", type: array(value("int16"), { getLength: (_context, parent) => parent.stackCount }) },
    { name: "events", type: array(value("uint8"), { dynamicCount: true }) },
  ]);
  const bytes = Uint8Array.of(2, 0x0a, 0, 0x0b, 0, 2, 0, 0, 0, 2, 0, 0, 0, 7, 8);
  const parsed = readRecord(schema, new BinaryReader(bytes));
  assert.deepEqual(parsed.stacks, [10, 11]);
  assert.deepEqual(parsed.events, { items: [7, 8], dynamicItemCount: 2 });
  const writer = new BinaryWriter();
  writeRecord(schema, writer, parsed);
  assert.equal(compareBytes(bytes, writer.finish()).equal, true);
});

test("schema handles optional records and nullable underlying serializers without presence bytes", () => {
  const schema = record([
    { name: "optional", type: optionalRecord([{ name: "value", type: value("int16") }]) },
    { name: "requiredNullable", type: nullable(value("uint8")) },
  ]);
  const bytes = Uint8Array.of(1, 0, 0, 0, 0x34, 0x12, 9);
  const parsed = readRecord(schema, new BinaryReader(bytes));
  assert.equal(parsed.optional.present, true);
  assert.equal(parsed.optional.value, 0x1234);
  assert.equal(parsed.requiredNullable, 9);
  const writer = new BinaryWriter();
  writeRecord(schema, writer, parsed);
  assert.equal(compareBytes(bytes, writer.finish()).equal, true);
  assert.throws(() => writeRecord(record([{ name: "x", type: nullable(value("int32")) }]), new BinaryWriter(), { x: null }), /no serialized representation/);
});
