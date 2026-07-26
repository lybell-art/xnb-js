/**
 * Утилиты для LZ4 (хэширование, чтение/запись чисел).
 * Основано на https://github.com/Benzinga/lz4js/
 */
export default class LZ4Utils {
    static hashU32(a: number): number {
        a = a | 0;
        a = a + 2127912214 + (a << 12) | 0;
        a = a ^ -949894596 ^ a >>> 19;
        a = a + 374761393 + (a << 5) | 0;
        a = a + -744332180 ^ a << 9;
        a = a + -42973499 + (a << 3) | 0;
        return a ^ -1252372727 ^ a >>> 16 | 0;
    }

    static readU64(b: Uint8Array, n: number): number {
        let x = 0;
        x |= b[n++] << 0;
        x |= b[n++] << 8;
        x |= b[n++] << 16;
        x |= b[n++] << 24;
        x |= b[n++] << 32;
        x |= b[n++] << 40;
        x |= b[n++] << 48;
        x |= b[n++] << 56;
        return x;
    }

    static readU32(b: Uint8Array, n: number): number {
        let x = 0;
        x |= b[n++] << 0;
        x |= b[n++] << 8;
        x |= b[n++] << 16;
        x |= b[n++] << 24;
        return x;
    }

    static writeU32(b: Uint8Array, n: number, x: number): void {
        b[n++] = (x >> 0) & 0xff;
        b[n++] = (x >> 8) & 0xff;
        b[n++] = (x >> 16) & 0xff;
        b[n++] = (x >> 24) & 0xff;
    }

    static imul(a: number, b: number): number {
        const ah = a >>> 16;
        const al = a & 65535;
        const bh = b >>> 16;
        const bl = b & 65535;
        return (al * bl + (ah * bl + al * bh) << 16) | 0;
    }
}