export * from "./readers.ts"

import { Readers, GenericReaders } from "./readers.ts"

export default { readers: Readers, genericReaders: GenericReaders };

import type {
  ArrayReader,
  BmFontReader,
  BooleanReader,
  CharReader,
  DictionaryReader,
  DoubleReader,
  EffectReader,
  EnumReader,
  Int32Reader,
  ListReader,
  NullableReader,
  PointReader,
  RectangleReader,
  ReflectiveReader,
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
} from "./readers.ts";

declare module "@lijspoop/xnb" {
  interface RegisteredReaders {
    BmFont: typeof BmFontReader;
    Boolean: typeof BooleanReader;
    Char: typeof CharReader;
    Double: typeof DoubleReader;
    Effect: typeof EffectReader;
    Enum: typeof EnumReader;
    Int32: typeof Int32Reader;
    Point: typeof PointReader;
    Rectangle: typeof RectangleReader;
    Single: typeof SingleReader;
    SpriteFont: typeof SpriteFontReader,
    String: typeof StringReader;
    TBin: typeof TBinReader,
    Texture2D: typeof Texture2DReader;
    UInt32: typeof UInt32Reader;
    Vector2: typeof Vector2Reader,
    Vector3: typeof Vector3Reader,
    Vector4: typeof Vector4Reader,
    Video: typeof VideoReader;
  }

  interface RegisteredGenericReaders {
    Array: typeof ArrayReader;
    Dictionary: typeof DictionaryReader;
    List: typeof ListReader;
    Nullable: typeof NullableReader;
    Reflective: typeof ReflectiveReader,
  }
}
