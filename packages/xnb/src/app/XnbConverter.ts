import Presser from "./decompressor/LZXDecompressor.ts";
import {
  compressBound as LZ4_compressBound,
  compressSingleBlock as LZ4_compressBlock,
  decompressBlock as LZ4_decompressBlock,
} from "./decompressor/Lz4.ts";

import {
  BufferReader,
  BufferWriter,
  ReaderResolver,
  Readers,
  XnbData,
  type XnbHeader,
  type XnbReaderInfo,
} from "./index.ts";

import { Debug, XnbError } from "@lijspoop/xnb-utils";
import type { BaseReader, XnbContentObject } from "@lijspoop/xnb-readers";

// ---------------------------------------------------------------------------
// Константы
// ---------------------------------------------------------------------------

const HIDEF_MASK = 0x1;
const COMPRESSED_LZ4_MASK = 0x40;
const COMPRESSED_LZX_MASK = 0x80;
const XNB_COMPRESSED_PROLOGUE_SIZE = 14;

// ---------------------------------------------------------------------------
// XnbConverter
// ---------------------------------------------------------------------------

export class XnbConverter {
  /** Целевая платформа */
  target: string = "";
  /** Версия формата */
  formatVersion: number = 0;
  /** HiDef / Reach */
  hidef: boolean = false;
  /** Флаг сжатия (числовой) */
  compressed: number = 0;
  /** Тип сжатия (0 / LZ4 / LZX) */
  compressionType: number = 0;
  /** Буфер чтения */
  buffer: BufferReader | null = null;
  /** Размер файла */
  fileSize: number = 0;
  /** Экземпляры ридеров */
  readers: BaseReader[] = [];
  /** Общие ресурсы (не используется) */
  sharedResources: unknown[] = [];

  // ---------------------------------------------------------------
  // Загрузка (распаковка)
  // ---------------------------------------------------------------

  load(arrayBuffer: ArrayBufferLike): XnbData {
    this.buffer = new BufferReader(arrayBuffer);
    this._validateHeader();

    this.fileSize = this.buffer.readUInt32();
    if (this.buffer.size !== this.fileSize) {
      throw new XnbError("XNB file has been truncated!");
    }
    Debug(`File size: ${this.fileSize} bytes.`);

    if (this.compressed) {
      const decompressedSize = this.buffer.readUInt32();
      Debug(`Uncompressed size: ${decompressedSize} bytes.`);

      if (this.compressionType === COMPRESSED_LZX_MASK) {
        const compressedTodo = this.fileSize - XNB_COMPRESSED_PROLOGUE_SIZE;
        const decompressed = Presser.decompress(
          this.buffer,
          compressedTodo,
          decompressedSize,
        );
        this.buffer.copyFrom(
          decompressed,
          XNB_COMPRESSED_PROLOGUE_SIZE,
          0,
          decompressedSize,
        );
      } else if (this.compressionType === COMPRESSED_LZ4_MASK) {
        // Прямой доступ к сжатым данным без копирования
        const compressedSize = this.fileSize - XNB_COMPRESSED_PROLOGUE_SIZE;
        const trimmedArray = new Uint8Array(
          this.buffer.buffer as ArrayBuffer,
          XNB_COMPRESSED_PROLOGUE_SIZE,
          compressedSize,
        );
        const decompressed = new Uint8Array(decompressedSize);
        LZ4_decompressBlock(trimmedArray, decompressed);
        this.buffer.copyFrom(
          decompressed,
          XNB_COMPRESSED_PROLOGUE_SIZE,
          0,
          decompressedSize,
        );
      }

      // Устанавливаем позицию на начало распакованного содержимого
      this.buffer.bytePosition = XNB_COMPRESSED_PROLOGUE_SIZE;
    }

    Debug(`Reading from byte position: ${this.buffer.bytePosition}`);

    // Таблица ридеров
    const count = this.buffer.read7BitNumber();
    Debug(`Readers: ${count}`);
    Debug(this.buffer.buffer);

    const stringReader = new Readers.StringReader();
    const readers: { type: string; version: number }[] = [];
    for (let i = 0; i < count; i++) {
      const type = stringReader.read(this.buffer);
      const version = this.buffer.readInt32();
      readers.push({ type, version });
    }
    Debug(readers.map(({ type }) => Readers.TypeReader.simplifyType(type)));

    this.readers = readers.map(({ type }) =>
      Readers.TypeReader.getReaderFromRaw(type)
    );

    // Общие ресурсы
    const shared = this.buffer.read7BitNumber();
    Debug(`Shared Resources: ${shared}`);
    if (shared !== 0) {
      throw new XnbError(`Unexpected (${shared}) shared resources.`);
    }

    // Контент
    const content = new ReaderResolver(this.readers);
    const result = content.read<XnbContentObject>(this.buffer);

    return new XnbData(
      {
        target: this.target,
        formatVersion: this.formatVersion,
        hidef: this.hidef,
        compressed: this.compressed,
      },
      readers,
      result,
    );
  }

  // ---------------------------------------------------------------
  // Сохранение (упаковка)
  // ---------------------------------------------------------------

