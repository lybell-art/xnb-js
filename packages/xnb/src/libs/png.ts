import * as pako from "pako";
import type { PakoOptions } from "@lijspoop/xnb";

// ============================================================================
// ByteReader для Big Endian
// ============================================================================
class ByteReader {
  private view: DataView;
  offset = 0;
  constructor(buffer: ArrayBufferLike | Uint8Array) {
    const buf = buffer instanceof Uint8Array ? buffer.buffer : buffer;
    this.view = new DataView(buf);
  }
  readUint8() {
    return this.view.getUint8(this.offset++);
  }
  readUint32() {
    const v = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }
  readBytes(count: number) {
    const bytes = new Uint8Array(
      this.view.buffer,
      this.view.byteOffset + this.offset,
      count,
    );
    this.offset += count;
    return bytes;
  }
  readChar(): string {
    return String.fromCharCode(this.readUint8());
  }
  readChars(count: number): string {
    const chars: number[] = new Array(count);
    for (let i = 0; i < count; i++) {
      chars[i] = this.readUint8();
    }
    return String.fromCharCode.apply(null, chars);
  }
  skip(bytes: number) {
    this.offset += bytes;
  }
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

enum ColorType {
  GREYSCALE = 0,
  TRUECOLOUR = 2,
  INDEXED_COLOUR = 3,
  GREYSCALE_ALPHA = 4,
  TRUECOLOUR_ALPHA = 6,
}

export interface PngInfo {
  width: number;
  height: number;
  depth: 8 | 16;
  channels: 1 | 2 | 3 | 4;
  data: Uint8Array | Uint16Array;
  palette?: Array<[number, number, number] | [number, number, number, number]>;
  text?: Record<string, string>;
  resolution?: { x: number; y: number; unit: 0 | 1 };
}

// ============================================================================
// PNG-фильтры (работают с переданными буферами)
// ============================================================================
function unfilterSub(cur: Uint8Array, out: Uint8Array, bpp: number) {
  for (let i = 0; i < bpp; i++) out[i] = cur[i];
  for (let i = bpp; i < cur.length; i++) {
    out[i] = (cur[i] + out[i - bpp]) & 0xff;
  }
}

function unfilterUp(cur: Uint8Array, out: Uint8Array, prev: Uint8Array) {
  if (prev.length === 0) {
    out.set(cur);
  } else {
    for (let i = 0; i < cur.length; i++) {
      out[i] = (cur[i] + prev[i]) & 0xff;
    }
  }
}

function unfilterAverage(
  cur: Uint8Array,
  out: Uint8Array,
  prev: Uint8Array,
  bpp: number,
) {
  if (prev.length === 0) {
    for (let i = 0; i < bpp; i++) out[i] = cur[i];
    for (let i = bpp; i < cur.length; i++) {
      out[i] = (cur[i] + (out[i - bpp] >> 1)) & 0xff;
    }
  } else {
    for (let i = 0; i < bpp; i++) {
      out[i] = (cur[i] + (prev[i] >> 1)) & 0xff;
    }
    for (let i = bpp; i < cur.length; i++) {
      out[i] = (cur[i] + ((out[i - bpp] + prev[i]) >> 1)) & 0xff;
    }
  }
}

function paethPredictor(a: number, b: number, c: number) {
  const p = a + b - c;
  const pa = Math.abs(p - a),
    pb = Math.abs(p - b),
    pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterPaeth(
  cur: Uint8Array,
  out: Uint8Array,
  prev: Uint8Array,
  bpp: number,
) {
  if (prev.length === 0) {
    for (let i = 0; i < bpp; i++) out[i] = cur[i];
    for (let i = bpp; i < cur.length; i++) {
      out[i] = (cur[i] + out[i - bpp]) & 0xff;
    }
  } else {
    for (let i = 0; i < bpp; i++) {
      out[i] = (cur[i] + prev[i]) & 0xff;
    }
    for (let i = bpp; i < cur.length; i++) {
      out[i] = (cur[i] + paethPredictor(out[i - bpp], prev[i], prev[i - bpp])) &
        0xff;
    }
  }
}

/**
 * Синхронная версия fromPNG с использованием pako.inflate.
 */
export function fromPNG(
  buffer: ArrayBuffer | Uint8Array,
  options?: {
    pako?: PakoOptions;
  },
): PngInfo {
  const buf = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
  const reader = new ByteReader(buf);

  // Проверка сигнатуры
  for (let i = 0; i < 8; i++) {
    if (reader.readUint8() !== PNG_SIGNATURE[i]) {
      throw new Error("Invalid PNG signature");
    }
  }

  let width = 0,
    height = 0,
    depth: 8 | 16 = 8,
    colorType: ColorType = ColorType.TRUECOLOUR_ALPHA;
  let palette: Array<[number, number, number, number]> | undefined;
  const text: Record<string, string> = {};
  let resolution: PngInfo["resolution"];
  const idatChunks: Uint8Array[] = [];
  let tRNS: Uint8Array | undefined;

  // Парсинг чанков
  while (reader.offset < buf.length) {
    const length = reader.readUint32();
    const type = reader.readChars(4);
    const chunkStart = reader.offset;

    if (type === "IHDR") {
      width = reader.readUint32();
      height = reader.readUint32();
      depth = reader.readUint8() as 8 | 16;
      colorType = reader.readUint8();
      reader.skip(2);
    } else if (type === "PLTE") {
      const count = length / 3;
      palette = [];
      for (let i = 0; i < count; i++) {
        palette.push([
          reader.readUint8(),
          reader.readUint8(),
          reader.readUint8(),
          255,
        ]);
      }
    } else if (type === "tRNS") {
      if (colorType === ColorType.INDEXED_COLOUR) {
        tRNS = reader.readBytes(length);
      } else {
        reader.skip(length);
      }
    } else if (type === "IDAT") {
      idatChunks.push(reader.readBytes(length));
    } else if (type === "IEND") {
      break;
    } else if (type === "tEXt") {
      const chars: number[] = [];
      let ch: number;
      while ((ch = reader.readUint8()) !== 0) chars.push(ch);
      const keyword = String.fromCharCode.apply(null, chars);
      const value = reader.readChars(length - keyword.length - 1);
      text[keyword] = value;
    } else if (type === "pHYs") {
      resolution = {
        x: reader.readUint32(),
        y: reader.readUint32(),
        unit: reader.readUint8() as 0 | 1,
      };
    } else {
      reader.skip(length);
    }
    reader.offset = chunkStart + length + 4; // CRC
  }

  // Объединяем IDAT чанки в один буфер
  const totalLen = idatChunks.reduce((sum, c) => sum + c.length, 0);
  const compressed = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, pos);
    pos += chunk.length;
  }

