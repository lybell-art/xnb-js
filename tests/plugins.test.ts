import {
	BufferReader,
	BufferWriter,
	PluginRegistry,
	ReaderResolver,
	registerPlugins,
} from '../packages/xnb/src/mod.ts';
import CatechesisPlugin from '../packages/xnb-plugins/catechesis/src/mod.ts';
import YuppiePsychoPlugin from '../packages/xnb-plugins/yuppie-psycho/src/mod.ts';
import { ConfigReader } from '../packages/xnb-plugins/catechesis/src/readers/ConfigReader.ts';
import { FntContentReader } from '../packages/xnb-plugins/catechesis/src/readers/FntContentReader.ts';
import { PngReader } from '../packages/xnb-plugins/catechesis/src/readers/PngReader.ts';
import { XmlContentReader as CatechesisXmlReader } from '../packages/xnb-plugins/catechesis/src/readers/XmlContentReader.ts';
import { BitmapFontContentReader } from '../packages/xnb-plugins/yuppie-psycho/src/readers/BitmapFontContentReader.ts';
import { XmlContentReader as YuppieXmlReader } from '../packages/xnb-plugins/yuppie-psycho/src/readers/XmlContentReader.ts';
import { assert, assertEquals, assertThrows, test } from './harness.ts';

function writeString(writer: BufferWriter, value: string): void {
	const length = new TextEncoder().encode(value).length;
	writer.write7BitNumber(length);
	writer.writeString(value);
}

function makeResolver(): ReaderResolver {
	return new ReaderResolver([], new PluginRegistry());
}

function asRecord(value: unknown): Record<string, unknown> {
	if (value === null || typeof value !== 'object') {
		throw new TypeError('Expected object result from reader');
	}
	return value as Record<string, unknown>;
}

test('Catechesis plugin: регистрация подключает ConfigReader, PngReader и XML/FNT readers', async () => {
	const pluginReaders = CatechesisPlugin.readers;
	assert(pluginReaders, 'Catechesis plugin must export its reader map');
	assertEquals(
		Object.keys(pluginReaders).sort(),
		['Config', 'FntContent', 'Png', 'XmlContent'],
		'Catechesis reader map must contain its four custom readers',
	);
	assertEquals(
		pluginReaders.Config.fullTypes?.[0],
		'game.content.ConfigReader',
		'ConfigReader must expose its full XNB reader name',
	);
	const registry = new PluginRegistry();
	await registerPlugins([CatechesisPlugin], registry);
	assertEquals(
		registry.resolveReader('game.content.ConfigReader')?.type,
		'ConfigReader',
	);
	assertEquals(
		registry.resolveReader('game.content.PngReader')?.type,
		'PngReader',
	);
	assertEquals(
		registry.resolveReader('game.xml.XmlContentReader')?.type,
		'XmlContentReader',
	);
	assertEquals(
		registry.resolveReader('game.fnt.FntContentReader')?.type,
		'FntContentReader',
	);
});

test('Yuppie Psycho plugin: регистрация подключает BitmapFontContentReader и XmlContentReader', async () => {
	const registry = new PluginRegistry();
	await registerPlugins([YuppiePsychoPlugin], registry);
	assertEquals(
		registry.resolveReader('game.font.BitmapFontContentReader')?.type,
		'BitmapFontContent',
	);
	assertEquals(
		registry.resolveReader('game.xml.XmlContentReader')?.type,
		'XmlContentReader',
	);
});

test('ConfigReader: преобразует плоские dotted keys во вложенный JSON', () => {
	const writer = new BufferWriter();
	writer.writeInt32(4);
	writeString(writer, 'graphics.width');
	writeString(writer, '1280');
	writeString(writer, 'graphics.height');
	writeString(writer, '720');
	writeString(writer, 'audio.enabled');
	writeString(writer, 'true');
	writeString(writer, 'language');
	writeString(writer, 'ru');

	const result = ConfigReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		makeResolver(),
	);
	assertEquals(result.content, {
		graphics: { width: 1280, height: 720 },
		audio: { enabled: 'true' },
		language: 'ru',
	});
	assertEquals(result.export.type, 'json');
	assertEquals(JSON.parse(result.export.data), result.content);
});

