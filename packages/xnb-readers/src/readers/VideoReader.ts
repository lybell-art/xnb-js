import type { App } from "@lijspoop/xnb";
import { BaseReader, Int32Reader, SingleReader, StringReader } from "@lijspoop/xnb-readers";

export class VideoReader extends BaseReader {
  static override isTypeOf(type: string): boolean {
    return type === "Microsoft.Xna.Framework.Content.VideoReader";
  }

  override read(buffer: App.BufferReader) {
    const int32Reader = new Int32Reader();
    const singleReader = new SingleReader();
    const stringReader = new StringReader();

    const fileName = stringReader.read(buffer);
    const duration = int32Reader.read(buffer);
    const width = int32Reader.read(buffer);
    const height = int32Reader.read(buffer);
    const framesPerSecond = singleReader.read(buffer);
    const videoSoundtrackType = int32Reader.read(buffer);

    const meta = {
      fileName,
      duration,
      width,
      height,
      framesPerSecond,
      videoSoundtrackType,
    };

    const jsonString = JSON.stringify(meta, null, 2);

    return {
      export: {
        type: "JSON",
        data: jsonString,
      },
    };
  }

  override write(): void {
    throw new Error("VideoReader.write not implemented");
  }

  override isValueType(): boolean {
    return false;
  }
}

export default VideoReader;
