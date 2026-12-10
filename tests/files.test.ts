import {
	bufferToContent,
	bufferToXnb,
	collectXnbFiles,
	compilePatterns,
	exportToBlobData,
	extractFileName,
	fileMapper,
	getXnbType,
	makeBlob,
	makeHeader,
	pack,
	packJsonToBinary,
	resolveImports,
	searchElement,
	unpackDir,
	unpackDirSync,
	unpackFile,
	unpackFileData,
	unpackFileDataSync,
	unpackFileSync,
	unpackFileToBlobData,
	unpackToContent,
	unpackToXnbData,
	XnbConverter,
	XnbData,
	xnbDataToBlobData,
} from '../packages/xnb/src/mod.ts';
import {
	getExtension,
	getMimeType,
	guessDataType,
} from '../packages/xnb/src/files/utils.ts';
import { fromPNG, toPNG } from '../packages/xnb/src/libs/png.ts';
import { stringifyYaml } from '../packages/xnb/src/libs/jsonToYaml.ts';
import { assert, assertEquals, assertThrows, test } from './harness.ts';

const VECTOR2_READER = 'Microsoft.Xna.Framework.Content.Vector2Reader';
const TEXTURE2D_READER = 'Microsoft.Xna.Framework.Content.Texture2DReader';

function makeVector2Json(
	content: Record<string, unknown> = { x: 1.25, y: -2.5 },
) {
	return {
		header: { target: 'w', formatVersion: 5, hidef: false, compressed: 0 },
		readers: [{ type: VECTOR2_READER, version: 0 }],
		content,
	};
}

function makeVector2Buffer(): ArrayBuffer {
	return packJsonToBinary(makeVector2Json());
}

function makeTextureXnbBuffer(): ArrayBuffer {
	return packJsonToBinary({
		header: { target: 'w', formatVersion: 5, hidef: false, compressed: 0 },
		readers: [{ type: TEXTURE2D_READER, version: 0 }],
		content: {
			format: 0,
			export: {
				type: 'Texture2D',
				data: new Uint8Array([10, 20, 30, 255]),
				width: 1,
				height: 1,
			},
		},
	});
}

async function dataToText(data: unknown): Promise<string> {
	if (typeof data === 'string') return data;
	if (data instanceof Blob) return await data.text();
	if (data instanceof Uint8Array) return new TextDecoder().decode(data);
	if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
	throw new TypeError('Expected text, Blob or byte buffer');
}

test('searchElement: находит вложенное свойство и возвращает родителя', () => {
	const source = { root: { nested: { target: 42 } } };
	const found = searchElement(source, 'target');
	assert(found);
	assertEquals(found.value, 42);
	assertEquals(found.parent, source.root.nested);
});

test('searchElement: возвращает null для отсутствующего свойства', () => {
	assertEquals(searchElement({ a: { b: 1 } }, 'missing'), null);
});

test('searchElement: возвращает undefined для примитивного родителя', () => {
	assertEquals(searchElement('text', 'length'), undefined);
	assertEquals(searchElement(null, 'value'), undefined);
});

test('searchElement: рассматривает только собственные свойства объекта', () => {
	const parent = Object.create({ inherited: true }) as Record<string, unknown>;
	parent.own = true;
	assertEquals(searchElement(parent, 'inherited'), null);
	assertEquals(searchElement(parent, 'own')?.value, true);
});

test('extractFileName: обрабатывает пути, несколько точек и отсутствие расширения', () => {
	assertEquals(extractFileName('assets/ui/icon.v2.png'), [
		'assets/ui/icon.v2',
		'png',
	]);
	assertEquals(extractFileName('assets/no-extension'), [
		'assets/no-extension',
		null,
	]);
	assertEquals(extractFileName('.hidden'), ['.hidden', null]);
	assertEquals(extractFileName('assets/.hidden'), ['assets/.hidden', null]);
	assertEquals(extractFileName('assets/.config.local'), [
		'assets/.config',
		'local',
	]);
});

