import * as C from './core.js';
import * as Z from './fir.js';
import { takeoff, crosswindLimit, landingA20N } from './perf.ts';
import demo from './demo.js';
import * as T from './aircraft.js';
import { decode, UNITS, SAMPLE } from './decode.js';
import { pick, REPO } from './update.js';

const $ = s => document.querySelector(s), esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), NA = 'N/A';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('df.' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('df.' + k, JSON.stringify(v)); } catch { /* хранилище недоступно: работаем без него */ } };
const cfg = { sb: '', home: '', net: 'VATSIM', id: '', theme: 'auto', skin: 'new', chan: 'stable', ...load('cfg', {}) };
const st = { tab: 0, wx: null, wxi: load('wxi', ''), wxBad: '', wxOk: {}, frq: {}, win: '', winA: '', raw: load('plan', null), demo: load('demo', false), plan: null, planErr: '', busy: false, metar: load('metar', {}), taf: {}, rwy: {}, net: null, netAt: 0, me: null, netErr: '', wxErr: '', ed: load('ed', {}), showAtis: '', ac: load('ac', ''), mode: '', sim: null, simErr: /^http|DENFlight/.test(location.protocol + navigator.userAgent) ? '' : 'открой приложение через мост' };
const f0 = v => v === null || v === undefined || !Number.isFinite(v) ? NA : String(Math.round(v));
const ru = (v, d = 1) => v === null || v === undefined || !Number.isFinite(v) ? NA : v.toFixed(d).replace('.', ',');
const tn = v => ru(v === null || v === undefined ? null : v / 1000);
const hm = t => t ? new Date(t).toISOString().slice(11, 16) : NA;
const dur = s => s === null || s === undefined ? NA : `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`;
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'только что' : m < 90 ? `${m} мин назад` : `${Math.round(m / 60)} ч назад`; };
const minus = v => String(v).replace('-', '−');
try { if (st.raw) st.plan = C.parsePlan(st.raw); } catch { st.raw = null; }

// ---------- сеть ----------
async function get(url, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, cache: 'no-store' }); if (r.status === 204) return null;
    let j = null; try { j = await r.json(); } catch { /* не JSON */ }
    if (!r.ok) throw Object.assign(new Error('код ' + r.status), { body: j });
    if (j === null) throw new Error('пустой ответ'); return j;
  } catch (e) { if (e.name === 'AbortError') throw new Error('долго не отвечает'); if (e instanceof TypeError) throw new Error('нет связи'); throw e; } finally { clearTimeout(t); }
}
/** manual: нажата кнопка. Сам по себе не возвращает план, который ты сбросил. */
async function loadPlan(manual = true) {
  if (!cfg.sb || st.busy) return; st.busy = true; st.planErr = ''; draw();
  try { const id = cfg.sb, d = await get(`https://www.simbrief.com/api/xml.fetcher.php?${/^\d+$/.test(id) ? 'userid' : 'username'}=${encodeURIComponent(id)}&json=1`), p = C.parsePlan(d); if (manual || p.made !== load('gone', null)) { save('gone', null); setPlan(d, p, false); } }
  catch (e) { const s = e.body?.fetch?.status; st.planErr = /No flight plan/i.test(s || '') ? 'SimBrief тебя узнал, но готового плана там нет. Составь план (Generate) и загрузи снова.' : /Unknown User/i.test(s || '') ? 'SimBrief не знает такого имени или номера.' : s ? `SimBrief ответил: ${s}` : `План не загрузился: ${e.message}`; }
  st.busy = false; draw(); refreshWx(true);
}
function setPlan(raw, p, isDemo) {
  if (p.made !== st.plan?.made || isDemo !== st.demo) { st.ed = {}; save('ed', {}); st.wx = null; }
  const { navlog, text, ...small } = raw; if (navlog?.fix) small.navlog = { fix: [].concat(navlog.fix).map(f => ({ ident: f.ident, pos_lat: f.pos_lat, pos_long: f.pos_long, distance: f.distance, altitude_feet: f.altitude_feet, time_total: f.time_total })) };   // точки маршрута нужны для зон
  st.raw = small; st.plan = p; st.demo = isDemo; save('demo', isDemo); if (text?.tlr_section) small.text = { tlr_section: text.tlr_section }; save('plan', small);
}
// ---------- симулятор ----------
// IOS: программа для iPad (ios/), страница приходит по своей схеме denfx://app, погоду и данные симулятора (по USB) отдаёт сама программа по тем же адресам, что сервер.
const IOS = location.protocol === 'denfx:', APK = !IOS && /DENFlight/.test(navigator.userAgent), HTTP = IOS || /^http/.test(location.protocol), BRIDGE = APK && !IOS ? 'https://bridge.denflight/state' : HTTP ? '/state' : '';
let simBusy = false, simFail = 0;
async function refreshSim() {
  if (!BRIDGE || simBusy) return; simBusy = true; const old = JSON.stringify([st.sim, st.simErr]);
  try { const s = await get(BRIDGE, 4000);
    // Мост может подсказать имя SimBrief и свой аэропорт (из настроек компьютера): только если в программе они ещё не вписаны.
    if (s.cfg && typeof s.cfg === 'object') { if (s.cfg.home && !cfg.home) setCfg('home', String(s.cfg.home)); if (s.cfg.sb && !cfg.sb) { setCfg('sb', String(s.cfg.sb)); if (!st.plan) loadPlan(false); } }
    const live =s.data && Date.now() / 1000 - s.at < 15; st.sim = live ? { ...s.data, sim: s.sim, fake: s.fake, at: s.at * 1000 } : null; st.simErr = live ? '' : s.error || 'данные устарели'; simFail = 0; } catch { if (++simFail < 2 && st.sim) { simBusy = false; return; } st.sim = null; st.simErr = 'мост на компьютере не запущен'; }
  simBusy = false; if (old !== JSON.stringify([st.sim, st.simErr])) draw();
}
const position = () => st.sim ? { cs: st.sim.title, lat: st.sim.lat, lon: st.sim.lon, alt: st.sim.alt, gs: st.sim.gs, at: st.sim.at, sim: true } : st.me;
/** Выбор вручную главнее симулятора, симулятор главнее плана. */
function aircraft() {
  const hand = T.byId(st.ac); if (hand) return { ...hand, from: 'выбран вручную' };
  const s = T.identify(st.sim); if (s) return { ...s, from: st.sim.fake ? 'проверка моста' : 'запущен в симуляторе' };
  if (st.sim) return { ...T.unknown(st.sim), from: 'запущен в симуляторе' };   // чужой тип из плана подставлять нельзя
  return st.plan?.type ? { ...T.byId('type:' + st.plan.type), from: st.demo ? 'из примера' : 'из плана SimBrief' } : null;
}
const depIcao = () => (st.ed.icao || st.plan?.from?.icao || '').toUpperCase();
const arrIcao = () => (st.ed.licao || st.plan?.to?.icao || '').toUpperCase();
const HOME = () => /^[A-Z][A-Z0-9]{3}$/.test(cfg.home || '') ? cfg.home : '';   // свой аэропорт: погода по умолчанию
const airports = () => [...new Set([st.wxi, HOME(), depIcao(), arrIcao(), st.plan?.from?.icao, st.plan?.to?.icao, st.plan?.alt?.icao].filter(x => /^[A-Z0-9]{4}$/.test(x || '')))];
let wxAt = 0, wxFor = '';
async function refreshWx(force) {
  const ids = airports(), key = ids.join(); if (!ids.length || (!force && key === wxFor && Date.now() - wxAt < 3e5)) return; wxAt = Date.now(); wxFor = key;
  const A = HTTP ? '/wx/' : 'https://aviationweather.gov/api/data/', q = `?ids=${key}&format=json`;
  const r = await Promise.allSettled([get(A + 'metar' + q), get(A + 'taf' + q), ids.every(i => st.rwy[i]) ? Promise.resolve([]) : get(A + 'airport' + q)]);
  st.wxErr = r[0].status === 'rejected' ? `Погода не обновилась: ${r[0].reason.message}` : '';
  if (r[0].status === 'fulfilled') { for (const i of ids) st.wxOk[i] = true; for (const m of r[0].value || []) st.metar[m.icaoId] = C.parseMetar(m); }
  if (r[1].status === 'fulfilled') for (const t of r[1].value || []) st.taf[t.icaoId] = t.rawTAF;
  if (r[2].status === 'fulfilled') for (const a of r[2].value || []) { st.rwy[a.icaoId] = C.parseRunways(a); st.frq[a.icaoId] = C.atisFreq(a); st.names = { ...st.names, [a.icaoId]: String(a.name || '').trim() }; }
  save('metar', Object.fromEntries(ids.filter(i => st.metar[i]).map(i => [i, st.metar[i]]))); draw();
}
let netBusy = false;
async function refreshNet(old = 55e3) {
  if (netBusy || Date.now() - st.netAt < old) return; netBusy = true; const net = cfg.net;
  try {
    const d = await get(net === 'IVAO' ? 'https://api.ivao.aero/v2/tracker/whazzup' : 'https://data.vatsim.net/v3/vatsim-data.json');
    if (net === cfg.net) { st.net = C.parseNet(d, net); st.me = C.findMe(d, net, cfg.id, st.demo ? '' : st.plan?.flight); st.netErr = ''; }
  } catch (e) { st.netErr = `Сеть ${net} не обновилась: ${e.message}`; }
  netBusy = false; if (net === cfg.net) st.netAt = Date.now(); draw();
}

