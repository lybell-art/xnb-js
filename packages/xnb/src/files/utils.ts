import * as path from '@std/path';
import type { BlobData, SearchResult } from './types.ts';

export type CompiledPatterns = { regexps: RegExp[]; hasPatterns: boolean };

export function searchElement(
	parent: unknown,
	element: string,
): SearchResult | null | undefined {
	if (parent === null || typeof parent !== 'object') return;
	const record = parent as Record<string, unknown>;
	if (Object.prototype.hasOwnProperty.call(record, element)) {
		return { parent: record, value: record[element] };
	}
	for (const child of Object.values(record)) {
		if (child !== null && typeof child === 'object') {
			const found = searchElement(child, element);
			if (found) return found;
		}
	}
	return null;
}

export function extractFileName(fullname: string): [string, string | null] {
	const matcher = fullname.match(/(.*)\.([^\s.]+)$/);
	const basename = fullname.slice(
		Math.max(fullname.lastIndexOf('/'), fullname.lastIndexOf('\\')) + 1,
	);
	if (
		matcher === null ||
		(basename.startsWith('.') && !basename.slice(1).includes('.'))
	) return [fullname, null];
	return [matcher[1], matcher[2]];
}

export function getExtension(
	dataType?: string,
	extension: string = 'bin',
): string {
	switch (dataType) {
		case 'json':
			return 'json';
		case 'yaml':
			return 'yaml';
		case 'xml':
		case 'BmFont':
			return 'xml';
		case 'png':
		case 'Texture2D':
			return 'png';
		case 'jpg':
		case 'jpeg':
			return 'jpg';
		case 'gif':
			return 'gif';
		case 'bmp':
			return 'bmp';
		case 'webp':
			return 'webp';
		case 'tiff':
			return 'tiff';
		case 'ico':
			return 'ico';
		case 'cso':
		case 'Effect':
			return 'cso';
		case 'tbin':
		case 'TBin':
			return 'tbin';
		default:
			return extension;
	}
}

export function getMimeType(
	dataType?: string,
	mimeType: string = 'application/octet-stream',
): string {
	switch (dataType) {
		case 'json':
			return 'application/json';
		case 'yaml':
			return 'text/plain';
		case 'xml':
		case 'BmFont':
			return 'application/xml';
		case 'png':
			return 'image/png';
		case 'jpg':
		case 'jpeg':
			return 'image/jpeg';
		case 'gif':
			return 'image/gif';
		case 'bmp':
			return 'image/bmp';
		case 'webp':
			return 'image/webp';
		case 'tiff':
			return 'image/tiff';
		case 'ico':
			return 'image/x-icon';
		case 'cso':
		case 'Effect':
			return 'application/x-cso';
		default:
			return mimeType;
	}
}

export function guessDataType(bytes: Uint8Array): string | undefined {
	if (bytes.length < 4) return undefined;
	const head = (offset: number, length: number) =>
		bytes.slice(offset, offset + length);
	const matches = (a: Uint8Array, ...patterns: number[][]) =>
		patterns.some((p) => p.length <= a.length && p.every((b, i) => a[i] === b));
	if (matches(head(0, 4), [0x89, 0x50, 0x4E, 0x47])) return 'png';
	if (matches(head(0, 3), [0xFF, 0xD8, 0xFF])) return 'jpg';
	if (matches(head(0, 4), [0x47, 0x49, 0x46, 0x38])) return 'gif';
	if (matches(head(0, 2), [0x42, 0x4D])) return 'bmp';
	if (
		matches(head(0, 4), [0x52, 0x49, 0x46, 0x46]) && bytes.length >= 12 &&
		matches(head(8, 4), [0x57, 0x45, 0x42, 0x50])
	) return 'webp';
	if (matches(head(0, 4), [0x49, 0x49, 0x2A, 0x00], [0x4D, 0x4D, 0x00, 0x2A])) {
		return 'tiff';
	}
	if (matches(head(0, 4), [0x00, 0x00, 0x01, 0x00])) return 'ico';
	let start = 0;
	if (matches(head(0, 3), [0xEF, 0xBB, 0xBF])) start = 3;
	const sample = bytes.slice(start, Math.min(start + 100, bytes.length));
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let text: string;
	try {
		text = decoder.decode(sample);
	} catch {
		return undefined;
	}
	if (text.startsWith('{')) return 'json';
	if (text.startsWith('[')) return 'json';
	if (/^\s*</.test(text)) return 'xml';
	if (/^---\s/.test(text)) return 'yaml';
	return undefined;
}

