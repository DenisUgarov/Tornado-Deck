import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as C from '../src/core.js';
const S = f => JSON.parse(readFileSync('../vendor/samples/' + f)), near = (a, b, e = .6) => assert.ok(Math.abs(a - b) <= e, `${a} ~ ${b}`);
const p = C.parsePlan(S('a320.json'));
assert.equal(p.from.icao, 'ENGM'); assert.equal(p.from.rwy, '19L'); assert.equal(p.sid, 'ATLA3C'); assert.equal(p.tow, 68349); assert.equal(p.ete, 9845); assert.equal(p.type, 'A320'); assert.equal(p.alt.icao, 'BIAR');
const r = p.tlr.rwys.find(x => x.id === '19L'); assert.deepEqual([r.v1, r.vr, r.v2, r.flex], [136, 144, 145, 49]); near(r.tora, 2950); near(p.tlr.cond.qnh, 994.9); assert.equal(p.tlr.cond.surface, 'wet');
assert.throws(() => C.parsePlan({ fetch: { status: 'Error' } }));
const lbs = structuredClone(S('a320.json')); lbs.params.units = 'lbs'; near(C.parsePlan(lbs).tow, 68349 * .45359237);
const m = C.parseMetar({ icaoId: 'LLBG', obsTime: 1797205800, temp: 15, dewp: 4, wdir: 160, wspd: 8, altim: 1016, wxString: '-RA', rawOb: 'METAR LLBG 132350Z 16008KT 9999 -RA FEW050 15/04 Q1016 TEMPO 5000 TSRA', clouds: [{ cover: 'FEW', base: 5000 }], fltCat: 'VFR' });
assert.equal(m.vis, '10+'); assert.equal(m.wet, true); assert.equal(m.ceil, null);
assert.equal(C.parseMetar({ rawOb: 'METAR XXXX 010000Z 00000KT CAVOK 10/01 Q1020', temp: 10, wspd: 0, wdir: 0, altim: 30.12 }).wet, false);
near(C.wind({ wdir: 160, wspd: 10, gust: null }, 160).hw, 10, .01); near(C.wind({ wdir: 160, wspd: 10, gust: 20 }, 340).hw, -20, .01); near(C.wind({ wdir: 90, wspd: 10, gust: null }, 0).xw, 10, .01); assert.equal(C.wind({ wdir: 'VRB', wspd: 3, gust: null }, 0).hw, -3);
const rw = C.parseRunways({ elev: 35, runways: [{ id: '08/26', dimension: '13327x148', alignment: 76 }, { id: '03/21', dimension: '9092x197', alignment: 24 }] });
assert.deepEqual(rw.map(x => [x.id, x.course]), [['08', 76], ['26', 256], ['03', 24], ['21', 204]]); near(rw[0].len, 4062); near(rw[0].elev, 114.8);
const opp = C.parseRunways({ elev: 0, runways: [{ id: '36/18', dimension: '9000x150', alignment: 2 }] }); assert.deepEqual(opp.map(x => x.course), [2, 182]);
assert.equal(C.bestRunway(rw, m).id, '21');
const v = C.parseNet({ controllers: [{ callsign: 'LLBG_TWR', facility: 4, frequency: '134.600' }, { callsign: 'LLBG_OBS', facility: 0, frequency: '199.998' }, { callsign: 'LLLL_CTR', facility: 6, frequency: '121.400' }, { callsign: 'JFK_TWR', facility: 4, frequency: '119.100' }], atis: [{ callsign: 'LLBG_D_ATIS', atis_code: 'K', frequency: '132.500', text_atis: ['A', 'B'] }] }, 'VATSIM');
const st = C.stations(v, { icao: 'LLBG', iata: 'TLV' }); assert.deepEqual(st.list.map(x => [x.cs, x.guess]), [['LLBG_TWR', false], ['LLLL_CTR', true]]); assert.equal(st.atis[0].kind, 'D'); assert.equal(C.stations(v, { icao: 'KJFK', iata: 'JFK' }).list.length, 1);
const iv = C.parseNet({ clients: { atcs: [{ callsign: 'KJAX_TWR', atcSession: { frequency: 118.3 }, atis: { lines: ['ts', 'info'], revision: 'N' } }] } }, 'IVAO'); assert.equal(iv.list[0].freq, '118.300'); assert.equal(iv.atis[0].code, 'N');
near(C.nm({ lat: 32.0, lon: 34.88 }, { lat: 37.94, lon: 23.94 }), 648, 8); assert.equal(C.parseWind('160/8').wspd, 8); assert.equal(C.parseWind('400/8'), undefined); assert.equal(C.parseWind(''), null); assert.equal(C.parseWind('vrb/3').wdir, 'VRB');
assert.equal(C.findMe({ pilots: [{ cid: 7, callsign: 'ISR1', latitude: 1, longitude: 2, altitude: 300, groundspeed: 0, last_updated: '2026-12-14T00:00:00Z' }] }, 'VATSIM', '7', null).gs, 0); assert.equal(C.findMe({ pilots: [] }, 'VATSIM', '', 'X'), null);
assert.equal(C.parseMetar({ rawOb: 'METAR LLBG 140020Z 19010KT 9999 SCT050 15/04 Q1016 RMK SCT080 RERA', wspd: 10, wdir: 190 }).wet, true);
console.log('core: OK');
// TOC/TOD и путь вдоль маршрута
{ const path = [[32, 34], [32, 35], [33, 35]], a = C.along(path, { lat: 32.05, lon: 34.5 });
  near(a.nm, C.nm({ lat: 32, lon: 34 }, { lat: 32, lon: 34.5 }), 1); assert.ok(a.off > 2.5 && a.off < 3.5); near(a.total, C.nm({ lat: 32, lon: 34 }, { lat: 32, lon: 35 }) + 60, 1);
  const p = C.parsePlan({ origin: { icao_code: 'AAAA', pos_lat: '32', pos_long: '34' }, destination: { icao_code: 'BBBB', pos_lat: '33', pos_long: '35' }, navlog: { fix: [{ ident: 'X', distance: '20', pos_lat: '32', pos_long: '34.4' }, { ident: 'TOC', distance: '15', pos_lat: '32', pos_long: '34.7', altitude_feet: '34000' }, { ident: 'TOD', distance: '40', pos_lat: '32.6', pos_long: '35' }] } });
  assert.deepEqual([p.toc.nm, p.toc.alt, p.tod.nm], [35, 34000, 75]); assert.equal(p.path.length, 5); console.log('OK  TOC/TOD'); }
