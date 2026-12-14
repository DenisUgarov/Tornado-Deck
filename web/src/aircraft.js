// Самолёты: типы SimBrief (types.json, снимок 14.12.2026) и дополнения для MSFS по производителям.
import TYPES from './types.json' with { type: 'json' };
export { TYPES };
// производитель, модель, тип SimBrief, семейство двигателя ('' = не различаем), признак в названии или пути
const A = (maker, rows) => rows.map(([name, icao, eng, re]) => ({ id: `${maker} ${name}`, maker, name, icao, eng, re }));
export const ADDONS = [
  ...A('Fenix', [['A319 CFM', 'A319', 'CFM', /(fenix|fnx).*a?319.*cfm/], ['A319 IAE', 'A319', 'IAE', /(fenix|fnx).*a?319.*iae/], ['A320 CFM', 'A320', 'CFM', /(fenix|fnx).*a?320.*cfm/], ['A320 IAE', 'A320', 'IAE', /(fenix|fnx).*a?320.*iae/], ['A321 CFM', 'A321', 'CFM', /(fenix|fnx).*a?321.*cfm/], ['A321 IAE', 'A321', 'IAE', /(fenix|fnx).*a?321.*iae/],
    ['A319', 'A319', '', /(fenix|fnx).*a?319/], ['A321', 'A321', '', /(fenix|fnx).*a?321/], ['A320', 'A320', '', /(fenix|fnx).*a?32/]]),
  ...A('FlyByWire', [['A32NX (A320neo)', 'A20N', 'LEAP', /(flybywire|fbw|a32nx).*(a32|neo)|a32nx/], ['A380X', 'A388', '', /(flybywire|fbw).*a38|a380x/]]),
  ...A('FSLabs', [['A321neo LEAP', 'A21N', 'LEAP', /fslabs.*a321.*(neo leap|-25\d)/], ['A321neo PW', 'A21N', 'PW', /fslabs.*a321.*(neo pw|-27\d)/], ['A321ceo', 'A321', '', /fslabs.*a321/]]),
  ...A('Headwind', [['A330-900neo', 'A339', '', /(headwind|hwd).*(a33|339)/]]),
  ...A('iniBuilds', [['A300-600F', 'A30F', '', /a300.*600.?f|a300-f|smksnow/], ['A300-600R', 'A306', '', /a300/], ['A310-300', 'A310', '', /(ini|microsoft).*a310|a310-300/], ['A350-900', 'A359', '', /a350.?900/], ['A350-1000', 'A35K', '', /a350.?1000/], ['A340-300', 'A343', '', /inib.*a340.?300/], ['A330-200', 'A332', '', /(inib|microsoft).*a330.?200/], ['A330-300', 'A333', '', /(inib|microsoft).*a330.?300/], ['A320neo', 'A20N', 'LEAP', /inib.*a320 ?neo/], ['A321neo LR', 'A21N', '', /(inib|microsoft).*a321/]]),
  ...A('LVFR / Horizon', [['A318 CFM', 'A318', 'CFM', /a318/], ['A319 CFM', 'A319', 'CFM', /(lvfr|a319ceo|acj319).*a?319.*cfm/], ['A319 IAE', 'A319', 'IAE', /(lvfr|a319ceo|acj319).*a?319.*iae/], ['A319', 'A319', '', /lvfr.*a?319/], ['A330-900', 'A339', '', /a330.?900/], ['A321neo', 'A21N', '', /lvfr.*a321.?neo/]]),
  ...A('Aerosoft', [['A330-300', 'A333', '', /aerosoft.*a33/], ['CRJ-550', 'CRJ5', '', /crj.?550/], ['CRJ-700', 'CRJ7', '', /crj.?700/], ['CRJ-900', 'CRJ9', '', /crj.?900/], ['CRJ-1000', 'CRJX', '', /crj.?1000/]]),
  ...A('PMP', [['A330-300', 'A333', '', /(amp-airbus|pmp).*a330.?300/]]),
  ...A('Synaptic', [['A220-100', 'BCS1', '', /a220.?100/], ['A220-300', 'BCS3', '', /synaptic.*a220|a220.?300/]]),
  ...A('PMDG', [['737-600', 'B736', '', /737.?600/], ['737-700', 'B737', '', /737.?700/], ['737-800', 'B738', '', /737.?800/], ['737-900', 'B739', '', /737.?900/], ['777-200ER', 'B772', '', /777.?200er/], ['777-200LR', 'B77L', '', /777.?200lr/], ['777F', 'B77F', '', /777.?(200)?f/], ['777-300ER', 'B77W', '', /777.?300/]]),
  ...A('iFly', [['737 MAX 8', 'B38M', '', /737.?(max.?8|8 ?max)|\b7m8\b/]]),
  ...A('HorizonSim', [['787-9 GE', 'B789', 'GE', /787.?9.*(genx|\(ge\)|_ge_)/], ['787-9 RR', 'B789', 'RR', /787.?9.*(trent|\(rr\)|_rr_)/], ['787-9', 'B789', '', /787.?9/]]),
  ...A('Asobo / Microsoft', [['787-10', 'B78X', '', /787.?10/], ['787-8', 'B788', '', /787.?8/], ['747-8', 'B748', '', /747.?8/], ['A320neo', 'A20N', 'LEAP', /a320.?neo/], ['ATR 42-600', 'AT46', '', /atr.?42/], ['ATR 72-600', 'AT76', '', /atr.?72/], ['Citation CJ4', 'C25C', '', /\bcj4/], ['Citation Longitude', 'C700', '', /longitude/], ['TBM 930', 'TBM9', '', /tbm.?9/], ['King Air 350', 'B350', '', /king ?air.?350/], ['Baron G58', 'BE58', '', /baron.?g?58/], ['Cessna 208B', 'C208', '', /208b|grand.caravan/], ['Cessna 172', 'C172', '', /\bc?172|skyhawk/]]),
  ...A('FlightFX', [['Vision Jet', 'SF50', '', /vision ?jet|sf50/], ['HondaJet', 'HDJT', '', /honda ?jet/]]),
  ...A('TFDi Design', [['MD-11', 'MD11', '', /md-?11(?!f)/], ['MD-11F', 'MD1F', '', /md-?11f/]]),
  ...A('FlightSim Studio', [['E170', 'E170', '', /e-?170/], ['E175', 'E175', '', /e-?175/], ['E190', 'E190', '', /e-?190/], ['E195', 'E195', '', /e-?195/]]),
  ...A('Just Flight', [['146-200', 'B462', '', /146-?200/], ['146-300', 'B463', '', /146-?300/], ['Avro RJ70', 'RJ70', '', /rj-?70/], ['Avro RJ85', 'RJ85', '', /rj-?85/], ['Avro RJ100', 'RJ1H', '', /rj-?100/]]),
  ...A('COWS', [['DA42', 'DA42', '', /\bda42/]]),
];
const ALIAS = { A33F: 'A333', S22T: 'SR2T', B38X: 'B38M' };
export const typeName = t => TYPES[t]?.[0] || t || 'неизвестный тип';
export const hasTlr = t => !!TYPES[t]?.[1];
export const byId = id => id?.startsWith('type:') ? { id, maker: '', name: typeName(id.slice(5)), icao: id.slice(5), eng: '' } : ADDONS.find(a => a.id === id) || null;
/** Что запущено: {title, path, icao}. Обозначение из aircraft.cfg главнее, название нужно для производителя и двигателя. */
export function identify(s) {
  if (!s) return null; const raw = (s.icao || '').trim().toUpperCase(), code = ALIAS[raw] || raw, t = `${s.path || ''} ${s.title || ''}`.toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ');
  if (/\b(h145|h160|helicopter|generic)\b/.test(t)) return null;
  const a = ADDONS.find(x => x.re.test(t) && (!TYPES[code] || x.icao === code)); if (a) return a;
  return TYPES[code] ? byId('type:' + code) : null;
}
/** Самолёт запущен, но данных по нему нет: показываем его название, а не тип из плана. */
export const unknown = s => ({ id: '', maker: '', name: s.title, icao: (s.icao || '').trim().toUpperCase() || 'тип неизвестен', eng: '' });
export const engineOf = s => { s = (s || '').toUpperCase(); return /LEAP/.test(s) ? 'LEAP' : /CFM/.test(s) ? 'CFM' : /IAE|V25/.test(s) ? 'IAE' : /GENX|GE ?9|CF6/.test(s) ? 'GE' : /TRENT|^RB|RR/.test(s) ? 'RR' : /PW/.test(s) ? 'PW' : ''; };
/** Своя модель есть только для A320-251N: с другим двигателем её таблицы неверны. */
export const hasModel = (icao, eng) => icao === 'A20N' && (!eng || eng === 'LEAP');
/** Скорость захода: у Airbus FCOM задаёт VLS + 1/3 встречного ветра (от 5 до 15), у Boeing с автоматом тяги Vref + 5. Для остальных правила не знаем. */
export const vapp = (icao, vref, hw) => /^(A318|A319|A32\d|A2[01]N|A33\d|A34\d)$/.test(icao) ? vref + Math.round(Math.min(15, Math.max(5, hw / 3))) : /^(B7[3-8]\w|B3[89]M|B78X|BBJ\d)$/.test(icao) ? vref + 5 : null;
/** Насколько план SimBrief годится для сегодняшних условий. Хуже плана: цифрам верить нельзя. */
export function worse(now, plan) {
  const o = [], f = (v, d = 0) => v.toFixed(d).replace('.', ',');
  if (now.tow > plan.tow * 1.005) o.push(`масса больше на ${f((now.tow - plan.tow) / 1000, 1)} т`);
  if (now.oat > plan.oat + 2) o.push(`теплее на ${f(now.oat - plan.oat)}°`);
  if (now.hw < plan.hw - 3) o.push(`по курсу ветер хуже на ${f(plan.hw - now.hw)} узлов`);
  if (now.qnh < plan.qnh - 5) o.push(`QNH ниже на ${f(plan.qnh - now.qnh)}`);
  if (now.cond !== 'Dry' && plan.surface === 'dry') o.push('полоса уже не сухая'); else if (/^Contam/.test(now.cond) && !/contam|snow|slush|water|ice/i.test(plan.surface || '')) o.push('полоса загрязнена');
  return o;
}
