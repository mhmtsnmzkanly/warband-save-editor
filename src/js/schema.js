import { BinaryWriter, BitFieldReader, BitFieldWriter } from "./binary.js";

export const DEFAULT_MAX_TOTAL_COLLECTION_ENTRIES = 2_000_000;

export const codecs = Object.freeze({
  int8: { read: (r) => r.readInt8(), write: (w, v) => w.writeInt8(v) },
  uint8: { read: (r) => r.readUint8(), write: (w, v) => w.writeUint8(v) },
  int16: { read: (r) => r.readInt16(), write: (w, v) => w.writeInt16(v) },
  uint16: { read: (r) => r.readUint16(), write: (w, v) => w.writeUint16(v) },
  int32: { read: (r) => r.readInt32(), write: (w, v) => w.writeInt32(v) },
  uint32: { read: (r) => r.readUint32(), write: (w, v) => w.writeUint32(v) },
  int64: { read: (r) => r.readBigInt64(), write: (w, v) => w.writeBigInt64(v) },
  uint64: { read: (r) => r.readBigUint64(), write: (w, v) => w.writeBigUint64(v) },
  float32: { read: (r) => r.readFloat32Raw(), write: (w, v) => w.writeFloat32Raw(v.bits) },
  float64: { read: (r) => r.readFloat64Raw(), write: (w, v) => w.writeFloat64Raw(v.bits) },
  bool: { read: (r) => ({ value: r.readBoolean(), raw: r.bytes[r.offset - 1] }), write: (w, v) => w.writeRawBoolean(v.raw ?? (v.value ? 1 : 0)) },
  string: { read: (r, c) => r.readStringField({ encoding: c.encoding ?? "windows-1252" }), write: (w, v, c) => w.writeStringField(v, { encoding: c.encoding ?? v.encoding }) },
  bytes: { read: (r, c) => r.readBytes(c.length), write: (w, v) => w.writeBytes(v) },
});

export const value = (codec, options = {}) => ({ kind: "value", codec, ...options });
export const enumValue = (codec, options = {}) => ({ kind: "value", codec, enum: true, ...options });
export const flagsValue = (codec, options = {}) => ({ kind: "value", codec, flags: true, ...options });
export const reference = (codec, entityType, options = {}) => ({ kind: "value", codec, entityType, ...options });
export const bits = (width, { signed = false } = {}) => ({ kind: "bits", width, signed });
export const record = (fields, options = {}) => ({ kind: "record", fields, ...options });
export const optionalRecord = (fields, options = {}) => ({ kind: "optionalRecord", fields, ...options });
export const nullable = (inner) => ({ kind: "nullable", inner });
export const custom = (read, write) => ({ kind: "custom", read, write });
export const array = (item, { length, count = "int32", dynamicCount = false, getLength, captureLength, maxLength = 2_000_000 } = {}) => ({
  kind: "array", item, length, count, dynamicCount, getLength, captureLength, maxLength,
});

function collectionLength(type, reader, context) {
  let length;
  if (typeof type.length === "number") length = type.length;
  else if (type.getLength) length = type.getLength(context, context.recordStack?.[context.recordStack.length - 1]);
  else {
    const offset = reader.offset;
    length = type.count === "uint32" ? reader.readUint32() : reader.readInt32();
    if (length < 0 || length > type.maxLength) throw new RangeError(`Invalid schema collection length ${length} at byte ${offset}`);
  }
  if (!Number.isSafeInteger(length) || length < 0 || length > type.maxLength) throw new RangeError(`Invalid schema collection length ${length} at byte ${reader.offset}`);
  type.captureLength?.(context, length, context.recordStack?.[context.recordStack.length - 1]);
  return length;
}

function active(field, object, context) {
  if (field.when && !field.when(object, context)) return false;
  if (field.versions && !field.versions.some(([min, max = Infinity]) => context.gameVersion >= min && context.gameVersion <= max)) return false;
  return true;
}

