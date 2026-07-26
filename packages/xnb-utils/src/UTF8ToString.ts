const UTF8_FIRST_BITES: number[] = [0xC0, 0xE0, 0xF0];
const UTF8_SECOND_BITES: number = 0x80;
const UTF8_MASK: number = 0b111111;

const UTF16_BITES: number[] = [0xD800, 0xDC00];
const UTF16_MASK: number = 0b1111111111;

export function UTF8Encode(code: number): number[] {
    if (code < 0x80) return [code];
    if (code < 0x800) return [
        UTF8_FIRST_BITES[0] | (code >> 6),
        UTF8_SECOND_BITES | (code & UTF8_MASK)
    ];
    if (code < 0x10000) return [
        UTF8_FIRST_BITES[1] | (code >> 12),
        UTF8_SECOND_BITES | ((code >> 6) & UTF8_MASK),
        UTF8_SECOND_BITES | (code & UTF8_MASK)
    ];
    return [
        UTF8_FIRST_BITES[2] | (code >> 18),
        UTF8_SECOND_BITES | ((code >> 12) & UTF8_MASK),
        UTF8_SECOND_BITES | ((code >> 6) & UTF8_MASK),
        UTF8_SECOND_BITES | (code & UTF8_MASK)
    ];
}

export function UTF16Encode(code: number): number[] {
    if (code < 0xFFFF) return [code];
    code -= 0x10000;
    return [
        UTF16_BITES[0] | ((code >> 10) & UTF16_MASK),
        UTF16_BITES[1] | (code & UTF16_MASK)
    ];
}

export function UTF8Decode(codeSet: number | number[]): number {
    if (typeof codeSet === "number") codeSet = [codeSet];
    if (!codeSet?.length) throw new Error("Invalid codeset!");
    const range = codeSet.length;
    if (range === 1) return codeSet[0];
    if (range === 2) return ((codeSet[0] ^ UTF8_FIRST_BITES[0]) << 6) + (codeSet[1] ^ UTF8_SECOND_BITES);
    if (range === 3) {
        return (((codeSet[0] ^ UTF8_FIRST_BITES[1]) << 12) +
            ((codeSet[1] ^ UTF8_SECOND_BITES) << 6) +
            (codeSet[2] ^ UTF8_SECOND_BITES));
    }
    return (((codeSet[0] ^ UTF8_FIRST_BITES[2]) << 18) +
        ((codeSet[1] ^ UTF8_SECOND_BITES) << 12) +
        ((codeSet[2] ^ UTF8_SECOND_BITES) << 6) +
        (codeSet[3] ^ UTF8_SECOND_BITES));
}

export function UTF16Decode(codeSet: number | number[]): number {
    if (typeof codeSet === "number") codeSet = [codeSet];
    if (!codeSet?.length) throw new Error("Invalid codeset!");
    if (codeSet.length === 1) return codeSet[0];
    return ((codeSet[0] & UTF16_MASK) << 10) + (codeSet[1] & UTF16_MASK) + 0x10000;
}

export function stringToUnicode(str: string): number[] {
    const utf16Map = Array.from({ length: str.length }, (_, i) => str.charCodeAt(i));
    const result: number[] = [];
    let index = 0;
    while (index < str.length) {
        let code = utf16Map[index];
        if ((UTF16_BITES[0] & code) !== UTF16_BITES[0]) {
            result.push(code);
            index++;
        } else {
            result.push(UTF16Decode(utf16Map.slice(index, index + 2)));
            index += 2;
        }
    }
    return result;
}

export function UTF8ToUnicode(codes: ArrayBuffer | Uint8Array | number[]): number[] {
    const dataArray = (codes instanceof ArrayBuffer) ? new Uint8Array(codes) : codes as Uint8Array | number[];
    const result: number[] = [];
    let index = 0;
    while (index < dataArray.length) {
        let headerCode = dataArray[index];
        if ((headerCode & 0x80) === 0) {
            result.push(headerCode);
            index++;
        } else if (headerCode < UTF8_FIRST_BITES[1]) {
            result.push(UTF8Decode(Array.from(dataArray.slice(index, index + 2))));
            index += 2;
        } else if (headerCode < UTF8_FIRST_BITES[2]) {
            result.push(UTF8Decode(Array.from(dataArray.slice(index, index + 3))));
            index += 3;
        } else {
            result.push(UTF8Decode(Array.from(dataArray.slice(index, index + 4))));
            index += 4;
        }
    }
    return result;
}

export function UnicodeToUTF8(unicodeArr: number[]): number[] {
    const result: number[] = [];
    for (let code of unicodeArr) {
        result.push(...UTF8Encode(code));
    }
    return result;
}

export function UnicodeToString(unicodeArr: number[]): string {
    const result: number[] = [];
    for (let code of unicodeArr) {
        result.push(...UTF16Encode(code));
    }
    const blockSize = 32768;
    let resultStr = "";
    for (let i = 0; i < result.length / blockSize; i++) {
        resultStr += String.fromCharCode(...result.slice(i * blockSize, (i + 1) * blockSize));
    }
    return resultStr;
}

export function stringToUTF8(str: string): number[] {
    return UnicodeToUTF8(stringToUnicode(str));
}

export function UTF8ToString(utf8Array: ArrayBuffer | Uint8Array | number[]): string {
    return UnicodeToString(UTF8ToUnicode(utf8Array));
}

export function UTF8Length(str: string): number {
    const codes = stringToUnicode(str);
    return codes.reduce((sum, unicode) => {
        if (unicode < 0x80) return sum + 1;
        if (unicode < 0x800) return sum + 2;
        if (unicode < 0x10000) return sum + 3;
        return sum + 4;
    }, 0);
}

export default { UTF8Encode, UTF16Encode, UTF8Decode, UTF16Decode, stringToUnicode, UTF8ToUnicode, UnicodeToUTF8, UnicodeToString, stringToUTF8, UTF8ToString, UTF8Length };
