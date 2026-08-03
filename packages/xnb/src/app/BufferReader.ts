import { UTF8ToString } from "@lijspoop/xnb-utils";

const LITTLE_ENDIAN = true;
const BIG_ENDIAN = false;

export class BufferReader {
    private _endianus: boolean;
    private _buffer: ArrayBuffer;
    private _dataView: DataView;
    private _offset: number;
    private _bitOffset: number;

    constructor(buffer: ArrayBuffer, endianus: boolean = LITTLE_ENDIAN) {
        this._endianus = endianus;
        this._buffer = buffer.slice();
        this._dataView = new DataView(this._buffer);
        this._offset = 0;
        this._bitOffset = 0;
    }

    public seek(index: number, origin: number = this._offset): number {
        const offset = this._offset;
        this._offset = Math.max(origin + Number.parseInt(index.toString()), 0);
        if (this._offset < 0 || this._offset > this._buffer.byteLength)
            throw new RangeError(`Buffer seek out of bounds! ${this._offset} ${this._buffer.byteLength}`);
        return this._offset - offset;
    }

    get bytePosition(): number {
        return Number.parseInt(this._offset.toString());
    }
    set bytePosition(value: number) {
        this._offset = value;
    }

    get bitPosition(): number {
        return Number.parseInt(this._bitOffset.toString());
    }
    set bitPosition(offset: number) {
        if (offset < 0) offset = 16 - offset;
        this._bitOffset = offset % 16;
        const byteSeek = ((offset - (Math.abs(offset) % 16)) / 16) * 2;
        this.seek(byteSeek);
    }

    get size(): number {
        return this._buffer.byteLength;
    }

    get buffer(): ArrayBuffer {
        return this._buffer;
    }

    public copyFrom(buffer: ArrayBuffer | Uint8Array, targetIndex: number = 0, sourceIndex: number = 0, length: number = buffer.byteLength): void {
        const sourceView = new Uint8Array(buffer);
        const isOverflow = this._buffer.byteLength < length + targetIndex;
        let targetBuffer = this._buffer;
        let targetView = this._dataView;
        if (isOverflow) {
            targetBuffer = new ArrayBuffer(this._buffer.byteLength + (length + targetIndex - this._buffer.byteLength));
            targetView = new DataView(targetBuffer);
            for (let i = 0; i < this._buffer.byteLength; i++) {
                targetView.setUint8(i, this._dataView.getUint8(i));
            }
        }
        for (let i = sourceIndex, j = targetIndex; i < length; i++, j++) {
            targetView.setUint8(j, sourceView[i]);
        }
        if (isOverflow) {
            this._buffer = targetBuffer;
            this._dataView = targetView;
        }
    }

    public read(count: number): ArrayBuffer | Uint8Array {
        const buffer = this._buffer.slice(this._offset, this._offset + count);
        this.seek(count);
        return buffer;
    }

    public readByte(): number {
        return this.readUInt();
    }

    public readInt(): number {
        const value = this._dataView.getInt8(this._offset);
        this.seek(1);
        return value;
    }

    public readUInt(): number {
        const value = this._dataView.getUint8(this._offset);
        this.seek(1);
        return value;
    }

    public readUInt16(): number {
        const value = this._dataView.getUint16(this._offset, this._endianus);
        this.seek(2);
        return value;
    }

    public readUInt32(): number {
        const value = this._dataView.getUint32(this._offset, this._endianus);
        this.seek(4);
        return value;
    }

    public readInt16(): number {
        const value = this._dataView.getInt16(this._offset, this._endianus);
        this.seek(2);
        return value;
    }

    public readInt32(): number {
        const value = this._dataView.getInt32(this._offset, this._endianus);
        this.seek(4);
        return value;
    }

    public readSingle(): number {
        const value = this._dataView.getFloat32(this._offset, this._endianus);
        this.seek(4);
        return value;
    }

    public readDouble(): number {
        const value = this._dataView.getFloat64(this._offset, this._endianus);
        this.seek(8);
        return value;
    }

    public readString(count: number = -1): string {
        const chars: number[] = [];
        // const startOffset = this._offset;
        if (count === -1) {
            while (this.peekByte() !== 0x0) {
                chars.push(this.readByte());
            }
        } else {
            for (let i = 0; i < count; i++) {
                chars.push(this.readByte());
            }
        }
        return UTF8ToString(chars);
    }

    public peek(count: number): ArrayBuffer {
        const buffer = this.read(count);
        this.seek(-count);
        return buffer as ArrayBuffer;
    }

    public peekByte(): number {
        return this.peekUInt();
    }

    public peekInt(): number {
        return this._dataView.getInt8(this._offset);
    }

    public peekUInt(): number {
        return this._dataView.getUint8(this._offset);
    }

    public peekUInt16(): number {
        return this._dataView.getUint16(this._offset, this._endianus);
    }

    public peekUInt32(): number {
        return this._dataView.getUint32(this._offset, this._endianus);
    }

    public peekInt16(): number {
        return this._dataView.getInt16(this._offset, this._endianus);
    }

    public peekInt32(): number {
        return this._dataView.getInt32(this._offset, this._endianus);
    }

    public peekSingle(): number {
        return this._dataView.getFloat32(this._offset, this._endianus);
    }

    public peekDouble(): number {
        return this._dataView.getFloat64(this._offset, this._endianus);
    }

    public peekString(count: number = 0): string {
        const chars: number[] = [];
        const startOffset = this._offset;
        if (count === 0) {
            while (this.peekByte() !== 0x0) {
                chars.push(this.readByte());
            }
        } else {
            for (let i = 0; i < count; i++) {
                chars.push(this.readByte());
            }
        }
        this.bytePosition = startOffset;
        return UTF8ToString(chars);
    }

    public read7BitNumber(): number {
        let result = 0;
        let bitsRead = 0;
        let value: number;
        do {
            value = this.readByte();
            result |= (value & 0x7F) << bitsRead;
            bitsRead += 7;
        } while (value & 0x80);
        return result;
    }

    public readLZXBits(bits: number): number {
        let bitsLeft = bits;
        let read = 0;
        while (bitsLeft > 0) {
            const peek = this._dataView.getUint16(this._offset, true);
            const bitsInFrame = Math.min(Math.max(bitsLeft, 0), 16 - this.bitPosition);
            const offset = 16 - this.bitPosition - bitsInFrame;
            const value = (peek & ((1 << bitsInFrame) - 1) << offset) >>> offset;
            bitsLeft -= bitsInFrame;
            this.bitPosition += bitsInFrame;
            read |= value << bitsLeft;
        }
        return read;
    }

    public peekLZXBits(bits: number): number {
        const bitPosition = this.bitPosition;
        const bytePosition = this.bytePosition;
        const read = this.readLZXBits(bits);
        this.bitPosition = bitPosition;
        this.bytePosition = bytePosition;
        return read;
    }

    public readLZXInt16(seek: boolean = true): number {
        const lsB = this.readByte();
        const msB = this.readByte();
        if (!seek) this.seek(-2);
        return (lsB << 8) | msB;
    }

    public align(): void {
        if (this.bitPosition > 0) {
            this.bitPosition += 16 - this.bitPosition;
        }
    }
}

export default BufferReader;