test('FntContentReader: читает имя шрифта, страницы и атрибуты', () => {
	const writer = new BufferWriter();
	writeString(writer, 'MainFont');
	writer.writeInt32(1);
	writeString(writer, 'page0');
	writer.writeInt32(2);
	writeString(writer, 'file');
	writeString(writer, 'atlas.png');
	writeString(writer, 'id');
	writeString(writer, '0');

	const result = FntContentReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		makeResolver(),
	);
	assertEquals(JSON.parse(result.export.data), {
		name: 'MainFont',
		pages: { page0: { file: 'atlas.png', id: '0' } },
	});
	assertEquals(result.export.type, 'json');
});

test('Catechesis PngReader: восстанавливает пиксель с premultiplied alpha', () => {
	const writer = new BufferWriter();
	writer.writeInt32(7);
	writeString(writer, 'texture metadata');
	writer.writeInt32(1);
	writer.writeInt32(1);
	writer.writeInt32(4);
	writer.write(new Uint8Array([64, 32, 16, 128]));

	const result = PngReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		makeResolver(),
	);
	assertEquals(result.num, 7);
	assertEquals(result.text, 'texture metadata');
	assertEquals(result.format, 0);
	assertEquals(result.export.width, 1);
	assertEquals(result.export.height, 1);
	assertEquals(result.export.data, new Uint8Array([128, 64, 32, 128]));
});

test('Catechesis XmlContentReader: строит XML с атрибутом и вложенным элементом', () => {
	const writer = new BufferWriter();
	writeString(writer, 'root');
	writer.writeInt32(1);
	writeString(writer, 'id');
	writeString(writer, 'main');
	writer.writeInt32(1);
	writeString(writer, 'item');
	writer.writeInt32(0);
	writer.writeInt32(0);

	const result = asRecord(CatechesisXmlReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		makeResolver(),
	));
	const exported = asRecord(result.export);
	assertEquals(exported.type, 'xml');
	assert((exported.data as string).includes('<root id="main">'));
	assert((exported.data as string).includes('<item/>'));
});

test('Yuppie Psycho XmlContentReader: строит XML-дерево', () => {
	const writer = new BufferWriter();
	writeString(writer, 'document');
	writer.writeInt32(0);
	writer.writeInt32(1);
	writeString(writer, 'entry');
	writer.writeInt32(1);
	writeString(writer, 'value');
	writeString(writer, '42');
	writer.writeInt32(0);

	const result = asRecord(YuppieXmlReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		makeResolver(),
	));
	const exported = asRecord(result.export);
	assertEquals(exported.type, 'xml');
	assert((exported.data as string).includes('<entry value="42"/>'));
});

test('BitmapFontContentReader: сериализует метаданные шрифта и пустые таблицы', () => {
	const writer = new BufferWriter();
	writeString(writer, 'UiFont');
	writeString(writer, 'ui-font.png');
	for (const value of [12, 8, 16, 20]) writer.writeInt32(value);
	writer.writeByte(1);
	writer.writeByte(0);
	writer.writeInt32(0); // charCount
	writer.writeInt32(2); // indexCount
	writer.writeInt32(0);
	writer.writeInt32(1);

	const result = asRecord(BitmapFontContentReader.read(
		new BufferReader(writer.buffer.slice(0, writer.bytePosition)),
		makeResolver(),
	));
	const exported = asRecord(result.export);
	const font = JSON.parse(String(exported.data)) as Record<string, unknown>;
	assertEquals(font.name, 'UiFont');
	assertEquals(font.filename, 'ui-font.png');
	assertEquals(font.base, 12);
	assertEquals(font.wordBreak, true);
	assertEquals(font.hasFixedWidth, false);
	assertEquals(font.chardatas, []);
	assertEquals(font.indices, [0, 1]);
	assertEquals(font.atlas, 'UiFont');
});

test('Catechesis XML/FNT/Config writers явно сообщают, что запись не реализована', async () => {
	await assertThrows(
		() => ConfigReader.write(),
		'not implemented',
	);
	await assertThrows(
		() => FntContentReader.write(),
		'not implemented',
	);
	await assertThrows(
		() =>
			CatechesisXmlReader.write(
				new BufferWriter(),
				{} as never,
				makeResolver(),
			),
		'not implemented',
	);
});
