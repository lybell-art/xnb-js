import {
	addEnums,
	addReaders,
	addSchemes,
	BufferReader,
	BufferWriter,
	getGlobalRegistry,
	parseGenericTypeString,
	PluginRegistry,
	type ReaderDefinitionBase,
	ReaderResolver,
	registerPlugins,
	registerPluginsSync,
	setGlobalRegistry,
	XnbContent,
	XnbData,
} from '../packages/xnb/src/mod.ts';
import {
	assert,
	assertAlmostEquals,
	assertEquals,
	assertThrows,
	test,
} from './harness.ts';

function readerEntry<T>(
	fullType: string,
	definition: ReaderDefinitionBase<T>,
) {
	return { fullType, definition };
}

function makeIndexBuffer(index: number): BufferReader {
	const writer = new BufferWriter(1);
	writer.write7BitNumber(index);
	return new BufferReader(writer.buffer.slice(0, writer.bytePosition));
}

const customNumberReader: ReaderDefinitionBase<number> = {
	type: 'TestNumber',
	isValueType: true,
	fullTypes: ['Tests.Content.TestNumberReader'],
	read(buffer) {
		return buffer.readInt32();
	},
	write(buffer, value) {
		buffer.writeInt32(value);
	},
};

test('BufferReader: читает целые числа и числа с плавающей точкой в little-endian', () => {
	const writer = new BufferWriter(1);
	writer.writeInt32(-123456);
	writer.writeUInt32(0xfedcba98);
	writer.writeSingle(1.5);
	writer.writeDouble(Math.PI);

	const reader = new BufferReader(writer.buffer);
	assertEquals(reader.readInt32(), -123456);
	assertEquals(reader.readUInt32(), 0xfedcba98);
	assertAlmostEquals(reader.readSingle(), 1.5);
	assertAlmostEquals(reader.readDouble(), Math.PI);
	assertEquals(reader.bytePosition, 20);
});

test('BufferReader: читает байты и 16-битные числа', () => {
	const writer = new BufferWriter();
	writer.writeByte(255);
	writer.writeInt(-2);
	writer.writeUInt16(65530);
	writer.writeInt16(-1234);

	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(reader.readByte(), 255);
	assertEquals(reader.readInt(), -2);
	assertEquals(reader.readUInt16(), 65530);
	assertEquals(reader.readInt16(), -1234);
});

test('BufferReader: readString сохраняет UTF-8 символы', () => {
	const text = 'Привет, мир 🌍';
	const encoded = new TextEncoder().encode(text);
	const reader = new BufferReader(encoded.buffer);
	assertEquals(reader.readString(encoded.length), text);
});

test('BufferReader: peek и peekString не изменяют позицию', () => {
	const reader = new BufferReader(new TextEncoder().encode('hello').buffer);
	assertEquals(new TextDecoder().decode(reader.peek(2) as ArrayBuffer), 'he');
	assertEquals(reader.bytePosition, 0);
	assertEquals(reader.peekString(3), 'hel');
	assertEquals(reader.bytePosition, 0);
	assertEquals(reader.readString(5), 'hello');
});

test('BufferReader: read7BitNumber читает значения разной длины', () => {
	const writer = new BufferWriter(1);
	for (const value of [0, 1, 127, 128, 255, 16384, 0x1fffff]) {
		writer.write7BitNumber(value);
	}
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	for (const value of [0, 1, 127, 128, 255, 16384, 0x1fffff]) {
		assertEquals(reader.read7BitNumber(), value);
	}
});

test('BufferReader: copyFrom копирует данные и расширяет буфер', () => {
	const reader = new BufferReader(new ArrayBuffer(2));
	reader.copyFrom(new Uint8Array([10, 20, 30, 40]), 1, 0, 4);
	assertEquals(Array.from(new Uint8Array(reader.buffer)), [0, 10, 20, 30, 40]);
});

test('BufferReader: seek выбрасывает RangeError при выходе за границы', async () => {
	const reader = new BufferReader(new ArrayBuffer(2));
	await assertThrows(() => reader.seek(3), 'out of bounds');
});

test('BufferWriter: автоматически расширяется и trim сокращает буфер', () => {
	const writer = new BufferWriter(1);
	writer.write(new Uint8Array([1, 2, 3, 4]));
	assert(writer.buffer.byteLength >= 4);
	writer.trim();
	assertEquals(writer.buffer.byteLength, 4);
	assertEquals(Array.from(new Uint8Array(writer.buffer)), [1, 2, 3, 4]);
});

