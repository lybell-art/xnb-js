import type { ReaderDefinitionBase } from "@lijspoop/xnb";
import { XnbContentObject } from "@lijspoop/xnb";

/**
 * Пытается преобразовать строку в число.
 */
function tryParseNumber(value: string): string | number {
  if (value === "") return value;
  const trimmed = value.trim();
  if (!isNaN(+trimmed)) {
    return Number(trimmed);
  }
  return value;
}

type NestObject = Record<string, string | number | any>;

/**
 * Строит вложенный объект из плоских ключей, разделённых точкой.
 */
function nestObject(flat: Record<string, string>): NestObject {
  const result: NestObject = {};

  for (const [path, strValue] of Object.entries(flat)) {
    const value = tryParseNumber(strValue);
    const parts = path.split(".");
    let current = result;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];

      if (i === parts.length - 1) {
        if (
          current[part] !== undefined &&
          typeof current[part] === "object" &&
          !Array.isArray(current[part])
        ) {
          current[part].value = value;
        } else {
          current[part] = value;
        }
      } else {
        if (!current[part]) {
          current[part] = {};
        } else if (
          typeof current[part] !== "object" ||
          Array.isArray(current[part])
        ) {
          const oldValue = current[part];
          current[part] = { value: oldValue };
        }
        current = current[part];
      }
    }
  }

  return result;
}

export const ConfigReader = {
  type: "ConfigReader",
  isValueType: false,
  fullTypes: ["game.content.ConfigReader"],

  read(buffer, resolver) {
    const int32Reader = resolver.getReader("Int32");
    const stringReader = resolver.getReader("String");

    const count = int32Reader.read(buffer);
    const flatConfig: Record<string, string> = {};

    for (let i = 0; i < count; i++) {
      const key = stringReader.read(buffer);
      const value = stringReader.read(buffer);
      flatConfig[key] = value;
    }

    const nestedConfig = nestObject(flatConfig);
    const jsonString = JSON.stringify(nestedConfig, null, "\t");

    return {
      content: nestedConfig,
      export: {
        type: "json",
        data: jsonString,
      },
    };
  },

  write() {
    throw new Error("ConfigReader.write not implemented");
  },
} satisfies ReaderDefinitionBase<XnbContentObject<string>>;