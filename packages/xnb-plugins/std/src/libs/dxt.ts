/** 
 * @link https://github.com/oblivioncth/libsquish
 * @module dxt
 * @license
-----------------------------------------------------------------------------
	Copyright (c) 2006 Simon Brown                          si@sjbrown.co.uk
	Permission is hereby granted, free of charge, to any person obtaining
	a copy of this software and associated documentation files (the 
	"Software"), to	deal in the Software without restriction, including
	without limitation the rights to use, copy, modify, merge, publish,
	distribute, sublicense, and/or sell copies of the Software, and to 
	permit persons to whom the Software is furnished to do so, subject to 
	the following conditions:
	The above copyright notice and this permission notice shall be included
	in all copies or substantial portions of the Software.
	THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
	OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF 
	MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
	IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY 
	CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, 
	TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE 
	SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
	
-------------------------------------------------------------------------- */
import {
  kDxt1, kDxt3, kDxt5,
  kColourIterativeClusterFit, kColourClusterFit, kColourRangeFit,
  kColourMetricPerceptual, kColourMetricUniform, kWeightColourByAlpha
} from "./dxt/constant.ts";
import { ColorSet, SingleColourFit, RangeFit, ClusterFit } from "./dxt/colorFits.ts";
import { compressAlphaDxt3, compressAlphaDxt5 } from "./dxt/alphaCompressor.ts";
import { decompressColor, decompressAlphaDxt3, decompressAlphaDxt5 } from "./dxt/decompressor.ts";

// Внутренние константы
const DXT1_COMPRESSED_BYTES = 8;
const DXT5_COMPRESSED_BYTES = 16;
const COLORS = 4;
const DECOMPRESSED_BLOCK_SIZE = 16;

// Типы для callback'ов
type BlockCallback = (x: number, y: number) => void;
type RectCallback = (x: number, y: number) => void;

// Вспомогательные функции
function blockRepeat(width: number, height: number, func: BlockCallback): void {
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      func(x, y);
    }
  }
}

function rectRepeat(func: RectCallback): void {
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      func(x, y);
    }
  }
}

function FixFlags(flags: number): number {
  let method = flags & (kDxt1 | kDxt3 | kDxt5);
  let fit = flags & (kColourIterativeClusterFit | kColourClusterFit | kColourRangeFit);
  let metric = flags & (kColourMetricPerceptual | kColourMetricUniform);
  const extra = flags & kWeightColourByAlpha;

  if (method !== kDxt3 && method !== kDxt5)
    method = kDxt1;
  if (fit !== kColourRangeFit && fit !== kColourIterativeClusterFit)
    fit = kColourClusterFit;
  if (metric !== kColourMetricUniform)
    metric = kColourMetricPerceptual;

  return method | fit | metric | extra;
}

function GetStorageRequirements(width: number, height: number, flags: number): number {
  flags = FixFlags(flags);
  const blockcount = Math.floor((width + 3) / 4) * Math.floor((height + 3) / 4);
  const blocksize = (flags & kDxt1) !== 0 ? DXT1_COMPRESSED_BYTES : DXT5_COMPRESSED_BYTES;
  return blockcount * blocksize;
}

// Извлечение цветового блока 4x4
function extractColorBlock(
  img: Uint8Array,
  { x = 0, y = 0, width = 0, height = 0 }: { x?: number; y?: number; width?: number; height?: number }
): { block: Uint8Array; mask: number } {
  const block = new Uint8Array(DECOMPRESSED_BLOCK_SIZE * COLORS);
  let mask = 0;
  let blockColorOffset = 0;

  rectRepeat((px, py) => {
    const sx = x + px;
    const sy = y + py;
    if (sx < width && sy < height) {
      let sourceColorOffset = COLORS * (width * sy + sx);
      for (let i = 0; i < COLORS; i++) {
        block[blockColorOffset++] = img[sourceColorOffset++];
      }
      mask |= 1 << (4 * py + px);
    } else {
      blockColorOffset += COLORS;
    }
  });

  return { block, mask };
}

// Копирование распакованного блока в результирующее изображение
function copyBuffer(
  result: Uint8Array,
  block: Uint8Array,
  { x = 0, y = 0, width = 0, height = 0 }: { x?: number; y?: number; width?: number; height?: number }
): void {
  let blockColorOffset = 0;
  rectRepeat((px, py) => {
    const sx = x + px;
    const sy = y + py;
    if (sx < width && sy < height) {
      const resultColorOffset = COLORS * (width * sy + sx);
      for (let i = 0; i < COLORS; i++) {
        result[resultColorOffset + i] = block[blockColorOffset++];
      }
    } else {
      blockColorOffset += COLORS;
    }
  });
}

