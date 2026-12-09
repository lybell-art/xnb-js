import { getGlobalRegistry } from '@lijspoop/xnb';

/** Информация о ридере, как хранится в XNB */
interface ReaderInfo {
	type: string;
	version: number;
}

/** Структура, возвращаемая/принимаемая toXnbNodeData */
export interface XnbJson {
	header: {
		target: string;
		formatVersion: number;
		compressed: boolean | number;
		hidef?: boolean;
	};
	readers: ReaderInfo[];
	content: unknown;
}

/** Структура YAML-файла, совместимого с XnbExtract */
export interface XnbNodeYaml {
	xnbData: {
		target: string;
		compressed: boolean;
		hiDef: boolean;
		readerData: ReaderInfo[];
		numSharedResources: number;
	};
	content: unknown;
	extractedImages?: { path: string }[];
	extractedMaps?: { path: string }[];
}

/** Результат работы convertJsonContentsToXnbNode */
interface ConversionResult {
	converted: unknown;
	extractedImages: { path: string }[];
	extractedMaps: { path: string }[];
	traversed?: number;
}

function deepCopy<T>(obj: T): T {
	if (Array.isArray(obj)) {
		const newObj = [] as unknown as T;
		for (const item of obj as unknown[]) {
			(newObj as unknown[]).push(deepCopy(item));
		}
		return newObj;
	}

	if (obj !== null && typeof obj === 'object') {
		const newObj = {} as T;
		for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
			(newObj as Record<string, unknown>)[key] = deepCopy(value);
		}
		return newObj;
	}

	return obj;
}

function isPrimitiveReaderType(reader: string): boolean {
	switch (reader) {
		case 'Boolean':
		case 'Int32':
		case 'UInt32':
		case 'Single':
		case 'Double':
		case 'Char':
		case 'String':
		case '':
		case 'Vector2':
		case 'Vector3':
		case 'Vector4':
		case 'Rectangle':
		case 'Rect':
		case 'Point':
			return true;
		default:
			return false;
	}
}

function isExportReaderType(reader: string): boolean {
	switch (reader) {
		case 'Texture2D':
		case 'TBin':
		case 'Effect':
		case 'BmFont':
			return true;
		default:
			return false;
	}
}

// Преобразование JSON-контента XNB в YAML-узлы с тегами типов
function convertJsonContentsToXnbNode(
	raw: unknown,
	readers: (string | null)[],
): ConversionResult {
	const extractedImages: { path: string }[] = [];
	const extractedMaps: { path: string }[] = [];

	// Внутренняя рекурсивная функция
	function recursiveConvert(
		obj: unknown,
		path: string[],
		index = 0,
	): { converted: unknown; traversed: number } {
		const reader = readers[index];

		// Примитивные типы
		if (reader && isPrimitiveReaderType(reader)) {
			return {
				converted: { type: reader, data: obj },
				traversed: index,
			};
		}

		// null reader – передаём как есть
		if (reader === null) {
			return {
				converted: obj,
				traversed: index,
			};
		}

		// Nullable-тип
		if (reader && reader.startsWith('Nullable')) {
			let nullableData: unknown;
			let trav: number;
			const [, blockTraversedStr = '1'] = reader.split(':');
			const blockTraversed = +blockTraversedStr;

			if (obj === null) {
				nullableData = null;
				trav = index + blockTraversed;
			} else if (
				typeof obj === 'object' &&
				obj !== null &&
				Object.keys(obj as Record<string, unknown>).length === 0
			) {
				nullableData = {
					type: readers[index + 1],
					data: deepCopy(obj),
				};
				trav = index + blockTraversed;
			} else {
				const { converted, traversed } = recursiveConvert(
					obj,
					[...path],
					index + 1,
				);
				nullableData = converted;
				trav = traversed;
			}

			return {
				converted: {
					type: 'Nullable',
					data: { data: nullableData },
				},
				traversed: trav,
			};
		}

		// Экспортируемые типы (Texture2D, TBin, Effect, BmFont)
		if (reader && isExportReaderType(reader)) {
			if (reader === 'Texture2D') {
				extractedImages.push({ path: path.join('.') });
				return {
					converted: {
						type: reader,
						data: { format: (obj as Record<string, unknown>)?.format },
					},
					traversed: index,
				};
			}
			if (reader === 'TBin') {
				extractedMaps.push({ path: path.join('.') });
			}
			return {
				converted: { type: reader, data: {} },
				traversed: index,
			};
		}

		// Сложные типы (List, Dictionary, Reflective…)
		const data: Record<string, unknown> | unknown[] = Array.isArray(obj)
			? []
			: {};
		let traversed = index;
		let first = true;
		const isComplex = reader !== undefined &&
			!reader.startsWith('Dictionary') &&
			!reader.startsWith('Array') &&
			!reader.startsWith('List');
		const [readerType, complexBlockTraversedStr = '1'] = reader
			? reader.split(':')
			: [];
		const complexBlockTraversed = reader ? +complexBlockTraversedStr : 1;

		// пустая коллекция
		if (
			obj !== null &&
			typeof obj === 'object' &&
			Object.keys(obj as Record<string, unknown>).length === 0
		) {
			return {
				converted: reader ? { type: readerType, data } : data,
				traversed: index + (reader ? complexBlockTraversed : 0),
			};
		}

		for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
			let newIndex: number;
			if (readerType?.startsWith('Dictionary')) newIndex = index + 2;
			else if (
				readerType?.startsWith('Array') || readerType?.startsWith('List')
			) {
				newIndex = index + 1;
			} else newIndex = traversed + 1;

			const { converted, traversed: nexter } = recursiveConvert(
				value,
				[...path, key],
				newIndex,
			);
			if (Array.isArray(data)) {
				data.push(converted);
			} else {
				data[key] = converted;
			}
			if (isComplex) traversed = nexter;
			else if (first) {
				traversed = nexter;
				first = false;
			}
		}

		return {
			converted: reader ? { type: readerType, data } : data,
			traversed,
		};
	}

	const { converted } = recursiveConvert(raw, []);
	return { converted, extractedImages, extractedMaps };
}

