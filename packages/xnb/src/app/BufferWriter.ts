import { stringToUTF8 } from "@lijspoop/xnb-utils";

export class BufferWriter {
    private _buffer: ArrayBuffer;
    private _dataView: DataView;
    public bytePosition: number;

    constructor(size: number = 2048) {
        this._buffer = new ArrayBuffer(size);
        this._dataView = new DataView(this._buffer);
        this.bytePosition = 0;
    }

    get buffer(): ArrayBuffer {
        return this._buffer;
    }

    private reconnectDataView(): void {
        this._dataView = new DataView(this._buffer);
    }

    public trim(pending: boolean = false): void {
        this._buffer = this.buffer.slice(0, this.bytePosition);
        if (!pending) this.reconnectDataView();
    }

    public alloc(bytes: number): this {
        if (this._buffer.byteLength <= this.bytePosition + bytes) {
            const newSize = Math.max(this._buffer.byteLength * 2, this.bytePosition + bytes);
            const newBuf = new ArrayBuffer(newSize);
            const newView = new DataView(newBuf);
            new Uint8Array(newBuf).set(new Uint8Array(this._buffer));
            this._buffer = newBuf;
            this._dataView = newView;
        }
        return this;
    }

    public concat(buffer: ArrayBuffer | Uint8Array): void {
        const src = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
        const newPosition = this.bytePosition + src.length;
        this.alloc(src.length);
        // быстрое копирование
        new Uint8Array(this._buffer).set(src, this.bytePosition);
        this.bytePosition = newPosition;
        this.trim();
    }

    public write(bytes: ArrayLike<number> | ArrayBuffer): void {
        const src = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes as ArrayLike<number>);
        const newPosition = this.bytePosition + src.length;
        this.alloc(src.length);
        new Uint8Array(this._buffer).set(src, this.bytePosition);
        this.bytePosition = newPosition;
    }

    public writeString(str: string): void {
        const utf8Data = stringToUTF8(str);
        this.write(utf8Data);
    }

    public writeByte(byte: number): void {
        this.alloc(1);
        this._dataView.setUint8(this.bytePosition, byte);
        this.bytePosition++;
    }

    public writeInt(number: number): void {
        this.alloc(1);
        this._dataView.setInt8(this.bytePosition, number);
        this.bytePosition++;
    }

    public writeUInt(number: number): void {
        this.alloc(1);
        this._dataView.setUint8(this.bytePosition, number);
        this.bytePosition++;
    }

    public writeInt16(number: number): void {
        this.alloc(2);
        this._dataView.setInt16(this.bytePosition, number, true);
        this.bytePosition += 2;
    }

    public writeUInt16(number: number): void {
        this.alloc(2);
        this._dataView.setUint16(this.bytePosition, number, true);
        this.bytePosition += 2;
    }

    public writeInt32(number: number): void {
        this.alloc(4);
        this._dataView.setInt32(this.bytePosition, number, true);
        this.bytePosition += 4;
    }

    public writeUInt32(number: number): void {
        this.alloc(4);
        this._dataView.setUint32(this.bytePosition, number, true);
        this.bytePosition += 4;
    }

    public writeSingle(number: number): void {
        this.alloc(4);
        this._dataView.setFloat32(this.bytePosition, number, true);
        this.bytePosition += 4;
    }

    public writeDouble(number: number): void {
        this.alloc(8);
        this._dataView.setFloat64(this.bytePosition, number, true);
        this.bytePosition += 8;
    }

    public write7BitNumber(number: number): void {
        this.alloc(2);
        do {
            let byte = number & 0x7F;
            number = number >> 7;
            if (number) byte |= 0x80;
            this._dataView.setUint8(this.bytePosition, byte);
            this.bytePosition++;
        } while (number);
    }
}

export default BufferWriter;