function readCollectionHeader(type, reader, context) {
  const length = collectionLength(type, reader, context);
  const dynamicItemCount = type.dynamicCount ? reader.readInt32() : undefined;
  if (!Number.isSafeInteger(length) || length < 0 || length > type.maxLength) throw new RangeError(`Invalid schema collection length ${length}`);
  const entriesRead = context.collectionEntriesRead ?? 0;
  const entryLimit = context.maxTotalCollectionEntries ?? DEFAULT_MAX_TOTAL_COLLECTION_ENTRIES;
  if (!Number.isSafeInteger(entryLimit) || entryLimit < 0 || length > entryLimit - entriesRead) {
    throw new RangeError(`Total collection entry limit ${entryLimit} exceeded at ${reader.currentPath || "<root>"} (requested ${length}, already read ${entriesRead}).`);
  }
  context.collectionEntriesRead = entriesRead + length;
  context.indexStack ??= [];
  return { length, dynamicItemCount };
}

function writeCollectionHeader(type, writer, data, context) {
  const items = type.dynamicCount ? data?.items : data;
  const expected = typeof type.length === "number" ? type.length : type.getLength ? type.getLength(context, context.recordStack?.[context.recordStack.length - 1]) : items?.length;
  if (!Array.isArray(items) || items.length !== expected || items.length > type.maxLength) throw new RangeError(`Expected ${expected} collection items, got ${items?.length}`);
  if (type.length == null && !type.getLength) writer[type.count === "uint32" ? "writeUint32" : "writeInt32"](items.length);
  if (type.dynamicCount) writer.writeInt32(data.dynamicItemCount);
  context.indexStack ??= [];
  return items;
}

function readValue(type, reader, context, bitsReader) {
  if (type.kind === "custom") return type.read(reader, context);
  if (type.kind === "nullable") return readValue(type.inner, reader, context, bitsReader);
  if (type.kind === "value") {
    const codec = codecs[type.codec];
    if (!codec) throw new TypeError(`Unknown schema codec: ${type.codec}`);
    return codec.read(reader, context);
  }
  if (type.kind === "recordRef") {
    const target = context.schemas?.[type.name];
    if (!target) throw new TypeError(`Missing record schema: ${type.name}`);
    return target.kind === "optionalRecord" ? readValue(target, reader, context, bitsReader) : readRecord(target, reader, context);
  }
  if (type.kind === "bits") {
    const raw = bitsReader.readField(type.width);
    if (!type.signed || type.width === 0) return raw;
    const sign = 1n << BigInt(type.width - 1);
    return raw & sign ? raw - (sign << 1n) : raw;
  }
  if (type.kind === "record") return readRecord(type, reader, context);
  if (type.kind === "optionalRecord") {
    const presenceRaw = reader.readInt32();
    if (presenceRaw === 0) return { present: false, originalPresent: false, presenceRaw };
    return { ...readRecord({ fields: type.fields }, reader, context), present: true, originalPresent: true, presenceRaw };
  }
  if (type.kind === "array") {
    const { length, dynamicItemCount } = readCollectionHeader(type, reader, context);
    const items = Array.from({ length }, (_, index) => reader.withPath(index, () => {
      context.indexStack.push(index);
      try { return readValue(type.item, reader, context, bitsReader); }
      finally { context.indexStack.pop(); }
    }));
    return type.dynamicCount ? { items, dynamicItemCount } : items;
  }
  throw new TypeError(`Unknown schema type kind: ${type.kind}`);
}

