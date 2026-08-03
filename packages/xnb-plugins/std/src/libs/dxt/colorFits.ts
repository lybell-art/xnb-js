/* -----------------------------------------------------------------------------
	Copyright (c) 2006 Simon Brown                          si@sjbrown.co.uk
	Copyright (c) 2007 Ignacio Castano                   icastano@nvidia.com
	Permission is hereby granted, free of charge, to any person obtaining
	a copy of this software and associated documentation files (the 
	"Software"), to	deal in the Software without restriction, including
	without limitation the rights to use, copy, modify, merge, publish,
	distribute, sublicense, and/or sell copies of the Software, and to 
	permit persons to whom the Software is furnished to do so, subject to 
	the following conditions:
	The above copyright notice and this permission notice shall be included
	in all copies or substantial portions of the Software.
	THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
	OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF 
	MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
	IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY 
	CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, 
	TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE 
	SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
	-------------------------------------------------------------------------- */

import {
  kDxt1,
  kColourIterativeClusterFit,
  kColourMetricPerceptual, kWeightColourByAlpha
} from "./constant.ts";
import { Vec3, Vec4, computePCA } from "./math.ts";
import { type ColorLookupEntry, lookup_5_3, lookup_6_3, lookup_5_4, lookup_6_4 } from "./lookup.ts";
import { writeColourBlock3, writeColourBlock4 } from "./colorBlock.ts";


type WriteBlockFn = (start: Vec3, end: Vec3, indices: Uint8Array) => void;

class ColorSet {
  readonly flags: number;
  private _count = 0;
  private _transparent = false;
  private readonly _remap: number[] = [];
  private readonly _weights: number[] = [];
  private readonly _points: Vec3[] = [];

  constructor(rgba: Uint8Array, mask: number, flags: number) {
    this.flags = flags;
    const isDxt1 = (flags & kDxt1) !== 0;
    const weightByAlpha = (flags & kWeightColourByAlpha) !== 0;

    for (let i = 0; i < 16; i++) {
      const bit = 1 << i;
      if ((mask & bit) === 0) {
        this._remap[i] = -1;
        continue;
      }

      if (isDxt1 && rgba[4 * i + 3] < 128) {
        this._remap[i] = -1;
        this._transparent = true;
        continue;
      }

      let matched = false;
      for (let j = 0; j < i; j++) {
        const oldbit = 1 << j;
        if (
          (mask & oldbit) !== 0 &&
          rgba[4 * i] === rgba[4 * j] &&
          rgba[4 * i + 1] === rgba[4 * j + 1] &&
          rgba[4 * i + 2] === rgba[4 * j + 2] &&
          (!isDxt1 || rgba[4 * j + 3] >= 128)
        ) {
          const index = this._remap[j];
          const w = (rgba[4 * i + 3] + 1) / 256;
          this._weights[index] += weightByAlpha ? w : 1;
          this._remap[i] = index;
          matched = true;
          break;
        }
      }

      if (!matched) {
        const r = rgba[4 * i] / 255;
        const g = rgba[4 * i + 1] / 255;
        const b = rgba[4 * i + 2] / 255;
        const a = (rgba[4 * i + 3] + 1) / 256;
        this._points[this._count] = new Vec3(r, g, b);
        this._weights[this._count] = weightByAlpha ? a : 1;
        this._remap[i] = this._count;
        this._count++;
      }
    }

    for (let i = 0; i < this._count; i++) {
      this._weights[i] = Math.sqrt(this._weights[i]);
    }
  }

  get transparent(): boolean { return this._transparent; }
  get count(): number { return this._count; }
  get points(): readonly Vec3[] { return this._points; }
  get weights(): readonly number[] { return this._weights; }

  /** Все неиспользуемые пиксели получают индекс 3, остальные — singleIndex. */
  remapIndicesSingle(singleIndex: number, target: Uint8Array): void {
    const src = this._remap;
    for (let i = 0; i < 16; i++) {
      target[i] = src[i] === -1 ? 3 : singleIndex;
    }
  }

  /** Преобразует внутреннюю карту индексов через indexMap. */
  remapIndices(indexMap: Uint8Array, target: Uint8Array): void {
    const src = this._remap;
    for (let i = 0; i < 16; i++) {
      target[i] = src[i] === -1 ? 3 : indexMap[src[i]];
    }
  }
}

abstract class ColorFit {
  readonly colors: ColorSet;
  readonly flags: number;

  constructor(colorSet: ColorSet) {
    this.colors = colorSet;
    this.flags = colorSet.flags;
  }

  compress(result: Uint8Array, offset: number): void {
    const isDxt1 = (this.flags & kDxt1) !== 0;
    if (isDxt1) {
      this.compress3(result, offset);
      if (!this.colors.transparent) this.compress4(result, offset);
    } else {
      this.compress4(result, offset);
    }
  }

