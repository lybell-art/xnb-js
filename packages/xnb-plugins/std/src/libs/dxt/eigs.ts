/**
 * Вычисление собственных значений и собственных векторов симметричной матрицы.
 * Основано на алгоритме Якоби.
 * Портировано из DiagonalizeJS (Arkajit Mandal).
 * @link https://github.com/arkajitmandal/DiagonalizeJS
 */

type Matrix = number[][];
type EigenResult = [values: number[], vectors: number[][]];

/**
 * Матрица поворота для угла theta.
 */
function Rot(theta: number): Matrix {
  return [
    [Math.cos(theta), Math.sin(theta)],
    [-Math.sin(theta), Math.cos(theta)],
  ];
}

/**
 * Матрица Гивенса R(i,j,θ) размера N×N.
 */
function Rij(k: number, l: number, theta: number, N: number): Matrix {
  const Mat: Matrix = Array.from({ length: N }, () => new Array(N).fill(0));
  // Единичная матрица
  for (let i = 0; i < N; i++) {
    Mat[i][i] = 1;
  }
  const Rotij = Rot(theta);
  Mat[k][k] = Rotij[0][0]; // 11
  Mat[l][l] = Rotij[1][1]; // 22
  Mat[k][l] = Rotij[0][1]; // 12
  Mat[l][k] = Rotij[1][0]; // 21
  return Mat;
}

/**
 * Вычисление угла поворота для обнуления элемента aij.
 */
function getTheta(aii: number, ajj: number, aij: number): number {
  const denom = ajj - aii;
  if (Math.abs(denom) <= 1e-12) {
    return Math.PI / 4;
  }
  return 0.5 * Math.atan((2 * aij) / denom);
}

/**
 * Поиск максимального по модулю внедиагонального элемента матрицы.
 */
function getAij(Mij: Matrix): [[number, number], number] {
  const N = Mij.length;
  let maxMij = 0;
  let maxIJ: [number, number] = [0, 1];
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      if (Math.abs(maxMij) <= Math.abs(Mij[i][j])) {
        maxMij = Math.abs(Mij[i][j]);
        maxIJ = [i, j];
      }
    }
  }
  return [maxIJ, maxMij];
}

/**
 * Унитарное преобразование U^T * H * U.
 */
function unitary(U: Matrix, H: Matrix): Matrix {
  const N = U.length;
  const Mat: Matrix = Array.from({ length: N }, () => new Array(N).fill(0));

  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      let sum = 0;
      for (let k = 0; k < N; k++) {
        for (let l = 0; l < N; l++) {
          sum += U[k][i] * H[k][l] * U[l][j];
        }
      }
      Mat[i][j] = sum;
    }
  }
  return Mat;
}

/**
 * Умножение матриц A × B.
 */
function AxB(A: Matrix, B: Matrix): Matrix {
  const N = A.length;
  const Mat: Matrix = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      let sum = 0;
      for (let k = 0; k < N; k++) {
        sum += A[i][k] * B[k][j];
      }
      Mat[i][j] = sum;
    }
  }
  return Mat;
}

/**
 * Сортировка собственных значений и соответствующих векторов по убыванию.
 */
function sorting(values: number[], vectors: number[][]): EigenResult {
  const eigsCount = values.length;
  const pairs = Array.from({ length: eigsCount }, (_, i) => ({
    value: values[i],
    vec: vectors.map((v) => v[i]),
  }));
  pairs.sort((a, b) => b.value - a.value);

  const sortedValues = pairs.map(({ value }) => value);
  const sortedVectors = pairs.map(({ vec }) => vec);
  return [sortedValues, sortedVectors];
}

/**
 * Вычисление собственных значений и собственных векторов симметричной матрицы.
 * @param Hij симметричная матрица
 * @param convergence порог сходимости (по умолчанию 1e-7)
 * @returns массив [собственные значения, собственные векторы (по столбцам)]
 */
function eigens(Hij: Matrix, convergence: number = 1e-7): EigenResult {
  const N = Hij.length;
  const e0 = Math.abs(convergence / N);

  // Начальный набор собственных векторов – единичная матрица
  let Sij: Matrix = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < N; i++) {
    Sij[i][i] = 1;
  }

  // Начальная погрешность
  let Vab = getAij(Hij);

  // Итерации Якоби
  while (Math.abs(Vab[1]) >= Math.abs(e0)) {
    const [i, j] = Vab[0];
    const psi = getTheta(Hij[i][i], Hij[j][j], Hij[i][j]);
    const Gij = Rij(i, j, psi, N);
    Hij = unitary(Gij, Hij);
    Sij = AxB(Sij, Gij);
    Vab = getAij(Hij);
  }

  const values = Hij.map((row, i) => row[i]);
  return sorting(values, Sij);
}

/**
 * Доминантный собственный вектор (соответствует наибольшему собственному значению).
 */
function dominentPrincipalVector(matrix: Matrix): number[] {
  const [, [dominentVector]] = eigens(matrix);
  return dominentVector;
}

export { eigens, dominentPrincipalVector };