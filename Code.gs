/**
 * 7-р анги МТК-2 Б.Хэрлэнтуул – багшийн порталын сервер (Google Apps Script)
 * Тэмдэглэл, засан сайжруулах санал, ангийн явц, холбоосын тохиргоо, бусдаас ирсэн саналыг Google Sheet-д хадгална.
 * 1) TEACHER_CODE нь порталын нэвтрэх кодтой ижил байна (Т/т, Латин/Кирилл ялгахгүй).
 * 2) Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * 3) Гарсан холбоосыг (…/exec) site/config.js доторх MTK_API-д хуулна.
 * Drive: порталын «Google Drive → Drive-аас шинэчлэх» товч DRIVE_FOLDER_ID хавтсыг уншиж файл бүрийн ID-г хадгална
 * (зөвхөн нэр, ID унших; файлыг өөрчлөхгүй, хуваалцах тохиргоонд хүрэхгүй).
 */
const TEACHER_CODE = 'TUUL1213';
// Материалын Google Drive хавтас (холбоосын /folders/ ардах ID)
const DRIVE_FOLDER_ID = '13YGODjmLadrgRTLIOnOU2cya1lFxEBgv';

const SH_NOTES = 'Тэмдэглэл', SH_SUGG = 'Санал', SH_KV = 'Тохиргоо';
const NT = { info: 'Нэмэлт мэдээлэл', improve: 'Засан сайжруулах санал', res: 'Нэмэлт хэрэглэгдэхүүн / холбоос', reflect: 'Хичээлийн дараах эргэцүүлэл', warn: 'Анхаарах зүйл' };

function doGet() { return out({ ok: true, msg: 'МТК-2 багшийн портал сервер ажиллаж байна' }); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out({ error: 'bad json' }); }
  const a = d && d.action;
  try {
    if (a === 'suggest') return out(suggest(d));
    if (a === 'drivemap') return out({ ok: true, drive: driveMap() });
    if (!codeOk(d.code)) return out({ error: 'code' });
    if (a === 'pull') return out(pull());
    if (a === 'push') return out(pushAll(d.notes || [], d.kv || []));
    if (a === 'drivescan') return out(driveScan());
    if (a === 'sugg') return out(suggSet(String(d.id || ''), String(d.status || '')));
    return out({ error: 'unknown action' });
  } catch (err) { return out({ error: 'server', msg: String(err) }); }
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function norm(s) {
  const m = { 'Т': 'T', 'У': 'U', 'Ү': 'U', 'Л': 'L', 'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Х': 'X' };
  return String(s || '').toUpperCase().replace(/\s+/g, '').replace(/[ТУҮЛАВЕКМНОРСХ]/g, c => m[c]);
}
function codeOk(c) { return norm(c) === norm(TEACHER_CODE); }
const str = (x, n) => String(x == null ? '' : x).slice(0, n);

function sheet(name, head) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#e8f0ff');
  }
  return sh;
}
const notesSh = () => sheet(SH_NOTES, ['ID', 'Нэгж', 'Хичээл', 'Төрөл', 'Агуулга', 'Холбоос', 'Бичсэн', 'Шинэчилсэн', 'Төлөв', 'JSON']);
const suggSh = () => sheet(SH_SUGG, ['ID', 'Огноо', 'Нэгж', 'Хичээл', 'Нэр', 'Хэн', 'Санал', 'Төлөв', 'Хамрах']);
const kvSh = () => sheet(SH_KV, ['Түлхүүр', 'Утга (JSON)', 'Шинэчилсэн']);

function rowIndex(sh, id) {
  const last = sh.getLastRow(); if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(id)); return i < 0 ? -1 : i + 2;
}

function pull() {
  const ns = notesSh(), ss = suggSh(), ks = kvSh();
  const notes = ns.getLastRow() > 1 ? ns.getRange(2, 10, ns.getLastRow() - 1, 1).getValues().map(r => { try { return JSON.parse(r[0]); } catch (e) { return null; } }).filter(Boolean) : [];
  const kv = {};
  if (ks.getLastRow() > 1) ks.getRange(2, 1, ks.getLastRow() - 1, 3).getValues().forEach(r => { try { kv[r[0]] = { v: JSON.parse(r[1]), upd: Number(new Date(r[2])) || 0 }; } catch (e) {} });
  const sugg = ss.getLastRow() > 1 ? ss.getRange(2, 1, ss.getLastRow() - 1, 9).getValues().map(r => ({ id: String(r[0]), at: Number(new Date(r[1])) || 0, name: r[4], role: r[5], text: r[6], status: r[7] || 'new', scope: r[8] })).filter(s => s.status !== 'del') : [];
  return { ok: true, notes, kv, sugg };
}

