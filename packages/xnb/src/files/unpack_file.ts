import { existsSync } from "@std/fs/exists";
import * as path from "@std/path";
import xnb, { type PluginDefinition, registerPluginsSync } from "@lijspoop/xnb";
import type {
  UnpackFileOptions,
  UnpackFileDataOptions,
  UnpackFileDataResult,
  FileData,
} from "./types.ts";
import { getXnbType, extractFileName } from "./utils.ts";
import { Logger } from "@lijspoop/xnb-utils";

export async function unpackFileData(
  data: Uint8Array<ArrayBuffer>,
  options?: UnpackFileDataOptions,
): Promise<UnpackFileDataResult | undefined> {
  const rawBuffer = data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength,
  ) as ArrayBuffer;

  const header = new TextDecoder().decode(new Uint8Array(rawBuffer, 0, 4));
  if (!header.startsWith("XNB")) {
    throw new Error("Неверная сигнатура XNB");
  }
  
  if (options?.plugins && options.plugins.length > 0) {
    await xnb.registerPlugins(options.plugins);
  }

  const tParseStart = performance.now();
  const xnbData = xnb.bufferToXnb(rawBuffer);
  const tParse = performance.now() - tParseStart;

  const detectedType = getXnbType(xnbData);
  if (options?.types && detectedType && !options.types.includes(detectedType)) {
    return undefined;
  }

  const tConvertStart = performance.now();
  const blobs = xnb.xnbDataToBlobData(xnbData, {
    json: true,
    pako: options?.pako,
  });
  const tConvert = performance.now() - tConvertStart;

  const file = blobs[0];
  if (!file) {
    throw new Error("Не удалось извлечь данные");
  }

  let rawContent: Uint8Array;
  if (file.data instanceof Uint8Array) {
    rawContent = file.data;
  } else if (file.data instanceof ArrayBuffer) {
    rawContent = new Uint8Array(file.data);
  } else if (typeof Blob !== "undefined" && file.data instanceof Blob) {
    rawContent = new Uint8Array(await file.data.arrayBuffer());
  } else if (typeof file.data === "string") {
    rawContent = new TextEncoder().encode(file.data);
  } else {
    throw new Error("Неподдерживаемый тип данных для rawContent");
  }

  return {
    type: file.extension,
    content: file.data,
    rawContent,
    timings: {
      parse: tParse,
      convert: tConvert,
      total: tParse + tConvert,
    },
  };
}

export function unpackFileDataSync(
  data: Uint8Array<ArrayBuffer>,
  options?: UnpackFileDataOptions,
): UnpackFileDataResult | undefined {
  const rawBuffer = data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength,
  ) as ArrayBuffer;

  const header = new TextDecoder().decode(new Uint8Array(rawBuffer, 0, 4));
  if (!header.startsWith("XNB")) {
    throw new Error("Неверная сигнатура XNB");
  }

  if (options?.plugins && options.plugins.length > 0) {
    registerPluginsSync(options.plugins as PluginDefinition[]);
  }

  const tParseStart = performance.now();
  const xnbData = xnb.bufferToXnb(rawBuffer);
  const tParse = performance.now() - tParseStart;

  const detectedType = getXnbType(xnbData);
  if (options?.types && detectedType && !options.types.includes(detectedType)) {
    return undefined;
  }

  const tConvertStart = performance.now();
  const blobs = xnb.xnbDataToBlobData(xnbData, {
    json: true,
    pako: options?.pako,
  });
  const tConvert = performance.now() - tConvertStart;

  const file = blobs[0];
  if (!file) {
    throw new Error("Не удалось извлечь данные");
  }

  let rawContent: Uint8Array;
  if (file.data instanceof Uint8Array) {
    rawContent = file.data;
  } else if (file.data instanceof ArrayBuffer) {
    rawContent = new Uint8Array(file.data);
  } else {
    throw new Error("Синхронная распаковка не поддерживает Blob или строку");
  }

  return {
    type: file.extension,
    content: file.data,
    rawContent,
    timings: {
      parse: tParse,
      convert: tConvert,
      total: tParse + tConvert,
    },
  };
}

