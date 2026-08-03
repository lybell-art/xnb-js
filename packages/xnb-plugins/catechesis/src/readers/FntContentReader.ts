import type { ReaderDefinitionBase, XnbContentObject } from "@lijspoop/xnb";

export const FntContentReader = {
  type: "FntContentReader",
  isValueType: false,
  fullTypes: ["game.fnt.FntContentReader"],

  read(buffer, resolver) {
    const int32Reader = resolver.getReader("Int32");
    const stringReader = resolver.getReader("String");

    const fontName = stringReader.read(buffer);
    const pageCount = int32Reader.read(buffer);

    const data: {
      name: string;
      pages: Record<string, Record<string, string>>;
    } = {
      name: fontName,
      pages: {},
    };

    for (let i = 0; i < pageCount; i++) {
      const pageName = stringReader.read(buffer);
      const attrCount = int32Reader.read(buffer);

      const attributes: Record<string, string> = {};
      for (let j = 0; j < attrCount; j++) {
        const key = stringReader.read(buffer);
        const value = stringReader.read(buffer);
        attributes[key] = value;
      }

      data.pages[pageName] = attributes;
    }

    const jsonString = JSON.stringify(data, null, "\t");

    return {
      export: {
        type: "json",
        data: jsonString,
      },
    };
  },

  write() {
    throw new Error("FntContentReader.write not implemented");
  },
} satisfies ReaderDefinitionBase<XnbContentObject<string>>;