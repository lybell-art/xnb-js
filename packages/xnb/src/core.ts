import * as Readers from "@lijspoop/xnb-readers";

export * as App from "./app/index.ts";

import App from "./app/index.ts";

import { XnbContent, XnbData } from "./app/index.ts";

import {
  type BlobData,
  exportContent,
  exportFiles,
  extractFileName,
  makeHeader,
  resolveImports,
} from "./files.ts";

// ==========================================================================
// Unpack XNB
// ==========================================================================

/**
 * Читает файл (в браузере) или Buffer (в Node.js) и распаковывает в XnbData.
 *
 * @returns XnbData или Error при неверном расширении.
 */
export async function unpackToXnbData(
  file: File | Buffer,
): Promise<XnbData | Error> {
  if (typeof window !== "undefined") {
    const fileAsFile = file as File;
    const [, extension] = extractFileName(fileAsFile.name);

    if (extension !== "xnb") {
      return new Error("Invalid XNB File!");
    }

    const buffer = await fileAsFile.arrayBuffer();
    return bufferToXnb(buffer);
  }

  // Node.js – file.buffer даёт ArrayBuffer
  return bufferToXnb((file as Buffer).buffer);
}

/**
 * Читает файл и возвращает готовый XnbContent (содержимое).
 */
export function unpackToContent(file: File | Buffer): Promise<XnbContent> {
  return unpackToXnbData(file).then((result) => {
    if (result instanceof Error) throw result;
    return xnbDataToContent(result);
  });
}

/**
 * Читает файл и преобразует в массив Blob‑объектов (файлы для сохранения).
 */
export function unpackToBlobData(
  file: File | Buffer,
  configs: {
    yaml?: boolean;
    contentOnly?: boolean;
    fileName?: string | null;
  } = {},
): Promise<BlobData[]> {
  let { yaml = false, contentOnly = false, fileName: name = null } = configs;

  if (typeof window !== "undefined" && name === null && file instanceof File) {
    name = file.name;
  }

  const [fileName] = extractFileName(name ?? "");

  const exporter = (xnbObject: XnbData) =>
    exportFiles(xnbObject, { yaml, contentOnly, fileName });

  return unpackToXnbData(file).then((result) => {
    if (result instanceof Error) throw result;
    return exporter(result);
  });
}

/**
 * Распаковывает ArrayBuffer напрямую в XnbData.
 */
export function bufferToXnb(buffer: ArrayBufferLike): XnbData {
  const xnb = new App.XnbConverter();
  return xnb.load(buffer);
}

/**
 * Распаковывает ArrayBuffer и сразу возвращает XnbContent.
 */
export function bufferToContents(buffer: ArrayBuffer): XnbContent {
  const xnb = new App.XnbConverter();
  const xnbData = xnb.load(buffer);
  return xnbDataToContent(xnbData);
}

/**
 * Извлекает контент из загруженного XnbData.
 */
export function xnbDataToContent(loadedXnb: XnbData): XnbContent {
  const { content } = loadedXnb;
  const blobData = exportContent(content, true);
  if (blobData === null) {
    throw new Error("Content export returned null – check XNB structure");
  }
  return new App.XnbContent(blobData.data, blobData.extension);
}

/** Псевдоним для exportFiles */
export const xnbDataToFiles = exportFiles;

// ==========================================================================
// Pack XNB
// ==========================================================================

/**
 * Группирует файлы по базовому имени (без расширения) и добавляет заголовки
 * для файлов без JSON/YAML.
 */
export function fileMapper(
  files: Array<{ name: string; data?: any }>,
): Record<string, Record<string, any>> {
  const returnMap: Record<string, Record<string, any>> = {};
  const noHeaderMap: Record<string, string> = {};

  for (const file of files) {
    const [fileName, extension] = extractFileName(file.name);
    if (extension === null) continue;

    if (returnMap[fileName] === undefined) {
      returnMap[fileName] = {};
      if (extension !== "json" && extension !== "yaml") {
        noHeaderMap[fileName] = file.name;
      }
    }

    const namedFileObj = returnMap[fileName];
    if (typeof Blob === "function" && file instanceof Blob) {
      namedFileObj[extension] = file;
    } else {
      namedFileObj[extension] = (file as any).data;
    }

    if (extension === "json" || extension === "yaml") {
      delete noHeaderMap[fileName];
    }
  }

  for (const fileName of Object.keys(noHeaderMap)) {
    returnMap[fileName]["json"] = makeHeader(noHeaderMap[fileName]);
  }

  return returnMap;
}

/**
 * Упаковывает JSON‑данные в бинарный ArrayBuffer (XNB).
 */
export function packJsonToBinary(json: any): ArrayBuffer {
  const xnb = new App.XnbConverter();
  return xnb.convert(json);
}

/**
 * Принимает список файлов (FileList или массив объектов `{name, data}`),
 * упаковывает их в XNB и возвращает Blob'ы (или Uint8Array).
 */
export function pack(
  files: Array<{ name: string; data?: any }>,
  configs: { compression?: string; debug?: boolean } = {},
): Promise<Array<{ name: string; data: Blob | Uint8Array }>> {
  const groupedFiles = fileMapper(files);
  const promises: Array<Promise<{ name: string; data: Blob | Uint8Array }>> =
    [];

  for (const [fileName, filePack] of Object.entries(groupedFiles)) {
    promises.push(
      resolveImports(filePack, configs)
        .then(packJsonToBinary)
        .then((buffer) => {
          if (typeof Blob === "function") {
            return {
              name: fileName,
              data: new Blob([buffer], { type: "application/octet-stream" }),
            };
          }
          return {
            name: fileName,
            data: new Uint8Array(buffer),
          };
        }),
    );
  }

  return Promise.allSettled(promises).then((blobArray) => {
    if (configs.debug === true) {
      return blobArray as any; // отладка — возвращаем сырые PromiseSettledResult
    }

    return blobArray
      .filter(
        (
          r,
        ): r is PromiseFulfilledResult<
          { name: string; data: Blob | Uint8Array }
        > => r.status === "fulfilled",
      )
      .map((r) => r.value);
  });
}


export const setReaders = App.Readers.TypeReader.setReaders;
export const addReaders = App.Readers.TypeReader.addReaders;

export const addSchemes = App.Readers.TypeReader.addSchemes;
export const setSchemes = App.Readers.TypeReader.setSchemes;

export const addEnum = App.Readers.TypeReader.addEnum;
export const setEnum = App.Readers.TypeReader.setEnum;

export { Readers, XnbContent, XnbData };
