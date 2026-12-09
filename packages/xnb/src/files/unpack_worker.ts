/// <reference lib="deno.worker" />

import {
	getGlobalRegistry,
	type PluginDefinition,
	registerPlugins,
} from '@lijspoop/xnb';
import { unpackFile } from './unpack_file.ts';
import type { UnpackFileOptions } from './types.ts';

interface InitWorkerMessage {
	type: 'init';
	plugins?: Array<string | PluginDefinition>;
}

interface UnpackWorkerMessage {
	type?: undefined;
	filePath: string;
	data: Uint8Array<ArrayBuffer>;
	readTime: number;
	options: Omit<UnpackFileOptions, 'signal' | 'preserveRoot' | 'filename'>;
}

type WorkerMessage = InitWorkerMessage | UnpackWorkerMessage;

let pluginsState: 'idle' | 'pending' | 'done' = 'idle';

self.onmessage = async (event: MessageEvent<WorkerMessage>) => {
	const msg = event.data;

	if (msg.type === 'init') {
		if (pluginsState !== 'idle') return;
		pluginsState = 'pending';
		try {
			await registerPlugins(msg.plugins ?? [], getGlobalRegistry());
			pluginsState = 'done';
			// Сообщаем основному потоку, что готовы
			self.postMessage({ type: 'init-done' });
		} catch (err) {
			pluginsState = 'idle';
			console.error('Plugin init error:', err);
		}
		return;
	}

	const { filePath, data, readTime, options } = msg;
	const workerOptions: UnpackFileOptions & {
		_rawData: Uint8Array<ArrayBuffer>;
	} = {
		...options,
		plugins: undefined,
		_rawData: data,
	};

	try {
		const result = await unpackFile(filePath, workerOptions);

		if (result) {
			result.timings.read = readTime;
			result.timings.total = readTime + result.timings.parse +
				result.timings.convert;
			self.postMessage({ filePath, result }, {
				transfer: [result.rawContent.buffer as ArrayBuffer],
			});
		} else {
			self.postMessage({ filePath, result: undefined, skipped: true });
		}
	} catch (error) {
		self.postMessage({
			filePath,
			error: error instanceof Error ? error.message : String(error),
		});
	}
};