function toBlobValue(data: unknown): BlobData['data'] {
	if (typeof data === 'string' || data instanceof Uint8Array) return data;
	if (data instanceof ArrayBuffer) return data;
	if (typeof Blob === 'function' && data instanceof Blob) return data;
	if (
		typeof SharedArrayBuffer === 'function' &&
		data instanceof SharedArrayBuffer
	) return Uint8Array.from(new Uint8Array(data));
	if (ArrayBuffer.isView(data)) {
		return Uint8Array.from(
			new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
		);
	}
	if (Array.isArray(data) && data.every((value) => typeof value === 'number')) {
		return Uint8Array.from(data);
	}
	throw new TypeError('Unsupported data type for blob export');
}

function toBlobPart(data: BlobData['data']): BlobPart {
	if (typeof data === 'string') return data;
	if (typeof Blob === 'function' && data instanceof Blob) return data;
	if (data instanceof ArrayBuffer) return data;
	if (data instanceof Uint8Array) return Uint8Array.from(data);
	if (
		typeof SharedArrayBuffer === 'function' &&
		data instanceof SharedArrayBuffer
	) {
		return Uint8Array.from(new Uint8Array(data));
	}
	throw new TypeError('Unsupported data type for blob export');
}

export function makeBlob(
	data: unknown,
	dataType?: string,
	options: { useBlob?: boolean } = {},
): BlobData {
	const blobValue = toBlobValue(data);
	if (blobValue instanceof Uint8Array) {
		const effectiveType = dataType ?? guessDataType(blobValue);
		return {
			data: blobValue,
			extension: getExtension(effectiveType, effectiveType ?? 'bin'),
		};
	}
	if (options.useBlob !== false && typeof Blob === 'function') {
		return {
			data: new Blob([toBlobPart(blobValue)], {
				type: getMimeType(dataType),
			}),
			extension: getExtension(dataType, dataType ?? 'bin'),
		};
	}
	return {
		data: blobValue,
		extension: getExtension(dataType, dataType ?? 'bin'),
	};
}

export function compilePatterns(
	patterns?: string[],
): CompiledPatterns {
	if (!patterns || patterns.length === 0) {
		return { regexps: [], hasPatterns: false };
	}
	const regexps = patterns.map((p) =>
		path.isGlob(p) ? path.globToRegExp(p) : new RegExp(`^${p}$`)
	);
	return { regexps, hasPatterns: true };
}

export function collectXnbFiles(dir: string): string[] {
	const result: string[] = [];
	try {
		for (const entry of Deno.readDirSync(dir)) {
			const fullPath = path.join(dir, entry.name);
			if (entry.isDirectory) {
				result.push(...collectXnbFiles(fullPath));
			} else if (entry.isFile && path.extname(entry.name) === '.xnb') {
				result.push(fullPath);
			}
		}
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		console.error(`Ошибка при чтении папки ${dir}:`, message);
	}
	return result;
}

/** Определяет тип XNB по ридерам */
export function getXnbType(
	xnbData: { readers?: readonly { type: string }[] } | null | undefined,
): string | undefined {
	if (!xnbData?.readers) return undefined;
	const readerTypes = xnbData.readers.map((reader) => reader.type);
	if (
		readerTypes.some((type) => type.includes('game.content.ConfigReader'))
	) return 'json';
	if (readerTypes.some((type) => type.includes('game.content.PngReader'))) {
		return 'png';
	}
	if (
		readerTypes.some((type) => type.includes('game.xml.XmlContentReader'))
	) return 'xml';
	return undefined;
}
