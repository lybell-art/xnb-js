import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export const Vector3Reader = {
  type: "Vector3",
  isValueType: false, // в оригинале вызывался writeIndex
  fullTypes: [
    "Microsoft.Xna.Framework.Content.Vector3Reader",
    "Microsoft.Xna.Framework.Vector3",
  ],

  read(buffer) {
    const x = buffer.readSingle();
    const y = buffer.readSingle();
    const z = buffer.readSingle();
    return { x, y, z };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.Vector3Reader");
    buffer.writeSingle(content.x);
    buffer.writeSingle(content.y);
    buffer.writeSingle(content.z);
  },
} satisfies ReaderDefinitionBase<{
  x: number;
  y: number;
  z: number;
}>;
