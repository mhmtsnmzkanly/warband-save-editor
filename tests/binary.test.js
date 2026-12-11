import test from "node:test";
import assert from "node:assert/strict";
import { BinaryFormatError, BinaryReader, BinaryWriter, compareBytes, float32Bits } from "../src/js/binary.js";

test("binary reader and writer round-trip little-endian primitives without Number conversion for 64-bit values", () => {
  const writer = new BinaryWriter();
  writer.writeInt8(-7);
  writer.writeUint8(255);
  writer.writeInt16(-32000);
  writer.writeUint16(65000);
  writer.writeInt32(-123456789);
  writer.writeUint32(0xfedcba98);
  writer.writeBigInt64(-9007199254740993n);
  writer.writeBigUint64(18446744073709551615n);
  writer.writeFloat32(1.25);
  writer.writeFloat64(-0.5);
  writer.writeRawBoolean(0x7f);
  writer.writeBytes([0, 1, 255]);

  const reader = new BinaryReader(writer.finish());
  assert.equal(reader.readInt8(), -7);
  assert.equal(reader.readUint8(), 255);
  assert.equal(reader.readInt16(), -32000);
  assert.equal(reader.readUint16(), 65000);
  assert.equal(reader.readInt32(), -123456789);
  assert.equal(reader.readUint32(), 0xfedcba98);
  assert.equal(reader.readBigInt64(), -9007199254740993n);
  assert.equal(reader.readBigUint64(), 18446744073709551615n);
  assert.equal(reader.readFloat32(), 1.25);
  assert.equal(reader.readFloat64(), -0.5);
  assert.equal(reader.readRawBoolean(), 0x7f);
  assert.deepEqual([...reader.readBytes(3)], [0, 1, 255]);
  reader.expectEnd();
});

test("reader rejects truncation and unreasonable lengths with useful offsets", () => {
  const reader = new BinaryReader(Uint8Array.of(1, 2));
  assert.throws(() => reader.readInt32(), (error) => error instanceof BinaryFormatError && error.offset === 0);
  const lengthReader = new BinaryReader(Uint8Array.of(0xff, 0xff, 0xff, 0xff));
  assert.throws(() => lengthReader.readLength(), /Invalid length -1 at byte 0/);
});

test("length-prefixed strings use byte counts and configurable legacy encodings", () => {
  const writer = new BinaryWriter();
  writer.writeString("café", { encoding: "windows-1252" });
  const bytes = writer.finish();
  assert.equal(new DataView(bytes.buffer).getInt32(0, true), 4);
  assert.equal(new BinaryReader(bytes).readString({ encoding: "windows-1252" }), "café");
});

test("byte comparison identifies first mismatch, length and float32 bit helper", () => {
  assert.deepEqual(compareBytes([1, 2, 3], [1, 9, 3]), {
    equal: false, offset: 1, expected: 2, actual: 9, expectedLength: 3, actualLength: 3,
  });
  assert.equal(float32Bits(-0), 0x80000000);
});

test("raw floating-point payloads and untouched string bytes survive decode and write", () => {
  const original = Uint8Array.of(0x34, 0x12, 0xc0, 0x7f, 3, 0, 0, 0, 0x63, 0x61, 0x66);
  const reader = new BinaryReader(original);
  const float = reader.readFloat32Raw();
  const string = reader.readStringField();
  assert.equal(float.bits, 0x7fc01234);
  assert.equal(string.value, "caf");
  const writer = new BinaryWriter();
  writer.writeFloat32Raw(float.bits);
  writer.writeStringField(string);
  assert.equal(compareBytes(original, writer.finish()).equal, true);
});