// ---------- расчёт взлёта ----------
const COND = [['Dry', 'Сухая'], ['Wet', 'Мокрая'], ['Contaminated6mmWater', 'Вода 6 мм'], ['Contaminated13mmWater', 'Вода 13 мм'], ['Contaminated6mmSlush', 'Слякоть 6 мм'], ['Contaminated13mmSlush', 'Слякоть 13 мм'], ['ContaminatedCompactedSnow', 'Укатанный снег'], ['Contaminated5mmWetSnow', 'Мокрый снег 5 мм'], ['Contaminated15mmWetSnow', 'Мокрый снег 15 мм'], ['Contaminated10mmDrySnow', 'Сухой снег 10 мм'], ['Contaminated100mmDrySnow', 'Сухой снег 100 мм']];
const n = s => { if (s === undefined || s === null || String(s).trim() === '') return null; const v = Number(String(s).replace(',', '.').replace('−', '-')); return Number.isFinite(v) ? v : NaN; };
function inputs() {
  const p = st.plan, e = st.ed, icao = depIcao(), own = !!p && icao === p.from.icao, m = st.metar[icao], fresh = m && Date.now() - m.at < 3 * 36e5 ? m : null;
  const rwys = own && p.tlr?.rwys.length ? p.tlr.rwys : st.rwy[icao] || [], id = (e.rwy || (own && p.from.rwy) || C.bestRunway(rwys, fresh)?.id || '').toUpperCase(), r = rwys.find(x => x.id === id);
  const src = {}, v = { icao, rwys, r, m: fresh, rwy: id, src };
  const pick = (k, auto, why) => { const t = e[k] !== undefined, has = auto !== null && auto !== undefined && auto !== ''; src[k] = t ? 'вручную' : has ? why : ''; v[k] = t ? e[k] : has ? auto : null; };
  const at = fresh ? `METAR ${hm(fresh.at)}` : '', from = st.demo ? 'пример' : 'SimBrief', rs = r?.approx ? 'справочник' : from;
  src.icao = e.icao ? 'вручную' : own ? from : ''; src.rwy = e.rwy ? 'вручную' : own && p.from.rwy ? from : id ? 'по ветру' : '';
  const ac = aircraft(), s = st.sim, here = s && s.ground && (!own || C.nm(s, p.from) < 6), sw = here ? s.weight - (own ? p.taxi || 0 : 0) : 0, loaded = here && (!own || !p.zfw || sw > p.zfw * .97), sl = s?.fake ? 'проверка моста' : 'симулятор';
  if (loaded) pick('tow', Math.round(sw / 100) / 10, sl); else pick('tow', p?.tow ? Math.round(p.tow) / 1000 : null, from);
  pick('cg', loaded && s.cg > 5 && s.cg < 60 ? Math.round(s.cg * 10) / 10 : null, sl); v.ac = ac; v.planEng = p && ac && p.type === ac.icao ? T.engineOf(p.engine) || T.engineOf(p.typeName) : ''; v.eng = ac?.eng || v.planEng; v.model = T.hasModel(ac?.icao, v.eng); v.waiting = here && !loaded;
  pick('tora', r ? Math.round(r.tora) : null, rs); pick('slope', r?.slope, r?.approx ? 'принят 0' : rs);
  pick('oat', fresh?.oat, at); pick('qnh', fresh?.qnh ? Math.round(fresh.qnh) : null, at);
  pick('wind', fresh && fresh.wspd !== null && fresh.wdir !== null ? `${fresh.wdir === 'VRB' ? 'VRB' : String(fresh.wdir).padStart(3, '0')}/${fresh.wspd}${fresh.gust ? 'G' + fresh.gust : ''}` : null, at);
  pick('cond', fresh?.wet ? 'Wet' : 'Dry', fresh?.wet ? 'осадки в METAR' : fresh ? at : 'принято');
  const icing = fresh && fresh.oat !== null && fresh.oat <= 10 && (fresh.wet || (fresh.dew !== null && fresh.oat - fresh.dew <= 2));
  v.conf = Number(e.conf ?? 0); v.toga = e.toga === '1'; v.ice = e.ice !== undefined ? Number(e.ice) : icing ? 1 : 0; v.packs = e.packs !== '0'; v.lineup = Number(e.lineup ?? 90);
  v.elev = r?.elev ?? (own ? p.from.elev : null) ?? null; v.course = r?.course ?? (/^\d\d?/.test(id) ? parseInt(id, 10) * 10 : null);
  return v;
}
function compute(v) {
  const miss = [], x = { tow: n(v.tow), tora: n(v.tora), slope: n(v.slope), oat: n(v.oat), qnh: n(v.qnh), cg: n(v.cg) }, w = v.wind === null ? null : C.parseWind(v.wind), model = v.model;
  for (const [k, t] of [['tow', 'взлётная масса'], ['tora', 'длина полосы'], ['slope', 'уклон'], ['oat', 'температура'], ['qnh', 'QNH']]) if ((model || !/tora|slope/.test(k)) && (x[k] === null || Number.isNaN(x[k]))) miss.push(t);
  if (v.course === null) miss.push('полоса'); if (!w) miss.push('ветер, например 160/8'); if (model && v.elev === null) miss.push('высота аэродрома'); if (model && Number.isNaN(x.cg)) miss.push('CG: нужно число');
  if (x.tow !== null && (x.tow < .4 || x.tow > 600 || (model && (x.tow < 30 || x.tow > 110)))) miss.push('масса в тоннах, например 66,4'); if (x.qnh !== null && (x.qnh < 870 || x.qnh > 1085)) miss.push('QNH в гектопаскалях');
  if (model && x.tora !== null && (x.tora < 500 || x.tora > 6500)) miss.push('длина полосы в метрах');
  if (miss.length) return { miss: [...new Set(miss)], warn: [] };
  const wc = C.wind(w, v.course), warn = []; if (!model) return { x, wc, warn };
  const r = takeoff({ tow: x.tow * 1000, forwardCg: x.cg !== null && x.cg < 27, conf: v.conf, tora: x.tora, slope: x.slope, lineup: v.lineup, wind: wc.hw, elev: v.elev, qnh: x.qnh, oat: x.oat, antiIce: v.ice, packs: v.packs, toga: v.toga, cond: v.cond, cg: x.cg ?? undefined });
  const xl = crosswindLimit(v.cond, x.oat);
  if (Math.abs(wc.xw) > xl) warn.push(['red', `Боковой ветер ${Math.round(Math.abs(wc.xw))} узлов больше предела ${Math.round(xl)}`]);
  if (v.r?.approx && v.src.slope !== 'вручную') warn.push(['amber', 'Уклон принят 0, полоса взята целиком: точных данных в плане нет.']);
  if (!v.r) warn.push(['amber', 'Полосы нет в справочнике: курс взят по её номеру.']);
  return { ...r, x, wc, warn };
}
/** Одна кнопка: план, погода и симулятор заново, ручные правки сбрасываются. */
async function go() {
  st.ed = {}; save('ed', {}); if (!cfg.sb && !st.demo) st.planErr = 'Впиши своё имя в SimBrief.';
  await Promise.all([refreshSim(), cfg.sb && !st.demo ? loadPlan() : refreshWx(true)]); draw();
}

// ---------- рисование ----------
const cell = (l, v, u = '', c = '') => `<div class="${c}"><span class="l">${l}</span><b>${v} <small>${u}</small></b></div>`;
const btn = (a, t, k = '') => `<button class="btn ${k}" data-a="${a}">${t}</button>`, note = (k, t) => `<p class="note ${k}">${t}</p>`;
const ic = p => `<svg viewBox="0 0 24 24" stroke-width="1.6">${p}</svg>`;
const needPlan = () => [['np', `<div class="hero"><b class="h">Плана пока нет</b></div><p class="mid big">${cfg.sb ? 'Составь план в SimBrief и нажми «Загрузить план».' : 'Впиши своё имя в SimBrief, и план полёта загрузится сам. Пароль не нужен.'}</p><div class="row fld"><input class="in" data-c="sb" value="${esc(cfg.sb)}" placeholder="Имя или Pilot ID" autocapitalize="off" autocomplete="off" spellcheck="false">${btn('plan', st.busy ? 'Загружаю…' : 'Загрузить план', 'k')}</div>${st.planErr ? note('red', esc(st.planErr)) : ''}<div class="row">${cfg.sb ? sbLink(aircraft()?.icao || '', '', 'Составить план в SimBrief') : ''}${btn('demo', 'Показать пример')}</div>`]];

// Приборы из симулятора (мост): скорость, высота, курс, ветер. Нет значения: N/A.
const num = v => typeof v === 'number' && isFinite(v);
function instr() {
  const s = st.sim; if (!s) return [];
  const v = (x, d = 0) => num(x) ? f0(d ? Math.round(x / d) * d : x) : NA, deg = x => num(x) ? String(Math.round(x) % 360 || 360).padStart(3, '0') : NA;
  return [['fi', `<div class="cells">${cell('Приборная', v(s.ias), 'kt')}${cell(st.plan ? 'Над землёй' : 'Высота', st.plan ? v(s.agl, 10) : v(s.alt, 10), 'ft')}${cell('Вертикальная', num(s.vs) ? (s.vs > 0 ? '+' : '') + f0(Math.round(s.vs / 10) * 10) : NA, 'ft/min')}${cell('Курс', deg(s.hdgm), '°M')}</div>`],
    ['fj', `<div class="cells">${cell('Ветер', num(s.wspd) ? deg(s.wdir) + '/' + f0(s.wspd) : NA, 'kt')}${cell('Снаружи', v(s.oat), '°C')}${cell('QNH', v(s.qnh), 'hPa')}${cell('АП · шасси · закр.', `${s.ap === undefined ? NA : s.ap ? 'ВКЛ' : 'выкл'} · ${s.gear === undefined ? NA : s.gear ? 'вып' : 'убр'} · ${num(s.flaps) ? f0(s.flaps) : NA}`)}</div>`]];
}

// ---------- диспетчерские зоны: где мы, что дальше, есть ли диспетчер ----------
let znKey = '', znVal = null;
function zoneInfo(me) {
  const p = st.plan, key = `${me.lat.toFixed(2)},${me.lon.toFixed(2)},${p ? p.made : ''}`;
  if (key === znKey) return znVal;
  const zs = Z.zonesAt(me.lat, me.lon), cur = Z.main(zs), nx = cur && p && p.path ? Z.next(p.path, me.lat, me.lon, cur) : null;
  znKey = key; return znVal = { zs, cur, nx };
}
function atc(zs) {
  if (!st.net) return `<span class="mid">${st.netErr ? 'нет данных ' + esc(cfg.net) : 'проверяю ' + esc(cfg.net) + '…'}</span>`;
  const l = Z.covering(zs, st.net.list);
  return l.length ? `<b>● ${l.slice(0, 2).map(c => `${esc(c.cs)} ${esc(c.freq)}`).join(', ')}</b>` : `<span class="mid">○ диспетчера нет · UNICOM 122.800</span>`;
}
const zname = z => `<b>${esc(z.n)}</b> <span class="mid">${esc(z.i)}${z.c ? ' · ' + esc(z.c) : ''}</span>`;
function zone() {
  const me = position(); if (!me || me.lat === null || me.lon === null) return [];
  const z = zoneInfo(me);
  if (!z.cur) return [['fz', `<div class="zn"><span class="l">Зона</span><p class="mid">Вне известных диспетчерских зон</p></div>`]];
  const gs = me.gs > 40 ? me.gs : null;
  const nx = z.nx ? `<div class="zr"><div><span class="l">Дальше по плану</span><br>${zname(z.nx.zone)}<br><span class="mid">через ${f0(z.nx.nm)} NM${gs ? ` · ${f0(z.nx.nm / gs * 60)} мин` : ''}</span></div><div class="side">${atc([z.nx.zone])}</div></div>` : '';
  return [['fz', `<div class="zn"><div class="zr"><div><span class="l">Зона сейчас, ${esc(cfg.net)}</span><br>${zname(z.cur)}</div><div class="side">${atc(z.zs)}</div></div>${nx}</div>`]];
}

