import { SKEY, G, cam } from './core.js';
import { CH } from './data.js';
import { ST } from './story.js';
import { demoing, newGame, begin, set_demoing } from './setup.js';
import { idx, sideVis } from './sim.js';
import { groundReset } from './ground.js';
import { banner } from './ui.js';

/* ---------- save and resume a match ----------
   Entities point at each other, so references are written as ids and joined up again on load. */
const MKEY = () => SKEY + '.match';
const isEnt = (v) => v && typeof v == 'object' && v.id != null && (v.kind == 'u' || v.kind == 'b');
const b64 = (a) => {
    let s = '';
    for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
    return btoa(s);
  },
  un64 = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
function enc(v, d = 0) {
  if (v == null || typeof v != 'object') return typeof v == 'function' ? undefined : v === Infinity ? 1e9 : v;
  if (isEnt(v)) return { $e: v.id };
  if (d > 9) return null;
  if (Array.isArray(v)) return v.map((x) => enc(x, d + 1));
  if (v instanceof Set) return { $s: [...v] };
  const o = {};
  for (const k in v) {
    const x = enc(v[k], d + 1);
    if (x !== undefined) o[k] = x;
  }
  return o;
}
function dec(v, M) {
  if (v == null || typeof v != 'object') return v;
  if (v.$e != null) return M.get(v.$e) || null;
  if (v.$s) return new Set(v.$s);
  if (Array.isArray(v)) return v.map((x) => dec(x, M));
  const o = {};
  for (const k in v) o[k] = dec(v[k], M);
  return o;
}
const SKIPG = new Set([
  'ents',
  'tiles',
  'occ',
  'vis',
  'exp',
  'sv',
  'fx',
  'proj',
  'sel',
  'groups',
  'dep',
  'opt',
  'stat',
  'tlog',
  'deco',
  'stilts',
  'crit',
  'lmC',
  'heroC',
  'boC',
  'place',
  'hoverT',
  'wallA',
  'bad',
  'rates',
  'raiders',
]);
function packMatch() {
  const T = G.tiles,
    o = G.opt;
  return JSON.stringify({
    v: 2,
    at: Date.now(),
    mode: G.mode,
    n: G.n,
    opt: {
      n: o.n,
      diff: o.diff,
      mt: o.mt,
      map: o.map,
      cfg: o.cfg,
      popMax: o.popMax,
      sides: o.sides,
      cols: o.cols,
      ch: o.ch ? o.ch.id : null,
      st: o.st ? o.st.id : null,
    },
    tt: T.map((t) => t.t).join(''),
    ta: T.map((t, i) => (t.amt > 0 ? [i, Math.round(t.amt)] : 0)).filter(Boolean),
    sv: Object.entries(G.sv).map(([k, V]) => [k, b64(V.exp)]),
    g: Object.fromEntries(
      Object.keys(G)
        .filter((k) => !SKIPG.has(k))
        .map((k) => [k, enc(G[k])]),
    ),
    ents: G.ents.map((e) => {
      const q = {};
      for (const k in e) {
        if (k == 'path') continue;
        const x = enc(e[k], 1);
        if (x !== undefined) q[k] = x;
      }
      return q;
    }),
    cam: [cam.x, cam.y, cam.z],
  });
}
const canSave = () =>
  G && !G.demo && !G.over && !G.mp && !G.client && ['skirmish', 'survival', 'story', 'challenge'].includes(G.mode);
function saveMatch() {
  if (!canSave()) return false;
  try {
    localStorage.setItem(MKEY(), packMatch());
    return true;
  } catch (e) {
    return false;
  }
}
function dropMatch() {
  if (G && (G.mp || G.demo || G.client)) return;
  try {
    localStorage.removeItem(MKEY());
  } catch (e) {}
}
function savedMatch() {
  try {
    const s = localStorage.getItem(MKEY());
    return s ? JSON.parse(s) : null;
  } catch (e) {
    return null;
  }
}
function loadMatch() {
  const s = savedMatch();
  if (!s || s.v != 2) return false;
  const o = s.opt;
  if (o.ch) o.ch = CH.find((c2) => c2.id == o.ch);
  else delete o.ch;
  if (o.st) o.st = ST.find((c2) => c2.id == o.st);
  else delete o.st;
  set_demoing(true);
  newGame(s.mode, o);
  set_demoing(false);
  for (let i = 0; i < G.N; i++) {
    G.tiles[i].t = s.tt[i];
    G.tiles[i].amt = 0;
  }
  for (const [i, a] of s.ta) G.tiles[i].amt = a;
  const M = new Map();
  for (const e of s.ents) M.set(e.id, { id: e.id, kind: e.kind });
  for (const e of s.ents) {
    const q = M.get(e.id);
    for (const k in e) if (k != 'id' && k != 'kind') q[k] = dec(e[k], M);
    q.path = null;
    G.ents.push(q);
    if (q.kind == 'b') for (let y = q.ty; y < q.ty + q.s; y++) for (let x = q.tx; x < q.tx + q.s; x++) G.occ[idx(x, y)] = q;
  }
  for (const k in s.g) if (k != 'demo') G[k] = dec(s.g[k], M);
  G.stat = G.stats[1];
  for (const [k, x] of s.sv) sideVis(+k).exp.set(un64(x));
  G.vis = sideVis(G.side[1]).vis;
  G.exp = sideVis(G.side[1]).exp;
  groundReset();
  begin();
  cam.x = s.cam[0];
  cam.y = s.cam[1];
  cam.z = s.cam[2];
  G.speed = 1;
  banner('flag', 'Welcome back');
  return true;
}

export { b64, un64, canSave, saveMatch, dropMatch, savedMatch, loadMatch };
