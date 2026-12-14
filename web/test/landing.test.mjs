// Посадочная таблица SimBrief на настоящих отчётах из vendor/samples (в git их нет).
import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import * as C from '../src/core.js'; import { vapp } from '../src/aircraft.js';
const S = '../vendor/samples/', num = s => Number(s);
const want = { 'a320.json': [62000, 132, 2768, 3606, 3826, 4791], 's1.xml': [67000, 137, 3040, 3961, 4208, 5267], 's3.json': [60000, 130, 2857, 3723, 3898, 4894], 's4.json': [62000, 132, 2922, 3808, 4004, 5022], 's5.json': [1090, 60, 1319, 1939, 1757, 2471], 's6.xml': [64000, 147, 3181, 4471, 4503, 5986], 's7.xml': [47000, 126, 2600, 3654, 3558, 4770], 's8.xml': [59000, 125, 2607, 3421, 3546, 4483] };
let seen = 0;
for (const [f, w] of Object.entries(want)) {
  if (!existsSync(S + f)) continue; seen++; const raw = readFileSync(S + f, 'utf8'); let text, pw;
  if (f.endsWith('json')) { const d = JSON.parse(raw); text = d.text.tlr_section; pw = num(d.tlr.landing.conditions.planned_weight); const p = C.parsePlan(d); assert.ok(p.ldgT && p.ldgCond.kg, f); }
  else { text = raw.match(/<tlr_section>([\s\S]*?)<\/tlr_section>/)[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); pw = num(raw.match(/<landing>\s*<conditions>[\s\S]*?<planned_weight>(\d+)/)[1]); }
  const t = C.parseLandingTable(text, pw); assert.ok(t, f); assert.equal(t.rows.length, 5, f); const dry = C.landingAt(t, w[0], false, 8), wet = C.landingAt(t, w[0], true, 0);
  assert.deepEqual([dry.vref, ...[dry.act, wet.act, dry.req, wet.req].map(x => Math.round(x / C.FT))], w.slice(1), f); assert.ok(C.landingAt(t, w[0], false, -5).req > dry.req); assert.equal(C.landingAt(t, t.rows[0].kg * .8, false, 0), null); assert.equal(C.landingAt(t, t.rows[4].kg * 1.2, false, 0), null);
}
assert.equal(C.parseLandingTable('мусор', 60000), null); assert.equal(C.parseLandingTable(null, 60000), null); assert.equal(C.landingAt(null, 60000, false, 0), null);
assert.equal(vapp('A320', 130, 0), 135); assert.equal(vapp('A20N', 130, 30), 140); assert.equal(vapp('A333', 130, 90), 145); assert.equal(vapp('B738', 140, 30), 145); assert.equal(vapp('B789', 140, 0), 145); assert.equal(vapp('SF50', 85, 0), null); assert.equal(vapp('A359', 140, 0), null);
console.log(`landing: OK, отчётов ${seen}`);