/** Top of Climb и Top of Descent: по плану SimBrief (точки навлога) и по телеметрии (вертикальная, правило 3:1). */
function tops(p, me, A) {
  const s = st.sim, pos = A ? A.nm : null, total = A ? A.total : p.nm, gs = me && me.gs > 40 ? me.gs : null, fl = p.toc?.alt || p.fl;
  const left = t => t && pos !== null ? t.nm - pos : null;
  const r = { toc: left(p.toc), tod: left(p.tod), fl, gs, rest: pos !== null ? total - pos : null };
  if (me && s && num(s.vs) && s.vs > 300 && fl && me.alt < fl - 200 && gs) r.tocTel = (fl - me.alt) / s.vs * gs / 60;          // долетим до эшелона при этой вертикальной
  if (me && r.rest !== null && me.alt > 3000) r.todTel = r.rest - (me.alt - (p.to.elev || 0)) / 1000 * 3;                       // 3 NM на 1000 футов до аэродрома
  r.climb = r.toc !== null ? r.toc > 0 && (!me || me.alt < (fl || 1e9) - 300) : false;
  return r;
}
/** Вертикальный профиль: план SimBrief пунктиром, твоя фактическая высота сплошной, отклонение словами. */
const trail = [];   // фактический путь в этом полёте: [миля по маршруту, высота], не больше 800 точек
function profile(p, me, A, T) {
  const P = p.prof; if (!P || P.length < 3) return [];
  const pos = A ? A.nm : null, span = A ? A.total : P[P.length - 1][0];
  if (pos !== null && me && (!trail.length || Math.abs(trail[trail.length - 1][0] - pos) >= 2 || Math.abs(trail[trail.length - 1][1] - me.alt) >= 300)) {
    if (trail.length && pos < trail[trail.length - 1][0] - 20) trail.length = 0;   // новый полёт или другой план
    trail.push([pos, me.alt]); if (trail.length > 800) trail.splice(0, trail.length - 800);
  }
  const top = Math.max(...P.map(x => x[1]), me ? me.alt : 0) + 3000, W = 957, H = 240, L = 70, B = 200, Tp = 10;
  const X = d => (L + (W - L - 8) * Math.max(0, Math.min(1, d / span))).toFixed(1), Y = a => (B - (B - Tp) * Math.max(0, a) / top).toFixed(1);
  let g = '';
  for (let f = 10000; f < top; f += 10000) g += `<path d="M${L} ${Y(f)}H${W - 8}" stroke-width="1" stroke-dasharray="1 6"/><text x="${L - 8}" y="${+Y(f) + 7}" font-size="19" text-anchor="end" fill="var(--ink)" stroke="none">FL${f / 100}</text>`;
  const plan = 'M' + P.map(x => X(x[0]) + ' ' + Y(x[1])).join('L');
  const mark = (t, n) => t ? `<path d="M${X(t.nm)} ${B}V${Tp}" stroke-width="1"/><text x="${X(t.nm)}" y="${B + 26}" font-size="20" font-weight="700" text-anchor="middle" fill="var(--ink)" stroke="none">${n}</text>` : '';
  let fact = '', ac = '', dev = null, say = 'Твоя высота появится на графике, когда идёт полёт.';
  if (pos !== null && me) {
    const want = C.planAlt(P, pos); dev = me.alt - want;
    if (trail.length > 1) fact = `<path d="M${trail.map(x => X(x[0]) + ' ' + Y(x[1])).join('L')}" stroke-width="5" stroke-linejoin="round"/>`;
    const x = +X(pos), y = +Y(me.alt), y2 = +Y(want);
    ac = `${Math.abs(dev) >= 500 ? `<path d="M${x} ${y}V${y2}" stroke-width="3" stroke-dasharray="4 4"/><circle cx="${x}" cy="${y2}" r="5" fill="var(--bg)" stroke-width="2.5"/>` : ''}<circle cx="${x}" cy="${y}" r="9" fill="var(--ink)"/>`;
    const ft = v => f0(Math.round(Math.abs(v) / 100) * 100) + ' ft', late = T.tocTel && T.toc > 0 ? T.tocTel - T.toc : null;
    const now = Math.abs(dev) < 500 ? 'по плану' : `на ${ft(dev)} ${dev > 0 ? 'выше' : 'ниже'} плана`;
    say = T.climb ? (late === null ? `Сейчас <b>${now}</b>` : Math.abs(late) < 5 ? `<b>Идёшь по профилю</b>: на эшелон выйдешь у TOC` : `<b>Выйдешь на эшелон на ${f0(Math.abs(late))} NM ${late > 0 ? 'позже' : 'раньше'} TOC</b>, сейчас ${now}`)
      : T.tod !== null && T.tod <= 0 ? (Math.abs(dev) < 500 ? '<b>Снижаешься по профилю</b>' : dev > 0 ? `<b>Выше профиля на ${ft(dev)}</b>: снижайся круче` : `<b>Ниже профиля на ${ft(dev)}</b>: снижение раннее, можно положе`)
      : T.tod !== null && T.tod < 40 && T.tod > 0 ? `<b>Снижение через ${f0(T.tod)} NM</b>, сейчас ${now}`
      : Math.abs(dev) < 500 ? '<b>Идёшь по профилю</b>' : `<b>${dev > 0 ? 'Выше' : 'Ниже'} плана на ${ft(dev)}</b>`;
  }
  return [['fp', `<p class="pv">${say}</p><svg class="prof" viewBox="0 0 ${W} ${H}" width="100%" fill="none" stroke="var(--ink)">${g}<path d="M${L} ${B}H${W - 8}" stroke-width="2"/>${mark(p.toc, 'TOC')}${mark(p.tod, 'TOD')}<path d="${plan}" stroke-width="2.5" stroke-dasharray="9 6"/>${fact}${ac}<g fill="var(--ink)" stroke="none" font-size="20"><text x="${L}" y="${B + 26}">${esc(p.from.icao)}</text><text x="${W - 8}" y="${B + 26}" text-anchor="end">${esc(p.to.icao)}</text></g></svg><p class="mid pl">Пунктир: план SimBrief. Сплошная: твоя высота в этом полёте, точка: ты сейчас.</p>`]];
}
const nmMin = (d, gs) => d === null || d === undefined ? NA : d <= 0 ? 'пройдена' : f0(d) + (gs && d < 300 ? ` <small>NM · ${f0(d / gs * 60)} мин</small>` : ' <small>NM</small>');
function flight() {
  const p = st.plan, me = position(); if (!p) return [...instr(), ...zone(), ...needPlan()];
  const out = [], here = me && me.lat !== null && me.lon !== null, far = here ? C.nm(me, p.to) : null, total = p.nm || C.nm(p.from, p.to), moving = here && me.gs > 40;
  const A0 = here ? C.along(p.path, me) : null, A = A0 && A0.off < 150 ? A0 : null, T = tops(p, here ? me : null, A);   // дальше 150 NM от маршрута: не на этом маршруте
  const rest = A ? T.rest : far, eta = moving ? Date.now() + rest / me.gs * 36e5 : p.on, left = p.off ? Math.round((p.off - Date.now()) / 6e4) : null;
  const todOld = !p.tod && moving && me.alt > 10000 ? far - (me.alt - (p.to.elev || 0)) / 1000 * 3 : null;
  const hero = moving && T.climb ? ['До Top of Climb', f0(T.toc), `NM · ${f0(T.toc / me.gs * 60)} мин`]
    : moving && T.tod !== null && T.tod > 0 ? ['До Top of Descent', f0(T.tod), `NM · ${f0(T.tod / me.gs * 60)} мин`]
    : todOld !== null && todOld > 0 ? ['До начала снижения', f0(todOld), `NM · ${f0(todOld / me.gs * 60)} мин`]
    : moving ? [`До ${esc(p.to.icao)}${A ? ' по маршруту' : ' по прямой'}`, f0(rest), 'NM']
    : left !== null && left >= 0 && left < 1440 ? ['До взлёта по плану', left < 100 ? left : dur(left * 60), left < 100 ? 'мин' : 'ч'] : ['Взлёт по плану', hm(p.off), 'UTC'];
  out.push(['fh', `<div class="row"><div class="hero"><span class="l">${hero[0]}</span><br><b>${hero[1]}</b> <small>${hero[2]}</small></div><div class="side hero"><span class="l">Посадка в ${esc(p.to.icao)}</span><br><b>${hm(eta)}</b> <small>UTC</small><br><span class="mid">${moving ? 'по текущей скорости' : 'по плану'}</span></div></div>`]);
  const span = A ? A.total : total, fx = d => (10 + 937 * Math.max(0, Math.min(1, d / span))).toFixed(0);
  const x = +(A ? fx(A.nm) : 10 + 900 * (moving ? C.nm(p.from, me) / (C.nm(p.from, me) + far) : 0));
  const mark = (t, name) => t ? `<path d="M${fx(t.nm)} 30v24" stroke-width="3"/><text x="${fx(t.nm)}" y="20" font-size="15" text-anchor="middle" font-weight="700">${name}</text>` : '';
  out.push(['fr', `<svg class="route" viewBox="0 0 957 84" width="100%"><path d="M10 42H${x.toFixed(0)}" stroke-width="5"/><path d="M${x.toFixed(0)} 42H947" stroke-width="2" stroke-dasharray="2 8"/>${mark(p.toc, 'TOC')}${mark(p.tod, 'TOD')}<circle cx="10" cy="42" r="7" fill="var(--bg)" stroke-width="3"/><circle cx="947" cy="42" r="7" fill="var(--bg)" stroke-width="3"/><path d="M${(x + 18).toFixed(0)} 42l-28-14 7 14-7 14z" fill="var(--ink)"/><text x="4" y="80" font-size="16">${esc(p.from.icao)}</text><text x="953" y="80" font-size="16" text-anchor="end">${esc(p.to.icao)}</text></svg>`]);
  if (p.toc || p.tod) out.push(['ft', `<div class="cells">${cell('TOC по плану', A ? nmMin(T.toc, T.gs) : p.toc ? f0(p.toc.nm) + ' <small>NM от ' + esc(p.from.icao) + '</small>' : NA)}${cell('TOC по набору', T.tocTel ? nmMin(T.tocTel, T.gs) : T.climb || !A ? NA : 'пройдена')}${cell('TOD по плану', A ? nmMin(T.tod, T.gs) : p.tod ? f0(span - p.tod.nm) + ' <small>NM до ' + esc(p.to.icao) + '</small>' : NA)}${cell('TOD по 3:1', T.todTel !== undefined ? nmMin(T.todTel, T.gs) : NA)}</div>`]);
  out.push(...profile(p, here ? me : null, A, T), ...zone(), ...instr());
  out.push(['fc', here ? `<div class="cells">${cell('Высота', f0(me.alt), 'ft')}${cell('Путевая', f0(me.gs), 'kt')}${cell(A ? 'Осталось по маршруту' : 'Осталось по прямой', f0(rest), 'NM')}${cell('Данные от', hm(me.at), 'UTC')}</div>` : `<div class="cells">${cell('Рейс', esc(p.flight || NA))}${cell('Эшелон', p.fl ? 'FL' + Math.round(p.fl / 100) : NA)}${cell('Расстояние', f0(total), 'NM')}${cell('В пути', dur(p.ete))}</div>`]);
  out.push(['fv', `<div class="cells">${cell('Полоса вылета', esc(p.from.rwy || NA))}${cell('SID', esc(p.sid || NA))}${cell('STAR', esc(p.star || NA))}${cell('Полоса прибытия', esc(p.to.rwy || NA))}</div>`]);
  out.push(['fn', `<p class="mid">${here ? `${me.sim ? (st.sim.fake ? 'Проверка моста, не симулятор' : 'Позиция из симулятора') : `Позиция из сети ${cfg.net}`}, ${esc(me.cs)}. TOC и TOD по плану: точки из навлога SimBrief. По набору: при нынешней вертикальной скорости. По 3:1: 3 NM на каждые 1000 футов до аэродрома.` : `Высота, скорость и остаток пути появятся, когда на компьютере запущены симулятор и мост Tornado Deck. Если летаешь в ${cfg.net}, хватит и сети.`}</p>`]);
  return out;
}
function plan() {
  const p = st.plan; if (!p) return needPlan();
  const ends = (a, b) => esc([a, b].filter(Boolean).join(' / ') || NA);
  return [['ph', `<div class="row"><div class="hero"><b class="h2">${esc(p.from.icao)} → ${esc(p.to.icao)}</b><br><span class="mid">${esc([p.flight, p.type, p.reg].filter(Boolean).join(' · '))} · составлен ${p.made ? ago(p.made) : NA}</span></div><div class="row">${btn('plan', st.busy ? 'Загружаю…' : 'Обновить', 'k')}${btn('pdrop', 'Сбросить')}</div></div>${st.planErr ? note('red', esc(st.planErr)) : ''}${p.made && !st.demo && Date.now() - p.made > 864e5 ? note('amber', 'План старше суток: погода и веса в нём устарели.') : ''}`],
    ['p1', `<div class="cells">${cell('Расстояние', f0(p.nm), 'NM')}${cell('Время в пути', dur(p.ete))}${cell('Эшелон', p.fl ? 'FL' + Math.round(p.fl / 100) : NA)}${cell('Cost index', esc(p.ci || NA))}</div><div class="cells">${cell('Топливо на борт', tn(p.fuel), 'т')}${cell('ZFW', tn(p.zfw), 'т')}${cell('Взлётный вес', tn(p.tow), 'т')}${cell('Посадочный вес', tn(p.ldw), 'т')}</div>`],
    ['p2', `<div class="cells">${cell('Полоса / SID', ends(p.from.rwy, p.sid))}${cell('Полоса / STAR', ends(p.to.rwy, p.star))}${cell('Запасной', esc(p.alt?.icao || NA))}${cell('Пассажиры', f0(p.pax))}</div>`],
    ['p3', `<div><span class="l">Маршрут</span><p class="n rt">${esc(p.route || NA)}</p></div>`]];
}
const seg = (l, k, cur, o, at = 'e') => `<div class="sg"><span class="l">${l}</span><div class="seg">${o.map(([v, t]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-${at}="${k}" data-v="${v}">${t}</button>`).join('')}</div></div>`;
const flaps = (c, t = 'A320') => String(c) === '1' && /^A3|^A2/.test(t) ? '1+F' : c;
/** Ссылка на готовую форму SimBrief: тип, полоса и отчёт о взлёте уже заполнены. */
function sbLink(icao, rwy, text) {
  const p = st.demo ? null : st.plan, q = new URLSearchParams({ type: icao, orig: depIcao() || '', dest: p?.to.icao || '', origrwy: rwy || '', tlr: '1' }); for (const [k, v] of [...q]) if (!v) q.delete(k);
  for (const k of ['airline', 'fltnum', 'route', 'altn']) if (typeof p?.api?.[k] === 'string' && p.api[k]) q.set(k, p.api[k]);
  return `<a class="btn" ${APK ? `href="denflight:simbrief?${esc(q)}"` : `href="https://dispatch.simbrief.com/options/custom?${esc(q)}" target="_blank" rel="noopener"`}>${text}</a>`;
}
let optKey = '', optHtml = '';
function acOptions(auto) {
  const key = st.ac + auto; if (key === optKey) return optHtml; const o = (id, t) => `<option value="${esc(id)}" ${st.ac === id ? 'selected' : ''}>${esc(t)}</option>`, g = {};
  for (const a of T.ADDONS) (g[a.maker] ||= []).push(o(a.id, `${a.maker} ${a.name}`));
  const all = Object.entries(T.TYPES).filter(x => x[1][1]).sort((a, b) => a[1][0].localeCompare(b[1][0])).map(([k, v]) => o('type:' + k, `${v[0]} (${k})`));
  optKey = key; return optHtml = o('', auto) + Object.entries(g).map(([m, x]) => `<optgroup label="${esc(m)}">${x.join('')}</optgroup>`).join('') + `<optgroup label="Другие самолёты">${all.join('')}</optgroup>`;
}
const big = (l, x) => `<div><span>${l}</span><b class="${String(x).length > 5 ? 'sm' : ''}">${esc(x)}</b></div>`;
const inp = v => (k, l, u, mode, ph) => `<label class="f ${v.src[k] === 'вручную' ? 'ed' : ''}"><span class="l">${l}</span><input data-e="${k}" inputmode="${mode}" value="${v[k] === null ? '' : esc(String(v[k]).replace('.', ','))}" placeholder="${ph}" autocomplete="off" spellcheck="false"><i>${v.src[k] ? esc(v.src[k]) : u}</i></label>`;
const sel = v => (k, l, o, cur) => `<label class="f ${v.src[k] === 'вручную' ? 'ed' : ''}"><span class="l">${l}</span><select data-e="${k}">${o.map(([a, b]) => `<option value="${esc(a)}" ${a === cur ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select><i>${esc(v.src[k])}</i></label>`;
/** Посадку открываем сами, когда самолёт в воздухе; выбор вручную важнее. */
const landing = () => st.mode ? st.mode === 'l' : !!st.sim && !st.sim.ground;
const perf = () => [['tm', `<div class="seg">${[['t', 'Взлёт'], ['l', 'Посадка']].map(([k, t]) => `<button class="${(k === 'l') === landing() ? 'on' : ''}" data-m="${k}">${t}</button>`).join('')}</div>`], ...(landing() ? landingView() : takeoffView())];
function acBlock(ac) {
  const auto = T.identify(st.sim);
  return ['ta', `<div class="ac"><label class="f ed"><span class="l">Самолёт</span><select data-ac="1">${acOptions(auto ? `${auto.maker} ${auto.name}`.trim() : ac && !st.ac ? ac.name : 'Определить автоматически')}</select><i>${ac ? `${esc(ac.from)} · ${esc(ac.icao)}` : 'выбери самолёт или загрузи план'}</i></label>${btn('go', st.busy ? 'Загружаю…' : 'Загрузить и рассчитать', 'k')}</div>`];
}
function takeoffView() {
  const v = inputs(), p = st.plan, ac = v.ac, own = p && v.icao === p.from.icao, r = compute(v), out = [], model = v.model, wrongEng = !!(ac?.eng && v.planEng && ac.eng !== v.planEng), same = own && ac && p.type === ac.icao, s = same ? p.tlr?.rwys.find(x => x.id === v.rwy && x.v1) : null, c = p?.tlr?.cond;
  const bad = s && c && r.x ? T.worse({ tow: r.x.tow * 1000, oat: r.x.oat, hw: r.wc.hw, qnh: r.x.qnh, cond: v.cond }, { tow: c.tow, oat: c.oat, hw: s.hw ?? 0, qnh: c.qnh, surface: c.surface }) : [];
  const ok = model && !r.miss && r.error === 'None' && !!r.v1, useSb = !!s && (!model || v.cond === 'Wet'), shown = useSb ? s : ok ? r : null, weak = !!shown && (useSb ? bad.length > 0 || wrongEng : v.cond === 'Wet');
  const t4 = !ac || /^(A[23]|BCS)/.test(ac.icao) ? 'FLEX' : /^B(7|3|BJ)/.test(ac.icao) ? 'ASSUMED' : 'ТЕМП.';
  out.push(acBlock(ac));
  out.push(['tr', `<div class="pf ${shown && !weak ? '' : 'off'}">${big('V1', shown?.v1 ?? '—')}${big('VR', shown?.vr ?? '—')}${big('V2', shown?.v2 ?? '—')}${big(shown && !shown.flex ? 'ТЯГА' : t4, shown ? shown.flex ? Math.trunc(shown.flex) + '°' : shown.thrust || 'TOGA' : '—')}</div>`]);
  let t = '';
  if (!p && !cfg.sb) t += `<div class="row fld"><input class="in" data-c="sb" value="" placeholder="Имя или Pilot ID в SimBrief" autocapitalize="off" autocomplete="off" spellcheck="false"></div>`;
  if (st.planErr) t += note('red', esc(st.planErr));
  if (v.waiting) t += note('amber', 'Самолёт в симуляторе ещё не загружен: масса взята из плана.');
  if (useSb) {
    if (bad.length) t += note('amber', `Сейчас хуже, чем в плане: ${esc(bad.join(', '))}. Этим цифрам верить нельзя, обнови план.`) + `<div class="row">${sbLink(ac.icao, v.rwy, 'Пересчитать в SimBrief')}</div>`;
    else if (!r.x) t += note('amber', `Сравнить план с текущими условиями нельзя, не хватает: ${esc(r.miss.join(', '))}`);
    if (wrongEng) t += note('amber', `В плане двигатель ${esc(p.engine || v.planEng)}, а самолёт с ${esc(ac.eng)}: скорости от другого двигателя. Выбери в SimBrief подходящий вариант.`);
    t += `<div class="cells">${cell('Закрылки', esc(flaps(s.flap ?? NA, ac.icao)))}${cell('Предел, т', tn(s.mtow), s.mtow && r.x ? `запас ${tn(s.mtow - r.x.tow * 1000)}` : '')}${cell('Антилёд / Packs', esc(`${s.ice || NA} / ${s.bleed || NA}`))}${cell('Transition alt', f0(p.from.ta), 'ft')}</div>`;
  } else if (model) {
    if (!v.eng) t += note('amber', 'Двигатель неизвестен, расчёт для LEAP-1A26. Для Pratt & Whitney он не подходит: выбери самолёт из списка.');
    if (r.miss) t += note('amber', `Не хватает: ${esc(r.miss.join(', '))}`); else if (!ok) t += note('red', `Взлёт не получается: ${esc(C.ERR[r.error] || r.error)}${r.mtow && r.error === 'TooHeavy' ? `. Предел ${tn(r.mtow)} т` : ''}`);
    if (ok && v.cond === 'Wet') t += note('amber', 'Полоса мокрая, а модель считает как для сухой. На самом деле Flex и V1 ниже, нужен отчёт SimBrief.') + `<div class="row">${sbLink(ac.icao, v.rwy, 'Получить в SimBrief')}</div>`;
    t += r.warn.map(w => note(w[0], esc(w[1]))).join('');
    if (ok) { const lim = Math.min(r.mtow, 79000), trim = r.trim === undefined ? '' : (r.trim < 0 ? 'DN' : 'UP') + ru(Math.abs(r.trim));
      t += `<div class="cells">${cell('Закрылки / THS', flaps(r.conf) + (trim ? ' / ' + trim : ''), trim ? '' : 'THS: впиши CG')}${cell('Предел, т', tn(lim), `запас ${tn(lim - r.x.tow * 1000)}`)}${cell(r.wc.hw < -.5 ? 'Попутный' : 'Встречный', f0(Math.abs(r.wc.hw)), `боковой ${f0(Math.abs(r.wc.xw))}`, r.wc.hw < -.5 ? 'am' : '')}${cell('Transition alt', own ? f0(p.from.ta) : NA, 'ft')}</div>`; }
  } else if (ac) {
    const name = esc(`${ac.maker} ${ac.name}`.trim());
    if (!T.hasTlr(ac.icao)) t += note('amber', `Для ${name} взлётных данных нет ни в модели, ни в SimBrief.`);
    else t += note('amber', !p ? `Для ${name} скорости считает SimBrief: нужен план полёта.` : !own ? `План составлен для ${esc(p.from.icao)}, а выбран ${esc(v.icao)}.` : p.type !== ac.icao ? `План составлен для ${esc(T.typeName(p.type))}, а самолёт ${name}. Нужен новый план.` : !p.tlr ? 'В плане нет отчёта о взлёте. Включи в SimBrief пункт Runway Analysis.' : `Для полосы ${esc(v.rwy || NA)} SimBrief скоростей не дал.`) + `<div class="row">${sbLink(ac.icao, v.rwy, 'Составить план в SimBrief')}</div>`;
  }
  if (model && s && !wrongEng) { const tr = (l, a) => `<tr><td>${l}</td>${a.map(x => `<td class="n">${esc(x ?? '—')}</td>`).join('')}</tr>`;
    t += `<table class="cmp"><tr><th>Сверка</th><th>V1</th><th>VR</th><th>V2</th><th>Flex</th><th>Закрылки</th></tr>${tr('Расчёт', ok ? [r.v1, r.vr, r.v2, r.flex ? Math.trunc(r.flex) : 'TOGA', flaps(r.conf)] : [null, null, null, null, null])}${tr('SimBrief', [s.v1, s.vr, s.v2, s.flex ?? s.thrust, flaps(s.flap)])}</table>`; }
  if (s && c) t += `<p class="l">SimBrief считал для ${tn(c.tow)} т, ${minus(f0(c.oat))} °C, ветра ${f0(c.wdir)}/${f0(c.wspd)}, полоса ${c.surface === 'wet' ? 'мокрая' : c.surface === 'dry' ? 'сухая' : esc(c.surface || NA)}</p>`;
  out.push(['tn', t]);
  const I = inp(v), S = sel(v);
  const ro = v.rwys.map(x => [x.id, x.id]); if (ro.length && !v.rwys.some(x => x.id === v.rwy)) ro.unshift([v.rwy, v.rwy || '—']);
  out.push(['ti', `<div class="fs ${model ? '' : 'few'}">${I('icao', 'Аэропорт', 'ICAO', 'text', 'LLBG')}${ro.length ? S('rwy', 'Полоса', ro, v.rwy) : I('rwy', 'Полоса', '', 'text', '26')}${I('tow', 'Масса, т', 'TOW', 'decimal', '66,4')}${model ? I('cg', 'CG, %', 'GWCG из MCDU', 'decimal', '—') + I('tora', 'TORA, м', '', 'decimal', '3000') : ''}${I('oat', 'OAT, °C', '', 'text', '15')}${I('qnh', 'QNH, hPa', '', 'decimal', '1013')}${I('wind', 'Ветер', 'курс/узлы', 'text', '160/8')}${S('cond', 'Покрытие', COND, v.cond)}${model ? I('slope', 'Уклон, %', '', 'text', '0') : ''}</div>`]);
  if (model) out.push(['ts', `<div class="sgs">${seg('Закрылки', 'conf', v.conf, [[0, 'Авто'], [1, '1+F'], [2, '2'], [3, '3']])}${seg('Тяга', 'toga', v.toga ? 1 : 0, [[0, 'Flex'], [1, 'TOGA']])}${seg('Антилёд', 'ice', v.ice, [[0, 'Нет'], [1, 'Двиг.'], [2, '+ крыло']])}${seg('Packs', 'packs', v.packs ? 1 : 0, [[1, 'Вкл'], [0, 'Выкл']])}${seg('Выезд на полосу', 'lineup', v.lineup, [[0, '0°'], [90, '90°'], [180, '180°']])}</div>`]);
  out.push(['tz', `<div class="row"><span class="l">${useSb ? 'Скорости из отчёта SimBrief.' : model ? 'Модель FlyByWire, LEAP-1A26.' : ''} Симулятор: ${st.sim ? 'на связи' : esc(st.simErr || 'проверяю')}. Только для симулятора.</span>${Object.keys(st.ed).length ? btn('reset', 'Сбросить правки') : ''}</div>`]);
  return out;
}
function landingInputs() {
  const p = st.plan, e = st.ed, icao = arrIcao(), own = !!p && icao === p.to.icao, m = st.metar[icao], fresh = m && Date.now() - m.at < 3 * 36e5 ? m : null, s = st.sim, ac = aircraft();
  const rwys = own && p.ldg.length ? p.ldg : st.rwy[icao] || [], id = (e.lrwy || (own && p.to.rwy) || C.bestRunway(rwys, fresh)?.id || '').toUpperCase(), r = rwys.find(x => x.id === id), from = st.demo ? 'пример' : 'SimBrief', at = fresh ? `METAR ${hm(fresh.at)}` : '';
  const src = { licao: e.licao ? 'вручную' : own ? from : '', lrwy: e.lrwy ? 'вручную' : own && p.to.rwy ? from : id ? 'по ветру' : '' }, v = { licao: icao, lrwy: id, rwys, r, own, src, ac };
  const pick = (k, auto, why) => { const t = e[k] !== undefined, has = auto !== null && auto !== undefined; src[k] = t ? 'вручную' : has ? why : ''; v[k] = t ? e[k] : has ? auto : null; };
  const near = s && !s.ground && own && C.nm(s, p.to) < 40;           // раньше топливо ещё уйдёт, и масса будет меньше
  if (near) pick('lw', Math.round(s.weight / 100) / 10, s.fake ? 'проверка моста' : 'симулятор'); else pick('lw', p?.ldw ? Math.round(p.ldw / 100) / 10 : null, from);
  pick('loat', fresh?.oat, at); pick('lqnh', fresh?.qnh ? Math.round(fresh.qnh) : null, at);
  pick('lwind', fresh && fresh.wspd !== null && fresh.wdir !== null ? `${fresh.wdir === 'VRB' ? 'VRB' : String(fresh.wdir).padStart(3, '0')}/${fresh.wspd}${fresh.gust ? 'G' + fresh.gust : ''}` : null, at);
  pick('lcond', fresh?.wet ? 'Wet' : 'Dry', fresh?.wet ? 'осадки в METAR' : fresh ? at : 'принято'); pick('lda', r ? Math.round(r.lda || r.len) : null, r?.approx ? 'справочник' : from);
  v.course = r?.course ?? (/^\d\d?/.test(id) ? parseInt(id, 10) * 10 : null); v.planEng = p && ac && p.type === ac.icao ? T.engineOf(p.engine) || T.engineOf(p.typeName) : ''; v.eng = ac?.eng || v.planEng;
  return v;
}
function landingView() {
  const v = landingInputs(), p = st.plan, ac = v.ac, x = { kg: n(v.lw) * 1000, oat: n(v.loat), qnh: n(v.lqnh), lda: n(v.lda) }, w = v.lwind === null ? null : C.parseWind(v.lwind), wc = w && v.course !== null ? C.wind(w, v.course) : null, out = [acBlock(ac)];
  const same = p && ac && p.type === ac.icao, tb = same ? p.ldgT : null, wet = v.lcond !== 'Dry', dirty = /^Contam/.test(v.lcond), wrongEng = !!(ac?.eng && v.planEng && ac.eng !== v.planEng);
  const miss = []; if (!(x.kg > 0)) miss.push('посадочная масса'); if (!wc) miss.push('ветер и полоса'); if (!(x.lda > 300)) miss.push('длина полосы');
  const d = tb && !miss.length ? C.landingAt(tb, x.kg, wet, wc.hw) : null, va = d ? T.vapp(ac.icao, d.vref, wc.hw) : null, c = p?.ldgCond, lim = same && v.own ? v.r?.mlw : null;
  const own = d && v.own && T.hasModel(ac.icao, v.eng) && va && Number.isFinite(x.oat) && Number.isFinite(x.qnh) && x.oat !== null && x.qnh && v.r && v.r.elev !== null ? landingA20N({ kg: x.kg, full: tb.flap === 'FULL', cond: v.lcond, oat: x.oat, vapp: va, hw: wc.hw, elev: v.r.elev, slope: v.r.slope || 0, qnh: x.qnh }) : null;
  const need = d && v.own && !dirty ? d.req : null, short = need !== null && need > x.lda, heavy = lim && x.kg > lim, m0 = y => y === null || y === undefined ? '—' : f0(y);
  out.push(['tr', `<div class="pf ${d && !wrongEng && !heavy && !short ? '' : 'off'}">${big('VREF', d ? d.vref : '—')}${big('VAPP', va ?? '—')}${big('ЗАКРЫЛКИ', d ? tb.flap : '—')}${big('НУЖНО, М', m0(need))}</div>`]);
  let t = ''; if (st.planErr) t += note('red', esc(st.planErr));
  const name = ac ? esc(`${ac.maker} ${ac.name}`.trim()) : '', link = ac ? `<div class="row">${sbLink(ac.icao, '', 'Составить план в SimBrief')}</div>` : '';
  if (!ac || !p) t += note('amber', 'Скорости посадки берутся из плана SimBrief. Загрузи план полёта.');
  else if (!T.hasTlr(ac.icao)) t += note('amber', `Для ${name} посадочных данных в SimBrief нет.`);
  else if (!same) t += note('amber', `План составлен для ${esc(T.typeName(p.type))}, а самолёт ${name}. Нужен новый план.`) + link;
  else if (!tb) t += note('amber', st.demo ? 'В примере нет посадочных данных.' : T.hasTlr(ac.icao) ? 'В плане нет посадочной таблицы. Включи в SimBrief пункт Runway Analysis, составь план и загрузи его снова.' : `Для ${name} посадочных данных в SimBrief нет.`) + (st.demo ? '' : link);
  else if (miss.length) t += note('amber', `Не хватает: ${miss.join(', ')}`);
  else if (!d) t += note('amber', `В плане есть данные для массы от ${tn(tb.rows[0].kg)} до ${tn(tb.rows[tb.rows.length - 1].kg)} т. Для ${tn(x.kg)} т нужен новый план.`) + link;
  if (d) {
    if (wrongEng) t += note('amber', `В плане двигатель ${esc(p.engine || v.planEng)}, а самолёт с ${esc(ac.eng)}: данные от другого варианта.`);
    if (heavy) t += note('red', `Масса больше предельной посадочной на ${tn(x.kg - lim)} т`); if (short) t += note('red', `Полоса короче нужной на ${f0(need - x.lda)} м`);
    if (wc.hw < -10) t += note('red', `Попутный ветер ${f0(-wc.hw)} узлов`);
    if (!v.own) t += note('amber', `Дистанции в плане только для ${esc(p.to.icao)}. Vref от аэродрома не зависит.`); else if (dirty) t += note('amber', own ? 'Для загрязнённой полосы SimBrief данных не даёт, смотри таблицу ниже.' : 'Для загрязнённой полосы данных нет: дистанция неизвестна.');
    if (need !== null && c && ((x.oat !== null && c.oat !== null && x.oat > c.oat + 5) || (x.qnh && c.qnh && x.qnh < c.qnh - 8))) t += note('amber', `Дистанция посчитана для ${minus(f0(c.oat))} °C и QNH ${f0(c.qnh)}. Сейчас условия хуже, она будет больше.`);
    t += `<div class="cells">${cell('Запас, м', need === null ? NA : minus(f0(x.lda - need)), '', short ? 'am' : '')}${cell('Без запаса, м', v.own && !dirty ? f0(d.act) : NA)}${cell('Предел, т', tn(lim), lim ? `запас ${tn(lim - x.kg)}` : '', heavy ? 'am' : '')}${cell(wc.hw < -.5 ? 'Попутный' : 'Встречный', f0(Math.abs(wc.hw)), `боковой ${f0(Math.abs(wc.xw))}`, wc.hw < -.5 ? 'am' : '')}</div>`;
    if (own) t += `<table class="cmp"><tr><th>Автоторможение</th><th>LOW</th><th>MED</th><th>MAX</th></tr><tr><td>Нужно, м</td>${[own.low, own.med, own.max].map(y => `<td class="n ${y > x.lda ? 'am' : ''}">${f0(y)}</td>`).join('')}</tr></table><p class="l">Таблицы FlyByWire по QRH для A320neo LEAP, запас 15%, без реверса.</p>`;
    t += `<p class="l">${/^B/.test(ac.icao) && va ? 'VAPP: Vref + 5 при включённом автомате тяги. ' : va ? 'VAPP: Vref + треть встречного ветра, от 5 до 15 узлов. ' : 'VAPP возьми из самолёта: правила для этого типа нет. '}«Нужно» уже с запасом SimBrief, при максимальном торможении.</p>`;
  }
  out.push(['tn', t]); const I = inp(v), S = sel(v), ro = v.rwys.map(y => [y.id, y.id]); if (ro.length && !v.r) ro.unshift([v.lrwy, v.lrwy || '—']);
  out.push(['ti', `<div class="fs few">${I('licao', 'Аэропорт', 'ICAO', 'text', 'LLBG')}${ro.length ? S('lrwy', 'Полоса', ro, v.lrwy) : I('lrwy', 'Полоса', '', 'text', '26')}${I('lw', 'Масса, т', 'LDW', 'decimal', '62')}${I('lda', 'LDA, м', '', 'decimal', '3000')}${I('loat', 'OAT, °C', '', 'text', '15')}${I('lqnh', 'QNH, hPa', '', 'decimal', '1013')}${I('lwind', 'Ветер', 'курс/узлы', 'text', '160/8')}${S('lcond', 'Покрытие', COND, v.lcond)}</div>`]);
  out.push(['tz', `<div class="row"><span class="l">${d ? 'Vref и дистанция из отчёта SimBrief. ' : ''}Симулятор: ${st.sim ? 'на связи' : esc(st.simErr || 'проверяю')}. Только для симулятора.</span>${Object.keys(st.ed).length ? btn('reset', 'Сбросить правки') : ''}</div>`]);
  return out;
}
function rose(m) {
  let o = '<svg class="rose" viewBox="0 0 220 220"><circle cx="110" cy="110" r="106" stroke-width="3"/>';
  for (let i = 0; i < 36; i++) o += `<path d="M110 6v${i % 9 ? i % 3 ? 6 : 10 : 16}" transform="rotate(${i * 10} 110 110)" stroke-width="${i % 3 ? 1 : 3}"/>`;
  for (const [a, x, y] of [['С', 110, 42], ['В', 186, 117], ['Ю', 110, 194], ['З', 34, 117]]) o += `<text x="${x}" y="${y}" font-size="18" text-anchor="middle">${a}</text>`;
  if (typeof m.wdir === 'number' && m.wspd) o += `<path d="M110 48v24m-9-11 9 12 9-12" stroke-width="6" transform="rotate(${m.wdir} 110 110)"/>`;
  return o + `<text x="110" y="120" font-size="32" text-anchor="middle">${f0(m.wspd)}</text><text x="110" y="138" font-size="13" text-anchor="middle" class="pl">УЗЛОВ</text></svg>`;
}
let homeAp = null;
/** План «в деле»: идёт полёт, или до вылета по плану меньше 12 ч, или с посадки прошло меньше 3 ч. Старый план SimBrief погоду не загромождает. */
function planOn() {
  const p = st.plan; if (!p) return false;
  const me = position(); if (me && Number.isFinite(me.lat) && (me.sim ? !st.sim.ground : me.gs > 40)) return true;
  if (!p.off) return true; const n = Date.now(); return n > p.off - 12 * 36e5 && n < (p.on || p.off) + 3 * 36e5;
}
const wxTabs = () => {
  const p = planOn() ? st.plan : null, L = p ? [['Вылет', p.from], ['Прибытие', p.to], ['Запасной', p.alt]].filter(x => x[1]?.icao) : depIcao() ? [['Аэропорт', { icao: depIcao() }]] : [], h = HOME();
  if (!h || L.some(x => x[1].icao === h)) return L;
  if (homeAp?.icao !== h) homeAp = { icao: h }; return [['Я здесь', homeAp], ...L];
};
/** Какой аэропорт показать: выбранный рукой; без выбора в полёте прибытие, на земле свой аэропорт, если задан, иначе вылет. */
function wxPlace(L) {
  if (st.wxi && (st.wx === 'x' || !L.length)) return { icao: st.wxi, name: st.names?.[st.wxi] };
  if (typeof st.wx === 'number') return L[Math.min(st.wx, L.length - 1)]?.[1];
  const p = st.plan, me = position(), far = p && me && Number.isFinite(me.lat) && Number.isFinite(me.lon) && ((me.sim ? !st.sim.ground : me.gs > 40) || C.nm(me, p.to) < C.nm(me, p.from));
  const by = t => L.find(x => x[0] === t)?.[1], h = HOME();
  return (far && by('Прибытие')) || (h && L.find(x => x[1].icao === h)?.[1]) || L[0]?.[1];
}
const kindName = k => k === 'D' ? ' вылета' : k === 'A' ? ' прибытия' : '';
function atisBlock(ap) {
  const L = st.net ? C.stations(st.net, ap).atis : [], f = st.frq[ap.icao] || [];
  const body = L.map(x => `<div class="at"><span><b class="n">${esc(x.code || '–')}</b>${x.freq ? ` · ${esc(x.freq)}` : ''}${kindName(x.kind)}</span><p class="n raw">${esc(x.text || 'без текста')}</p></div>`).join('') || `<p class="mid">${!st.net ? (st.netErr ? esc(st.netErr) : `Проверяю ATIS в ${cfg.net}…`) : `В ${cfg.net} сейчас нет ATIS для ${esc(ap.icao)}: он появляется, когда на связи диспетчер.`}</p>`;
  return ['wa', `<div class="row"><div><b class="nm">ATIS</b>${f.length ? ` <span class="mid">по справочнику ${f.slice(0, 3).join(', ')}</span>` : ''}</div>${help('atis', ap.icao)}</div>${body}`];
}
const help = (v, i) => `<button class="btn hp" data-a="win" data-v="${v}" data-i="${esc(i)}">Расшифровка</button>`;
/** Окно для новичка: каждая часть сводки с пояснением и единицы измерения. */
function win() {
  const i = st.winA, v = st.win, m = st.metar[i], L = v === 'atis' && st.net ? C.stations(st.net, { icao: i, iata: [st.plan?.from, st.plan?.to, st.plan?.alt].find(a => a?.icao === i)?.iata }).atis.filter(x => x.text) : [];
  const tbl = (s, k) => `<table class="dc">${decode(s, k).map(x => `<tr class="${x.g ? 'g' : ''}"><td class="n">${esc(x.c)}</td><td><b>${x.n}</b><br>${esc(x.t)}</td></tr>`).join('')}</table>`;
  const none = t => `<p class="mid big">${t} для ${esc(i)} сейчас нет.</p>`;
  const body = v === 'units' ? `<table class="dc">${UNITS.map(([a, b, c]) => `<tr><td class="n">${a}</td><td><b>${b}</b><br>${c}</td></tr>`).join('')}</table>`
    : v === 'metar' ? `<p class="mid">Фактическая погода на аэродроме. Слева кусок сводки, справа его смысл.</p>${m ? tbl(m.raw, 'metar') : none('METAR')}`
    : v === 'taf' ? `<p class="mid">Прогноз погоды. Выделенная строка начинает новый период.</p>${st.taf[i] ? tbl(st.taf[i], 'taf') : none('TAF')}`
    : `<p class="mid">ATIS: запись, которую пилот слушает до первого вызова диспетчера. В ней погода, рабочие полосы и давление.</p>${L.length ? L.map(x => `${L.length > 1 ? `<b class="nm">ATIS${kindName(x.kind)}</b>` : ''}${tbl(x.text, 'atis')}`).join('') : `<p class="note">Живого ATIS для ${esc(i)} сейчас нет. Ниже учебный пример, не настоящая сводка.</p>${tbl(SAMPLE, 'atis')}`}`;
  return `<div class="wb" role="dialog" aria-label="Расшифровка"><div class="wt"><b class="nm">Расшифровка${v === 'units' ? '' : ' ' + esc(i)}</b><button class="btn" data-a="winx">Закрыть</button></div><div class="seg">${[['atis', 'ATIS'], ['metar', 'METAR'], ['taf', 'TAF'], ['units', 'Единицы']].map(([k, t]) => `<button class="${k === v ? 'on' : ''}" data-a="win" data-v="${k}" data-i="${esc(i)}">${t}</button>`).join('')}</div><div class="ws">${body}</div></div>`;
}
let winH = ''; function drawWin() { const h = st.win ? win() : '', w = $('#w'); if (h === winH) return; const y = st.win + st.winA === w.dataset.k ? w.querySelector('.ws')?.scrollTop || 0 : 0; w.dataset.k = st.win + st.winA; winH = h; w.innerHTML = h; w.hidden = !h; if (y) w.querySelector('.ws').scrollTop = y; }
window.dfBack = () => { if (!st.win) return false; st.win = ''; draw(); return true; };
function weather() {
  const p = st.plan, L = wxTabs(), ap = wxPlace(L), ask = ['wq', `<div class="row fld"><input class="in" data-w="1" value="${esc(st.wx === 'x' || !L.length ? st.wxi : '')}" placeholder="Другой аэропорт, код ICAO" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false">${btn('wxgo', 'Показать')}</div>${st.wxBad ? note('amber', esc(st.wxBad)) : ''}`]; if (!ap) return [ask, ...needPlan()];
  const m = st.metar[ap.icao], out = [];
  out.push(ask);
  if (planOn() && L.length > 1) out.push(['wb', `<div class="row tabs">${L.map(([t, a], i) => `<button class="btn ${a === ap ? 'k' : ''}" data-a="wx${i}">${t} ${esc(a.icao)}</button>`).join('')}</div>`]);
  if (!m) { out.push(['wh', `<p class="mid big">${st.wxErr ? esc(st.wxErr) : st.wxOk[ap.icao] ? `Для ${esc(ap.icao)} сводки METAR нет. Проверь код или возьми соседний аэропорт.` : 'Загружаю погоду…'}</p>`], atisBlock(ap)); return out; }
  out.push(['wh', `<div class="row"><div><b class="nm">${esc(ap.icao)}${ap.name ? ' · ' + esc(ap.name) : ''}</b><br><span class="mid">сводка ${hm(m.at)} UTC, ${ago(m.at)}</span></div><b class="n cat ${/IFR/.test(m.cat || '') ? 'am' : ''}">${esc(m.cat || NA)}</b></div>${st.wxErr ? note('amber', esc(st.wxErr)) : ''}${Date.now() - m.at > 2 * 36e5 ? note('amber', 'Сводка старше двух часов.') : ''}`]);
  const rw = (ap === p?.from && p.tlr?.rwys.length ? p.tlr.rwys : ap === p?.to && p.ldg.length ? p.ldg : st.rwy[ap.icao]) || [], best = C.bestRunway(rw, m);
  const rows = rw.map(r => ({ r, w: C.wind(m, r.course) })).filter(x => x.w).sort((a, b) => b.w.hw - a.w.hw).slice(0, 8);
  const dir = m.wdir === 'VRB' ? 'VRB' : m.wdir === null ? NA : String(m.wdir).padStart(3, '0') + '°';
  out.push(['wc', `<div class="row wr">${rose(m)}<div class="wx"><div class="cells nb">${cell('Ветер', m.wspd === 0 ? 'штиль' : `${dir}/${f0(m.wspd)}${m.gust ? 'G' + f0(m.gust) : ''}`, 'kt')}${cell('QNH', f0(m.qnh), 'hPa')}</div><div class="cells">${cell('Температура', minus(f0(m.oat)), '°C')}${cell('Видимость', esc(m.vis ?? m.visSm ?? NA), m.vis ? 'км' : m.visSm ? 'SM' : '')}${cell('Нижняя граница', m.ceil === null ? 'нет' : f0(m.ceil), m.ceil === null ? '' : 'ft')}</div></div></div>`]);
  if (rows.length) out.push(['wt', `<table><tr><th>Полоса</th><th>По курсу</th><th>Боковой</th><th></th></tr>${rows.map(({ r, w }) => `<tr class="${best && r.id === best.id ? 'on' : ''}"><td class="n">${esc(r.id)}</td><td class="n ${w.hw < -.5 ? 'am' : ''}">${w.hw < -.5 ? 'попутный ' : ''}${f0(Math.abs(w.hw))}</td><td class="n">${f0(Math.abs(w.xw))}${Math.abs(w.xw) < .5 || w.vrb ? '' : w.xw > 0 ? ' справа' : ' слева'}</td><td>${[best && r.id === best.id ? 'лучшая по ветру' : '', r.id === ap.rwy ? 'в плане' : ''].filter(Boolean).join(', ')}</td></tr>`).join('')}</table>`]);
  out.push(atisBlock(ap), ['wr', `<div class="row"><b class="nm">METAR${st.taf[ap.icao] ? ' и TAF' : ''}</b>${help('metar', ap.icao)}</div><p class="n raw">${esc(m.raw)}</p>${st.taf[ap.icao] ? `<p class="n raw mid">${esc(st.taf[ap.icao])}</p>` : ''}`]); return out;
}
function comms() {
  const p = st.plan, L = p ? [['вылет', p.from], ['прибытие', p.to]] : depIcao() ? [['аэропорт', { icao: depIcao() }]] : []; if (!L.length) return needPlan();
  if (!st.net) return [['c0', `<p class="mid big">${st.netErr ? esc(st.netErr) : `Загружаю список диспетчеров ${cfg.net}…`}</p>`]];
  const out = [['ch', `<span class="mid">${cfg.net}, обновлено в ${hm(st.netAt)} UTC</span>${st.netErr ? note('amber', esc(st.netErr)) : ''}`]];
  L.forEach(([t, a], i) => {
    const s = C.stations(st.net, a);
    const at = s.atis.map(x => { const k = x.icao + x.kind; return `<div class="at"><button class="btn" data-a="atis" data-v="${esc(k)}">ATIS ${x.kind === 'D' ? 'вылета ' : x.kind === 'A' ? 'прибытия ' : ''}<b class="n">${esc(x.code || '–')}</b> · ${esc(x.freq || NA)}</button>${st.showAtis === k ? `<p class="raw n">${esc(x.text || 'без текста')}</p>${help('atis', a.icao)}` : ''}</div>`; }).join('');
    out.push(['c' + (i + 1), `<div class="sec"><b class="nm">${esc(a.icao)}</b> <span class="mid">${t}</span></div>${s.list.length ? `<table>${s.list.map(c => `<tr><td class="n fq">${esc(c.freq)}</td><td>${esc(c.name)}${c.guess ? ' <span class="l">возможно, твой сектор</span>' : ''}</td><td class="mid">${esc(c.cs)}</td></tr>`).join('')}</table>` : '<p class="mid">Диспетчеров сейчас нет. Общая частота UNICOM: 122.800.</p>'}${at}`]);
  });
  return out;
}
// ---------- обновления ----------
const up = { at: load('updAt', 0), busy: false, err: '', found: load('upd', null), run: '' }; if (up.found) up.found = pick([{ tag_name: up.found.tag, prerelease: up.found.beta, body: up.found.notes, assets: [{ name: 'Tornado-Deck.apk', digest: 'sha256:' + up.found.sha, size: up.found.size }] }], VERSION, cfg.chan === 'beta');
async function checkUpdate(hand) {
  if (up.busy || (!hand && Date.now() - up.at < 12 * 36e5)) return; up.busy = true; up.err = ''; if (hand) draw();
  try { up.found = pick(await get(`https://api.github.com/repos/${REPO}/releases?per_page=30`), VERSION, cfg.chan === 'beta'); up.at = Date.now(); save('updAt', up.at); save('upd', up.found); }
  catch (e) { if (hand) up.err = /404/.test(e.message) ? 'Страница программы на GitHub пока закрыта.' : /403|429/.test(e.message) ? 'GitHub просит подождать. Попробуй через час.' : `Не удалось проверить: ${e.message}.`; }
  up.busy = false; draw();
}
/** Сообщения от программы Android во время обновления. */
window.dfUpd = (s, v) => { up.run = s === 'load' ? `Скачиваю, ${v}%` : s === 'install' ? 'Подтверди установку в окне Android.' : ''; up.err = s === 'allow' ? 'Разреши Tornado Deck устанавливать приложения, вернись и нажми «Обновить» ещё раз.' : s === 'fail' ? `Обновление не установлено: ${v}. Прежняя версия работает.` : ''; draw(); };
function updates() {
  const f = up.found, mb = f ? ru(f.size / 1048576) : '', act = !f ? btn('upd', up.busy ? 'Проверяю…' : 'Проверить обновления') : APK ? (up.run ? '' : `<a class="btn k" href="denflight:update?${f.tag}&${f.sha}">Обновить до ${esc(f.tag.slice(1))}</a>`) : `<a class="btn k" href="https://github.com/${REPO}/releases" target="_blank" rel="noopener">Открыть ${esc(f.tag.slice(1))} на GitHub</a>`;
  return `<b class="nm">Обновления</b><p class="mid">Версия ${VERSION}. ${f ? `Есть новая: <b>${esc(f.tag.slice(1))}</b>${f.beta ? ', бета' : ''}, ${mb} МБ.` : up.at ? `Новых нет, проверено ${ago(up.at)}.` : 'Ещё не проверялось.'}</p>${f?.notes ? `<p class="rt pre">${esc(f.notes.slice(0, 1500))}</p>` : ''}${up.run ? `<p class="big">${esc(up.run)}</p>` : ''}${up.err ? note('amber', esc(up.err)) : ''}<div class="row">${act}</div><div class="sgs">${seg('Какие версии предлагать', 'chan', cfg.chan, [['stable', 'Готовые'], ['beta', 'И бета']], 's')}</div>`;
}
/** Приложения планшета: присылает программа Android. */
window.dfApps = l => { st.apps = Array.isArray(l) ? l.filter(a => Array.isArray(a) && /^[\w.]+$/.test(a[1])) : null; draw(); };
function more() {
  const tile = (id, t, s, p) => `<a href="denflight:${id}">${ic(p)}${t}<small>${s}</small></a>`;
  const F = (k, l, u, ph, num) => `<label class="f"><span class="l">${l}</span><input data-c="${k}" value="${esc(cfg[k])}" placeholder="${ph}" ${num ? 'inputmode="numeric"' : ''} autocapitalize="off" autocomplete="off" spellcheck="false"><i>${u}</i></label>`;
  return [['mb', `<p class="mid">Симулятор: ${st.sim ? `${esc(st.sim.title)}${st.sim.fake ? ' (проверка моста)' : ''}` : esc(st.simErr || 'проверяю')}</p>`], ['mg', APK ? `<div class="grid">${tile('navigraph', 'Карты', 'Navigraph', '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>')}${tile('youtube', 'YouTube', 'открыть', '<path d="M3 6h18v12H3zM10 9l5 3-5 3z"/>')}${tile('gallery', 'Галерея', 'фотографии', '<path d="M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1"/>')}${tile('auto', 'Android Auto', 'настройки', '<path d="M4 16v-4l2-6h12l2 6v4zM4 12h16M7 16v2M17 16v2"/>')}</div>` : ''],
    ['mp', APK && st.apps ? `<b class="nm">Приложения</b><div class="apps">${st.apps.map(([n, p]) => `<a class="btn" href="denflight:app?${p}">${esc(n)}</a>`).join('')}</div><div class="row"><a class="btn" href="denflight:androidsettings">Настройки Android</a><a class="btn" href="denflight:homeset">Выбрать рабочий стол</a></div>` : ''],
    ['ms', `<b class="nm">Настройки</b><div class="sgs">${F('sb', 'SimBrief', 'пароль не нужен', 'имя или ID')}${F('home', 'Мой аэропорт', 'погода по умолчанию', 'LLBG')}${F('id', 'Твой номер ' + (cfg.net === 'IVAO' ? 'VID' : 'CID'), 'чтобы видеть свой полёт', '—', 1)}${seg('Сеть', 'net', cfg.net, [['VATSIM', 'VATSIM'], ['IVAO', 'IVAO']], 's')}${seg('Вид', 'theme', cfg.theme, [['auto', 'Авто'], ['day', 'День'], ['night', 'Ночь']], 's')}${seg('Меню и кнопки', 'skin', cfg.skin, [['new', 'Новые'], ['old', 'Прежние']], 's')}</div><p class="l">Авто: ночной вид с 19 до 7 часов.</p>`],
    ...(KINDLE ? [] : [['mu', updates()]]), ['ma', `<div class="row">${btn(st.demo ? 'demo0' : 'demo', st.demo ? 'Убрать пример' : 'Показать пример')}</div><p class="l">Tornado Deck ${VERSION}. Только для симулятора, не для настоящих полётов. Расчёт взлёта A320neo: FlyByWire Simulations, лицензия GPL-3.0; остальные типы: отчёт SimBrief. Погода: AviationWeather.gov.</p>`]];
}
const TABS = [['Полёт', flight], ['План', plan], ['Взлёт', perf], ['Погода', weather], ['Связь', comms], ['Ещё', more]], MENU = [3, 1, 2, 0, 4, 5], ICON = [
  '<path d="M12 3c1 0 1.6 1 1.6 2.4v4L21 14v2l-7.400-2.200v4.200l2.200 1.600V21L12 20l-3.800 1v-1.400L10.400 18v-4.200L3 16v-2l7.400-4.600v-4C10.400 4 11 3 12 3z"/>',
  '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  '<path d="M5 3h14v18H5zM8 6.500h8v3H8zM8.500 13.500h.01M12 13.500h.01M15.500 13.500h.01M8.500 17h.01M12 17h.01M15.500 17h.01"/>',
  '<path d="M7 19a4 4 0 0 1-.5-7.970A5.500 5.500 0 0 1 17 10.500a4.250 4.250 0 0 1 .5 8.500z"/>',
  '<path d="M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H5.500A1.500 1.500 0 0 1 4 18.500zM20 14h-3v6h1.500a1.500 1.500 0 0 0 1.500-1.500z"/>',
  '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.500"/>'], wide = () => innerWidth >= 1200 && innerHeight >= 600;
const typing = d => { const a = document.activeElement; return d.contains(a) && /INPUT|SELECT/.test(a.tagName); };
function fill(main, name, blocks) {
  if (main.dataset.n !== name) { main.dataset.n = name; main.innerHTML = ''; main.scrollTop = 0; }
  const keep = new Set(blocks.map(b => b[0])); [...main.children].forEach(x => { if (!keep.has(x.dataset.b)) x.remove(); });
  blocks.forEach(([k, h], i) => {
    let d = main.querySelector(`:scope>[data-b="${k}"]`); if (!d) { d = document.createElement('section'); d.dataset.b = k; main.insertBefore(d, main.children[i] || null); }
    if (d._h !== h && !typing(d)) { d.innerHTML = h; d._h = h; }
  });
}
const night = () => { const h = new Date().getHours(); return cfg.theme === 'night' || (cfg.theme === 'auto' && (h >= 19 || h < 7)); };
function draw() {
  const w = wide(); $('#t').className = 't' + (night() ? ' night' : '') + (cfg.skin === 'old' ? ' old' : ''); $('#skin').disabled = cfg.skin === 'old'; document.body.style.background = night() ? '#000' : '#fff';
  $('#h').textContent = st.tab === 2 ? 'Взлёт и посадка' : TABS[st.tab][0]; $('#demo').hidden = !st.demo; { const n = new Date(), o = n.getTimezoneOffset() === 0 && typeof window.__TZO === 'number' ? new Date(n.getTime() + window.__TZO * 6e4).toISOString().slice(11, 16) : null, lt = o || String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'), u = n.toISOString().slice(11, 16); $('#clk').textContent = u + ' UTC' + (lt !== u ? ' / ' + lt : ''); $('#clk').title = 'UTC / местное время'; } $('#fl').textContent = st.plan && st.tab && planOn() ? `${st.plan.from.icao} → ${st.plan.to.icao}` : '';
  $('#m2').hidden = !w; if (w) { const i = st.tab || 2; fill($('#m1'), 'L0', flight()); fill($('#m2'), 'R' + i, TABS[i][1]()); } else fill($('#m1'), 'T' + st.tab, TABS[st.tab][1]());
  document.querySelectorAll('nav button').forEach(b => { b.classList.toggle('on', +b.dataset.t === st.tab); b.classList.toggle('dot', b.dataset.t === '5' && !!up.found); }); drawWin();
}
function tick() { if (document.hidden) return; draw(); refreshWx(); if (st.tab === 4 || st.tab === 0 || wide()) refreshNet(); else if (st.tab === 3) refreshNet(12e4); }
function edit(k, v) {
  v = String(v).trim(); if (v === '') delete st.ed[k]; else st.ed[k] = v;
  if (k === 'icao') for (const x of ['rwy', 'tora', 'slope', 'oat', 'qnh', 'wind', 'cond', 'ice']) delete st.ed[x];
  if (k === 'licao') for (const x of ['lrwy', 'lda', 'loat', 'lqnh', 'lwind', 'lcond']) delete st.ed[x];
  if (k === 'lrwy') delete st.ed.lda;
  if (k === 'rwy') { delete st.ed.tora; delete st.ed.slope; } save('ed', st.ed); if (k === 'icao' || k === 'licao') refreshWx(true);
}
function setCfg(k, v) { v = String(v).trim(); if (k === 'home') { v = v.toUpperCase(); if (v && !/^[A-Z][A-Z0-9]{3}$/.test(v)) return; } if (cfg[k] === v) return; cfg[k] = v; save('cfg', cfg); if (k === 'home') { st.wx = null; refreshWx(true); } if (k === 'chan') { up.found = null; checkUpdate(true); } if (k === 'net' || k === 'id') { st.net = st.me = null; st.netAt = 0; st.netErr = ''; refreshNet(); } }
function setWx(v) {
  v = v.trim().toUpperCase(); st.wxBad = v && !/^[A-Z][A-Z0-9]{3}$/.test(v) ? 'Нужен код ICAO: четыре буквы, например LLBG.' : ''; if (st.wxBad) return;
  st.wxi = v; save('wxi', v); st.wx = v ? 'x' : null; if (v) refreshWx(true);
}
const ACT = {
  plan() { if (cfg.sb) loadPlan(); else st.planErr = 'Сначала впиши своё имя в SimBrief.'; }, demo() { const d = demo(); st.planErr = ''; setPlan(d, C.parsePlan(d), true); refreshWx(); },
  pdrop() { if (st.plan?.made && !st.demo) save('gone', st.plan.made); st.plan = st.raw = null; st.demo = false; st.ed = {}; st.wx = null; st.planErr = ''; trail.length = 0; for (const k of ['plan', 'demo', 'ed']) save(k, null); },
  demo0() { st.plan = st.raw = st.me = null; st.demo = false; st.ed = {}; for (const k of ['plan', 'demo', 'ed']) save(k, null); if (cfg.sb) loadPlan(); }, reset() { st.ed = {}; save('ed', {}); },
  go() { go(); }, atis(b) { st.showAtis = st.showAtis === b.dataset.v ? '' : b.dataset.v; }, wx0() { st.wx = 0; }, wx1() { st.wx = 1; }, wx2() { st.wx = 2; },
  wxgo() { if (st.wxi) st.wx = 'x'; else st.wxBad ||= 'Впиши код ICAO: четыре буквы, например LLBG.'; }, win(b) { st.win = b.dataset.v; st.winA = b.dataset.i; }, winx() { st.win = ''; }, upd() { checkUpdate(true); },
};
document.addEventListener('click', e => {
  if (e.target.id === 'w') return dfBack(); const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.t) { st.tab = +b.dataset.t; save('tab', st.tab); return tick(); }
  if (b.dataset.m) st.mode = b.dataset.m;
  if (b.dataset.e) edit(b.dataset.e, b.dataset.v); else if (b.dataset.s) setCfg(b.dataset.s, b.dataset.v); else ACT[b.dataset.a]?.(b);
  draw();
});
document.addEventListener('change', e => { const t = e.target; if (t.dataset.w) setWx(t.value); if (t.dataset.ac) { st.ac = t.value; save('ac', st.ac); } if (t.dataset.c) setCfg(t.dataset.c, t.value); if (t.dataset.e && t.value !== t.defaultValue) edit(t.dataset.e, t.value); if (t.tagName === 'SELECT') t.blur(); draw(); });
document.addEventListener('focusout', () => setTimeout(draw, 0)); document.addEventListener('focusin', e => { if (e.target.tagName === 'INPUT') e.target.select(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') dfBack(); if (e.key === 'Enter' && e.target.tagName === 'INPUT') { const c = e.target.dataset.c; e.target.blur(); if (c === 'sb' && cfg.sb) loadPlan(); } });
addEventListener('resize', draw); document.addEventListener('visibilitychange', tick);
st.ed ||= {}; st.tab = Math.min(TABS.length - 1, load('tab', MENU[0])); $('nav').innerHTML = MENU.map(i => `<button data-t="${i}"><span>${ic(ICON[i])}${TABS[i][0]}</span></button>`).join('');
if (/bench=1/.test(location.search)) setTimeout(() => {
  let i = 0; const a = [], old = st.tab;
  (function f() { const t = performance.now(); st.tab = i % 6; draw(); requestAnimationFrame(() => requestAnimationFrame(() => { a.push(performance.now() - t); if (++i < 120) return f(); a.sort((x, y) => x - y); st.tab = old; draw(); console.log(`switch ms median=${a[60].toFixed(0)} p95=${a[114].toFixed(0)} max=${a[119].toFixed(0)} viewport=${innerWidth}x${innerHeight}`); })); })();
}, 4000);
tick(); refreshSim(); if (!KINDLE) checkUpdate(); setInterval(tick, 15000); setInterval(() => { if (!document.hidden) refreshSim(); }, 5000); if (cfg.sb && !st.demo && (!st.plan || Date.now() - st.plan.made > 36e5)) loadPlan(false);
