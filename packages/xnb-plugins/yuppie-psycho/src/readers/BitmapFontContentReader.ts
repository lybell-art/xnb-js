import type { ReaderDefinitionBase, BufferReader, ReaderResolver } from "@lijspoop/xnb";

export const BitmapFontContentReader: ReaderDefinitionBase = {
  type: "BitmapFontContent",
  isValueType: false,
  fullTypes: ["game.font.BitmapFontContentReader"],

  read(buffer: BufferReader, resolver: ReaderResolver) {
    const stringReader = resolver.getReader("String");
    const int32Reader = resolver.getReader("Int32");
    const booleanReader = resolver.getReader("Boolean");

    const name = stringReader.read(buffer);
    const filename = stringReader.read(buffer);
    const baseVal = int32Reader.read(buffer);
    const fixedWidth = int32Reader.read(buffer);
    const lineHeight = int32Reader.read(buffer);
    const uiHeight = int32Reader.read(buffer);
    const wordBreak = booleanReader.read(buffer);
    const hasFixedWidth = booleanReader.read(buffer);

    const charCount = int32Reader.read(buffer);
    const chardatas = [];
    for (let i = 0; i < charCount; i++) {
      chardatas.push({
        base: int32Reader.read(buffer),
        code: int32Reader.read(buffer),
        halfwidth: booleanReader.read(buffer),
        advanceX: int32Reader.read(buffer),
        lineHeight: int32Reader.read(buffer),
        offsetX: int32Reader.read(buffer),
        offsetY: int32Reader.read(buffer),
        x: int32Reader.read(buffer),
        y: int32Reader.read(buffer),
        width: int32Reader.read(buffer),
        height: int32Reader.read(buffer),
        u0: int32Reader.read(buffer),
        v0: int32Reader.read(buffer),
        u1: int32Reader.read(buffer),
        v1: int32Reader.read(buffer),
      });
    }

    const indexCount = int32Reader.read(buffer);
    const indices: number[] = [];
    for (let i = 0; i < indexCount; i++) {
      indices.push(int32Reader.read(buffer));
    }

    const fontData = {
      name,
      filename,
      base: baseVal,
      fixedWidth,
      lineHeight,
      uiHeight,
      wordBreak,
      hasFixedWidth,
      atlas: name,
      chardatas,
      indices,
    };

    return {
      export: {
        type: "json",
        data: JSON.stringify(fontData, null, "\t"),
      },
    };
  },

  write() {
    throw new Error("BitmapFontContentReader.write not implemented");
  },
};