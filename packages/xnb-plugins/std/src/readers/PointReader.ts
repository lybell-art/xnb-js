import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export const PointReader = {
  type: "Point",
  isValueType: false,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.PointReader",
    "Microsoft.Xna.Framework.Point",
  ],

  read(buffer) {
    const x = buffer.readInt32();
    const y = buffer.readInt32();
    return { x, y };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.PointReader");
    buffer.writeInt32(content.x);
    buffer.writeInt32(content.y);
  },
} satisfies ReaderDefinitionBase<{ x: number; y: number }>;