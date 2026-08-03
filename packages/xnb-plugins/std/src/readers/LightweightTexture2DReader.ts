import type { ReaderDefinitionBase, XnbContentObject } from "@lijspoop/xnb";


export interface LightweightTexture2DContent extends XnbContentObject {
  format: number;
  export: {
    type: string;
    data: Uint8Array;
    width: number;
    height: number;
  };
}

export const LightweightTexture2DReader = {
  type: "Texture2D",
  isValueType: false,
  fullTypes: ["Microsoft.Xna.Framework.Content.Texture2DReader"],

  read(buffer) {
    const format = buffer.readInt32();
    const width = buffer.readUInt32();
    const height = buffer.readUInt32();
    const mipCount = buffer.readUInt32();

    if (mipCount > 1) {
      console.warn(`Found mipcount of ${mipCount}, only the first will be used.`);
    }

    const dataSize = buffer.readUInt32();
    const rawData = new Uint8Array(buffer.read(dataSize));

    if (format !== 0) {
      throw new Error("Compressed texture format is not supported!");
    }

    // Convert from premultiplied alpha to straight alpha
    const data = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i += 4) {
      const alpha = rawData[i + 3];
      if (alpha > 0) {
        const invAlpha = 255 / alpha;
        data[i]     = Math.min(Math.ceil(rawData[i]     * invAlpha), 255);
        data[i + 1] = Math.min(Math.ceil(rawData[i + 1] * invAlpha), 255);
        data[i + 2] = Math.min(Math.ceil(rawData[i + 2] * invAlpha), 255);
        data[i + 3] = alpha;
      } else {
        data[i]     = rawData[i];
        data[i + 1] = rawData[i + 1];
        data[i + 2] = rawData[i + 2];
        data[i + 3] = 0;
      }
    }

    return {
      format,
      export: {
        type: "Texture2D",
        data,
        width,
        height,
      },
    };
  },

  write(buffer, content, resolver) {
    if (content.format !== 0) {
      throw new Error("Compressed texture format is not supported!");
    }

    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.Texture2DReader");

    buffer.writeInt32(content.format);
    buffer.writeUInt32(content.export.width);
    buffer.writeUInt32(content.export.height);
    buffer.writeUInt32(1); // mipCount

    const srcData: Uint8Array = content.export.data instanceof Uint8Array
      ? content.export.data
      : new Uint8Array(content.export.data);

    // Convert from straight alpha to premultiplied alpha
    const premulData = new Uint8Array(srcData.length);
    for (let i = 0; i < srcData.length; i += 4) {
      const alpha = srcData[i + 3] / 255;
      premulData[i]     = Math.floor(srcData[i]     * alpha);
      premulData[i + 1] = Math.floor(srcData[i + 1] * alpha);
      premulData[i + 2] = Math.floor(srcData[i + 2] * alpha);
      premulData[i + 3] = srcData[i + 3];
    }

    buffer.writeUInt32(premulData.length);
    buffer.concat(premulData);
  },
} satisfies ReaderDefinitionBase<LightweightTexture2DContent>;