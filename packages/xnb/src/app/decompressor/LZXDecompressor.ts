import { App } from "../../core.ts";
import { Debug, XnbError } from "@lijspoop/xnb-utils";
import Lzx from "./Lzx.ts";

export class Presser {
    static decompress(buffer: App.BufferReader, compressedTodo: number, decompressedTodo: number): ArrayBuffer {
        let pos = 0;
        let block_size: number;
        let frame_size: number;
        const lzx = new Lzx(16);
        const decompressed = new App.BufferWriter(decompressedTodo);
        let z = 0;
        while (pos < compressedTodo) {
            const flag = buffer.readByte();
            if (flag === 0xFF) {
                frame_size = buffer.readLZXInt16();
                block_size = buffer.readLZXInt16();
                pos += 5;
            } else {
                buffer.seek(-1);
                block_size = buffer.readLZXInt16();
                frame_size = 0x8000;
                pos += 2;
            }
            if (block_size === 0 || frame_size === 0) break;
            if (block_size > 0x10000 || frame_size > 0x10000)
                throw new XnbError('Invalid size read in compression content.');
            Debug(`Block Size: ${block_size}, Frame Size: ${frame_size}`);
            decompressed.write(lzx.decompress(buffer, frame_size, block_size));
            pos += block_size;
        }
        console.log('File has been successfully decompressed!');
        decompressed.trim();
        return decompressed.buffer;
    }
}

export default Presser;