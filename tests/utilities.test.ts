import {
	stringToUnicode,
	stringToUTF8,
	UnicodeToString,
	UnicodeToUTF8,
	UTF8Decode,
	UTF8Encode,
	UTF8Length,
	UTF8ToString,
	UTF8ToUnicode,
} from '../packages/xnb-utils/src/UTF8ToString.ts';
import {
	UnsupportedWindowSizeRange,
	XnbError,
} from '../packages/xnb-utils/src/XnbError.ts';
import { Debug, Logger } from '../packages/xnb-utils/src/logger.ts';
import { assert, assertEquals, test } from './harness.ts';

test('UTF8 utilities: round-trip ASCII, Cyrillic and supplementary Unicode', () => {
	const source = 'XNB — Привет 🌍';
	const bytes = stringToUTF8(source);
	assertEquals(UTF8ToString(bytes), source);
	assertEquals(UTF8ToString(new Uint8Array(bytes)), source);
	assertEquals(UTF8ToString(new Uint8Array(bytes).buffer), source);
	assertEquals(UTF8Length(source), new TextEncoder().encode(source).length);
});

test('UTF8 utilities: convert code points and UTF-8 bytes', () => {
	for (const codePoint of [0x41, 0x7ff, 0x800, 0x1f30d]) {
		assertEquals(UTF8Decode(UTF8Encode(codePoint)), codePoint);
	}
	const codePoints = stringToUnicode('Aя🌍');
	assertEquals(UnicodeToString(codePoints), 'Aя🌍');
	assertEquals(UTF8ToUnicode(UnicodeToUTF8(codePoints)), codePoints);
});

test('UTF8 utilities: отклоняют пустой набор байтов для декодирования символа', () => {
	let thrown = false;
	try {
		UTF8Decode([]);
	} catch (error) {
		thrown = error instanceof Error && error.message === 'Invalid codeset!';
	}
	assert(thrown, 'ожидалась ошибка Invalid codeset!');
});

test('XnbError: сохраняет сообщение и собственное имя ошибки', () => {
	const error = new XnbError('invalid XNB');
	assertEquals(error.message, 'invalid XNB');
	assertEquals(error.name, 'XnbError');
	assert(error instanceof Error);
});

test('UnsupportedWindowSizeRange: имеет отдельный тип ошибки', () => {
	const error = new UnsupportedWindowSizeRange('unsupported window');
	assertEquals(error.message, 'unsupported window');
	assertEquals(error.name, 'UnsupportedWindowSizeRange');
	assert(error instanceof Error);
});

test('Logger: уровни экземпляра фильтруют сообщения', () => {
	const logMessages: unknown[][] = [];
	const errorMessages: unknown[][] = [];
	const originalLog = console.log;
	const originalError = console.error;
	console.log = (...args: unknown[]) => logMessages.push(args);
	console.error = (...args: unknown[]) => errorMessages.push(args);
	try {
		const logger = new Logger('silent');
		logger.info('hidden');
		logger.error('hidden');
		logger.setLevel('error');
		logger.info('hidden');
		logger.error('visible');
		logger.setLevel('verbose');
		logger.info('info');
		logger.verbose('verbose');
		assertEquals(logMessages, [['info'], ['verbose']]);
		assertEquals(errorMessages, [['visible']]);
	} finally {
		console.log = originalLog;
		console.error = originalError;
	}
});

test('Logger: Debug совместим с глобальным флагом видимости', () => {
	const wasVisible = Logger.isVisible;
	try {
		Debug.setVisible(false);
		assertEquals(Debug.__isVisible, false);
		Debug.__isVisible = true;
		assertEquals(Debug.__isVisible, true);
	} finally {
		Logger.setLevel(wasVisible ? 'info' : 'silent');
	}
});
