import type { ReaderDefinitionBase } from '@lijspoop/xnb';
import { XnbError } from '@lijspoop/xnb-utils';

export function ArrayReader<T>(
	elementReader: ReaderDefinitionBase<T>,
) {
	if (!elementReader) {
		throw new XnbError('ArrayReader expects exactly one type argument');
	}

	const arrayType = `Array<${elementReader.type}>`;

	return {
		type: arrayType,
		isValueType: false,
		read(buffer, resolver) {
			const length = buffer.readUInt32();
			const result: T[] = [];

			for (let i = 0; i < length; i++) {
				if (elementReader.isValueType) {
					result.push(elementReader.read(buffer, resolver));
				} else {
					result.push(resolver.read<T>(buffer));
				}
			}

			return result;
		},
		write(buffer, content, resolver) {
			resolver.writeReaderIndex(buffer, arrayType);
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

			return [`${arrayType}:${innerList.length}`, ...innerList];
		},
	} satisfies ReaderDefinitionBase<T[]>;
}
