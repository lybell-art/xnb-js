/**
 * Извлекает `amount` бит из числа `bitData`, начиная с позиции `offset`.
 */
function extractBits(bitData: number, amount: number, offset: number): number {
  return (bitData >> offset) & ((2 ** amount) - 1);
}

/**
 * Преобразует компоненты RGBA (0-255) в 16-битное значение BGRA5551 (little-endian порядок байт).
 */
function colorToBgra5551(red: number, green: number, blue: number, alpha: number): number {
  const r = Math.round((red / 255) * 31);
  const g = Math.round((green / 255) * 31);
  const b = Math.round((blue / 255) * 31);
  const a = Math.round(alpha / 255);

  return (a << 15) | (r << 10) | (g << 5) | b;
}

/**
 * Декодирует 16-битное значение BGRA5551 в массив [R, G, B, A] (0-255).
 */
function bgra5551ToColor(bgra5551: number): [number, number, number, number] {
  const r = extractBits(bgra5551, 5, 10);
  const g = extractBits(bgra5551, 5, 5);
  const b = extractBits(bgra5551, 5, 0);
  const a = (bgra5551 >> 15) & 1;

  const scaleUp = (value: number): number => (value << 3) | (value >> 2);
  const red = scaleUp(r);
  const green = scaleUp(g);
  const blue = scaleUp(b);

  return [red, green, blue, a * 255];
}

/**
 * Конвертирует 32-битный RGBA буфер в 16-битный BGRA5551.
 * @param colorBuffer входной буфер (длина кратна 4)
 * @returns новый Uint8Array с упакованными 16-битными значениями (little-endian)
 */
function convertTo5551(colorBuffer: Uint8Array): Uint8Array {
  const length = colorBuffer.length / 4;
  const convertedArray = new Uint8Array(length * 2);

  for (let i = 0; i < length; i++) {
    const red = colorBuffer[i * 4];
    const green = colorBuffer[i * 4 + 1];
    const blue = colorBuffer[i * 4 + 2];
    const alpha = colorBuffer[i * 4 + 3];

    const bgra5551 = colorToBgra5551(red, green, blue, alpha);
    // little-endian запись: младший байт, затем старший
    convertedArray[i * 2] = bgra5551 & 0xff;
    convertedArray[i * 2 + 1] = (bgra5551 >> 8) & 0xff;
  }
  return convertedArray;
}

/**
 * Конвертирует 16-битный BGRA5551 буфер обратно в 32-битный RGBA.
 * @param colorBuffer входной буфер (длина кратна 2)
 * @returns новый Uint8Array с распакованными 32-битными RGBA значениями
 */
function convertFrom5551(colorBuffer: Uint8Array): Uint8Array {
  const length = colorBuffer.length / 2;
  const convertedArray = new Uint8Array(length * 4);

  for (let i = 0; i < length; i++) {
    const bgra5551 = colorBuffer[i * 2] | (colorBuffer[i * 2 + 1] << 8); // little-endian чтение
    const [r, g, b, a] = bgra5551ToColor(bgra5551);
    convertedArray[i * 4] = r;
    convertedArray[i * 4 + 1] = g;
    convertedArray[i * 4 + 2] = b;
    convertedArray[i * 4 + 3] = a;
  }
  return convertedArray;
}

export { convertTo5551, convertFrom5551 };