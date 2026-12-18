import { G, ic } from './core.js';
import { BL, U, tcol } from './data.js';
import { bldPic } from './sprites.js';
import { source, kindOf, META } from './units.js';

/* ---------- small pictures for buttons: the real building or soldier, in the dress of its era ---------- */
const SZ = 112;
const C = new Map();
let ver = 0;
const mk = () => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = SZ;
  const x = cv.getContext('2d');
  x.imageSmoothingQuality = 'high';
  return [cv, x];
};
const img = (url, cls) => `<img class="th ${cls}" src="${url}" alt="" draggable="false">`;
function bURL(type, era) {
  const key = 'b' + type + era;
  if (C.has(key)) return C.get(key);
  const s = bldPic(type, era);
  if (!s) return null;
  const [cv, x] = mk(),
    k = Math.min((SZ - 4) / s.w, (SZ - 4) / s.h),
    w = s.w * k,
    h = s.h * k;
  x.drawImage(s.im, s.x, s.y, s.w, s.h, (SZ - w) / 2, (SZ - h) / 2 + (SZ - h) * 0.2, w, h);
  const u = cv.toDataURL('image/webp', 0.9);
  C.set(key, u);
  ver++;
  return u;
}
/* a villager or soldier looking at you, with the colour of the team */
function uURL(kind, col) {
  const key = 'u' + kind + col;
  if (C.has(key)) return C.get(key);
  const m = META[kind];
  if (!m) return null;
  const im = source(kind);
  if (!im) return null;
  const f = (m.f.idle[0] * m.n + (m.n == 8 ? 1 : Math.round(m.n / 8))) * 6,
    t = m.t,
    w = t[f + 2],
    h = t[f + 3],
    k = Math.min((SZ - 6) / w, (SZ - 6) / h),
    dx = (SZ - w * k) / 2,
    dy = (SZ - h * k) / 2,
    [cv, x] = mk(),
    [, y] = mk();
  x.drawImage(im, t[f], t[f + 1], w, h, dx, dy, w * k, h * k);
  y.drawImage(im, t[f], t[f + 1] + m.H, w, h, dx, dy, w * k, h * k);
  const d = x.getImageData(0, 0, SZ, SZ),
    a = d.data,
    q = y.getImageData(0, 0, SZ, SZ).data,
    n = parseInt(col.slice(1), 16),
    R = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  for (let i = 0; i < a.length; i += 4) if (q[i] > 3) for (let j = 0; j < 3; j++) a[i + j] += q[i] * R[j];
  x.putImageData(d, 0, 0);
  const u = cv.toDataURL('image/webp', 0.9);
  C.set(key, u);
  ver++;
  return u;
}
const thumbB = (type, team = 1, cls = '') => {
  const e = Math.max(G.era[team] || 1, BL[type].era || 1),
    u = type == 'aa' ? null : bURL(type, e);
  return u ? img(u, cls) : ic(BL[type].icon);
};
const thumbU = (type, team = 1, fem = false, cls = '') => {
  const e = Math.max(G.era[team] || 1, U[type].era || 1),
    era = G.era[team];
  let kind;
  G.era[team] = e;
  kind = kindOf({ type, team, fem });
  G.era[team] = era;
  const u = uURL(kind, tcol(team));
  return u ? img(u, cls) : ic(U[type].icon);
};
const thumbVer = () => ver;
export { thumbB, thumbU, thumbVer };
