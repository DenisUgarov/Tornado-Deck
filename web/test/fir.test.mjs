// Диспетчерские зоны: точка в зоне, следующая зона по маршруту, кто из диспетчеров её ведёт.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const out = await build({ entryPoints: ['src/fir.js'], bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error' });
const Z = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const tlv = Z.main(Z.zonesAt(32.0, 34.9)); assert.equal(tlv.id, 'LLLL'); assert.equal(tlv.c, 'Израиль');
assert.equal(Z.main(Z.zonesAt(35.1, 33.4)).id.split('-')[0], 'LCCC');             // Кипр
assert.equal(Z.main(Z.zonesAt(51.5, -0.1)).id, 'EGTT');                            // Лондон
assert.equal(Z.main(Z.zonesAt(40.0, -40.0)).id, 'LPPO');                           // Санта-Мария над океаном
assert.equal(Z.main(Z.zonesAt(50.0, -30.0)).id, 'EGGX');                           // Шанвик, а не служебное NAT
assert.deepEqual(Z.zonesAt(null, 1), []);

// Баку → Тель-Авив: из Азербайджана дальше Грузия или Армения, но не сам Азербайджан
const path = [[40.47, 50.05], [40.0, 45.0], [38.0, 40.0], [35.0, 36.0], [32.01, 34.88]];
const nx = Z.next(path, 40.47, 50.05, Z.main(Z.zonesAt(40.47, 50.05)));
assert.ok(nx && nx.zone.id.split('-')[0] !== 'UBBA' && nx.nm > 20 && nx.nm < 300, JSON.stringify(nx && [nx.zone.id, nx.nm]));
// в последней зоне маршрута следующей нет
assert.equal(Z.next(path, 32.05, 34.9, tlv), null);

const list = [{ cs: 'LLLL_CTR', pos: 'CTR' }, { cs: 'LLBG_TWR', pos: 'TWR' }, { cs: 'LCCC_E_CTR', pos: 'CTR' }, { cs: 'EURN_FSS', pos: 'FSS' }, { cs: 'EDGG_CTR', pos: 'CTR' }];
assert.deepEqual(Z.covering(Z.zonesAt(32.0, 34.9), list).map(c => c.cs), ['LLLL_CTR']);
assert.deepEqual(Z.covering(Z.zonesAt(35.1, 33.4), list).map(c => c.cs), ['LCCC_E_CTR']);
assert.ok(Z.covering(Z.zonesAt(60.0, 10.7), list).some(c => c.cs === 'EURN_FSS'));   // Осло под общим центром EuroNorth
assert.equal(Z.main(Z.zonesAt(39.2, 38.6)).id, 'LTAA');                            // Анкара, а не сетевое объединение LTXX
assert.ok(Z.covering(Z.zonesAt(39.2, 38.6), [{ cs: 'ANK_CTR', pos: 'CTR' }]).length === 1); // но диспетчер LTXX её ведёт
console.log('fir: ok');
