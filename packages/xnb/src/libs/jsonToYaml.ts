/**
 * Типизированная версия утилит для работы с YAML-подобным форматом,
 * расширенным тегами `#!type`.
 *
 * Основано на коде из https://github.com/draivin/XNBNode
 */

// ---------------------------------------------------------------------------
// Вспомогательные типы
// ---------------------------------------------------------------------------

/** Объект, помеченный типом (используется внутри XNB/YAML) */
interface TypedData<T = unknown> {
  type: string;
  data: T;
}

/**
 * Проверяет, является ли переданный объект типизированным контейнером
 * (имеет поля `type` и `data`).
 */
function isTypeObject(obj: unknown): obj is TypedData {
  return (
    typeof obj === "object" &&
    obj !== null &&
    Object.prototype.hasOwnProperty.call(obj, "type") &&
    Object.prototype.hasOwnProperty.call(obj, "data")
  );
}

// ---------------------------------------------------------------------------
// Сериализация (JSON → YAML)
// ---------------------------------------------------------------------------

/**
 * Рекурсивно преобразует значение в YAML-подобную строку.
 *
 * @param obj         значение для сериализации
 * @param gap         строка, используемая для одного уровня отступа
 * @param indentation текущий уровень отступа (начинается с -1 у `preStringify`)
 */
function stringify(obj: unknown, gap: string, indentation: number): string {
  // Типизированный объект
  if (isTypeObject(obj)) {
    const inner = stringify(obj.data, gap, indentation);
    if (inner.includes("\n")) {
      return " #!" + obj.type + inner;
    } else {
      return inner + " #!" + obj.type;
    }
  }

  // Обычный объект или массив
  if (typeof obj === "object" && obj !== null) {
    const isArray = Array.isArray(obj);
    const keys = Object.keys(obj);

    if (keys.length === 0) {
      return isArray ? "[]" : "{}";
    }

    let str = "\n";
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        str += gap.repeat(indentation + 1);
        if (isArray) {
          str += "- " + stringify((obj as any)[key], gap, indentation + 1);
        } else {
          // Если ключ содержит ': ', оборачиваем его в кавычки через JSON.stringify
          const formattedKey = key.includes(": ") ? JSON.stringify(key) : key;
          str +=
            formattedKey +
            ": " +
            stringify((obj as Record<string, unknown>)[key], gap, indentation + 1);
        }
        str += "\n";
      }
    }
    return str;
  }

  // Строка
  if (typeof obj === "string") {
    return JSON.stringify(obj);
  }

  // null/undefined
  if (obj === undefined || obj === null) {
    return "null";
  }

  // Логические и числовые значения
  if (typeof obj === "boolean" || typeof obj === "number") {
    return JSON.stringify(obj);
  }

  throw new Error("Non-implemented parsing for " + obj);
}

/**
 * Подготавливает отступы и запускает `stringify`.
 *
 * @param object значение для сериализации
 * @param space  количество пробелов для отступа (число ≤ 10) или строка (берутся первые 10 символов)
 */
function preStringify(object: unknown, space: string | number = 4): string {
  let gap: string;
  if (typeof space === "number") {
    gap = " ".repeat(Math.min(10, space));
  } else if (typeof space === "string") {
    gap = space.slice(0, 10);
  } else {
    gap = "    "; // fallback
  }
  return stringify(object, gap, -1);
}

// ---------------------------------------------------------------------------
// Десериализация (YAML → JSON)
// ---------------------------------------------------------------------------

/** Представление строки с исходным индексом в массиве */
type LineEntry = [string, number];

class LineGenerator {
  /** Индекс первой строки этой группы в исходном тексте */
  private startingLine: number;
  /** Текущая позиция внутри `lines` */
  private lineIndex: number;
  /** Массив непустых строк с их исходными номерами */
  private lines: LineEntry[];
  /** Строка, используемая для одного уровня отступа (определяется автоматически) */
  private indentString: string;

  constructor(
    lines: string[],
    indentString?: string,
    startingLine?: number
  ) {
    this.startingLine = startingLine || 0;
    this.lineIndex = -1;

    const filteredLines: LineEntry[] = [];
    for (let i = 0; i < lines.length; i++) {
      const trimmedLine = lines[i].trim();
      if (trimmedLine !== "") {
        filteredLines.push([lines[i], i]);
      }
    }
    this.lines = filteredLines;
    this.indentString = indentString || this.findIndentString();
  }

  /** Возвращает номер строки в исходном документе (с учётом смещения) */
  getLineNumber(): number {
    return this.startingLine + this.lineIndex;
  }