test('getExtension: сопоставляет внутренние типы с расширениями', () => {
	const cases: Array<[string, string]> = [
		['json', 'json'],
		['yaml', 'yaml'],
		['xml', 'xml'],
		['BmFont', 'xml'],
		['Texture2D', 'png'],
		['png', 'png'],
		['jpg', 'jpg'],
		['jpeg', 'jpg'],
		['gif', 'gif'],
		['bmp', 'bmp'],
		['webp', 'webp'],
		['tiff', 'tiff'],
		['ico', 'ico'],
		['Effect', 'cso'],
		['cso', 'cso'],
		['TBin', 'tbin'],
	];
	for (const [type, extension] of cases) {
		assertEquals(getExtension(type), extension);
	}
	assertEquals(getExtension('unknown', 'dat'), 'dat');
});

test('getMimeType: сопоставляет поддерживаемые типы с MIME', () => {
	assertEquals(getMimeType('json'), 'application/json');
	assertEquals(getMimeType('yaml'), 'text/plain');
	assertEquals(getMimeType('xml'), 'application/xml');
	assertEquals(getMimeType('png'), 'image/png');
	assertEquals(getMimeType('jpeg'), 'image/jpeg');
	assertEquals(getMimeType('Effect'), 'application/x-cso');
	assertEquals(
		getMimeType('unknown', 'application/custom'),
		'application/custom',
	);
});

test('guessDataType: распознаёт основные сигнатуры изображений', () => {
	const cases: Array<[number[], string]> = [
		[[0x89, 0x50, 0x4e, 0x47], 'png'],
		[[0xff, 0xd8, 0xff, 0xe0], 'jpg'],
		[[0x47, 0x49, 0x46, 0x38], 'gif'],
		[[0x42, 0x4d, 0x00, 0x00], 'bmp'],
		[[0x49, 0x49, 0x2a, 0x00], 'tiff'],
		[[0x4d, 0x4d, 0x00, 0x2a], 'tiff'],
		[[0x00, 0x00, 0x01, 0x00], 'ico'],
	];
	for (const [signature, expected] of cases) {
		assertEquals(guessDataType(new Uint8Array(signature)), expected);
	}
});

test('guessDataType: распознаёт WEBP, JSON, XML и YAML', () => {
	assertEquals(
		guessDataType(
			new Uint8Array([
				0x52,
				0x49,
				0x46,
				0x46,
				0,
				0,
				0,
				0,
				0x57,
				0x45,
				0x42,
				0x50,
			]),
		),
		'webp',
	);
	assertEquals(guessDataType(new TextEncoder().encode('{"key":true}')), 'json');
	assertEquals(guessDataType(new TextEncoder().encode('[1,2,3]')), 'json');
	assertEquals(
		guessDataType(new TextEncoder().encode('\ufeff{"key":1}')),
		'json',
	);
	assertEquals(guessDataType(new TextEncoder().encode('  <root/>')), 'xml');
	assertEquals(
		guessDataType(new TextEncoder().encode('---\nkey: value')),
		'yaml',
	);
});

test('guessDataType: возвращает undefined для коротких и неизвестных данных', () => {
	assertEquals(guessDataType(new Uint8Array([0x89, 0x50, 0x4e])), undefined);
	assertEquals(guessDataType(new Uint8Array([0, 1, 2, 3, 4])), undefined);
	assertEquals(
		guessDataType(new Uint8Array([0xff, 0xfe, 0xfd, 0xfc])),
		undefined,
	);
});

test('makeBlob: сохраняет Uint8Array и определяет расширение по сигнатуре', () => {
	const bytes = new TextEncoder().encode('{"ok":true}');
	const result = makeBlob(bytes);
	assertEquals(result.data, bytes);
	assertEquals(result.extension, 'json');
});

test('makeBlob: копирует только диапазон переданного typed array view', () => {
	const source = new Uint8Array([99, 1, 2, 3, 99]);
	const view = new Uint8Array(source.buffer, 1, 3);
	const result = makeBlob(view, 'bin');
	assertEquals(result.data, new Uint8Array([1, 2, 3]));
	assertEquals(result.extension, 'bin');
});

test('makeBlob: принимает массив чисел и ArrayBuffer', () => {
	assertEquals(makeBlob([1, 2, 3]).data, new Uint8Array([1, 2, 3]));
	const buffer = new Uint8Array([4, 5]).buffer;
	const blobData = makeBlob(buffer, 'dat');
	assert(blobData.data instanceof Blob);
	assertEquals(blobData.extension, 'dat');
});

test('makeBlob: useBlob=false сохраняет строковое содержимое без Blob', () => {
	const result = makeBlob('{"ok":true}', 'json', { useBlob: false });
	assertEquals(result.data, '{"ok":true}');
	assertEquals(result.extension, 'json');
});

