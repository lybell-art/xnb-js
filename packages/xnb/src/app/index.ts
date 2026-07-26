export * as Readers from "./readers/index.ts";

export * from "./BufferReader.ts";
export * from "./BufferWriter.ts";
export * from "./ReaderResolver.ts";

export * from "./XnbConverter.ts";
export * from "./XnbData.ts";

import * as Readers from "./readers/index.ts";

import BufferReader from "./BufferReader.ts";
import BufferWriter from "./BufferWriter.ts";
import ReaderResolver from "./ReaderResolver.ts";

import XnbConverter from "./XnbConverter.ts";
import XnbData from "./XnbData.ts";

export default { Readers, BufferReader, BufferWriter, ReaderResolver, XnbConverter, ...XnbData }