// Обратное преобразование (из YAML-узлов в обычные JSON-данные)
function convertJsonContentsFromXnbNode(obj: unknown): unknown {
	if (obj === null || typeof obj !== 'object') return obj;

	if (typeof obj === 'object' && obj !== null && 'data' in obj) {
		const node = obj as { type: string; data: unknown };
		let data = node.data;

		if (isPrimitiveReaderType(node.type)) return deepCopy(data);
		if (isExportReaderType(node.type)) {
			const copy = deepCopy(data) as Record<string, unknown>;
			if (node.type === 'Texture2D') copy.export = 'Texture2D.png';
			else if (node.type === 'Effect') copy.export = 'Effect.cso';
			else if (node.type === 'TBin') copy.export = 'TBin.tbin';
			else if (node.type === 'BmFont') copy.export = 'BmFont.xml';
			return copy;
		}
		if (node.type.startsWith('Nullable')) {
			if (
				data === null ||
				(typeof data === 'object' && data !== null && 'data' in data &&
					(data as { data: unknown }).data === null)
			) {
				return null;
			}
			return convertJsonContentsFromXnbNode((data as { data: unknown }).data);
		}

		data = deepCopy(data);
		return convertJsonContentsFromXnbNode(data);
	}

	if (Array.isArray(obj)) {
		return obj.map(convertJsonContentsFromXnbNode);
	}

	if (typeof obj === 'object' && obj !== null) {
		const newObj: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
			newObj[key] = convertJsonContentsFromXnbNode(value);
		}
		return newObj;
	}

	return null;
}

// Публичные функции

/**
 * Преобразует внутреннее представление распакованного XNB в YAML-совместимый формат (XnbExtract).
 * @param json – объект, полученный после распаковки XNB (XnbData)
 */
export function toXnbNodeData(json: XnbJson): XnbNodeYaml {
	const registry = getGlobalRegistry();
	const toYamlJson: XnbNodeYaml = {
		xnbData: {
			target: '',
			compressed: false,
			hiDef: false,
			readerData: [],
			numSharedResources: 0,
		},
		content: undefined,
	};

	const { compressed, hidef: hiDef, target } = json.header;
	const readerData: ReaderInfo[] = deepCopy(json.readers);

	toYamlJson.xnbData = {
		target,
		compressed: !!compressed,
		hiDef: hiDef ?? false,
		readerData,
		numSharedResources: 0,
	};

	const rawContent = JSON.parse(JSON.stringify(json.content, (key, value) => {
		// Для экспортируемых типов заменяем бинарные данные на null, чтобы не копировать большие массивы
		if (
			key === 'data' && typeof value === 'object' && value instanceof Uint8Array
		) {
			return null;
		}
		return value;
	}));

	const mainReader = registry.simplifyType(readerData[0].type);
	let readersTypeList = registry.getReaderTypeList(mainReader);
	if (mainReader === 'SpriteFont') {
		readersTypeList = [
			'SpriteFont',
			'Texture2D',
			'List<Rectangle>',
			'Rectangle',
			'List<Rectangle>',
			'Rectangle',
			'List<Char>',
			'Char',
			null,
			'List<Vector3>',
			'Vector3',
			'Nullable<Char>',
			'Char',
			null,
		];

		const content = rawContent as Record<string, unknown>;
		content.verticalSpacing = content.verticalLineSpacing;
		delete content.verticalLineSpacing;
	}

	const { converted, extractedImages, extractedMaps } =
		convertJsonContentsToXnbNode(rawContent, readersTypeList);

	toYamlJson.content = converted;
	if (extractedImages.length > 0) toYamlJson.extractedImages = extractedImages;
	if (extractedMaps.length > 0) toYamlJson.extractedMaps = extractedMaps;

	return toYamlJson;
}

/**
 * Преобразует YAML-совместимый формат (XnbExtract) обратно во внутреннее представление XNB.
 * @param json – объект, прочитанный из YAML (структура XnbNodeYaml)
 */
export function fromXnbNodeData(json: XnbNodeYaml): XnbJson {
	const registry = getGlobalRegistry();
	const result: XnbJson = {
		header: { target: '', formatVersion: 5, compressed: false, hidef: false },
		readers: [],
		content: undefined,
	};

	const { compressed, readerData, hiDef: hidef, target } = json.xnbData;
	result.header = {
		target,
		formatVersion: 5,
		compressed: compressed
			? (target === 'a' || target === 'i' ? 0x40 : 0x80)
			: 0,
		hidef,
	};
	result.readers = deepCopy(readerData);
	result.content = convertJsonContentsFromXnbNode(json.content);

	// Корректировка имени поля для SpriteFont
	if (registry.simplifyType(result.readers[0].type) === 'SpriteFont') {
		const content = result.content as Record<string, unknown>;
		content.verticalLineSpacing = content.verticalSpacing;
		delete content.verticalSpacing;
	}

	return result;
}
