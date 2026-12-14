// Малая замена частей @microsoft/msfs-sdk (MIT), нужных расчёту. Совпадение с оригиналом проверяет test/perf.test.mjs.
const clamp01 = t => Math.min(1, Math.max(0, t));
export const MathUtils = {
  lerp(x, x0, x1, y0, y1, clampStart = false, clampEnd = false) {
    if (x0 === x1) return y0;
    let t = (x - x0) / (x1 - x0);
    if (clampStart) t = Math.max(0, t);
    if (clampEnd) t = Math.min(1, t);
    return y0 + (y1 - y0) * t;
  },
  round: (v, p = 1) => Math.round(v / p) * p,
};
export const Vec2Math = { create: (a = 0, b = 0) => Float64Array.of(a, b) };
export const Vec3Math = { create: (a = 0, b = 0, c = 0) => Float64Array.of(a, b, c) };
export const VecNMath = { create: (n, ...v) => { const r = new Float64Array(n); for (let i = 0; i < n && i < v.length; i++) r[i] = v[i]; return r; } };
function table(rows) {                       // [значение, ключ]; при одинаковых ключах действует первый, как в оригинале
  const seen = new Set(), r = rows.filter(x => !seen.has(x[1]) && seen.add(x[1])).sort((a, b) => a[1] - b[1]);
  return k => {
    if (k <= r[0][1]) return [r[0][0], r[0][0], 0];
    for (let i = 1; i < r.length; i++) if (k <= r[i][1]) return [r[i - 1][0], r[i][0], clamp01((k - r[i - 1][1]) / (r[i][1] - r[i - 1][1]))];
    const l = r[r.length - 1][0]; return [l, l, 0];
  };
}
export class LerpLookupTable {
  constructor(rows) {
    this.n = Math.min(...rows.map(r => r.length)) - 1;
    if (this.n === 1) this.f = table(rows);
    else {                                    // [значение, ключ1, ключ2...]: вложенные таблицы по первому ключу
      const g = new Map(); for (const [v, k, ...rest] of rows) { if (!g.has(k)) g.set(k, []); g.get(k).push([v, ...rest]); }
      this.f = table([...g].map(([k, rs]) => [new LerpLookupTable(rs), k]));
    }
  }
  get(k, ...rest) { let [a, b, t] = this.f(k); if (this.n > 1) { a = a.get(...rest); b = b.get(...rest); } return a + (b - a) * t; }
}
export class LerpVectorLookupTable { constructor(rows) { this.f = table(rows); } get(out, k) { const [a, b, t] = this.f(k); for (let i = 0; i < a.length; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; } }
