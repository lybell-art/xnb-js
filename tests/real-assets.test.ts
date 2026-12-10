import * as path from '@std/path';
import {
	type PluginDefinition,
	PluginRegistry,
	registerPlugins,
	XnbConverter,
	XnbData,
} from '../packages/xnb/src/mod.ts';
import CatechesisPlugin from '../packages/xnb-plugins/catechesis/src/mod.ts';
import YuppiePsychoPlugin from '../packages/xnb-plugins/yuppie-psycho/src/mod.ts';
import { assert, skip, test } from './harness.ts';

interface GameFixtureGroup {
	directory: string;
	name: string;
	plugin: PluginDefinition;
}

const fixtureGroups: GameFixtureGroup[] = [
	{
		directory: 'catechesis',
		name: 'Catechesis',
		plugin: CatechesisPlugin,
	},
	{
		directory: 'yuppie-psycho',
		name: 'Yuppie Psycho',
		plugin: YuppiePsychoPlugin,
	},
];

const fixtureRoot = Deno.env.get('XNB_REAL_FIXTURES_DIR')?.trim() ||
	path.fromFileUrl(new URL('./real-assets/', import.meta.url));

function collectXnbFiles(directory: string): string[] {
	const files: string[] = [];
	for (const entry of Deno.readDirSync(directory)) {
		const fullPath = path.join(directory, entry.name);
		if (entry.isDirectory) {
			files.push(...collectXnbFiles(fullPath));
		} else if (
			entry.isFile && path.extname(entry.name).toLowerCase() === '.xnb'
		) {
			files.push(fullPath);
		}
	}
	return files.sort();
}

function isNotFound(error: unknown): boolean {
	return error instanceof Deno.errors.NotFound;
}

function copyToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
	const buffer = new ArrayBuffer(bytes.byteLength);
	new Uint8Array(buffer).set(bytes);
	return buffer;
}

for (const group of fixtureGroups) {
	const gameDirectory = path.join(fixtureRoot, group.directory);
	let files: string[];
	try {
		files = collectXnbFiles(gameDirectory);
	} catch (error) {
		if (!isNotFound(error)) throw error;
		files = [];
	}

	if (files.length === 0) {
		skip(
			`Real game resources: ${group.name}`,
			`No .xnb fixtures found in ${gameDirectory}. See tests/real-assets/README.md.`,
		);
		continue;
	}

	for (const filePath of files) {
		const relativePath = path.relative(gameDirectory, filePath);
		test(`Real game resource: ${group.name} / ${relativePath}`, async () => {
			const bytes = await Deno.readFile(filePath);
			assert(bytes.byteLength >= 10, 'XNB fixture is unexpectedly short');

			const registry = new PluginRegistry();
			await registerPlugins([group.plugin], registry);
			const converter = new XnbConverter(registry);
			const result = await converter.loadAsync(copyToArrayBuffer(bytes));

			assert(result instanceof XnbData, 'Expected an XnbData result');
			assert(
				result.header.target.length === 1,
				'Expected a one-character XNB target',
			);
			assert(
				result.header.formatVersion > 0,
				'Expected a valid XNB format version',
			);
			assert(
				result.readers.length > 0,
				'Expected at least one reader in the XNB table',
			);
			assert(
				result.content !== undefined,
				'Expected the XNB root content to be decoded',
			);
		});
	}
}
