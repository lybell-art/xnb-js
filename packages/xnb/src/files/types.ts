import type { PluginDefinition } from "@lijspoop/xnb";
import type { DeflateOptions, InflateOptions } from "pako";

export interface SearchResult {
  parent: Record<string, any>;
  value: any;
}

export interface BlobData {
  data: Blob | Uint8Array | string | ArrayBufferLike;
  extension: string;
}

export interface PakoOptions {
  deflate?: DeflateOptions;
  inflate?: InflateOptions;
}

export interface ExportFilesOptions {
  yaml?: boolean;
  json?: boolean;
  fileName?: string | null;
  pako?: PakoOptions;
}

export interface ResolveImportsConfig {
  compression?: string;
  verbose?: boolean;
}

export interface ExportContentOptions {
  jsonContent?: boolean;
  pako?: PakoOptions;
}

export type LogLevel = "silent" | "error" | "info" | "verbose";

export type FileType =
  | "json"
  | "png"
  | "xml"
  | "cso"
  | (string & { __brand?: never });

// Результат чистой обработки
export interface UnpackFileDataResult {
  type: FileType;
  content: unknown;          // исходное содержимое (JSON, ImageBitmap и т.п.)
  rawContent: Uint8Array;
  timings: {
    parse: number;
    convert: number;
    total: number;
  };
}

export type FileData<T> = {
  path: string;
  type: FileType;
  content: T;
  rawContent: Uint8Array;
};


export interface UnpackFileDataOptions {
  plugins?: Array<string | PluginDefinition>;                  // динамические плагины (только async)
  types?: FileType[];
  pako?: PakoOptions;
  logLevel?: LogLevel;
}

// Опции для unpackFile / unpackFileSync
export interface UnpackFileOptions extends UnpackFileDataOptions {
  output?: string;           // путь к папке куда сохраняется файл
  outputRelative?: boolean;  // если true, сохранять в ./output относительно папки исходного файла
  preserveRoot?: boolean;
  filename?: string;         // название файла (без расширения)
  overwrite?: boolean;
  outputMode?: "disk" | "memory";
  signal?: AbortSignal;
}

export interface UnpackDirOptions extends UnpackFileOptions {
  include?: string[];
  exclude?: string[];
  pool?: number;
  onProgress?: (
    fileData: FileData<unknown> | undefined,
    filePath: string,
    processed: number,
    total: number,
  ) => void | Promise<void>;
};

export type PackData = { name: string; data: Blob | Uint8Array };