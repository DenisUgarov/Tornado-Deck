// Обновления с GitHub: выбор версии. Скачивает и ставит программа Android, подпись проверяет сама система.
export const REPO = 'DenisUgarov/Tornado-Deck', APK_NAME = 'Tornado-Deck.apk';
/** 0.5.0-beta.1 -> 50001, 0.5.0 -> 50099. То же правило в version.py. */
export function code(v) { const m = /^v?(\d+)\.(\d{1,2})\.(\d{1,2})(?:-beta\.([1-9]\d?))?$/.exec(v || ''); return m ? m[1] * 1e6 + m[2] * 1e4 + m[3] * 100 + (m[4] ? Number(m[4]) : 99) : 0; }
/** Самая новая подходящая версия новее нынешней или null. Без файла и контрольной суммы версию не предлагаем. */
export function pick(list, current, beta) {
  const L = (Array.isArray(list) ? list : []).filter(r => r && !r.draft && (beta || (!r.prerelease && !/-beta/.test(r.tag_name)))).map(r => { const a = (r.assets || []).find(a => a.name === APK_NAME), sha = /^sha256:([0-9a-f]{64})$/.exec(a?.digest || '')?.[1]; return { tag: r.tag_name, code: code(r.tag_name), sha, size: a?.size || 0, notes: String(r.body || '').trim(), beta: !!r.prerelease }; });
  return L.filter(r => r.sha && /^v/.test(r.tag) && r.code > code(current)).sort((a, b) => b.code - a.code)[0] || null;
}
