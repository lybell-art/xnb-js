import type { ReaderDefinitionBase, XnbContentObject } from "@lijspoop/xnb";

export const BmFontReader = {
  type: "BmFont",
  isValueType: false,
  fullTypes: ["BmFont.XmlSourceReader"],
  read(buffer, resolver) {
    const stringReader = resolver.getReader("String");
    const xml = stringReader.read(buffer);
    return { export: { type: "BmFont", data: xml } };
  },
  write(buffer, content, resolver) {
    resolver.writeReaderIndex(buffer, "BmFont.XmlSourceReader");
    const stringReader = resolver.getReader("String");
    stringReader.write(buffer, content.export!.data, resolver);
  },
} satisfies ReaderDefinitionBase<XnbContentObject<string>>;

export default BmFontReader;
