# lijspoop/xnb-js

[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/lijspoop/xnb-js)

Современный форк [lybell-art/xnb-js](https://github.com/lybell-art/xnb-js) —
утилита для упаковки и распаковки XNB‑файлов (Stardew Valley, XNA).

- **Полностью переписан на TypeScript** с сохранением обратной совместимости по
  формату XNB.
- **Плагинная система ридеров** — можно легко добавлять новые типы данных.
- **Пакетная обработка** (`unpackDir`) папок с `.xnb` файлами, индикация
  прогресса, параллельная работа.
- **Ускоренная работа с PNG** — распаковка через нативный `DecompressionStream`,
  упаковка с настраиваемым уровнем сжатия.
- **Deno‑first** с возможностью использования в Node.js и браузере (через
  сборку).

## Быстрый старт

```typescript
import { unpackDir } from "@lijspoop/xnb";

// Распаковать все .xnb файлы из папки Content в ./unpacked
await unpackDir("./Content", {
  output: "./unpacked",
  logLevel: "info", // видеть прогресс
});
```

Для одного файла:

```typescript
import { unpackFile } from "@lijspoop/xnb";
await unpackFile("./Content/example.xnb", { output: "./out" });
```

Подробный API описан в [API.md](./API.md).

## Установка

### Deno

```bash
deno add jsr:@lijspoop/xnb
```

### Node.js / Browser

Пакет может быть собран из исходников (TypeScript → ESM/CJS). Инструкции по
сборке появятся позже.

## Использованные инструменты и лицензии

| Инструмент / Библиотека                                                                                             | Лицензия          |
| ------------------------------------------------------------------------------------------------------------------- | ----------------- |
| [pako](https://github.com/nodeca/pako)                                                                              | MIT               |
| [libsquish](https://github.com/oblivioncth/libsquish) (DXT)                                                         | MIT               |
| [LZ4](https://github.com/Benzinga/lz4js)                                                                            | MIT               |
| [LZX Decoder (MonoGame)](https://github.com/MonoGame/MonoGame/blob/master/MonoGame.Framework/Content/LzxDecoder.cs) | LGPL‑2.1 / MS‑PL  |
| [DiagonalizeJS (eigs)](https://github.com/arkajitmandal/DiagonalizeJS)                                              | MIT               |
| [xmldom](https://github.com/xmldom/xmldom)                                                                          | MIT               |
| [jimp](https://github.com/jimp-dev/jimp)                                                                            | MIT               |
| Оригинальный [lybell-art/xnb-js](https://github.com/lybell-art/xnb-js)                                              | LGPL‑3.0‑or‑later |

Сам форк распространяется под **LGPL‑3.0‑or‑later**.

## Благодарности

- [Leonblade](https://github.com/LeonBlade) — автор оригинального XnbCli,
  лёгшего в основу xnb-js.
- [Lybell](https://github.com/lybell-art) — создатель xnb-js.
- [DeepSeek](https://deepseek.com/) — использовался при создании и рефакторинге
  данного форка.
