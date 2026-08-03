import {
  Presser,
  compressBound as LZ4_compressBound,
  compressSingleBlock as LZ4_compressBlock,
  decompressBlock as LZ4_decompressBlock,
} from "./decompressor/index.ts";

import { BufferReader, BufferWriter } from "./index.ts";
import { XnbData } from "./index.ts";
import type { XnbContentObject, XnbHeader, XnbReaderInfo } from "./index.ts";
import { ReaderResolver } from "./ReaderResolver.ts";
import { getGlobalRegistry, type PluginRegistry } from "./PluginRegistry.ts";
import { Debug, XnbError, UTF8Length } from "@lijspoop/xnb-utils";

const HIDEF_MASK = 0x1;
const COMPRESSED_LZ4_MASK = 0x40;
const COMPRESSED_LZX_MASK = 0x80;
const XNB_COMPRESSED_PROLOGUE_SIZE = 14;

export class XnbConverter {
  target: string = "";
  formatVersion: number = 0;
  hidef: boolean = false;
  compressed: number = 0;
  compressionType: number = 0;
  buffer: BufferReader | null = null;
  fileSize: number = 0;
  sharedResources: unknown[] = [];

  private registry: PluginRegistry;

  constructor(registry?: PluginRegistry) {
    this.registry = registry ?? getGlobalRegistry();
  }

  private _timers: Record<string, number> = {};

  private _startTimer(label: string): void {
    this._timers[label] = typeof performance !== "undefined"
      ? performance.now()
      : Date.now();
  }

  private _endTimer(label: string): void {
    const start = this._timers[label];
    if (start !== undefined) {
      const now = typeof performance !== "undefined"
        ? performance.now()
        : Date.now();
      Debug(`⏱ ${label}: ${(now - start).toFixed(2)} ms`);
      delete this._timers[label];
    }
  }

  /** Синхронная загрузка XNB (только если ридеры синхронные) */
  load(arrayBuffer: ArrayBuffer): XnbData {
    return this._loadInternal(arrayBuffer, false) as XnbData;
  }

  /** Асинхронная загрузка XNB (поддерживает асинхронные ридеры) */
  async loadAsync(arrayBuffer: ArrayBuffer): Promise<XnbData> {
    return this._loadInternal(arrayBuffer, true) as Promise<XnbData>;
  }

  private _loadInternal(
    arrayBuffer: ArrayBuffer,
    asyncMode: boolean
  ): XnbData | Promise<XnbData> {
    this.buffer = new BufferReader(arrayBuffer);
    this._startTimer("Header validation");
    this._validateHeader();
    this._endTimer("Header validation");

    this.fileSize = this.buffer.readUInt32();
    if (this.buffer.size !== this.fileSize) {
      throw new XnbError("XNB file has been truncated!");
    }

    if (this.compressed) {
      const decompressedSize = this.buffer.readUInt32();
      this._startTimer(`Decompression (${this.compressionType === COMPRESSED_LZX_MASK ? "LZX" : "LZ4"})`);
      if (this.compressionType === COMPRESSED_LZX_MASK) {
        const compressedTodo = this.fileSize - XNB_COMPRESSED_PROLOGUE_SIZE;
        const decompressed = Presser.decompress(this.buffer, compressedTodo, decompressedSize);
        this.buffer.copyFrom(decompressed, XNB_COMPRESSED_PROLOGUE_SIZE, 0, decompressedSize);
      } else if (this.compressionType === COMPRESSED_LZ4_MASK) {
        const compressedSize = this.fileSize - XNB_COMPRESSED_PROLOGUE_SIZE;
        const trimmedArray = new Uint8Array(this.buffer.buffer, XNB_COMPRESSED_PROLOGUE_SIZE, compressedSize);
        const decompressed = new Uint8Array(decompressedSize);
        LZ4_decompressBlock(trimmedArray, decompressed);
        this.buffer.copyFrom(decompressed, XNB_COMPRESSED_PROLOGUE_SIZE, 0, decompressedSize);
      }
      this._endTimer(`Decompression (${this.compressionType === COMPRESSED_LZX_MASK ? "LZX" : "LZ4"})`);
      this.buffer.bytePosition = XNB_COMPRESSED_PROLOGUE_SIZE;
    }

    // Таблица ридеров
    this._startTimer("Reader table deserialization");
    const count = this.buffer.read7BitNumber();
    const stringDef = this.registry.resolveSimple("String")!;
    const readers: { type: string; version: number }[] = [];
    for (let i = 0; i < count; i++) {
      const type = stringDef.read(this.buffer, null!) as string;
      const version = this.buffer.readInt32();
      readers.push({ type, version });
    }
    Debug(readers.map(r => this.registry.simplifyType(r.type)).join(", "));

    const readerEntries = readers.map(({ type }) => {
      const def = this.registry.resolveReader(type);
      if (!def) throw new XnbError(`Unknown reader type: ${type}`);
      return { fullType: type, definition: def };
    });
    this._endTimer("Reader table deserialization");

    // Shared resources
    const shared = this.buffer.read7BitNumber();
    if (shared !== 0) {
      throw new XnbError(`Unexpected (${shared}) shared resources.`);
    }

    this._startTimer("Content deserialization");
    const resolver = new ReaderResolver(readerEntries, this.registry);

    if (asyncMode) {
      return resolver.readAsync<XnbContentObject>(this.buffer).then(content => {
        this._endTimer("Content deserialization");
        return new XnbData(
          {
            target: this.target,
            formatVersion: this.formatVersion,
            hidef: this.hidef,
            compressed: this.compressed,
          },
          readers,
          content,
        );
      });
    } else {
      const content = resolver.readSync<XnbContentObject>(this.buffer);
      this._endTimer("Content deserialization");
      return new XnbData(
        {
          target: this.target,
          formatVersion: this.formatVersion,
          hidef: this.hidef,
          compressed: this.compressed,
        },
        readers,
        content,
      );
    }
  }

