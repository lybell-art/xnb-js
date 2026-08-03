import { extractFileName } from "./utils.ts";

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

export function makeHeader(fileName: string): string {
  const [, extension] = extractFileName(fileName);
  const readerType = getReaderAssembly(extension!);
  const content: Record<string, unknown> = { export: fileName };
  if (extension === "png") {
    content.format = 0;
  }
  const result = {
    header: { target: "w", formatVersion: 5, hidef: true, compressed: true },
    readers: [{ type: readerType, version: 0 }],
    content,
  };
  return JSON.stringify(result);
}