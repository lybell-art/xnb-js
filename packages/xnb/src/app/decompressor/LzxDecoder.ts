/**
 * @link https://github.com/MonoGame/MonoGame/blob/master/MonoGame.Framework/Content/LzxDecoder.cs
 * @module LzxDecoder
 * @license
 *
 * This file is heavily based on MonoGame's implementation of their LzxDecoder attributed to Ali Scissons
 * which is derived from libmspack by Stuart Cole.
 *
 * (C) 2003-2004 Stuart Caie.
 * (C) 2011 Ali Scissons.
 * (C) 2017 James Stine.
 *
 * The LZX method was created by Johnathan Forbes and Tomi Poutanen, adapted by Microsoft Corporation.
 *
 * 
 * GNU LESSER GENERAL PUBLIC LICENSE version 2.1
 * LzxDecoder is free software; you can redistribute it and/or modify it under
 * the terms of the GNU Lesser General Public License (LGPL) version 2.1 
 *
 * MICROSOFT PUBLIC LICENSE
 * This source code a derivative on LzxDecoder and is subject to the terms of the Microsoft Public License (Ms-PL). 
 *  
 * Redistribution and use in source and binary forms, with or without modification, 
 * is permitted provided that redistributions of the source code retain the above 
 * copyright notices and this file header. 
 *  
 * Additional copyright notices should be appended to the list above. 
 * 
 * For details, see <http://www.opensource.org/licenses/ms-pl.html>.
 *
 *
 * I made the mistake of not including this license years ago. Big thanks to everyone involved and license has now been
 * acknowleded properly as it should have been back in 2017.
 *
 * Resources:
 *
 * cabextract/libmspack - http://http://www.cabextract.org.uk/
 * MonoGame LzxDecoder.cs - https://github.com/MonoGame/MonoGame/blob/master/MonoGame.Framework/Content/LzxDecoder.cs
 *
 */

import type { BufferReader} from "@lijspoop/xnb";
import { Debug, XnbError } from "@lijspoop/xnb-utils";

const MIN_MATCH = 2;
// const MAX_MATCH = 257;
const NUM_CHARS = 256;
const BLOCKTYPE = {
    INVALID: 0,
    VERBATIM: 1,
    ALIGNED: 2,
    UNCOMPRESSED: 3
};
const PRETREE_NUM_ELEMENTS = 20;
const ALIGNED_NUM_ELEMENTS = 8;
const NUM_PRIMARY_LENGTHS = 7;
const NUM_SECONDARY_LENGTHS = 249;

const PRETREE_MAXSYMBOLS = PRETREE_NUM_ELEMENTS;
const PRETREE_TABLEBITS = 6;
const MAINTREE_MAXSYMBOLS = NUM_CHARS + 50 * 8;
const MAINTREE_TABLEBITS = 12;
const LENGTH_MAXSYMBOLS = NUM_SECONDARY_LENGTHS + 1;
const LENGTH_TABLEBITS = 12;
const ALIGNED_MAXSYMBOLS = ALIGNED_NUM_ELEMENTS;
const ALIGNED_TABLEBITS = 7;
// const LENTABLE_SAFETY = 64;

export default class LzxDecoder {
    static position_base: number[] = [];
    static extra_bits: number[] = [];

    public window_size: number;
    public R0: number = 1;
    public R1: number = 1;
    public R2: number = 1;
    public main_elements: number;
    public header_read: boolean = false;
    public block_remaining: number = 0;
    public block_type: number = BLOCKTYPE.INVALID;
    public window_posn: number = 0;

    public pretree_table: number[] = [];
    public pretree_len: number[] = [];
    public aligned_table: number[] = [];
    public aligned_len: number[] = [];
    public length_table: number[] = [];
    public length_len: number[] = [];
    public maintree_table: number[] = [];
    public maintree_len: number[] = [];

    public win: number[] = [];

    constructor(window_bits: number) {
        this.window_size = 1 << window_bits;
        if (window_bits < 15 || window_bits > 21)
            throw new XnbError('Window size out of range!');

        if (LzxDecoder.extra_bits.length === 0) {
            for (let i = 0, j = 0; i <= 50; i += 2) {
                LzxDecoder.extra_bits[i] = LzxDecoder.extra_bits[i + 1] = j;
                if (i !== 0 && j < 17) j++;
            }
        }
        if (LzxDecoder.position_base.length === 0) {
            for (let i = 0, j = 0; i <= 50; i++) {
                LzxDecoder.position_base[i] = j;
                j += 1 << LzxDecoder.extra_bits[i];
            }
        }

        Debug(`Extra Bits:`);
        Debug(JSON.stringify(LzxDecoder.extra_bits));
        Debug(`Position Base:`);
        Debug(JSON.stringify(LzxDecoder.position_base));

        const posn_slots = (window_bits === 21 ? 50 : (window_bits === 20 ? 42 : window_bits << 1));
        this.main_elements = NUM_CHARS + (posn_slots << 3);

        for (let i = 0; i < MAINTREE_MAXSYMBOLS; i++) this.maintree_len[i] = 0;
        for (let i = 0; i < NUM_SECONDARY_LENGTHS; i++) this.length_len[i] = 0;
    }