  convert(json: {
    header: XnbHeader;
    readers: XnbReaderInfo[];
    content: XnbContentObject;
  }): ArrayBuffer {
    const buffer = new BufferWriter(64 * 1024);
    const { target, formatVersion, hidef, compressed } = json.header;

    this.target = target;
    this.formatVersion = formatVersion;
    this.hidef = hidef;

    const lz4Compression =
      target === "a" || target === "i" || (compressed & COMPRESSED_LZ4_MASK) !== 0;
    this.compressed = Number(lz4Compression);

    // Заголовок
    buffer.writeString("XNB");
    buffer.writeString(target);
    buffer.writeByte(formatVersion);
    buffer.writeByte((hidef ? HIDEF_MASK : 0) | (lz4Compression ? COMPRESSED_LZ4_MASK : 0));
    buffer.writeUInt32(0); // placeholder
    if (lz4Compression) buffer.writeUInt32(0);

    // Таблица ридеров
    buffer.write7BitNumber(json.readers.length);
    const stringDef = this.registry.resolveSimple("String")!;
    for (const reader of json.readers) {
      const def = this.registry.resolveReader(reader.type);
      if (!def) throw new XnbError(`Unknown reader type: ${reader.type}`);
      stringDef.write(buffer, reader.type, null!);
      buffer.writeUInt32(reader.version);
    }

    // Shared resources
    buffer.write7BitNumber(0);

    // Контент
    const readerEntries = json.readers.map(r => ({
      fullType: r.type,
      definition: this.registry.resolveReader(r.type)!,
    }));
    const resolver = new ReaderResolver(readerEntries, this.registry);
    resolver.write(buffer, json.content);

    buffer.trim();

    if (lz4Compression) {
      const fileSize = buffer.bytePosition;
      const trimmedArray = new Uint8Array(
        buffer.buffer,
        XNB_COMPRESSED_PROLOGUE_SIZE,
        fileSize - XNB_COMPRESSED_PROLOGUE_SIZE,
      );
      let compressedSize = LZ4_compressBound(trimmedArray.length);
      const compressed = new Uint8Array(compressedSize);
      compressedSize = LZ4_compressBlock(trimmedArray, compressed);

      buffer.bytePosition = 6;
      buffer.writeUInt32(XNB_COMPRESSED_PROLOGUE_SIZE + compressedSize);
      buffer.writeUInt32(trimmedArray.length);
      buffer.concat(compressed.subarray(0, compressedSize));

      return buffer.buffer.slice(0, XNB_COMPRESSED_PROLOGUE_SIZE + compressedSize);
    }

    const fileSize = buffer.bytePosition;
    buffer.bytePosition = 6;
    buffer.writeUInt32(fileSize);
    return buffer.buffer;
  }

  private _validateHeader(): void {
    if (!this.buffer) throw new XnbError("Buffer is null");

    const magic = this.buffer.readString(3);
    if (magic !== "XNB") {
      throw new XnbError(`Invalid file magic found, expecting "XNB", found "${magic}"`);
    }

    this.target = this.buffer.readString(1).toLowerCase();
    this.formatVersion = this.buffer.readByte();
    const flags = this.buffer.readByte();

    this.hidef = (flags & HIDEF_MASK) !== 0;
    this.compressed = Number(
      (flags & COMPRESSED_LZX_MASK) !== 0 || (flags & COMPRESSED_LZ4_MASK) !== 0
    );
    this.compressionType = (flags & COMPRESSED_LZX_MASK) !== 0
      ? COMPRESSED_LZX_MASK
      : (flags & COMPRESSED_LZ4_MASK) !== 0
      ? COMPRESSED_LZ4_MASK
      : 0;
  }
}

export default XnbConverter;