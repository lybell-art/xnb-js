import type { XnbData } from "@lijspoop/xnb";
import { XnbError, fixPNG, toXnbNodeData, fromXnbNodeData } from "@lijspoop/xnb-utils";

import { stringifyYaml, parseYaml } from "./libs/jsonToYaml.ts";
import { toPNG, fromPNG } from "./libs/png.ts";

// ---------------------------------------------------------------------------
// Вспомогательные типы
// ---------------------------------------------------------------------------

/** Результат поиска свойства в объекте */
export interface SearchResult {
  parent: Record<string, any>;
  value: any;
}

/** Данные, возвращаемые makeBlob */
export interface BlobData {
  data: Blob | Uint8Array | string | ArrayBuffer;
  extension: string;
}

/** Опции для exportFiles */
export interface ExportFilesOptions {
  yaml?: boolean;
  contentOnly?: boolean;
  fileName?: string | null;
}

/** Конфигурация сжатия */
export interface ResolveImportsConfig {
  compression?: string;
}

// ---------------------------------------------------------------------------
// Локальные утилиты
// ---------------------------------------------------------------------------

/**
 * Рекурсивный поиск свойства `element` в объекте `parent`.
 * @returns объект с родителем и значением, или null/undefined если не найдено
 */
function searchElement(
  parent: any,
  element: string
): SearchResult | null | undefined {
  if (!parent || typeof parent !== "object") return;

  if (Object.prototype.hasOwnProperty.call(parent, element)) {
    return { parent, value: parent[element] };
  }

  for (const child of Object.values(parent)) {
    if (child && typeof child === "object") {
      const found = searchElement(child, element);
      if (found) return found;
    }
  }

  return null;
}

/**
 * Разбирает полное имя файла на имя и расширение.
 * @returns кортеж [имя, расширение] (расширение может быть null)
 */
export function extractFileName(fullname: string): [string, string | null] {
  const matcher = fullname.match(/(.*)\.([^\s.]+)$/);
  if (matcher === null) return [fullname, null];
  return [matcher[1], matcher[2]];
}

/**
 * Возвращает расширение файла по типу данных.
 * @param dataType  тип данных (JSON, yaml, Texture2D, ...)
 * @param extension  расширение по умолчанию
 */
function getExtension(dataType: string, extension?: string): string {
  switch (dataType) {
    case "JSON": return "json";
    case "yaml": return "yaml";
    case "Texture2D": return "png";
    case "Effect": return "cso";
    case "TBin": return "tbin";
    case "BmFont": return "xml";
    default:   return extension || "bin";
  }
}

/**
 * Возвращает MIME-тип по типу данных.
 * @param dataType  тип данных
 * @param mimeType  MIME-тип по умолчанию
 */
function getMimeType(dataType: string, mimeType?: string): string {
  switch (dataType) {
    case "JSON": return "application/json";
    case "yaml": return "text/plain";
    case "Texture2D": return "image/png";
    case "Effect": return "application/x-cso";
    case "BmFont": return "application/xml";
    default:     return mimeType || "application/octet-stream";
  }
}

/**
 * Создаёт объект Blob (если доступно) или возвращает сырые данные с расширением.
 */
export function makeBlob(data: any, dataType: string): BlobData {
  if (typeof Blob === "function") {
    return {
      data: new Blob([data], { type: getMimeType(dataType) }),
      extension: getExtension(dataType),
    };
  }
  return {
    data,
    extension: getExtension(dataType),
  };
}

// ---------------------------------------------------------------------------
// Экспорт контента
// ---------------------------------------------------------------------------

/**
 * Извлекает экспортируемый контент из структуры XNB.
 * @param content      объект контента
 * @param jsonContent  если true и экспорт не найден, возвращает JSON-строку
 */
export function exportContent(
  content: object,
  jsonContent: boolean = false
): BlobData | null {
  const found = searchElement(content, "export");
  if (found) {
    const { value } = found;
    let { type: dataType, data } = value;

    if (dataType === "Texture2D") {
      data = toPNG(value.width, value.height, new Uint8Array(data));
    }

    return makeBlob(data, dataType);
  }

  if (jsonContent) {
    const contentJson = JSON.stringify(content, null, 4);
    return makeBlob(contentJson, "JSON");
  }

  return null;
}

// ---------------------------------------------------------------------------
// Экспорт набора файлов
// ---------------------------------------------------------------------------

/**
 * Преобразует распакованный XNB-объект в массив Blob'ов для сохранения.
 * @param xnbObject  результат bufferToXnb / Xnb.load()
 * @param configs    настройки экспорта
 */
export function exportFiles(
  xnbObject: XnbData,
  {
    yaml: isYaml = false,
    contentOnly = false,
    fileName = null,
  }: ExportFilesOptions = {}
): BlobData[] {
  if (isYaml && contentOnly) isYaml = false;

  if (!xnbObject?.content) throw new XnbError("Invalid object!");

  const blobs: BlobData[] = [];
  const { content } = xnbObject;

  const contentBlob = exportContent(content, contentOnly);
  if (contentBlob !== null) blobs.push(contentBlob);

  if (contentOnly) return blobs;

  // Замена ссылки на экспортируемый файл в JSON/YAML
  const resultJSON = JSON.stringify(
    xnbObject,
    (key, value) => {
      if (key === "export") {
        if (typeof fileName === "string" && fileName !== "") {
          return `${fileName}.${getExtension(value.type)}`;
        }
        return `${value.type}.${getExtension(value.type)}`;
      }
      return value;
    },
    4
  );

  let result = resultJSON;
  if (isYaml) {
    result = stringifyYaml(toXnbNodeData(xnbObject));
  }

  blobs.unshift(makeBlob(result, isYaml ? "yaml" : "JSON"));
  return blobs;
}

