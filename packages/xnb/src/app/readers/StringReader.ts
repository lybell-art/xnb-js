import { BaseReader, type TypeList } from "@lijspoop/xnb-readers";
import { UTF8Length } from "@lijspoop/xnb-utils";

import type { App } from "../../core.ts";

/**
 * Reader для строк в кодировке UTF‑8 (с префиксом длины в 7‑битном формате).
 */
export class StringReader extends BaseReader {
  // -----------------------------------------------------------------
  // Статические методы, унаследованные от BaseReader
  // -----------------------------------------------------------------

  static override isTypeOf(type: string): boolean {
    return type === this.type();
  }

  static override hasSubType(): boolean {
    return false;
  }

  static override type(): string {
    return "String";
  }

  static override parseTypeList(): TypeList[] {
    return [this.type()];
  }

  // -----------------------------------------------------------------
  // Свойства экземпляра
  // -----------------------------------------------------------------

  override get type(): string {
    return (this.constructor as typeof BaseReader).type();
  }

  /**
   * Строки считаются простым (примитивным) типом, не требующим специального ридера.
   */
  override isValueType(): boolean {
    return true;
  }

  // -----------------------------------------------------------------
  // Чтение / запись
  // -----------------------------------------------------------------

  /**
   * Читает строку из буфера.
   * @param buffer   буфер для чтения
   * @returns прочитанная строка
   */
  override read(
    buffer: App.BufferReader
  ): string {
    const length = buffer.read7BitNumber();
    return buffer.readString(length);
  }

  /**
   * Записывает строку в буфер.
   * @param buffer   буфер для записи
   * @param content  строка
   */
  override write(
    buffer: App.BufferWriter,
    content: string
  ): void {
    const size = UTF8Length(content);
    buffer.write7BitNumber(size);
    buffer.writeString(content);
  }

  /**
   * Возвращает тип ридера в виде строки.
   */
  override toString(): string {
    return this.type;
  }

  override parseTypeList(): TypeList[] {
    return (this.constructor as typeof BaseReader).parseTypeList();
  }
}

export default StringReader