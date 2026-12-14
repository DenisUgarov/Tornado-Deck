import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import { identify, TYPES, ADDONS, worse, engineOf, hasModel } from '../src/aircraft.js';
for (const a of ADDONS) assert.ok(TYPES[a.icao], a.id);
const t = (title, path, icao, want) => { const r = identify({ title, path, icao }); assert.equal(r && r.id, want, `${title} | ${path}`); };
t('FenixA320 IAE SL', 'FNX_320_IAE_SL', 'A320', 'Fenix A320 IAE'); t('FenixA321 CFM House Livery', 'FNX_321_CFM', 'A321', 'Fenix A321 CFM'); t('Airbus A320 Neo FlyByWire', 'FlyByWire_A320_NEO', 'A20N', 'FlyByWire A32NX (A320neo)');
t('FSLabs A321-251N - FSL (SN-FSL)', 'FSLabs A321-NEO LEAP', 'A21N', 'FSLabs A321neo LEAP'); t('FlyByWire A380X', 'FlyByWire_A380_842', 'A388', 'FlyByWire A380X'); t('Airbus A330-900neo Airbus House', 'Headwind_A330neo', 'A339', 'Headwind A330-900neo');
t('iniBuilds House A350-1000', 'inibuilds-aircraft-a350-1000', 'A35K', 'iniBuilds A350-1000'); t('Airbus A330-300P2F', 'amp-airbus-a330-300P2F', 'A33F', 'PMP A330-300'); t('Boeing 787-9 (RR)', 'HorizonSim_B787_9_TRENT', 'B789', 'HorizonSim 787-9 RR');
t('ATR 72-600', '', '', 'Asobo / Microsoft ATR 72-600'); t('FFX Vision Jet', '', '', 'FlightFX Vision Jet'); t('Airbus H145', 'hpg-airbus-h145', 'EC45', null); t('Что-то новое', '', 'B77W', 'type:B77W'); t('Icon A5', '', 'A5', null);
assert.equal(engineOf('CFM56-5B4/P'), 'CFM'); assert.equal(engineOf('TRENT XWB-97'), 'RR');
assert.equal(engineOf('PW1127G-JM'), 'PW'); assert.equal(engineOf('FENIX A320 CFM'), 'CFM'); assert.ok(hasModel('A20N', 'LEAP') && !hasModel('A20N', 'PW') && !hasModel('A21N', 'LEAP'));
const p = { tow: 68000, oat: 15, hw: 5, qnh: 1013, surface: 'dry' }; assert.equal(worse({ tow: 66000, oat: 10, hw: 9, qnh: 1020, cond: 'Dry' }, p).length, 0); assert.equal(worse({ tow: 70000, oat: 25, hw: -5, qnh: 1000, cond: 'Wet' }, p).length, 5);
if (existsSync('out/installed.txt')) { // настоящие aircraft.cfg с этого компьютера
  const L = readFileSync('out/installed.txt', 'latin1').split('\n').map(x => x.split('|')).filter(x => x.length >= 7 && x[1]); let n = 0, wrong = 0; const miss = new Set();
  const jets = /a3[1-9]\d|a2[12]\d|a350|787|747|737|atr|citation|vision|king|tbm|crj|neo/i;
  for (const [dir, title, icao] of L) { if (!jets.test(dir + title) || /generic|h145/i.test(dir)) continue; n++; const r = identify({ title, path: dir.split('\\').pop(), icao }); if (!r) miss.add(dir.split('\\').pop() + ' | ' + title + ' | ' + icao); else { const b = identify({ title, path: dir.split('\\').pop(), icao: '' }); if (TYPES[icao] && (!b || b.icao !== icao)) { wrong++; console.log('без обозначения иначе:', title, icao, b?.id); } } }
  console.log(`самолёты на компьютере: ${n}, узнаны ${n - miss.size}, расхождений ${wrong}`); for (const m of miss) console.log('  не узнан:', m);
}
console.log('aircraft: OK');