    public decompress(buffer: BufferReader, frame_size: number, block_size: number): number[] {
        if (!this.header_read) {
            const intel = buffer.readLZXBits(1);
            Debug(`Intel: 0b${intel.toString(2)} = ${intel}`);
            if (intel !== 0)
                throw new XnbError(`Intel E8 Call found, invalid for XNB files.`);
            this.header_read = true;
        }

        let togo = frame_size;
        while (togo > 0) {
            if (this.block_remaining === 0) {
                this.block_type = buffer.readLZXBits(3);
                Debug(`Blocktype: 0b${this.block_type.toString(2).padStart(3,'0')} = ${this.block_type}`);
                const hi = buffer.readLZXBits(16);
                const lo = buffer.readLZXBits(8);
                this.block_remaining = (hi << 8) | lo;
                Debug(`Block Remaining: ${this.block_remaining}`);

                switch (this.block_type) {
                    case BLOCKTYPE.ALIGNED:
                        for (let i = 0; i < 8; i++) this.aligned_len[i] = buffer.readLZXBits(3);
                        this.aligned_table = this.decodeTable(ALIGNED_MAXSYMBOLS, ALIGNED_TABLEBITS, this.aligned_len);
                        /* falls through */
                    case BLOCKTYPE.VERBATIM:
                        this.readLengths(buffer, this.maintree_len, 0, 256);
                        this.readLengths(buffer, this.maintree_len, 256, this.main_elements);
                        this.maintree_table = this.decodeTable(MAINTREE_MAXSYMBOLS, MAINTREE_TABLEBITS, this.maintree_len);
                        this.readLengths(buffer, this.length_len, 0, NUM_SECONDARY_LENGTHS);
                        this.length_table = this.decodeTable(LENGTH_MAXSYMBOLS, LENGTH_TABLEBITS, this.length_len);
                        break;
                    case BLOCKTYPE.UNCOMPRESSED:
                        buffer.align();
                        this.R0 = buffer.readInt32();
                        this.R1 = buffer.readInt32();
                        this.R2 = buffer.readInt32();
                        break;
                    default:
                        throw new XnbError(`Invalid Blocktype Found: ${this.block_type}`);
                }
            }

            let this_run = this.block_remaining;
            while ((this_run = this.block_remaining) > 0 && togo > 0) {
                if (this_run > togo) this_run = togo;
                togo -= this_run;
                this.block_remaining -= this_run;
                this.window_posn &= this.window_size - 1;
                if (this.window_posn + this_run > this.window_size)
                    throw new XnbError('Cannot run outside of window frame.');

                switch (this.block_type) {
                    case BLOCKTYPE.ALIGNED:
                        while (this_run > 0) {
                            let main_element = this.readHuffSymbol(buffer, this.maintree_table, this.maintree_len, MAINTREE_MAXSYMBOLS, MAINTREE_TABLEBITS);
                            if (main_element < NUM_CHARS) {
                                this.win[this.window_posn++] = main_element;
                                this_run--;
                                continue;
                            }
                            main_element -= NUM_CHARS;
                            let length_footer: number;
                            let match_length = main_element & NUM_PRIMARY_LENGTHS;
                            if (match_length === NUM_PRIMARY_LENGTHS) {
                                length_footer = this.readHuffSymbol(buffer, this.length_table, this.length_len, LENGTH_MAXSYMBOLS, LENGTH_TABLEBITS);
                                match_length += length_footer;
                            }
                            match_length += MIN_MATCH;
                            let match_offset = main_element >> 3;
                            if (match_offset > 2) {
                                let extra = LzxDecoder.extra_bits[match_offset];
                                match_offset = LzxDecoder.position_base[match_offset] - 2;
                                if (extra > 3) {
                                    extra -= 3;
                                    const verbatim_bits = buffer.readLZXBits(extra);
                                    match_offset += verbatim_bits << 3;
                                    const aligned_bits = this.readHuffSymbol(buffer, this.aligned_table, this.aligned_len, ALIGNED_MAXSYMBOLS, ALIGNED_TABLEBITS);
                                    match_offset += aligned_bits;
                                } else if (extra === 3) {
                                    match_offset += this.readHuffSymbol(buffer, this.aligned_table, this.aligned_len, ALIGNED_MAXSYMBOLS, ALIGNED_TABLEBITS);
                                } else if (extra > 0) {
                                    match_offset += buffer.readLZXBits(extra);
                                } else {
                                    match_offset = 1;
                                }
                                this.R2 = this.R1;
                                this.R1 = this.R0;
                                this.R0 = match_offset;
                            } else if (match_offset === 0) {
                                match_offset = this.R0;
                            } else if (match_offset === 1) {
                                match_offset = this.R1;
                                this.R1 = this.R0;
                                this.R0 = match_offset;
                            } else {
                                match_offset = this.R2;
                                this.R2 = this.R0;
                                this.R0 = match_offset;
                            }
                            let rundest = this.window_posn;
                            let runsrc: number;
                            this_run -= match_length;
                            if (this.window_posn >= match_offset) {
                                runsrc = rundest - match_offset;
                            } else {
                                runsrc = rundest + (this.window_size - match_offset);
                                let copy_length = match_offset - this.window_posn;
                                if (copy_length < match_length) {
                                    match_length -= copy_length;
                                    this.window_posn += copy_length;
                                    while (copy_length-- > 0)
                                        this.win[rundest++] = this.win[runsrc++];
                                    runsrc = 0;
                                }
                            }
                            this.window_posn += match_length;
                            while (match_length-- > 0)
                                this.win[rundest++] = this.win[runsrc++];
                        }
                        break;
                    case BLOCKTYPE.VERBATIM:
                        while (this_run > 0) {
                            let main_element = this.readHuffSymbol(buffer, this.maintree_table, this.maintree_len, MAINTREE_MAXSYMBOLS, MAINTREE_TABLEBITS);
                            if (main_element < NUM_CHARS) {
                                this.win[this.window_posn++] = main_element;
                                this_run--;
                                continue;
                            }
                            main_element -= NUM_CHARS;
                            let length_footer: number;
                            let match_length = main_element & NUM_PRIMARY_LENGTHS;
                            if (match_length === NUM_PRIMARY_LENGTHS) {
                                length_footer = this.readHuffSymbol(buffer, this.length_table, this.length_len, LENGTH_MAXSYMBOLS, LENGTH_TABLEBITS);
                                match_length += length_footer;
                            }
                            match_length += MIN_MATCH;
                            let match_offset = main_element >> 3;
                            if (match_offset > 2) {
                                if (match_offset !== 3) {
                                    const extra = LzxDecoder.extra_bits[match_offset];
                                    const verbatim_bits = buffer.readLZXBits(extra);
                                    match_offset = LzxDecoder.position_base[match_offset] - 2 + verbatim_bits;
                                } else {
                                    match_offset = 1;
                                }
                                this.R2 = this.R1;
                                this.R1 = this.R0;
                                this.R0 = match_offset;
                            } else if (match_offset === 0) {
                                match_offset = this.R0;
                            } else if (match_offset === 1) {
                                match_offset = this.R1;
                                this.R1 = this.R0;
                                this.R0 = match_offset;
                            } else {
                                match_offset = this.R2;
                                this.R2 = this.R0;
                                this.R0 = match_offset;
                            }
                            let rundest = this.window_posn;
                            let runsrc: number;
                            this_run -= match_length;
                            if (this.window_posn >= match_offset) {
                                runsrc = rundest - match_offset;
                            } else {
                                runsrc = rundest + (this.window_size - match_offset);
                                let copy_length = match_offset - this.window_posn;
                                if (copy_length < match_length) {
                                    match_length -= copy_length;
                                    this.window_posn += copy_length;
                                    while (copy_length-- > 0)
                                        this.win[rundest++] = this.win[runsrc++];
                                    runsrc = 0;
                                }
                            }
                            this.window_posn += match_length;
                            while (match_length-- > 0)
                                this.win[rundest++] = this.win[runsrc++];
                        }
                        break;
                    case BLOCKTYPE.UNCOMPRESSED:
                      {
                        if ((buffer.bytePosition + this_run) > block_size)
                            throw new XnbError('Overrun!' + block_size + ' ' + buffer.bytePosition + ' ' + this_run);
                        const srcBytes = new Uint8Array(buffer.buffer);
                        for (let i = 0; i < this_run; i++)
        this.win[this.window_posn + i] = srcBytes[buffer.bytePosition + i];
                        buffer.bytePosition += this_run;
                        this.window_posn += this_run;
                      }
                      break;
                    default:
                        throw new XnbError('Invalid blocktype specified!');
                }
            }
        }
        if (togo !== 0) throw new XnbError('EOF reached with data left to go.');
        buffer.align();
        const start_window_pos = (this.window_posn === 0) ? this.window_size : this.window_posn - frame_size;
        return this.win.slice(start_window_pos, start_window_pos + frame_size);
    }

