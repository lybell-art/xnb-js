import * as path from "@std/path";
import type { SearchResult, BlobData, LogLevel } from "./types.ts";

export type CompiledPatterns = { regexps: RegExp[]; hasPatterns: boolean };

export function searchElement(
  parent: any,
  element: string,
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

export function extractFileName(fullname: string): [string, string | null] {
  const matcher = fullname.match(/(.*)\.([^\s.]+)$/);
  if (matcher === null) return [fullname, null];
  return [matcher[1], matcher[2]];
}

export function getExtension(dataType?: string, extension: string = "bin"): string {
  switch (dataType) {
    case "json": return "json";
    case "yaml": return "yaml";
    case "xml": case "BmFont": return "xml";
    case "png": case "Texture2D": return "png";
    case "jpg": case "jpeg": return "jpg";
    case "gif": return "gif";
    case "bmp": return "bmp";
    case "webp": return "webp";
    case "tiff": return "tiff";
    case "ico": return "ico";
    case "cso": case "Effect": return "cso";
    case "tbin": case "TBin": return "tbin";
    default: return extension;
  }
}

export function getMimeType(dataType?: string, mimeType: string = "application/octet-stream"): string {
  switch (dataType) {
    case "json": return "application/json";
    case "yaml": return "text/plain";
    case "xml": case "BmFont": return "application/xml";
    case "png": return "image/png";
    case "jpg": case "jpeg": return "image/jpeg";
    case "gif": return "image/gif";
    case "bmp": return "image/bmp";
    case "webp": return "image/webp";
    case "tiff": return "image/tiff";
    case "ico": return "image/x-icon";
    case "cso": case "Effect": return "application/x-cso";
    default: return mimeType;
  }
}

export function guessDataType(bytes: Uint8Array): string | undefined {
  if (bytes.length < 4) return undefined;
  const head = (offset: number, length: number) => bytes.slice(offset, offset + length);
  const matches = (a: Uint8Array, ...patterns: number[][]) =>
    patterns.some(p => p.length <= a.length && p.every((b, i) => a[i] === b));
  if (matches(head(0, 4), [0x89, 0x50, 0x4E, 0x47])) return "png";
  if (matches(head(0, 3), [0xFF, 0xD8, 0xFF])) return "jpg";
  if (matches(head(0, 4), [0x47, 0x49, 0x46, 0x38])) return "gif";
  if (matches(head(0, 2), [0x42, 0x4D])) return "bmp";
  if (matches(head(0, 4), [0x52, 0x49, 0x46, 0x46]) && bytes.length >= 12 && matches(head(8, 4), [0x57, 0x45, 0x42, 0x50])) return "webp";
  if (matches(head(0, 4), [0x49, 0x49, 0x2A, 0x00], [0x4D, 0x4D, 0x00, 0x2A])) return "tiff";
  if (matches(head(0, 4), [0x00, 0x00, 0x01, 0x00])) return "ico";
  let start = 0;
  if (matches(head(0, 3), [0xEF, 0xBB, 0xBF])) start = 3;
  const sample = bytes.slice(start, Math.min(start + 100, bytes.length));
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text: string;
  try {
    text = decoder.decode(sample);
  } catch {
    return undefined;
  }
  if (text.startsWith("{")) return "json";
  if (text.startsWith("[")) return "json";
  if (/^\s*</.test(text)) return "xml";
  if (/^---\s/.test(text)) return "yaml";
  return undefined;
}

export function makeBlob(data: any, dataType?: string): BlobData {
  if (data instanceof Uint8Array) {
    const effectiveType = dataType ?? guessDataType(data);
    const ext = getExtension(effectiveType);
    return { data, extension: ext };
  }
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

export function compilePatterns(
  patterns?: string[],
): CompiledPatterns {
  if (!patterns || patterns.length === 0) {
    return { regexps: [], hasPatterns: false };
  }
  const regexps = patterns.map((p) =>
    path.isGlob(p) ? path.globToRegExp(p) : new RegExp(`^${p}$`)
  );
  return { regexps, hasPatterns: true };
}

export function collectXnbFiles(dir: string): string[] {
  const result: string[] = [];
  try {
    for (const entry of Deno.readDirSync(dir)) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory) {
        result.push(...collectXnbFiles(fullPath));
      } else if (entry.isFile && path.extname(entry.name) === ".xnb") {
        result.push(fullPath);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Ошибка при чтении папки ${dir}:`, message);
  }
  return result;
}

/** Определяет тип XNB по ридерам */
export function getXnbType(xnbData: any): string | undefined {
  if (!xnbData?.readers) return undefined;
  const readerTypes = xnbData.readers.map((r: any) => r.type);
  if (readerTypes.some((t: string) => t.includes("game.content.ConfigReader"))) return "json";
  if (readerTypes.some((t: string) => t.includes("game.content.PngReader"))) return "png";
  if (readerTypes.some((t: string) => t.includes("game.xml.XmlContentReader"))) return "xml";
  return undefined;
}