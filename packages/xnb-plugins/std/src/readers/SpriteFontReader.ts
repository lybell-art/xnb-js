import type { ReaderDefinitionBase } from "@lijspoop/xnb";
import type { Texture2DContent } from "./Texture2DReader.ts";

export const SpriteFontReader = {
  type: "SpriteFont",
  isValueType: false,
  fullTypes: ["Microsoft.Xna.Framework.Content.SpriteFontReader"],

  read(buffer, resolver) {
    // получение ридеров
    const int32Reader = resolver.getReader("Int32");
    const singleReader = resolver.getReader("Single");

    const nullableReader = resolver.getReader("Nullable");
    const listReader = resolver.getReader("List");

    const charReader = resolver.getReader("Char");
    const rectangleReader = resolver.getReader("Rectangle");
    const vector3Reader = resolver.getReader("Vector3");

    const nullableCharReader = nullableReader(charReader);
    const texture2DReader = resolver.getReader("Texture2D");
    const rectangleListReader = listReader(rectangleReader);
    const charListReader = listReader(charReader);
    const vector3ListReader = listReader(vector3Reader);

    // чтение

    const texture = texture2DReader.read(buffer);
    const glyphBounds = rectangleListReader.read(buffer, resolver);
    const cropping = rectangleListReader.read(buffer, resolver);
    const characterMap = charListReader.read(buffer, resolver);
    const verticalLineSpacing = int32Reader.read(buffer);
    const horizontalSpacing = singleReader.read(buffer);
    const kerning = vector3ListReader.read(buffer, resolver);
    const defaultCharacter = nullableCharReader.read(buffer, resolver);

    const result = {
      texture,
      glyphBounds,
      cropping,
      characterMap,
      verticalLineSpacing,
      horizontalSpacing,
      kerning,
      defaultCharacter,
    };

    return result;
  },

  write(buffer, content, resolver) {
    const int32Reader = resolver.getReader("Int32");
    const singleReader = resolver.getReader("Single");

    const nullableReader = resolver.getReader("Nullable");
    const listReader = resolver.getReader("List");

    const charReader = resolver.getReader("Char");
    const rectangleReader = resolver.getReader("Rectangle");
    const vector3Reader = resolver.getReader("Vector3");

    const nullableCharReader = nullableReader(charReader);
    const texture2DReader = resolver.getReader("Texture2D");
    const rectangleListReader = listReader(rectangleReader);
    const charListReader = listReader(charReader);
    const vector3ListReader = listReader(vector3Reader);

    // Индекс SpriteFontReader
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.SpriteFontReader");

    try {
      texture2DReader.write(buffer, content.texture, resolver);
      // Резервируем место для производительности (как в оригинале)
      buffer.alloc(100000);
      rectangleListReader.write(buffer, content.glyphBounds, resolver);
      rectangleListReader.write(buffer, content.cropping, resolver);
      charListReader.write(buffer, content.characterMap, resolver);
      int32Reader.write(buffer, content.verticalLineSpacing);
      singleReader.write(buffer, content.horizontalSpacing, resolver);
      vector3ListReader.write(buffer, content.kerning, resolver);
      nullableCharReader.write(buffer, content.defaultCharacter, resolver);
    } catch (ex) {
      throw ex;
    }
  },

  parseTypeList(): string[] {
    return [
      "SpriteFont",
      "Texture2D",
      "List<Rectangle>",
      "Rectangle",
      "List<Rectangle>",
      "Rectangle",
      "List<Char>",
      "Char",
      "", // null в оригинале — здесь пустая строка для совместимости
      "",
      "List<Vector3>",
      "Vector3",
      "Nullable<Char>",
      "Char",
    ];
  },
} satisfies ReaderDefinitionBase<{
  texture: Texture2DContent;
  glyphBounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  }[];
  cropping: {
    x: number;
    y: number;
    width: number;
    height: number;
  }[];
  characterMap: string[];
  verticalLineSpacing: number;
  horizontalSpacing: number;
  kerning: {
    x: number;
    y: number;
    z: number;
  }[];
  defaultCharacter: string | null;
}>;
