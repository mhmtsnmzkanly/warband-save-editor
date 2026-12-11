const DEFAULT_LIMITS = Object.freeze({
  maxStringBytes: 16 * 1024 * 1024,
  maxCollectionLength: 2_000_000,
});

export class BinaryFormatError extends Error {
  constructor(message, offset, path = "") {
    super(`${message} at byte ${offset}${path ? ` (${path})` : ""}`);
    this.name = "BinaryFormatError";
    this.offset = offset;
    this.path = path;
  }
}

export class BinaryReader {
  constructor(bytes, { littleEndian = true, limits = {} } = {}) {
    if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
    if (!ArrayBuffer.isView(bytes)) throw new TypeError("Expected an ArrayBuffer or typed array");
    this.bytes = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength);
    this.offset = 0;
    this.littleEndian = littleEndian;
    this.limits = { ...DEFAULT_LIMITS, ...limits };
    this.path = [];
  }

  get remaining() { return this.bytes.byteLength - this.offset; }
  get length() { return this.bytes.byteLength; }
  get currentPath() { return this.path.join("."); }

  withPath(segment, callback) {
    this.path.push(String(segment));
    try { return callback(); } finally { this.path.pop(); }
  }

  ensure(size) {
    if (!Number.isSafeInteger(size) || size < 0 || size > this.remaining) {
      throw new BinaryFormatError(`Need ${size} bytes, only ${this.remaining} remain`, this.offset, this.currentPath);
    }
  }

  readInt8() { this.ensure(1); const x = this.view.getInt8(this.offset); this.offset += 1; return x; }
  readUint8() { this.ensure(1); const x = this.view.getUint8(this.offset); this.offset += 1; return x; }
  readInt16() { this.ensure(2); const x = this.view.getInt16(this.offset, this.littleEndian); this.offset += 2; return x; }
  readUint16() { this.ensure(2); const x = this.view.getUint16(this.offset, this.littleEndian); this.offset += 2; return x; }
  readInt32() { this.ensure(4); const x = this.view.getInt32(this.offset, this.littleEndian); this.offset += 4; return x; }
  readUint32() { this.ensure(4); const x = this.view.getUint32(this.offset, this.littleEndian); this.offset += 4; return x; }
  readBigInt64() { this.ensure(8); const x = this.view.getBigInt64(this.offset, this.littleEndian); this.offset += 8; return x; }
  readBigUint64() { this.ensure(8); const x = this.view.getBigUint64(this.offset, this.littleEndian); this.offset += 8; return x; }
  readFloat32() { this.ensure(4); const x = this.view.getFloat32(this.offset, this.littleEndian); this.offset += 4; return x; }
  readFloat64() { this.ensure(8); const x = this.view.getFloat64(this.offset, this.littleEndian); this.offset += 8; return x; }
  readFloat32Raw() {
    this.ensure(4);
    const bits = this.view.getUint32(this.offset, this.littleEndian);
    const value = this.view.getFloat32(this.offset, this.littleEndian);
    this.offset += 4;
    return { value, bits };
  }
  readFloat64Raw() {
    this.ensure(8);
    const bits = this.view.getBigUint64(this.offset, this.littleEndian);
    const value = this.view.getFloat64(this.offset, this.littleEndian);
    this.offset += 8;
    return { value, bits };
  }

  readRawBoolean() { return this.readUint8(); }
  readBoolean() { return this.readRawBoolean() !== 0; }

  readBytes(length, { copy = true } = {}) {
    this.ensure(length);
    const result = this.bytes.subarray(this.offset, this.offset + length);
    this.offset += length;
    return copy ? result.slice() : result;
  }

  readLength(max = this.limits.maxCollectionLength) {
    const at = this.offset;
    const length = this.readInt32();
    if (length < 0 || length > max) throw new BinaryFormatError(`Invalid length ${length}`, at, this.currentPath);
    return length;
  }

  readStringBytes({ max = this.limits.maxStringBytes } = {}) {
    const lengthOffset = this.offset;
    const length = this.readInt32();
    if (length < 0 || length > max) throw new BinaryFormatError(`Invalid string byte length ${length}`, lengthOffset, this.currentPath);
    return this.readBytes(length);
  }

  readString({ encoding = "windows-1252", max } = {}) {
    return new TextDecoder(encoding, { fatal: true }).decode(this.readStringBytes({ max }));
  }

  readStringField({ encoding = "windows-1252", max } = {}) {
    const prefixOffset = this.offset;
    const byteLength = this.readLength(this.limits.maxStringBytes);
    const rawBytes = this.readBytes(byteLength);
    let value;
    try { value = new TextDecoder(encoding, { fatal: true }).decode(rawBytes); }
    catch { value = null; }
    return { value, originalValue: value, rawBytes, byteLength, prefixOffset, encoding };
  }

  expectEnd() {
    if (this.remaining !== 0) throw new BinaryFormatError(`${this.remaining} trailing bytes`, this.offset, this.currentPath);
  }
}

