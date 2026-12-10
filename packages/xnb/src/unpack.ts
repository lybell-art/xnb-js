import { XnbContent, XnbConverter, type XnbData } from '@lijspoop/xnb';
import {
	type BlobData,
	type ExportContentOptions,
	exportToBlobData,
	extractFileName,
	xnbDataToBlobData,
} from './files/index.ts';

/**
 * Читает файл (в браузере) или Buffer (в Node.js) и распаковывает в XnbData.
 *
 * @returns XnbData или Error при неверном расширении.
 */
export async function unpackToXnbData(
	file: File | Uint8Array<ArrayBuffer>,
): Promise<XnbData | Error> {
	if (typeof File !== 'undefined' && file instanceof File) {
		const [, extension] = extractFileName(file.name);

		if (extension !== 'xnb') {
			return new Error('Invalid XNB File!');
		}

		return bufferToXnb(await file.arrayBuffer());
	}

	// Копируем только выбранный диапазон, не полагаясь на byteOffset
	// исходного представления и не передавая в парсер посторонние байты.
	const bytes = file as Uint8Array<ArrayBuffer>;
	return bufferToXnb(Uint8Array.from(bytes).buffer);
}

/**
 * Читает файл и возвращает готовый XnbContent (содержимое).
 */
export function unpackToContent(
	file: File | Uint8Array<ArrayBuffer>,
	options?: ExportContentOptions,
): Promise<XnbContent> {
	return unpackToXnbData(file).then((result) => {
		if (result instanceof Error) throw result;
		return xnbDataToContent(result, options);
	});
}

/**
 * Читает файл и преобразует в массив Blob‑объектов (файлы для сохранения).
 */
export function unpackFileDataToBlobData(
	file: File | Uint8Array<ArrayBuffer>,
	configs: {
		yaml?: boolean;
		contentOnly?: boolean;
		fileName?: string | null;
	} = {},
): Promise<BlobData[]> {
	let { yaml = false, contentOnly = false, fileName: name = null } = configs;

	if (typeof window !== 'undefined' && name === null && file instanceof File) {
		name = file.name;
	}

	const [fileName] = extractFileName(name ?? '');

	const exporter = (xnbObject: XnbData) =>
		xnbDataToBlobData(xnbObject, { yaml, json: contentOnly, fileName });

	return unpackToXnbData(file).then((result) => {
		if (result instanceof Error) throw result;
		return exporter(result);
	});
}

/**
 * Распаковывает ArrayBuffer напрямую в XnbData.
 */
export function bufferToXnb(buffer: ArrayBuffer): XnbData {
	const xnb = new XnbConverter();
	return xnb.load(buffer);
}

/**
 * Распаковывает ArrayBuffer и сразу возвращает XnbContent.
 */
export function bufferToContent(
	buffer: ArrayBuffer,
	options?: ExportContentOptions,
): XnbContent {
	const xnb = new XnbConverter();
	const xnbData = xnb.load(buffer);
	return xnbDataToContent(xnbData, options);
}

/**
 * Извлекает контент из загруженного XnbData.
 */
export function xnbDataToContent(
	{ content }: XnbData,
	options?: ExportContentOptions,
): XnbContent {
	const blobData = exportToBlobData(content, { jsonContent: true, ...options });
	if (blobData === null) {
		throw new Error('Content export returned null – check XNB structure');
	}
	return new XnbContent(blobData.data, blobData.extension);
}