// ---------------------------------------------------------------------------
// Упаковка (импорт)
// ---------------------------------------------------------------------------

/**
 * Преобразует строку сжатия в числовой код.
 */
function resolveCompression(compressionString: string): number | null {
  const str = compressionString.toLowerCase();
  if (str === "none") return 0;
  if (str === "lz4") return 0x40;
  // if (str === "lzx") return 0x80;
  return null;
}

/**
 * Читает Blob (или Buffer) как текст.
 */
async function readBlobasText(blob: Blob | Buffer | string): Promise<string> {
  if (typeof Blob === "function" && blob instanceof Blob) {
    return await blob.text();
  } else if (typeof Buffer === "function" && blob instanceof Buffer) {
    return blob.toString();
  }
  return blob as string;
}

/**
 * Читает Blob (или Buffer) как ArrayBuffer.
 */
async function readBlobasArrayBuffer(
  blob: Blob | Buffer | ArrayBuffer
): Promise<ArrayBufferLike> {
  if (typeof Blob === "function" && blob instanceof Blob) {
    return await blob.arrayBuffer();
  } else if (typeof Buffer === "function" && blob instanceof Buffer) {
    return blob.buffer;
  }
  return blob as ArrayBuffer;
}

/**
 * Читает внешние файлы по расширению и возвращает структуру для вставки в XNB.
 */
async function readExternFiles(
  extension: string,
  files: Record<string, any>
): Promise<{ type: string; data: any; [key: string]: any } | undefined> {
  if (extension === "png") {
    const rawPng = await readBlobasArrayBuffer(files.png);
    const png = fromPNG(new Uint8Array(rawPng));

    if (
      png.channel !== 4 ||
      png.depth !== 8 ||
      png.palette !== undefined
    ) {
      png.data = fixPNG(png);
    }

    return {
      type: "Texture2D",
      data: png.data,
      width: png.width,
      height: png.height,
    };
  }

  if (extension === "cso") {
    const data = await readBlobasArrayBuffer(files.cso);
    return { type: "Effect", data };
  }

  if (extension === "tbin") {
    const data = await readBlobasArrayBuffer(files.tbin);
    return { type: "TBin", data };
  }

  if (extension === "xml") {
    const data = await readBlobasText(files.xml);
    return { type: "BmFont", data };
  }
}

/**
 * Преобразует набор файлов (JSON/YAML + ресурсы) в готовый XNB-объект.
 */
export async function resolveImports(
  files: Record<string, any>,
  configs: ResolveImportsConfig = {}
): Promise<any> {
  const { compression = "default" } = configs;

  const jsonFile = files.json || files.yaml;
  if (!jsonFile) throw new XnbError("There is no JSON or YAML file to pack!");

  const rawText = await readBlobasText(jsonFile);
  let jsonData: any;
  if (files.json) {
    jsonData = JSON.parse(rawText as string);
  } else {
    jsonData = fromXnbNodeData(parseYaml(rawText as string));
  }

  const compressBits = resolveCompression(compression);
  if (compressBits !== null) {
    jsonData.header.compressed = compressBits;
  }

  if (!Object.prototype.hasOwnProperty.call(jsonData, "content")) {
    throw new XnbError(`${jsonFile.name} does not have "content".`);
  }

  const found = searchElement(jsonData.content, "export");
  if (found) {
    const { parent, value } = found;
    const [, extension] = extractFileName(value);
    parent.export = await readExternFiles(extension!, files);
  }

  return jsonData;
}

// ---------------------------------------------------------------------------
// Генерация заголовка
// ---------------------------------------------------------------------------

/**
 * Возвращает имя сборки ридера для заданного расширения.
 */
function getReaderAssembly(extension: string): string | undefined {
  if (extension === "png") {
    return "Microsoft.Xna.Framework.Content.Texture2DReader, Microsoft.Xna.Framework.Graphics, Version=4.0.0.0, Culture=neutral, PublicKeyToken=842cf8be1de50553";
  }
  if (extension === "tbin") {
    return "xTile.Pipeline.TideReader, xTile";
  }
  if (extension === "xml") {
    return "BmFont.XmlSourceReader, BmFont, Version=2012.1.7.0, Culture=neutral, PublicKeyToken=null";
  }
}

/**
 * Создаёт JSON-заголовок XNB-файла для ресурса без метаданных (например, PNG).
 */
export function makeHeader(fileName: string): string {
  const [, extension] = extractFileName(fileName);
  const readerType = getReaderAssembly(extension!);

  const content: Record<string, unknown> = {
    export: fileName,
  };
  if (extension === "png") {
    content.format = 0;
  }

  const result = {
    header: {
      target: "w",
      formatVersion: 5,
      hidef: true,
      compressed: true,
    },
    readers: [
      {
        type: readerType,
        version: 0,
      },
    ],
    content,
  };

  return JSON.stringify(result);
}

// ---------------------------------------------------------------------------
// Экспорт
// ---------------------------------------------------------------------------

export default {
  exportContent,
  exportFiles,
  resolveImports,
  extractFileName,
  makeBlob,
  makeHeader,
};