export class BinaryWriter {
  constructor({ littleEndian = true, initialCapacity = 1024 } = {}) {
    this.bytes = new Uint8Array(initialCapacity);
    this.view = new DataView(this.bytes.buffer);
    this.offset = 0;
    this.littleEndian = littleEndian;
    this.path = [];
  }

  withPath(segment, callback) {
    this.path.push(String(segment));
    try { return callback(); } finally { this.path.pop(); }
  }

  ensure(size) {
    const needed = this.offset + size;
    if (needed <= this.bytes.length) return;
    let capacity = Math.max(16, this.bytes.length);
    while (capacity < needed) capacity = Math.max(capacity * 2, needed);
    const next = new Uint8Array(capacity);
    next.set(this.bytes.subarray(0, this.offset));
    this.bytes = next;
    this.view = new DataView(next.buffer);
  }

  writeInt8(x) { this.ensure(1); this.view.setInt8(this.offset, x); this.offset += 1; }
  writeUint8(x) { this.ensure(1); this.view.setUint8(this.offset, x); this.offset += 1; }
  writeInt16(x) { this.ensure(2); this.view.setInt16(this.offset, x, this.littleEndian); this.offset += 2; }
  writeUint16(x) { this.ensure(2); this.view.setUint16(this.offset, x, this.littleEndian); this.offset += 2; }
  writeInt32(x) { this.ensure(4); this.view.setInt32(this.offset, x, this.littleEndian); this.offset += 4; }
  writeUint32(x) { this.ensure(4); this.view.setUint32(this.offset, x, this.littleEndian); this.offset += 4; }
  writeBigInt64(x) { this.ensure(8); this.view.setBigInt64(this.offset, BigInt(x), this.littleEndian); this.offset += 8; }
  writeBigUint64(x) { this.ensure(8); this.view.setBigUint64(this.offset, BigInt(x), this.littleEndian); this.offset += 8; }
  writeFloat32(x) { this.ensure(4); this.view.setFloat32(this.offset, x, this.littleEndian); this.offset += 4; }
  writeFloat64(x) { this.ensure(8); this.view.setFloat64(this.offset, x, this.littleEndian); this.offset += 8; }
  writeFloat32Raw(bits) { this.ensure(4); this.view.setUint32(this.offset, bits >>> 0, this.littleEndian); this.offset += 4; }
  writeFloat64Raw(bits) { this.ensure(8); this.view.setBigUint64(this.offset, BigInt.asUintN(64, BigInt(bits)), this.littleEndian); this.offset += 8; }
  writeBoolean(value) { this.writeRawBoolean(value ? 1 : 0); }
  writeRawBoolean(byte) { this.writeUint8(byte); }

  writeBytes(value) {
    const source = value instanceof Uint8Array ? value : new Uint8Array(value);
    this.ensure(source.byteLength);
    this.bytes.set(source, this.offset);
    this.offset += source.byteLength;
  }