  abstract compress3(result: Uint8Array, offset: number): void;
  abstract compress4(result: Uint8Array, offset: number): void;
}

class SingleColourFit extends ColorFit {
  private readonly color: [number, number, number];
  private start = new Vec3();
  private end = new Vec3();
  private index = 0;
  private error = Infinity;
  private bestError = Infinity;

  constructor(colorSet: ColorSet) {
    super(colorSet);
    this.color = colorSet.points[0].colorInt;
  }

  private compressBase(
    lookups: [ColorLookupEntry, ColorLookupEntry, ColorLookupEntry],
    saveFunc: WriteBlockFn
  ): void {
    this.computeEndPoints(lookups);
    if (this.error < this.bestError) {
      const indices = new Uint8Array(16);
      this.colors.remapIndicesSingle(this.index, indices);
      saveFunc(this.start, this.end, indices);
      this.bestError = this.error;
    }
  }

  override compress3(result: Uint8Array, offset: number): void {
    this.compressBase([lookup_5_3, lookup_6_3, lookup_5_3], (s, e, i) =>
      writeColourBlock3(s, e, i, result, offset)
    );
  }

  override compress4(result: Uint8Array, offset: number): void {
    this.compressBase([lookup_5_4, lookup_6_4, lookup_5_4], (s, e, i) =>
      writeColourBlock4(s, e, i, result, offset)
    );
  }

  private computeEndPoints(
    lookups: [ColorLookupEntry, ColorLookupEntry, ColorLookupEntry]
  ): void {
    this.error = Infinity;
    const srcChannels: number[][] = [[], [], []];

    for (let index = 0; index < 2; index++) {
      let err = 0;
      for (let ch = 0; ch < 3; ch++) {
        const entry = lookups[ch][this.color[ch]][index];
        srcChannels[ch] = entry;
        err += entry[2] ** 2;
      }
      if (err < this.error) {
        this.start.set(
          srcChannels[0][0] / 31,
          srcChannels[1][0] / 63,
          srcChannels[2][0] / 31,
        );
        this.end.set(
          srcChannels[0][1] / 31,
          srcChannels[1][1] / 63,
          srcChannels[2][1] / 31,
        );
        this.index = 2 * index;
        this.error = err;
      }
    }
  }
}

class RangeFit extends ColorFit {
  private readonly metric: Vec3;
  private start: Vec3;
  private end: Vec3;
  private bestError = Infinity;

  constructor(colorSet: ColorSet) {
    super(colorSet);
    this.metric = new Vec3(1);
    if ((this.flags & kColourMetricPerceptual) !== 0) {
      this.metric.set(0.2126, 0.7152, 0.0722);
    }
    this.start = new Vec3();
    this.end = new Vec3();
    this.computePoints();
  }

  private compressBase(codes: Vec3[], saveFunc: WriteBlockFn): void {
    const { points: values } = this.colors;
    let error = 0;
    const closest: number[] = [];

    for (const color of values) {
      let minDist = Infinity;
      let idx = 0;
      for (let j = 0; j < codes.length; j++) {
        const dist = Vec3.sub(color, codes[j]).multVector(this.metric).lengthSq;
        if (dist < minDist) {
          minDist = dist;
          idx = j;
        }
      }
      error += minDist;
      closest.push(idx);
    }

    if (error < this.bestError) {
      const indices = new Uint8Array(16);
      this.colors.remapIndices(new Uint8Array(closest), indices);
      saveFunc(this.start, this.end, indices);
      this.bestError = error;
    }
  }

  override compress3(result: Uint8Array, offset: number): void {
    this.compressBase(
      [this.start.clone(), this.end.clone(), Vec3.interpolate(this.start, this.end, 0.5)],
      (s, e, i) => writeColourBlock3(s, e, i, result, offset),
    );
  }

  override compress4(result: Uint8Array, offset: number): void {
    this.compressBase(
      [
        this.start.clone(),
        this.end.clone(),
        Vec3.interpolate(this.start, this.end, 1 / 3),
        Vec3.interpolate(this.start, this.end, 2 / 3),
      ],
      (s, e, i) => writeColourBlock4(s, e, i, result, offset),
    );
  }

  private computePoints(): void {
    const { count, points: values, weights } = this.colors;
    if (count === 0) return;

    const principle = computePCA(values, weights);
    let start = values[0];
    let end = values[0];
    let min = Vec3.dot(start, principle);
    let max = min;

    for (let i = 1; i < count; i++) {
      const v = Vec3.dot(values[i], principle);
      if (v < min) { min = v; start = values[i]; }
      if (v > max) { max = v; end = values[i]; }
    }

    this.start = start.clampGrid().clone();
    this.end = end.clampGrid().clone();
  }
}

