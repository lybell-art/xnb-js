import { setAlphaCodeBook } from "./alphaCompressor.ts";

/**
 * Распаковка 16-битного цвета 5:6:5 в RGBA (8 бит на канал, альфа = 255).
 */
function unpack565(color16bit: number): [number, number, number, number] {
  const red = (color16bit >> 11) & 0x1f;
  const green = (color16bit >> 5) & 0x3f;
  const blue = color16bit & 0x1f;

  return [
    (red << 3) | (red >> 2),
    (green << 2) | (green >> 4),
    (blue << 3) | (blue >> 2),
    255,
  ];
}

/**
 * Линейная интерполяция между двумя массивами RGBA.
 */
function interpolateColorArray(
  a: readonly number[],
  b: readonly number[],
  amount: number
): number[] {
  const result = a.map((aColor, i) => Math.floor(aColor * (1 - amount) + b[i] * amount));
  result[3] = 255;
  return result;
}

/**
 * Распаковка четырёх цветов из блока DXT (2 эталонных + 2 интерполированных).
 */
function unpackColorCodes(
  block: Uint8Array,
  offset: number,
  isDxt1: boolean
): [number[], number[], number[], number[]] {
  const color1 = block[offset] | (block[offset + 1] << 8);
  const color2 = block[offset + 2] | (block[offset + 3] << 8);

  const unpackedColor1 = unpack565(color1);
  const unpackedColor2 = unpack565(color2);

  return [
    unpackedColor1,
    unpackedColor2,
    isDxt1 && color1 <= color2
      ? interpolateColorArray(unpackedColor1, unpackedColor2, 1 / 2)
      : interpolateColorArray(unpackedColor1, unpackedColor2, 1 / 3),
    isDxt1 && color1 <= color2
      ? [0, 0, 0, 0]
      : interpolateColorArray(unpackedColor1, unpackedColor2, 2 / 3),
  ];
}

/**
 * Распаковка 2-битных индексов (4×4 блока) из 4 байт.
 */
function unpackIndices(block: Uint8Array, blockOffset: number): Uint8Array {
  const result = new Uint8Array(16);
  for (let i = 0; i < 4; i++) {
    const packedIndices = block[blockOffset + 4 + i];
    result[i * 4 + 0] = packedIndices & 0x3;
    result[i * 4 + 1] = (packedIndices >> 2) & 0x3;
    result[i * 4 + 2] = (packedIndices >> 4) & 0x3;
    result[i * 4 + 3] = (packedIndices >> 6) & 0x3;
  }
  return result;
}

/**
 * Декомпрессия цветовой части DXT-блока.
 */
function decompressColor(
  rgba: Uint8Array,
  block: Uint8Array,
  offset: number,
  isDxt1: boolean
): void {
  const colorCode = unpackColorCodes(block, offset, isDxt1);
  const indices = unpackIndices(block, offset);

  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 4; j++) {
      rgba[4 * i + j] = colorCode[indices[i]][j];
    }
  }
}

/**
 * Декомпрессия альфа-канала DXT3.
 */
function decompressAlphaDxt3(
  rgba: Uint8Array,
  block: Uint8Array,
  offset: number
): void {
  for (let i = 0; i < 8; i++) {
    const quant = block[offset + i];
    const lo = quant & 0x0f;
    const hi = quant & 0xf0;

    rgba[8 * i + 3] = lo | (lo << 4);
    rgba[8 * i + 7] = hi | (hi >> 4);
  }
}

/**
 * Декомпрессия альфа-канала DXT5.
 */
function decompressAlphaDxt5(
  rgba: Uint8Array,
  block: Uint8Array,
  offset: number
): void {
  const alpha0 = block[offset];
  const alpha1 = block[offset + 1];

  const codes = setAlphaCodeBook(
    alpha0,
    alpha1,
    alpha0 <= alpha1 ? 5 : 7
  );

  const indices = new Uint8Array(16);
  let indicePointer = 0;
  let bytePointer = offset + 2;

  for (let i = 0; i < 2; i++) {
    let value = 0;
    for (let j = 0; j < 3; j++) {
      const byte = block[bytePointer];
      value |= byte << (8 * j);
      bytePointer++;
    }

    for (let j = 0; j < 8; j++) {
      const index = (value >> (3 * j)) & 0x7;
      indices[indicePointer] = index;
      indicePointer++;
    }
  }

  for (let i = 0; i < 16; i++) {
    rgba[4 * i + 3] = codes[indices[i]];
  }
}

export { decompressColor, decompressAlphaDxt3, decompressAlphaDxt5 };