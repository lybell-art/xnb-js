import { BmFontReader } from "./readers/BmFontReader.ts";
import { BooleanReader } from "./readers/BooleanReader.ts";
import { CharReader } from "./readers/CharReader.ts";
import { DoubleReader } from "./readers/DoubleReader.ts";
import { EffectReader } from "./readers/EffectReader.ts";
import { EnumReader } from "./readers/EnumReader.ts";
import { Int32Reader } from "./readers/Int32Reader.ts";
import { LightweightTexture2DReader } from "./readers/LightweightTexture2DReader.ts";
import { PointReader } from "./readers/PointReader.ts";
import { RectangleReader } from "./readers/RectangleReader.ts";
import { SingleReader } from "./readers/SingleReader.ts";
import { SpriteFontReader } from "./readers/SpriteFontReader.ts";
import { StringReader } from "./readers/StringReader.ts";
import { TBinReader } from "./readers/TBinReader.ts";
import { Texture2DReader } from "./readers/Texture2DReader.ts";
import { UInt32Reader } from "./readers/UInt32Reader.ts";
import { Vector2Reader } from "./readers/Vector2Reader.ts";
import { Vector3Reader } from "./readers/Vector3Reader.ts";
import { Vector4Reader } from "./readers/Vector4Reader.ts";
import { VideoReader } from "./readers/VideoReader.ts";

import { ArrayReader } from "./readers/ArrayReader.ts";
import { DictionaryReader } from "./readers/DictionaryReader.ts";
import { ListReader } from "./readers/ListReader.ts";
import { NullableReader } from "./readers/NullableReader.ts";
import { ReflectiveReader } from "./readers/ReflectiveReader.ts";

export const Readers = {
  "BmFont": BmFontReader,
  "Boolean": BooleanReader,
  "Char": CharReader,
  "Double": DoubleReader,
  "Effect": EffectReader,
  "Enum": EnumReader,
  "Int32": Int32Reader,
  "Point": PointReader,
  "Rectangle": RectangleReader,
  "Single": SingleReader,
  "SpriteFont": SpriteFontReader,
  "String": StringReader,
  "TBin": TBinReader,
  "Texture2D": Texture2DReader,
  "UInt32": UInt32Reader,
  "Vector2": Vector2Reader,
  "Vector3": Vector3Reader,
  "Vector4": Vector4Reader,
  "Video": VideoReader,
};

export const GenericReaders = {
  "Array": ArrayReader,
  "Dictionary": DictionaryReader,
  "List": ListReader,
  "Nullable": NullableReader,
  "Reflective": ReflectiveReader
};

export {
  BmFontReader,
  BooleanReader,
  CharReader,
  DoubleReader,
  EffectReader,
  EnumReader,
  Int32Reader,
  LightweightTexture2DReader,
  PointReader,
  RectangleReader,
  SingleReader,
  SpriteFontReader,
  StringReader,
  TBinReader,
  Texture2DReader,
  UInt32Reader,
  Vector2Reader,
  Vector3Reader,
  Vector4Reader,
  VideoReader,
  ArrayReader,
  DictionaryReader,
  ListReader,
  NullableReader,
  ReflectiveReader
}