test('BufferWriter: concat добавляет ArrayBuffer и Uint8Array', () => {
	const writer = new BufferWriter(1);
	writer.writeString('A');
	writer.concat(new Uint8Array([0x42, 0x43]));
	assertEquals(new TextDecoder().decode(writer.buffer), 'ABC');
});

test('BufferWriter: записывает строки UTF-8 и 7-bit длины', () => {
	const text = 'тест 🧪';
	const encoded = new TextEncoder().encode(text);
	const writer = new BufferWriter(1);
	writer.write7BitNumber(encoded.length);
	writer.writeString(text);
	const reader = new BufferReader(writer.buffer);
	const length = reader.read7BitNumber();
	assertEquals(length, encoded.length);
	assertEquals(reader.readString(length), text);
});

test('XnbData: вычисляет человекочитаемые свойства заголовка', () => {
	const data = new XnbData(
		{ target: 'w', formatVersion: 5, hidef: true, compressed: 0x40 },
		[],
		{},
	);
	assertEquals(data.target, 'Microsoft Windows');
	assertEquals(data.formatVersion, 'XNA Game Studio 4.0');
	assertEquals(data.hidef, true);
	assertEquals(data.compressed, true);
	assertEquals(data.contentType, 'json');
});

test('XnbData: возвращает export data и тип контента', () => {
	const data = new XnbData(
		{ target: 'x', formatVersion: 4, hidef: false, compressed: 0 },
		[],
		{ export: { type: 'png', data: new Uint8Array([1, 2, 3]) } },
	);
	assertEquals(data.target, 'Xbox 360');
	assertEquals(data.formatVersion, 'XNA Game Studio 3.1');
	assertEquals(data.contentType, 'png');
	assertEquals(data.rawContent, new Uint8Array([1, 2, 3]));
});

test('XnbData: stringify и toString возвращают одинаковый JSON', () => {
	const data = new XnbData(
		{ target: 'w', formatVersion: 5, hidef: false, compressed: 0 },
		[{ type: 'System.Int32', version: 0 }],
		{ value: 42 },
	);
	assertEquals(data.toString(), data.stringify());
	const parsed = JSON.parse(data.stringify());
	assertEquals(parsed.content.value, 42);
});

test('XnbContent: сопоставляет расширения с типами данных', () => {
	assertEquals(new XnbContent('a', 'png').type, 'Texture2D');
	assertEquals(new XnbContent('a', 'cso').type, 'Effect');
	assertEquals(new XnbContent('a', 'tbin').type, 'TBin');
	assertEquals(new XnbContent('a', 'xml').type, 'BmFont');
	assertEquals(new XnbContent('a', 'json').type, 'json');
	assertEquals(new XnbContent('a', 'unknown').type, 'Others');
});

test('parseGenericTypeString: разбирает простые и вложенные аргументы', () => {
	assertEquals(parseGenericTypeString('Array<Int32>'), {
		name: 'Array',
		args: ['Int32'],
	});
	assertEquals(parseGenericTypeString('Dictionary<String,List<Int32>>'), {
		name: 'Dictionary',
		args: ['String', 'List<Int32>'],
	});
	assertEquals(parseGenericTypeString('Int32'), null);
});

test('parseGenericTypeString: отклоняет некорректные скобки', async () => {
	await assertThrows(
		() => parseGenericTypeString('Array<Int32>>'),
		'Mismatched brackets',
	);
	await assertThrows(
		() => parseGenericTypeString('Array<List<Int32>'),
		'Mismatched brackets',
	);
});

test('PluginRegistry: регистрирует стандартные ридеры и полные имена', () => {
	const registry = new PluginRegistry();
	assert(registry.resolveSimple('Int32'));
	assertEquals(
		registry.resolveReader('Microsoft.Xna.Framework.Content.StringReader')
			?.type,
		'String',
	);
	assertEquals(
		registry.simplifyType('Microsoft.Xna.Framework.Content.Int32Reader'),
		'Int32',
	);
	assertEquals(registry.simplifyType('System.String'), 'String');
});

test('PluginRegistry: регистрирует дополнительные ридеры и не заменяет дубликаты', () => {
	const registry = new PluginRegistry();
	registry.registerReaders({ TestNumber: customNumberReader });
	const registered = registry.resolveReader('Tests.Content.TestNumberReader');
	assertEquals(registered, customNumberReader);

	const replacement: ReaderDefinitionBase<number> = {
		...customNumberReader,
		type: 'Replacement',
	};
	registry.registerReaders({ TestNumber: replacement });
	assertEquals(registry.resolveSimple('TestNumber'), customNumberReader);
});