    public readLengths(buffer: BufferReader, table: number[], first: number, last: number): number[] {
        for (let i = 0; i < 20; i++) this.pretree_len[i] = buffer.readLZXBits(4);
        this.pretree_table = this.decodeTable(PRETREE_MAXSYMBOLS, PRETREE_TABLEBITS, this.pretree_len);
        for (let i = first; i < last;) {
            let symbol = this.readHuffSymbol(buffer, this.pretree_table, this.pretree_len, PRETREE_MAXSYMBOLS, PRETREE_TABLEBITS);
            if (symbol === 17) {
                let zeros = buffer.readLZXBits(4) + 4;
                while (zeros-- !== 0) table[i++] = 0;
            } else if (symbol === 18) {
                let zeros = buffer.readLZXBits(5) + 20;
                while (zeros-- !== 0) table[i++] = 0;
            } else if (symbol === 19) {
                let same = buffer.readLZXBits(1) + 4;
                symbol = this.readHuffSymbol(buffer, this.pretree_table, this.pretree_len, PRETREE_MAXSYMBOLS, PRETREE_TABLEBITS);
                let val = table[i] - symbol;
                if (val < 0) val += 17;
                while (same-- !== 0) table[i++] = val;
            } else {
                let val = table[i] - symbol;
                if (val < 0) val += 17;
                table[i++] = val;
            }
        }
        return table;
    }

