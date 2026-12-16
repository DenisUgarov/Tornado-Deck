// Диспетчерские зоны (FIR): где самолёт сейчас, какая зона следующая по плану и есть ли в ней диспетчер в сети.
// Границы: VATSpy Data Project (CC BY-SA 4.0), подготовка tools/firs.py. Координаты в сотых долях градуса.
import D from './firs.json';

function inRing(r, x, y) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** Все зоны, в которых лежит точка: сама FIR и её сектора. */
export function zonesAt(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number') return [];
  const x = lon * 100, y = lat * 100, out = [];
  for (const f of D.f) { const b = f.b; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (f.r.some(r => inRing(r, x, y))) out.push(f); }
  return out;
}
/** Главная зона из найденных: настоящая FIR раньше военных и служебных, из вложенных самая большая (FIR, а не её сектор). */
const area = f => (f.b[2] - f.b[0]) * (f.b[3] - f.b[1]);
export function main(zs) {
  if (!zs.length) return null;
  const mil = f => /military/i.test(f.n);   // военные зоны поверх гражданских, напр. EGVV над Лондоном
  const odd = f => !/^[A-Z]{4}(-|$)/.test(f.id) || /XX(-|$)/.test(f.id);   // служебные объединения сети: NAT, ADR, LTXX
  return zs.slice().sort((a, b) => (mil(a) - mil(b)) || (odd(a) - odd(b)) || (area(b) - area(a)))[0];
}
/** Диспетчеры районного уровня (Control, Radio), которые ведут эту точку. */
export function covering(zs, list) {
  if (!zs.length || !list) return [];
  const ids = new Set();
  for (const z of zs) { ids.add(z.id); ids.add(z.i); ids.add(z.id.split('-')[0]); }
  const ok = new Set(ids);
  for (const [p, b] of Object.entries(D.pre)) if (ids.has(b)) ok.add(p);
  for (const [u, l] of Object.entries(D.uir)) if (l.some(x => ids.has(x))) ok.add(u);
  return list.filter(c => {
    if (c.pos !== 'CTR' && c.pos !== 'FSS') return false;
    const base = c.cs.slice(0, c.cs.lastIndexOf('_'));
    return ok.has(base) || ok.has(base.split('_')[0]);
  });
}
const R = Math.PI / 180;
const dist = (a, b) => { const h = Math.sin((b[0] - a[0]) * R / 2) ** 2 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin((b[1] - a[1]) * R / 2) ** 2; return 2 * 3440.065 * Math.asin(Math.sqrt(h)); };
/** Первая другая зона по маршруту впереди: {zone, nm}. path: [[lat, lon], …] от вылета до прибытия. */
export function next(path, lat, lon, cur, step = 5, limit = 2500) {
  if (!path || path.length < 2 || !cur) return null;
  const me = [lat, lon]; let k = 0, best = Infinity;
  for (let i = 0; i < path.length; i++) { const d = dist(me, path[i]); if (d < best) { best = d; k = i; } }
  // точка впереди: ближайшая, если мы её ещё не прошли, иначе следующая
  if (k < path.length - 1 && dist(me, path[k + 1]) < dist(path[k], path[k + 1])) k++;
  let from = me, done = 0;
  for (let i = k; i < path.length && done < limit; i++) {
    const to = path[i], seg = dist(from, to), n = Math.max(1, Math.ceil(seg / step));
    for (let j = 1; j <= n; j++) {
      const t = j / n, p = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], z = main(zonesAt(p[0], p[1]));
      if (z && z.id.split('-')[0] !== cur.id.split('-')[0]) return { zone: z, nm: done + seg * t };
    }
    done += seg; from = to;
  }
  return null;
}
export const SOURCE = D.src;
