import { fromXnbNodeData, XnbError } from "@lijspoop/xnb-utils";
import { parseYaml } from "../libs/jsonToYaml.ts";
import * as png from "../libs/png.ts";
import { searchElement, extractFileName } from "./utils.ts";
import type { ResolveImportsConfig } from "./types.ts";

function resolveCompression(compressionString: string): number | null {
  const str = compressionString.toLowerCase();
  if (str === "none") return 0;
  if (str === "lz4") return 0x40;
  return null;
}

async function readBlobasText(blob: Blob | Buffer | string): Promise<string> {
  if (typeof Blob === "function" && blob instanceof Blob) {
    return await blob.text();
  } else if (typeof Buffer === "function" && blob instanceof Buffer) {
    return blob.toString();
  }
  return blob as string;
}

async function readBlobasArrayBuffer(
  blob: Blob | Buffer | ArrayBufferLike,
): Promise<ArrayBufferLike> {
  if (typeof Blob === "function" && blob instanceof Blob) {
    return await blob.arrayBuffer();
  } else if (typeof Buffer === "function" && blob instanceof Buffer) {
    return blob.buffer;
  }
  return blob as ArrayBufferLike;
}

async function readExternFiles(
  extension: string,
  files: Record<string, any>,
): Promise<{ type: string; data: any; [key: string]: any } | undefined> {
  if (extension === "png") {
    const rawPng = await readBlobasArrayBuffer(files.png);
    const pngData = await png.fromPNG(new Uint8Array(rawPng));
    return {
      type: "Texture2D",
      data: pngData.data,
      width: pngData.width,
      height: pngData.height,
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

export async function resolveImports(
  files: Record<string, any>,
  configs: ResolveImportsConfig = {},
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