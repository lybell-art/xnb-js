import type {  ReaderDefinitionBase } from "@lijspoop/xnb";
import * as dxt from "../libs/dxt.ts";
import { convertTo5551, convertFrom5551 } from "../libs/bgra5551.ts";

/**
 * Дополнительная информация о текстуре (для iOS Stardew Valley 1.5).
 */
interface TextureAdditional {
  usedWidth: number;
  usedHeight: number;
}

/**
 * Данные текстуры, возвращаемые/принимаемые Texture2DReader.
 */
export interface Texture2DContent {
  format: number;
  export: {
    type: string;
    data: Uint8Array;
    width: number;
    height: number;
  };
  additional?: TextureAdditional;
}

/**
 * Полноценный Texture2DReader с поддержкой:
 * - несжатых изображений (format 0)
 * - DXT1/3/5 (formats 4,5,6)
 * - bgra5551 (format 2)
 * - Stardew Valley 1.5 iOS (упакованные usedWidth/usedHeight)
 */
export const Texture2DReader = {
  type: "Texture2D",
  isValueType: false,
  fullTypes: ["Microsoft.Xna.Framework.Content.Texture2DReader"],

  read(buffer) {
    const format = buffer.readInt32();
    let width = buffer.readUInt32();
    let height = buffer.readUInt32();
    const mipCount = buffer.readUInt32();
    let usedWidth: number | null = null;
    let usedHeight: number | null = null;

    if (mipCount > 1) {
      console.warn(`Found mipcount of ${mipCount}, only the first will be used.`);
    }

    const dataSize = buffer.readUInt32();

    // Stardew Valley 1.5 iOS adjustment
    if (width * height * 4 > dataSize) {
      usedWidth = (width >> 16) & 0xffff;
      width = width & 0xffff;
      usedHeight = (height >> 16) & 0xffff;
      height = height & 0xffff;
      if (width * height * 4 !== dataSize) {
        console.warn(`invalid width & height! ${width} x ${height}`);
      }
    }

    const rawData = buffer.read(dataSize);
    let data = rawData instanceof ArrayBuffer ? new Uint8Array(rawData) : rawData;

    // Декомпрессия в зависимости от формата
    if (format === 4) {
      data = dxt.decompress(data, width, height, dxt.flags.DXT1);
    } else if (format === 5) {
      data = dxt.decompress(data, width, height, dxt.flags.DXT3);
    } else if (format === 6) {
      data = dxt.decompress(data, width, height, dxt.flags.DXT5);
    } else if (format === 2) {
      data = convertFrom5551(data);
    } else if (format !== 0) {
      throw new Error(`Non-implemented Texture2D format type (${format}) found.`);
    }

    // Если после декомпрессии вернулся ArrayBuffer, оборачиваем в Uint8Array
    if (data instanceof ArrayBuffer) {
      data = new Uint8Array(data);
    }

    // Преобразование premultiplied alpha → straight alpha
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha > 0) {
        const invAlpha = 255 / alpha;
        data[i]     = Math.min(Math.ceil(data[i]     * invAlpha), 255);
        data[i + 1] = Math.min(Math.ceil(data[i + 1] * invAlpha), 255);
        data[i + 2] = Math.min(Math.ceil(data[i + 2] * invAlpha), 255);
        data[i + 3] = alpha;
      } else {
        // полностью прозрачный пиксель — оставляем нули
        data[i]     = data[i];
        data[i + 1] = data[i + 1];
        data[i + 2] = data[i + 2];
        data[i + 3] = 0;
      }
    }

    const result: Texture2DContent = {
      format,
      export: {
        type: "Texture2D",
        data,
        width,
        height,
      },
    };

    if (usedWidth !== null && usedHeight !== null) {
      result.additional = { usedWidth, usedHeight };
    }

    return result;
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.Texture2DReader");

    let width: number = content.export.width;
    let height: number = content.export.height;
    if (content.additional != null) {
      width = width | (content.additional.usedWidth << 16);
      height = height | (content.additional.usedHeight << 16);
    }

    buffer.writeInt32(content.format);
    buffer.writeUInt32(width);
    buffer.writeUInt32(height);
    buffer.writeUInt32(1); // mipCount

    // Копируем данные, чтобы не испортить оригинал при преобразовании альфы
    const srcData = content.export.data instanceof Uint8Array
      ? new Uint8Array(content.export.data)
      : new Uint8Array(content.export.data);
    const premul = new Uint8Array(srcData.length);

    // straight alpha → premultiplied alpha
    for (let i = 0; i < srcData.length; i += 4) {
      const a = srcData[i + 3] / 255;
      premul[i]     = Math.floor(srcData[i]     * a);
      premul[i + 1] = Math.floor(srcData[i + 1] * a);
      premul[i + 2] = Math.floor(srcData[i + 2] * a);
      premul[i + 3] = srcData[i + 3];
    }

    let finalData: Uint8Array;
    if (content.format === 4) {
      finalData = dxt.compress(premul, width, height, dxt.flags.DXT1);
    } else if (content.format === 5) {
      finalData = dxt.compress(premul, width, height, dxt.flags.DXT3);
    } else if (content.format === 6) {
      finalData = dxt.compress(premul, width, height, dxt.flags.DXT5);
    } else if (content.format === 2) {
      finalData = convertTo5551(premul);
    } else {
      finalData = premul; // format 0 — без сжатия
    }

    buffer.writeUInt32(finalData.byteLength);
    buffer.concat(finalData);
  },
} satisfies ReaderDefinitionBase<Texture2DContent>;