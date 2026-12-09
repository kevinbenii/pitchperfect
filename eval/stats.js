// Small, dependency-free agreement statistics.
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const ranks = (a) => {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0])
  const r = Array(a.length)
  for (let i = 0; i < idx.length;) {
    let j = i
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
    for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1
    i = j + 1
  }
  return r
}
export function pearson(x, y) {
  const mx = mean(x), my = mean(y)
  let n = 0, dx = 0, dy = 0
  for (let i = 0; i < x.length; i++) { n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2 }
  return dx && dy ? n / Math.sqrt(dx * dy) : 0
}
export const spearman = (x, y) => pearson(ranks(x), ranks(y))
export const mae = (x, y) => mean(x.map((v, i) => Math.abs(v - y[i])))
export const exact = (x, y) => mean(x.map((v, i) => (v === y[i] ? 1 : 0)))
export const within1 = (x, y) => mean(x.map((v, i) => (Math.abs(v - y[i]) <= 1 ? 1 : 0)))
// Quadratic weighted Cohen's kappa on a 1-5 scale.
export function qwk(x, y, k = 5) {
  const O = Array.from({ length: k }, () => Array(k).fill(0))
  x.forEach((v, i) => O[v - 1][y[i] - 1]++)
  const hx = O.map((r) => r.reduce((a, b) => a + b, 0)), hy = O[0].map((_, j) => O.reduce((a, r) => a + r[j], 0))
  const n = x.length
  let num = 0, den = 0
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
    const w = ((i - j) ** 2) / ((k - 1) ** 2)
    num += w * O[i][j]; den += w * (hx[i] * hy[j]) / n
  }
  return den ? 1 - num / den : 0
}
