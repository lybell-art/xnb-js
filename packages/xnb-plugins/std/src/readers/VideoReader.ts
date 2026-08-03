import type { ReaderDefinitionBase } from "@lijspoop/xnb";

export interface VideoContent {
  export: {
    type: "json";
    data: string;
  };
}

export const VideoReader = {
  type: "Video",
  isValueType: false,
  fullTypes: ["Microsoft.Xna.Framework.Content.VideoReader"],
  read(buffer) {
    // Каждое поле предваряется 7-битным индексом ридера (даже для value-типов, т.к. формат рефлективный)
    buffer.read7BitNumber();
    const fileNameLength = buffer.read7BitNumber();
    const fileName = buffer.readString(fileNameLength);

    buffer.read7BitNumber();
    const duration = buffer.readInt32();

    buffer.read7BitNumber();
    const width = buffer.readInt32();

    buffer.read7BitNumber();
    const height = buffer.readInt32();

    buffer.read7BitNumber()
    const framesPerSecond = buffer.readSingle();

    buffer.read7BitNumber();
    const videoSoundtrackType = buffer.readInt32();

    const meta = {
      fileName,
      duration,
      width,
      height,
      framesPerSecond,
      videoSoundtrackType,
    };

    return {
      export: {
        type: "json",
        data: JSON.stringify(meta, null, '\t'),
      },
    };
  },
  write() {
    throw new Error("VideoReader.write not implemented");
  },
} satisfies ReaderDefinitionBase<VideoContent>;

export default VideoReader;