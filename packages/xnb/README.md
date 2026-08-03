# @lijspoop/xnb

Ядро форка: чтение, запись, упаковка и распаковка XNB‑файлов, а также высокоуровневые операции с файловой системой.

Установка:

```bash
deno add jsr:@lijspoop/xnb
```

Импорт:

```typescript
import {
  bufferToXnb,
  bufferToContents,
  pack,
  unpackDir,
  unpackFile,
  PluginRegistry,
  // …
} from '@lijspoop/xnb';
```

Основные возможности:

- Низкоуровневые `BufferReader`/`BufferWriter`, `XnbConverter`.
- `PluginRegistry` для управления ридерами.
- Функции `unpackDir`, `unpackFile` для пакетной и одиночной распаковки.
- Утилиты `pack`, `fileMapper`, `makeHeader` для упаковки.

Примеры использования смотри в основном [README](../../README.md) или [API.md](../../API.md).

---

> Библиотека протестирована только через unpackDir (на примере Yuppie Psycho).
