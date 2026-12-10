import {
	BufferReader,
	BufferWriter,
	PluginRegistry,
	ReaderResolver,
} from '../packages/xnb/src/mod.ts';
import type { ReaderDefinitionBase } from '../packages/xnb/src/mod.ts';
import {
	ArrayReader,
	BmFontReader,
	BooleanReader,
	CharReader,
	DictionaryReader,
	DoubleReader,
	EffectReader,
	EnumReader,
	Int32Reader,
	LightweightTexture2DReader,
	ListReader,
	NullableReader,
	PointReader,
	RectangleReader,
	ReflectiveReader,
	SingleReader,
	SpriteFontReader,
	StringReader,
	TBinReader,
	Texture2DReader,
	UInt32Reader,
	Vector2Reader,
	Vector3Reader,
	Vector4Reader,
	VideoReader,
} from '../packages/xnb-plugins/std/src/readers.ts';
import * as dxt from '../packages/xnb-plugins/std/src/libs/dxt.ts';
import {
	assert,
	assertAlmostEquals,
	assertEquals,
	assertThrows,
	test,
} from './harness.ts';

function createResolver<T>(
	definition: ReaderDefinitionBase<T>,
	fullType = definition.fullTypes?.[0] ?? definition.type,
): ReaderResolver {
	return new ReaderResolver([{ fullType, definition }], new PluginRegistry());
}

function makeTextureBuffer(
	format: number,
	width: number,
	height: number,
	pixels: Uint8Array,
): BufferReader {
	const buffer = new ArrayBuffer(20 + pixels.length);
	const view = new DataView(buffer);
	view.setInt32(0, format, true);
	view.setUint32(4, width, true);
	view.setUint32(8, height, true);
	view.setUint32(12, 1, true);
	view.setUint32(16, pixels.length, true);
	new Uint8Array(buffer, 20).set(pixels);
	return new BufferReader(buffer);
}

function writeStringValue(writer: BufferWriter, value: string): void {
	const bytes = new TextEncoder().encode(value);
	writer.write7BitNumber(bytes.length);
	writer.writeString(value);
}

test('Int32Reader: читает и записывает знаковое 32-битное число', () => {
	const writer = new BufferWriter();
	Int32Reader.write(writer, -123456);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(Int32Reader.read(reader), -123456);
});

test('UInt32Reader: читает и записывает беззнаковое 32-битное число', () => {
	const writer = new BufferWriter();
	UInt32Reader.write(writer, 0xfedcba98);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(UInt32Reader.read(reader), 0xfedcba98);
});

test('BooleanReader: round-trip true и false через ReaderResolver', () => {
	const resolver = createResolver(BooleanReader);
	for (const value of [true, false]) {
		const writer = new BufferWriter();
		BooleanReader.write(writer, value, resolver);
		const reader = new BufferReader(
			writer.buffer.slice(0, writer.bytePosition),
		);
		assertEquals(resolver.readSync<boolean>(reader), value);
	}
});

test('StringReader: round-trip Unicode через ReaderResolver', () => {
	const resolver = createResolver(StringReader);
	const writer = new BufferWriter();
	StringReader.write(writer, 'Привет 🌍', resolver);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(resolver.readSync<string>(reader), 'Привет 🌍');
});

test('CharReader: читает ASCII и многобайтовые UTF-8 символы', () => {
	for (const value of ['A', 'я', '🌍']) {
		const writer = new BufferWriter();
		writeStringValue(writer, value);
		const reader = new BufferReader(
			writer.buffer.slice(1, writer.bytePosition),
		);
		assertEquals(CharReader.read(reader), value);
	}
});

test('SingleReader и DoubleReader: round-trip чисел с плавающей точкой', () => {
	const singleResolver = createResolver(SingleReader);
	const singleWriter = new BufferWriter();
	SingleReader.write(singleWriter, 1.25, singleResolver);
	const singleReader = new BufferReader(
		singleWriter.buffer.slice(0, singleWriter.bytePosition),
	);
	assertAlmostEquals(singleResolver.readSync<number>(singleReader), 1.25);

	const doubleResolver = createResolver(DoubleReader);
	const doubleWriter = new BufferWriter();
	DoubleReader.write(doubleWriter, Math.PI, doubleResolver);
	const doubleReader = new BufferReader(
		doubleWriter.buffer.slice(0, doubleWriter.bytePosition),
	);
	assertAlmostEquals(doubleResolver.readSync<number>(doubleReader), Math.PI);
});

