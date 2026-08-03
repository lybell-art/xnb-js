import type { BufferReader, ReaderDefinitionBase, ReaderResolver } from "@lijspoop/xnb";

import {
  type Document,
  DOMImplementation,
  type Element,
  XMLSerializer,
} from "@xmldom/xmldom";

function formatDocument(document: string, indent = "\t"): string {
  document = document.replace(/>\s*</g, "><");
  let formatted = "";
  let depth = 0;
  const parts = document.split(/(<[^>]*>)/g).filter(Boolean);
  for (const part of parts) {
    if (part.startsWith("</")) {
      depth = Math.max(depth - 1, 0);
      formatted += "\n" + indent.repeat(depth) + part;
    } else if (part.startsWith("<")) {
      formatted += "\n" + indent.repeat(depth) + part;
      if (!part.endsWith("/>") && !part.startsWith("<?")) depth++;
    } else {
      formatted += part;
    }
  }
  return formatted.trim();
}

export const XmlContentReader: ReaderDefinitionBase = {
  type: "XmlContentReader",
  isValueType: false,
  fullTypes: ["game.xml.XmlContentReader"],

  read(buffer, resolver) {
    const int32Reader = resolver.getReader("Int32");
    const stringReader = resolver.getReader("String");
    const document = new DOMImplementation().createDocument(null, "");

    const root = readElement(buffer, resolver, document, int32Reader, stringReader);
    document.appendChild(root);

    const serializer = new XMLSerializer();
    const rawXml = serializer.serializeToString(document);
    const prettyXml = formatDocument(rawXml);

    return {
      export: {
        type: "xml",
        data: prettyXml,
      },
    };
  },

  write() {
    throw new Error("XmlContentReader.write not implemented");
  },
};

/**
 * Вспомогательная функция для рекурсивного чтения XML-элемента.
 * Вынесена наружу, чтобы избежать проблем с `this` и состояния.
 */
function readElement(
  buffer: BufferReader,
  resolver: ReaderResolver,
  document: Document,
  int32Reader: ReaderDefinitionBase<number>,
  stringReader: ReaderDefinitionBase<string>,
): Element {
  const name = stringReader.read(buffer, resolver);
  const element = document.createElement(name);

  const attrCount = int32Reader.read(buffer, resolver);
  for (let i = 0; i < attrCount; i++) {
    const key = stringReader.read(buffer, resolver);
    const value = stringReader.read(buffer, resolver);
    element.setAttribute(key, value);
  }

  const childCount = int32Reader.read(buffer, resolver);
  for (let i = 0; i < childCount; i++) {
    const child = readElement(buffer, resolver, document, int32Reader, stringReader);
    element.appendChild(child);
  }

  return element;
}