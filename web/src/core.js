// Чистые функции без экрана и сети: проверяются в test/core.test.mjs.
const num = v => { if (v === null || v === undefined || v === '' || typeof v === 'object' || typeof v === 'boolean') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const str = v => (typeof v === 'string' && v.trim()) || (typeof v === 'number' ? String(v) : null);
const arr = v => Array.isArray(v) ? v : v && typeof v === 'object' && Object.keys(v).length ? [v] : [];
export const FT = 0.3048, INHG = 33.8639, LB = 0.45359237;
const unix = v => { if (!v) return null; const n = Number(v); const t = Number.isFinite(n) ? n * 1000 : Date.parse(v); return Number.isFinite(t) ? t : null; };
const secs = v => { if (v === null || v === undefined || v === '') return null; if (/^\d+:\d\d(:\d\d)?$/.test(v)) { const p = v.split(':').map(Number); return p[0] * 3600 + p[1] * 60 + (p[2] || 0); } return num(v); };

/** Ответ SimBrief (json=v2 или v1) -> план в килограммах, метрах и гектопаскалях. */
/** Top of Climb и Top of Descent из навлога SimBrief: место и сколько миль от вылета по маршруту. */
function tops(fx, from, to) {
  const out = { toc: null, tod: null, prof: [] }; let nm = 0;
  if (from && num(from.elevation) !== null) out.prof.push([0, num(from.elevation)]);
  for (const f of fx) {
    nm += num(f.distance) || 0; const id = str(f.ident);
    if (num(f.altitude_feet) !== null) out.prof.push([nm, num(f.altitude_feet)]);
    if ((id === 'TOC' || id === 'TOD') && num(f.pos_lat) !== null) out[id.toLowerCase()] = { lat: num(f.pos_lat), lon: num(f.pos_long), nm, alt: num(f.altitude_feet), t: num(f.time_total) };
  }
  if (out.prof.length && to && num(to.elevation) !== null) out.prof[out.prof.length - 1][1] = num(to.elevation);   // последняя точка навлога: аэродром прибытия
  return out;
}
/** Высота по плану на расстоянии d от вылета: линейно между точками профиля. */
export function planAlt(prof, d) {
  if (!prof || !prof.length || typeof d !== 'number') return null;
  if (d <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) if (d <= prof[i][0]) { const [a, x] = prof[i - 1], [b, y] = prof[i]; return b > a ? x + (y - x) * (d - a) / (b - a) : y; }
  return prof[prof.length - 1][1];
}
/** Сколько миль от вылета по маршруту до точки me: проекция на ближайший участок пути. */
export function along(path, me) {
  if (!path || path.length < 2 || !me || typeof me.lat !== 'number') return null;
  const k = Math.cos(me.lat * Math.PI / 180); let best = Infinity, at = null, cum = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = { lat: path[i][0], lon: path[i][1] }, b = { lat: path[i + 1][0], lon: path[i + 1][1] }, len = nm(a, b);
    const ax = (b.lon - a.lon) * k, ay = b.lat - a.lat, px = (me.lon - a.lon) * k, py = me.lat - a.lat, L = ax * ax + ay * ay;
    const t = L ? Math.max(0, Math.min(1, (px * ax + py * ay) / L)) : 0, q = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t }, d = nm(me, q);
    if (d < best) { best = d; at = cum + len * t; }
    cum += len;
  }
  return { nm: at, off: best, total: cum };
}
export function parsePlan(d) {
  if (!d || !d.origin || !d.destination) throw new Error('в ответе SimBrief нет плана полёта');
  const k = /^lb/i.test(d.params?.units || '') ? LB : 1, kg = v => { const n = num(v); return n === null ? null : n * k; };
  const ap = a => a && { icao: str(a.icao_code), iata: str(a.iata_code), name: str(a.name), elev: num(a.elevation), ta: num(a.trans_alt), rwy: str(a.plan_rwy), lat: num(a.pos_lat), lon: num(a.pos_long) };
  const rw = r => ({ id: str(r.identifier), len: num(r.length) * FT, tora: num(r.length_tora) * FT, lda: num(r.length_lda) * FT, elev: num(r.elevation), slope: num(r.gradient), course: num(r.true_course), ils: num(r.ils_frequency),
    flap: str(r.flap_setting), thrust: str(r.thrust_setting), flex: num(r.flex_temperature), v1: num(r.speeds_v1), vr: num(r.speeds_vr), v2: num(r.speeds_v2), other: num(r.speeds_other), otherId: str(r.speeds_other_id), mtow: kg(r.max_weight), mlw: kg(r.max_weight_dry), hw: num(r.headwind_component), bleed: str(r.bleed_setting), ice: str(r.anti_ice_setting) });
  const t = d.tlr?.takeoff, l = d.tlr?.landing, g = d.general || {}, w = d.weights || {}, f = d.fuel || {}, c = t?.conditions;
  const alt = arr(d.alternate)[0];
  return {
    made: unix(d.params?.time_generated), airac: str(d.params?.airac),
    flight: (str(g.icao_airline) || '') + (str(g.flight_number) || ''), type: str(d.aircraft?.icaocode) || str(d.aircraft?.icao_code), typeName: str(d.aircraft?.name), reg: str(d.aircraft?.reg), engine: str(d.aircraft?.engines), api: d.api_params || null,
    from: ap(d.origin), to: ap(d.destination), alt: alt ? ap(alt) : null,
    route: str(g.route), sid: str(g.sid_ident), sidTrans: str(g.sid_trans), star: str(g.star_ident), starTrans: str(g.star_trans), fl: num(g.initial_altitude), ci: str(g.costindex), nm: num(g.route_distance),
    ete: secs(d.times?.est_time_enroute), out: unix(d.times?.est_out), on: unix(d.times?.est_on), off: unix(d.times?.est_off),
    tow: kg(w.est_tow), zfw: kg(w.est_zfw), ldw: kg(w.est_ldw), mtow: kg(w.max_tow), mtowStruct: kg(w.max_tow_struct), oew: kg(w.oew), pax: num(w.pax_count), payload: kg(w.payload), cargo: kg(w.cargo),
    fuel: kg(f.plan_ramp), fuelLand: kg(f.plan_landing), taxi: kg(f.taxi),
    tlr: t ? { cond: c ? { rwy: str(c.planned_runway), tow: kg(c.planned_weight), wdir: num(c.wind_direction), wspd: num(c.wind_speed), oat: num(c.temperature), qnh: num(c.altimeter) && num(c.altimeter) * INHG, surface: str(c.surface_condition) } : null, rwys: arr(t.runway).map(rw) } : null,
    ldg: l ? arr(l.runway).map(rw) : [], ldgCond: l?.conditions ? { rwy: str(l.conditions.planned_runway), kg: kg(l.conditions.planned_weight), oat: num(l.conditions.temperature), qnh: num(l.conditions.altimeter) && num(l.conditions.altimeter) * INHG } : null,
    path: [ap(d.origin), ...arr(d.navlog?.fix).map(x => ({ lat: num(x.pos_lat), lon: num(x.pos_long) })), ap(d.destination)].filter(x => x && x.lat !== null && x.lon !== null).map(x => [x.lat, x.lon]),
    ...tops(arr(d.navlog?.fix), d.origin, d.destination),
    ldgT: parseLandingTable(str(d.text?.tlr_section), num(l?.conditions?.planned_weight), k),
  };
}

