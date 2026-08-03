import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export const Vector4Reader = {
  type: "Vector4",
  isValueType: false,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.Vector4Reader",
    "Microsoft.Xna.Framework.Vector4",
  ],

  read(buffer) {
    const x = buffer.readSingle();
    const y = buffer.readSingle();
    const z = buffer.readSingle();
    const w = buffer.readSingle();
    return { x, y, z, w };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.Vector4Reader");
    buffer.writeSingle(content.x);
    buffer.writeSingle(content.y);
    buffer.writeSingle(content.z);
    buffer.writeSingle(content.w);
  },
} satisfies ReaderDefinitionBase<{
  x: number;
  y: number;
  z: number;
  w: number;
}>;