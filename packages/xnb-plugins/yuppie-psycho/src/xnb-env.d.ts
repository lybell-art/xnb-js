/// <reference types="@lijspoop/xnb-plugin-std" />

import type * as Readers from "./readers.ts";

declare module "@lijspoop/xnb" {
  interface RegisteredReaders {
    "BitmapFontContent": typeof Readers.BitmapFontContentReader;
    "XmlContent": typeof Readers.XmlContentReader;
  }
}