/** Таблица «LANDING DISTANCE» из текста отчёта SimBrief: Vref и дистанции по массам. Ничего не угадывает: не сошлось с планом, значит null. */
export function parseLandingTable(text, planned, k = 1) {
  if (!text || !planned) return null;
  const s = text.replace(/<[^>]+>/g, ' '), u = /\d{3,5} FT\b/.test(s) ? FT : /\d{3,5} M\b/.test(s) ? 1 : 0, m = s.match(/LANDING DISTANCE - FLAPS (\S+)([\s\S]*?)HW\/KT[\s\S]*?TW\/KT\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/);
  if (!u || !m || !/ACTUAL\s+FACTORED\s+LDW\s+VREF\s+DRY\s+WET\s+DRY\s+WET/.test(m[2])) return null;
  const rows = [...m[2].matchAll(/(\/?)\s*\b(\d{2,6})\s+(\d{2,3})\s+(\d{3,5})\s+(\d{3,5})\s+(\d{3,5})\s+(\d{3,5})(?=\s|$)/g)].map(r => r.slice(1).map((x, i) => i ? Number(x) : x));
  const mark = rows.find(r => r[0] === '/'); if (rows.length < 2 || !mark) return null;
  const scale = [1, 10, 100, 1000].find(x => Math.abs(mark[1] * x / planned - 1) < .04); if (!scale) return null;
  return { flap: m[1], tw: m.slice(3, 7).map(x => x * u), rows: rows.map(r => ({ kg: r[1] * scale * k, vref: r[2], d: r.slice(3).map(x => x * u) })).sort((a, b) => a.kg - b.kg) };
}
/** Vref и дистанции для массы между строками таблицы; за её краями данных нет. Встречный ветер в запас не берём, попутный прибавляем. */
export function landingAt(t, kg, wet, hw) {
  const R = t?.rows; if (!R || !(kg > 0)) return null; const step = R[1].kg - R[0].kg, n = R.length - 1; if (kg < R[0].kg - step / 2 || kg > R[n].kg + step / 2) return null;
  let i = 0; while (i < n - 1 && kg > R[i + 1].kg) i++; const a = R[i], b = R[i + 1], f = (kg - a.kg) / (b.kg - a.kg), L = (x, y) => x + (y - x) * f, j = wet ? 1 : 0, tail = hw < 0 ? -hw : 0;
  return { vref: Math.round(L(a.vref, b.vref)), act: L(a.d[j], b.d[j]) + tail * t.tw[j], req: L(a.d[j + 2], b.d[j + 2]) + tail * t.tw[j + 2] };
}

