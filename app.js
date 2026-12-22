/* ===== МТК-2 · 7-р анги · Багшийн портал ===== */
qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
const TEACHER = 'Б.Хэрлэнтуул';
const TITLE = '7-р анги МТК-2 Б.Хэрлэнтуул';
const API = String(localStorage.getItem('mtk2p.api') || window.MTK_API || '').trim();
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const U = Object.fromEntries(DATA.units.map(u => [u.id, u]));
const L = Object.fromEntries(DATA.lessons.map(l => [l.id, l]));
const LESSONS = DATA.lessons;
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('mn-MN', { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' + d.toTimeString().slice(0, 5); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- code gate (client-side only: not real security) ---------- */
function normCode(s) {
  const map = { 'Т': 'T', 'У': 'U', 'Ү': 'U', 'Л': 'L', 'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Х': 'X' };
  return String(s || '').toUpperCase().replace(/\s+/g, '').replace(/[ТУҮЛАВЕКМНОРСХ]/g, c => map[c]);
}
function hash53(str, seed = 7) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const CODE_H = '/*CODEHASH*/';
const AUTH_K = 'mtk2p.auth';
function authCode() {
  const a = JSON.parse(sessionStorage.getItem(AUTH_K) || localStorage.getItem(AUTH_K) || 'null');
  if (!a || hash53(a.c) !== CODE_H) return null;
  if (a.exp && a.exp < Date.now()) { localStorage.removeItem(AUTH_K); return null; }
  return a.c;
}
function login(code, remember) {
  const c = normCode(code);
  if (hash53(c) !== CODE_H) return false;
  const v = JSON.stringify({ c, exp: remember ? Date.now() + 30 * 864e5 : 0 });
  (remember ? localStorage : sessionStorage).setItem(AUTH_K, v);
  return true;
}
function logout() { localStorage.removeItem(AUTH_K); sessionStorage.removeItem(AUTH_K); location.hash = '#/'; render(); }

/* ---------- local store + sync ---------- */
const SK = 'mtk2p.v1';
let ST = (() => { try { return JSON.parse(localStorage.getItem(SK)) || {}; } catch (e) { return {}; } })();
ST.notes = ST.notes || {}; ST.kv = ST.kv || {}; ST.sugg = ST.sugg || {}; ST.dirty = ST.dirty || { n: {}, k: {} };
const saveLocal = () => localStorage.setItem(SK, JSON.stringify(ST));
const kv = (k, d) => (ST.kv[k] && ST.kv[k].v !== undefined) ? ST.kv[k].v : d;
function setKV(k, v) { ST.kv[k] = { v, upd: Date.now() }; ST.dirty.k[k] = 1; saveLocal(); push(); }
function putNote(n) { n.upd = Date.now(); ST.notes[n.id] = n; ST.dirty.n[n.id] = 1; saveLocal(); push(); }
let syncState = API ? 'wait' : '';
function paintSync(s) { syncState = s; $$('.sync').forEach(d => { d.className = 'sync ' + s; }); const t = $('#syncTxt'); if (t) t.textContent = syncLabel(); }
const syncLabel = () => ({ ok: 'Google Sheet-тэй холбогдсон', wait: 'Илгээж байна…', fail: 'Сервертэй холбогдож чадсангүй – дахин оролдоно', '': 'Зөвхөн энэ төхөөрөмжид хадгална' })[syncState];
async function api(body) {
  const r = await fetch(API, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j;
}
let pushing = false;
async function push() {
  const code = authCode();
  if (!API || !code || pushing) return;
  const ns = Object.keys(ST.dirty.n).map(id => ST.notes[id]).filter(Boolean);
  const ks = Object.keys(ST.dirty.k).map(k => ({ k, v: ST.kv[k].v, upd: ST.kv[k].upd }));
  if (!ns.length && !ks.length) return;
  pushing = true; paintSync('wait');
  try {
    await api({ action: 'push', code, notes: ns.map(n => Object.assign({}, n, label(n.scope))), kv: ks });
    ns.forEach(n => delete ST.dirty.n[n.id]); ks.forEach(x => delete ST.dirty.k[x.k]);
    saveLocal(); paintSync('ok');
  } catch (e) { paintSync('fail'); }
  pushing = false;
}
async function pull(rerender) {
  const code = authCode();
  if (!API || !code) return;
  try {
    const j = await api({ action: 'pull', code });
    let ch = false;
    (j.notes || []).forEach(n => { const l = ST.notes[n.id]; if (!l || (n.upd || 0) > (l.upd || 0)) { ST.notes[n.id] = n; ch = true; } });
    Object.entries(j.kv || {}).forEach(([k, x]) => { const l = ST.kv[k]; if (!l || (x.upd || 0) > (l.upd || 0)) { ST.kv[k] = x; ch = true; } });
    const before = JSON.stringify(ST.sugg); ST.sugg = {}; (j.sugg || []).forEach(s => { ST.sugg[s.id] = s; }); if (before !== JSON.stringify(ST.sugg)) ch = true;
    saveLocal(); paintSync('ok');
    // anything local the server lacks
    const sv = new Set((j.notes || []).map(n => n.id));
    Object.values(ST.notes).forEach(n => { if (!sv.has(n.id)) ST.dirty.n[n.id] = 1; });
    push();
    if (ch && rerender && !document.querySelector('textarea:focus,input:focus')) render();
  } catch (e) { paintSync(e.message === 'code' ? 'fail' : 'fail'); }
}
setInterval(() => { if (document.visibilityState === 'visible') { if (syncState === 'fail') push(); pull(true); } }, 60000);

/* ---------- helpers ---------- */
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); }
async function copy(t, msg) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast(msg || 'Хуулагдлаа ✓');
}
function modal(html) { $('#mbody').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modal .mbox').classList.remove('wide'); $('#mbody').innerHTML = ''; }
const base = () => location.href.split('#')[0];
const absUrl = p => new URL(p, base()).href;
const isWeb = () => /^https?:/.test(location.protocol);
function unitOf(id) { return U[id] || (L[id] && U[L[id].unit]); }
function label(scope) {
  if (scope === 'all') return { unitT: 'Ерөнхий', lessonT: '' };
  const l = L[scope], u = unitOf(scope);
  return { unitT: u ? `Нэгж ${u.n}. ${u.title}` : '', lessonT: l ? `${l.n}. ${l.title}` : '' };
}
function scopeName(scope) { const x = label(scope); return x.lessonT ? `${x.unitT} › ${x.lessonT}` : x.unitT; }
const elBase = u => kv('links', {})[u.el.key] || u.el.url;
function elUrl(id) {
  const links = kv('links', {});
  if (links[id]) return links[id];
  const l = L[id], u = unitOf(id);
  if (!u) return '';
  const b = elBase(u);
  return l && l.site ? b.replace(/#.*$/, '').replace(/\/?$/, '/') + '#/l/' + l.site : b;
}
function curWeek() {
  const w = kv('week', 0);
  if (w) return w;
  const start = new Date(new Date().getMonth() >= 7 ? new Date().getFullYear() : new Date().getFullYear() - 1, 8, 1);
  let n = Math.floor((Date.now() - start) / 6048e5) + 1;
  if (n > 17 && n < 21) n = 17;
  return Math.max(1, Math.min(40, n));
}
const lessonByWeek = w => LESSONS.find(l => l.weeks.includes(w));
const classes = () => kv('classes', ['7а', '7б', '7в']);
const prog = () => kv('prog', {});
const taughtCount = c => LESSONS.filter(l => (prog()[l.id] || {})[c]).length;
const notesOf = scope => Object.values(ST.notes).filter(n => !n.del && n.scope === scope).sort((a, b) => (b.pin | 0) - (a.pin | 0) || b.at - a.at);
const suggOf = scope => Object.values(ST.sugg).filter(s => s.scope === scope && s.status !== 'del');
const newSugg = () => Object.values(ST.sugg).filter(s => !s.status || s.status === 'new').length;
const NT = {
  info: ['ℹ️', 'Нэмэлт мэдээлэл', '#38bdf8'],
  improve: ['🛠️', 'Засан сайжруулах санал', '#fbbf24'],
  res: ['🔗', 'Нэмэлт хэрэглэгдэхүүн / холбоос', '#34d399'],
  reflect: ['💭', 'Хичээлийн дараах эргэцүүлэл', '#a78bfa'],
  warn: ['⚠️', 'Анхаарах зүйл', '#fb7185'],
};
/* ---------- Google Drive ---------- */
const DRIVE_FOLDER = String(window.MTK_DRIVE_FOLDER || '').trim();
const LOCAL_FILES = window.MTK_LOCAL_FILES !== false;
const USE_DRIVE = window.MTK_USE_DRIVE === true || !LOCAL_FILES;
const DRIVE_FOLDER_URL = DRIVE_FOLDER ? 'https://drive.google.com/drive/folders/' + DRIVE_FOLDER : '';
const dnorm = s => String(s || '').toLowerCase().normalize('NFC').replace(/[^0-9a-zа-яөүё]+/g, '');
function driveList() { const k = ST.kv.drive; if (k && k.v && k.v.files) return k.v; try { return JSON.parse(localStorage.getItem('mtk2p.drive')) || null; } catch (e) { return null; } }
let DIDX = {}, DIDX_SRC;
function driveIdx() {
  const d = driveList(); if (d === DIDX_SRC) return DIDX; DIDX_SRC = d; DIDX = {};
  (d && d.files || []).forEach(f => { const k = dnorm(f.n); (DIDX[k] = DIDX[k] || []).push(f); });
  return DIDX;
}
function driveOf(src, dir, force) {
  if (!src || (!USE_DRIVE && !force)) return null;
  const c = driveIdx()[dnorm(src)]; if (!c || !c.length) return null;
  if (c.length === 1 || !dir) return c[0];
  const dn = dnorm(dir).slice(0, 10);
  return c.find(f => dnorm(f.p).includes(dn)) || c[0];
}
const dView = id => 'https://drive.google.com/file/d/' + id + '/view';
const dPrev = id => 'https://drive.google.com/file/d/' + id + '/preview';
const dDown = id => 'https://drive.google.com/uc?export=download&id=' + id;
async function loadDrivePublic() {
  if (!API || driveList()) return;
  try { const j = await api({ action: 'drivemap' }); if (j.drive && j.drive.files) { localStorage.setItem('mtk2p.drive', JSON.stringify(j.drive)); render(); } } catch (e) {}
}
function fhref(f) { const d = driveOf(f.src, f.dir); return d ? dView(d.id) : (LOCAL_FILES || !f.rar) ? f.path : (DRIVE_FOLDER_URL || f.path); }
function fileIcon(k) { return { docx: 'DOC', pdf: 'PDF', png: 'IMG', jpg: 'IMG', mp4: 'VID', srt: 'SRT', zip: 'ZIP', url: 'URL' }[k] || k.toUpperCase(); }
const dlName = f => f.src || f.path.split('/').pop();
function viewable(f) { return f.html || ['pdf', 'png', 'jpg', 'mp4'].includes(f.kind); }
function fileRow(f, opts = {}) {
  const url = f.path, d = driveOf(f.src, f.dir);
  const acts = [];
  let shareUrl = absUrl(url);
  if (d) {
    shareUrl = dView(d.id);
    acts.push(`<a class="btn sm" href="${dView(d.id)}" target="_blank" rel="noopener" title="Google Drive-д үзэх">👁 Үзэх</a>`);
    acts.push(`<a class="btn sm" href="${dDown(d.id)}" target="_blank" rel="noopener" title="Google Drive-аас татах">⬇ Татах</a>`);
  } else if (LOCAL_FILES || !f.rar) {
    if (viewable(f)) acts.push(`<button class="btn sm" data-view="${esc(url)}" data-html="${esc(f.html || '')}" data-kind="${f.kind}" data-name="${esc(dlName(f))}" data-t="${esc(f.label)}">👁 Үзэх</button>`);
    acts.push(`<a class="btn sm" href="${esc(url)}" download="${esc(dlName(f))}">⬇ Татах</a>`);
  } else if (DRIVE_FOLDER_URL) {
    shareUrl = DRIVE_FOLDER_URL;
    acts.push(`<a class="btn sm" href="${DRIVE_FOLDER_URL}" target="_blank" rel="noopener" title="Файл Drive-д тааруулагдаагүй – хавтсыг нээнэ">📁 Drive</a>`);
  }
  if (opts.share !== false && acts.length) acts.push(`<button class="btn sm ghost" data-share-url="${esc(shareUrl)}" data-t="${esc(f.label)}" data-who="students" title="Холбоос хуваалцах">🔗</button>`);
  return `<div class="file"><span class="ic ${f.kind}">${fileIcon(f.kind)}</span><div><div class="nm">${esc(f.label)}</div><div class="xs mut">${f.kind.toUpperCase()}${f.size ? ' · ' + fmtSize(f.size) : ''}${d ? ' · <span style="color:var(--ok)">Google Drive</span>' : ''}${opts.sub ? ' · ' + esc(opts.sub) : ''}</div></div><div class="acts">${acts.join('')}</div></div>`;
}
function viewer(o) {
  // o: {url, html, kind, name, t}
  const src = o.html || o.url;
  let body;
  if (o.kind === 'png' || o.kind === 'jpg') body = `<img src="${esc(src)}" alt="" style="max-width:100%;border-radius:12px;background:#fff">`;
  else if (o.kind === 'mp4') body = `<video src="${esc(src)}" controls style="width:100%;border-radius:12px"></video>`;
  else body = `<iframe class="planf" src="${esc(src)}" ${o.html ? 'sandbox="allow-same-origin"' : ''} title="${esc(o.t)}"></iframe>`;
  modal(`<div class="row" style="margin:0 30px 12px 0"><h3 style="margin:0">${esc(o.t)}</h3><span class="sp"></span><a class="btn pri sm" href="${esc(o.url)}" download="${esc(o.name)}">⬇ Татах</a><a class="btn sm" href="${esc(src)}" target="_blank" rel="noopener">↗ Шинэ цонхонд / хэвлэх</a></div>${body}${o.html ? '<p class="xs mut" style="margin:8px 0 0">Хөтөч дээрх харагдац – хэлбэржүүлэлт Word-оос бага зэрэг ялгаатай байж болно. Эх файлыг «Татах»-аар авна.</p>' : ''}`);
  $('#modal .mbox').classList.add('wide');
}

/* ---------- share / QR ---------- */
function qrCanvas(text, px = 8) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), m = 4, c = document.createElement('canvas');
  c.width = c.height = (n + m * 2) * px;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#04102a';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + m) * px, (r + m) * px, px, px);
  return c;
}
function share(o) {
  // o: {title, url, text, who:'students'|'teachers'}
  const msgS = `Сайн байна уу! 📚 «${o.title}»\nЭнэ холбоосоор орж хичээлээ хийгээрэй:\n${o.url}\n\n— ${TEACHER}, МТ багш`;
  const msgT = `Сайн байна уу, хамт олон! «${o.title}» хичээлийн материалыг хуваалцаж байна:\n${o.url}\n\nСанал, сэтгэгдлээ хэлээрэй. — ${TEACHER}`;
  const msg = o.text || (o.who === 'teachers' ? msgT : msgS);
  const localWarn = !isWeb() && o.url.startsWith('file:') ? `<div class="warnbox" style="margin-bottom:12px">Портал одоогоор компьютер дээрээс (file://) нээгдсэн байна. Энэ холбоос бусдад ажиллахын тулд порталыг GitHub Pages / Netlify-д байршуулна уу (ЗААВАР.txt).</div>` : '';
  modal(`<h2>🔗 Хуваалцах</h2><p class="mut">${esc(o.title)}</p>${localWarn}
  <div class="sharegrid"><div><div class="qr" id="qrbox"></div><div class="row" style="margin-top:8px;justify-content:center"><button class="btn sm" id="qrDl">⬇ QR зураг</button><button class="btn sm" id="qrPrint">🖨 Хэвлэх</button></div></div>
  <div><label class="f">Холбоос</label><div class="copyline"><input id="shUrl" readonly value="${esc(o.url)}"><button class="btn pri" id="shCopy">Хуулах</button></div>
  <label class="f">Илгээх мессеж <span class="mut sm">(засаж болно)</span></label><textarea id="shMsg" rows="6">${esc(msg)}</textarea>
  <div class="row" style="margin-top:10px"><button class="btn" id="shMsgCopy">📋 Мессеж хуулах</button>${navigator.share ? '<button class="btn" id="shNative">📤 Хуваалцах…</button>' : ''}</div>
  <div class="row" style="margin-top:10px">
   <a class="btn sm" target="_blank" rel="noopener" href="https://classroom.google.com/share?url=${encodeURIComponent(o.url)}&title=${encodeURIComponent(o.title)}">🎓 Google Classroom</a>
   <a class="btn sm" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(o.url)}">📘 Facebook</a>
   <a class="btn sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(o.url)}&text=${encodeURIComponent(o.title)}">✈️ Telegram</a>
   <a class="btn sm" id="shMail" href="#">✉️ И-мэйл</a>
   <a class="btn sm" target="_blank" rel="noopener" href="${esc(o.url)}">↗ Нээх</a></div></div></div>`);
  const c = qrCanvas(o.url); $('#qrbox').appendChild(c);
  $('#shCopy').onclick = () => copy(o.url, 'Холбоос хуулагдлаа ✓');
  $('#shMsgCopy').onclick = () => copy($('#shMsg').value, 'Мессеж хуулагдлаа ✓');
  $('#shMail').onclick = e => { e.preventDefault(); location.href = 'mailto:?subject=' + encodeURIComponent(o.title) + '&body=' + encodeURIComponent($('#shMsg').value); };
  if ($('#shNative')) $('#shNative').onclick = () => navigator.share({ title: o.title, text: $('#shMsg').value, url: o.url }).catch(() => {});
  $('#qrDl').onclick = () => { const a = document.createElement('a'); a.download = 'QR-' + o.title.replace(/[^\wА-Яа-яӨөҮүЁё-]+/g, '_').slice(0, 40) + '.png'; a.href = qrCanvas(o.url, 14).toDataURL(); a.click(); };
  $('#qrPrint').onclick = () => {
    const w = window.open('', '_blank'); if (!w) return toast('Цонх нээгдсэнгүй – pop-up зөвшөөрнө үү');
    w.document.write(`<!DOCTYPE html><meta charset="utf-8"><title>QR</title><body style="font-family:Arial,sans-serif;text-align:center;padding:30px"><img src="${absUrl('img/logo-192.png')}" width="90"><h1 style="font-size:30px;margin:10px 0">${esc(o.title)}</h1><img src="${qrCanvas(o.url, 16).toDataURL()}" style="width:380px;height:380px"><p style="font-size:16px;word-break:break-all">${esc(o.url)}</p><p style="color:#555">${esc(TITLE)}</p><script>onload=()=>setTimeout(()=>print(),300)<\/script></body>`);
    w.document.close();
  };
}

