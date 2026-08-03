/// <reference lib="deno.worker" />

import { getGlobalRegistry, type PluginDefinition, registerPlugins } from "@lijspoop/xnb";
import { unpackFile } from "./unpack_file.ts";
// import { registerPlugins, getGlobalRegistry } from "@lijspoop/xnb";

let pluginsState: 'idle' | 'pending' | 'done' = 'idle';

self.onmessage = async (event) => {
  const msg = event.data;

  const { filePath, data, readTime, options } = event.data as {
    type: string;
    filePath: string;
    data: Uint8Array<ArrayBuffer>;
    readTime: number;
    options: Record<string, unknown>;
  };

  if (msg.type === 'init') {
    if (pluginsState !== 'idle') return;
    pluginsState = 'pending';
    try {
      await registerPlugins(
        msg.plugins as Array<string | PluginDefinition>,
        getGlobalRegistry(),
      );
      pluginsState = 'done';
      // Сообщаем основному потоку, что готовы
      (self as any).postMessage({ type: 'init-done' });
    } catch (err) {
      pluginsState = 'idle';
      console.error('Plugin init error:', err);
    }
    return;
  }
  
  if (options?.plugins) {
    options.plugins = undefined;
  }

  try {
    const result = await unpackFile(filePath, {
      ...options,
      _rawData: data,
    } as any);

    if (result) {
      result.timings.read = readTime;
      result.timings.total = readTime + result.timings.parse + result.timings.convert;
      self.postMessage({ filePath, result }, { transfer: [result.rawContent.buffer as ArrayBuffer] });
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