/** METAR из AviationWeather.gov. Направление ветра истинное. */
export function parseMetar(m) {
  if (!m) return null;
  const raw = m.rawOb || '', q = num(m.altim), wx = m.wxString || '', base = raw.split(/\s(?:TEMPO|BECMG|NOSIG|RMK)\b/)[0];
  const ceil = (m.clouds || []).filter(c => /BKN|OVC|OVX|VV/.test(c.cover) && num(c.base) !== null).map(c => c.base);
  const vis = /\bCAVOK\b/.test(base) ? '10+' : (x => x ? (x[1] === '9999' ? '10+' : String(Number(x[1]) / 1000).replace('.', ',')) : null)(base.match(/\s(\d{4})(?:NDV)?(?=\s)/));
  return { icao: m.icaoId, raw, at: num(m.obsTime) && m.obsTime * 1000, oat: num(m.temp), dew: num(m.dewp), wdir: m.wdir === 'VRB' ? 'VRB' : num(m.wdir), wspd: num(m.wspd), gust: num(m.wgst), qnh: q === null ? null : q < 50 ? q * INHG : q, vis, visSm: vis === null ? str(m.visib) : null, ceil: ceil.length ? Math.min(...ceil) : null, cat: m.fltCat || null, wx,
    wet: /(?:^|[\s+-])(?:VC)?(?:TS|SH|FZ)?(?:DZ|RA|SN|SG|PL|GR|GS|UP)/.test(wx) || /\sRE(?:TS|SH|FZ)?(?:DZ|RA|SN)/.test(raw), snow: /SN|SG|PL|FZ/.test(wx) };
}

/** Составляющие ветра по истинному курсу полосы. Переменный ветер считаем попутным; порыв учитываем, если он попутный или боковой. */
export function wind(m, course) {
  if (!m || m.wspd === null || course === null || course === undefined) return null;
  if (m.wspd === 0) return { hw: 0, xw: 0 };
  if (m.wdir === 'VRB') return { hw: -(m.gust || m.wspd), xw: m.gust || m.wspd, vrb: true };
  if (m.wdir === null) return null;
  const a = (m.wdir - course) * Math.PI / 180, c = Math.cos(a), hw = (c < -1e-9 ? m.gust || m.wspd : m.wspd) * c;
  return { hw: hw || 0, xw: (m.gust || m.wspd) * Math.sin(a) || 0 };
}

/** Полосы из справочника AviationWeather.gov, если их нет в плане. Уклона и TORA там нет: длина полная, уклон 0. */
export function parseRunways(a) {
  const out = [];
  for (const r of a?.runways || []) {
    const ids = String(r.id).split('/'), len = num(String(r.dimension).split('x')[0]), al = num(r.alignment);
    ids.forEach((id, i) => { if (/^\d{1,2}[LRC]?$/.test(id) && len) out.push({ id, len: len * FT, tora: len * FT, elev: num(a.elev) === null ? null : a.elev / FT, slope: 0, course: al === null ? Number(id.replace(/\D/g, '')) * 10 : (al + (Math.abs(((Number(id.replace(/\D/g, '')) * 10 - al) % 360 + 540) % 360 - 180) > 90 ? 180 : 0)) % 360, approx: true }); });
  }
  return out;
}
/** Частоты ATIS из справочника: «ATIS,132.5;TWR,121.5». Всё ниже 118 МГц это маяки, их не слушают на связной станции. */
export const atisFreq = a => [...String(a?.freqs || '').matchAll(/(?:^|;)(?:D-)?ATIS[^,;]*,([\d.]+)/g)].map(m => Number(m[1])).filter(f => f >= 118 && f < 137).map(f => f.toFixed(3));
export const bestRunway = (rwys, m) => { const s = rwys.map(r => ({ r, w: wind(m, r.course) })).filter(x => x.w && !x.w.vrb); if (!s.length || s.every(x => Math.abs(x.w.hw) < 1)) return null; return s.sort((a, b) => (b.w.hw - a.w.hw > 1 ? 1 : a.w.hw - b.w.hw > 1 ? -1 : b.r.len - a.r.len))[0].r; };

