/**
 * Сжатие альфа-канала для DXT3 и DXT5.
 */

/** Структура, возвращаемая interpolateAlpha. */
interface AlphaBlock {
  min: number;
  max: number;
  indices: Uint8Array;
  error: number;
}

/**
 * Квантование значения альфа-канала до 4 бит (0..15).
 */
function quantise(alpha: number): number {
  const GRID = 15;
  const result = Math.floor(alpha * (GRID / 255) + 0.5);
  if (result < 0) return 0;
  if (result > GRID) return GRID;
  return result;
}

/**
 * Сжатие альфа-канала для DXT3 (прямое квантование до 4 бит на пиксель).
 */
function compressAlphaDxt3(
  rgba: Uint8Array,
  mask: number,
  result: Uint8Array,
  offset: number
): void {
  for (let i = 0; i < 8; i++) {
    let quant1 = quantise(rgba[8 * i + 3]);
    let quant2 = quantise(rgba[8 * i + 7]);

    const bit1 = 1 << (2 * i);
    const bit2 = 1 << (2 * i + 1);
    if ((mask & bit1) === 0) quant1 = 0;
    if ((mask & bit2) === 0) quant2 = 0;

    result[offset + i] = quant1 | (quant2 << 4);
  }
}

/**
 * Сжатие альфа-канала для DXT5 (интерполяция с выбором лучшего варианта).
 */
function compressAlphaDxt5(
  rgba: Uint8Array,
  mask: number,
  result: Uint8Array,
  offset: number
): void {
  const step5 = interpolateAlpha(rgba, mask, 5);
  const step7 = interpolateAlpha(rgba, mask, 7);

  if (step5.error <= step7.error) {
    writeAlphaBlock5(step5, result, offset);
  } else {
    writeAlphaBlock7(step7, result, offset);
  }
}

/**
 * Построение интерполяционного блока для заданного числа шагов (5 или 7).
 */
function interpolateAlpha(
  rgba: Uint8Array,
  mask: number,
  steps: number
): AlphaBlock {
  const { min, max } = setAlphaRange(rgba, mask, steps);
  const code = setAlphaCodeBook(min, max, steps);
  const indices = new Uint8Array(16);
  const error = fitCodes(rgba, mask, code, indices);
  return { min, max, indices, error };
}

/**
 * Определение диапазона [min, max] альфа-значений в блоке с учётом маски.
 */
function setAlphaRange(
  rgba: Uint8Array,
  mask: number,
  steps: number
): { min: number; max: number } {
  let min = 255;
  let max = 0;

  for (let i = 0; i < 16; i++) {
    const bit = 1 << i;
    if ((mask & bit) === 0) continue;

    const value = rgba[4 * i + 3];

    if (steps === 5) {
      if (value !== 0 && value < min) min = value;
      if (value !== 255 && value > max) max = value;
    } else {
      if (value < min) min = value;
      if (value > max) max = value;
    }
  }

  if (min > max) min = max;

  if (max - min < steps) max = Math.min(min + steps, 255);
  if (max - min < steps) min = Math.max(max - steps, 0);

  return { min, max };
}

/**
 * Построение кодовой книги для альфа-блока.
 */
function setAlphaCodeBook(min: number, max: number, steps: number): number[] {
  const codes: number[] = [min, max];
  for (let i = 1; i < steps; i++) {
    codes.push(Math.floor(((steps - i) * min + i * max) / steps));
  }
  if (steps === 5) {
    codes[6] = 0;
    codes[7] = 255;
  }
  return codes;
}

/**
 * Подбор индексов кодовой книги для каждого пикселя и вычисление ошибки.
 */
function fitCodes(
  rgba: Uint8Array,
  mask: number,
  codes: number[],
  indices: Uint8Array
): number {
  let err = 0;
  for (let i = 0; i < 16; i++) {
    const bit = 1 << i;
    if ((mask & bit) === 0) {
      indices[i] = 0;
      continue;
    }

    const value = rgba[4 * i + 3];
    let least = Infinity;
    let index = 0;
    for (let j = 0; j < 8; j++) {
      const dist = (value - codes[j]) ** 2;
      if (dist < least) {
        least = dist;
        index = j;
      }
    }
    indices[i] = index;
    err += least;
  }
  return err;
}

/**
 * Запись 5-шагового альфа-блока с проверкой порядка min/max.
 */
function writeAlphaBlock5(block: AlphaBlock, result: Uint8Array, offset: number): void {
  let { min: alpha0, max: alpha1, indices } = block;
  if (alpha0 > alpha1) {
    indices = indices.map((index) => {
      if (index === 0) return 1;
      if (index === 1) return 0;
      if (index <= 5) return 7 - index;
      return index;
    });
    writeAlphaBlock(alpha1, alpha0, indices, result, offset);
  } else {
    writeAlphaBlock(alpha0, alpha1, indices, result, offset);
  }
}

/**
 * Запись 7-шагового альфа-блока с проверкой порядка min/max.
 */
function writeAlphaBlock7(block: AlphaBlock, result: Uint8Array, offset: number): void {
  let { min: alpha0, max: alpha1, indices } = block;
  if (alpha0 > alpha1) {
    indices = indices.map((index) => {
      if (index === 0) return 1;
      if (index === 1) return 0;
      return 9 - index;
    });
    writeAlphaBlock(alpha1, alpha0, indices, result, offset);
  } else {
    writeAlphaBlock(alpha0, alpha1, indices, result, offset);
  }
}

/**
 * Запись сырого альфа-блока (два байта alpha0/alpha1 + 6 байт индексов).
 */
function writeAlphaBlock(
  alpha0: number,
  alpha1: number,
  indices: Uint8Array,
  result: Uint8Array,
  offset: number
): void {
  result[offset] = alpha0;
  result[offset + 1] = alpha1;

  let indicesPointer = 0;
  let resultPointer = offset + 2;

  for (let i = 0; i < 2; i++) {
    let value = 0;
    for (let j = 0; j < 8; j++) {
      const index = indices[indicesPointer];
      value |= index << (3 * j);
      indicesPointer++;
    }
    for (let j = 0; j < 3; j++) {
      const byte = (value >> (8 * j)) & 0xff;
      result[resultPointer] = byte;
      resultPointer++;
    }
  }
}

export { compressAlphaDxt3, compressAlphaDxt5, setAlphaCodeBook };