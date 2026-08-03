import type { ReaderDefinitionBase } from "@lijspoop/xnb";
import { XnbError } from "@lijspoop/xnb-utils";

export function DictionaryReader<
  K extends ReaderDefinitionBase<string> | ReaderDefinitionBase<number> | ReaderDefinitionBase<symbol>,
  V extends ReaderDefinitionBase,
>(
  keyReader: K,
  valueReader: V,
) {
  if (!keyReader || !valueReader) {
    throw new XnbError("DictionaryReader expects exactly two type arguments");
  }

  const dictType = `Dictionary<${keyReader.type},${valueReader.type}>`;

  return {
    type: dictType,
    isValueType: false,
    read(buffer, resolver) {
      const dictionary = {} as Record<ReturnType<K["read"]>, ReturnType<V["read"]>>;
      
      const length = buffer.readUInt32();

      for (let i = 0; i < length; i++) {
        const key = keyReader.isValueType ? keyReader.read(buffer, resolver) : resolver.read(buffer);
        const value = valueReader.isValueType ? valueReader.read(buffer, resolver) : resolver.read(buffer);

        dictionary[key as ReturnType<K["read"]>] = value as ReturnType<V['read']>;
      }

      return dictionary;
    },
    write(buffer, content, resolver) {
      resolver.writeReaderIndex(buffer, dictType);

      const keys = Object.keys(content) as (ReturnType<K["read"]>)[];

      buffer.writeUInt32(keys.length);

      for (const key of keys) {
        if (!keyReader.isValueType) {
          const fullType = keyReader.fullTypes?.[0] ?? keyReader.type;
          resolver.writeReaderIndex(buffer, fullType);
        }

        (keyReader as ReaderDefinitionBase).write(buffer, key, resolver);

        const value = content[key];
        if (!valueReader.isValueType) {
          const fullType = valueReader.fullTypes?.[0] ?? valueReader.type;
          resolver.writeReaderIndex(buffer, fullType);
        }
        
        valueReader.write(buffer, value, resolver);
      }
    },
    parseTypeList() {
      const keyList = keyReader.parseTypeList
        ? keyReader.parseTypeList()
        : [keyReader.type];
      const valueList = valueReader.parseTypeList
        ? valueReader.parseTypeList()
        : [valueReader.type];
      return [dictType, ...keyList, ...valueList];
    },
  } satisfies ReaderDefinitionBase<Record<ReturnType<K["read"]>, ReturnType<V["read"]>>>;
}