test('makeBlob: принимает DataView и копирует только выбранный диапазон', () => {
	const source = new Uint8Array([99, 4, 5, 99]);
	const view = new DataView(source.buffer, 1, 2);
	const result = makeBlob(view, 'bin');
	assert(result.data instanceof Uint8Array);
	assertEquals(result.data, new Uint8Array([4, 5]));
});

test('makeBlob: принимает File как Blob и сохраняет содержимое', async () => {
	const file = new File(['payload'], 'asset.bin', {
		type: 'application/custom',
	});
	const result = makeBlob(file, 'xml');
	assert(result.data instanceof Blob);
	assertEquals(await result.data.text(), 'payload');
	assertEquals(result.data.type, 'application/xml');
});

test('makeBlob: принимает Blob и задаёт MIME через dataType', async () => {
	const result = makeBlob(new Blob(['hello']), 'xml');
	assert(result.data instanceof Blob);
	assertEquals(result.extension, 'xml');
	assertEquals(result.data.type, 'application/xml');
	assertEquals(await result.data.text(), 'hello');
});

test('makeBlob: принимает SharedArrayBuffer и сохраняет байты', () => {
	if (typeof SharedArrayBuffer !== 'function') return;
	const shared = new SharedArrayBuffer(2);
	new Uint8Array(shared).set([7, 8]);
	const result = makeBlob(shared);
	assert(result.data instanceof Uint8Array);
	assertEquals(result.data, new Uint8Array([7, 8]));
});

test('makeBlob: отклоняет неподдерживаемые типы данных', async () => {
	await assertThrows(
		() => makeBlob({ invalid: true }),
		'Unsupported data type',
	);
});

test('compilePatterns: возвращает пустой набор для отсутствующих шаблонов', () => {
	assertEquals(compilePatterns(), { regexps: [], hasPatterns: false });
	assertEquals(compilePatterns([]), { regexps: [], hasPatterns: false });
});

test('compilePatterns: обрабатывает glob и точные регулярные выражения', () => {
	const compiled = compilePatterns(['**/*.xnb', 'exact\\.xnb']);
	assertEquals(compiled.hasPatterns, true);
	assert(compiled.regexps.some((regex) => regex.test('nested/file.xnb')));
	assert(compiled.regexps.some((regex) => regex.test('exact.xnb')));
});

test('collectXnbFiles: рекурсивно собирает только файлы с расширением .xnb', () => {
	const root = Deno.makeTempDirSync();
	try {
		Deno.mkdirSync(`${root}/nested/deeper`, { recursive: true });
		Deno.writeTextFileSync(`${root}/a.xnb`, 'a');
		Deno.writeTextFileSync(`${root}/nested/b.xnb`, 'b');
		Deno.writeTextFileSync(`${root}/nested/deeper/c.XNB`, 'c');
		Deno.writeTextFileSync(`${root}/ignored.bin`, 'x');
		const found = collectXnbFiles(root).map((file) =>
			file.replaceAll('\\', '/')
		);
		assertEquals(found.length, 2);
		assert(found.some((file) => file.endsWith('/a.xnb')));
		assert(found.some((file) => file.endsWith('/b.xnb')));
	} finally {
		Deno.removeSync(root, { recursive: true });
	}
});

test('getXnbType: определяет ConfigReader, PngReader и XmlContentReader', () => {
	assertEquals(
		getXnbType({ readers: [{ type: 'game.content.ConfigReader' }] }),
		'json',
	);
	assertEquals(
		getXnbType({ readers: [{ type: 'game.content.PngReader' }] }),
		'png',
	);
	assertEquals(
		getXnbType({ readers: [{ type: 'game.xml.XmlContentReader' }] }),
		'xml',
	);
	assertEquals(getXnbType({ readers: [{ type: 'UnknownReader' }] }), undefined);
	assertEquals(getXnbType(null), undefined);
});

test('fileMapper: объединяет разные расширения одного ресурса', () => {
	const result = fileMapper([
		{ name: 'assets/icon.png', data: new Uint8Array([1]) },
		{ name: 'assets/icon.json', data: '{"header":{}}' },
		{ name: 'assets/icon.xml', data: '<root/>' },
	]);
	assert('assets/icon' in result);
	assert('png' in result['assets/icon']);
	assert('json' in result['assets/icon']);
	assert('xml' in result['assets/icon']);
});

