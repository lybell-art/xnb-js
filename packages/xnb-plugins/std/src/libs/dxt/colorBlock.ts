import type { Vec3 } from "./math.ts";

/**
 * Преобразование числа с плавающей точкой в целое с округлением и ограничением.
 * @param value  исходное значение
 * @param limit  верхний предел (0 всегда нижний)
 * @returns целое в диапазоне [0, limit]
 */
function floatToInt(value: number, limit: number): number {
  const integer = Math.round(value);
  if (integer < 0) return 0;
  if (integer > limit) return limit;
  return integer;
}

/**
 * Упаковка цвета Vec3 в 16-битный формат RGB 5:6:5.
 * @param color  цвет (компоненты 0..1)
 * @returns 16-битное представление (5 бит R, 6 бит G, 5 бит B)
 */
function floatTo565(color: Vec3): number {
  const r = floatToInt(31 * color.x, 31);
  const g = floatToInt(63 * color.y, 63);
  const b = floatToInt(31 * color.z, 31);
  return (r << 11) | (g << 5) | b;
}

/**
 * Запись цветового блока DXT (два эталонных цвета + 16 двухбитных индексов).
 * @param a            первый эталонный цвет (16 бит)
 * @param b            второй эталонный цвет (16 бит)
 * @param indices      16 индексов (0..3)
 * @param result       выходной буфер
 * @param blockOffset  смещение в буфере для записи блока
 */
function writeColourBlock(
  a: number,
  b: number,
  indices: Uint8Array,
  result: Uint8Array,
  blockOffset: number
): void {
  // little‑endian запись двух эталонных цветов
  result[blockOffset + 0] = a & 0xff;
  result[blockOffset + 1] = a >> 8;
  result[blockOffset + 2] = b & 0xff;
  result[blockOffset + 3] = b >> 8;

  // индексы: big‑endian внутри строки [33221100]
  for (let y = 0; y < 4; y++) {
    result[blockOffset + 4 + y] =
      indices[4 * y + 0] |
      (indices[4 * y + 1] << 2) |
      (indices[4 * y + 2] << 4) |
      (indices[4 * y + 3] << 6);
  }
}

/**
 * Запись цветового блока DXT1/DXT5 (3‑цветный режим).
 * Если первый цвет ≤ второго, используется прозрачность (чёрный).
 * @param start   первый цвет (Vec3)
 * @param end     второй цвет (Vec3)
 * @param indices 16 индексов (0..3)
 * @param result  выходной буфер
 * @param offset  смещение в буфере
 */
function writeColourBlock3(
  start: Vec3,
  end: Vec3,
  indices: Uint8Array,
  result: Uint8Array,
  offset: number
): void {
  let a = floatTo565(start);
  let b = floatTo565(end);

  let remapped: Uint8Array;
  if (a <= b) {
    // порядок не меняется
    remapped = indices;
  } else {
    // меняем местами эталоны и индексы 0↔1
    [a, b] = [b, a];
    remapped = indices.map((i) => (i === 0 ? 1 : i === 1 ? 0 : i));
  }

  writeColourBlock(a, b, remapped, result, offset);
}

/**
 * Запись цветового блока DXT3 (4‑цветный режим).
 * @param start   первый цвет (Vec3)
 * @param end     второй цвет (Vec3)
 * @param indices 16 индексов (0..3)
 * @param result  выходной буфер
 * @param offset  смещение в буфере
 */
function writeColourBlock4(
  start: Vec3,
  end: Vec3,
  indices: Uint8Array,
  result: Uint8Array,
  offset: number
): void {
  let a = floatTo565(start);
  let b = floatTo565(end);

  let remapped: Uint8Array;
  if (a < b) {
    // инвертируем порядок и индексы xor 1
    [a, b] = [b, a];
    remapped = indices.map((i) => i ^ 1);
  } else if (a === b) {
    remapped = new Uint8Array(16);
  } else {
    remapped = indices;
  }

  writeColourBlock(a, b, remapped, result, offset);
}

export { writeColourBlock3, writeColourBlock4 };