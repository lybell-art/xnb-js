import { XnbConverter } from "@lijspoop/xnb";

import {
  extractFileName,
  makeHeader,
  type PackData,
  resolveImports,
  type ResolveImportsConfig
} from "./files/index.ts";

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
  const xnb = new XnbConverter();
  return xnb.convert(json);
}

/**
 * Принимает список файлов (FileList или массив объектов `{name, data}`),
 * упаковывает их в XNB и возвращает Blob'ы (или Uint8Array).
 */
export function pack(
  files: Array<{ name: string; data?: any }>,
  configs: ResolveImportsConfig = {},
): Promise<Array<PackData>> {
  const groupedFiles = fileMapper(files);
  const promises: Array<Promise<PackData>> = [];

  for (const [fileName, filePack] of Object.entries(groupedFiles)) {
    promises.push(
      resolveImports(filePack, configs)
        .then(packJsonToBinary)
        .then((buffer) => {
          if (typeof Blob === "function") {
            return {
              name: fileName,
              data: new Blob([buffer], {
                type: "application/octet-stream",
              }),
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
    if (configs.verbose === true) {
      return blobArray as any;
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