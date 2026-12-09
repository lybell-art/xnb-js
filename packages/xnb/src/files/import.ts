import { fromXnbNodeData, XnbError } from '@lijspoop/xnb-utils';
import { parseYaml } from '../libs/jsonToYaml.ts';
import * as png from '../libs/png.ts';
import { extractFileName, searchElement } from './utils.ts';
import type { ResolveImportsConfig, XnbPackJson } from './types.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isXnbPackJson(value: unknown): value is XnbPackJson {
	if (
		!isRecord(value) || !isRecord(value.header) || !Array.isArray(value.readers)
	) {
		return false;
	}
	const { header, readers, content } = value;
	return typeof header.target === 'string' &&
		typeof header.formatVersion === 'number' &&
		typeof header.hidef === 'boolean' &&
		typeof header.compressed === 'number' &&
		readers.every((reader) =>
			isRecord(reader) && typeof reader.type === 'string' &&
			typeof reader.version === 'number'
		) && isRecord(content);
}

function resolveCompression(compressionString: string): number | null {
	const str = compressionString.toLowerCase();
	if (str === 'none') return 0;
	if (str === 'lz4') return 0x40;
	return null;
}

async function readBlobasText(blob: unknown): Promise<string> {
	if (typeof blob === 'string') return blob;
	if (typeof Blob === 'function' && blob instanceof Blob) {
		return await blob.text();
	}
	if (typeof Buffer !== 'undefined' && Buffer.isBuffer(blob)) {
		return blob.toString();
	}
	if (blob instanceof ArrayBuffer) return new TextDecoder().decode(blob);
	if (ArrayBuffer.isView(blob)) {
		return new TextDecoder().decode(
			new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength),
		);
	}
	throw new XnbError('Unsupported input data for JSON/YAML file');
}

async function readBlobasArrayBuffer(blob: unknown): Promise<ArrayBufferLike> {
	if (typeof Blob === 'function' && blob instanceof Blob) {
		return await blob.arrayBuffer();
	}
	if (typeof Buffer !== 'undefined' && Buffer.isBuffer(blob)) {
		return blob.buffer.slice(
			blob.byteOffset,
			blob.byteOffset + blob.byteLength,
		);
	}
	if (blob instanceof ArrayBuffer) return blob;
	if (
		typeof SharedArrayBuffer === 'function' && blob instanceof SharedArrayBuffer
	) {
		return blob;
	}
	if (ArrayBuffer.isView(blob)) {
		return blob.buffer.slice(
			blob.byteOffset,
			blob.byteOffset + blob.byteLength,
		);
	}
	throw new XnbError('Unsupported binary input data');
}

function getRequiredFile(
	files: Record<string, unknown>,
	extension: string,
): unknown {
	const file = files[extension];
	if (file === undefined || file === null) {
		throw new XnbError(`Missing external file: ${extension}`);
	}
	return file;
}

async function readExternFiles(
	extension: string,
	files: Record<string, unknown>,
): Promise<
	{ type: string; data: unknown; [key: string]: unknown } | undefined
> {
	if (extension === 'png') {
		const rawPng = await readBlobasArrayBuffer(getRequiredFile(files, 'png'));
		const pngData = await png.fromPNG(new Uint8Array(rawPng));
		return {
			type: 'Texture2D',
			data: pngData.data,
			width: pngData.width,
			height: pngData.height,
		};
	}
	if (extension === 'cso') {
		const data = await readBlobasArrayBuffer(getRequiredFile(files, 'cso'));
		return { type: 'Effect', data };
	}
	if (extension === 'tbin') {
		const data = await readBlobasArrayBuffer(getRequiredFile(files, 'tbin'));
		return { type: 'TBin', data };
	}
	if (extension === 'xml') {
		const data = await readBlobasText(getRequiredFile(files, 'xml'));
		return { type: 'BmFont', data };
	}
}

export async function resolveImports(
	files: Record<string, unknown>,
	configs: ResolveImportsConfig = {},
): Promise<XnbPackJson> {
	const { compression = 'default' } = configs;
	const useJson = Boolean(files.json);
	const jsonFile = useJson ? files.json : files.yaml;
	if (jsonFile === undefined || jsonFile === null) {
		throw new XnbError('There is no JSON or YAML file to pack!');
	}

	const rawText = await readBlobasText(jsonFile);
	const parsedData: unknown = useJson ? JSON.parse(rawText) : fromXnbNodeData(
		parseYaml(rawText) as Parameters<typeof fromXnbNodeData>[0],
	);

	if (!isRecord(parsedData)) {
		throw new XnbError('Invalid JSON/YAML file: expected an object');
	}

	const header = parsedData.header;
	if (isRecord(header) && typeof header.compressed === 'boolean') {
		header.compressed = Number(header.compressed);
	}

	const compressBits = resolveCompression(compression);
	if (compressBits !== null) {
		if (!isRecord(parsedData.header)) {
			throw new XnbError('Invalid XNB header');
		}
		parsedData.header.compressed = compressBits;
	}

	if (!Object.prototype.hasOwnProperty.call(parsedData, 'content')) {
		throw new XnbError('JSON/YAML file does not have "content".');
	}
	if (!isXnbPackJson(parsedData)) {
		throw new XnbError('Invalid JSON/YAML structure for XNB packing');
	}

	const found = searchElement(parsedData.content, 'export');
	if (found && typeof found.value === 'string') {
		const [, extension] = extractFileName(found.value);
		if (extension !== null) {
			found.parent.export = await readExternFiles(extension, files);
		}
	}

	return parsedData;
}
