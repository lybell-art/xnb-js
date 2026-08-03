# API Reference

Полный публичный API пакета `@lijspoop/xnb`.

## Установка и импорт

```ts
import xnb from "@lijspoop/xnb";

// или выборочно
import { bufferToXnb, PluginRegistry, unpackDir } from "@lijspoop/xnb";
```

Вспомогательные утилиты находятся в `@lijspoop/xnb-utils`, стандартные ридеры —
в `@lijspoop/xnb-plugin-std`. Они подключаются автоматически через глобальный
реестр, используя основной пакет.

---

## Типы данных

### `FileType`

```ts
type FileType = "json" | "png" | "xml" | "cso" | (string & { __brand?: never });
```

Допустимые типы файлов после распаковки. Может быть расширен пользовательскими значениями.

### `LogLevel`

```ts
type LogLevel = "silent" | "error" | "info" | "verbose";
```

Уровни логирования (от полного молчания до подробного вывода).

### `BlobData`

```ts
interface BlobData {
  data: Blob | Uint8Array | string | ArrayBufferLike;
  extension: string;
}
```

Контейнер для бинарных данных с указанием расширения файла.

### `FileData<T>`

```ts
type FileData<T> = {
  path: string;         // полный путь к сохранённому файлу
  type: FileType;       // тип данных
  content: T;           // исходное содержимое (строка JSON, Uint8Array и т.п.)
  rawContent: Uint8Array; // сырые байты для записи на диск
};
```

Результат обработки одного файла. Параметр `T` зависит от контекста (`unknown` при распаковке).

### `PackData`

```ts
type PackData = {
  name: string;
  data: Blob | Uint8Array;
};
```

Результат упаковки одного файла.

### `SearchResult`

```ts
interface SearchResult {
  parent: Record<string, any>;
  value: any;
}
```

Результат поиска элемента в дереве объектов.

### `UnpackFileDataResult`

```ts
interface UnpackFileDataResult {
  type: FileType;
  content: unknown;         // исходное содержимое
  rawContent: Uint8Array;   // сырые байты
  timings: {
    parse: number;          // время парсинга (мс)
    convert: number;        // время конвертации (мс)
    total: number;          // общее время (мс)
  };
}
```

Детальный результат низкоуровневой распаковки из буфера.

---

## Конфигурация распаковки

### `PakoOptions`

```ts
interface PakoOptions {
  deflate?: DeflateOptions;
  inflate?: InflateOptions;
}
```

Настройки для сжатия/распаковки PNG через pako. По умолчанию `{ deflate: { level: 0 } }`.

