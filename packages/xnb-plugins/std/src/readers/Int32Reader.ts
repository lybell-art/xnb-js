import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export const Int32Reader = {
  type: "Int32",
  isValueType: true,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.Int32Reader",
    "System.Int32",
  ],
  read(buffer): number {
    return buffer.readInt32();
  },
  write(buffer, content) {
    buffer.writeInt32(content);
  },
} satisfies ReaderDefinitionBase<number>;

export default Int32Reader;