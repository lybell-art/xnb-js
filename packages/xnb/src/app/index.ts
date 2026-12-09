export * from './BufferReader.ts';
export * from './BufferWriter.ts';
export * from './ReaderResolver.ts';
export * from './XnbConverter.ts';
export * from './XnbData.ts';
export * from './PluginRegistry.ts';

import BufferReader from './BufferReader.ts';
import BufferWriter from './BufferWriter.ts';
import ReaderResolver from './ReaderResolver.ts';
import XnbConverter from './XnbConverter.ts';
import XnbData from './XnbData.ts';
import { PluginRegistry } from './PluginRegistry.ts';

export default {
	BufferReader,
	BufferWriter,
	ReaderResolver,
	XnbConverter,
	PluginRegistry,
	...XnbData,
};
