const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const cv = $('#cv'),
  ctx = cv.getContext('2d');
let c = ctx;
const TW = 64,
  TH = 32,
  STEP = 1 / 30;
let W = 0,
  H = 0,
  DPR = 1,
  G = null,
  paused = false;
const cam = { x: 0, y: 0, z: 1 };
const ic = (n, cls = '') => `<svg class="i ${cls}"><use href="#i-${String(n).replace(/[^\w-]/g, '')}"/></svg>`;
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);

/* ---------- save ---------- */
/* players ("rulers") are kept on this device; each has its own progress */
const LKEY = 'rajarata.v1',
  PKEY = 'rajarata.rulers';
let SKEY = LKEY;
const save = { ch: {}, st: {}, surv: 0, sk: {}, sound: 1, music: 1, map: 'lanka', size: '1v1', intro: 0 };
const SAVE0 = JSON.stringify(save);
let PROF = { cur: null, list: [] };
try {
  const p = JSON.parse(localStorage.getItem(PKEY) || 'null');
  if (p && Array.isArray(p.list)) PROF = p;
} catch (e) {}
const me = () => PROF.list.find((p) => p.id == PROF.cur) || null;
const persistP = () => {
  try {
    localStorage.setItem(PKEY, JSON.stringify(PROF));
  } catch (e) {}
};
function loadSave(key) {
  const snd0 = save.sound,
    mus0 = save.music;
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, JSON.parse(SAVE0));
  let ok = false;
  try {
    const s = JSON.parse(localStorage.getItem(key) || 'null');
    if (s) {
      Object.assign(save, s);
      ok = true;
    }
  } catch (e) {}
  if (!ok && snd0 != null) {
    save.sound = snd0;
    save.music = mus0;
  }
  if (!save.st) save.st = {};
  SKEY = key;
}
loadSave(me() ? LKEY + '.' + PROF.cur : LKEY);
const persist = () => {
  try {
    localStorage.setItem(SKEY, JSON.stringify(save));
  } catch (e) {}
};
function useRuler(id) {
  PROF.cur = id;
  persistP();
  loadSave(LKEY + '.' + id);
  const p = me();
  if (p) {
    p.last = Date.now();
    persistP();
  }
}
function addRuler(name, title) {
  const id = Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    first = !PROF.list.length;
  let legacy = null;
  try {
    legacy = first ? localStorage.getItem(LKEY) : null;
  } catch (e) {}
  PROF.list.push({ id, name, title, tut: 0, made: Date.now(), last: Date.now() });
  PROF.cur = id;
  persistP();
  if (legacy)
    try {
      localStorage.setItem(LKEY + '.' + id, legacy);
    } catch (e) {}
  loadSave(LKEY + '.' + id);
  if (!legacy) {
    save.intro = 0;
    persist();
  }
  return id;
}
function delRuler(id) {
  PROF.list = PROF.list.filter((p) => p.id != id);
  try {
    localStorage.removeItem(LKEY + '.' + id);
  } catch (e) {}
  if (PROF.cur == id) PROF.cur = null;
  persistP();
}
const rName = () => {
  const p = me();
  return p ? p.name : 'රජතුමනි';
};
const rTitle = (en = true) => {
  const p = me(),
    q = p && p.title == 'queen';
  return en ? (q ? 'Queen' : 'King') : q ? 'බිසවුනි' : 'රජතුමනි';
};

const set_G = (v) => (G = v);
const set_paused = (v) => (paused = v);
const set_c = (v) => (c = v);
const set_DPR = (v) => (DPR = v);
const set_W = (v) => (W = v);
const set_H = (v) => (H = v);
export {
  $,
  $$,
  cv,
  ctx,
  c,
  TW,
  TH,
  STEP,
  W,
  H,
  DPR,
  G,
  paused,
  cam,
  ic,
  fmt,
  mmss,
  esc,
  LKEY,
  SKEY,
  save,
  PROF,
  me,
  persistP,
  persist,
  useRuler,
  addRuler,
  delRuler,
  rName,
  rTitle,
  set_G,
  set_paused,
  set_c,
  set_DPR,
  set_W,
  set_H,
};
