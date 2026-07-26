import { PNG } from "pngjs";
/**
 * Информация об изображении, возвращаемая `fromPNG`.
 */
export interface PngInfo {
  /** Ширина изображения в пикселях */
  width: number;
  /** Высота изображения в пикселях */
  height: number;
  /**
   * Глубина цвета (бит на канал): 8 или 16.
   * Для 16-битных данных возвращается `Uint16Array`, иначе `Uint8Array`.
   */
  depth: 8 | 16;
  /** Количество цветовых каналов (без альфа‑канала: 1, 3; с альфа‑каналом: 2, 4) */
  channel: 1 | 2 | 3 | 4;
  /**
   * Сырые пиксельные данные.
   * Тип данных зависит от глубины цвета: `Uint8Array` для 8 бит, `Uint16Array` для 16 бит.
   */
  data: Uint8Array | Uint16Array;
  /**
   * Цветовая палитра, если изображение индексированное (`colorType = 3`).
   * Массив массивов `[R, G, B]` или `[R, G, B, A]`.
   */
  palette?: Array<[number, number, number] | [number, number, number, number]>;
  /** Текстовые комментарии, записанные в PNG (ключ → значение) */
  text?: Record<string, string>;
  /** Физические размеры пикселя (pHYs) */
  resolution?: {
    /** Пикселей на единицу измерения (по оси X) */
    x: number;
    /** Пикселей на единицу измерения (по оси Y) */
    y: number;
    /** Единица измерения (0 – неизвестно, 1 – метр) */
    unit: 0 | 1;
  };
}

/**
 * Converts PNG to Texture2D
 *
 * @param data Входной буфер с данными PNG.
 * @returns Распарсенные данные изображения.
 *
 * @throws {Error} Если данные не являются корректным PNG.
 */
export function fromPNG(data: Uint8Array): PngInfo {
  return PNG.sync.read(data);
}


/**
 * Converts Texture2D into PNG (формат 8 бит на канал, 4 канала RGBA).
 * 
 * @param width  Ширина изображения.
 * @param height Высота изображения.
 * @param data   Пиксельные данные в формате RGBA (по одному байту на канал).
 *               Для 16‑битных данных передаётся `Uint16Array`, но результат всегда 8‑битный.
 * @returns Готовый PNG как `Uint8Array`.
 */
export function toPNG(width: number, height: number, buffer: Uint8Array | Uint16Array): Buffer {
  // create an instance of PNG
  const png = new PNG({ width, height, inputHasAlpha: true });
  // set the data to the buffer
  png.data = buffer;

  // return the PNG buffer
  return PNG.sync.write(png);
}