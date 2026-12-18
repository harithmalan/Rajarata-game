import { c, DPR, cam, G } from './core.js';
import { STY, BL } from './data.js';
import { ATLAS } from './atlas.js';

/* ---------- pictures rendered from the Blender models in art/buildings.py ----------
   Several pages hold all buildings, trees and rocks by day, and the same buildings with only their
   lamps lit. Until a page has loaded the older drawn version is used. */
const pages = ATLAS.pages.map((f) => {
  const p = { full: null, half: null };
  const im = new Image();
  im.onload = async () => {
    let half = null,
      full = im;
    try {
      half = await createImageBitmap(im, { resizeWidth: im.width >> 1, resizeHeight: im.height >> 1, resizeQuality: 'high' });
      full = await createImageBitmap(im);
    } catch (e) {}
    p.half = half;
    p.full = full;
  };
  im.onerror = () => (p.bad = 1);
  im.src = new URL('sprites/' + f, document.baseURI).href;
  return p;
});
const S = {};
for (const k in ATLAS.s) {
  const [p, x, y, w, h, ox, oy, u, fx, fy] = ATLAS.s[k];
  S[k] = { p, x, y, w, h, ox, oy, u, fx, fy, night: null };
}
for (const k in S) if (S[k + '.n']) S[k].night = S[k + '.n'];
const ready = (s) => (s && pages[s.p].full ? s : null);
/* which neighbours a wall joins up with: 1 up-left, 2 down-right, 4 up-right, 8 down-left */
let joinG = null,
  joinN = -1,
  joinT = 0,
  JOIN = new Set();
function joins(b) {
  if (joinG !== G || joinN != G.ents.length || G.t - joinT > 2 || G.t < joinT) {
    joinG = G;
    joinN = G.ents.length;
    joinT = G.t;
    JOIN = new Set();
    for (const e of G.ents) if (e.kind == 'b' && BL[e.type].wall && !e.dead) JOIN.add(e.tx + e.ty * 1000);
  }
  const w = (x, y, k) => (JOIN.has(b.tx + x + (b.ty + y) * 1000) ? k : 0);
  return w(-1, 0, 1) | w(1, 0, 2) | w(0, -1, 4) | w(0, 1, 8);
}
function bldSprite(b) {
  const e = G && G.era ? G.era[b.team] || 1 : 1,
    st = STY[e];
  if (b.type == 'wall' || b.type == 'gate') {
    const m = G && G.ents ? joins(b) : 3;
    if (b.type == 'wall') return ready(S['wall_' + st + m]);
    return ready(S[`gate_${st}_${(m & 12 && (m & 3) != 3) || (m & 12) == 12 ? 'v' : 'u'}`]);
  }
  if (b.type == 'paddy') {
    const p = ((G && G.t ? G.t / 70 : 0.5) + (b.id || 0) * 0.37) % 1;
    return ready(S['paddy' + (!b.done || p < 0.3 ? 0 : p < 0.72 ? 1 : 2)]);
  }
  return ready(S[b.type] || S[b.type + '_' + st]);
}
/* the picture of a building in a given era, for buttons */
function bldPic(type, era) {
  const st = STY[era],
    s = type == 'wall' ? S['wall_' + st + 3] : type == 'gate' ? S[`gate_${st}_u`] : type == 'paddy' ? S.paddy1 : S[type] || S[type + '_' + st];
  return s && pages[s.p].full ? { im: pages[s.p].full, x: s.x, y: s.y, w: s.w, h: s.h } : null;
}
/* resolves when every page is there (or has failed) */
const pagesDone = () => pages.filter((p) => p.full || p.bad).length / pages.length;
const resSprite = (t) => ready(S[t.t + Math.min(2, Math.floor(t.r * 3))]);
const decoSprite = (k) => ready(S['d_' + k]);
/* draw so that the model's ground point sits on x, y */
function spriteAt(s, x, y, k = 1) {
  const g = pages[s.p],
    K = ATLAS.k,
    small = g.half && DPR * cam.z * k < K * 0.56,
    q = small ? 0.5 : 1;
  if (!g.full) return;
  c.drawImage(small ? g.half : g.full, s.x * q, s.y * q, s.w * q, s.h * q, x + s.ox * k, y + s.oy * k, (s.w / K) * k, (s.h / K) * k);
}

const natSprite = (k) => ready(S[k]);

export { bldPic, pagesDone, natSprite, bldSprite, resSprite, decoSprite, spriteAt };
