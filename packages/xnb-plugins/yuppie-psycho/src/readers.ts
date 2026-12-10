// export { BooleanReader, EffectReader, Int32Reader, SingleReader, StringReader, Texture2DReader, VideoReader } from "@lijspoop/xnb-plugin-std";

import { BitmapFontContentReader } from './readers/BitmapFontContentReader.ts';
import { XmlContentReader } from './readers/XmlContentReader.ts';

export { BitmapFontContentReader, XmlContentReader };

export const readers = {
	'BitmapFontContent': BitmapFontContentReader,
	'XmlContent': XmlContentReader,
};

export default readers;