    public decodeTable(symbols: number, bits: number, length: number[]): number[] {
        const table: number[] = [];
        let pos = 0;
        let table_mask = 1 << bits;
        let bit_mask = table_mask >> 1;
        for (let bit_num = 1; bit_num <= bits; bit_num++) {
            for (let symbol = 0; symbol < symbols; symbol++) {
                if (length[symbol] === bit_num) {
                    let leaf = pos;
                    if ((pos += bit_mask) > table_mask) {
                        throw new XnbError('Overrun table!');
                    }
                    let fill = bit_mask;
                    while (fill-- > 0) table[leaf++] = symbol;
                }
            }
            bit_mask >>= 1;
        }
        if (pos === table_mask) return table;
        for (let symbol = pos; symbol < table_mask; symbol++) table[symbol] = 0xFFFF;
        let next_symbol = ((table_mask >> 1) < symbols) ? symbols : (table_mask >> 1);
        pos <<= 16;
        table_mask <<= 16;
        bit_mask = 1 << 15;
        for (let bit_num = bits + 1; bit_num <= 16; bit_num++) {
            for (let symbol = 0; symbol < symbols; symbol++) {
                if (length[symbol] !== bit_num) continue;
                let leaf = pos >> 16;
                for (let fill = 0; fill < (bit_num - bits); fill++) {
                    if (table[leaf] === 0xFFFF) {
                        table[(next_symbol << 1)] = 0xFFFF;
                        table[(next_symbol << 1) + 1] = 0xFFFF;
                        table[leaf] = next_symbol++;
                    }
                    leaf = table[leaf] << 1;
                    if ((pos >> (15 - fill)) & 1) leaf++;
                }
                table[leaf] = symbol;
                if ((pos += bit_mask) > table_mask) throw new XnbError('Overrun table during decoding.');
            }
            bit_mask >>= 1;
        }
        if (pos === table_mask) return table;
        throw new XnbError('Decode table did not reach table mask.');
    }

    public readHuffSymbol(buffer: BufferReader, table: number[], length: number[], symbols: number, bits: number): number {
        const bit = buffer.peekLZXBits(32) >>> 0;
        let i = table[buffer.peekLZXBits(bits)];
        if (i >= symbols) {
            let j = 1 << (32 - bits);
            do {
                j >>= 1;
                i <<= 1;
                i |= (bit & j) !== 0 ? 1 : 0;
                if (j === 0) return 0;
            } while ((i = table[i]) >= symbols);
        }
        buffer.bitPosition += length[i];
        return i;
    }

    set RRR(X: number) {
        if (this.R0 !== X && this.R1 !== X && this.R2 !== X) {
            this.R2 = this.R1;
            this.R1 = this.R0;
            this.R0 = X;
        } else if (this.R1 === X) {
            const R1 = this.R1;
            this.R1 = this.R0;
            this.R0 = R1;
        } else if (this.R2 === X) {
            const R2 = this.R2;
            this.R2 = this.R0;
            this.R0 = R2;
        }
    }
}