test('EnumReader: хранит числовое значение перечисления', () => {
	const writer = new BufferWriter();
	EnumReader.write(writer, 7);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(EnumReader.read(reader), 7);
});

test('Vector2Reader, Vector3Reader и Vector4Reader: читают координаты', () => {
	const vector2Writer = new BufferWriter();
	vector2Writer.writeSingle(1.5);
	vector2Writer.writeSingle(-2.5);
	assertEquals(
		Vector2Reader.read(new BufferReader(vector2Writer.buffer)),
		{ x: 1.5, y: -2.5 },
	);

	const vector3Writer = new BufferWriter();
	vector3Writer.writeSingle(1);
	vector3Writer.writeSingle(2);
	vector3Writer.writeSingle(3);
	assertEquals(
		Vector3Reader.read(new BufferReader(vector3Writer.buffer)),
		{ x: 1, y: 2, z: 3 },
	);

	const vector4Writer = new BufferWriter();
	vector4Writer.writeSingle(1);
	vector4Writer.writeSingle(2);
	vector4Writer.writeSingle(3);
	vector4Writer.writeSingle(4);
	assertEquals(
		Vector4Reader.read(new BufferReader(vector4Writer.buffer)),
		{ x: 1, y: 2, z: 3, w: 4 },
	);
});

test('PointReader и RectangleReader: читают целочисленную геометрию', () => {
	const pointWriter = new BufferWriter();
	pointWriter.writeInt32(-1);
	pointWriter.writeInt32(9);
	assertEquals(
		PointReader.read(new BufferReader(pointWriter.buffer)),
		{ x: -1, y: 9 },
	);

	const rectangleWriter = new BufferWriter();
	for (const value of [1, 2, 30, 40]) rectangleWriter.writeInt32(value);
	assertEquals(
		RectangleReader.read(new BufferReader(rectangleWriter.buffer)),
		{ x: 1, y: 2, width: 30, height: 40 },
	);
});

test('ArrayReader: round-trip массива Int32 и сохраняет generic type list', () => {
	const definition = ArrayReader(Int32Reader);
	assertEquals(definition.type, 'Array<Int32>');
	assertEquals(definition.parseTypeList(), ['Array<Int32>:1', 'Int32']);
	const resolver = createResolver(definition, definition.type);
	const writer = new BufferWriter();
	definition.write(writer, [10, -20, 30], resolver);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(resolver.readSync<number[]>(reader), [10, -20, 30]);
});

test('ListReader: round-trip списка Int32 и сохраняет generic type list', () => {
	const definition = ListReader(Int32Reader);
	assertEquals(definition.type, 'List<Int32>');
	assertEquals(definition.parseTypeList(), ['List<Int32>:1', 'Int32']);
	const resolver = createResolver(definition, definition.type);
	const writer = new BufferWriter();
	definition.write(writer, [3, 5, 8], resolver);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(resolver.readSync<number[]>(reader), [3, 5, 8]);
});

test('DictionaryReader: round-trip словаря Int32 → Int32', () => {
	const definition = DictionaryReader(Int32Reader, Int32Reader);
	assertEquals(definition.type, 'Dictionary<Int32,Int32>');
	const resolver = createResolver(definition, definition.type);
	const writer = new BufferWriter();
	definition.write(writer, { 10: 100, 20: 200 }, resolver);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(resolver.readSync<Record<string, number>>(reader), {
		10: 100,
		20: 200,
	});
});

test('NullableReader: round-trip null и существующего значения', () => {
	const definition = NullableReader(Int32Reader);
	assertEquals(definition.type, 'Nullable<Int32>');
	assertEquals(definition.parseTypeList(), ['Nullable<Int32>:1', 'Int32']);

	const resolver = createResolver(definition, definition.type);
	for (const value of [null, 42]) {
		const writer = new BufferWriter();
		definition.write(writer, value, resolver);
		const reader = new BufferReader(
			writer.buffer.slice(0, writer.bytePosition),
		);
		assertEquals(definition.read(reader, resolver), value);
	}
});

test('ReflectiveReader: сохраняет тип результата внутреннего ридера', () => {
	const definition = ReflectiveReader(Int32Reader);
	assertEquals(definition.type, 'Int32');
	const resolver = createResolver(definition, definition.type);
	const writer = new BufferWriter();
	definition.write(writer, 123, resolver);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(definition.read(reader, resolver), 123);
});

