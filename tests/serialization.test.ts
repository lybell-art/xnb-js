import {
	fromXnbNodeData,
	toXnbNodeData,
} from '../packages/xnb-utils/src/xnbNodeConverter.ts';
import {
	parseYaml,
	stringifyYaml,
} from '../packages/xnb/src/libs/jsonToYaml.ts';
import { fromPNG, toPNG } from '../packages/xnb/src/libs/png.ts';
import {
	convertFrom5551,
	convertTo5551,
} from '../packages/xnb-plugins/std/src/libs/bgra5551.ts';
import { assert, assertEquals, assertThrows, test } from './harness.ts';

const VECTOR2_READER = 'Microsoft.Xna.Framework.Content.Vector2Reader';
const TEXTURE_READER = 'Microsoft.Xna.Framework.Content.Texture2DReader';

test('stringifyYaml и parseYaml: сохраняют вложенные объекты, массивы и примитивы', () => {
	const source = {
		name: 'test resource',
		enabled: true,
		count: 3,
		values: [1, 2, 3],
		config: { title: 'Привет', nullable: null },
		emptyObject: {},
		emptyArray: [],
	};
	const yaml = stringifyYaml(source);
	const parsed = parseYaml(yaml);
	assertEquals(parsed, source);
});

test('stringifyYaml и parseYaml: сохраняют типизированные теги #!type', () => {
	const source = {
		width: { type: 'Int32', data: 1280 },
		name: { type: 'String', data: 'Main Menu' },
		items: [
			{ type: 'Boolean', data: true },
			{ type: 'Boolean', data: false },
		],
	};
	assertEquals(parseYaml(stringifyYaml(source)), source);
});

test('stringifyYaml: принимает числовой и строковый размер отступа', () => {
	const source = { root: { child: 1 } };
	assert(stringifyYaml(source, 2).includes('  child: 1'));
	assert(stringifyYaml(source, '--').includes('--child: 1'));
});

test('stringifyYaml: ограничивает отступ десятью символами', () => {
	const formatted = stringifyYaml({ root: { child: 1 } }, 'abcdefghijklmnop');
	assert(formatted.includes('abcdefghijchild: 1'));
});

test('parseYaml: пропускает пустые строки и обрабатывает кавычки в ключах', () => {
	const source = '"key: with colon": "value"\n\nnumber: 5\n';
	assertEquals(parseYaml(source), { 'key: with colon': 'value', number: 5 });
});

test('parseYaml: отклоняет невалидное JSON-значение внутри YAML', async () => {
	await assertThrows(() => parseYaml('value: not-json'));
});

test('toXnbNodeData/fromXnbNodeData: выполняют round-trip Vector2', () => {
	const source = {
		header: { target: 'w', formatVersion: 5, compressed: 0, hidef: true },
		readers: [{ type: VECTOR2_READER, version: 0 }],
		content: { x: 10, y: 20 },
	};
	const yamlData = toXnbNodeData(source);
	assertEquals(yamlData.xnbData.target, 'w');
	assertEquals(yamlData.xnbData.compressed, false);
	assertEquals(yamlData.xnbData.hiDef, true);
	const restored = fromXnbNodeData(yamlData);
	assertEquals(restored.header.target, 'w');
	assertEquals(restored.header.formatVersion, 5);
	assertEquals(restored.header.compressed, 0);
	assertEquals(restored.header.hidef, true);
	assertEquals(restored.content, source.content);
});

test('toXnbNodeData/fromXnbNodeData: отображают сжатие Android как LZ4', () => {
	const source = {
		header: { target: 'a', formatVersion: 5, compressed: 0x40, hidef: false },
		readers: [{ type: VECTOR2_READER, version: 0 }],
		content: { x: 1, y: 2 },
	};
	const restored = fromXnbNodeData(toXnbNodeData(source));
	assertEquals(restored.header.compressed, 0x40);
});

