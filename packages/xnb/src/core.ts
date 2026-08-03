export * from "./app/index.ts";

import { XnbContent, XnbData } from "./app/index.ts";

export * from "./files/index.ts";

export { XnbContent, XnbData };

export {
  PluginRegistry,
  getGlobalRegistry,
  setGlobalRegistry,
  registerPlugins,
  addReaders,
  addSchemes,
  addEnums,
  type ReaderDefinitionBase,
  type PluginDefinition,
} from "./app/PluginRegistry.ts";

export {
  unpackToXnbData,
  unpackToContent,
  unpackFileDataToBlobData as unpackFileToBlobData,
  bufferToXnb,
  bufferToContent,
  xnbDataToContent,
} from "./unpack.ts";

export {
  pack,
  fileMapper,
  packJsonToBinary,
} from "./pack.ts";