class ClusterFit extends ColorFit {
  private readonly metric: Vec4;
  private readonly principle: Vec3;
  private readonly order: Uint8Array;
  private readonly pointsWeights: Vec4[];
  private readonly xSum_wSum: Vec4;
  private readonly iterationCount: number;
  private bestError = Infinity;

  constructor(colorSet: ColorSet) {
    super(colorSet);
    const maxIter = 8;
    this.iterationCount = (colorSet.flags & kColourIterativeClusterFit) ? maxIter : 1;
    this.bestError = Infinity;

    this.metric = new Vec4(1);
    if ((this.flags & kColourMetricPerceptual) !== 0) {
      this.metric.set(0.2126, 0.7152, 0.0722, 0);
    }

    const { points: values, weights } = this.colors;
    this.principle = computePCA(values, weights);

    this.order = new Uint8Array(16 * maxIter);
    this.pointsWeights = [];
    this.xSum_wSum = new Vec4();
  }

  private constructOrdering(axis: Vec3, iteration: number): boolean {
    const ordered = this.makeOrder(axis);
    this.copyOrderToThisOrder(ordered, iteration);
    if (!this.checkOrderUnique(ordered, iteration)) return false;
    this.copyOrderWeight(ordered);
    return true;
  }

  private makeOrder(axis: Vec3): number[] {
    const { points: values } = this.colors;
    const dots = values.map((c, i) => ({ i, d: Vec3.dot(c, axis) }));
    dots.sort((a, b) => a.d - b.d || a.i - b.i);
    return dots.map(({ i }) => i);
  }

  private copyOrderToThisOrder(order: number[], iteration: number): void {
    const off = iteration * 16;
    for (let i = 0; i < order.length; i++) this.order[off + i] = order[i];
  }

  private checkOrderUnique(order: number[], iteration: number): boolean {
    const { count } = this.colors;
    for (let it = 0; it < iteration; it++) {
      const off = it * 16;
      let same = true;
      for (let i = 0; i < count; i++) {
        if (order[i] !== this.order[off + i]) { same = false; break; }
      }
      if (same) return false;
    }
    return true;
  }

  private copyOrderWeight(order: number[]): void {
    const { count, points: unweighted, weights } = this.colors;
    this.xSum_wSum.set(0);
    for (let i = 0; i < count; i++) {
      const j = order[i];
      const p = unweighted[j].toVec4(1);
      const w = new Vec4(weights[j]);
      const x = Vec4.multVector(p, w);
      this.pointsWeights[i] = x;
      this.xSum_wSum.addVector(x);
    }
  }

  private computeOptimalPoints(vp: {
    ax: Vec4; bx: Vec4; aa: Vec4; bb: Vec4; ab: Vec4;
  }): { start: Vec4; end: Vec4; error: number } {
    const { ax, bx, aa, bb, ab } = vp;
    const factor = Vec4.negativeMultiplySubtract(ab, ab, Vec4.multVector(aa, bb)).reciprocal();
    const a = Vec4.negativeMultiplySubtract(bx, ab, Vec4.multVector(ax, bb)).multVector(factor).clampGrid();
    const b = Vec4.negativeMultiplySubtract(ax, ab, Vec4.multVector(bx, aa)).multVector(factor).clampGrid();
    const error = this.computeError({ a, b, ax, bx, aa, bb, ab });
    return { start: a, end: b, error };
  }

  private computeError(vp: {
    a: Vec4; b: Vec4; ax: Vec4; bx: Vec4; aa: Vec4; bb: Vec4; ab: Vec4;
  }): number {
    const two = new Vec4(2);
    const e = Vec4.multiplyAdd(
      two,
      Vec4.negativeMultiplySubtract(
        vp.b, vp.bx,
        Vec4.negativeMultiplySubtract(vp.a, vp.ax, Vec4.multVector(vp.a, vp.b).multVector(vp.ab))
      ),
      Vec4.multiplyAdd(
        Vec4.multVector(vp.a, vp.a).multVector(vp.aa),
        Vec4.multVector(vp.b, vp.b).multVector(vp.bb),
        new Vec4(0) // третьего слагаемого нет, Vec4.multiplyAdd сам суммирует
      )
    );
    const e2 = Vec4.multVector(e, this.metric);
    return e2.x + e2.y + e2.z;
  }