// Выбор компрессора в зависимости от количества цветов и флагов
function getCompressor(colorSet: ColorSet): SingleColourFit | RangeFit | ClusterFit {
  if (colorSet.count === 1) return new SingleColourFit(colorSet);
  if ((colorSet.flags & kColourRangeFit) !== 0 || colorSet.count === 0) return new RangeFit(colorSet);
  return new ClusterFit(colorSet);
}

// Сжатие одного блока с учётом маски
function CompressMasked(
  rgba: Uint8Array,
  mask: number,
  result: Uint8Array,
  offset: number,
  flags: number
): void {
  flags = FixFlags(flags);
  const colorOffset = (flags & (kDxt3 | kDxt5)) !== 0 ? 8 : 0;

  const colors = new ColorSet(rgba, mask, flags);
  const compressor = getCompressor(colors);
  compressor.compress(result, offset + colorOffset);

  if ((flags & kDxt3) !== 0) compressAlphaDxt3(rgba, mask, result, offset);
  else if ((flags & kDxt5) !== 0) compressAlphaDxt5(rgba, mask, result, offset);
}

// Декомпрессия одного блока
function decompressBlock(
  result: Uint8Array,
  block: Uint8Array,
  offset: number,
  flags: number
): void {
  flags = FixFlags(flags);
  const colorOffset = (flags & (kDxt3 | kDxt5)) !== 0 ? 8 : 0;

  decompressColor(result, block, offset + colorOffset, (flags & kDxt1) !== 0);

  if ((flags & kDxt3) !== 0) decompressAlphaDxt3(result, block, offset);
  else if ((flags & kDxt5) !== 0) decompressAlphaDxt5(result, block, offset);
}

// Сжатие всего изображения
function compressImage(
  source: Uint8Array,
  width: number,
  height: number,
  result: Uint8Array,
  flags: number
): void {
  flags = FixFlags(flags);
  const bytesPerBlock = (flags & kDxt1) !== 0 ? DXT1_COMPRESSED_BYTES : DXT5_COMPRESSED_BYTES;
  let targetBlockPointer = 0;

  blockRepeat(width, height, (x, y) => {
    const { block: sourceRGBA, mask } = extractColorBlock(source, { x, y, width, height });
    CompressMasked(sourceRGBA, mask, result, targetBlockPointer, flags);
    targetBlockPointer += bytesPerBlock;
  });
}

// Распаковка всего изображения
function decompressImage(
  result: Uint8Array,
  width: number,
  height: number,
  source: Uint8Array,
  flags: number
): void {
  flags = FixFlags(flags);
  const bytesPerBlock = (flags & kDxt1) !== 0 ? DXT1_COMPRESSED_BYTES : DXT5_COMPRESSED_BYTES;
  let sourceBlockPointer = 0;

  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      const targetRGBA = new Uint8Array(DECOMPRESSED_BLOCK_SIZE * COLORS);
      decompressBlock(targetRGBA, source, sourceBlockPointer, flags);
      copyBuffer(result, targetRGBA, { x, y, width, height });
      sourceBlockPointer += bytesPerBlock;
    }
  }
}

// Публичные флаги
const flags = {
  DXT1: kDxt1,
  DXT3: kDxt3,
  DXT5: kDxt5,
  ColourIterativeClusterFit: kColourIterativeClusterFit,
  ColourClusterFit: kColourClusterFit,
  ColourRangeFit: kColourRangeFit,
  ColourMetricPerceptual: kColourMetricPerceptual,
  ColourMetricUniform: kColourMetricUniform,
  WeightColourByAlpha: kWeightColourByAlpha
};

/**
 * Сжатие изображения в формат DXT.
 * @param inputData исходное изображение (RGBA, 4 байта на пиксель)
 * @param width ширина
 * @param height высота
 * @param flags флаги формата (например, flags.DXT1)
 * @returns сжатые данные
 */
function compress(
  inputData: Uint8Array | ArrayBuffer,
  width: number,
  height: number,
  flags: number
): Uint8Array {
  const source = inputData instanceof ArrayBuffer ? new Uint8Array(inputData) : inputData;
  const targetSize = GetStorageRequirements(width, height, flags);
  const result = new Uint8Array(targetSize);
  compressImage(source, width, height, result, flags);
  return result;
}

/**
 * Распаковка DXT-сжатого изображения.
 * @param inputData сжатые данные
 * @param width ширина
 * @param height высота
 * @param flags флаги формата
 * @returns распакованное RGBA-изображение
 */
function decompress(
  inputData: Uint8Array | ArrayBuffer,
  width: number,
  height: number,
  flags: number
): Uint8Array {
  const source = inputData instanceof ArrayBuffer ? new Uint8Array(inputData) : inputData;
  const targetSize = width * height * 4;
  const result = new Uint8Array(targetSize);
  decompressImage(result, width, height, source, flags);
  return result;
}

export { compress, decompress, flags };