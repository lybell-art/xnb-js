import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export const RectangleReader = {
  type: "Rectangle",
  isValueType: false,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.RectangleReader",
    "Microsoft.Xna.Framework.Rectangle",
  ],

  read(buffer) {
    const x = buffer.readInt32();
    const y = buffer.readInt32();
    const width = buffer.readInt32();
    const height = buffer.readInt32();
    return { x, y, width, height };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.RectangleReader");
    buffer.writeInt32(content.x);
    buffer.writeInt32(content.y);
    buffer.writeInt32(content.width);
    buffer.writeInt32(content.height);
  },
} satisfies ReaderDefinitionBase<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;
