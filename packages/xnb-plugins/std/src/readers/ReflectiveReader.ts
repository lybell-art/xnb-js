import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export function ReflectiveReader<T extends ReaderDefinitionBase>(
  inner: T,
) {
  return {
    type: inner.type,
    isValueType: false,
    read(buffer, resolver) {
      return inner.read(buffer, resolver);
    },
    write(buffer, content, resolver) {
      if (!inner.isValueType) {
        // для ссылочного типа сначала записываем индекс внутреннего ридера
        const fullType = inner.fullTypes?.[0] ?? inner.type;
        resolver.writeReaderIndex(buffer, fullType);
      }

      inner.write(buffer, content, resolver);
    },
    parseTypeList: inner.parseTypeList
      ? () => inner.parseTypeList!()
      : undefined,
  } satisfies ReaderDefinitionBase<ReturnType<T['read']>>;
}