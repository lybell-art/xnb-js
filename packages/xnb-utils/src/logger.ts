export type LogLevel = "silent" | "error" | "info" | "verbose";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  info: 2,
  verbose: 3,
};

class Logger {
  private static globalLevel: LogLevel = "info";
  private instanceLevel: LogLevel | undefined;

  constructor(level?: LogLevel) {
    this.instanceLevel = level;
  }

  /** Текущий уровень для экземпляра (или глобальный, если не задан) */
  private get level(): LogLevel {
    return this.instanceLevel ?? Logger.globalLevel;
  }

  /** Установить глобальный уровень */
  static setLevel(level: LogLevel): void {
    Logger.globalLevel = level;
  }

  /** Установить уровень для конкретного экземпляра */
  setLevel(level: LogLevel): void {
    this.instanceLevel = level;
  }

  /** Включение/отключение вывода: true → уровень "verbose", false → "silent" */
  static setVisible(visible: boolean): void {
    Logger.setLevel(visible ? "verbose" : "silent");
  }

  static get isVisible(): boolean {
    return Logger.globalLevel !== "silent";
  }

  // Методы логирования

  error(...args: unknown[]): void {
    if (LEVEL_PRIORITY[this.level] >= 1) {
      console.error(...args);
    }
  }

  info(...args: unknown[]): void {
    if (LEVEL_PRIORITY[this.level] >= 2) {
      console.log(...args);
    }
  }

  verbose(...args: unknown[]): void {
    if (LEVEL_PRIORITY[this.level] >= 3) {
      console.log(...args);
    }
  }

  // Статические обёртки для быстрого вызова (используют глобальный уровень)

  static error(...args: unknown[]): void {
    new Logger().error(...args);
  }

  static info(...args: unknown[]): void {
    new Logger().info(...args);
  }

  static verbose(...args: unknown[]): void {
    new Logger().verbose(...args);
  }
}

// Создаём глобальный объект Debug для обратной совместимости
const Debug = function (...args: unknown[]) {
  Logger.verbose(...args);
} as unknown as {
  (...args: unknown[]): void;
  __isVisible: boolean;
  setVisible(state: boolean): void;
};

Object.defineProperty(Debug, "__isVisible", {
  get: () => Logger.isVisible,
  set: (v: boolean) => Logger.setVisible(v),
});

Debug.setVisible = (state: boolean) => Logger.setVisible(state);

if (typeof globalThis !== "undefined") {
  (globalThis as any).Debug = Debug;
}

export { Debug, Logger };