const POS = { DEL: 1, GND: 2, TWR: 3, DEP: 4, APP: 5, CTR: 6, FSS: 6 }, NAME = { DEL: 'Delivery', GND: 'Ground', TWR: 'Tower', DEP: 'Departure', APP: 'Approach', CTR: 'Control', FSS: 'Radio' };
/** Диспетчеры и ATIS из общей выгрузки сети в одном виде. */
export function parseNet(d, net) {
  const list = [], atis = [];
  const add = (cs, freq, text) => { const p = cs.split('_'), pos = p[p.length - 1]; if (p.length > 1 && POS[pos] && freq && !/^199/.test(freq)) list.push({ cs, pre: p[0], pos, freq, text }); };
  if (net === 'IVAO') for (const a of d?.clients?.atcs || []) {
    const fr = a.atcSession?.frequency ? a.atcSession.frequency.toFixed(3) : null, lines = (a.atis?.lines || []).slice(1);
    add(a.callsign, fr, lines.join(' ')); if (lines.length && a.atis.revision) atis.push({ icao: a.callsign.split('_')[0], kind: '', code: a.atis.revision, freq: fr, text: lines.join(' ') });
  } else {
    for (const c of d?.controllers || []) if (c.facility > 0) add(c.callsign, c.frequency, (c.text_atis || []).join(' '));
    for (const a of d?.atis || []) { const p = a.callsign.split('_'); atis.push({ icao: p[0], kind: p.length > 2 ? p[1] : '', code: a.atis_code || '', freq: a.frequency, text: (a.text_atis || []).join(' ') }); }
  }
  return { list, atis };
}
/** Кто может понадобиться в аэропорту. Центр подбирается по первым буквам ICAO, это догадка. */
export function stations(net, ap) {
  if (!net || !ap?.icao) return { list: [], atis: [] };
  const own = p => p === ap.icao || (ap.iata && p === ap.iata) || (/^K/.test(ap.icao) && p === ap.icao.slice(1));
  return { list: net.list.filter(c => own(c.pre) || (POS[c.pos] === 6 && c.pre.length === 4 && c.pre.slice(0, 2) === ap.icao.slice(0, 2))).map(c => ({ ...c, name: NAME[c.pos], guess: !own(c.pre) })).sort((a, b) => POS[a.pos] - POS[b.pos]), atis: net.atis.filter(a => own(a.icao)) };
}
export const ERR = { InvalidData: 'неполные данные', OperatingEmptyWeight: 'масса меньше массы пустого самолёта', StructuralMtow: 'масса выше максимальной взлётной, 79 т', MaximumPressureAlt: 'аэродром слишком высоко для модели', MaximumTemperature: 'слишком жарко: температура выше предела модели', CgOutOfLimits: 'центровка вне допустимых пределов', VmcgVmcaLimits: 'скорости ниже минимально управляемых', MaximumTireSpeed: 'превышена скорость для шин', MaximumTailwind: 'попутный ветер больше 15 узлов', MaximumRunwaySlope: 'уклон полосы больше 2%', TooHeavy: 'самолёт слишком тяжёлый для этой полосы и погоды', TooLight: 'слишком короткая полоса для этих условий' };

/** Собственная позиция из сети: по номеру участника, иначе по позывному из плана. */
export function findMe(d, net, id, cs) {
  const ps = net === 'IVAO' ? d?.clients?.pilots : d?.pilots; if (!ps) return null;
  const p = (id && ps.find(x => String(x.cid ?? x.userId) === id)) || (!id && cs && ps.find(x => x.callsign === cs)); if (!p) return null;
  const t = net === 'IVAO' ? p.lastTrack : p; if (!t) return null;
  return { cs: p.callsign, lat: num(t.latitude), lon: num(t.longitude), alt: num(t.altitude), gs: num(t.groundspeed ?? t.groundSpeed), at: unix(p.last_updated || t.timestamp) };
}
export function nm(a, b) { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(h))); }
/** Ветер вида "160/8", "VRB/3", "160/8G20". Пустая строка: нет данных; неверная: undefined. */
export function parseWind(s) { s = String(s).trim().toUpperCase(); if (!s) return null; const m = s.match(/^(VRB|\d{1,3})\s*[\/ °]\s*(\d{1,2})(?:G(\d{1,2}))?$/); if (!m || (m[1] !== 'VRB' && +m[1] > 360)) return undefined; return { wdir: m[1] === 'VRB' ? 'VRB' : +m[1], wspd: +m[2], gust: m[3] ? +m[3] : null }; }