function cleanNote(n) {
  if (!n || typeof n !== 'object' || !n.id) return null;
  return { id: str(n.id, 40), scope: str(n.scope, 20), type: NT[n.type] ? n.type : 'info', text: str(n.text, 5000), link: str(n.link, 500),
    at: Number(n.at) || Date.now(), upd: Number(n.upd) || Date.now(), del: n.del ? 1 : 0, pin: n.pin ? 1 : 0 };
}

function pushAll(notes, kvs) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = notesSh();
    notes.slice(0, 300).forEach(raw => {
      const n = cleanNote(raw); if (!n) return;
      const row = [n.id, str(raw.unitT, 120), str(raw.lessonT, 160), NT[n.type], n.text, n.link, new Date(n.at), new Date(n.upd), n.del ? 'Устгасан' : '', JSON.stringify(n)];
      const i = rowIndex(sh, n.id);
      if (i > 0) {
        let old = null; try { old = JSON.parse(sh.getRange(i, 10).getValue()); } catch (e) {}
        if (old && old.upd > n.upd) return;
        sh.getRange(i, 1, 1, row.length).setValues([row]);
      } else sh.appendRow(row);
    });
    const ks = kvSh();
    kvs.slice(0, 20).forEach(x => {
      const k = str(x.k, 40); if (!/^(prog|links|classes|week)$/.test(k)) return;
      const v = JSON.stringify(x.v).slice(0, 45000), upd = new Date(Number(x.upd) || Date.now());
      const i = rowIndex(ks, k);
      if (i > 0) { if (Number(new Date(ks.getRange(i, 3).getValue())) > Number(upd)) return; ks.getRange(i, 1, 1, 3).setValues([[k, v, upd]]); }
      else ks.appendRow([k, v, upd]);
    });
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function suggest(d) {
  const text = str(d.text, 2000).trim(), name = str(d.name, 60).trim();
  if (!text || !name) return { error: 'empty' };
  const cache = CacheService.getScriptCache(), cnt = Number(cache.get('sg') || 0);
  if (cnt > 60) return { error: 'busy' };            // цагт 60-аас олон санал хүлээж авахгүй (spam хамгаалалт)
  cache.put('sg', String(cnt + 1), 3600);
  const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { suggSh().appendRow([id, new Date(), str(d.unitT, 120), str(d.lessonT, 160), name, str(d.role, 30), text, 'new', str(d.scope, 20)]); }
  finally { lock.releaseLock(); }
  return { ok: true };
}

function suggSet(id, status) {
  if (!/^(new|done|del)$/.test(status)) return { error: 'status' };
  const sh = suggSh(), i = rowIndex(sh, id);
  if (i < 0) return { error: 'not found' };
  sh.getRange(i, 8).setValue(status);
  return { ok: true };
}

function driveScan() {
  let root;
  try { root = DriveApp.getFolderById(DRIVE_FOLDER_ID); } catch (e) { return { error: 'folder' }; }
  const files = [];
  (function walk(f, path, depth) {
    const it = f.getFiles();
    while (it.hasNext() && files.length < 1500) { const x = it.next(); files.push({ n: x.getName(), id: x.getId(), p: path }); }
    if (depth >= 5) return;
    const sub = f.getFolders();
    while (sub.hasNext()) { const s = sub.next(); walk(s, path ? path + '/' + s.getName() : s.getName(), depth + 1); }
  })(root, '', 0);
  const drive = { at: Date.now(), folder: DRIVE_FOLDER_ID, files: files };
  let json = JSON.stringify(drive);
  if (json.length > 49000) { drive.files = files.map(f => ({ n: f.n, id: f.id, p: f.p.slice(0, 30) })); json = JSON.stringify(drive); }
  while (json.length > 49000 && drive.files.length) { drive.files.pop(); json = JSON.stringify(drive); }
  const ks = kvSh(), i = rowIndex(ks, 'drive');
  if (i > 0) ks.getRange(i, 1, 1, 3).setValues([['drive', json, new Date()]]); else ks.appendRow(['drive', json, new Date()]);
  return { ok: true, drive: drive };
}
function driveMap() {
  const ks = kvSh(), i = rowIndex(ks, 'drive');
  if (i < 0) return null;
  try { return JSON.parse(ks.getRange(i, 2).getValue()); } catch (e) { return null; }
}
