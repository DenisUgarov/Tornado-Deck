import { build } from 'esbuild'; import { mkdirSync } from 'node:fs'; import path from 'node:path';
mkdirSync('out', { recursive: true });
const V = path.resolve('src/fbw-sdk.ts'), shim = path.resolve('src/sdk-shim.js');
const mk = (o, sdk) => build({ entryPoints: ['src/perf.ts'], bundle: true, format: 'esm', outfile: o, logLevel: 'error', alias: { '@flybywiresim/fbw-sdk': V, '@microsoft/msfs-sdk': sdk } });
await mk('out/perf-shim.mjs', shim);
await mk('out/perf-ref.mjs', path.resolve('node_modules/@microsoft/msfs-sdk/msfssdk.js'));
const stub = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'prototype' ? Object.prototype : stub, apply: () => stub, construct: () => ({}) });
for (const k of ['SimVar', 'Coherent', 'BaseInstrument', 'Avionics', 'RunwayDesignator', 'Simplane', 'GameState', 'LaunchFlowEvent', 'RegisterViewListener', 'diffAndSetAttribute']) globalThis[k] ??= stub;
globalThis.window ??= globalThis; globalThis.document ??= stub; globalThis.HTMLElement ??= class {}; globalThis.customElements ??= stub; globalThis.DisplayComponent ??= class {};
const A = await import('../out/perf-shim.mjs'), B = await import('../out/perf-ref.mjs');
let seed = 7; const R = (a, b) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647), P = x => x[Math.floor(R(0, x.length - 1e-9))];
const conds = Object.values(A.RunwayCondition).filter(c => c !== 'Contaminated30mmWetSnow');; let ok = 0, bad = 0; const errs = {};
for (let k = 0; k < 20000; k++) {
  const i = { tow: R(45000, 80000), forwardCg: P([true, false]), conf: P([0, 1, 2, 3]), tora: R(1500, 4500), slope: R(-2, 2), lineup: P([0, 90, 180]), wind: R(-16, 50), elev: R(-200, 8000), qnh: R(980, 1040), oat: R(-25, 50), antiIce: P([0, 1, 2]), packs: P([true, false]), toga: P([false, false, true]), cond: P(['Dry', 'Dry', 'Wet', ...conds]), cg: P([undefined, R(17, 40)]) };
  const a = A.takeoff(i), b = B.takeoff(i); errs[a.error] = (errs[a.error] || 0) + 1; if (a.error === 'None') ok++;
  for (const f of Object.keys(b)) if (!(Object.is(a[f], b[f]) || Math.abs(a[f] - b[f]) < 1e-6)) { if (bad++ < 5) console.log('РАСХОЖДЕНИЕ', f, a[f], b[f], i); break; }
}
console.log({ n: 20000, ok, bad, errs });
const base = { tow: 66400, forwardCg: false, conf: 0, tora: 3112, slope: 0, lineup: 90, wind: 8, elev: 115, qnh: 1016, oat: 15, antiIce: 0, packs: true, toga: false, cond: 'Dry' };
console.log('сухо', A.takeoff(base)); console.log('мокро', A.takeoff({ ...base, cond: 'Wet' })); console.log('CONF1', A.takeoff({ ...base, conf: 1 }));
// физический смысл: тяжелее -> Flex не выше и V2 не ниже; жарче -> MTOW не выше; попутный -> MTOW ниже
const t = x => A.takeoff({ ...base, conf: 2, ...x }); const chk = (m, c) => { console.log(c ? 'OK ' : 'НЕТ', m); if (!c) bad++; };
chk('масса 74 т: Flex ниже, V2 выше', t({ tow: 74000 }).flex <= t({}).flex && t({ tow: 74000 }).v2 >= t({}).v2);
chk('+40 °C: MTOW ниже', t({ oat: 40 }).mtow < t({}).mtow); chk('попутный 10: MTOW ниже', t({ wind: -10 }).mtow < t({}).mtow);
chk('V1 <= VR <= V2', t({}).v1 <= t({}).vr && t({}).vr <= t({}).v2);
process.exit(bad ? 1 : 0);
// посадка A320neo: физический смысл и сухая полоса против отчёта SimBrief
const L = o => A.landingA20N({ kg: 66000, full: true, cond: 'Dry', oat: 15, vapp: 141, hw: 0, elev: 0, slope: 0, qnh: 1013.25, ...o }), l0 = L({});
const ldgCheck = (n, c, x) => { if (!c) { console.log('ПОСАДКА НЕВЕРНО', n, x); process.exitCode = 1; } };
ldgCheck('MAX < MED < LOW', l0.max < l0.med && l0.med < l0.low, l0); ldgCheck('мокро длиннее', L({ cond: 'Wet' }).max > l0.max); ldgCheck('попутный длиннее', L({ hw: -10 }).max > l0.max); ldgCheck('встречный не сокращает', L({ hw: 15 }).max === l0.max);
ldgCheck('слякоть хуже снега', L({ cond: 'Contaminated13mmSlush' }).max > L({ cond: 'Contaminated5mmWetSnow' }).max); ldgCheck('нет скачка на 65 т', Math.abs(L({ kg: 65000 }).max - L({ kg: 65100 }).max) < 15, [L({ kg: 65000 }), L({ kg: 65100 })]);
console.log('посадка 66 т сухо', l0, 'мокро', L({ cond: 'Wet' }));