  convert(json: {
    header: XnbHeader;
    readers: XnbReaderInfo[];
    content: XnbContentObject;
  }): ArrayBuffer {
    // Начальный размер буфера с запасом (эвристика)
    const buffer = new BufferWriter(64 * 1024); // 64 KB

    const {
      target,
      formatVersion,
      hidef,
      compressed,
    } = json.header;

    this.target = target;
    this.formatVersion = formatVersion;
    this.hidef = hidef;

    const lz4Compression =
      target === "a" ||
      target === "i" ||
      (compressed & COMPRESSED_LZ4_MASK) !== 0;
    this.compressed = Number(lz4Compression);

    // Заголовок
    buffer.writeString("XNB");
    buffer.writeString(target);
    buffer.writeByte(formatVersion);
    buffer.writeByte(
      (hidef ? HIDEF_MASK : 0) |
        (lz4Compression ? COMPRESSED_LZ4_MASK : 0),
    );

    // Временный размер файла (перезапишем позже)
    buffer.writeUInt32(0);
    if (lz4Compression) {
      buffer.writeUInt32(0);
    }

    Debug("Header data written successfully!");

    // Таблица ридеров
    buffer.write7BitNumber(json.readers.length);

    const stringReader = new Readers.StringReader();
    for (const reader of json.readers) {
      const readerInstance = Readers.TypeReader.getReaderFromRaw(reader.type);
      this.readers.push(readerInstance);
      stringReader.write(buffer, reader.type);
      buffer.writeUInt32(reader.version);
    }

    console.log("Reader table:");
    this.readers.forEach((r, i) =>
      console.log(`  ${i}: ${r.type} → toString: ${r.toString()}`)
    );
    Debug("Reader data written successfully!");

    // Общие ресурсы (всегда 0)
    buffer.write7BitNumber(0);

    // Контент
    const content = new ReaderResolver(this.readers);
    content.write(buffer, json.content);

    Debug("Content data written successfully!");

    buffer.trim();

    if (lz4Compression) {
      // Прямой доступ к несжатым данным для сжатия LZ4
      const fileSize = buffer.bytePosition;
      const trimmedArray = new Uint8Array(
        buffer.buffer as ArrayBuffer,
        XNB_COMPRESSED_PROLOGUE_SIZE,
        fileSize - XNB_COMPRESSED_PROLOGUE_SIZE,
      );

      let compressedSize = LZ4_compressBound(trimmedArray.length);
      const compressed = new Uint8Array(compressedSize);
      compressedSize = LZ4_compressBlock(trimmedArray, compressed);

      // Запись реальных размеров
      buffer.bytePosition = 6;
      buffer.writeUInt32(XNB_COMPRESSED_PROLOGUE_SIZE + compressedSize);
      buffer.writeUInt32(trimmedArray.length);

      buffer.concat(compressed.subarray(0, compressedSize));

      return buffer.buffer.slice(
        0,
        XNB_COMPRESSED_PROLOGUE_SIZE + compressedSize,
      );
    }

    // Без сжатия — обновить размер файла
    const fileSize = buffer.bytePosition;
    buffer.bytePosition = 6;
    buffer.writeUInt32(fileSize);

    return buffer.buffer;
  }

  // ---------------------------------------------------------------
  // Валидация заголовка
  // ---------------------------------------------------------------

  private _validateHeader(): void {
    if (this.buffer === null) {
      throw new XnbError("Buffer is null");
    }

    const magic = this.buffer.readString(3);
    if (magic !== "XNB") {
      throw new XnbError(
        `Invalid file magic found, expecting "XNB", found "${magic}"`,
      );
    }
    Debug("Valid XNB magic found!");

    this.target = this.buffer.readString(1).toLowerCase();
    switch (this.target) {
      case "w":
        Debug("Target platform: Microsoft Windows");
        break;
      case "m":
        Debug("Target platform: Windows Phone 7");
        break;
      case "x":
        Debug("Target platform: Xbox 360");
        break;
      case "a":
        Debug("Target platform: Android");
        break;
      case "i":
        Debug("Target platform: iOS");
        break;
      default:
        Debug(`Invalid target platform "${this.target}" found.`);
        break;
    }

    this.formatVersion = this.buffer.readByte();
    switch (this.formatVersion) {
      case 0x3:
        Debug("XNB Format Version: XNA Game Studio 3.0");
        break;
      case 0x4:
        Debug("XNB Format Version: XNA Game Studio 3.1");
        break;
      case 0x5:
        Debug("XNB Format Version: XNA Game Studio 4.0");
        break;
      default:
        console.warn(
          `XNB Format Version 0x${this.formatVersion.toString(16)} unknown.`,
        );
        break;
    }

    const flags = this.buffer.readByte();
    this.hidef = (flags & HIDEF_MASK) !== 0;
    this.compressed = Number(
      (flags & COMPRESSED_LZX_MASK) !== 0 ||
        (flags & COMPRESSED_LZ4_MASK) !== 0,
    );

    this.compressionType = (flags & COMPRESSED_LZX_MASK) !== 0
      ? COMPRESSED_LZX_MASK
      : (flags & COMPRESSED_LZ4_MASK) !== 0
      ? COMPRESSED_LZ4_MASK
      : 0;

    Debug(`Content: ${this.hidef ? "HiDef" : "Reach"}`);
    Debug(
      `Compressed: ${this.compressed}, ${
        this.compressionType === COMPRESSED_LZX_MASK ? "LZX" : "LZ4"
      }`,
    );
  }
}

export default XnbConverter;