export async function unpackFile(
  filePath: string,
  options?: UnpackFileOptions,
): Promise<(FileData<unknown> & { timings: { read: number; parse: number; convert: number; total: number } }) | undefined> {
  const log = new Logger(options?.logLevel ?? "silent");
  const rawData = (options as any)?._rawData as Uint8Array<ArrayBuffer> | undefined;

  let readTime: number;
  let data: Uint8Array<ArrayBuffer>;
  try {
    if (rawData) {
      data = rawData;
      readTime = 0;
    } else {
      const tRead = performance.now();
      data = await Deno.readFile(filePath);
      readTime = performance.now() - tRead;
    }
  } catch (err) {
    log.error(`Ошибка чтения ${filePath}:`, err);
    return undefined;
  }

  let parsed: UnpackFileDataResult | undefined;
  try {
    parsed = await unpackFileData(data, options);
  } catch (err) {
    log.error(`Ошибка парсинга ${filePath}:`, err);
    return undefined;
  }

  if (!parsed) return undefined;

  const timings = {
    read: readTime,
    parse: parsed.timings.parse,
    convert: parsed.timings.convert,
    total: readTime + parsed.timings.parse + parsed.timings.convert,
  };

  const baseName =  path.basename(extractFileName(filePath)[0]);
  
  const outName = (options?.filename ?? baseName) + "." + parsed.type;
  let outDir: string;
  if (options?.output) {
    outDir = options.output;
  } else if (options?.outputRelative) {
    outDir = path.join(path.dirname(filePath), 'unpacked');
  } else {
    outDir = path.dirname(filePath);
  }

  const outPath = path.resolve(outDir, outName);

  const outputMode = options?.outputMode ?? "disk";

  if (outputMode === "disk" && (options?.outputRelative || options?.output)) {
    if (!options?.overwrite && existsSync(outPath)) {
      log.info(`⏭️ Пропущен (уже существует): ${outPath}`);
      return undefined;
    }
    try {
      await Deno.mkdir(path.dirname(outPath), { recursive: true });
      await Deno.writeFile(outPath, parsed.rawContent);
      log.info(`✅ Сохранено: ${outPath} (${parsed.rawContent.length} байт)`);
    } catch (err) {
      log.error(`Ошибка сохранения ${outPath}:`, err);
      return undefined;
    }
  } else if (outputMode === "memory" || !options?.output) {
    log.info(`✅ Распаковано (memory): ${outPath}`);
  }

  return {
    path: outPath,
    type: parsed.type,
    content: parsed.content,
    rawContent: parsed.rawContent,
    timings,
  };
}

export function unpackFileSync(
  filePath: string,
  options?: UnpackFileOptions,
): (FileData<unknown> & { timings: { read: number; parse: number; convert: number; total: number } }) | undefined {
  const log = new Logger(options?.logLevel ?? "silent");
  const rawData = (options as any)?._rawData as Uint8Array<ArrayBuffer> | undefined;

  let readTime: number;
  let data: Uint8Array<ArrayBuffer>;
  try {
    if (rawData) {
      data = rawData;
      readTime = 0;
    } else {
      const tRead = performance.now();
      data = Deno.readFileSync(filePath);
      readTime = performance.now() - tRead;
    }
  } catch (err) {
    log.error(`Ошибка чтения ${filePath}:`, err);
    return undefined;
  }

  let parsed: UnpackFileDataResult | undefined;
  try {
    parsed = unpackFileDataSync(data, options);
  } catch (err) {
    log.error(`Ошибка парсинга ${filePath}:`, err);
    return undefined;
  }

  if (!parsed) return undefined;

  const timings = {
    read: readTime,
    parse: parsed.timings.parse,
    convert: parsed.timings.convert,
    total: readTime + parsed.timings.parse + parsed.timings.convert,
  };

  const baseName = path.basename(extractFileName(filePath)[0]);
  const outName = (options?.filename ?? baseName) + "." + parsed.type;
  let outDir: string;
  if (options?.output) {
    outDir = options.output;
  } else if (options?.outputRelative) {
    outDir = path.join(path.dirname(filePath), 'unpacked');
  } else {
    outDir = path.dirname(filePath);
  }
  const outPath = path.resolve(outDir, outName);

  const outputMode = options?.outputMode ?? "disk";

  if ((options?.outputRelative || options?.output) && outputMode === "disk") {
    if (!options?.overwrite && existsSync(outPath)) {
      log.info(`⏭️ Пропущен (уже существует): ${outPath}`);
      return undefined;
    }
    try {
      Deno.mkdirSync(path.dirname(outPath), { recursive: true });
      Deno.writeFileSync(outPath, parsed.rawContent);
      log.info(`✅ Сохранено: ${outPath} (${parsed.rawContent.length} байт)`);
    } catch (err) {
      log.error(`Ошибка сохранения ${outPath}:`, err);
      return undefined;
    }
  } else if (outputMode === "memory" || (!options?.output && !options?.outputRelative)) {
    log.info(`✅ Распаковано (memory): ${outPath}`);
  }

  return {
    path: outPath,
    type: parsed.type,
    content: parsed.content,
    rawContent: parsed.rawContent,
    timings,
  };
}