test('Texture2DReader: нормализует полностью прозрачные пиксели', () => {
	const reader = makeTextureBuffer(0, 1, 1, new Uint8Array([128, 64, 200, 0]));
	const result = Texture2DReader.read(reader);
	assertEquals(result.export.data, new Uint8Array([0, 0, 0, 0]));
});

test('Texture2DReader: преобразует premultiplied alpha в straight alpha', () => {
	const reader = makeTextureBuffer(
		0,
		1,
		1,
		new Uint8Array([128, 128, 128, 128]),
	);
	const result = Texture2DReader.read(reader);
	assertEquals(result.export.data, new Uint8Array([255, 255, 255, 128]));
});

test('Texture2DReader: не меняет непрозрачный пиксель', () => {
	const pixels = new Uint8Array([10, 20, 30, 255]);
	const result = Texture2DReader.read(makeTextureBuffer(0, 1, 1, pixels));
	assertEquals(result.export.data, pixels);
});

test('Texture2DReader: конвертирует формат BGRA5551', () => {
	const source = new Uint8Array([0xff, 0x83]);
	const result = Texture2DReader.read(makeTextureBuffer(2, 1, 1, source));
	assertEquals(result.export.data.length, 4);
	assertEquals(result.export.width, 1);
	assertEquals(result.export.height, 1);
});

test('Texture2DReader: декодирует форматы DXT1, DXT3 и DXT5', () => {
	const pixels = new Uint8Array(4 * 4 * 4);
	for (let offset = 0; offset < pixels.length; offset += 4) {
		pixels.set([180, 90, 45, 255], offset);
	}
	for (
		const [format, compression] of [
			[4, dxt.flags.DXT1],
			[5, dxt.flags.DXT3],
			[6, dxt.flags.DXT5],
		] as const
	) {
		const compressed = dxt.compress(pixels, 4, 4, compression);
		const result = Texture2DReader.read(
			makeTextureBuffer(format, 4, 4, compressed),
		);
		assertEquals(result.export.data.length, 4 * 4 * 4);
		assertEquals(result.export.width, 4);
		assertEquals(result.export.height, 4);
		assertAlmostEquals(result.export.data[0], 180, 20);
		assertAlmostEquals(result.export.data[1], 90, 20);
		assertAlmostEquals(result.export.data[2], 45, 20);
	}
});

test('DXT library: compress/decompress поддерживают ArrayBuffer и разные флаги', () => {
	const pixels = new Uint8Array(4 * 4 * 4);
	for (let offset = 0; offset < pixels.length; offset += 4) {
		pixels.set([30, 120, 210, 255], offset);
	}
	for (const format of [dxt.flags.DXT1, dxt.flags.DXT5]) {
		const compressed = dxt.compress(pixels.buffer, 4, 4, format);
		const decoded = dxt.decompress(compressed, 4, 4, format);
		assertEquals(decoded.length, pixels.length);
		assertAlmostEquals(decoded[0], 30, 25);
		assertAlmostEquals(decoded[1], 120, 25);
		assertAlmostEquals(decoded[2], 210, 25);
	}
});

test('Texture2DReader: восстанавливает фактический размер из iOS packed dimensions', () => {
	const packedWidth = (32 << 16) | 1;
	const packedHeight = (16 << 16) | 1;
	const result = Texture2DReader.read(
		makeTextureBuffer(
			0,
			packedWidth,
			packedHeight,
			new Uint8Array([1, 2, 3, 255]),
		),
	);
	assertEquals(result.export.width, 1);
	assertEquals(result.export.height, 1);
	assertEquals(result.additional, { usedWidth: 32, usedHeight: 16 });
});

test('Texture2DReader: сообщает о неподдерживаемом формате', async () => {
	await assertThrows(
		() =>
			Texture2DReader.read(
				makeTextureBuffer(99, 1, 1, new Uint8Array([1, 2, 3, 4])),
			),
		'Non-implemented Texture2D format',
	);
});

test('Texture2DReader: сохраняет оригинальные пиксели при записи', () => {
	const content = {
		format: 0,
		export: {
			type: 'Texture2D',
			data: new Uint8Array([200, 100, 50, 128]),
			width: 1,
			height: 1,
		},
	};
	const original = new Uint8Array(content.export.data);
	const resolver = createResolver(Texture2DReader);
	const writer = new BufferWriter();
	Texture2DReader.write(writer, content, resolver);
	assertEquals(content.export.data, original);
	const buffer = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	const decoded = resolver.readSync<typeof content>(buffer);
	assertEquals(decoded.export.width, 1);
	assertEquals(decoded.export.height, 1);
});