test('fileMapper: YAML-заголовок отменяет автоматическую генерацию JSON', () => {
	const yaml = 'header: {}';
	const result = fileMapper([
		{ name: 'map.tbin', data: new Uint8Array([1]) },
		{ name: 'map.yaml', data: yaml },
	]);
	assertEquals(result.map.yaml, yaml);
	assertEquals('json' in result.map, false);
});

test('fileMapper: сохраняет Blob как файл и пропускает файлы без расширения', () => {
	const blob = new Blob(['image']);
	const file = new File([blob], 'image.png');
	const result = fileMapper([
		file,
		{ name: 'README', data: 'ignored' },
	]);
	assertEquals(result.image.png, file);
	assertEquals(Object.keys(result).length, 1);
});

test('makeHeader: выбирает reader и метаданные для PNG, TBIN и XML', () => {
	const png = JSON.parse(makeHeader('sprite.png'));
	assertEquals(png.header.target, 'w');
	assertEquals(png.header.formatVersion, 5);
	assertEquals(png.content.format, 0);
	assert(png.readers[0].type.includes('Texture2DReader'));

	const tbin = JSON.parse(makeHeader('world.tbin'));
	assertEquals(tbin.readers[0].type, 'xTile.Pipeline.TideReader, xTile');
	const xml = JSON.parse(makeHeader('font.xml'));
	assert(xml.readers[0].type.includes('BmFont.XmlSourceReader'));
});

test('resolveImports: загружает JSON и применяет compression none/lz4', async () => {
	const json = JSON.stringify(makeVector2Json());
	const plain = await resolveImports({ json }, { compression: 'none' });
	assertEquals(plain.header.compressed, 0);
	const compressed = await resolveImports({ json }, { compression: 'lz4' });
	assertEquals(compressed.header.compressed, 0x40);
	const defaultCompression = await resolveImports({ json });
	assertEquals(defaultCompression.header.compressed, 0);
});

test('resolveImports: принимает boolean compressed и преобразует его в число', async () => {
	const json = JSON.stringify({
		header: { target: 'w', formatVersion: 5, hidef: false, compressed: true },
		readers: [{ type: VECTOR2_READER, version: 0 }],
		content: { x: 1, y: 2 },
	});
	const result = await resolveImports({ json }, { compression: 'default' });
	assertEquals(result.header.compressed, 1);
});

test('resolveImports: отклоняет отсутствующий JSON/YAML и некорректный JSON', async () => {
	await assertThrows(() => resolveImports({}), 'There is no JSON or YAML');
	await assertThrows(() => resolveImports({ json: '{' }));
});

test('resolveImports: отклоняет структуру без content и некорректный header', async () => {
	const base = {
		header: { target: 'w', formatVersion: 5, hidef: false, compressed: 0 },
		readers: [],
	};
	await assertThrows(
		() => resolveImports({ json: JSON.stringify(base) }),
		'does not have "content"',
	);
	await assertThrows(
		() =>
			resolveImports({
				json: JSON.stringify({ ...base, content: {}, header: null }),
			}, { compression: 'lz4' }),
		'Invalid XNB header',
	);
});

test('resolveImports: импортирует XML как BmFont', async () => {
	const source = makeVector2Json({ export: 'fonts/main.xml' });
	const result = await resolveImports({
		json: JSON.stringify(source),
		xml: '<font/>',
	});
	assertEquals(result.content.export, { type: 'BmFont', data: '<font/>' });
});

test('resolveImports: импортирует CSO и TBIN как бинарные данные', async () => {
	const cso = new Uint8Array([1, 2, 3]).buffer;
	const csoResult = await resolveImports({
		json: JSON.stringify(makeVector2Json({ export: 'shaders/effect.cso' })),
		cso,
	});
	assert(csoResult.content.export);
	assertEquals(csoResult.content.export.type, 'Effect');
	assertEquals(csoResult.content.export.data, cso);

	const tbin = new Uint8Array([4, 5, 6]).buffer;
	const tbinResult = await resolveImports({
		json: JSON.stringify(makeVector2Json({ export: 'maps/world.tbin' })),
		tbin,
	});
	assert(tbinResult.content.export);
	assertEquals(tbinResult.content.export.type, 'TBin');
	assertEquals(tbinResult.content.export.data, tbin);
});