test('PluginRegistry: упрощает массивные CLR-типы и выбрасывает ошибку для неизвестного типа', async () => {
	const registry = new PluginRegistry();
	assertEquals(
		registry.simplifyType('Microsoft.Xna.Framework.Content.Int32Reader[]'),
		'Array<Int32>',
	);
	await assertThrows(
		() => registry.simplifyType('Tests.MissingReader'),
		'Non-implemented type',
	);
});

test('PluginRegistry: конфликт короткого имени не блокирует уникальные fullTypes', () => {
	const registry = new PluginRegistry();
	const first: ReaderDefinitionBase<number> = {
		type: 'FirstReader',
		fullTypes: ['Tests.FirstReader'],
		read: () => 1,
		write: () => {},
	};
	const second: ReaderDefinitionBase<number> = {
		type: 'SecondReader',
		fullTypes: ['Tests.SecondReader'],
		read: () => 2,
		write: () => {},
	};

	registry.registerReaders({ SharedName: first });
	registry.registerReaders({ SharedName: second });

	assertEquals(registry.resolveReader('SharedName'), first);
	assertEquals(registry.resolveReader('Tests.SecondReader'), second);
	assertEquals(registry.resolveSimple('SecondReader'), second);
});

test('PluginRegistry: регистрирует enums и определяет их', () => {
	const registry = new PluginRegistry();
	registry.registerEnums(['Tests.Direction', 'Tests.State']);
	assertEquals(registry.isEnum('Tests.Direction'), true);
	assertEquals(registry.isEnum('Tests.Missing'), false);
	assertEquals(registry.simplifyType('Tests.Direction'), 'Int32');
});

test('PluginRegistry: разрешает стандартные generic-ридеры', () => {
	const registry = new PluginRegistry();
	assertEquals(registry.resolveType('Array<Int32>')?.type, 'Array<Int32>');
	assertEquals(
		registry.resolveType('Array<List<Int32>>')?.type,
		'Array<List<Int32>>',
	);
	assertEquals(registry.resolveType('List<String>')?.type, 'List<String>');
	assertEquals(
		registry.resolveType('Nullable<Int32>')?.type,
		'Nullable<Int32>',
	);
	assertEquals(
		registry.resolveType('Dictionary<Int32,String>')?.type,
		'Dictionary<Int32,String>',
	);
});

test('PluginRegistry: сообщает об отсутствующем аргументе generic-типа', async () => {
	const registry = new PluginRegistry();
	await assertThrows(
		() => registry.resolveGenericReader('Array<MissingReader>'),
		'Cannot resolve all arguments',
	);
});

test('PluginRegistry: регистрирует схемы и возвращает список типов полей', () => {
	const registry = new PluginRegistry();
	const schemeReader: ReaderDefinitionBase<Record<string, number>> = {
		type: 'TestScheme',
		read() {
			return {};
		},
		write() {},
	};
	registry.registerReaders({ TestScheme: schemeReader });
	registry.registerSchemes({
		TestScheme: { width: 'Int32', height: 'Int32' },
	});
	const scheme = registry.getScheme('TestScheme');
	assert(scheme);
	assertEquals(scheme.size, 2);
	assertEquals(registry.getReaderTypeList('TestScheme'), [
		'TestScheme',
		'Int32',
		'Int32',
	]);
});

test('PluginRegistry: отклоняет неизвестный тип в схеме', async () => {
	const registry = new PluginRegistry();
	await assertThrows(
		() => registry.registerSchemes({ Broken: { field: 'MissingReader' } }),
		'Cannot resolve type',
	);
});

test('registerPlugins: регистрирует inline-плагин с ридерами, generic-ридерами и enums', async () => {
	const registry = new PluginRegistry();
	const custom: ReaderDefinitionBase<number> = {
		type: 'InlineNumber',
		isValueType: true,
		read(buffer) {
			return buffer.readInt32();
		},
		write(buffer, value) {
			buffer.writeInt32(value);
		},
	};
	await registerPlugins([{
		readers: { InlineNumber: custom },
		enums: ['Tests.InlineEnum'],
	}], registry);
	assertEquals(registry.resolveSimple('InlineNumber'), custom);
	assertEquals(registry.isEnum('Tests.InlineEnum'), true);
});