function writeValue(type, writer, data, context, bitsWriter) {
  if (type.kind === "custom") { type.write(writer, data, context); return; }
  if (type.kind === "nullable") {
    if (data == null) throw new TypeError("Null has no serialized representation in this schema");
    writeValue(type.inner, writer, data, context, bitsWriter);
    return;
  }
  if (type.kind === "value") {
    const codec = codecs[type.codec];
    if (!codec) throw new TypeError(`Unknown schema codec: ${type.codec}`);
    codec.write(writer, data, context);
    return;
  }
  if (type.kind === "recordRef") {
    const target = context.schemas?.[type.name];
    if (!target) throw new TypeError(`Missing record schema: ${type.name}`);
    if (target.kind === "optionalRecord") writeValue(target, writer, data, context, bitsWriter);
    else writeRecord(target, writer, data, context);
    return;
  }
  if (type.kind === "bits") { bitsWriter.writeField(type.width, data); return; }
  if (type.kind === "record") { writeRecord(type, writer, data, context); return; }
  if (type.kind === "optionalRecord") {
    const present = Boolean(data?.present);
    writer.writeInt32(present === data?.originalPresent && Number.isInteger(data?.presenceRaw) ? data.presenceRaw : (present ? 1 : 0));
    if (present) writeRecord({ fields: type.fields }, writer, data, context);
    return;
  }
  if (type.kind === "array") {
    const items = writeCollectionHeader(type, writer, data, context);
    items.forEach((item, index) => writer.withPath(index, () => {
      context.indexStack.push(index);
      try { writeValue(type.item, writer, item, context, bitsWriter); }
      finally { context.indexStack.pop(); }
    }));
    return;
  }
  throw new TypeError(`Unknown schema type kind: ${type.kind}`);
}

export function readRecord(schema, reader, context = {}) {
  const result = {};
  const bitReader = new BitFieldReader(reader);
  context.recordStack ??= [];
  context.recordStack.push(result);
  try {
    for (const field of schema.fields) {
      if (!active(field, result, context)) continue;
      const start = reader.offset;
      const path = context.fieldRanges && [...reader.path, field.name].join(".");
      result[field.name] = reader.withPath(field.name, () => readValue(field.type, reader, context, bitReader));
      context.fieldRanges?.push({ start, end: reader.offset, path });
      field.capture?.(result[field.name], result, context);
    }
  } finally { context.recordStack.pop(); }
  return result;
}

export function writeRecord(schema, writer, data, context = {}) {
  const bitWriter = new BitFieldWriter(writer);
  context.recordStack ??= [];
  context.recordStack.push(data);
  try {
    for (const field of schema.fields) {
      if (!active(field, data, context)) continue;
      if (!Object.prototype.hasOwnProperty.call(data, field.name)) throw new TypeError(`Missing schema field: ${field.name}`);
      writer.withPath(field.name, () => writeValue(field.type, writer, data[field.name], context, bitWriter));
    }
  } finally { context.recordStack.pop(); }
}

export function validateSchemaValue(type, value, context = {}) {
  const writer = new BinaryWriter();
  writeValue(type, writer, value, context, new BitFieldWriter(writer));
  return writer.finish();
}

// Save sections are top-level arrays. Keep the cursor, bit stream and root
// context alive across pauses. Nested records use the ordinary schema codecs.
export async function processSections(schema, stream, data, context, checkpoint, writing) {
  const bits = writing ? new BitFieldWriter(stream) : new BitFieldReader(stream);
  context.recordStack = [data];
  try {
    for (const field of schema.fields) {
      const { name, type } = field;
      if (!active(field, data, context)) continue;
      if (writing && !Object.hasOwn(data, name)) throw new TypeError(`Missing schema field: ${name}`);
      stream.path.push(name);
      try {
        if (type.kind !== "array") {
          if (writing) writeValue(type, stream, data[name], context, bits);
          else data[name] = readValue(type, stream, context, bits);
        } else {
          const header = writing ? null : readCollectionHeader(type, stream, context);
          const items = writing ? writeCollectionHeader(type, stream, data[name], context) : new Array(header.length);
          for (let index = 0; index < items.length; index++) {
            stream.withPath(index, () => {
              context.indexStack.push(index);
              try {
                if (writing) writeValue(type.item, stream, items[index], context, bits);
                else items[index] = readValue(type.item, stream, context, bits);
              } finally { context.indexStack.pop(); }
            });
            if ((index & 7) === 7 || index + 1 === items.length) {
              const pause = checkpoint(name, index + 1, items.length);
              if (pause) await pause;
            }
          }
          if (!writing) data[name] = type.dynamicCount ? { items, dynamicItemCount: header.dynamicItemCount } : items;
        }
        if (!writing) field.capture?.(data[name], data, context);
      } finally { stream.path.pop(); }
    }
  } finally { context.recordStack.pop(); }
}
