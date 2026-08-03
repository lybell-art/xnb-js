import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export const Vector2Reader = {
  type: "Vector2",
  isValueType: false,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.Vector2Reader",
    "Microsoft.Xna.Framework.Vector2",
  ],

  read(buffer) {
    const x = buffer.readSingle();
    const y = buffer.readSingle();
    return { x, y };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.Vector2Reader");
    buffer.writeSingle(content.x);
    buffer.writeSingle(content.y);
  },
} satisfies ReaderDefinitionBase<{ x: number; y: number }>;