test('registerPlugins: загружает plugin module по URL и использует кэш', async () => {
	const moduleUrl =
		new URL('./fixtures/PluginFixture.ts', import.meta.url).href;
	const firstRegistry = new PluginRegistry();
	const secondRegistry = new PluginRegistry();
	await registerPlugins([moduleUrl], firstRegistry);
	await registerPlugins([moduleUrl], secondRegistry);
	assertEquals(
		firstRegistry.resolveReader('Tests.PluginFixture.NumberReader')?.type,
		'FixtureNumber',
	);
	assertEquals(
		secondRegistry.resolveReader('Tests.PluginFixture.NumberReader')?.type,
		'FixtureNumber',
	);
});

test('registerPluginsSync: регистрирует PluginDefinition без импорта модулей', () => {
	const registry = new PluginRegistry();
	registerPluginsSync(
		[{ readers: { TestNumber: customNumberReader } }],
		registry,
	);
	assertEquals(registry.resolveSimple('TestNumber'), customNumberReader);
});

test('addReaders, addSchemes и addEnums принимают изолированный реестр', () => {
	const registry = new PluginRegistry();
	const rootReader: ReaderDefinitionBase<Record<string, number>> = {
		type: 'HelperScheme',
		read() {
			return {};
		},
		write() {},
	};
	addReaders({ HelperScheme: rootReader }, registry);
	addSchemes({ HelperScheme: { count: 'Int32' } }, registry);
	addEnums(['Tests.HelperEnum'], registry);
	assert(registry.getScheme('HelperScheme'));
	assertEquals(registry.isEnum('Tests.HelperEnum'), true);
});

test('getGlobalRegistry и setGlobalRegistry позволяют подменить глобальный реестр', () => {
	const original = getGlobalRegistry();
	const replacement = new PluginRegistry();
	setGlobalRegistry(replacement);
	assertEquals(getGlobalRegistry(), replacement);
	setGlobalRegistry(original);
	assertEquals(getGlobalRegistry(), original);
});

test('ReaderResolver: читает индекс и вызывает соответствующий ридер', () => {
	const registry = new PluginRegistry();
	const resolver = new ReaderResolver([
		readerEntry('Tests.Content.TestNumberReader', customNumberReader),
	], registry);
	const writer = new BufferWriter();
	writer.write7BitNumber(1);
	writer.writeInt32(789);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(resolver.readSync<number>(reader), 789);
	assertEquals(resolver.getIndex('Tests.Content.TestNumberReader'), 0);
	assertEquals(resolver.getIndex('Missing'), undefined);
});

test('ReaderResolver: синхронное чтение отклоняет асинхронный ридер', async () => {
	const asyncReader: ReaderDefinitionBase<string, true> = {
		type: 'AsyncString',
		read() {
			return Promise.resolve('async');
		},
		write() {},
	};
	const resolver = new ReaderResolver([
		readerEntry(
			'Tests.AsyncString',
			asyncReader as unknown as ReaderDefinitionBase,
		),
	]);
	await assertThrows(
		() => resolver.readSync(makeIndexBuffer(1)),
		'cannot be used in sync mode',
	);
});

test('ReaderResolver: readAsync поддерживает Promise-ридеры', async () => {
	const asyncReader: ReaderDefinitionBase<string, true> = {
		type: 'AsyncString',
		read() {
			return Promise.resolve('async result');
		},
		write() {},
	};
	const resolver = new ReaderResolver([
		readerEntry(
			'Tests.AsyncString',
			asyncReader as unknown as ReaderDefinitionBase,
		),
	]);
	assertEquals(
		await resolver.readAsync<string>(makeIndexBuffer(1)),
		'async result',
	);
});

test('ReaderResolver: записывает корневое значение через первый ридер', () => {
	const resolver = new ReaderResolver([
		readerEntry('Tests.Content.TestNumberReader', customNumberReader),
	]);
	const writer = new BufferWriter();
	resolver.write(writer, 456);
	const reader = new BufferReader(writer.buffer.slice(0, writer.bytePosition));
	assertEquals(reader.readInt32(), 456);
});

test('ReaderResolver: выбрасывает ошибку при неизвестном индексе', async () => {
	const resolver = new ReaderResolver([]);
	await assertThrows(
		() => resolver.readSync(makeIndexBuffer(1)),
		'Invalid reader index',
	);
});

test('ReaderResolver: выбрасывает ошибку при записи неизвестного индекса', async () => {
	const resolver = new ReaderResolver([]);
	await assertThrows(
		() => resolver.writeReaderIndex(new BufferWriter(), 'Missing'),
		'Reader index not found',
	);
});
