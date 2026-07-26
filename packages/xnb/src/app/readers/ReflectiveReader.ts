import { BaseReader, type TypeList } from "@lijspoop/xnb-readers";
import type { App } from "../../core.ts";

/**
 * Reflective Reader – читает/пишет объекты по схеме.
 */
export class ReflectiveSchemeReader extends BaseReader {
  /** Имя схемы (полное имя типа) */
  private readonly name: string;

  /** Сопоставление имён полей и соответствующих Reader'ов */
  private readonly readers: Map<string, BaseReader>;

  /**
   * @param name    имя типа (может содержать точку)
   * @param readers Map имя_поля → экземпляр BaseReader
   */
  constructor(name: string, readers: Map<string, BaseReader>) {
    super();
    this.name = name;
    this.readers = readers;
  }

  // deno-lint-ignore no-unused-vars
  static override isTypeOf(type: string): boolean {
    return false;
  }

  static override hasSubType(): boolean {
    return false;
  }

  static override type(): string {
    return "ReflectiveScheme";
  }

  /**
   * Читает объект из буфера, используя схему.
   */
  read(
    buffer: App.BufferReader,
    resolver: App.ReaderResolver,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    for (const [key, reader] of this.readers.entries()) {
      if (reader.isValueType()) {
        result[key] = reader.read(buffer, resolver);
      } else if (
        (reader.constructor as typeof BaseReader).type() === "Nullable"
      ) {
        result[key] = reader.read(buffer, resolver);
      } else {
        result[key] = resolver.read<Record<string, unknown>>(buffer);
      }
    }

    return result;
  }

  /**
   * Записывает объект в буфер.
   * @param content  объект, поля которого соответствуют схеме
   */
  write(
    buffer: App.BufferWriter,
    content: Record<string, unknown>,
    resolver: App.ReaderResolver | null,
  ): void {
    buffer.alloc(163518);
    this.writeIndex(buffer, resolver);

    for (const [key, reader] of this.readers.entries()) {
      reader.write(
        buffer,
        content[key] as Record<string, unknown>,
        reader.isValueType() ? null : resolver,
      );
    }
  }

  override writeIndex(
    buffer: App.BufferWriter,
    resolver: App.ReaderResolver | null,
  ): void {
    if (resolver != null) {
      buffer.write7BitNumber(
        Number.parseInt(resolver.getIndex(this) as unknown as string) + 1,
      );
    }
  }

  override isValueType(): boolean {
    return false;
  }

  override get type(): string {
    const reg = /\.([^.]+)$/;
    if (reg.test(this.name)) {
      return this.name.match(reg)![1];
    }
    return this.name;
  }

  override parseTypeList(): TypeList[] {
    const types: TypeList[] = [];

    for (const reader of this.readers.values()) {
      if (!reader.isValueType()) {
        types.push(...reader.parseTypeList());
      }
    }

    types.unshift(this.type);
    return types;
  }

  override toString(): string {
    return `ReflectiveScheme<${this.name}>`;
  }
}

export default ReflectiveSchemeReader