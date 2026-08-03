import type {
  ReaderDefinitionBase,
  BufferReader,
  BufferWriter,
  ReaderResolver,
} from "@lijspoop/xnb";

type PngExport = {
  type: "png";
  data: Uint8Array;
  width: number;
  height: number;
};

type PngInfo = {
  num: number;
  text: string;
  format: number;
  export: PngExport;
};

export const PngReader = {
  type: "PngReader",
  isValueType: false,
  fullTypes: ["game.content.PngReader"],

  read(buffer, resolver) {
    const int32Reader = resolver.getReader("Int32");
    const stringReader = resolver.getReader("String");

    const num = int32Reader.read(buffer);
    const text = stringReader.read(buffer);
    const width = int32Reader.read(buffer);
    const height = int32Reader.read(buffer);
    const count = int32Reader.read(buffer);

    const rawData = new Uint8Array(buffer.read(count));

    // Преобразование premultiplied alpha → straight alpha
    for (let i = 0; i < rawData.length; i += 4) {
      const alpha = rawData[i + 3];
      if (alpha > 0) {
        const invAlpha = 255 / alpha;
        rawData[i] = Math.min(Math.ceil(rawData[i] * invAlpha), 255);
        rawData[i + 1] = Math.min(Math.ceil(rawData[i + 1] * invAlpha), 255);
        rawData[i + 2] = Math.min(Math.ceil(rawData[i + 2] * invAlpha), 255);
      } else {
        rawData[i] = rawData[i + 1] = rawData[i + 2] = 0;
      }
    }

    return {
      num,
      text,
      format: 0, // SurfaceFormat.Color
      export: {
        type: "png",
        data: rawData,
        width,
        height,
      },
    };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "game.content.PngReader");

    const int32Reader = resolver.getReader("Int32");
    const stringReader = resolver.getReader("String");

    const num = content.num || 0;
    const text = content.text || "";
    const width = content.export.width;
    const height = content.export.height;
    const pixelData = new Uint8Array(content.export.data);

    // Преобразование straight alpha → premultiplied alpha
    for (let i = 0; i < pixelData.length; i += 4) {
      const alpha = pixelData[i + 3] / 255;
      pixelData[i] = Math.floor(pixelData[i] * alpha);
      pixelData[i + 1] = Math.floor(pixelData[i + 1] * alpha);
      pixelData[i + 2] = Math.floor(pixelData[i + 2] * alpha);
    }

    int32Reader.write(buffer, num);
    stringReader.write(buffer, text, resolver);
    int32Reader.write(buffer, width);
    int32Reader.write(buffer, height);
    int32Reader.write(buffer, pixelData.length);
    buffer.concat(pixelData);

    console.warn("PngReader.write has not been verified");
  },
} satisfies ReaderDefinitionBase<PngInfo>;