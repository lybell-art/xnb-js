import type { App } from "@lijspoop/xnb";
import BaseReader from "./BaseReader.ts";
import UInt32Reader from "./UInt32Reader.js";

/**
 * Array Reader – читает/пишет массивы элементов произвольного типа.
 * @extends BaseReader
 */
export class ArrayReader extends BaseReader {
  readonly reader: BaseReader;

  // ---------------------------------------------------------------
  // Статические методы
  // ---------------------------------------------------------------

  static override isTypeOf(type: string): boolean {
    return type === "Microsoft.Xna.Framework.Content.ArrayReader";
  }

  static override hasSubType(): boolean {
    return true;
  }

  static override type(): string {
    return "Array";
  }

  // ---------------------------------------------------------------
  // Конструктор
  // ---------------------------------------------------------------

  /**
   * @param reader  ридер для элементов массива
   */
  constructor(reader: BaseReader) {
    super();
    this.reader = reader;
  }

  // ---------------------------------------------------------------
  // Чтение / запись
  // ---------------------------------------------------------------

  /**
   * Читает массив из буфера.
   * @param buffer   буфер для чтения
   * @param resolver резолвер ридеров
   * @returns прочитанный массив
   */
  override read<T>(
    buffer: App.BufferReader,
    resolver: App.ReaderResolver,
  ): T[] {
    const uint32Reader = new UInt32Reader();
    const size = uint32Reader.read(buffer);
    const array: T[] = [];

    for (let i = 0; i < size; i++) {
      const value = this.reader.isValueType()
        ? this.reader.read(buffer, resolver) as T
        : resolver.read<T>(buffer);
      array.push(value);
    }
    return array;
  }

  /**
   * Записывает массив в буфер.
   * @param buffer   буфер для записи
   * @param content  массив для записи
   * @param resolver резолвер ридеров
   */
  override write<T>(
    buffer: App.BufferWriter,
    content: T[],
    resolver: App.ReaderResolver | null,
  ): void {
    this.writeIndex(buffer, resolver);

    const uint32Reader = new UInt32Reader();
    uint32Reader.write(buffer, content.length, null);

    for (let i = 0; i < content.length; i++) {
      this.reader.write(
        buffer,
        content[i],
        this.reader.isValueType() ? null : resolver,
      );
    }
  }

  // ---------------------------------------------------------------
  // Свойства / метаданные
  // ---------------------------------------------------------------

  override isValueType(): boolean {
    return false;
  }

  override get type(): string {
    return `Array<${this.reader.type}>`;
  }

  override parseTypeList(): (string|null)[] {
    const inBlock = this.reader.parseTypeList();
    return [`${this.type}:${inBlock.length}`, ...inBlock];
  }

  override toString(): string {
    return this.type;
  }
}

export default ArrayReader;
