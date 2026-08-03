import type { ReaderDefinitionBase } from "@lijspoop/xnb";
import { XnbError } from "@lijspoop/xnb-utils";

export function NullableReader<T extends ReaderDefinitionBase>(
  inner: T
) {
  if (!inner) {
    throw new XnbError("NullableReader expects exactly one type argument");
  }

  const nullableType = `Nullable<${inner.type}>`;

  return {
    type: nullableType,
    isValueType: false,

    read(buffer, resolver) {
      const hasValue = buffer.readByte() !== 0;
      if (!hasValue) {
        return null;
      }

      if (inner.isValueType) {
        return inner.read(buffer, resolver) as ReturnType<T['read']> | null;
      }

      return resolver.read(buffer);
    },

    write(buffer, content, resolver) {
      if (content === null || content === undefined) {
        buffer.writeByte(0);
        return;
      }

      buffer.writeByte(1);

      if (inner.isValueType) {
        inner.write(buffer, content, resolver);
      } else {
        const fullType = inner.fullTypes?.[0] ?? inner.type;
        resolver.writeReaderIndex(buffer, fullType);
        inner.write(buffer, content, resolver);
      }
    },

    parseTypeList(): string[] {
      const innerList = inner.parseTypeList
        ? inner.parseTypeList()
        : [inner.type];
      return [`${nullableType}:${innerList.length}`, ...innerList];
    },
  } satisfies ReaderDefinitionBase<ReturnType<T['read']> | null>;
}