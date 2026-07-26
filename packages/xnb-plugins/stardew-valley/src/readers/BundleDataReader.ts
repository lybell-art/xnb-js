import {
  BaseReader,
  Int32Reader,
  StringReader,
  type TypeList,
} from "@lijspoop/xnb-readers";
import type { App } from "@lijspoop/xnb";

/**
 * BundleData Reader – читает/пишет структуру BundleData из Stardew Valley.
 * @extends BaseReader
 */
export class BundleDataReader extends BaseReader {
  // Статические ридеры для переиспользования (производительность)
  private static _int32Reader = new Int32Reader();
  private static _stringReader = new StringReader();

  // ---------------------------------------------------------------
  // Статические методы
  // ---------------------------------------------------------------

  static override isTypeOf(type: string): boolean {
    switch (type) {
      case 'StardewValley.GameData.BundleData':
      case "StardewValley.GameData.Bundles.BundleData":
        return true;
      default:
        return false;
    }
  }

  static override parseTypeList(): TypeList[] {
    return [
      "BundleData",
      "String",   // Name
      null,       // Index (Int32)
      "String",   // Sprite
      "String",   // Color
      "String",   // Items
      null,       // Pick (Int32)
      null,       // RequiredItems (Int32)
      "String",   // Reward
    ];
  }

  static override type(): string {
    return "Reflective<BundleData>";
  }

  // ---------------------------------------------------------------
  // Чтение / запись
  // ---------------------------------------------------------------

  /**
   * Читает BundleData из буфера.
   */
  read(
    buffer: App.BufferReader,
    resolver: App.ReaderResolver
  ): Record<string, unknown> {
    const int32 = BundleDataReader._int32Reader;

    const Name = resolver.read(buffer) as string;
    const Index = int32.read(buffer) as number;
    const Sprite = resolver.read(buffer) as string;
    const Color = resolver.read(buffer) as string;
    const Items = resolver.read(buffer) as string;
    const Pick = int32.read(buffer) as number;
    const RequiredItems = int32.read(buffer) as number;
    const Reward = resolver.read(buffer) as string;

    return {
      Name,
      Index,
      Sprite,
      Color,
      Items,
      Pick,
      RequiredItems,
      Reward,
    };
  }

  /**
   * Записывает BundleData в буфер.
   */
  write(
    buffer: App.BufferWriter,
    content: Record<string, unknown>,
    resolver: App.ReaderResolver | null
  ): void {
    const int32 = BundleDataReader._int32Reader;
    const stringReader = BundleDataReader._stringReader;

    this.writeIndex(buffer, resolver);

    stringReader.write(buffer, content.Name as string, resolver);
    int32.write(buffer, content.Index as number, null);
    stringReader.write(buffer, content.Sprite as string, resolver);
    stringReader.write(buffer, content.Color as string, resolver);
    stringReader.write(buffer, content.Items as string, resolver);
    int32.write(buffer, content.Pick as number, null);
    int32.write(buffer, content.RequiredItems as number, null);
    stringReader.write(buffer, content.Reward as string, resolver);
  }

  override isValueType(): boolean {
    return false;
  }
}

export default BundleDataReader;