  writeStringBytes(bytes) {
    this.writeInt32(bytes.byteLength);
    this.writeBytes(bytes);
  }

  writeString(value, { encoding = "windows-1252" } = {}) {
    this.writeStringBytes(encodeText(value, encoding));
  }

  writeStringField(field, { encoding = field.encoding ?? "windows-1252" } = {}) {
    if (field.value === field.originalValue && field.rawBytes instanceof Uint8Array) {
      this.writeInt32(field.byteLength);
      this.writeBytes(field.rawBytes);
      return;
    }
    this.writeString(field.value, { encoding });
  }

  finish() { return this.bytes.slice(0, this.offset); }
}

export class BitFieldReader {
  constructor(reader) { this.reader = reader; this.bits = 1; }
  readBit() {
    if (this.bits <= 1) this.bits = 0x100 | this.reader.readUint8();
    const bit = this.bits & 1;
    this.bits >>>= 1;
    return bit;
  }
  readField(width) {
    if (!Number.isInteger(width) || width < 0 || width > 64) throw new RangeError("Bitfield width must be 0–64");
    let value = 0n;
    for (let i = 0; i < width; i += 1) value |= BigInt(this.readBit()) << BigInt(i);
    return value;
  }
}

export class BitFieldWriter {
  constructor(writer) { this.writer = writer; this.bits = 0; this.current = 0; }
  writeBit(bit) {
    this.bits |= (bit & 1) << this.current;
    this.current += 1;
    if (this.current === 8) { this.writer.writeUint8(this.bits); this.bits = 0; this.current = 0; }
  }
  writeField(width, value) {
    if (!Number.isInteger(width) || width < 0 || width > 64) throw new RangeError("Bitfield width must be 0–64");
    let bits = BigInt.asUintN(width, BigInt(value));
    for (let i = 0; i < width; i += 1) { this.writeBit(Number(bits & 1n)); bits >>= 1n; }
  }
}

const CP1252_SPECIAL = [0x20ac, 0x0081, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021,
  0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x008d, 0x017d, 0x008f,
  0x0090, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x009d, 0x017e, 0x0178];
const CP1252_REVERSE = new Map(CP1252_SPECIAL.map((codePoint, index) => [codePoint, index + 0x80]));

export function encodeText(value, encoding) {
  if (["utf-8", "utf8"].includes(encoding.toLowerCase())) return new TextEncoder().encode(value);
  if (!["windows-1252", "cp1252"].includes(encoding.toLowerCase())) {
    throw new RangeError(`Unsupported text encoding: ${encoding}`);
  }
  const output = new Uint8Array(value.length);
  let index = 0;
  for (const character of value) {
    const cp = character.codePointAt(0);
    let byte;
    if (cp <= 0x7f || (cp >= 0xa0 && cp <= 0xff)) byte = cp;
    else byte = CP1252_REVERSE.get(cp) ?? 0x3f;
    output[index++] = byte;
  }
  return output.slice(0, index);
}

export function compareBytes(expected, actual) {
  const a = expected instanceof Uint8Array ? expected : new Uint8Array(expected);
  const b = actual instanceof Uint8Array ? actual : new Uint8Array(actual);
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    if (a[i] !== b[i]) return { equal: false, offset: i, expected: a[i], actual: b[i], expectedLength: a.length, actualLength: b.length };
  }
  if (a.length !== b.length) return { equal: false, offset: length, expected: a[length] ?? null, actual: b[length] ?? null, expectedLength: a.length, actualLength: b.length };
  return { equal: true, offset: -1, expectedLength: a.length, actualLength: b.length };
}

export function float32Bits(value) {
  const buffer = new ArrayBuffer(4);
  new DataView(buffer).setFloat32(0, value, true);
  return new DataView(buffer).getUint32(0, true);
}