  /**
   * Создаёт новый `LineGenerator` для вложенной группы строк,
   * начиная со следующей строки, имеющей отступ не меньше текущего базового.
   */
  nextGroup(): LineGenerator {
    const lines: string[] = [];
    const baseIndent = this.indentLevel(this.lineIndex + 1);

    while (
      !this.finished() &&
      this.indentLevel(this.lineIndex + 1) >= baseIndent
    ) {
      lines.push(this.next());
    }

    return new LineGenerator(
      lines,
      this.indentString,
      this.getLineNumber() - lines.length
    );
  }

  /** Возвращает следующую строку и сдвигает внутренний указатель */
  next(): string {
    if (this.finished()) throw new Error("Trying to next finished generator");
    this.lineIndex++;
    return this.getLine()!;
  }

  /** Возвращает следующую строку без сдвига указателя */
  peek(): string | null {
    return this.getLine(this.lineIndex + 1);
  }

  /** Закончились ли строки */
  finished(): boolean {
    return this.lineIndex === this.lines.length - 1;
  }

  /** Возвращает строку по индексу (по умолчанию текущую) */
  private getLine(index?: number): string | null {
    const idx = index !== undefined ? index : this.lineIndex;
    if (idx >= this.lines.length) return null;
    return this.lines[idx][0];
  }

  /**
   * Определяет строку отступа по первому встреченному пробельному префиксу.
   * Если отступов нет, возвращает пустую строку.
   */
  private findIndentString(): string {
    for (const [line] of this.lines) {
      if (!line.trim() || line.replace(/^\s+/, "") === line) continue;
      const match = line.match(/^(\s+)/);
      if (match) return match[1];
    }
    return "";
  }

  /**
   * Вычисляет уровень отступа для строки с указанным индексом.
   * Отрицательный индекс приравнивается к нулю.
   */
  indentLevel(index?: number): number {
    let idx = index !== undefined ? index : this.lineIndex;
    if (idx < 0) idx = 0;
    let level = 0;
    let line = this.getLine(idx);
    while (line && line.startsWith(this.indentString)) {
      line = line.slice(this.indentString.length);
      level++;
    }
    return level;
  }
}

/**
 * Разбирает группу строк в объект или массив.
 *
 * @param lineGroup группа строк с одинаковым базовым отступом
 * @param type      тег типа (из `#!тип`), если был указан для этой группы
 */
function getObject(lineGroup: LineGenerator, type?: string): any {
  let object: any = undefined;

  while (!lineGroup.finished()) {
    const line = lineGroup.next();
    let trimmedLine = line.trim();

    const typeMatch = trimmedLine.match(/#!([\w<,>]+)/);
    let keyMatch = trimmedLine.match(/^(.*?):(?: |$)/);

    // Если значение начинается с кавычек, обрабатываем ключ в кавычках
    if (trimmedLine.startsWith('"')) {
      keyMatch = trimmedLine.match(/^"(.*?)":(?: |$)/);
    }

    let typeTag: string | undefined;
    if (typeMatch) {
      typeTag = typeMatch[1];
      trimmedLine = trimmedLine.replace(typeMatch[0], "");
    }

    let key: string | undefined;
    let value: any;

    if (keyMatch) {
      // Это объект
      if (!object) object = {};
      key = keyMatch[1];
      value = trimmedLine.replace(keyMatch[0], "").trim();
    } else if (trimmedLine.startsWith("-")) {
      // Это массив
      if (!object) object = [];
      value = trimmedLine.slice(1).trim();
    } else {
      // Некорректная строка – пропускаем или выбрасываем ошибку
      continue;
    }

    // Если значение не пустое, парсим его как примитив, иначе читаем вложенную группу
    if (value) {
      value = getValue(value, typeTag);
    } else {
      value = getObject(lineGroup.nextGroup(), typeTag);
    }

    if (Array.isArray(object)) {
      object.push(value);
    } else {
      object[key!] = value;
    }
  }

  // Оборачиваем в тип, если он был передан для всей группы
  if (type) {
    return { type, data: object } as TypedData;
  }

  return object;
}

/**
 * Преобразует строковое представление примитива (число, строка, null, boolean)
 * в соответствующее значение. Если задан тип, оборачивает в `TypedData`.
 */
function getValue(value: string, type?: string): any {
  const parsed = JSON.parse(value);
  if (type) {
    return { type, data: parsed } as TypedData;
  }
  return parsed;
}

/**
 * Разбирает YAML-подобную строку (с тегами `#!тип`) в обычный JS-объект.
 */
function parse(str: string): any {
  // Заменяем табуляции на два пробела для единообразия
  const lines = str.replace(/\t/g, "  ").split("\n");
  const lineGenerator = new LineGenerator(lines);
  return getObject(lineGenerator);
}

// ---------------------------------------------------------------------------
// Экспорт
// ---------------------------------------------------------------------------

export { preStringify as stringifyYaml, parse as parseYaml };