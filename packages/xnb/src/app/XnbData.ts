// Типы для заголовка XNB
export interface XnbHeader {
  target: string;          // 'w', 'm', 'x', 'a', 'i'
  formatVersion: number;  // 3, 4, 5
  hidef: boolean;
  compressed: number;      // флаги сжатия (0, 0x40, 0x80)
}

// Информация о ридере (как хранится в XNB файле)
export interface XnbReaderInfo {
  type: string;
  version: number;
}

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

/**
 * Сопоставляет расширение файла с внутренним типом данных XNB.
 */
function extensionToDatatype(
  extension: string,
  customDatatype?: string,
): string {
  if (customDatatype) return customDatatype;

  switch (extension) {
    case "json":  return "JSON";
    case "yaml": return "yaml";
    case "png":  return "Texture2D";
    case "cso":  return "Effect";
    case "tbin": return "TBin";
    case "xml":  return "BmFont";
  }
  return "Others";
}

/**
 * Контейнер для экспортированного контента (результат распаковки).
 */
export class XnbContent {
  /** Тип данных (JSON, yaml, Texture2D, ...) */
  readonly type: string;
  /** Сами данные (строка, ArrayBuffer, Uint8Array и т.д.) */
  readonly content: unknown;

  /**
   * @param data Данные контента
   * @param ext  Расширение файла (определяет тип)
   */
  constructor(data: unknown, ext: string) {
    this.type = extensionToDatatype(ext);
    this.content = data;
  }
}

/**
 * Полное представление распакованного XNB файла.
 * Хранит заголовок, список ридеров и содержимое.
 */
export class XnbData {
  readonly header: XnbHeader;
  readonly readers: XnbReaderInfo[];
  /** Корневой объект контента (может содержать поле `export`) */
  content: XnbContentObject;

  /**
   * @param header   Параметры заголовка XNB
   * @param readers  Массив информации о ридерах
   * @param content  Распарсенный контент
   */
  constructor(
    header: XnbHeader,
    readers: XnbReaderInfo[],
    content: XnbContentObject,
  ) {
    const { target, formatVersion, hidef, compressed } = header;
    this.header = { target, formatVersion, hidef, compressed };
    this.readers = readers;
    this.content = content;
  }

  /** Человекочитаемое название целевой платформы */
  get target(): string {
    switch (this.header?.target) {
      case 'w': return "Microsoft Windows";
      case 'm': return "Windows Phone 7";
      case 'x': return "Xbox 360";
      case 'a': return "Android";
      case 'i': return "iOS";
      default:  return "Unknown";
    }
  }

  /** Человекочитаемая версия формата XNB */
  get formatVersion(): string {
    switch (this.header?.formatVersion) {
      case 0x3: return "XNA Game Studio 3.0";
      case 0x4: return "XNA Game Studio 3.1";
      case 0x5: return "XNA Game Studio 4.0";
      default:  return "Unknown";
    }
  }

  /** Признак HiDef профиля */
  get hidef(): boolean {
    return !!this.header?.hidef;
  }

  /** Было ли включено сжатие */
  get compressed(): boolean {
    return !!this.header?.compressed;
  }

  /**
   * Возвращает тип экспортированного контента (если есть `export`)
   * или "JSON", если `export` отсутствует.
   */
  get contentType(): string {
    const raw = this.content.export;
    if (raw !== undefined) return raw.type;
    return "JSON";
  }

  /**
   * Возвращает сырые данные экспортированного контента.
   * Если `export` отсутствует, сериализует весь `this.content` в JSON,
   * заменяя поле `export` на его тип.
   */
  get rawContent(): unknown {
    const raw = this.content.export;
    if (raw !== undefined) return raw.data;

    // JSON-сериализация с заменой export на строку типа
    return JSON.stringify(
      this.content,
      (key, value) => {
        if (key === "export") return (value as XnbExport).type;
        return value;
      },
      4,
    );
  }

  /** Полная сериализация объекта в JSON (удобно для отладки) */
  stringify(): string {
    return JSON.stringify(
      {
        header: this.header,
        readers: this.readers,
        content: this.content,
      },
      null,
      4,
    );
  }

  toString(): string {
    return this.stringify();
  }
}

export default { XnbContent, XnbData }