  const rawData = pako.inflate(compressed, options?.pako?.inflate);

  // Далее всё как в исходной синхронной версии (фильтры, конвертация)
  const bpp = colorType === ColorType.INDEXED_COLOUR
    ? 1
    : colorType === ColorType.GREYSCALE
    ? 1
    : colorType === ColorType.GREYSCALE_ALPHA
    ? 2
    : colorType === ColorType.TRUECOLOUR
    ? 3
    : 4;
  const sampleBytes = depth / 8;
  const stride = width * bpp * sampleBytes;
  const pixels = width * height;
  const finalData = new Uint8Array(pixels * 4);

  if (colorType === ColorType.INDEXED_COLOUR && palette && tRNS) {
    for (let i = 0; i < tRNS.length && i < palette.length; i++) {
      palette[i][3] = tRNS[i];
    }
  }

  const convertLine = (raw: Uint8Array, y: number) => {
    const outOffset = y * width * 4;
    if (colorType === ColorType.INDEXED_COLOUR && palette) {
      for (let x = 0; x < width; x++) {
        const idx = raw[x];
        const [r, g, b, a] = palette[idx] || [0, 0, 0, 255];
        const off = outOffset + x * 4;
        finalData[off] = r;
        finalData[off + 1] = g;
        finalData[off + 2] = b;
        finalData[off + 3] = a;
      }
    } else if (colorType === ColorType.GREYSCALE) {
      if (depth === 8) {
        for (let x = 0; x < width; x++) {
          const v = raw[x];
          const off = outOffset + x * 4;
          finalData[off] = v;
          finalData[off + 1] = v;
          finalData[off + 2] = v;
          finalData[off + 3] = 255;
        }
      } else {
        for (let x = 0; x < width; x++) {
          const i = x * 2;
          const v = ((raw[i] << 8) | raw[i + 1]) >> 8;
          const off = outOffset + x * 4;
          finalData[off] = v;
          finalData[off + 1] = v;
          finalData[off + 2] = v;
          finalData[off + 3] = 255;
        }
      }
    } else if (colorType === ColorType.TRUECOLOUR) {
      if (depth === 8) {
        for (let x = 0; x < width; x++) {
          const i = x * 3;
          const off = outOffset + x * 4;
          finalData[off] = raw[i];
          finalData[off + 1] = raw[i + 1];
          finalData[off + 2] = raw[i + 2];
          finalData[off + 3] = 255;
        }
      } else {
        for (let x = 0; x < width; x++) {
          const i = x * 6;
          finalData[outOffset + x * 4] = ((raw[i] << 8) | raw[i + 1]) >> 8;
          finalData[outOffset + x * 4 + 1] =
            ((raw[i + 2] << 8) | raw[i + 3]) >> 8;
          finalData[outOffset + x * 4 + 2] =
            ((raw[i + 4] << 8) | raw[i + 5]) >> 8;
          finalData[outOffset + x * 4 + 3] = 255;
        }
      }
    } else if (colorType === ColorType.TRUECOLOUR_ALPHA) {
      if (depth === 8) {
        finalData.set(raw, outOffset);
      } else {
        for (let x = 0; x < width; x++) {
          const i = x * 8;
          finalData[outOffset + x * 4] = ((raw[i] << 8) | raw[i + 1]) >> 8;
          finalData[outOffset + x * 4 + 1] =
            ((raw[i + 2] << 8) | raw[i + 3]) >> 8;
          finalData[outOffset + x * 4 + 2] =
            ((raw[i + 4] << 8) | raw[i + 5]) >> 8;
          finalData[outOffset + x * 4 + 3] =
            ((raw[i + 6] << 8) | raw[i + 7]) >> 8;
        }
      }
    }
  };

