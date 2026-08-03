import type { ReaderDefinitionBase, ReaderResolver } from "@lijspoop/xnb";

export const UInt32Reader = {
  type: "UInt32",
  isValueType: false,          // в оригинале вызывался writeIndex
  fullTypes: [
    "Microsoft.Xna.Framework.Content.UInt32Reader",
    "System.UInt32",
  ],

  read(buffer) {
    return buffer.readUInt32();
  },

  write(buffer, content, resolver?: ReaderResolver) {
    resolver?.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.UInt32Reader");
    buffer.writeUInt32(content);
  },
} satisfies ReaderDefinitionBase<number>;