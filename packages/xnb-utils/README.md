# @lijspoop/xnb-utils

Утилиты, общие для ядра и плагинов.

Установка:

```bash
deno add jsr:@lijspoop/xnb-utils
```

Импорт:

```typescript
import {
  UTF8ToString,
  stringToUTF8,
  UTF8Length,
  XnbError,
  Logger,
  Debug,
  toXnbNodeData,
  fromXnbNodeData,
} from '@lijspoop/xnb-utils';
```

Содержит:

- UTF‑8 кодирование/декодирование.
- Классы ошибок `XnbError`.
- Система логирования `Logger` с уровнями и обратно‑совместимый глобальный `Debug`.
- Конвертеры между внутренним JSON и YAML‑форматом XnbExtract (`toXnbNodeData`/`fromXnbNodeData`).

Подробности в [API.md](../../API.md).
