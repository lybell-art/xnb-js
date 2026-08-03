import type { ReaderDefinitionBase } from "@lijspoop/xnb";
import { UTF8Length } from "@lijspoop/xnb-utils";

export const StringReader = {
  type: "String",
  isValueType: false,
  fullTypes: [
    "Microsoft.Xna.Framework.Content.StringReader",
    "System.String",
  ],
  read(buffer) {
    const length = buffer.read7BitNumber();
    return buffer.readString(length);
  },
  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "Microsoft.Xna.Framework.Content.StringReader");
    const size = UTF8Length(content);
    buffer.write7BitNumber(size);
    buffer.writeString(content);
  },
} satisfies ReaderDefinitionBase<string>;