test('toXnbNodeData/fromXnbNodeData: извлекают ресурс Texture2D', () => {
	const source = {
		header: { target: 'w', formatVersion: 5, compressed: 0, hidef: false },
		readers: [{ type: TEXTURE_READER, version: 0 }],
		content: {
			format: 0,
			export: {
				type: 'Texture2D',
				data: new Uint8Array([255, 0, 0, 255]),
				width: 1,
				height: 1,
			},
		},
	};
	const yamlData = toXnbNodeData(source);
	assertEquals(yamlData.extractedImages, [{ path: '' }]);
	assertEquals(yamlData.content, { type: 'Texture2D', data: { format: 0 } });
	const restored = fromXnbNodeData(yamlData);
	assertEquals(
		(restored.content as Record<string, unknown>).export,
		'Texture2D.png',
	);
});

test('toXnbNodeData/fromXnbNodeData: извлекают TBin в список extractedMaps', () => {
	const source = {
		header: { target: 'w', formatVersion: 5, compressed: 0, hidef: false },
		readers: [{ type: 'xTile.Pipeline.TideReader', version: 0 }],
		content: { export: { type: 'TBin', data: new Uint8Array([1, 2]) } },
	};
	const yamlData = toXnbNodeData(source);
	assertEquals(yamlData.extractedMaps, [{ path: '' }]);
	const restored = fromXnbNodeData(yamlData);
	assertEquals(
		(restored.content as Record<string, unknown>).export,
		'TBin.tbin',
	);
});

test('toPNG/fromPNG: сохраняют RGBA-пиксель', () => {
	const pixels = new Uint8Array([255, 20, 10, 128]);
	const encoded = toPNG(1, 1, pixels);
	assertEquals(Array.from(encoded.subarray(0, 8)), [
		137,
		80,
		78,
		71,
		13,
		10,
		26,
		10,
	]);
	const decoded = fromPNG(encoded);
	assertEquals(decoded.width, 1);
	assertEquals(decoded.height, 1);
	assertEquals(decoded.data, pixels);
});

test('toPNG/fromPNG: поддерживают grayscale и RGB каналы', () => {
	const grayscale = fromPNG(toPNG(1, 1, new Uint8Array([90])));
	assertEquals(grayscale.data, new Uint8Array([90, 90, 90, 255]));

	const rgb = fromPNG(toPNG(1, 1, new Uint8Array([10, 20, 30])));
	assertEquals(rgb.data, new Uint8Array([10, 20, 30, 255]));
});

test('toPNG/fromPNG: поддерживают 16-битный канал', () => {
	const pixels = new Uint16Array([0x1234, 0x2345, 0x3456, 0xffff]);
	const decoded = fromPNG(toPNG(1, 1, pixels));
	assertEquals(decoded.width, 1);
	assertEquals(decoded.height, 1);
	assertEquals(decoded.data.length, 4);
});

test('toPNG: отклоняет несовместимую длину пиксельных данных', async () => {
	await assertThrows(() => toPNG(2, 2, new Uint8Array([1, 2, 3])));
});

test('fromPNG: отклоняет неверную сигнатуру', async () => {
	await assertThrows(() => fromPNG(new Uint8Array([1, 2, 3, 4])));
});

test('BGRA5551: конвертирует RGBA в 16-битный формат и обратно', () => {
	const source = new Uint8Array([
		255,
		0,
		0,
		255,
		0,
		255,
		0,
		255,
		0,
		0,
		255,
		0,
	]);
	const encoded = convertTo5551(source);
	assertEquals(encoded.length, 6);
	const decoded = convertFrom5551(encoded);
	assertEquals(decoded.length, source.length);
	assertEquals(Array.from(decoded.subarray(0, 4)), [255, 0, 0, 255]);
	assertEquals(Array.from(decoded.subarray(4, 8)), [0, 255, 0, 255]);
	assertEquals(Array.from(decoded.subarray(8, 12)), [0, 0, 255, 0]);
});