test('resolveImports: импортирует PNG и сохраняет размеры/пиксели', async () => {
	const pngData = toPNG(1, 1, new Uint8Array([10, 20, 30, 255]));
	const result = await resolveImports({
		json: JSON.stringify(makeVector2Json({ export: 'textures/pixel.png' })),
		png: pngData,
	});
	assert(result.content.export);
	assertEquals(result.content.export.type, 'Texture2D');
	assertEquals(result.content.export.width, 1);
	assertEquals(result.content.export.height, 1);
	assertEquals(result.content.export.data, new Uint8Array([10, 20, 30, 255]));
});

test('resolveImports: принимает Blob и typed array views для внешних файлов', async () => {
	const pngBytes = toPNG(1, 1, new Uint8Array([5, 10, 15, 255]));
	const pngBuffer = new ArrayBuffer(pngBytes.byteLength);
	new Uint8Array(pngBuffer).set(pngBytes);
	const pngResult = await resolveImports({
		json: JSON.stringify(makeVector2Json({ export: 'textures/blob.png' })),
		png: new Blob([pngBuffer]),
	});
	assert(pngResult.content.export);
	assertEquals(pngResult.content.export.data, new Uint8Array([5, 10, 15, 255]));

	const source = new Uint8Array([99, 1, 2, 3, 99]);
	const csoResult = await resolveImports({
		json: JSON.stringify(makeVector2Json({ export: 'shaders/view.cso' })),
		cso: source.subarray(1, 4),
	});
	assert(csoResult.content.export);
	assertEquals(csoResult.content.export.data, new Uint8Array([1, 2, 3]).buffer);
});

test('resolveImports: сообщает об отсутствующем внешнем файле', async () => {
	await assertThrows(
		() =>
			resolveImports({
				json: JSON.stringify(makeVector2Json({ export: 'missing.png' })),
			}),
		'Missing external file',
	);
});

test('resolveImports: читает YAML-структуру XnbNode', async () => {
	const yamlData = {
		xnbData: {
			target: 'w',
			compressed: false,
			hiDef: false,
			readerData: [{ type: VECTOR2_READER, version: 0 }],
			numSharedResources: 0,
		},
		content: { type: 'Vector2', data: { x: 3, y: 4 } },
	};
	const result = await resolveImports({ yaml: stringifyYaml(yamlData) });
	assertEquals(result.header.target, 'w');
	assertEquals(result.content, { x: 3, y: 4 });
});

test('exportToBlobData: экспортирует вложенный JSON и возвращает null без export', async () => {
	const result = exportToBlobData({
		nested: { export: { type: 'json', data: '{"ok":true}' } },
	});
	assert(result);
	assertEquals(result.extension, 'json');
	assertEquals(await dataToText(result.data), '{"ok":true}');
	assertEquals(exportToBlobData({ value: 1 }), null);
});

test('exportToBlobData: JSON-экспортирует весь объект по jsonContent', async () => {
	const result = exportToBlobData({ value: 5 }, { jsonContent: true });
	assert(result);
	assertEquals(result.extension, 'json');
	assertEquals(JSON.parse(await dataToText(result.data)), { value: 5 });
});

test('exportToBlobData: создаёт PNG из Texture2D export payload', () => {
	const result = exportToBlobData({
		format: 0,
		export: {
			type: 'Texture2D',
			data: new Uint8Array([255, 0, 0, 255]),
			width: 1,
			height: 1,
		},
	});
	assert(result);
	assertEquals(result.extension, 'png');
	const decoded = fromPNG(result.data as Uint8Array);
	assertEquals(decoded.width, 1);
	assertEquals(decoded.height, 1);
	assertEquals(decoded.data, new Uint8Array([255, 0, 0, 255]));
});

test('exportToBlobData: отклоняет Texture2D без размеров и некорректные пиксели', async () => {
	await assertThrows(
		() =>
			exportToBlobData({ export: { type: 'Texture2D', data: [1, 2, 3, 4] } }),
		'missing numeric width or height',
	);
	await assertThrows(
		() =>
			exportToBlobData({
				export: { type: 'Texture2D', data: 'bad', width: 1, height: 1 },
			}),
		'Invalid pixel data',
	);
});