  // Фильтрация и потоковая конвертация
  const buf1 = new Uint8Array(stride);
  const buf2 = new Uint8Array(stride);
  let curRaw = buf1;
  let prevRaw = new Uint8Array(0);
  let rawPos = 0;

  for (let y = 0; y < height; y++) {
    const filter = rawData[rawPos++];
    const srcLine = rawData.subarray(rawPos, rawPos + stride);
    rawPos += stride;

    switch (filter) {
      case 0:
        curRaw.set(srcLine);
        break;
      case 1:
        unfilterSub(srcLine, curRaw, bpp);
        break;
      case 2:
        unfilterUp(srcLine, curRaw, prevRaw);
        break;
      case 3:
        unfilterAverage(srcLine, curRaw, prevRaw, bpp);
        break;
      case 4:
        unfilterPaeth(srcLine, curRaw, prevRaw, bpp);
        break;
      default:
        throw new Error(`Unknown filter: ${filter}`);
    }

    convertLine(curRaw, y);

    if (y % 2 === 0) {
      curRaw = buf2;
      prevRaw = buf1;
    } else {
      curRaw = buf1;
      prevRaw = buf2;
    }
  }

  return {
    width,
    height,
    depth: 8,
    channels: 4,
    data: finalData,
    palette: undefined,
    text,
    resolution,
  };
}