/* ---------- notes panel ---------- */
function notesPanel(scope) {
  const ns = notesOf(scope), sg = suggOf(scope);
  const opts = Object.entries(NT).map(([k, v]) => `<option value="${k}">${v[0]} ${v[1]}</option>`).join('');
  return `<div class="card" id="notes"><div class="row"><h3 style="margin:0">📝 Нэмэлт мэдээлэл, засан сайжруулах санал</h3><span class="sp"></span><span class="tag">${ns.length} тэмдэглэл</span></div>
  <p class="mut sm">Энэ ${L[scope] ? 'ээлжит' : 'нэгж'} хичээлд хамаарах нэмэлт мэдээлэл, дараа жил засах санал, нэмэлт материалын холбоос, хичээлийн дараах эргэцүүллээ бичээрэй. ${API ? 'Google Sheet-д хадгалагдана.' : 'Одоогоор зөвхөн энэ төхөөрөмжид хадгалагдана (Тохиргоо → сервер).'}</p>
  <form class="nform" data-scope="${scope}"><div class="grid" style="grid-template-columns:minmax(0,260px) 1fr;gap:10px"><select name="type">${opts}</select><input name="link" placeholder="Холбоос (заавал биш) https://…"></div>
  <textarea name="text" placeholder="Жишээ: 7б ангид дадлагын хугацаа хүрэлцээгүй, 2-р даалгаврыг гэрийн даалгавар болгох…" style="margin-top:8px"></textarea>
  <div class="row" style="margin-top:8px"><button class="btn pri" type="submit">＋ Хадгалах</button><span class="sp"></span><button class="btn sm ghost" type="button" data-share-sanal="${scope}">💬 Хамтрагч багшаас санал авах холбоос</button></div></form>
  <div style="margin-top:14px">${ns.length ? ns.map(noteHtml).join('') : '<div class="empty">Одоогоор тэмдэглэл алга.</div>'}</div>
  ${sg.length ? `<h4 style="margin-top:18px">💬 Бусдаас ирсэн санал (${sg.length})</h4>` + sg.map(suggHtml).join('') : ''}</div>`;
}
function noteHtml(n, withScope) {
  const t = NT[n.type] || NT.info;
  return `<div class="note ${n.pin ? 'pin' : ''}" style="--nc:${t[2]}" data-note="${n.id}"><div class="h"><b style="color:var(--ink)">${t[0]} ${t[1]}</b><span>${fmtDate(n.at)}</span>${n.upd && n.upd - n.at > 60000 ? '<span>(засварласан)</span>' : ''}${withScope ? `<a href="#/${L[n.scope] ? 'l' : 'negj'}/${n.scope}">${esc(scopeName(n.scope))}</a>` : ''}<span class="sp"></span>
  <button class="btn sm ghost" data-pin="${n.id}" title="Онцлох">${n.pin ? '📌' : '📍'}</button><button class="btn sm ghost" data-edit="${n.id}">✏️</button><button class="btn sm ghost danger" data-del="${n.id}">🗑</button></div>
  <div class="x">${esc(n.text)}</div>${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener" class="sm">${esc(n.link)}</a>` : ''}</div>`;
}
function suggHtml(s, withScope) {
  const st = s.status === 'done' ? '<span class="tag ok">Шийдсэн</span>' : '<span class="tag warn">Шинэ</span>';
  return `<div class="note" style="--nc:#fbbf24"><div class="h"><b style="color:var(--ink)">💬 ${esc(s.name || 'Нэргүй')}</b><span>${esc(s.role || '')}</span><span>${fmtDate(s.at)}</span>${st}${withScope ? `<a href="#/${L[s.scope] ? 'l' : 'negj'}/${s.scope}">${esc(scopeName(s.scope))}</a>` : ''}<span class="sp"></span>
  <button class="btn sm ghost" data-s2n="${s.id}" title="Өөрийн тэмдэглэлд нэмэх">➕ Тэмдэглэлд</button>${s.status !== 'done' ? `<button class="btn sm ghost" data-sdone="${s.id}">✓</button>` : ''}<button class="btn sm ghost danger" data-sdel="${s.id}">🗑</button></div><div class="x">${esc(s.text)}</div></div>`;
}
async function suggSet(id, status) {
  const s = ST.sugg[id]; if (!s) return;
  s.status = status; saveLocal(); render();
  try { await api({ action: 'sugg', code: authCode(), id, status }); } catch (e) { toast('Сервер рүү илгээж чадсангүй'); }
}

/* ---------- layout ---------- */
const NAV = [
  ['', '🏠', 'Нүүр'], ['hotolbor', '🗓️', 'Сургалтын хөтөлбөр'], ['negj', '📚', 'Нэгж, ээлжит хичээл'], ['ajlyn', '📄', 'Ажлын хуудас'],
  ['tsakhim', '💻', 'Цахим хичээл'], ['drive', '📁', 'Google Drive'], ['temdeglel', '📝', 'Тэмдэглэл, санал'], ['hamtran', '🤝', 'Хамтран ажиллах'], ['tohirgoo', '⚙️', 'Тохиргоо'],
];
function layout(active, inner) {
  const ns = newSugg();
  return `<div class="topbar"><button class="btn sm" id="hamb" aria-label="Цэс">☰</button><img src="img/logo-192.png" alt=""><b>7-р анги МТК-2</b></div>
  <div class="shell"><aside class="side" id="side"><a class="brand" href="#/"><img src="img/logo-192.png" alt="МТК-2 лого"><span><b>7-р анги МТК-2</b><small>${TEACHER} · МТ багш</small><small>8 дугаар сургууль</small></span></a>
  <form class="srch" id="srch"><input name="q" placeholder="Хайх: сэдэв, тэмдэглэл…" value="${esc(active === 'haih' ? decodeURIComponent(location.hash.split('/')[2] || '') : '')}"></form>
  <nav class="menu">${NAV.map(([h, i, t]) => `<a href="#/${h}" class="${active === h ? 'on' : ''}"><span class="i">${i}</span>${t}${h === 'temdeglel' && ns ? `<span class="bd">${ns}</span>` : ''}</a>`).join('')}</nav>
  <div class="foot"><div><span class="sync ${syncState}"></span><span id="syncTxt">${syncLabel()}</span></div><div style="margin-top:10px"><button class="btn sm ghost" id="logout">⎋ Гарах</button></div></div></aside>
  <main class="main" id="main">${inner}</main></div>`;
}

/* ---------- pages ---------- */
function pgHome() {
  const w = curWeek(), rows = DATA.program.filter(p => p.week === w), l = lessonByWeek(w), nl = lessonByWeek(w + 1) || lessonByWeek(w + 2);
  const cls = classes();
  const nNotes = Object.values(ST.notes).filter(n => !n.del).length;
  const lc = l ? `<div class="row" style="margin-top:6px"><span class="num" style="--uc:${U[l.unit].color}">${U[l.unit].n}</span><div><div class="sm mut">Нэгж ${U[l.unit].n}. ${esc(U[l.unit].title)}</div><h3 style="margin:0"><a href="#/l/${l.id}" style="color:var(--ink)">${l.n}. ${esc(l.title)}</a></h3></div></div>
    <div class="row" style="margin-top:14px"><a class="btn" href="#/l/${l.id}/plan">📋 Ээлжит төлөвлөгөө</a><a class="btn" href="#/l/${l.id}/mat">📄 Ажлын хуудас</a><button class="btn pri" data-share-l="${l.id}">🔗 Цахим хичээл хуваалцах</button><a class="btn" href="#/l/${l.id}/notes">📝 Тэмдэглэл</a></div>` :
    `<p class="mut">${rows.length ? esc(rows.map(r => r.topic).join(', ')) : 'Энэ 7 хоногт хөтөлбөрт хичээл тусгагдаагүй (амралт / шалгалт байж магадгүй).'}</p>`;
  return `<div class="hero"><img src="img/logo.png" alt="МТК-2"><div><h1>${TITLE}</h1><p class="mut" style="margin:0">Мэдээллийн технологи · 7-р анги · 2026–2027 хичээлийн жил · Дорнод аймгийн ЕБ-ын 8 дугаар сургууль</p></div></div>
  <div class="grid g2"><div class="card"><div class="row"><h3 style="margin:0">📅 Энэ 7 хоног</h3><span class="sp"></span><div class="week"><button class="btn sm" data-wk="-1">‹</button><b>${w}</b><button class="btn sm" data-wk="1">›</button>${kv('week', 0) ? '<button class="btn sm ghost" data-wk="0" title="Огноогоор автоматаар">авто</button>' : ''}</div></div>
   ${rows[0] ? `<div class="sm mut">${esc(rows[0].term)} · ${w}-р 7 хоног · ${esc(rows[0].res || '')}</div>` : ''}${lc}
   ${nl && nl !== l ? `<p class="sm mut" style="margin-top:14px">Дараагийн хичээл: <a href="#/l/${nl.id}">${esc(U[nl.unit].title)} › ${esc(nl.title)}</a></p>` : ''}</div>
  <div class="card"><h3>📈 Ангиудын явц</h3>${cls.map(c => { const n = taughtCount(c), p = Math.round(n / LESSONS.length * 100); return `<div style="margin:10px 0"><div class="row sm"><b>${esc(c)}</b><span class="sp"></span><span class="mut">${n} / ${LESSONS.length} ээлжит · ${p}%</span></div><div class="bar"><i style="width:${p}%"></i></div></div>`; }).join('')}
   <p class="xs mut">Ээлжит хичээл бүрийн «Ангийн явц» хэсэгт тэмдэглэнэ. Ангиудыг Тохиргоо хэсэгт өөрчилнө.</p></div></div>
  <div class="grid g4" style="margin-top:16px">
   ${[['hotolbor', '🗓️', 'Хөтөлбөр', DATA.program.length + ' мөр · 40 цаг'], ['negj', '📚', 'Нэгж хичээл', DATA.units.length + ' нэгж · ' + LESSONS.length + ' ээлжит'], ['ajlyn', '📄', 'Ажлын хуудас', countWs() + ' файл'], ['tsakhim', '💻', 'Цахим хичээл', DATA.units.length + ' сайт'], ['temdeglel', '📝', 'Тэмдэглэл', nNotes + ' тэмдэглэл · ' + newSugg() + ' шинэ санал'], ['hamtran', '🤝', 'Хамтран ажиллах', 'Хуваалцах, QR, санал']].map(([h, i, t, s]) => `<a class="card stat" href="#/${h}" style="text-decoration:none;color:var(--ink)"><span style="font-size:26px">${i}</span><b style="font-size:19px;margin-top:4px">${t}</b><span class="sm mut">${s}</span></a>`).join('')}</div>
  <h2 style="margin-top:26px">Нэгж хичээлүүд</h2>${unitCards()}`;
}
const countWs = () => LESSONS.reduce((a, l) => a + l.ws.length, 0) + DATA.units.reduce((a, u) => a + u.res.filter(r => ['ws', 'tier'].includes(r.type)).length, 0);
function unitCards() {
  return `<div class="grid g3">${DATA.units.map(u => {
    const cls = classes(); const done = cls.length ? Math.round(cls.reduce((a, c) => a + u.lessons.filter(id => (prog()[id] || {})[c]).length, 0) / (cls.length * u.lessons.length) * 100) : 0;
    return `<a class="card unitc" href="#/negj/${u.id}"><div class="th" style="background-image:url(img/thumb-${u.id}.jpg)"></div><div class="bd"><div class="row"><span class="num" style="--uc:${u.color}">${u.n}</span><b style="font-family:var(--fh);font-size:17px;line-height:1.2">${esc(u.title)}</b></div>
    <div class="row sm mut" style="margin:8px 0"><span>⏱ ${esc(u.hours)}</span><span>· ${u.lessons.length} ээлжит</span><span>· ${notesOf(u.id).length + u.lessons.reduce((a, id) => a + notesOf(id).length, 0)} тэмдэглэл</span></div><div class="bar"><i style="width:${done}%"></i></div></div></a>`;
  }).join('')}</div>`;
}
function pgProgram(arg) {
  const term = arg || '';
  const w = curWeek();
  const terms = [...new Set(DATA.program.map(p => p.term))];
  const rows = DATA.program.map((p, i) => [p, i]).filter(([p]) => !term || p.term === term);
  return `<div class="crumb"><a href="#/">Нүүр</a> › Хөтөлбөр</div><h1>🗓️ Сургалтын хөтөлбөр 2026–2027</h1>
  <p class="mut">Мэдээллийн технологи судлагдахууны 7 дугаар ангийн хөтөлбөр (батласан: сургалтын менежер Х.Ганбаяр). Мөр дээр дарж ээлжит хичээл рүү орно.</p>
  <div class="grid g2" style="margin-bottom:16px"><div>${DATA.general.map(f => fileRow(f)).join('')}</div><a class="card" href="${fhref(DATA.general[1])}" target="_blank" style="padding:8px"><img src="img/thumb-hotolbor.jpg" alt="Хөтөлбөрийн зураглал" style="width:100%;border-radius:12px;display:block"></a></div>
  <div class="chips">${['', ...terms].map(t => `<a class="chip ${t === term ? 'on' : ''}" href="#/hotolbor/${encodeURIComponent(t)}" style="text-decoration:none">${t || 'Бүгд'}</a>`).join('')}<span class="sp"></span><input id="pfilter" placeholder="Шүүх…" style="max-width:240px"></div>
  <div class="tblw"><table class="tbl" id="ptbl"><thead><tr><th>Улирал</th><th>7 хоног</th><th>Нэгж</th><th>Ээлжит хичээлийн сэдэв</th><th>Суралцахуйн зорилт</th><th>СҮД-ийн шалгуур</th><th>Хэрэглэгдэхүүн</th></tr></thead><tbody>
  ${rows.map(([p, i]) => { const l = LESSONS.find(x => x.prog.includes(i)); return `<tr class="${l ? 'click' : ''} ${p.week === w ? 'cur' : ''}" ${l ? `data-go="#/l/${l.id}"` : ''}><td>${esc(p.term)}</td><td><b>${p.week}</b></td><td class="sm">${esc(p.unit)}</td><td><b>${esc(p.topic)}</b>${l ? ' <span class="tag">→</span>' : ''}</td><td class="sm" style="white-space:pre-line">${esc(p.goal)}</td><td class="sm">${esc(p.crit)}</td><td class="sm">${esc(p.res)}</td></tr>`; }).join('')}</tbody></table></div>`;
}
function pgUnits() { return `<div class="crumb"><a href="#/">Нүүр</a> › Нэгж хичээл</div><h1>📚 Нэгж, ээлжит хичээл</h1><p class="mut">6 нэгж, ${LESSONS.length} ээлжит хичээл. Нэгж бүрт нэгж хичээлийн хөтөлбөр, агуулгын зураглал, ажлын хуудас, цахим хичээл, тэмдэглэл байна.</p>${unitCards()}`; }
function pgUnit(id, tab) {
  const u = U[id]; if (!u) return notFound();
  tab = tab || 'tovch';
  const m = u.meta;
  const tabs = [['tovch', 'Тойм ба ээлжит'], ['plan', 'Нэгж төлөвлөгөө'], ['mat', 'Материал'], ['el', 'Цахим хичээл'], ['notes', `Тэмдэглэл (${notesOf(id).length})`]];
  let body = '';
  if (tab === 'tovch') body = `<div class="grid g2"><div class="card"><dl class="kv"><dt>Хугацаа</dt><dd>${esc(m.span || u.hours)}</dd><dt>Зорилго</dt><dd>${esc(m.goal)}</dd>${m.obj.length ? `<dt>Зорилт</dt><dd>${m.obj.map(o => '• ' + esc(o)).join('\n')}</dd>` : ''}${m.result ? `<dt>Хүлээгдэж буй үр дүн</dt><dd>${esc(m.result)}</dd>` : ''}${m.keys ? `<dt>Түлхүүр үг</dt><dd>${esc(m.keys)}</dd>` : ''}</dl></div>
    <a class="card" href="${fhref(u.res.find(r => r.type === 'img'))}" target="_blank" style="padding:8px"><img src="img/thumb-${u.id}.jpg" alt="Агуулгын зураглал" style="width:100%;border-radius:12px;display:block"></a></div>
    <div class="card"><h3>Ээлжит хичээлүүд</h3>${u.lessons.map(lid => lessonRow(L[lid])).join('')}</div>`;
  if (tab === 'plan') body = `<div class="row" style="margin-bottom:10px">${fileRow(u.res[0])}<a class="btn" href="${u.planHtml}" target="_blank">🖨 Шинэ цонхонд / хэвлэх</a></div><iframe class="planf" src="${u.planHtml}" sandbox="allow-same-origin" title="Нэгж төлөвлөгөө"></iframe>`;
  if (tab === 'mat') body = `<div class="card"><h3>Нэгжийн материал</h3>${u.res.map(f => fileRow(f)).join('')}</div><div class="card"><h3>Ээлжит хичээлийн ажлын хуудас</h3>${u.lessons.map(lid => L[lid]).filter(l => l.ws.length).map(l => l.ws.map(f => fileRow(f, { sub: l.n + '. ' + l.title })).join('')).join('') || '<div class="empty">Тусдаа ажлын хуудас байхгүй – нэгжийн материалыг ашиглана.</div>'}</div>`;
  if (tab === 'el') body = elCard(u, true);
  if (tab === 'notes') body = notesPanel(id);
  return `<div class="crumb"><a href="#/">Нүүр</a> › <a href="#/negj">Нэгж хичээл</a> › Нэгж ${u.n}</div>
  <div class="row"><span class="num" style="--uc:${u.color};width:44px;height:44px;font-size:22px">${u.n}</span><h1 style="margin:0">${esc(u.title)}</h1><span class="sp"></span><button class="btn" data-share-pt="${u.id}">🤝 Багш нарт хуваалцах</button><button class="btn pri" data-share-l="${u.id}">🔗 Цахим хичээл</button></div>
  <div class="tabs">${tabs.map(([k, t]) => `<a href="#/negj/${id}/${k}" class="${k === tab ? 'on' : ''}">${t}</a>`).join('')}</div>${body}`;
}
function lessonRow(l) {
  const cls = classes(), done = cls.filter(c => (prog()[l.id] || {})[c]).length, nn = notesOf(l.id).length;
  return `<a class="lrow" href="#/l/${l.id}"><span class="num" style="--uc:${U[l.unit].color}">${l.n}</span><div style="flex:1"><div class="t">${esc(l.title)}</div><div class="xs mut">${l.weeks.map(w => w + '-р 7 хоног').join(', ')} · ${l.ws.length ? '📄 ажлын хуудас · ' : ''}${l.site ? '💻 цахим хичээл · ' : ''}${nn ? '📝 ' + nn : ''}</div></div><span class="tag ${done === cls.length && cls.length ? 'ok' : done ? 'warn' : ''}">${done}/${cls.length} анги</span></a>`;
}
function elCard(u, full) {
  const b = elBase(u);
  return `<div class="card"><div class="row"><h3 style="margin:0">💻 ${esc(u.el.name)}</h3><span class="sp"></span><span class="tag">Нэгж ${u.n}</span></div>
  <div class="copyline" style="margin:10px 0"><input readonly value="${esc(b)}"><button class="btn" data-copy="${esc(b)}">Хуулах</button><a class="btn" href="${esc(b)}" target="_blank" rel="noopener">↗ Нээх</a><button class="btn pri" data-share-l="${u.id}">QR · Хуваалцах</button><button class="btn ghost" data-editlink="${u.el.key}" title="Холбоос засах">✏️</button></div>
  <p class="xs mut">Эх багц: project-files/${esc(u.el.pkg)} · Сурагч ангиа, нэрээ бичээд нэвтэрнэ; багш самбар нь сайт бүрийн «Багш» цэсэнд.</p>
  ${full !== false ? `<details ${full ? 'open' : ''}><summary class="sm" style="cursor:pointer;font-weight:700">Ээлжит хичээл бүрийн шууд холбоос</summary>${u.lessons.map(id => { const l = L[id], url = elUrl(id); return `<div class="row" style="margin:6px 0"><span class="num" style="--uc:${u.color};width:24px;height:24px;font-size:13px">${l.n}</span><span class="sm" style="flex:1">${esc(l.title)}${l.site ? '' : ' <span class="mut">(нүүр хуудас)</span>'}</span><button class="btn sm" data-copy="${esc(url)}">Хуулах</button><button class="btn sm" data-share-l="${id}">QR</button><button class="btn sm ghost" data-editlink="${id}" title="Энэ хичээлийн холбоосыг засах">✏️</button></div>`; }).join('')}</details>` : ''}</div>`;
}
function pgLesson(id, tab) {
  const l = L[id]; if (!l) return notFound();
  const u = U[l.unit], i = LESSONS.indexOf(l), prev = LESSONS[i - 1], next = LESSONS[i + 1];
  tab = tab || 'tovch';
  const P = l.prog.map(k => DATA.program[k]);
  const tabs = [['tovch', 'Тойм'], ['plan', 'Ээлжит төлөвлөгөө'], ['mat', `Ажлын хуудас (${l.ws.length})`], ['el', 'Цахим хичээл'], ['yavts', 'Ангийн явц'], ['notes', `Тэмдэглэл, санал (${notesOf(id).length + suggOf(id).length})`], ['share', 'Хуваалцах']];
  let body = '';
  if (tab === 'tovch') body = (P.length ? P.map(p => `<div class="card"><dl class="kv"><dt>Улирал / 7 хоног</dt><dd>${esc(p.term)} · ${p.week}-р 7 хоног · ${esc(p.hours || 1)} цаг</dd><dt>Хөтөлбөрийн сэдэв</dt><dd>${esc(p.topic)}</dd>${p.goal ? `<dt>Суралцахуйн зорилт</dt><dd>${esc(p.goal)}</dd>` : ''}${p.act ? `<dt>Үндсэн үйл ажиллагаа</dt><dd>${esc(p.act)}</dd>` : ''}${p.crit ? `<dt>СҮД-ийн шалгуур</dt><dd>${esc(p.crit)}</dd>` : ''}${p.res ? `<dt>Хэрэглэгдэхүүн (сурах бичиг)</dt><dd>${esc(p.res)}</dd>` : ''}</dl></div>`).join('') : '') +
    `<div class="grid g3" style="margin-top:16px"><a class="card" href="#/l/${id}/plan" style="text-decoration:none;color:var(--ink)"><b>📋 Ээлжит төлөвлөгөө</b><div class="sm mut">${l.planEmpty ? 'Файл хоосон байна' : 'Харах, татах, хэвлэх'}</div></a><a class="card" href="#/l/${id}/mat" style="text-decoration:none;color:var(--ink)"><b>📄 Ажлын хуудас</b><div class="sm mut">${l.ws.length ? l.ws.length + ' файл' : 'Нэгжийн материалыг ашиглана'}</div></a><button class="card" data-share-l="${id}" style="text-align:left;color:var(--ink);font:inherit;cursor:pointer"><b>💻 Цахим хичээл · QR</b><div class="sm mut">${l.site ? 'Хичээл рүү шууд холбоос' : 'Нэгжийн сайт'}</div></button></div>` +
    `<div class="card" style="margin-top:16px"><h3>Сүүлийн тэмдэглэл</h3>${notesOf(id).slice(0, 3).map(n => noteHtml(n)).join('') || '<div class="empty">Тэмдэглэл алга. <a href="#/l/' + id + '/notes">Нэмэх →</a></div>'}</div>`;
  if (tab === 'plan') body = l.planEmpty ? `<div class="warnbox">Энэ хичээлийн Word файл (${esc(l.title)}) хоосон байна – архивт агуулгагүй файл ирсэн. Шинэ төлөвлөгөөгөө оруулаад дахин багцлах эсвэл «Тэмдэглэл» хэсэгт холбоосыг нь хадгална уу.</div>` :
    `<div class="row" style="margin-bottom:10px">${planBtns(l)}<a class="btn" href="${l.planHtml}" target="_blank">🖨 Шинэ цонхонд / хэвлэх</a><span class="sp"></span><button class="btn ghost" data-share-pt="${id}">🤝 Багш нарт хуваалцах</button></div><iframe class="planf" src="${l.planHtml}" sandbox="allow-same-origin" title="Ээлжит төлөвлөгөө"></iframe>`;
  if (tab === 'mat') body = `<div class="card"><h3>Энэ хичээлийн ажлын хуудас</h3>${l.ws.map(f => fileRow(f)).join('') || '<div class="empty">Тусдаа ажлын хуудас байхгүй.</div>'}</div><div class="card"><h3>Нэгжийн материал</h3>${u.res.filter(r => r.type !== 'plan').map(f => fileRow(f)).join('')}</div>`;
  if (tab === 'el') { const url = elUrl(id); body = `<div class="card"><h3>💻 ${esc(u.el.name)} — ${l.site ? `${l.site}-р хичээл` : 'нүүр хуудас'}</h3><div class="copyline" style="margin:10px 0"><input readonly value="${esc(url)}"><button class="btn" data-copy="${esc(url)}">Хуулах</button><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">↗ Нээх</a><button class="btn pri" data-share-l="${id}">QR · Хуваалцах</button><button class="btn ghost" data-editlink="${id}">✏️</button></div><p class="sm mut">Холбоос нь сайтын «${l.site || '–'}-р хичээл» рүү шууд оруулна (#/l/${l.site || ''}). Сайтын хичээлийн дугаар зөрвөл ✏️ дарж засна.</p><div class="qr" id="elqr"></div></div>${elCard(u, false)}`; }
  if (tab === 'yavts') body = `<div class="card"><h3>📈 Ангийн явц</h3><p class="mut sm">Хичээлийг аль ангид орсноо тэмдэглэнэ. Огноо автоматаар бичигдэнэ.</p><div class="cls">${classes().map(c => { const d = (prog()[id] || {})[c]; return `<label class="${d ? 'on' : ''}"><input type="checkbox" data-prog="${esc(c)}" ${d ? 'checked' : ''}><span><b>${esc(c)}</b><br><span class="xs mut">${d ? esc(d) : 'ороогүй'}</span></span></label>`; }).join('')}</div></div>${notesPanel(id)}`;
  if (tab === 'notes') body = notesPanel(id);
  if (tab === 'share') body = shareHub(id);
  return `<div class="crumb"><a href="#/">Нүүр</a> › <a href="#/negj/${u.id}">Нэгж ${u.n}. ${esc(u.title)}</a> › ${l.n}-р хичээл</div>
  <div class="row"><span class="num" style="--uc:${u.color};width:44px;height:44px;font-size:22px">${l.n}</span><div><h1 style="margin:0">${esc(l.title)}</h1><div class="mut sm">${l.weeks.map(w => w + '-р 7 хоног').join(', ')} · Нэгж ${u.n}</div></div></div>
  <div class="tabs">${tabs.map(([k, t]) => `<a href="#/l/${id}/${k}" class="${k === tab ? 'on' : ''}">${t}</a>`).join('')}</div>${body}
  <div class="row" style="margin-top:22px">${prev ? `<a class="btn ghost" href="#/l/${prev.id}">‹ ${esc(prev.title)}</a>` : ''}<span class="sp"></span>${next ? `<a class="btn ghost" href="#/l/${next.id}">${esc(next.title)} ›</a>` : ''}</div>`;
}
function planBtns(l) {
  const d = driveOf(l.planSrc, l.planDir);
  if (d) return `<a class="btn" href="${dView(d.id)}" target="_blank" rel="noopener">👁 Drive-д үзэх</a><a class="btn" href="${dDown(d.id)}" target="_blank" rel="noopener">⬇ Word татах (Drive)</a>`;
  if (!LOCAL_FILES && l.planRar) return DRIVE_FOLDER_URL ? `<a class="btn" href="${DRIVE_FOLDER_URL}" target="_blank" rel="noopener">📁 Drive хавтас</a>` : '';
  return `<a class="btn pri" href="${l.plan}" download="${esc(l.planSrc || 'tolovlogoo.docx')}">⬇ Word татах</a>`;
}
function shareHub(id) {
  const items = [
    ['🎒', 'Сурагчдад: цахим хичээл', 'Цахим хичээлийн сайт руу шууд орох холбоос.', elUrl(id), 'students', 'el'],
    ['🧾', 'Сурагчдад: хичээлийн хуудас', 'Цахим хичээл + ажлын хуудсыг нэг дор (нэвтрэх шаардлагагүй).', base() + '#/p/' + id, 'students', 'p'],
    ['🤝', 'Хамтрагч багш нарт', 'Төлөвлөгөө, ажлын хуудас, цахим хичээл (таны тэмдэглэл харагдахгүй).', base() + '#/pt/' + id, 'teachers', 'pt'],
    ['💬', 'Санал авах маягт', 'Бусад багш, сурагч, эцэг эх санал үлдээнэ. Таны «Тэмдэглэл, санал» хэсэгт ирнэ.', base() + '#/sanal/' + id, 'teachers', 's'],
  ];
  return `<div class="grid g2">${items.map(([i, t, d, url, who]) => `<div class="card"><h3>${i} ${t}</h3><p class="sm mut">${d}</p><div class="copyline"><input readonly value="${esc(url)}"><button class="btn" data-copy="${esc(url)}">Хуулах</button></div><div class="row" style="margin-top:8px"><button class="btn pri sm" data-share-url="${esc(url)}" data-t="${esc(scopeName(id) + ' — ' + t)}" data-who="${who}">QR · Хуваалцах</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">↗ Урьдчилан харах</a></div></div>`).join('')}</div>
  ${API ? '' : '<div class="warnbox" style="margin-top:14px">«Санал авах маягт» ажиллахын тулд Google Apps Script сервер холбоно уу (Тохиргоо, ЗААВАР.txt).</div>'}`;
}
function pgWorksheets(arg) {
  const f = arg || '';
  const list = [];
  DATA.units.forEach(u => {
    u.res.filter(r => ['ws', 'tier'].includes(r.type)).forEach(r => list.push({ u, f: r, sub: 'Нэгж ' + u.n + ' · ' + (r.type === 'tier' ? '3 түвшинтэй даалгавар' : 'нэгжийн') }));
    u.lessons.forEach(id => L[id].ws.forEach(r => list.push({ u, f: r, sub: 'Нэгж ' + u.n + ' · ' + L[id].n + '. ' + L[id].title })));
  });
  const sel = list.filter(x => !f || x.u.id === f || x.f.kind === f);
  return `<div class="crumb"><a href="#/">Нүүр</a> › Ажлын хуудас</div><h1>📄 Ажлын хуудас</h1><p class="mut">Ээлжит хичээл бүрийн ажлын хуудас (PDF + Word) ба нэгжийн 3 түвшинтэй даалгаврууд. 🔗 товчоор холбоосыг сурагч, багш нартай хуваалцана.</p>
  <div class="chips">${[['', 'Бүгд'], ...DATA.units.map(u => [u.id, 'Нэгж ' + u.n]), ['pdf', 'PDF'], ['docx', 'Word']].map(([k, t]) => `<a class="chip ${k === f ? 'on' : ''}" href="#/ajlyn/${k}" style="text-decoration:none">${t}</a>`).join('')}</div>
  <div class="card">${sel.map(x => fileRow(x.f, { sub: x.sub })).join('') || '<div class="empty">Олдсонгүй</div>'}</div>`;
}
function pgElessons() {
  return `<div class="crumb"><a href="#/">Нүүр</a> › Цахим хичээл</div><h1>💻 Цахим хичээл</h1><p class="mut">Нэгж бүрийн интерактив цахим хичээлийн сайт. Холбоосыг хуулах, QR код үүсгэх, Google Classroom / Facebook / Telegram / и-мэйлээр хуваалцах боломжтой. Ээлжит хичээл бүрт шууд орох холбоос бий.</p>
  <div class="okbox" style="margin-bottom:16px">Сайтын хаяг өөрчлөгдвөл ✏️ дарж шинэ холбоосоо бичнэ – бүх хуудас автоматаар шинэчлэгдэнэ.</div>
  <div class="grid g2">${DATA.units.map(u => elCard(u, false)).join('')}</div>
  <h2 style="margin-top:24px">Ээлжит хичээл бүрийн шууд холбоос</h2><div class="grid g2">${DATA.units.map(u => `<div class="card"><h4>Нэгж ${u.n}. ${esc(u.title)}</h4>${elCard(u, true).replace(/^.*?<details open>/s, '<details open>').replace(/<\/div>$/, '')}</div>`).join('')}</div>`;
}
function pgNotes(arg) {
  const f = arg || '';
  const all = Object.values(ST.notes).filter(n => !n.del && (!f || f === n.type || (f.startsWith('u') && (n.scope === f || (L[n.scope] && L[n.scope].unit === f))))).sort((a, b) => b.at - a.at);
  const sg = Object.values(ST.sugg).filter(s => s.status !== 'del').sort((a, b) => b.at - a.at);
  return `<div class="crumb"><a href="#/">Нүүр</a> › Тэмдэглэл, санал</div><div class="row"><h1 style="margin:0">📝 Тэмдэглэл, санал</h1><span class="sp"></span><button class="btn" id="csv">⬇ CSV (Excel)</button><button class="btn" onclick="print()">🖨 Хэвлэх</button></div>
  <p class="mut">Бүх нэгж, ээлжит хичээлд бичсэн нэмэлт мэдээлэл, засан сайжруулах санал. Шинэ тэмдэглэлийг тухайн хичээлийн хуудсанд нэмнэ.</p>
  <div class="chips">${[['', 'Бүгд'], ...Object.entries(NT).map(([k, v]) => [k, v[0] + ' ' + v[1]]), ...DATA.units.map(u => [u.id, 'Нэгж ' + u.n])].map(([k, t]) => `<a class="chip ${k === f ? 'on' : ''}" href="#/temdeglel/${k}" style="text-decoration:none">${t}</a>`).join('')}</div>
  <div class="grid g2"><div class="card"><h3>Миний тэмдэглэл (${all.length})</h3>${all.map(n => noteHtml(n, true)).join('') || '<div class="empty">Тэмдэглэл алга.</div>'}</div>
  <div class="card"><h3>💬 Бусдаас ирсэн санал (${sg.length})</h3>${API ? '' : '<div class="warnbox" style="margin-bottom:10px">Санал хүлээн авахын тулд сервер холбоно уу.</div>'}${sg.map(s => suggHtml(s, true)).join('') || '<div class="empty">Одоогоор санал ирээгүй. «Хамтран ажиллах» хэсгээс санал авах холбоосоо хуваалцаарай.</div>'}</div></div>`;
}
function pgCollab() {
  const opts = DATA.units.map(u => `<optgroup label="Нэгж ${u.n}. ${esc(u.title)}"><option value="${u.id}">— Нэгж бүхэлдээ</option>${u.lessons.map(id => `<option value="${id}">${L[id].n}. ${esc(L[id].title)}</option>`).join('')}</optgroup>`).join('');
  return `<div class="crumb"><a href="#/">Нүүр</a> › Хамтран ажиллах</div><h1>🤝 Хамтран ажиллах</h1>
  <p class="mut">Сурагчид, бусад багш нартай материал хуваалцах, санал авах. Хичээлээ сонгоод доорх холбоосуудыг хуваалцана.</p>
  <div class="card"><label class="f">Хичээл сонгох</label><select id="colsel">${opts}</select></div><div id="colhub" style="margin-top:16px"></div>
  <div class="grid g2" style="margin-top:16px"><div class="card"><h3>🌐 Ерөнхий холбоосууд</h3>
   <div class="file"><span class="ic url">URL</span><div><div class="nm">Ерөнхий санал хүсэлтийн маягт</div><div class="xs mut">Хичээл сонгохгүйгээр санал үлдээнэ</div></div><div class="acts"><button class="btn sm" data-share-url="${esc(base() + '#/sanal/all')}" data-t="Санал хүсэлт — ${esc(TITLE)}" data-who="teachers">🔗</button></div></div>
   <div class="file"><span class="ic url">URL</span><div><div class="nm">Сурагчийн хуудас: бүх цахим хичээл</div><div class="xs mut">6 нэгжийн цахим хичээл нэг дор</div></div><div class="acts"><button class="btn sm" data-share-url="${esc(base() + '#/p/all')}" data-t="МТ 7-р анги — цахим хичээлүүд" data-who="students">🔗</button></div></div>
   <div class="file"><span class="ic url">URL</span><div><div class="nm">Портал (багшийн нэвтрэх хуудас)</div><div class="xs mut">Зөвхөн кодтой хүн нэвтэрнэ</div></div><div class="acts"><button class="btn sm" data-copy="${esc(base())}">Хуулах</button></div></div></div>
   <div class="card"><h3>💡 Санаа</h3><ul class="sm" style="padding-left:1.2em;margin:0">
    <li>Хичээлийн QR кодыг хэвлээд лабораторийн самбарт наавал сурагчид утсаараа шууд орно.</li>
    <li>Google Classroom товч нь холбоосыг ангийн «Stream»-д шууд нийтэлнэ.</li>
    <li>Хамтрагч багшид «Хамтрагч багш нарт» холбоос + «Санал авах маягт»-ыг хамт илгээвэл саналыг нь энд хүлээн авна.</li>
    <li>Ирсэн саналыг «➕ Тэмдэглэлд» товчоор өөрийн засан сайжруулах саналд хувиргана.</li></ul></div></div>`;
}
function pgSettings() {
  return `<div class="crumb"><a href="#/">Нүүр</a> › Тохиргоо</div><h1>⚙️ Тохиргоо</h1>
  <div class="grid g2"><div class="card"><h3>Ангиуд</h3><p class="sm mut">Таслалаар тусгаарлана. Жишээ: 7а, 7б, 7в, 7г</p><input id="clsIn" value="${esc(classes().join(', '))}"><div class="row" style="margin-top:8px"><button class="btn pri" id="clsSave">Хадгалах</button></div>
   <h3 style="margin-top:20px">Одоогийн 7 хоног</h3><p class="sm mut">Автоматаар 9-р сарын 1-ээс тооцно. Гараар тохируулж болно (0 = автомат).</p><div class="row"><input id="wkIn" type="number" min="0" max="40" value="${kv('week', 0)}" style="max-width:120px"><button class="btn" id="wkSave">Хадгалах</button></div></div>
  <div class="card"><h3>Google Sheet сервер</h3><p class="sm"><span class="sync ${syncState}"></span>${syncLabel()}</p><p class="sm mut">Тэмдэглэл, явц, санал Google Sheet-д хадгалагдаж бүх төхөөрөмжөөс харагдана. Холбоосыг <b>config.js</b>-д бичих нь зөв; энд бичвэл зөвхөн энэ хөтөчид үйлчилнэ.</p>
   <input id="apiIn" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(API)}"><div class="row" style="margin-top:8px"><button class="btn pri" id="apiSave">Хадгалах</button><button class="btn" id="apiTest">Шалгах</button><button class="btn" id="apiSync">⟳ Одоо синк</button></div></div>
  <div class="card"><h3>Нөөц хуулбар</h3><p class="sm mut">Бүх тэмдэглэл, явц, холбоосын тохиргоог JSON файлаар хадгалах / сэргээх.</p><div class="row"><button class="btn" id="bkOut">⬇ Нөөц татах</button><label class="btn">⬆ Нөөц сэргээх<input type="file" id="bkIn" accept=".json" hidden></label></div></div>
  <div class="card"><h3>Аюулгүй байдал</h3><p class="sm">Нэвтрэх код нь хөтөч дотор шалгагддаг тул жинхэнэ хамгаалалт биш: файлуудын холбоосыг мэдсэн хүн шууд татаж чадна. Тэмдэглэл, саналыг Google Sheet-д хадгалах үед сервер кодыг дахин шалгадаг.</p><button class="btn danger" id="logout2">⎋ Гарах</button></div></div>`;
}
function pgSearch(q) {
  q = decodeURIComponent(q || '').trim().toLowerCase();
  if (!q) return `<h1>Хайлт</h1><div class="empty">Хайх үгээ бичнэ үү.</div>`;
  const has = s => String(s || '').toLowerCase().includes(q);
  const ls = LESSONS.filter(l => has(l.title) || l.prog.some(k => { const p = DATA.program[k]; return has(p.topic) || has(p.goal) || has(p.act); }));
  const us = DATA.units.filter(u => has(u.title) || has(u.meta.goal) || has(u.meta.keys));
  const ns = Object.values(ST.notes).filter(n => !n.del && (has(n.text) || has(n.link)));
  return `<h1>Хайлт: «${esc(q)}»</h1><div class="card"><h3>Нэгж (${us.length})</h3>${us.map(u => `<a class="lrow" href="#/negj/${u.id}"><span class="num" style="--uc:${u.color}">${u.n}</span><span class="t">${esc(u.title)}</span></a>`).join('') || '<p class="mut">–</p>'}</div>
  <div class="card"><h3>Ээлжит хичээл (${ls.length})</h3>${ls.map(lessonRow).join('') || '<p class="mut">–</p>'}</div><div class="card"><h3>Тэмдэглэл (${ns.length})</h3>${ns.map(n => noteHtml(n, true)).join('') || '<p class="mut">–</p>'}</div>`;
}
function allFiles() {
  const out = [];
  DATA.general.forEach(f => out.push(f));
  DATA.units.forEach(u => { u.res.forEach(f => out.push(f)); u.lessons.forEach(id => { const l = L[id]; out.push({ src: l.planSrc, dir: l.planDir, label: 'Ээлжит: ' + l.title }); l.ws.forEach(f => out.push(f)); }); });
  return out.filter(f => f.src && !/^(Ajlyn_khuudas|Byatskhan|hadmal|Zurag_bolovsruulakh)/.test(f.src));
}
function pgDrive() {
  const d = driveList(), fs = allFiles(), miss = fs.filter(f => !driveOf(f.src, f.dir));
  return `<div class="crumb"><a href="#/">Нүүр</a> › Google Drive</div><div class="row"><h1 style="margin:0">📁 Google Drive хавтас</h1><span class="sp"></span>${DRIVE_FOLDER_URL ? `<a class="btn pri" href="${DRIVE_FOLDER_URL}" target="_blank" rel="noopener">↗ Drive-д нээх</a><button class="btn" data-share-url="${DRIVE_FOLDER_URL}" data-t="МТ 7-р анги – материалын хавтас" data-who="teachers">🔗 Хуваалцах</button>` : ''}</div>
  <p class="mut">Порталын бүх файл (хөтөлбөр, төлөвлөгөө, ажлын хуудас, сурах бичиг) энэ хавтаснаас үзэх, татах боломжтой. Файл бүрийг нэрээр нь автоматаар тааруулна.</p>
  <div class="card"><div class="row"><h3 style="margin:0">🔄 Файлын холбоос</h3><span class="sp"></span>${API ? '<button class="btn pri" id="dscan">Drive-аас шинэчлэх</button>' : ''}</div>
  ${d ? `<p class="sm">${d.files.length} файл уншсан (${fmtDate(d.at)}). Порталын ${fs.length} эх файлаас <b>${fs.length - miss.length}</b> нь Drive-тай таарсан.</p>${miss.length ? `<details><summary class="sm" style="cursor:pointer">Тааруулж чадаагүй ${miss.length} файл (Drive-д ижил нэртэй файл оруулна уу)</summary><ul class="sm">${miss.map(f => `<li>${esc(f.dir ? f.dir + ' / ' : '')}${esc(f.src)}</li>`).join('')}</ul></details>` : '<div class="okbox">Бүх файл Drive-аас нээгдэнэ ✓</div>'}`
    : `<div class="warnbox">${API ? 'Drive хавтсыг хараахан уншаагүй байна. «Drive-аас шинэчлэх» дарна уу (Code.gs-ийг шинэ хувилбараар байршуулсан байх ёстой).' : 'Файл бүрийг Drive-аас нээхийн тулд Google Apps Script сервер холбоно уу (ЗААВАР.txt, 1-р алхам). Түүнээс өмнө доорх хавтаснаас шууд нээж болно.'}</div>`}
  <p class="xs mut" style="margin-top:10px">Сурагч, бусад багш нээж чадахын тулд Drive хавтасны Share → General access → «Anyone with the link · Viewer» болгосон байх шаардлагатай.</p></div>
  ${DRIVE_FOLDER ? `<div class="card"><iframe src="https://drive.google.com/embeddedfolderview?id=${DRIVE_FOLDER}#list" style="width:100%;height:70vh;border:0;border-radius:12px;background:#fff" title="Google Drive хавтас"></iframe></div>` : ''}`;
}
const notFound = () => `<div class="empty">Хуудас олдсонгүй. <a href="#/">Нүүр</a></div>`;

/* ---------- public pages (no login) ---------- */
function pubWrap(inner) { return `<div class="pub"><div class="hd"><img src="img/logo-192.png" alt="МТК-2"><div><b style="font-family:var(--fh);font-size:20px">${TITLE}</b><div class="sm mut">Мэдээллийн технологи · 7-р анги</div></div></div>${inner}<p class="xs mut" style="margin-top:30px;text-align:center">8 дугаар сургууль · Мэдээлэл технологийн кабинет МТК-2</p></div>`; }
function pgPublic(id, teacher) {
  if (id === 'all') return pubWrap(`<h1>💻 Цахим хичээлүүд</h1>${DATA.units.map(u => `<a class="bigbtn" style="margin:10px 0" href="${esc(elBase(u))}" target="_blank" rel="noopener"><span class="num" style="--uc:#fff">${u.n}</span>${esc(u.title)} ↗</a>`).join('')}`);
  const l = L[id], u = unitOf(id); if (!u) return pubWrap(notFound());
  const files = l ? l.ws : u.res.filter(r => ['ws', 'tier', 'video'].includes(r.type));
  const tfiles = teacher ? (l ? [{ path: l.plan, kind: 'docx', label: 'Ээлжит хичээлийн төлөвлөгөө (Word)', size: 0, src: l.planSrc, dir: l.planDir, rar: l.planRar }] : []).concat(u.res.filter(r => r.type === 'plan' || r.type === 'tier' || r.type === 'img')) : [];
  const P = l ? l.prog.map(k => DATA.program[k]) : [];
  return pubWrap(`<div class="sm mut">Нэгж ${u.n}. ${esc(u.title)}</div><h1>${l ? l.n + '. ' + esc(l.title) : esc(u.title)}</h1>
  ${P[0] && P[0].goal ? `<div class="card"><b>🎯 Суралцахуйн зорилт</b><p style="white-space:pre-line;margin-bottom:0">${esc(P[0].goal)}</p>${P[0].res ? `<p class="sm mut" style="margin:6px 0 0">Сурах бичиг: ${esc(P[0].res)}</p>` : ''}</div>` : (!l ? `<div class="card"><b>🎯 Зорилго</b><p>${esc(u.meta.goal)}</p></div>` : '')}
  <a class="bigbtn" style="margin:16px 0" href="${esc(elUrl(id))}" target="_blank" rel="noopener">💻 Цахим хичээл рүү орох ↗</a>
  ${files.length ? `<div class="card"><h3>📄 Ажлын хуудас</h3>${files.map(f => fileRow(f, { share: false })).join('')}</div>` : ''}
  ${teacher ? `<div class="card"><h3>📋 Багшид: төлөвлөгөө, материал</h3>${l && !l.planEmpty ? `<p><a class="btn" href="${l.planHtml}" target="_blank">👁 Ээлжит төлөвлөгөө харах</a></p>` : `<p><a class="btn" href="${u.planHtml}" target="_blank">👁 Нэгж төлөвлөгөө харах</a></p>`}${tfiles.map(f => fileRow(f, { share: false })).join('')}</div>
  <a class="btn pri" href="#/sanal/${id}" style="margin-top:14px">💬 Санал, зөвлөмж үлдээх</a>` : ''}`);
}
function pgSanal(id) {
  const nm = id === 'all' ? 'Ерөнхий санал' : scopeName(id);
  if (id !== 'all' && !unitOf(id)) return pubWrap(notFound());
  return pubWrap(`<h1>💬 Санал, зөвлөмж</h1><p class="mut">${esc(nm)}</p><div class="card"><form id="sform"><label class="f">Таны нэр</label><input name="name" maxlength="60" required placeholder="Жишээ: Б.Сарангэрэл">
  <label class="f">Та хэн бэ?</label><select name="role"><option>Багш</option><option>Сурагч</option><option>Эцэг эх</option><option>Удирдлага</option><option>Бусад</option></select>
  <label class="f">Санал, зөвлөмж</label><textarea name="text" maxlength="2000" required rows="6" placeholder="Хичээлийг сайжруулах санаа, нэмэлт материал, ажиглалт…"></textarea>
  <div class="row" style="margin-top:12px"><button class="btn pri" type="submit">Илгээх</button><span id="smsg" class="sm"></span></div></form></div>
  ${!API ? '<div class="warnbox" style="margin-top:12px">Энэ маягт одоогоор сервертэй холбогдоогүй тул санал илгээгдэхгүй. Багшдаа шууд хэлнэ үү.</div>' : ''}`);
}

/* ---------- login ---------- */
function pgLogin() {
  return `<div class="login"><div class="card"><img src="img/logo.png" alt="МТК-2 лого"><h1 style="font-size:24px">${TITLE}</h1><p class="mut">Багшийн портал · нэвтрэхийн тулд кодоо оруулна уу</p>
  <form id="lform"><input id="code" autocomplete="current-password" type="password" placeholder="••••••••" autofocus><label class="sm mut row" style="justify-content:center;margin:10px 0"><input type="checkbox" id="rem" style="width:auto" checked> Энэ төхөөрөмжид 30 хоног сана</label><button class="btn pri" style="width:100%;padding:12px">Нэвтрэх</button><p id="lerr" class="sm" style="color:var(--bad);min-height:1.4em;margin:8px 0 0"></p></form>
  <p class="xs mut" style="margin:0">Сурагч уу? Багшаас авсан холбоосоороо цахим хичээлдээ орно.</p></div></div>`;
}

/* ---------- router ---------- */
function render() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const [p, a, b] = parts;
  const root = $('#root');
  if (p === 'p' || p === 'pt') { root.innerHTML = pgPublic(a, p === 'pt'); document.title = TITLE; loadDrivePublic(); return; }
  if (p === 'sanal') { root.innerHTML = pgSanal(a || 'all'); bindSanal(a || 'all'); return; }
  if (!authCode()) { root.innerHTML = pgLogin(); bindLogin(); return; }
  let inner, act = p || '';
  switch (p || '') {
    case '': inner = pgHome(); break;
    case 'hotolbor': inner = pgProgram(decodeURIComponent(a || '')); break;
    case 'negj': inner = a ? pgUnit(a, b) : pgUnits(); break;
    case 'l': inner = pgLesson(a, b); act = 'negj'; break;
    case 'ajlyn': inner = pgWorksheets(a); break;
    case 'tsakhim': inner = pgElessons(); break;
    case 'drive': inner = pgDrive(); break;
    case 'temdeglel': inner = pgNotes(a); break;
    case 'hamtran': inner = pgCollab(); break;
    case 'tohirgoo': inner = pgSettings(); break;
    case 'haih': inner = pgSearch(a); break;
    default: inner = notFound();
  }
  root.innerHTML = layout(act, inner);
  document.title = (p ? ($('h1', root) || {}).textContent + ' · ' : '') + TITLE;
  bindApp(p, a, b);
}
window.addEventListener('hashchange', () => { closeModal(); render(); window.scrollTo(0, 0); });

function bindLogin() {
  $('#lform').onsubmit = e => {
    e.preventDefault();
    if (login($('#code').value, $('#rem').checked)) { render(); pull(true); }
    else { $('#lerr').textContent = 'Код буруу байна.'; $('#lform').parentNode.classList.remove('shake'); void $('#lform').offsetWidth; $('#lform').parentNode.classList.add('shake'); }
  };
}
function bindSanal(id) {
  const f = $('#sform'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    if (!API) { $('#smsg').textContent = 'Сервер холбогдоогүй байна.'; return; }
    $('#smsg').textContent = 'Илгээж байна…';
    try { await api(Object.assign({ action: 'suggest', scope: id }, d, label(id))); f.reset(); $('#smsg').innerHTML = '<span style="color:var(--ok)">✓ Баярлалаа! Санал тань багшид хүрлээ.</span>'; }
    catch (err) { $('#smsg').innerHTML = '<span style="color:var(--bad)">Илгээж чадсангүй. Дараа дахин оролдоно уу.</span>'; }
  };
}
function bindApp(p, a, b) {
  const side = $('#side');
  $('#hamb') && ($('#hamb').onclick = () => side.classList.toggle('open'));
  $('#logout').onclick = logout; $('#logout2') && ($('#logout2').onclick = logout);
  $('#srch').onsubmit = e => { e.preventDefault(); location.hash = '#/haih/' + encodeURIComponent(e.target.q.value.trim()); };
  // lesson e-lesson QR inline
  if ($('#elqr') && p === 'l') $('#elqr').appendChild(qrCanvas(elUrl(a), 6));
  if ($('#dscan')) $('#dscan').onclick = async () => {
    $('#dscan').textContent = 'Уншиж байна…'; $('#dscan').disabled = true;
    try { const j = await api({ action: 'drivescan', code: authCode() }); ST.kv.drive = { v: j.drive, upd: Date.now() }; saveLocal(); toast(j.drive.files.length + ' файл уншлаа ✓'); }
    catch (e) { toast(e.message === 'folder' ? 'Drive хавтас олдсонгүй – Code.gs-ийн DRIVE_FOLDER_ID-г шалгана уу' : 'Уншиж чадсангүй: ' + e.message); }
    render();
  };
  // program filter
  const pf = $('#pfilter'); if (pf) pf.oninput = () => { const q = pf.value.toLowerCase(); $$('#ptbl tbody tr').forEach(tr => { tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none'; }); };
  // collab hub
  const cs = $('#colsel'); if (cs) { const f = () => { $('#colhub').innerHTML = shareHub(cs.value); }; cs.onchange = f; const l = lessonByWeek(curWeek()); if (l) cs.value = l.id; f(); }
  // settings
  if (p === 'tohirgoo') {
    $('#clsSave').onclick = () => { const v = $('#clsIn').value.split(/[,;]+/).map(s => s.trim()).filter(Boolean).slice(0, 20); setKV('classes', v); toast('Ангиуд хадгалагдлаа'); render(); };
    $('#wkSave').onclick = () => { setKV('week', Math.max(0, Math.min(40, +$('#wkIn').value || 0))); toast('Хадгалагдлаа'); };
    $('#apiSave').onclick = () => { const v = $('#apiIn').value.trim(); if (v && !/^https:\/\/script\.google\.com\//.test(v)) return toast('script.google.com холбоос оруулна уу'); v ? localStorage.setItem('mtk2p.api', v) : localStorage.removeItem('mtk2p.api'); location.reload(); };
    $('#apiTest').onclick = async () => { try { await api({ action: 'pull', code: authCode() }); toast('✓ Сервер ажиллаж байна'); paintSync('ok'); } catch (e) { toast(e.message === 'code' ? 'Код серверийн TEACHER_CODE-той таарахгүй байна' : 'Холбогдож чадсангүй'); paintSync('fail'); } };
    $('#apiSync').onclick = () => { pull(true); push(); };
    $('#bkOut').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, at: Date.now(), notes: ST.notes, kv: ST.kv }, null, 1)], { type: 'application/json' })); a.download = 'mtk2-portal-noots-' + today() + '.json'; a.click(); };
    $('#bkIn').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); Object.values(j.notes || {}).forEach(n => { const l = ST.notes[n.id]; if (!l || n.upd > l.upd) { ST.notes[n.id] = n; ST.dirty.n[n.id] = 1; } }); Object.entries(j.kv || {}).forEach(([k, x]) => { const l = ST.kv[k]; if (!l || x.upd > l.upd) { ST.kv[k] = x; ST.dirty.k[k] = 1; } }); saveLocal(); push(); toast('Нөөц сэргээгдлээ'); render(); } catch (err) { toast('Файл уншиж чадсангүй'); } };
  }
  if (p === 'temdeglel' && $('#csv')) $('#csv').onclick = () => {
    const rows = [['Нэгж', 'Хичээл', 'Төрөл', 'Агуулга', 'Холбоос', 'Огноо']].concat(Object.values(ST.notes).filter(n => !n.del).map(n => { const x = label(n.scope); return [x.unitT, x.lessonT, (NT[n.type] || NT.info)[1], n.text, n.link || '', fmtDate(n.at)]; }))
      .concat(Object.values(ST.sugg).filter(s => s.status !== 'del').map(s => { const x = label(s.scope); return [x.unitT, x.lessonT, 'Санал: ' + (s.name || '') + ' (' + (s.role || '') + ')', s.text, '', fmtDate(s.at)]; }));
    const csv = '﻿' + rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'temdeglel-' + today() + '.csv'; a.click();
  };
  // note form
  $$('.nform').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const text = f.text.value.trim(); if (!text) return toast('Агуулга бичнэ үү');
    let link = f.link.value.trim(); if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    const eid = f.dataset.edit;
    const n = eid ? Object.assign(ST.notes[eid], { type: f.type.value, text, link }) : { id: uid(), scope: f.dataset.scope, type: f.type.value, text, link, at: Date.now() };
    putNote(n); toast('Хадгалагдлаа ✓'); render();
  });
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-close],[data-copy],[data-share-l],[data-share-pt],[data-share-url],[data-share-file],[data-view],[data-share-sanal],[data-editlink],[data-wk],[data-del],[data-edit],[data-pin],[data-prog],[data-go],[data-sdone],[data-sdel],[data-s2n]');
  if (e.target === $('#modal')) return closeModal();
  if (!t) return;
  const d = t.dataset;
  if (d.close !== undefined) return closeModal();
  if (d.copy) return copy(d.copy);
  if (d.view) return viewer({ url: d.view, html: d.html, kind: d.kind, name: d.name, t: d.t });
  if (d.go) { location.hash = d.go; return; }
  if (d.shareL) { const u = unitOf(d.shareL); return share({ title: (L[d.shareL] ? L[d.shareL].title : u.el.name) + ' — цахим хичээл', url: elUrl(d.shareL), who: 'students' }); }
  if (d.sharePt) return share({ title: scopeName(d.sharePt), url: base() + '#/pt/' + d.sharePt, who: 'teachers' });
  if (d.shareSanal) return share({ title: 'Санал хүсэлт: ' + scopeName(d.shareSanal), url: base() + '#/sanal/' + d.shareSanal, who: 'teachers', text: `Сайн байна уу! «${scopeName(d.shareSanal)}» хичээлийг сайжруулахад таны санал хэрэгтэй байна. Энд үлдээгээрэй:\n${base()}#/sanal/${d.shareSanal}\n\nБаярлалаа! — ${TEACHER}` });
  if (d.shareUrl) return share({ title: d.t, url: d.shareUrl, who: d.who });
  if (d.shareFile) return share({ title: d.t, url: absUrl(d.shareFile), who: 'students' });
  if (d.editlink) {
    const k = d.editlink, links = Object.assign({}, kv('links', {}));
    const cur = U[k] || L[k] ? elUrl(k) : (links[k] || (DATA.units.find(u => u.el.key === k) || {}).el.url);
    const v = prompt('Шинэ холбоос (хоосон үлдээвэл анхны холбоос сэргээгдэнэ):', cur);
    if (v === null) return;
    if (v.trim() && !/^https?:\/\//i.test(v.trim())) return toast('https://… хэлбэрээр бичнэ үү');
    if (v.trim()) links[k] = v.trim(); else delete links[k];
    setKV('links', links); toast('Холбоос хадгалагдлаа'); return render();
  }
  if (d.wk) { const n = +d.wk; setKV('week', n === 0 ? 0 : Math.max(1, Math.min(40, curWeek() + n))); return render(); }
  if (d.del) { if (!confirm('Энэ тэмдэглэлийг устгах уу?')) return; const n = ST.notes[d.del]; n.del = 1; putNote(n); return render(); }
  if (d.pin) { const n = ST.notes[d.pin]; n.pin = n.pin ? 0 : 1; putNote(n); return render(); }
  if (d.edit) {
    const n = ST.notes[d.edit], f = $('.nform'); if (!f) return;
    f.dataset.edit = n.id; f.type.value = n.type; f.link.value = n.link || ''; f.text.value = n.text; f.querySelector('[type=submit]').textContent = '✓ Засвар хадгалах'; f.text.focus(); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
  }
  if (d.prog) {
    const id = location.hash.split('/')[2], all = Object.assign({}, prog()), x = Object.assign({}, all[id] || {});
    if (t.checked) x[d.prog] = today(); else delete x[d.prog];
    all[id] = x; setKV('prog', all); return render();
  }
  if (d.sdone) return suggSet(d.sdone, 'done');
  if (d.sdel) { if (confirm('Энэ саналыг устгах уу?')) suggSet(d.sdel, 'del'); return; }
  if (d.s2n) { const s = ST.sugg[d.s2n]; putNote({ id: uid(), scope: s.scope, type: 'improve', text: `${s.text}\n— ${s.name || ''} (${s.role || ''})`, link: '', at: Date.now() }); suggSet(s.id, 'done'); toast('Тэмдэглэлд нэмэгдлээ'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
render();
if (authCode()) { pull(true); push(); }
