import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export const BooleanReader = {
  type: "Boolean",
  isValueType: true,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.BooleanReader",
    "System.Boolean",
  ],
  read(buffer) {
    return buffer.readByte() !== 0;
  },
  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.BooleanReader");
    buffer.writeByte(content ? 1 : 0);
  },
} satisfies ReaderDefinitionBase<boolean>;

export default BooleanReader;