// ============================================================================
// Вспомогательные функции для toPNG
// ============================================================================
const CRC_TABLE: number[] = (() => {
  const t = new Array<number>(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    t[n] = c;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createChunk(type: string, payload: Uint8Array): Uint8Array {
  const len = payload.length;
  const buf = new ArrayBuffer(12 + len);
  const view = new DataView(buf);
  view.setUint32(0, len, false);
  view.setUint8(4, type.charCodeAt(0));
  view.setUint8(5, type.charCodeAt(1));
  view.setUint8(6, type.charCodeAt(2));
  view.setUint8(7, type.charCodeAt(3));
  new Uint8Array(buf, 8, len).set(payload);
  const crcInput = new Uint8Array(buf, 4, len + 4);
  view.setUint32(8 + len, crc32(crcInput), false);
  return new Uint8Array(buf);
}

function encodePngHeader(
  width: number,
  height: number,
  depth: 8 | 16,
  colorType: number,
): Uint8Array {
  const data = new Uint8Array(13);
  const view = new DataView(data.buffer);
  view.setUint32(0, width, false);
  view.setUint32(4, height, false);
  view.setUint8(8, depth);
  view.setUint8(9, colorType);
  view.setUint8(10, 0); // compression
  view.setUint8(11, 0); // filter
  view.setUint8(12, 0); // interlace
  return createChunk("IHDR", data);
}

/**
 * Синхронная версия toPNG с использованием pako.deflate.
 */
export function toPNG(
  width: number,
  height: number,
  data: Uint8Array | Uint16Array,
  opts?: {
    palette?: boolean;
    pako?: PakoOptions;
  },
): Uint8Array {
  const totalPixels = width * height;
  let depth: 8 | 16 = 8;
  let channels: number;
  let bytesPerSample = 1;

  if (data instanceof Uint16Array || data.BYTES_PER_ELEMENT === 2) {
    depth = 16;
    bytesPerSample = 2;
    channels = data.length / (totalPixels * bytesPerSample);
  } else {
    channels = data.length / totalPixels;
  }

  if (!Number.isInteger(channels) || channels < 1 || channels > 4) {
    throw new Error(
      `Invalid data length: expected ${totalPixels * channels} bytes, got ${data.length}`,
    );
  }

  let colorType: number;
  if (opts?.palette && channels === 1) {
    colorType = 3; // indexed
  } else {
    switch (channels) {
      case 1: colorType = 0; break;
      case 2: colorType = 4; break;
      case 3: colorType = 2; break;
      case 4: colorType = 6; break;
      default: throw new Error("Unsupported channels");
    }
  }

  const stride = width * channels * bytesPerSample;
  const rawData = new Uint8Array(height * (1 + stride));

  const src = data instanceof Uint16Array
    ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

  for (let y = 0; y < height; y++) {
    const outRow = new Uint8Array(
      rawData.buffer,
      rawData.byteOffset + y * (1 + stride),
      1 + stride,
    );
    outRow[0] = 0; // filter None
    outRow.set(src.subarray(y * stride, (y + 1) * stride), 1);
  }

  const deflated = pako.deflate(rawData, {
    level: 1,
    ...opts?.pako?.deflate,
  });

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = encodePngHeader(width, height, depth, colorType);
  const idat = createChunk("IDAT", deflated);
  const iend = createChunk("IEND", new Uint8Array(0));

  const result = new Uint8Array(
    signature.length + ihdr.length + idat.length + iend.length,
  );
  let off = 0;
  result.set(signature, off);
  off += signature.length;
  result.set(ihdr, off);
  off += ihdr.length;
  result.set(idat, off);
  off += idat.length;
  result.set(iend, off);
  return result;
}