# @lijspoop/xnb-plugin-std

Стандартный набор ридеров для всех базовых типов XNB.

Установка:

```bash
deno add jsr:@lijspoop/xnb-plugin-std
```

Подключается автоматически при использовании `@lijspoop/xnb` (через
`PluginRegistry`).\
При необходимости можно зарегистрировать вручную:

```typescript
import { PluginRegistry } from '@lijspoop/xnb';
import StdPlugin from '@lijspoop/xnb-plugin-std';

const registry = new PluginRegistry();
registry.registerReaders(StdPlugin.Readers);
registry.registerGenericReaders(StdPlugin.GenericReaders);
```

Включает ридеры:

- **Простые:** `Boolean`, `Char`, `Double`, `Enum`, `Int32`, `Single`, `String`,
  `UInt32`
- **Структуры:** `Point`, `Rectangle`, `Vector2`, `Vector3`, `Vector4`
- **Медиа:** `Texture2D` (включая DXT1/3/5 и BGRA5551), `Effect`, `BmFont`,
  `Video`, `SpriteFont`
- **Коллекции и обёртки:** `Array`, `List`, `Dictionary`, `Nullable`,
  `Reflective`

Все ридеры полностью типизированы и поддерживают асинхронное чтение.

Примеры — в основном [README](../../README.md).
