import type { ReaderDefinitionBase } from "@lijspoop/xnb";
import { XnbContentObject } from "@lijspoop/xnb";

export const TBinReader = {
  type: "TBin",
  isValueType: false,
  fullTypes: ["xTile.Pipeline.TideReader"],

  read(buffer) {
    const size = buffer.readInt32();
    const data = new Uint8Array(buffer.read(size));
    return { export: { type: "TBin", data } };
  },

  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "xTile.Pipeline.TideReader");
    const data: Uint8Array | ArrayBuffer = content.export!.data;
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    buffer.writeInt32(bytes.byteLength);
    buffer.concat(bytes);
  },
} satisfies ReaderDefinitionBase<XnbContentObject<Uint8Array>>;