test('LightweightTexture2DReader: читает и записывает несжатую текстуру', () => {
	const pixels = new Uint8Array([20, 40, 60, 255]);
	const source = makeTextureBuffer(0, 1, 1, pixels);
	const result = LightweightTexture2DReader.read(source);
	assertEquals(result.export.data, pixels);
	const resolver = createResolver(LightweightTexture2DReader);
	const writer = new BufferWriter();
	LightweightTexture2DReader.write(writer, result, resolver);
	assert(writer.bytePosition > 20);
});

test('LightweightTexture2DReader: отклоняет сжатый формат', async () => {
	await assertThrows(
		() =>
			LightweightTexture2DReader.read(
				makeTextureBuffer(4, 1, 1, new Uint8Array([1, 2, 3, 4])),
			),
		'Compressed texture format is not supported',
	);
});

test('SpriteFontReader: читает текстуру и пустые коллекции шрифта', () => {
	const writer = new BufferWriter();
	writer.writeInt32(0); // Texture2D format
	writer.writeUInt32(1);
	writer.writeUInt32(1);
	writer.writeUInt32(1);
	writer.writeUInt32(4);
	writer.write(new Uint8Array([10, 20, 30, 255]));
	writer.writeUInt32(0); // glyphBounds
	writer.writeUInt32(0); // cropping
	writer.writeUInt32(0); // characterMap
	writer.writeInt32(12);
	writer.writeSingle(1.5);
	writer.writeUInt32(0); // kerning
	writer.writeByte(0); // defaultCharacter = null

	const resolver = new ReaderResolver([], new PluginRegistry());
	const result = SpriteFontReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		resolver,
	);
	assertEquals(result.texture.export.data, new Uint8Array([10, 20, 30, 255]));
	assertEquals(result.glyphBounds, []);
	assertEquals(result.cropping, []);
	assertEquals(result.characterMap, []);
	assertEquals(result.verticalLineSpacing, 12);
	assertEquals(result.horizontalSpacing, 1.5);
	assertEquals(result.kerning, []);
	assertEquals(result.defaultCharacter, null);
});

test('EffectReader: извлекает бинарный bytecode', () => {
	const writer = new BufferWriter();
	writer.writeUInt32(3);
	writer.write(new Uint8Array([7, 8, 9]));
	const resolver = new PluginRegistry();
	const result = EffectReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		{
			getReader: (name: string) => {
				if (name === 'UInt32') return resolver.resolveSimple('UInt32')!;
				throw new Error(`Unexpected reader: ${name}`);
			},
		} as never,
	);
	assertEquals(result.export.type, 'Effect');
	const bytecode = result.export.data instanceof Uint8Array
		? result.export.data
		: new Uint8Array(result.export.data);
	assertEquals(bytecode, new Uint8Array([7, 8, 9]));
});

test('TBinReader: извлекает и записывает бинарный ресурс', () => {
	const writer = new BufferWriter();
	writer.writeInt32(3);
	writer.write(new Uint8Array([1, 4, 9]));
	const result = TBinReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
	);
	assertEquals(result.export.type, 'TBin');
	assertEquals(result.export.data, new Uint8Array([1, 4, 9]));
});

test('BmFontReader: извлекает XML как текстовый ресурс', () => {
	const writer = new BufferWriter();
	writeStringValue(writer, '<font/>');
	const registry = new PluginRegistry();
	const resolver = new ReaderResolver([], registry);
	const result = BmFontReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		resolver,
	);
	assertEquals(result.export, { type: 'BmFont', data: '<font/>' });
});

test('VideoReader: читает все поля метаданных видео', () => {
	const writer = new BufferWriter();
	writer.write7BitNumber(1);
	writeStringValue(writer, 'movie.mp4');
	writer.write7BitNumber(1);
	writer.writeInt32(120);
	writer.write7BitNumber(1);
	writer.writeInt32(1920);
	writer.write7BitNumber(1);
	writer.writeInt32(1080);
	writer.write7BitNumber(1);
	writer.writeSingle(30);
	writer.write7BitNumber(1);
	writer.writeInt32(2);
	const result = VideoReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
	);
	const metadata = JSON.parse(result.export.data);
	assertEquals(metadata, {
		fileName: 'movie.mp4',
		duration: 120,
		width: 1920,
		height: 1080,
		framesPerSecond: 30,
		videoSoundtrackType: 2,
	});
});