test('xnbDataToBlobData: экспортирует metadata JSON вместе с внешним ресурсом', async () => {
	const data = new XnbData(
		{ target: 'w', formatVersion: 5, hidef: false, compressed: 0 },
		[],
		{ export: { type: 'Effect', data: new Uint8Array([1, 2]) } },
	);
	const result = xnbDataToBlobData(data);
	assertEquals(result.length, 2);
	assertEquals(result[0].extension, 'json');
	assertEquals(result[1].extension, 'cso');
	const metadata = JSON.parse(await dataToText(result[0].data));
	assertEquals(metadata.content.export, 'Effect.cso');
});

test('xnbDataToBlobData: поддерживает YAML и переименование внешнего файла', async () => {
	const data = new XnbData(
		{ target: 'w', formatVersion: 5, hidef: false, compressed: 0 },
		[],
		{ export: { type: 'Effect', data: new Uint8Array([1, 2]) } },
	);
	const result = xnbDataToBlobData(data, { yaml: true, fileName: 'custom' });
	assertEquals(result.length, 2);
	assertEquals(result[0].extension, 'yaml');
	assertEquals(result[1].extension, 'cso');
	assert((await dataToText(result[0].data)).includes('custom.cso'));
});

test('xnbDataToBlobData: json=true возвращает только содержимое', async () => {
	const data = new XnbData(
		{ target: 'w', formatVersion: 5, hidef: false, compressed: 0 },
		[],
		{ export: { type: 'json', data: '{"value":1}' } },
	);
	const result = xnbDataToBlobData(data, { json: true, yaml: true });
	assertEquals(result.length, 1);
	assertEquals(result[0].extension, 'json');
	assertEquals(await dataToText(result[0].data), '{"value":1}');
});

test('packJsonToBinary и bufferToXnb: сохраняют Vector2', () => {
	const buffer = makeVector2Buffer();
	const result = bufferToXnb(buffer);
	assert(result instanceof XnbData);
	assertEquals(result.content, { x: 1.25, y: -2.5 });
});

test('XnbConverter: упаковывает и распаковывает XNB с LZ4', () => {
	const json = makeVector2Json();
	json.header.compressed = 0x40;
	const buffer = packJsonToBinary(json);
	const bytes = new Uint8Array(buffer);
	assert((bytes[5] & 0x40) !== 0, 'ожидался флаг LZ4 в заголовке XNB');
	const result = bufferToXnb(buffer);
	assertEquals(result.content, { x: 1.25, y: -2.5 });
	assertEquals(result.compressed, true);
});

test('XnbConverter.loadAsync: асинхронно читает бинарный XNB', async () => {
	const buffer = makeVector2Buffer();
	const result = await new XnbConverter().loadAsync(buffer);
	assert(result instanceof XnbData);
	assertEquals(result.content, { x: 1.25, y: -2.5 });
});

test('pack: возвращает собранный XNB как Blob', async () => {
	const result = await pack([{
		name: 'vector.json',
		data: JSON.stringify(makeVector2Json()),
	}]);
	assertEquals(result.length, 1);
	assertEquals(result[0].name, 'vector');
	assert(result[0].data instanceof Blob);
	const buffer = await result[0].data.arrayBuffer();
	assertEquals(bufferToXnb(buffer).content, { x: 1.25, y: -2.5 });
});

test('pack: verbose возвращает rejected result вместо потери ошибки', async () => {
	const result = await pack([{ name: 'broken.json', data: '{' }], {
		verbose: true,
	});
	assertEquals(result.length, 1);
	assertEquals(result[0].status, 'rejected');
});

test('pack: пустой вход возвращает пустой массив, а ошибки без verbose пропускаются', async () => {
	assertEquals(await pack([]), []);
	assertEquals(await pack([{ name: 'broken.json', data: '{' }]), []);
});

test('unpackFileDataSync и unpackFileData: возвращают данные и timing', async () => {
	const buffer = makeVector2Buffer();
	const sync = unpackFileDataSync(new Uint8Array(buffer));
	assert(sync);
	assertEquals(sync.type, 'json');
	assert(sync.rawContent.length > 0);
	assert(sync.timings.total >= 0);

	const asyncResult = await unpackFileData(new Uint8Array(buffer));
	assert(asyncResult);
	assertEquals(asyncResult.type, 'json');
	assert(asyncResult.rawContent.length > 0);
});

