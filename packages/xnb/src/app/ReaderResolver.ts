import { XnbError } from "@lijspoop/xnb-utils";

import type { BaseReader, XnbContentObject } from "@lijspoop/xnb-readers";

import type BufferReader from "./BufferReader.ts";
import type BufferWriter from "./BufferWriter.ts";

/**
 * Распознаёт и вызывает нужный Reader по индексу, прочитанному из буфера.
 */
export class ReaderResolver {
  /** Список доступных ридеров */
  readonly readers: BaseReader[];

  /**
   * @param readers  массив экземпляров BaseReader, порядок важен (индекс определяется расположением)
   */
  constructor(readers: BaseReader[]) {
    this.readers = readers;
  }

  /**
   * Читает следующий объект из буфера: сначала читает 7-битный индекс,
   * затем делегирует соответствующему ридеру.
   * @param buffer  буфер для чтения
   * @returns прочитанное значение (тип зависит от используемого ридера)
   * @throws {XnbError} если индекс выходит за пределы массива ридеров
   */
  read<T>(buffer: BufferReader): T {
    const index = buffer.read7BitNumber() - 1;
    const reader = this.readers[index];

    if (reader == null) {
      throw new XnbError(
        `Invalid reader index ${index} | pos: ${
          buffer.bytePosition.toString(16)
        }`,
      );
    }

    return reader.read(buffer, this) as T;
  }

  /**
   * Записывает объект в буфер, используя первый ридер из списка.
   * (В оригинальной логике всегда используется readers[0] — вероятно,
   *  Resolver хранит только один reader или это частный случай.)
   * @param buffer   буфер для записи
   * @param content  данные для сериализации
   */
  write(buffer: BufferWriter, content: XnbContentObject): void {
    this.readers[0].write(buffer, content, this);
  }

  /**
   * Возвращает индекс ридера в массиве `readers`.
   * Сравнение производится по строковому представлению (`toString()`).
   * @param reader  экземпляр ридера
   * @returns индекс или `undefined`, если ридер не найден
   */
  getIndex(reader: BaseReader): number | undefined {
    for (let i = 0, len = this.readers.length; i < len; i++) {
      if (reader.toString() === this.readers[i].toString()) {
        return i;
      }
    }
    return undefined; // явно указываем, что может не найтись
  }
}

export default ReaderResolver;
