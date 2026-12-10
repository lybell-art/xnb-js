export type TestFn = () => void | Promise<void>;

interface TestCase {
	name: string;
	fn: TestFn;
	skipReason?: string;
}

const tests: TestCase[] = [];

export function test(name: string, fn: TestFn): void {
	tests.push({ name, fn });
}

/** Register a test that is intentionally skipped when its external fixture is unavailable. */
export function skip(name: string, reason: string): void {
	tests.push({ name, fn: () => {}, skipReason: reason });
}

export function assert(
	condition: unknown,
	message = 'Assertion failed',
): asserts condition {
	if (!condition) throw new Error(message);
}

function bytesOf(value: ArrayBuffer | ArrayBufferView): Uint8Array {
	if (value instanceof ArrayBuffer) return new Uint8Array(value);
	return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
}

function deepEqual(actual: unknown, expected: unknown): boolean {
	if (Object.is(actual, expected)) return true;

	if (
		actual instanceof ArrayBuffer && expected instanceof ArrayBuffer ||
		ArrayBuffer.isView(actual) && ArrayBuffer.isView(expected)
	) {
		const left = bytesOf(actual as ArrayBuffer | ArrayBufferView);
		const right = bytesOf(expected as ArrayBuffer | ArrayBufferView);
		return left.length === right.length &&
			left.every((value, index) => value === right[index]);
	}

	if (Array.isArray(actual) && Array.isArray(expected)) {
		return actual.length === expected.length &&
			actual.every((value, index) => deepEqual(value, expected[index]));
	}

	if (
		actual !== null && expected !== null &&
		typeof actual === 'object' && typeof expected === 'object'
	) {
		const left = Object.keys(actual);
		const right = Object.keys(expected);
		return left.length === right.length &&
			left.every((key) =>
				Object.prototype.hasOwnProperty.call(expected, key) &&
				deepEqual(
					(actual as Record<string, unknown>)[key],
					(expected as Record<string, unknown>)[key],
				)
			);
	}

	return false;
}

export function assertEquals(
	actual: unknown,
	expected: unknown,
	message?: string,
): void {
	if (!deepEqual(actual, expected)) {
		const format = (value: unknown) => {
			try {
				return JSON.stringify(value);
			} catch {
				return String(value);
			}
		};
		throw new Error(
			message ?? `Expected ${format(expected)}, received ${format(actual)}`,
		);
	}
}

export function assertAlmostEquals(
	actual: number,
	expected: number,
	epsilon = 1e-6,
	message?: string,
): void {
	if (Math.abs(actual - expected) > epsilon) {
		throw new Error(
			message ?? `Expected ${actual} to be within ${epsilon} of ${expected}`,
		);
	}
}

export async function assertThrows(
	fn: () => unknown | Promise<unknown>,
	messageIncludes?: string,
): Promise<void> {
	try {
		await fn();
	} catch (error) {
		if (
			messageIncludes &&
			!(error instanceof Error && error.message.includes(messageIncludes))
		) {
			throw new Error(
				`Expected error containing "${messageIncludes}", received: ${error}`,
			);
		}
		return;
	}
	throw new Error(
		`Expected an exception${
			messageIncludes ? ` containing "${messageIncludes}"` : ''
		}`,
	);
}

export async function runTests(): Promise<void> {
	let passed = 0;
	let failed = 0;
	let skipped = 0;

	for (const { name, fn, skipReason } of tests) {
		if (skipReason) {
			skipped++;
			console.log(`  SKIP  ${name}\n        ${skipReason}`);
			continue;
		}
		try {
			await fn();
			passed++;
			console.log(`  ok    ${name}`);
		} catch (error) {
			failed++;
			console.error(
				`  FAIL  ${name}\n        ${
					error instanceof Error ? error.stack ?? error.message : error
				}`,
			);
		}
	}

	console.log(
		`\n${passed} passed, ${failed} failed, ${skipped} skipped, ${tests.length} total`,
	);
	if (failed > 0) Deno.exit(1);
}