> см. [DeflateOptions](https://nodeca.github.io/pako/interfaces/DeflateOptions.html) и [InflateOptions](https://nodeca.github.io/pako/interfaces/InflateOptions.html)

### `UnpackFileDataOptions`

```ts
interface UnpackFileDataOptions {
  plugins?: Array<string | PluginDefinition>; // динамические плагины (только async)
  types?: FileType[];                         // фильтр: обрабатывать только указанные типы
  pako?: PakoOptions;                         // настройки pako для PNG
  logLevel?: LogLevel;                        // уровень логирования
}
```

Общие опции для низкоуровневой обработки данных XNB.

### `UnpackFileOptions`

```ts
interface UnpackFileOptions extends UnpackFileDataOptions {
  output?: string;           // путь к папке для сохранения файла
  outputRelative?: boolean;  // если true, сохранять в ./unpacked относительно исходного файла
  preserveRoot?: boolean;    // сохранять корневую папку в выходной структуре
  filename?: string;         // имя файла без расширения
  overwrite?: boolean;       // перезаписывать существующие файлы
  outputMode?: "disk" | "memory"; // "disk" – сохранять, "memory" – только данные
  signal?: AbortSignal;      // сигнал для отмены операции
}
```

Опции для функций `unpackFile` и `unpackFileSync`.

### `UnpackDirOptions`

```ts
interface UnpackDirOptions extends UnpackFileOptions {
  include?: string[];        // glob-шаблоны для включения файлов
  exclude?: string[];        // glob-шаблоны для исключения
  pool?: number;             // количество параллельных воркеров (по умолчанию: hardwareConcurrency || 4)
  onProgress?: (
    fileData: FileData<unknown> | undefined,
    filePath: string,
    processed: number,
    total: number,
  ) => void | Promise<void>; // колбэк прогресса
}
```

Опции для `unpackDir` и `unpackDirSync`.

---

## Конфигурация упаковки и экспорта

### `ExportContentOptions`

```ts
interface ExportContentOptions {
  jsonContent?: boolean;  // экспортировать только JSON без метаданных
  pako?: PakoOptions;     // настройки pako для PNG
}
```

Опции экспорта контента.

### `ExportFilesOptions`

```ts
interface ExportFilesOptions {
  yaml?: boolean;               // экспортировать метаданные как YAML
  json?: boolean;               // экспортировать только содержимое (contentOnly)
  fileName?: string | null;     // базовое имя выходного файла
  pako?: PakoOptions;           // настройки pako для PNG
}
```

Опции экспорта файлов с метаданными.

### `ResolveImportsConfig`

```ts
interface ResolveImportsConfig {
  compression?: string;  // "default", "none", "lz4"
  verbose?: boolean;     // возвращать все PromiseSettledResult (включая ошибки)
}
```

Настройки для функции `pack`.

---

## Распаковка (Unpack)

### `unpackDir(folderPath, options?): Promise<FileData<unknown>[]>`

Рекурсивно находит и распаковывает все `.xnb` файлы в папке.

**Параметры:**

- `folderPath: string` — путь к папке с `.xnb`.
- `options?: UnpackDirOptions` — конфигурация.

**Опции (`UnpackDirOptions`):**

| Поле           | Тип                                             | По умолчанию                | Описание                                                                                                                                            |
| ------------------ | -------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `output`         | `string`                                         | `"./unpacked"`                       | Папка для сохранения результатов.                                                                                              |
| `outputRelative` | `boolean`                                        | `false`                              | Если`true`, подпапка `./unpacked` создаётся рядом с каждым файлом.                                               |
| `preserveRoot`   | `boolean`                                        | `true`                               | Сохранять корневую папку в выходной структуре.                                                                      |
| `overwrite`      | `boolean`                                        | `false`                              | Перезаписывать существующие файлы.                                                                                           |
| `outputMode`     | `"disk" \| "memory"`                              | `"disk"`                             | `"disk"` — сохранять на диск; `"memory"` — только вернуть данные.                                                   |
| `include`        | `string[]`                                       | `undefined`                          | Glob‑шаблоны для включения файлов (относительно входной папки).                                           |
| `exclude`        | `string[]`                                       | `undefined`                          | Glob‑шаблоны для исключения.                                                                                                           |
| `pool`           | `number`                                         | `navigator.hardwareConcurrency \|\| 4` | Количество параллельных воркеров.                                                                                             |
| `onProgress`     | `(fileData, filePath, processed, total) => void` | —                                     | Колбэк прогресса. Вызывается для каждого файла, включая пропущенные (`fileData === undefined`). |
| `logLevel`       | `LogLevel`                                       | `"silent"`                           | Уровень логирования.                                                                                                                      |
| `signal`         | `AbortSignal`                                    | —                                     | Сигнал для отмены операции.                                                                                                          |
| `plugins`        | `Array<string \| PluginDefinition>`               | `undefined`                          | Дополнительные плагины ридеров.                                                                                                 |
| `types`          | `FileType[]`                                     | `undefined`                          | Обрабатывать только файлы указанных типов.                                                                             |
| `pako`           | `PakoOptions`                                    | `{ deflate: { level: 1 } }`          | Настройки pako для сжатия PNG.                                                                                                            |

**Возвращает:** `Promise<FileData<unknown>[]>` — массив результатов для каждого успешно обработанного файла. Пропущенные файлы исключаются из результата.

**Пример:**

```ts
import { unpackDir } from "@lijspoop/xnb";

const files = await unpackDir("./Content", {
  output: "./unpacked",
  overwrite: true,
  include: ["**/atlas/*"],
  plugins: ["@lijspoop/xnb-plugin-yuppie-psycho"],
  onProgress: (file, path, done, total) => {
    if (file) {
      console.log(
        `✅ ${path} → ${file.path} (${file.rawContent.byteLength} bytes)`,
      );
    } else {
      console.log(`⏭️ skipped: ${path}`);
    }
  },
});

const pngFiles = files.filter((file) => file.type === "png");
console.log(pngFiles.map((file) => file.path));
// ["..\\unpacked\\Content\\atlas\\filename.png"]
```

---

### `unpackDirSync(folderPath, options?): FileData<unknown>[]`

Синхронная версия `unpackDir`. Не поддерживает воркеры (игнорирует `pool`), не
поддерживает строковые ссылки на плагины (только объекты `PluginDefinition`).

**Параметры и возвращаемое значение** аналогичны `unpackDir`.

**Пример:**

```ts
import { unpackDirSync } from "@lijspoop/xnb";

const files = unpackDirSync("./Content", {
  output: "./unpacked",
  overwrite: true,
  logLevel: "info",
});
console.log(`Распаковано ${files.length} файлов`);
```

---

### `unpackFile(filePath, options?): Promise<FileData<unknown> & Timings> | undefined`

Распаковывает один `.xnb` файл.

**Параметры:**

- `filePath: string` — путь к `.xnb` файлу.
- `options?: UnpackFileOptions` — опции (аналогичны `UnpackDirOptions`, но без `include`/`exclude`/`pool`/`onProgress`).

**Возвращает:** `Promise<FileData<unknown> & Timings> | undefined`.

**Дополнительные поля возвращаемого объекта:**

```ts
{
  // ...FileData
  timings: {
    read: number;     // время чтения файла с диска (мс)
    parse: number;    // время парсинга XNB (мс)
    convert: number;  // время конвертации (мс)
    total: number;    // общее время (read + parse + convert)
  }
}
```

**Пример:**

```ts
const result = await unpackFile("./Content/example.xnb", {
  output: "./out",
  filename: "my-asset",
  logLevel: "info",
});
if (result) {
  console.log(result.path);         // полный путь к сохранённому файлу
  console.log(result.timings.total); // общее время обработки
}
```

---

### `unpackFileSync(filePath, options?): FileData<unknown> & Timings | undefined`

Синхронная версия `unpackFile`. Не поддерживает строковые ссылки на плагины
(только объекты `PluginDefinition`).

**Пример:**

```ts
const result = unpackFileSync("./Content/example.xnb", {
  output: "./out",
  overwrite: true,
});
```

---

### `unpackFileData(data, options?): Promise<UnpackFileDataResult | undefined>`

Распаковывает XNB из готового `Uint8Array`, не трогая файловую систему.

**Параметры:**

- `data: Uint8Array<ArrayBuffer>` — содержимое `.xnb` файла.
- `options?: UnpackFileDataOptions` — опции (плагины, фильтр типов, настройки pako, уровень логирования).

**Возвращает:** `Promise<UnpackFileDataResult | undefined>`.

**Пример:**

```ts
import { unpackFileData } from "@lijspoop/xnb";

const raw = await Deno.readFile("./example.xnb");
const result = await unpackFileData(raw, {
  types: ["png"],          // только PNG
  pako: { deflate: { level: 6 } },
  logLevel: "info",
});
if (result) {
  console.log(result.type);          // "png"
  console.log(result.rawContent);    // Uint8Array с PNG-данными
  console.log(result.timings.total); // общее время (мс)
}
```

---

### `unpackFileDataSync(data, options?): UnpackFileDataResult | undefined`

Синхронная версия `unpackFileData`. Не принимает строковые плагины.

---

### `bufferToXnb(buffer: ArrayBuffer): XnbData`

Низкоуровневая синхронная распаковка `ArrayBuffer` в объект `XnbData` (заголовок + ридеры + контент).

**Пример:**

```ts
const file = await Deno.readFile("./example.xnb");
const xnbData = bufferToXnb(file.buffer);
console.log(xnbData.header.target);       // "w"
console.log(xnbData.formatVersion);       // "XNA Game Studio 4.0"
console.log(xnbData.contentType);         // "Texture2D"
console.log(xnbData.readers[0].type);     // "Microsoft.Xna.Framework.Content.Texture2DReader"
```

### `bufferToContents(buffer: ArrayBuffer, options?): XnbContent`

Аналог `bufferToXnb`, но сразу возвращает `XnbContent` (готовое содержимое).

```ts
import { bufferToContents } from "@lijspoop/xnb";

const buf = await Deno.readFile("./example.xnb");
const content = bufferToContents(buf.buffer);
console.log(content.type);     // "Texture2D"
console.log(content.content);  // бинарные данные
```

### `xnbDataToContent(xnbData: XnbData, options?): XnbContent`

Преобразует загруженный `XnbData` в `XnbContent`.

```ts
const xnbData = bufferToXnb(buffer);
const content = xnbDataToContent(xnbData, {
  jsonContent: false,
  pako: { deflate: { level: 9 } }
});
```

### `xnbDataToBlobData(xnbData: XnbData, options?): BlobData[]`

Возвращает массив `BlobData` (данные + расширение), готовых для сохранения на диск.

**Пример:**

```ts
const xnbData = bufferToXnb(buffer);
const blobs = xnbDataToBlobData(xnbData, {
  yaml: false,
  fileName: "my-asset",
  pako: { deflate: { level: 0 } },
});
for (const blob of blobs) {
  await Deno.writeFile(`output.${blob.extension}`, blob.data as Uint8Array);
}
```

---

## Упаковка (Pack)

### `pack(files, configs?): Promise<PackData[]>`

Упаковывает массив файлов в XNB.

**Параметры:**

- `files: Array<{ name: string; data?: any }>` — список файлов. Каждый объект должен содержать `name` (имя с расширением, например `"example.png"`) и `data` (содержимое).
- `configs?: ResolveImportsConfig` — настройки сжатия и отладки.

**`ResolveImportsConfig`:**

| Поле        | Тип      | По умолчанию | Описание                                                                                                         |
| --------------- | ----------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `compression` | `string`  | `"default"`           | Метод сжатия:`"none"` (без сжатия), `"lz4"` (LZ4), `"default"` (LZX).                          |
| `verbose`     | `boolean` | `false`               | Если`true`, возвращать все результаты `Promise.allSettled` (включая ошибки). |

**Пример:**

```ts
import { pack } from "@lijspoop/xnb";

const files = [
  {
    name: "example.json",
    data: '{ "header": {...}, "readers": [...], "content": {...} }',
  },
  { name: "example.png", data: pngBuffer },
];
const packed = await pack(files, { compression: "lz4" });
console.log(packed[0].name); // "example"
console.log(packed[0].data); // Blob или Uint8Array
```

### `fileMapper(files: Array<{ name: string; data?: any }>): Record<string, Record<string, any>>`

Группирует файлы по базовому имени (без расширения) и добавляет недостающие JSON‑заголовки для файлов без метаданных.

**Возвращает:** объект вида `{ "basename": { "json": ..., "png": ... } }`.

```ts
const grouped = fileMapper([
  { name: "asset.png", data: pngBuffer },
]);
console.log(grouped.asset.json); // автоматически созданный заголовок
```

### `packJsonToBinary(json: any): ArrayBuffer`

Упаковывает JSON‑представление XNB в бинарный `ArrayBuffer`. Используется внутри `pack`.

```ts
const binary = packJsonToBinary({
  header: { target: "w", formatVersion: 5, hidef: true, compressed: true },
  readers: [{ type: "...", version: 0 }],
  content: { ... },
});
```

### `makeHeader(fileName: string): string`

Создаёт JSON‑заголовок для ресурса без метаданных (например, для отдельного PNG).

```ts
const header = makeHeader("texture.png");
console.log(JSON.parse(header));
// {
//   header: { target: "w", formatVersion: 5, hidef: true, compressed: true },
//   readers: [{ type: "...Texture2DReader...", version: 0 }],
//   content: { export: "texture.png", format: 0 }
// }
```

---

## Реестр ридеров (PluginRegistry)

Позволяет регистрировать новые ридеры, generic‑фабрики, схемы и enum’ы.

### Глобальный экземпляр

```ts
import { getGlobalRegistry, setGlobalRegistry } from "@lijspoop/xnb";
const registry = getGlobalRegistry();

// Можно подменить глобальный реестр своим экземпляром
const myRegistry = new PluginRegistry();
setGlobalRegistry(myRegistry);
```

### `PluginRegistry`

#### Методы регистрации

```ts
class PluginRegistry {
  registerReaders(readers: Record<string, ReaderDefinitionBase>): void;
  registerGenericReaders(generics: Record<string, GenericReaderFactory>): void;
  registerSchemes(schemes: Record<string, Record<string, string | ReaderDefinitionBase>>): void;
  registerEnums(enums: string[]): void;
}
```

#### Методы разрешения типов

```ts
class PluginRegistry {
  resolveType(fullType: string): ReaderDefinitionBase | undefined;
  resolveReader(fullName: string): ReaderDefinitionBase | undefined;
  resolveGenericReader(typeString: string): ReaderDefinitionBase | undefined;
  resolveSimple(simpleType: string): ReaderDefinitionBase | undefined;
  simplifyType(fullType: string): string;
  getScheme(fullName: string): Map<string, ReaderDefinitionBase> | undefined;
  isEnum(fullName: string): boolean;
  getReaderTypeList(simpleType: string): (string | null)[];
  parseSubtypes(type: string): string[];
  getGenericFactory(name: string): GenericReaderFactory | undefined;
}
```

---

### Глобальные хелперы для регистрации

Работают с глобальным реестром (или с переданным экземпляром).

```ts
import {
  addReaders,
  addSchemes,
  addEnums,
  registerPlugins,
  registerPluginsSync,
} from "@lijspoop/xnb";

// Добавить ридеры
addReaders({
  MyCustomReader: {
    type: "MyType",
    isValueType: false,
    read(buffer, resolver) { /* ... */ },
    write(buffer, content, resolver) { /* ... */ },
  },
});

// Добавить схему
addSchemes({
  "MyNamespace.MyClass": {
    fieldA: "String",
    fieldB: "Int32",
  },
});

// Добавить enum'ы (будут интерпретироваться как Int32)
addEnums(["MyNamespace.MyEnum"]);

// Загрузить плагины (асинхронно — поддерживает строковые пути)
await registerPlugins([
  "@lijspoop/xnb-plugin-custom",
  "./local-plugin.ts",
  {
    readers: { /* ... */ },
    schemes: { /* ... */ },
    enums: ["..."],
  },
]);

// Синхронная регистрация (только объекты PluginDefinition)
registerPluginsSync([
  {
    readers: { /* ... */ },
    schemes: { /* ... */ },
    enums: ["..."],
  },
]);
```

---

### Типы ридеров и плагинов

#### `ReaderDefinitionBase<T, Async>`

```ts
interface ReaderDefinitionBase<T = any, Async extends boolean = false> {
  type: string;                          // упрощённое имя: "Texture2D", "List<Rectangle>"
  isValueType?: boolean;                 // true — не требует индекса ридера при записи
  fullTypes?: string[];                  // полные CLR-имена типа
  read(
    buffer: BufferReader,
    resolver: ReaderResolver,
  ): Async extends false ? T : Promise<T>;
  write: (
    buffer: BufferWriter,
    content: T,
    resolver: ReaderResolver,
  ) => void;
  parseTypeList?: () => string[];        // для конвертации в XnbExtract YAML
  [key: string]: unknown;
}
```

#### `GenericReaderFactory`

```ts
type GenericReaderFactory = (
  ...readers: ReaderDefinitionBase[]
) => ReaderDefinitionBase;
```

Фабрика для создания generic‑ридеров (`List<...>`, `Dictionary<...>` и т.п.).

#### `PluginDefinition`

```ts
interface PluginDefinition {
  readers?: Record<string, ReaderDefinitionBase>;
  schemes?: Record<string, Record<string, string | ReaderDefinitionBase>>;
  enums?: string[];
}
```

Структура для описания плагина: ридеры, схемы, перечисления.

---

### `ReaderResolver`

Внутренний класс для разрешения ридеров при чтении/записи. Обычно не требуется напрямую.

```ts
class ReaderResolver {
  constructor(entries: ReaderEntry[], registry?: PluginRegistry);
  read<T>(buffer: BufferReader): T;
  readAsync<T>(buffer: BufferReader): Promise<T>;
  readSync<T>(buffer: BufferReader): T;
  write(buffer: BufferWriter, content: any): void;
  writeReaderIndex(buffer: BufferWriter, fullType: string): void;
  getReader<K extends keyof RegisteredReaders>(name: K): RegisteredReaders[K];
  getIndex(fullType: string): number | undefined;
}
```

---

## Классы данных

### `XnbData`

Объект, представляющий распакованный XNB файл.

**Конструктор:**

```ts
new XnbData(header: XnbHeader, readers: XnbReaderInfo[], content: XnbContentObject)
```

**Свойства:**

- `header: XnbHeader` — `{ target: string, formatVersion: number, hidef: boolean, compressed: number }`
- `readers: XnbReaderInfo[]` — `{ type: string, version: number }[]`
- `content: XnbContentObject` — корневой объект контента

**Геттеры:**

| Геттер      | Тип      | Описание                                                                                    |
| ----------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| `target`        | `string`  | Человекочитаемая платформа (`"Microsoft Windows"`, `"Android"`, …)    |
| `formatVersion` | `string`  | Версия формата (`"XNA Game Studio 4.0"`, …)                                         |
| `hidef`         | `boolean` | Флаг HiDef профиля                                                                       |
| `compressed`    | `boolean` | Флаг сжатия                                                                               |
| `contentType`   | `string`  | Тип экспорта (`"Texture2D"`, `"JSON"`, `"yaml"`, …)                               |
| `rawContent`    | `unknown` | Данные экспорта или JSON‑строка (если`export` отсутствует) |

**Методы:**

```ts
stringify(): string;  // полная JSON‑сериализация
toString(): string;   // алиас для stringify()
```

**Типы:**

```ts
interface XnbHeader {
  target: string;
  formatVersion: number;
  hidef: boolean;
  compressed: number;
}

interface XnbReaderInfo {
  type: string;
  version: number;
}

interface XnbContentObject<T = unknown> {
  export?: XnbExport<T>;
  [key: string]: unknown;
}

interface XnbExport<T = unknown> {
  type: string;
  data: T;
  [key: string]: unknown;
}
```

### `XnbContent`

Простейший контейнер для готового содержимого:

```ts
class XnbContent {
  readonly type: string;        // тип данных ("json", "yaml", "Texture2D", …)
  readonly content: unknown;    // сами данные

  constructor(data: unknown, ext: string);
}
```

### `XnbConverter`

Класс для низкоуровневой работы (чтение/запись XNB). Обычно не нужен напрямую, но доступен:

```ts
class XnbConverter {
  constructor(registry?: PluginRegistry);

  load(arrayBuffer: ArrayBuffer): XnbData;
  loadAsync(arrayBuffer: ArrayBuffer): Promise<XnbData>;

  convert(json: {
    header: XnbHeader;
    readers: XnbReaderInfo[];
    content: XnbContentObject;
  }): ArrayBuffer;
}
```

---

## `BufferReader` и `BufferWriter`

Низкоуровневые классы для чтения/записи бинарных данных. Экспортируются для использования в пользовательских ридерах.

### `BufferReader`

```ts
class BufferReader {
  constructor(buffer: ArrayBuffer, endianness?: boolean); // true = LE (по умолчанию)

  // Навигация
  bytePosition: number;
  bitPosition: number;
  get size(): number;
  get buffer(): ArrayBuffer;
  seek(index: number, origin?: number): number;

  // Чтение
  read(count: number): ArrayBuffer | Uint8Array;
  readByte(): number;
  readInt(): number;
  readUInt(): number;
  readInt16(): number;
  readUInt16(): number;
  readInt32(): number;
  readUInt32(): number;
  readSingle(): number;
  readDouble(): number;
  read7BitNumber(): number;
  readString(count?: number): string;
  readLZXBits(bits: number): number;
  readLZXInt16(seek?: boolean): number;

  // Чтение без продвижения
  peek(count: number): ArrayBuffer;
  peekByte(): number;
  peekInt(): number;
  peekUInt(): number;
  peekInt16(): number;
  peekUInt16(): number;
  peekInt32(): number;
  peekUInt32(): number;
  peekSingle(): number;
  peekDouble(): number;
  peekString(count?: number): string;
  peekLZXBits(bits: number): number;

  align(): void;
  copyFrom(buffer: ArrayBuffer | Uint8Array, targetIndex?: number, sourceIndex?: number, length?: number): void;
}
```

### `BufferWriter`

```ts
class BufferWriter {
  constructor(initialSize?: number); // 2048 по умолчанию

  bytePosition: number;
  get buffer(): ArrayBuffer;

  alloc(bytes: number): this;
  trim(): void;
  concat(buffer: ArrayBuffer | Uint8Array): void;

  write(bytes: ArrayLike<number> | ArrayBuffer): void;
  writeString(str: string): void;
  writeByte(byte: number): void;
  writeInt(number: number): void;
  writeUInt(number: number): void;
  writeInt16(number: number): void;
  writeUInt16(number: number): void;
  writeInt32(number: number): void;
  writeUInt32(number: number): void;
  writeSingle(number: number): void;
  writeDouble(number: number): void;
  write7BitNumber(number: number): void;
}
```

---

## Утилиты и логирование

Импортируются из `@lijspoop/xnb-utils` (реэкспортируются из `@lijspoop/xnb`).

### `Logger`

```ts
import { Logger } from "@lijspoop/xnb-utils";

// Глобальный уровень
Logger.setLevel("verbose");

// Экземпляр с локальным уровнем
const log = new Logger("error");
log.error("Something wrong");
log.info("Ignored because level is error");
```

Уровни: `"silent"`, `"error"`, `"info"`, `"verbose"`.

**Статические методы:**

```ts
Logger.setLevel(level: LogLevel): void;
Logger.setVisible(visible: boolean): void; // true → "verbose", false → "silent"
Logger.isVisible: boolean;
Logger.error(...args: unknown[]): void;
Logger.info(...args: unknown[]): void;
Logger.verbose(...args: unknown[]): void;
```

Для обратной совместимости доступен глобальный `Debug`:

```ts
Debug("Message");          // логирует, если уровень verbose
Debug.__isVisible = true;  // включить/выключить логирование
Debug.setVisible(false);
```

### `XnbError`

Класс ошибки для нештатных ситуаций при работе с XNB.

```ts
import { XnbError } from "@lijspoop/xnb-utils";
throw new XnbError("Invalid format");
```

### `UTF8ToString`, `stringToUTF8`, `UTF8Length`

```ts
import { UTF8ToString, stringToUTF8, UTF8Length } from "@lijspoop/xnb-utils";

const bytes = [72, 101, 108, 108, 111]; // "Hello"
console.log(UTF8ToString(bytes));        // "Hello"

const utf8 = stringToUTF8("Привет");
console.log(UTF8Length("Hello"));        // 5
```

---

## Конвертация в формат XnbExtract (YAML)

```ts
import { fromXnbNodeData, toXnbNodeData } from "@lijspoop/xnb-utils";
import type { XnbJson, XnbNodeYaml } from "@lijspoop/xnb-utils";

// XnbData → YAML-совместимый объект
const yamlObj: XnbNodeYaml = toXnbNodeData(xnbData);

// YAML → внутренний формат
const xnbJson: XnbJson = fromXnbNodeData(yamlObj);
```

**Типы:**

```ts
interface XnbJson {
  header: {
    target: string;
    formatVersion: number;
    compressed: boolean | number;
    hidef?: boolean;
  };
  readers: { type: string; version: number }[];
  content: unknown;
}

interface XnbNodeYaml {
  xnbData: {
    target: string;
    compressed: boolean;
    hiDef: boolean;
    readerData: { type: string; version: number }[];
    numSharedResources: number;
  };
  content: unknown;
  extractedImages?: { path: string }[];
  extractedMaps?: { path: string }[];
}
```

---

## Вспомогательные функции для файлов

Экспортируются из `@lijspoop/xnb`.

```ts
import {
  extractFileName,
  makeBlob,
  getExtension,
  getMimeType,
  guessDataType,
  getXnbType,
  searchElement,
  compilePatterns,
  collectXnbFiles,
  getLogger,
} from "@lijspoop/xnb";

const [name, ext] = extractFileName("texture.png"); // ["texture", "png"]

const blob = makeBlob(someData, "png");              // { data: ..., extension: "png" }
const ext = getExtension("Texture2D");               // "png"
const mime = getMimeType("png");                     // "image/png"

const detected = guessDataType(rawBytes);            // "png" | "json" | ...

const xnbType = getXnbType(xnbData);                 // "json" | "png" | "xml" | undefined

const found = searchElement(obj, "export");          // { parent: {...}, value: {...} } | null

const patterns = compilePatterns(["**/*.png"]);      // { regexps: [...], hasPatterns: true }
const xnbFiles = collectXnbFiles("./Content");       // string[]

const log = getLogger("info");                       // { error, info, verbose }
```

---

## Пакетная обработка: полный пример

```ts
import { unpackDir } from "@lijspoop/xnb";

const files = await unpackDir("./Content", {
  output: "./unpacked",
  overwrite: true,
  include: ["**/atlas/*"],
  plugins: ["@lijspoop/xnb-plugin-yuppie-psycho"],
  pako: { deflate: { level: 1 } },
  onProgress: (file, path, done, total) => {
    if (file) {
      console.log(
        `✅ ${path} → ${file.path} (${file.rawContent.byteLength} bytes)`,
      );
    } else {
      console.log(`⏭️ skipped: ${path}`);
    }
  },
});

// Фильтрация по типу
const pngFiles = files.filter((file) => file.type === "png");
console.log(pngFiles.map((file) => file.path));

// Синхронный вариант
import { unpackDirSync } from "@lijspoop/xnb";
const syncFiles = unpackDirSync("./Content", {
  output: "./unpacked_sync",
  overwrite: true,
  logLevel: "verbose",
});
```
