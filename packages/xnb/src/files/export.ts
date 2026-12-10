import type { XnbData } from '@lijspoop/xnb';

import { XnbError } from '@lijspoop/xnb-utils';
import * as YAML from '@eemeli/yaml';

import * as png from '../libs/png.ts';

import { getExtension, makeBlob, searchElement } from './utils.ts';

import type {
	BlobData,
	ExportContentOptions,
	ExportFilesOptions,
} from './types.ts';

export type { ExportContentOptions, ExportFilesOptions };

interface ExportPayload {
	type: string;
	data: unknown;
	width?: number;
	height?: number;
}

function isExportPayload(value: unknown): value is ExportPayload {
	return value !== null && typeof value === 'object' &&
		'type' in value && typeof value.type === 'string' && 'data' in value;
}

function toPixelData(value: unknown): Uint8Array | Uint16Array {
	if (value instanceof Uint8Array || value instanceof Uint16Array) return value;
	if (value instanceof ArrayBuffer) return new Uint8Array(value);
	if (ArrayBuffer.isView(value)) {
		return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
	}
	if (Array.isArray(value) && value.every((item) => typeof item === 'number')) {
		return Uint8Array.from(value);
	}
	throw new XnbError('Invalid pixel data for Texture2D export');
}

export function exportToBlobData(
	content: object,
	options?: ExportContentOptions,
): BlobData | null {
	const found = searchElement(content, 'export');
	if (found && isExportPayload(found.value)) {
		const { type: dataType } = found.value;
		let { data } = found.value;

		if (dataType === 'Texture2D' || dataType === 'png') {
			const { width, height } = found.value;
			if (typeof width !== 'number' || typeof height !== 'number') {
				throw new XnbError(
					'Texture2D export is missing numeric width or height',
				);
			}
			data = png.toPNG(width, height, toPixelData(data), {
				pako: options?.pako,
			});
		}
		return makeBlob(data, dataType, { useBlob: options?.useBlob });
	} else if (options?.jsonContent) {
		const contentJson = JSON.stringify(content, null, '\t');
		return makeBlob(contentJson, 'json', { useBlob: options?.useBlob });
	}
	return null;
}

export function xnbDataToBlobData(
	xnbData: XnbData,
	{
		yaml,
		json,
		pako,
		useBlob,
		fileName = null,
	}: ExportFilesOptions = {},
): BlobData[] {
	if (yaml && json) yaml = false;
	if (!xnbData?.content) throw new XnbError('Invalid object!');
	const blobs: BlobData[] = [];
	const { content } = xnbData;
	const contentBlob = exportToBlobData(content, {
		jsonContent: json,
		pako,
		useBlob,
	});
	if (contentBlob !== null) blobs.push(contentBlob);
	if (json) return blobs;
	const resultJSON = JSON.stringify(
		xnbData,
		(key, value) => {
			if (key === 'export') {
				if (typeof fileName === 'string' && fileName !== '') {
					return `${fileName}.${getExtension(value.type)}`;
				}
				return `${value.type}.${getExtension(value.type)}`;
			}
			return value;
		},
		'\t',
	);
	let result = resultJSON;
	if (yaml) {
		result = YAML.stringify(JSON.parse(resultJSON));
	}
	const metaBlob = makeBlob(result, yaml ? 'yaml' : 'json', { useBlob });
	blobs.unshift(metaBlob);

	return blobs;
}
