import { XnbConverter } from '@lijspoop/xnb';

import {
	extractFileName,
	makeHeader,
	type PackData,
	resolveImports,
	type ResolveImportsConfig,
	type XnbPackJson,
} from './files/index.ts';

export type PackFileInput = File | { name: string; data?: BlobPart };

/**
 * Группирует файлы по базовому имени (без расширения) и добавляет заголовки
 * для файлов без JSON/YAML.
 */
export function fileMapper(
	files: PackFileInput[],
): Record<string, Record<string, BlobPart | undefined>> {
	const returnMap: Record<string, Record<string, BlobPart | undefined>> = {};
	const noHeaderMap: Record<string, string> = {};

	for (const file of files) {
		const [fileName, extension] = extractFileName(file.name);
		if (extension === null) continue;

		if (returnMap[fileName] === undefined) {
			returnMap[fileName] = {};
			if (extension !== 'json' && extension !== 'yaml') {
				noHeaderMap[fileName] = file.name;
			}
		}

		const namedFileObj = returnMap[fileName];
		if (typeof Blob === 'function' && file instanceof Blob) {
			namedFileObj[extension] = file;
		} else if ('data' in file) {
			namedFileObj[extension] = file.data;
		}

		if (extension === 'json' || extension === 'yaml') {
			delete noHeaderMap[fileName];
		}
	}

	for (const fileName of Object.keys(noHeaderMap)) {
		returnMap[fileName]['json'] = makeHeader(noHeaderMap[fileName]);
	}

	return returnMap;
}

/**
 * Упаковывает JSON‑данные в бинарный ArrayBuffer (XNB).
 */
export function packJsonToBinary(json: XnbPackJson): ArrayBuffer {
	const xnb = new XnbConverter();
	return xnb.convert(json);
}

/**
 * Принимает список файлов (FileList или массив объектов `{name, data}`),
 * упаковывает их в XNB и возвращает Blob'ы (или Uint8Array).
 * При `verbose: true` возвращает все результаты Promise.allSettled.
 */
export function pack(
	files: PackFileInput[],
	configs: ResolveImportsConfig & { verbose: true },
): Promise<PromiseSettledResult<PackData>[]>;
export function pack(
	files: PackFileInput[],
	configs?: ResolveImportsConfig & { verbose?: false },
): Promise<PackData[]>;
export function pack(
	files: PackFileInput[],
	configs: ResolveImportsConfig,
): Promise<PackData[] | PromiseSettledResult<PackData>[]>;
export function pack(
	files: PackFileInput[],
	configs: ResolveImportsConfig = {},
): Promise<PackData[] | PromiseSettledResult<PackData>[]> {
	const groupedFiles = fileMapper(files);
	const promises: Array<Promise<PackData>> = [];

	for (const [fileName, filePack] of Object.entries(groupedFiles)) {
		promises.push(
			resolveImports(filePack, configs)
				.then(packJsonToBinary)
				.then((buffer) => {
					if (typeof Blob === 'function') {
						return {
							name: fileName,
							data: new Blob([buffer], {
								type: 'application/octet-stream',
							}),
						};
					}
					return {
						name: fileName,
						data: new Uint8Array(buffer),
					};
				}),
		);
	}

	return Promise.allSettled(promises).then((results) => {
		if (configs.verbose === true) return results;

		return results
			.filter((result): result is PromiseFulfilledResult<PackData> =>
				result.status === 'fulfilled'
			)
			.map((result) => result.value);
	});
}