test('unpackFileDataSync и unpackFileData: не фильтруют неизвестный reader type и отклоняют неверную сигнатуру', async () => {
	const buffer = makeVector2Buffer();
	assert(unpackFileDataSync(new Uint8Array(buffer), { types: ['png'] }));
	assert(await unpackFileData(new Uint8Array(buffer), { types: ['png'] }));
	await assertThrows(
		() => unpackFileDataSync(new Uint8Array([1, 2, 3, 4])),
		'Неверная сигнатура',
	);
	await assertThrows(
		() => unpackFileData(new Uint8Array([1, 2, 3, 4])),
		'Неверная сигнатура',
	);
});

test('unpackToXnbData: корректно обрабатывает Uint8Array с byteOffset', async () => {
	const xnb = new Uint8Array(makeVector2Buffer());
	const padded = new Uint8Array(xnb.length + 8);
	padded.set(xnb, 4);
	const view = padded.subarray(4, 4 + xnb.length);
	const result = await unpackToXnbData(view);
	assert(!(result instanceof Error));
	assertEquals(result.content, { x: 1.25, y: -2.5 });
});

test('unpackToXnbData и unpackToContent: поддерживают Uint8Array', async () => {
	const buffer = makeVector2Buffer();
	const xnbData = await unpackToXnbData(new Uint8Array(buffer));
	assert(!(xnbData instanceof Error));
	assertEquals(xnbData.content, { x: 1.25, y: -2.5 });

	const content = await unpackToContent(new Uint8Array(buffer));
	assertEquals(content.type, 'json');
	const contentText = content.content instanceof Blob
		? await content.content.text()
		: content.content;
	assertEquals(contentText, JSON.stringify({ x: 1.25, y: -2.5 }, null, '\t'));
	assertEquals(bufferToContent(buffer).type, 'json');
});

test('unpackFileToBlobData: создаёт JSON metadata и YAML metadata', async () => {
	const buffer = new Uint8Array(makeVector2Buffer());
	const jsonFiles = await unpackFileToBlobData(buffer);
	assertEquals(jsonFiles.length, 1);
	assertEquals(jsonFiles[0].extension, 'json');
	assertEquals(JSON.parse(await dataToText(jsonFiles[0].data)).content, {
		x: 1.25,
		y: -2.5,
	});

	const yamlFiles = await unpackFileToBlobData(buffer, { yaml: true });
	assertEquals(yamlFiles.length, 1);
	assertEquals(yamlFiles[0].extension, 'yaml');
	assert((await dataToText(yamlFiles[0].data)).includes('Vector2'));
});

test('unpackFileSync: читает переданные rawData без обращения к диску', () => {
	const buffer = makeTextureXnbBuffer();
	const result = unpackFileSync(
		'virtual/sample.xnb',
		{
			_rawData: new Uint8Array(buffer),
			outputMode: 'memory',
		} as Parameters<typeof unpackFileSync>[1],
	);
	assert(result);
	assertEquals(result.type, 'png');
	assert(result.path.endsWith('sample.png'));
});

test('unpackFile: асинхронно читает переданные rawData', async () => {
	const buffer = makeVector2Buffer();
	const result = await unpackFile(
		'virtual/sample.xnb',
		{
			_rawData: new Uint8Array(buffer),
			outputMode: 'memory',
		} as Parameters<typeof unpackFile>[1],
	);
	assert(result);
	assertEquals(result.type, 'json');
	assert(result.timings.total >= 0);
});

test('unpackFile и unpackFileSync: записывают результат в output directory', async () => {
	const root = Deno.makeTempDirSync();
	try {
		const buffer = new Uint8Array(makeVector2Buffer());
		const output = `${root}/out`;
		const asyncResult = await unpackFile(
			'virtual/async.xnb',
			{
				_rawData: buffer,
				output,
				outputMode: 'disk',
				filename: 'async-output',
			} as Parameters<typeof unpackFile>[1],
		);
		assert(asyncResult);
		assert(Deno.statSync(`${output}/async-output.json`).isFile);

		const syncResult = unpackFileSync(
			'virtual/sync.xnb',
			{
				_rawData: new Uint8Array(makeTextureXnbBuffer()),
				output,
				outputMode: 'disk',
				filename: 'sync-output',
			} as Parameters<typeof unpackFileSync>[1],
		);
		assert(syncResult);
		assert(Deno.statSync(`${output}/sync-output.png`).isFile);
		const png = fromPNG(await Deno.readFile(`${output}/sync-output.png`));
		assertEquals(png.width, 1);
		assertEquals(png.height, 1);
	} finally {
		Deno.removeSync(root, { recursive: true });
	}
});

