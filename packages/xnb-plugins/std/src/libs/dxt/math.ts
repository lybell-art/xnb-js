import { dominentPrincipalVector } from "./eigs.ts";

class Vec3 {
  private _values: [number, number, number];

  constructor(x = 0, y = x, z = x) {
    this._values = [x, y, z];
  }

  get x(): number { return this._values[0]; }
  set x(value: number) { this._values[0] = value; }

  get y(): number { return this._values[1]; }
  set y(value: number) { this._values[1] = value; }

  get z(): number { return this._values[2]; }
  set z(value: number) { this._values[2] = value; }

  get length(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }

  get lengthSq(): number {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  get normalized(): Vec3 | null {
    const len = this.length;
    if (len === 0) return null;
    return Vec3.multScalar(this, 1 / len);
  }

  get colorInt(): [number, number, number] {
    const floatToInt = (value: number): number => {
      const result = Math.floor(value * 255 + 0.5);
      return Math.max(0, Math.min(result, 255));
    };
    return this._values.map(floatToInt) as [number, number, number];
  }

  clone(): Vec3 {
    return new Vec3(this.x, this.y, this.z);
  }

  set(x: number, y = x, z = x): this {
    this._values[0] = x;
    this._values[1] = y;
    this._values[2] = z;
    return this;
  }

  toVec4(w = 1): Vec4 {
    return new Vec4(this.x, this.y, this.z, w);
  }

  addVector(v: Vec3): this {
    this._values[0] += v.x;
    this._values[1] += v.y;
    this._values[2] += v.z;
    return this;
  }

  addScaledVector(v: Vec3, scalar: number): this {
    this._values[0] += v.x * scalar;
    this._values[1] += v.y * scalar;
    this._values[2] += v.z * scalar;
    return this;
  }

  mult(scalar: number): this {
    this._values[0] *= scalar;
    this._values[1] *= scalar;
    this._values[2] *= scalar;
    return this;
  }

  multVector(vec: Vec3): this {
    this._values[0] *= vec.x;
    this._values[1] *= vec.y;
    this._values[2] *= vec.z;
    return this;
  }

  clamp(min: number, max: number): this {
    const clamper = (v: number) => (v < min ? min : v > max ? max : v);
    this._values[0] = clamper(this._values[0]);
    this._values[1] = clamper(this._values[1]);
    this._values[2] = clamper(this._values[2]);
    return this;
  }

  clampGrid(): this {
    const clamper = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const gridClamper = (value: number, grid: number) =>
      Math.trunc(clamper(value) * grid + 0.5) / grid;
    this._values[0] = gridClamper(this._values[0], 31);
    this._values[1] = gridClamper(this._values[1], 63);
    this._values[2] = gridClamper(this._values[2], 31);
    return this;
  }

  normalize(): this {
    const len = this.length;
    if (len !== 0) {
      this._values[0] /= len;
      this._values[1] /= len;
      this._values[2] /= len;
    }
    return this;
  }

  toString(): string {
    return `Vec3( ${this._values.join(", ")} )`;
  }

  // Статические методы
  static add(a: Vec3, b: Vec3): Vec3 {
    return new Vec3(a.x + b.x, a.y + b.y, a.z + b.z);
  }

  static sub(a: Vec3, b: Vec3): Vec3 {
    return new Vec3(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  static dot(a: Vec3, b: Vec3): number {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  static multScalar(a: Vec3, scalar: number): Vec3 {
    return new Vec3(a.x * scalar, a.y * scalar, a.z * scalar);
  }

  static multVector(a: Vec3, b: Vec3): Vec3 {
    return new Vec3(a.x * b.x, a.y * b.y, a.z * b.z);
  }

  static interpolate(a: Vec3, b: Vec3, p: number): Vec3 {
    const a_ = Vec3.multScalar(a, 1 - p);
    const b_ = Vec3.multScalar(b, p);
    return Vec3.add(a_, b_);
  }
}

class Vec4 {
  private _values: [number, number, number, number];

  constructor(x = 0, y = x, z = x, w = x) {
    this._values = [x, y, z, w];
  }

  get x(): number { return this._values[0]; }
  set x(value: number) { this._values[0] = value; }

  get y(): number { return this._values[1]; }
  set y(value: number) { this._values[1] = value; }

  get z(): number { return this._values[2]; }
  set z(value: number) { this._values[2] = value; }

  get w(): number { return this._values[3]; }
  set w(value: number) { this._values[3] = value; }

  get length(): number {
    return Math.sqrt(this.x ** 2 + this.y ** 2 + this.z ** 2 + this.w ** 2);
  }

  get lengthSq(): number {
    return this.x ** 2 + this.y ** 2 + this.z ** 2 + this.w ** 2;
  }

  get normalized(): Vec4 | null {
    const len = this.length;
    if (len === 0) return null;
    return Vec4.multScalar(this, 1 / len);
  }

  get xyz(): Vec3 {
    return new Vec3(this.x, this.y, this.z);
  }

  get splatX(): Vec4 { return new Vec4(this.x); }
  get splatY(): Vec4 { return new Vec4(this.y); }
  get splatZ(): Vec4 { return new Vec4(this.z); }
  get splatW(): Vec4 { return new Vec4(this.w); }

  clone(): Vec4 {
    return new Vec4(this.x, this.y, this.z, this.w);
  }

  set(x: number, y = x, z = x, w = x): this {
    this._values[0] = x;
    this._values[1] = y;
    this._values[2] = z;
    this._values[3] = w;
    return this;
  }

  toVec3(): Vec3 {
    return this.xyz;
  }

  addVector(v: Vec4): this {
    this._values[0] += v.x;
    this._values[1] += v.y;
    this._values[2] += v.z;
    this._values[3] += v.w;
    return this;
  }

  addScaledVector(v: Vec4, scalar: number): this {
    this._values[0] += v.x * scalar;
    this._values[1] += v.y * scalar;
    this._values[2] += v.z * scalar;
    this._values[3] += v.w * scalar;
    return this;
  }

  subVector(v: Vec4): this {
    this._values[0] -= v.x;
    this._values[1] -= v.y;
    this._values[2] -= v.z;
    this._values[3] -= v.w;
    return this;
  }

  mult(scalar: number): this {
    this._values[0] *= scalar;
    this._values[1] *= scalar;
    this._values[2] *= scalar;
    this._values[3] *= scalar;
    return this;
  }

  multVector(vec: Vec4): this {
    this._values[0] *= vec.x;
    this._values[1] *= vec.y;
    this._values[2] *= vec.z;
    this._values[3] *= vec.w;
    return this;
  }

  reciprocal(): this {
    this._values[0] = 1 / this._values[0];
    this._values[1] = 1 / this._values[1];
    this._values[2] = 1 / this._values[2];
    this._values[3] = 1 / this._values[3];
    return this;
  }

  clamp(min: number, max: number): this {
    const clamper = (v: number) => (v < min ? min : v > max ? max : v);
    this._values[0] = clamper(this._values[0]);
    this._values[1] = clamper(this._values[1]);
    this._values[2] = clamper(this._values[2]);
    this._values[3] = clamper(this._values[3]);
    return this;
  }

  clampGrid(): this {
    const clamper = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const gridClamper = (value: number, grid: number) =>
      Math.trunc(clamper(value) * grid + 0.5) / grid;
    this._values[0] = gridClamper(this._values[0], 31);
    this._values[1] = gridClamper(this._values[1], 63);
    this._values[2] = gridClamper(this._values[2], 31);
    this._values[3] = clamper(this._values[3]);
    return this;
  }

  truncate(): this {
    this._values[0] = Math.trunc(this._values[0]);
    this._values[1] = Math.trunc(this._values[1]);
    this._values[2] = Math.trunc(this._values[2]);
    this._values[3] = Math.trunc(this._values[3]);
    return this;
  }

  normalize(): this {
    const len = this.length;
    if (len !== 0) {
      this._values[0] /= len;
      this._values[1] /= len;
      this._values[2] /= len;
      this._values[3] /= len;
    }
    return this;
  }

  toString(): string {
    return `Vec4( ${this._values.join(", ")} )`;
  }

  // Статические методы
  static add(a: Vec4, b: Vec4): Vec4 {
    return new Vec4(a.x + b.x, a.y + b.y, a.z + b.z, a.w + b.w);
  }

  static sub(a: Vec4, b: Vec4): Vec4 {
    return new Vec4(a.x - b.x, a.y - b.y, a.z - b.z, a.w - b.w);
  }

  static dot(a: Vec4, b: Vec4): number {
    return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  }

  static multScalar(a: Vec4, scalar: number): Vec4 {
    return new Vec4(a.x * scalar, a.y * scalar, a.z * scalar, a.w * scalar);
  }

  static multVector(a: Vec4, b: Vec4): Vec4 {
    return new Vec4(a.x * b.x, a.y * b.y, a.z * b.z, a.w * b.w);
  }

  static interpolate(a: Vec4, b: Vec4, p: number): Vec4 {
    const a_ = Vec4.multScalar(a, 1 - p);
    const b_ = Vec4.multScalar(b, p);
    return Vec4.add(a_, b_);
  }

  /** a * b + c */
  static multiplyAdd(a: Vec4, b: Vec4, c: Vec4): Vec4 {
    return new Vec4(
      a.x * b.x + c.x,
      a.y * b.y + c.y,
      a.z * b.z + c.z,
      a.w * b.w + c.w,
    );
  }

  /** c - a * b */
  static negativeMultiplySubtract(a: Vec4, b: Vec4, c: Vec4): Vec4 {
    return new Vec4(
      c.x - a.x * b.x,
      c.y - a.y * b.y,
      c.z - a.z * b.z,
      c.w - a.w * b.w,
    );
  }

  static compareAnyLessThan(left: Vec4, right: Vec4): boolean {
    return (
      left.x < right.x ||
      left.y < right.y ||
      left.z < right.z ||
      left.w < right.w
    );
  }
}

// ============================================================================
// PCA
// ============================================================================

function computeWeightedCovariance(values: readonly Vec3[], weights: readonly number[]): number[][] {
  let total = 0;
  const mean = new Vec3();
  for (let i = 0; i < values.length; i++) {
    total += weights[i];
    mean.addScaledVector(values[i], weights[i]);
  }
  mean.mult(1 / total);

  const covariance: number[][] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];

  for (let i = 0; i < values.length; i++) {
    const weight = weights[i];
    const v = Vec3.sub(values[i], mean);
    covariance[0][0] += v.x * v.x * weight;
    covariance[0][1] += v.x * v.y * weight;
    covariance[0][2] += v.x * v.z * weight;
    covariance[1][1] += v.y * v.y * weight;
    covariance[1][2] += v.y * v.z * weight;
    covariance[2][2] += v.z * v.z * weight;
  }

  covariance[1][0] = covariance[0][1];
  covariance[2][0] = covariance[0][2];
  covariance[2][1] = covariance[1][2];

  return covariance;
}

function computePCA(values: readonly Vec3[], weights: readonly number[]): Vec3 {
  const covariance = computeWeightedCovariance(values, weights);
  const principal = dominentPrincipalVector(covariance);
  return new Vec3(principal[0], principal[1], principal[2]);
}

export { Vec3, Vec4, computePCA };