import type { BaseReader, BaseReaderLike, TypeList } from "@lijspoop/xnb-readers";

import { XnbError } from "@lijspoop/xnb-utils";

import ReflectiveReader from "./ReflectiveReader.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Извлекает содержимое первой пары внешних квадратных скобок,
 * учитывая вложенность. Возвращает массив из одной строки (внутренности),
 * либо пустой массив, если скобки не найдены.
 */
function removeExternBracket(str: string): string[] {
  const bracketStack: number[] = [];
  const result: string[] = [];

  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (c === "[") {
      bracketStack.push(i);
    } else if (c === "]") {
      const startPoint = bracketStack.pop();
      if (startPoint === undefined) throw new Error("Invalid Bracket Form!");
      if (bracketStack.length === 0) {
        result.push(str.slice(startPoint + 1, i));
      }
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// TypeReader
// ---------------------------------------------------------------------------

export class TypeReader {
  /** Коллекция классов ридеров: "StringReader" -> class StringReaderCore */
  static readers: Record<string, BaseReaderLike> = {};

  /**
   * Пользовательские схемы.
   * До преобразования – plain object, после – Map<string, BaseReader>.
   */
  static schemes: Record<string, Map<string, BaseReaderLike> | object> = {};

  /** Имена перечислений, которые обрабатываются как int32 */
  static enumList: Set<string> = new Set();

  // -----------------------------------------------------------------------
  // Управление ридерами и схемами
  // -----------------------------------------------------------------------

  static setReaders(readers: Record<string, BaseReaderLike>): void {
    TypeReader.readers = { ...readers };
  }

  static addReaders(readers: Record<string, BaseReaderLike>): void {
    TypeReader.readers = { ...TypeReader.readers, ...readers };
  }

  static setSchemes(schemes: Record<string, object>): void {
    TypeReader.schemes = { ...schemes };
  }

  static addSchemes(schemes: Record<string, object>): void {
    TypeReader.schemes = { ...TypeReader.schemes, ...schemes };
  }

  static setEnum(enumList: string[]): void {
    TypeReader.enumList.clear();
    for (const id of enumList) TypeReader.enumList.add(id);
  }

  static addEnum(enumList: string[]): void {
    for (const id of enumList) TypeReader.enumList.add(id);
  }

  // -----------------------------------------------------------------------
  // Упрощение имён типов
  // -----------------------------------------------------------------------

  /**
   * Пытается упростить тип, используя конкретный класс ридера.
   * @returns упрощённая строка или null, если ридер не подходит.
   */
  private static makeSimplied(
    type: string,
    reader: typeof BaseReader
  ): string | null {
    const simple = type.split(/`|,/)[0];
    if (reader.isTypeOf(simple)) {
      if (reader.hasSubType()) {
        const subtypes = TypeReader.parseSubtypes(type).map((t) =>
          TypeReader.simplifyType(t)
        );
        return `${reader.type()}<${subtypes.join(",")}>`;
      }
      return reader.type();
    }
    return null;
  }

  /**
   * Упрощает имя типа, которое оказалось рефлективным (схема).
   */
  private static simplifyReflectiveType(subType: string): string {
    const simple = subType.split(/`|,/)[0];
    for (const reader of Object.values(TypeReader.readers)) {
      if (reader.isTypeOf(simple)) return reader.type();
    }
    if (Object.prototype.hasOwnProperty.call(TypeReader.schemes, simple))
      return `ReflectiveScheme<${simple}>`;

    throw new XnbError(
      `Non-implemented scheme found, cannot resolve scheme "${simple}", "${subType}".`
    );
  }

  /**
   * Преобразует полное имя типа из XNB в упрощённое.
   */
  static simplifyType(type: string): string {
    const simple = type.split(/`|,/)[0];
    const isArray = simple.endsWith("[]");

    if (isArray) {
      return `Array<${TypeReader.simplifyType(simple.slice(0, -2))}>`;
    }

    if (simple === "Microsoft.Xna.Framework.Content.ReflectiveReader") {
      return TypeReader.simplifyReflectiveType(
        TypeReader.parseSubtypes(type)[0]
      );
    }

    for (const reader of Object.values(TypeReader.readers)) {
      const result = TypeReader.makeSimplied(type, reader);
      if (result !== null) return result;
    }

    if (Object.prototype.hasOwnProperty.call(TypeReader.schemes, simple)) {
      return `ReflectiveScheme<${simple}>`;
    }

    if (TypeReader.enumList.has(simple)) return "Int32";

    throw new XnbError(
      `Non-implemented type found, cannot resolve type "${simple}", "${type}".`
    );
  }

  // -----------------------------------------------------------------------
  // Разбор подтипов
  // -----------------------------------------------------------------------

  /**
   * Извлекает подтипы из строки вида "Dictionary`2[[KeyType],[ValueType]]".
   * @returns массив строк с подтипами.
   */
  static parseSubtypes(type: string): string[] {
    const subtype = type.slice(type.search("`") + 1);
    // `count` (первый символ) нам не нужен, но оставлен для совместимости
    const content = removeExternBracket(subtype)[0];
    return removeExternBracket(content);
  }

  // -----------------------------------------------------------------------
  // Информация о типе
  // -----------------------------------------------------------------------

  /**
   * Разбирает упрощённое имя типа на главный тип и подтипы.
   */
  static getTypeInfo(typeString: string): {
    type: string;
    subtypes: string[];
  } {
    const mainTypeMatch = typeString.match(/[^<]+/);
    if (!mainTypeMatch) throw new XnbError(`Invalid type string: ${typeString}`);
    const mainType = mainTypeMatch[0];
    const subtypesMatch = typeString.match(/<(.+)>/);
    const subtypes = subtypesMatch
      ? subtypesMatch[1].split(",").map((t) => t.trim())
      : [];
    return { type: mainType, subtypes };
  }

  // -----------------------------------------------------------------------
  // Получение ридеров
  // -----------------------------------------------------------------------

  static getReaderTypeList(typeString: string): TypeList[] {
    const reader = TypeReader.getReader(typeString);
    return reader.parseTypeList();
  }

  /**
   * Создаёт экземпляр ридера по упрощённому имени типа.
   */
  static getReader(typeString: string): BaseReader {
    const { type, subtypes } = TypeReader.getTypeInfo(typeString);

    if (type === "ReflectiveScheme") {
      return makeReflectiveReader(subtypes[0]);
    }

    const resolvedSubtypes: BaseReader[] = subtypes.map((st) =>
      TypeReader.getReader(st)
    );

    const readerClassKey = `${type}Reader`;
    if (Object.prototype.hasOwnProperty.call(TypeReader.readers, readerClassKey)) {
      const ReaderClass = TypeReader.readers[readerClassKey];
      return new ReaderClass(...resolvedSubtypes);
    }

    if (Object.prototype.hasOwnProperty.call(TypeReader.schemes, type)) {
      return makeReflectiveReader(type);
    }

    throw new XnbError(
      `Invalid reader type "${typeString}" passed, unable to resolve!`
    );
  }

  /**
   * Возвращает класс ридера по его полному имени (например "ListReader").
   */
  static getReaderClass(className: string): BaseReaderLike {
    if (Object.prototype.hasOwnProperty.call(TypeReader.readers, className)) {
      return TypeReader.readers[className];
    }
    throw new XnbError(
      `There is no "${className}" class in reader list!`
    );
  }

  /**
   * Создаёт экземпляр ридера по сырому (полному) имени типа из XNB.
   */
  static getReaderFromRaw(rawType: string): BaseReader {
    const simplified = TypeReader.simplifyType(rawType);
    return TypeReader.getReader(simplified);
  }
}

// ---------------------------------------------------------------------------
// Reflective Scheme Reader helpers
// ---------------------------------------------------------------------------

function makeReflectiveReader(className: string): ReflectiveReader {
  if (!Object.prototype.hasOwnProperty.call(TypeReader.schemes, className)) {
    throw new XnbError(`Unsupported scheme : ${className}`);
  }
  let scheme = TypeReader.schemes[className];

  if (!(scheme instanceof Map)) {
    const converted = convertSchemeToReader(scheme as object);
    TypeReader.schemes[className] = converted;
    scheme = converted;
  }

  return new ReflectiveReader(className, scheme as Map<string, BaseReader>);
}

function convertSchemeEntryToReader(entry: unknown): BaseReader {
  if (typeof entry === "string") {
    return TypeReader.getReader(entry);
  }

  if (Array.isArray(entry)) {
    const ListReaderClass = TypeReader.getReaderClass("ListReader");
    return new ListReaderClass(convertSchemeEntryToReader(entry[0]));
  }

  if (typeof entry === "object" && entry !== null) {
    const keys = Object.keys(entry);
    if (keys.length === 1) {
      const DictionaryReaderClass = TypeReader.getReaderClass("DictionaryReader");
      const [key, value] = Object.entries(entry)[0];
      return new DictionaryReaderClass(
        convertSchemeEntryToReader(key),
        convertSchemeEntryToReader(value)
      );
    } else if (keys.length > 1) {
      // вложенная схема с несколькими полями → создаём ReflectiveReader
      const subScheme = convertSchemeToReader(entry as object);
      return new ReflectiveReader("", subScheme);   // пустая строка как имя (вложенная схема анонимна)
    }
  }

  throw new XnbError(`Invalid Scheme entry to convert! : ${entry}`);
}

function convertSchemeToReader(scheme: object): Map<string, BaseReader> {
  const result = new Map<string, BaseReader>();
  for (const [key, type] of Object.entries(scheme)) {
    let reader = convertSchemeEntryToReader(type);
    let actualKey = key;

    if (key.startsWith("$")) {
      actualKey = key.slice(1);
      try {
        const NullableReaderClass = TypeReader.readers["NullableReader"];
        reader = new NullableReaderClass(reader);
      } catch {
        throw new XnbError("There is no NullableReader from reader list!");
      }
    }
    result.set(actualKey, reader);
  }
  return result;
}

export default TypeReader;