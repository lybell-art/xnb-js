// Константы флагов для DXT-сжатия

/** Использовать сжатие DXT1. */
const kDxt1 = 1 << 0;

/** Использовать сжатие DXT3. */
const kDxt3 = 1 << 1;

/** Использовать сжатие DXT5. */
const kDxt5 = 1 << 2;

/** Очень медленное, но очень качественное сжатие цвета (итеративная кластеризация). */
const kColourIterativeClusterFit = 1 << 8;

/** Медленное, но качественное сжатие цвета (кластеризация, по умолчанию). */
const kColourClusterFit = 1 << 3;

/** Быстрое, но низкокачественное сжатие цвета (по диапазону). */
const kColourRangeFit = 1 << 4;

/** Перцептивная метрика ошибки цвета (по умолчанию). */
const kColourMetricPerceptual = 1 << 5;

/** Равномерная метрика ошибки цвета. */
const kColourMetricUniform = 1 << 6;

/** Взвешивать цвет по альфа-каналу при кластеризации (по умолчанию отключено). */
const kWeightColourByAlpha = 1 << 7;

export {
  kDxt1,
  kDxt3,
  kDxt5,
  kColourIterativeClusterFit,
  kColourClusterFit,
  kColourRangeFit,
  kColourMetricPerceptual,
  kColourMetricUniform,
  kWeightColourByAlpha,
};