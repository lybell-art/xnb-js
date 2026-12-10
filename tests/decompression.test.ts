import {
	compress,
	compressBound,
	compressFrame,
	compressSingleBlock,
	decompress,
	decompressBlock,
	decompressBound,
	decompressFrame,
} from '../packages/xnb/src/app/decompressor/Lz4.ts';
import xxh32 from '../packages/xnb/src/app/decompressor/lz4/xxh32.ts';
import LzxDecoder from '../packages/xnb/src/app/decompressor/LzxDecoder.ts';
import Presser from '../packages/xnb/src/app/decompressor/LZXDecompressor.ts';
import { BufferReader } from '../packages/xnb/src/mod.ts';
import { assert, assertEquals, assertThrows, test } from './harness.ts';

test('LZ4: compress/decompress восстанавливают повторяющийся текст', () => {
	const source = new TextEncoder().encode(
		'xnb-js compression test '.repeat(400),
	);
	const encoded = compress(source);
	const decoded = decompress(encoded);
	assertEquals(decoded, source);
	assert(encoded.length < source.length);
});

test('LZ4: compress/decompress восстанавливают детерминированные бинарные данные', () => {
	const source = new Uint8Array(4096);
	for (let i = 0; i < source.length; i++) {
		source[i] = (i * 31 + (i >> 3)) & 0xff;
	}
	assertEquals(decompress(compress(source)), source);
});

test('LZ4: корректно обрабатывает пустой буфер', () => {
	const source = new Uint8Array();
	assertEquals(decompress(compress(source)), source);
});

test('LZ4: compressBound возвращает достаточный верхний предел', () => {
	for (const size of [0, 1, 16, 255, 1024, 65536]) {
		assert(compressBound(size) >= size);
	}
});

test('LZ4: compressSingleBlock/decompressBlock восстанавливают блок', () => {
	const source = new TextEncoder().encode('block-data-'.repeat(500));
	const compressed = new Uint8Array(compressBound(source.length));
	const compressedLength = compressSingleBlock(source, compressed);
	assert(compressedLength > 0);
	const target = new Uint8Array(source.length);
	const written = decompressBlock(compressed, target, 0, compressedLength);
	assertEquals(written, source.length);
	assertEquals(target, source);
});

test('LZ4: compressFrame/decompressFrame работают с заранее выделенными буферами', () => {
	const source = new TextEncoder().encode('frame api test '.repeat(80));
	const compressed = new Uint8Array(compressBound(source.length));
	const compressedLength = compressFrame(source, compressed);
	assert(compressedLength > 0);
	const target = new Uint8Array(source.length);
	const decompressedLength = decompressFrame(
		compressed.subarray(0, compressedLength),
		target,
	);
	assertEquals(decompressedLength, source.length);
	assertEquals(target, source);
});

test('LZ4: decompressBound отклоняет неправильную сигнатуру', async () => {
	await assertThrows(
		() => decompressBound(new Uint8Array([0, 0, 0, 0])),
		'invalid magic number',
	);
});

test('LZ4: decompressFrame отклоняет неправильную сигнатуру', async () => {
	await assertThrows(
		() => decompressFrame(new Uint8Array([0, 0, 0, 0]), new Uint8Array(8)),
		'invalid magic number',
	);
});

test('XXH32: соответствует контрольным значениям', () => {
	const encoder = new TextEncoder();
	assertEquals(xxh32(0, new Uint8Array(), 0, 0), 0x02cc5d05);
	assertEquals(xxh32(0, encoder.encode('a'), 0, 1), 0x550d7456);
	assertEquals(xxh32(0, encoder.encode('abc'), 0, 3), 0x32d153ff);
});

test('LzxDecoder: проверяет допустимый диапазон размера окна', async () => {
	assertEquals(new LzxDecoder(15).window_size, 1 << 15);
	assertEquals(new LzxDecoder(21).window_size, 1 << 21);
	await assertThrows(() => new LzxDecoder(14), 'Window size out of range');
	await assertThrows(() => new LzxDecoder(22), 'Window size out of range');
});

test('Presser: корректно обрабатывает пустой LZX-блок', () => {
	const originalLog = console.log;
	console.log = () => {};
	try {
		const result = Presser.decompress(
			new BufferReader(new Uint8Array([0, 0]).buffer),
			2,
			0,
		);
		assertEquals(result.byteLength, 0);
	} finally {
		console.log = originalLog;
	}
});
