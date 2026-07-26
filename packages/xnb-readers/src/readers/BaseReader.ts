import type { App } from "@lijspoop/xnb";

// Данные экспортируемого ресурса
export interface XnbExport {
  type: string;
  data: unknown;          // бинарные данные, строка и т.п.
  [key: string]: unknown; // дополнительные поля (width, height и пр.)
}

// Объект контента внутри XnbData (может содержать опциональное поле `export`)
export interface XnbContentObject {
  export?: XnbExport;
  [key: string]: unknown;
}

export type TypeList = string | null;

export interface BaseReaderLike {
  new (...args: unknown[]): BaseReader;

  isTypeOf(type: string): boolean;
  hasSubType(): boolean;
  parseTypeList(): TypeList[];
  type(): string;
}

/**
 * Абстрактный базовый класс для всех ридеров.
 * Определяет интерфейс чтения/записи типов в формате XNB.
 */
export abstract class BaseReader {
  // -----------------------------------------------------------------
  // Статические методы (должны быть переопределены в наследниках)
  // -----------------------------------------------------------------

  /** Проверяет, соответствует ли строка типа данному ридеру */
  // deno-lint-ignore no-unused-vars
  static isTypeOf(type: string): boolean {
    return false;
  }

  /** Имеет ли ридер подтип (например, `Nullable<T>`) */
  static hasSubType(): boolean {
    return false;
  }

  /** Список типов, которые обрабатывает этот ридер */
  static parseTypeList(): TypeList[] {
    return [this.type()];
  }

  /**
   * Возвращает имя типа, отсекая суффикс "Reader" от имени класса.
   * Например, `StringReader` → `"String"`.
   */
  static type(): string {
    return this.name.slice(0, -6);
  }

  // -----------------------------------------------------------------
  // Свойства экземпляра
  // -----------------------------------------------------------------

  /** Имя типа (вычисляется динамически по имени класса) */
  get type(): string {
    return (this.constructor as typeof BaseReader).type();
  }

  /**
   * Является ли тип примитивным (value type).
   * Для примитивов не записывается индекс ридера.
   */
  isValueType(): boolean {
    return true;
  }

  // -----------------------------------------------------------------
  // Абстрактные методы чтения/записи
  // -----------------------------------------------------------------

  /**
   * Читает значение из буфера.
   * @param buffer   буфер для чтения
   * @param resolver резолвер для получения других ридеров
   * @returns прочитанное значение
   */
  abstract read(
    buffer: App.BufferReader,
    resolver: App.ReaderResolver,
  ): any;

  /**
   * Записывает значение в буфер.
   * @param buffer   буфер для записи
   * @param content  данные для записи
   * @param resolver резолвер ридеров (может быть null для value‑типов)
   */
  abstract write(
    buffer: App.BufferWriter,
    content: any,
    resolver: App.ReaderResolver | null,
  ): void;

  // -----------------------------------------------------------------
  // Общие методы
  // -----------------------------------------------------------------

  /**
   * Записывает индекс этого ридера в поток (7‑битное кодирование).
   * Используется для непримитивных типов.
   * @param buffer   буфер для записи
   * @param resolver резолвер для получения индекса
   * @throws {Error} если индекс ридера не найден в резолвере
   */
  writeIndex(
    buffer: App.BufferWriter,
    resolver: App.ReaderResolver | null,
  ): void {
    if (resolver == null) return;

    const index = resolver.getIndex(this);
    if (index == null) {
      throw new Error(
        `Не удалось найти индекс ридера "${this.toString()}" в ReaderResolver`,
      );
    }
    buffer.write7BitNumber(index + 1);
  }

  /** Строковое представление ридера (обычно его тип) */
  toString(): string {
    return this.type;
  }

  /** Возвращает список типов, которые поддерживает этот ридер */
  parseTypeList(): TypeList[] {
    return (this.constructor as typeof BaseReader).parseTypeList();
  }
}

export default BaseReader;
