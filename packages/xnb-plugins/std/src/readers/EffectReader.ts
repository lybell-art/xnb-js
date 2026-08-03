import type { ReaderDefinitionBase, ReaderResolver, XnbContentObject } from "@lijspoop/xnb";

export const EffectReader = {
  type: "Effect",
  isValueType: false,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.EffectReader",
    "Microsoft.Xna.Framework.Graphics.Effect",
  ],

  read(buffer, resolver) {
    const uint32Reader = resolver.getReader('UInt32')
    
		const size = uint32Reader.read(buffer);
		const bytecode = buffer.read(size);

    return { export: { type: this.type, data: bytecode } };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.EffectReader");

    const data = content.export!.data;
    const uint32Reader = resolver.getReader('UInt32');

    uint32Reader.write(buffer, data.byteLength, undefined);
    buffer.concat(data);
  },
} satisfies ReaderDefinitionBase<XnbContentObject<ArrayBuffer | Uint8Array>>;