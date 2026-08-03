import type { XnbData } from "../core.ts";

import { XnbError } from "@lijspoop/xnb-utils";
import * as YAML from '@eemeli/yaml'

import * as png from "../libs/png.ts";

import { searchElement, makeBlob, getExtension } from "./utils.ts";

import type { ExportContentOptions, ExportFilesOptions, BlobData } from "./types.ts";

export type { ExportContentOptions, ExportFilesOptions };

export function exportToBlobData(
  content: object,
  options?: ExportContentOptions,
): BlobData | null {
  const found = searchElement(content, "export");
  if (found) {
    const { value } = found;
    let { type: dataType, data, width, height } = value;
    
    if (dataType === "Texture2D" || dataType === "png") {
      data = png.toPNG(width, height, new Uint8Array(data), { pako: options?.pako });
    }
    return makeBlob(data, dataType);
  } else if (options?.jsonContent) {
    const contentJson = JSON.stringify(content, null, "\t");
    return makeBlob(contentJson, "json");
  }
  return null;
}

export function xnbDataToBlobData(
  xnbData: XnbData,
  {
    yaml,
    json,
    pako,
    fileName = null,
  }: ExportFilesOptions = {},
): BlobData[] {
  if (yaml && json) yaml = false;
  if (!xnbData?.content) throw new XnbError("Invalid object!");
  const blobs: BlobData[] = [];
  const { content } = xnbData;
  const contentBlob = exportToBlobData(content, { jsonContent: json, pako });
  if (contentBlob !== null) blobs.push(contentBlob);
  if (json) return blobs;
  const resultJSON = JSON.stringify(
    xnbData,
    (key, value) => {
      if (key === "export") {
        if (typeof fileName === "string" && fileName !== "") {
          return `${fileName}.${getExtension(value.type)}`;
        }
        return `${value.type}.${getExtension(value.type)}`;
      }
      return value;
    },
    "\t",
  );
  let result = resultJSON;
  if (yaml) {
    result = YAML.stringify(JSON.parse(resultJSON))
  }
  const metaBlob = makeBlob(result, yaml ? "yaml" : "json");
  blobs.unshift(metaBlob);

  return blobs;
}