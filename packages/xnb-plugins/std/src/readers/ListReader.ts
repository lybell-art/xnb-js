import type { ReaderDefinitionBase } from "@lijspoop/xnb";
import { XnbError } from "@lijspoop/xnb-utils";

export function ListReader<T extends ReaderDefinitionBase>(
  elementReader: T
) {
  if (!elementReader) {
    throw new XnbError("ListReader expects exactly one type argument");
  }

  const listType = `List<${elementReader.type}>`;

  return {
    type: listType,
    isValueType: false,
    read(buffer, resolver) {
      const length = buffer.readUInt32();
      const result = [] as Array<ReturnType<T['read']>>;

      for (let i = 0; i < length; i++) {
        if (elementReader.isValueType) {
          result.push(elementReader.read(buffer, resolver));
        } else {
          result.push(resolver.read(buffer));
        }
      }
      return result;
    },
    write(buffer, content, resolver) {
      // Индекс ридера массива
      resolver.writeReaderIndex(buffer, listType);

      // Длина массива
      buffer.writeUInt32(content.length);

      for (const item of content) {
        if (elementReader.isValueType) {
          elementReader.write(buffer, item, resolver);
        } else {
          // Индекс ридера элемента, затем данные
          const fullType = elementReader.fullTypes?.[0] ?? elementReader.type;
          resolver?.writeReaderIndex(buffer, fullType);
          elementReader.write(buffer, item, resolver);
        }
      }
    },
    parseTypeList(): string[] {
      const innerList = elementReader.parseTypeList
        ? elementReader.parseTypeList()
        : [elementReader.type];
      return [`${listType}:${innerList.length}`, ...innerList];
    },
  } satisfies ReaderDefinitionBase<Array<ReturnType<T['read']>>>;
};

export default ListReader;