import type { ReaderDefinitionBase } from "@lijspoop/xnb";

/**
 * Вспомогательная функция для определения размера UTF-8 символа по первому байту.
 */
function getCharSize(byte: number): number {
  return ((0xe5000000 >> ((byte >> 3) & 0x1e)) & 3) + 1;
}

export const CharReader = {
  type: "Char",
  isValueType: true,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.CharReader",
    "System.Char",
  ],
  read(buffer) {
    const charSize = getCharSize(buffer.peekInt());
    return buffer.readString(charSize);
  },
  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.CharReader");
    buffer.writeString(content);
  },
} satisfies ReaderDefinitionBase<string>;

export default CharReader;