import type { ReaderDefinitionBase } from '@lijspoop/xnb';

export function ReflectiveReader<T>(
	inner: ReaderDefinitionBase<T>,
) {
	return {
		type: inner.type,
		isValueType: false,
		read(buffer, resolver): T {
			return inner.read(buffer, resolver);
		},
		write(buffer, content, resolver) {
			if (!inner.isValueType) {
				const fullType = inner.fullTypes?.[0] ?? inner.type;
				resolver.writeReaderIndex(buffer, fullType);
			}

			inner.write(buffer, content, resolver);
		},
		parseTypeList: inner.parseTypeList
			? () => inner.parseTypeList!()
			: undefined,
	} satisfies ReaderDefinitionBase<T>;
}