  private saveBlock(
    best: { start: Vec4; end: Vec4; error: number; iteration: number; bestI: number; bestJ: number; bestK?: number },
    writeFunc: WriteBlockFn
  ): void {
    const { count } = this.colors;
    const { start, end, iteration, error, bestI, bestJ, bestK = -1 } = best;
    const off = iteration * 16;

    const unordered = new Uint8Array(16);
    const mapper = (m: number) => {
      if (m < bestI) return 0;
      if (m < bestJ) return 2;
      if (bestK >= 0 && m < bestK) return 3;
      return 1;
    };

    for (let i = 0; i < count; i++) {
      unordered[this.order[off + i]] = mapper(i);
    }

    const bestIndices = new Uint8Array(16);
    this.colors.remapIndices(unordered, bestIndices);
    writeFunc(start.xyz, end.xyz, bestIndices);
    this.bestError = error;
  }

  private clusterIterate(
    index: number,
    func: (parts: Vec4[], indices: { bestI: number; bestJ: number; iteration: number; bestK?: number }) => void,
    iterCount: number
  ): void {
    const { count } = this.colors;
    const part0 = new Vec4();
    for (let i = 0; i < count; i++) {
      const part1 = new Vec4();
      for (let j = i; j <= (iterCount === 2 ? i : count); j++) {
        const preLastPart = (j === 0 ? this.pointsWeights[0].clone() : new Vec4());
        const kmin = (j === 0 ? 1 : j);
        for (let k = kmin; k <= (iterCount === 3 ? count : j); k++) {
          const restPart = Vec4.sub(this.xSum_wSum, preLastPart)
            .subVector(part1)
            .subVector(part0);
          func([part0, part1, preLastPart, restPart], {
            bestI: i,
            bestJ: iterCount === 2 ? k : j,
            iteration: index,
            bestK: iterCount === 3 ? k : undefined,
          });
          if (k === count) break;
          preLastPart.addVector(this.pointsWeights[k]);
          if (iterCount === 2) break;
        }
        if (j === count || iterCount === 2) break;
        part1.addVector(this.pointsWeights[j]);
      }
      part0.addVector(this.pointsWeights[i]);
    }
  }

  override compress3(result: Uint8Array, offset: number): void {
    this.compressBase((s, e, i) => writeColourBlock3(s, e, i, result, offset), 2);
  }

  override compress4(result: Uint8Array, offset: number): void {
    this.compressBase((s, e, i) => writeColourBlock4(s, e, i, result, offset), 3);
  }

  private compressBase(
    writeFunc: WriteBlockFn,
    numClusters: 2 | 3
  ): void {
    this.constructOrdering(this.principle, 0);

    let best = {
      start: new Vec4(),
      end: new Vec4(),
      error: this.bestError,
      iteration: 0,
      bestI: 0,
      bestJ: 0,
      ...(numClusters === 3 ? { bestK: 0 } : {}),
    };

    for (let iter = 0; ; iter++) {
      this.clusterIterate(iter, (parts, indices) => {
        const vp = numClusters === 3
          ? this.quadPartToVec(parts)
          : this.triPartToVec(parts);
        const opt = this.computeOptimalPoints(vp);
        if (opt.error < best.error) {
          best = { ...opt, ...indices };
        }
      }, numClusters);

      if (best.iteration !== iter) break;
      if (iter + 1 === this.iterationCount) break;

      const newAxis = Vec4.sub(best.end, best.start).xyz;
      if (!this.constructOrdering(newAxis, iter + 1)) break;
    }

    if (best.error < this.bestError) {
      this.saveBlock(best, (s, e, i) => writeFunc(s, e, i));
    }
  }

  private triPartToVec(parts: Vec4[]): { ax: Vec4; bx: Vec4; aa: Vec4; bb: Vec4; ab: Vec4 } {
    const half = new Vec4(0.5, 0.5, 0.5, 0.25);
    const ax = Vec4.multiplyAdd(parts[1], half, parts[0]);
    const aa = ax.splatW;
    const bx = Vec4.multiplyAdd(parts[1], half, parts[2]);
    const bb = bx.splatW;
    const ab = Vec4.multVector(parts[1], half).splatW;
    return { ax, bx, aa, bb, ab };
  }

  private quadPartToVec(parts: Vec4[]): { ax: Vec4; bx: Vec4; aa: Vec4; bb: Vec4; ab: Vec4 } {
    const c13 = new Vec4(1 / 3, 1 / 3, 1 / 3, 1 / 9);
    const c23 = new Vec4(2 / 3, 2 / 3, 2 / 3, 4 / 9);
    const c29 = new Vec4(2 / 9);
    const ax = Vec4.multiplyAdd(parts[2], c13, Vec4.multiplyAdd(parts[1], c23, parts[0]));
    const aa = ax.splatW;
    const bx = Vec4.multiplyAdd(parts[1], c13, Vec4.multiplyAdd(parts[2], c23, parts[3]));
    const bb = bx.splatW;
    const ab = Vec4.multVector(c29, Vec4.add(parts[1], parts[2])).splatW;
    return { ax, bx, aa, bb, ab };
  }
}

export { ColorSet, SingleColourFit, RangeFit, ClusterFit };