test('unpackFileSync: возвращает undefined для неизвестного/нечитаемого файла', () => {
	assertEquals(unpackFileSync('missing-file.xnb'), undefined);
});

test('unpackDir: worker распаковывает XNB и сообщает прогресс', async () => {
	const root = Deno.makeTempDirSync();
	try {
		Deno.mkdirSync(`${root}/nested`, { recursive: true });
		Deno.writeFileSync(`${root}/one.xnb`, new Uint8Array(makeVector2Buffer()));
		Deno.writeFileSync(
			`${root}/nested/two.xnb`,
			new Uint8Array(makeVector2Buffer()),
		);
		const progress: Array<[number, number]> = [];
		const results = await unpackDir(root, {
			outputMode: 'memory',
			pool: 1,
			include: ['one.xnb'],
			onProgress(_result, _filePath, processed, total) {
				progress.push([processed, total]);
			},
		});
		assertEquals(results.length, 1);
		assertEquals(results[0].type, 'json');
		assert(results[0].path.endsWith('one.json'));
		assertEquals(progress, [[1, 2], [2, 2]]);
	} finally {
		Deno.removeSync(root, { recursive: true });
	}
});

test('unpackDirSync: распаковывает XNB из временной папки и применяет include/exclude', () => {
	const root = Deno.makeTempDirSync();
	try {
		Deno.mkdirSync(`${root}/nested`, { recursive: true });
		Deno.writeFileSync(
			`${root}/one.xnb`,
			new Uint8Array(makeTextureXnbBuffer()),
		);
		Deno.writeFileSync(
			`${root}/nested/two.xnb`,
			new Uint8Array(makeTextureXnbBuffer()),
		);
		Deno.writeTextFileSync(`${root}/ignored.txt`, 'not xnb');
		const all = unpackDirSync(root, { outputMode: 'memory' });
		assertEquals(all.length, 2);
		const included = unpackDirSync(root, {
			outputMode: 'memory',
			include: ['one.xnb'],
		});
		assertEquals(included.length, 1);
		assert(included[0].path.endsWith('one.png'));
	} finally {
		Deno.removeSync(root, { recursive: true });
	}
});

test('unpackDirSync: применяет exclude, вызывает onProgress и учитывает AbortSignal', () => {
	const root = Deno.makeTempDirSync();
	try {
		Deno.mkdirSync(`${root}/nested`, { recursive: true });
		Deno.writeFileSync(
			`${root}/one.xnb`,
			new Uint8Array(makeTextureXnbBuffer()),
		);
		Deno.writeFileSync(
			`${root}/nested/two.xnb`,
			new Uint8Array(makeTextureXnbBuffer()),
		);
		const progress: Array<[number, number]> = [];
		const excluded = unpackDirSync(root, {
			outputMode: 'memory',
			exclude: ['nested/**'],
			onProgress(_result, _filePath, processed, total) {
				progress.push([processed, total]);
			},
		});
		assertEquals(excluded.length, 1);
		assertEquals(progress, [[1, 2], [2, 2]]);

		const controller = new AbortController();
		controller.abort();
		assertEquals(unpackDirSync(root, { signal: controller.signal }), []);
	} finally {
		Deno.removeSync(root, { recursive: true });
	}
});

test('unpackDir: возвращает пустой массив для пустой директории', async () => {
	const root = Deno.makeTempDirSync();
	try {
		assertEquals(await unpackDir(root, { outputMode: 'memory' }), []);
	} finally {
		Deno.removeSync(root, { recursive: true });
	}
});

test('unpackDirSync: сообщает об отсутствующей директории', async () => {
	const root = Deno.makeTempDirSync();
	Deno.removeSync(root, { recursive: true });
	await assertThrows(() => unpackDirSync(root), 'Папка не существует');
});

test('bufferToXnb: отклоняет неизвестный reader type', async () => {
	const buffer = new Uint8Array(makeTextureXnbBuffer());
	const typeLengthOffset = 11;
	const typeOffset = typeLengthOffset + 1;
	const typeLength = buffer[typeLengthOffset];
	buffer.set(new TextEncoder().encode('Z'.repeat(typeLength)), typeOffset);
	await assertThrows(() => bufferToXnb(buffer.buffer), 'Unknown reader type');
});
