import { c, DPR, cam, G, W, H } from './core.js';
import { BL, U, nightF, tcol, alive } from './data.js';
import { iso, ecx, ecy, inb } from './sim.js';
import { RESOF } from './map.js';
import META from './unitatlas.json';
import { AUD } from './audio.js';

/* ---------- people, animals and vehicles rendered from the Blender models in art/units.py ----------
   Each kind is one picture with all its directions and steps, plus a mask of what wears the team
   colour. A dyed copy is made the first time a team needs it, in the size the screen needs. */
const K = 2.2;
const SRC = new Map(),
  DYE = new Map(),
  JOBS = [];
let busy = false,
  clean = 0;
function source(kind) {
  let s = SRC.get(kind);
  if (!s) {
    s = { im: null };
    SRC.set(kind, s);
    const im = new Image();
    im.onload = () => (s.im = im);
    im.onerror = () => setTimeout(() => SRC.delete(kind), 4000);
    im.src = new URL(`units/${kind}.webp`, document.baseURI).href;
  }
  return s.im;
}
const canvas = (w, h) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return cv;
};
async function dye(e, im) {
  const HH = META[e.kind].H,
    q = e.lv,
    w = Math.ceil(1024 * q),
    h = Math.ceil(HH * q),
    cv = canvas(w, h),
    x = cv.getContext('2d', { willReadFrequently: e.lv != 0.36 });
  x.imageSmoothingQuality = 'high';
  x.drawImage(im, 0, 0, 1024, HH, 0, 0, w, h);
  if (e.col == 'shade') {
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#0a1408';
    x.fillRect(0, 0, w, h);
    e.bmp = await createImageBitmap(cv);
    return;
  }
  const d = x.getImageData(0, 0, w, h),
    m = canvas(w, h),
    y = m.getContext('2d', { willReadFrequently: true });
  y.imageSmoothingQuality = 'high';
  y.drawImage(im, 0, HH, 1024, HH, 0, 0, w, h);
  const a = d.data,
    k = y.getImageData(0, 0, w, h).data,
    n = parseInt(e.col.slice(1), 16),
    r = (n >> 16) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  for (let i = 0; i < a.length; i += 4) {
    const v = k[i];
    if (v > 3) {
      a[i] += v * r;
      a[i + 1] += v * g;
      a[i + 2] += v * b;
    }
  }
  e.bmp = await createImageBitmap(d);
}
/* one dyed copy at a time, so that nothing stutters */
async function pump() {
  if (busy) return;
  busy = true;
  while (JOBS.length) {
    const i = JOBS.findIndex((e) => source(e.kind));
    if (i < 0) break;
    const e = JOBS.splice(i, 1)[0];
    try {
      await dye(e, source(e.kind));
    } catch (err) {
      DYE.delete(e.key);
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  busy = false;
}
function sheet(kind, col, lv) {
  const key = kind + col + lv;
  let e = DYE.get(key);
  if (!e) {
    e = { key, kind, col, lv, bmp: null, t: 0 };
    DYE.set(key, e);
    JOBS.push(e);
  }
  e.t = performance.now();
  return e.bmp ? e : null;
}
/* forget copies nobody has needed for a while (an older era, a beaten team) */
function unitTick(time) {
  now = time;
  if (G !== seen) {
    seen = G;
    warmUnits();
  }
  if (JOBS.length) pump();
  const ms = performance.now();
  if (ms - clean < 8000) return;
  clean = ms;
  for (const [k, e] of DYE)
    if (e.bmp && ms - e.t > 40000) {
      e.bmp.close();
      DYE.delete(k);
    }
}
const hex = (s) => (s && s[0] == '#' && s.length == 7 ? s : '#c0392b');
function put(S, m, f, x, y, s) {
  const o = f * 6,
    t = m.t,
    q = S.lv;
  c.drawImage(S.bmp, t[o] * q, t[o + 1] * q, t[o + 2] * q, t[o + 3] * q, x + (t[o + 4] / K) * s, y + (t[o + 5] / K) * s, (t[o + 2] / K) * s, (t[o + 3] / K) * s);
}
/* heading: 0 is down-right along x, a quarter turn is down-left along y */
function kindSprite(kind, col, h, fr, i, x, y, s = 1, shade = 0.3, lift = 0) {
  const m = META[kind];
  if (!m) return false;
  const px = DPR * cam.z * s,
    lv = px < K * 0.62 ? 0.5 : 1,
    S = sheet(kind, hex(col), lv) || sheet(kind, hex(col), 1.5 - lv);
  if (!S) return false;
  const F = m.f[fr] || m.f.idle,
    k = ((Math.round((h / (2 * Math.PI)) * m.n) % m.n) + m.n) % m.n,
    f = (F[0] + (i % F[1])) * m.n + k;
  if (shade > 0) {
    const D = sheet(kind, 'shade', 0.36);
    if (D) {
      const g = c.globalAlpha;
      c.save();
      c.globalAlpha = g * shade * (1 - 0.55 * (G && G.t != null ? nightF() : 0));
      c.transform(1, 0, -0.8, 0.2, x + lift * 0.8, y);
      put(D, m, f, 0, 0, s);
      c.restore();
    }
  }
  put(S, m, f, x, y - lift, s);
  return f;
}

/* ---------- where a unit is drawn, which way it looks and what it is doing ---------- */
const V = new WeakMap();
const REACH = { j: 0.3, p: 0.28, b: 0.36, r: 0.4, m: 0.42 };
function resNear(u) {
  if (u.job && u.job.k == 'tile') return G.tiles[u.job.i];
  let best = null,
    bd = 2.3;
  const x0 = Math.round(u.x),
    y0 = Math.round(u.y);
  for (let y = y0 - 1; y <= y0 + 1; y++)
    for (let x = x0 - 1; x <= x0 + 1; x++) {
      const t = inb(x, y) ? G.tiles[y * G.n + x] : null;
      if (!t || RESOF[t.t] != u.ctype || t.amt <= 0) continue;
      const d = Math.hypot(x - u.x, y - u.y);
      if (d < bd) (bd = d), (best = t);
    }
  return best;
}
/* trees and rocks do not sit exactly in the middle of their tile */
function resAt(t) {
  if (t.t == 'm') return [t.x, t.y];
  const a = (((t.r * 11) % 1) - 0.5) * 14 / 32,
    b = (((t.sh * 13) % 1) - 0.5) * 7 / 16;
  return [t.x + (a + b) / 2, t.y + (b - a) / 2];
}
/* stand right at the thing being worked on, on the side that can be seen */
function workSpot(u) {
  const b = u.st == 'build' ? u.bld : u.job && u.job.b;
  if (u.st == 'gather' && !(b && u.job.k != 'tile')) {
    const t = resNear(u);
    if (!t) return null;
    const [X, Y] = resAt(t),
      dx = u.x - X,
      dy = u.y - Y;
    let a = Math.atan2(dx + dy, dx - dy) + (((u.id * 37) % 11) / 10 - 0.5) * 0.9;
    if (a < -Math.PI / 2) a = Math.PI - 0.05;
    a = Math.max(0.05, Math.min(Math.PI - 0.05, a));
    const r = REACH[t.t] || 0.36,
      p = Math.cos(a) * r * Math.SQRT1_2,
      q = Math.sin(a) * r * Math.SQRT1_2;
    return [X + p + q, Y + q - p, X, Y];
  }
  if (!b || !alive(b)) return null;
  const j = (n) => ((u.id * n) % 17) / 16 - 0.5;
  if (BL[b.type].flat && b.done && u.st == 'gather') {
    const k = b.s > 1 ? b.s * 0.62 : 0.5;
    return [ecx(b) + j(29) * k, ecy(b) + j(53) * k, ecx(b) + j(29) * k + 0.3, ecy(b) + j(53) * k + (j(7) > 0 ? 0.5 : -0.4)];
  }
  const R = b.s / 2 + 0.06,
    X = ecx(b),
    Y = ecy(b),
    px = Math.max(X - R, Math.min(X + R, u.x)),
    py = Math.max(Y - R, Math.min(Y + R, u.y));
  return [px, py, X, Y];
}
function pose(u, time) {
  let v = V.get(u);
  if (!v) {
    v = { t: time, x: u.x, y: u.y, lx: u.x, ly: u.y, ox: 0, oy: 0, h: u.face < 0 ? Math.PI / 2 : 0, step: Math.random() * 6, shot: -9, lg: 0, walk: 0 };
    V.set(u, v);
  }
  const dt = Math.max(0, Math.min(0.1, time - v.t));
  if (dt <= 0) return v;
  v.t = time;
  const mv = u.st == 'move' || !!(u.path && u.path.length),
    work = !mv && ((u.st == 'gather' && u.ph == 'work') || u.st == 'build') && u.type == 'worker',
    spot = work ? workSpot(u) : null;
  let wx = 0,
    wy = 0,
    look = null;
  if (spot) {
    wx = spot[0] - u.x;
    wy = spot[1] - u.y;
    look = [spot[2], spot[3]];
  }
  // the last steps up to the tree, and back
  const ex = wx - v.ox,
    ey = wy - v.oy,
    ed = Math.hypot(ex, ey),
    sp = (mv ? 2.2 : 1.15) * dt;
  v.at = ed < 0.03;
  if (ed > sp) {
    v.ox += (ex / ed) * sp;
    v.oy += (ey / ed) * sp;
  } else {
    v.ox = wx;
    v.oy = wy;
  }
  v.x = u.x + v.ox;
  v.y = u.y + v.oy;
  const gx = v.x - v.lx,
    gy = v.y - v.ly,
    gd = Math.hypot(gx, gy);
  v.lx = v.x;
  v.ly = v.y;
  if (gd > 3) v.step = 0;
  else v.step += gd * (u.type == 'worker' || u.type == 'soldier' || u.type == 'archer' || u.type == 'demon' || u.type == 'hero' || u.type == 'fighter' || u.type == 'scout' || u.type == 'healer' ? 8.2 : 6.2);
  const going = gd > dt * 0.12;
  v.walk = going ? 0.12 : v.walk - dt;
  if (u.lunge > v.lg + 0.2) v.shot = time;
  v.lg = u.lunge || 0;
  const foe = u.st == 'attack' || time - v.shot < 0.6 ? (u.tgt && alive(u.tgt) ? u.tgt : u.aimT && alive(u.aimT) ? u.aimT : null) : null;
  let a = null;
  if (foe && !going) a = Math.atan2(ecy(foe) - v.y, ecx(foe) - v.x);
  else if (going) a = Math.atan2(gy, gx);
  else if (look) a = Math.atan2(look[1] - v.y, look[0] - v.x);
  if (a != null) {
    let d = a - v.h;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const m = (u.type == 'tank' || u.type == 'truck' || u.type == 'boat' ? 4 : 11) * dt;
    v.h += Math.abs(d) < m ? d : Math.sign(d) * m;
  }
  return v;
}
/* the tile point where the feet are drawn, and the same on screen */
let now = 0,
  seen = null;
function stand(u) {
  const v = V.get(u);
  return v && now - v.t < 0.5 ? [v.x, v.y] : [u.x, u.y];
}
const feet = (u) => iso(...stand(u));
const SIZE = { hero: 1.12, tank: 1.12, truck: 1.1, heli: 1.05, boat: 1.12 };
function kindOf(u) {
  const e = G.era[u.team] || 1;
  switch (u.type) {
    case 'worker':
      return `worker_${u.fem ? 'f' : 'm'}${e}`;
    case 'elephant':
      return 'elephant' + (e < 5 ? 1 : e);
    case 'boat':
      return 'boat' + (e < 5 ? 1 : e);
    case 'rider':
      return 'rider' + Math.max(2, e);
    case 'cannon':
      return 'cannon' + Math.max(3, e);
    case 'truck':
    case 'tank':
    case 'heli':
      return u.type + Math.max(5, e);
    case 'demon':
      return 'demon';
    case 'hero':
      return 'hero' + (e < 5 ? 1 : e);
    case 'fighter':
      return 'angam1';
    case 'scout':
    case 'healer':
      return u.type + (e < 4 ? 1 : e);
  }
  return u.type + e;
}
/* Mahasona: he winds up before the blow, then leaps, spins or breathes fire, never the same twice running */
const CUTS = ['atk', 'atk2', 'atk3'];
function demonPose(u, v, time, going, m, ix, iy) {
  const pick = (not) => {
    const L = CUTS.filter((k) => k != not && m.f[k]);
    return L[Math.floor(Math.random() * L.length)] || 'atk';
  };
  if (!v.next) v.next = pick();
  if (v.shot != v.seen) {
    v.seen = v.shot;
    if (v.shot > 0) {
      v.cut = v.next;
      v.next = pick(v.cut);
      const a = v.h,
        [tx, ty] = iso(v.x + Math.cos(a) * 0.8, v.y + Math.sin(a) * 0.8);
      G.fx.push({ k: 'ring', x: v.cut == 'atk2' ? ix : tx, y: (v.cut == 'atk2' ? iy : ty) + 2, l: 0.7, c: 'rgba(255,140,40,.8)' });
      for (let k = 0; k < 14; k++)
        G.fx.push({ k: 'ember', x: tx + (Math.random() - 0.5) * 34, y: ty - Math.random() * 22, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, l: 0.9, r: 2 });
      AUD.strike(v.cut == 'atk3');
    }
  }
  const since = time - v.shot;
  if (v.cut && m.f[v.cut] && since < (going ? 0.3 : 0.72)) return [v.cut, Math.min(m.f[v.cut][1] - 1, 2 + Math.floor(since / 0.13))];
  if (!going && u.st == 'attack' && u.tgt && alive(u.tgt) && u.cd > 0 && u.cd < 0.36) return [v.next, u.cd > 0.2 ? 0 : 1];
  return going ? ['walk', Math.floor(v.step * 1.05)] : ['idle', Math.floor(time * 4 + u.id)];
}
const LOAD = { wood: ['#8a5a30', '#a8743f'], stone: ['#b9bcbf', '#8f9499'], gem: ['#3d7fe6', '#e0467a'], food: ['#f0b23c', '#e0602a'] };
/* draws the unit; false while its picture is still on the way */
function unitSprite(u, time) {
  const kind = kindOf(u),
    m = META[kind];
  if (!m) return false;
  const v = pose(u, time),
    [ix, iy] = iso(v.x, v.y),
    col = tcol(u.team),
    s = SIZE[u.type] || 1,
    going = v.walk > 0,
    dk = nightF();
  let fr = 'idle',
    i = 0;
  if (u.type == 'boat') {
    fr = u.st == 'gather' && !going ? 'fish' : 'idle';
    i = Math.floor(time * 4 + u.id) % 4;
    c.globalAlpha = 0.3;
    c.fillStyle = '#eafcff';
    c.beginPath();
    c.ellipse(ix, iy + 2, 30 + Math.sin(time * 2 + u.id) * 2, 11, 0, 0, 7);
    c.fill();
    c.globalAlpha = 1;
    if (going && Math.random() < 0.12) G.fx.push({ k: 'ring', x: ix, y: iy + 3, l: 0.6, c: 'rgba(255,255,255,.5)' });
    return kindSprite(kind, col, v.h, fr, i, ix, iy + Math.sin(time * 2 + u.id) * 1.1, s, 0) !== false;
  }
  if (u.type == 'heli') {
    const shot = time - v.shot < 0.14,
      hov = 40 + Math.sin(time * 2 + u.id) * 2.5;
    return kindSprite(kind, col, v.h, shot ? 'atk' : 'idle', shot ? 0 : Math.floor(time * 24), ix, iy, s, 0.24, hov) !== false;
  }
  const since = time - v.shot,
    atk = m.f.atk;
  if (u.type == 'demon') [fr, i] = demonPose(u, v, time, going, m, ix, iy);
  else if (m.f.roar && u.roarAt != null && G.t >= u.roarAt && G.t - u.roarAt < 1) {
    fr = 'roar';
    i = Math.min(m.f.roar[1] - 1, Math.floor((G.t - u.roarAt) / 0.3));
  }
  else if (atk && since < 0.45 && (!going || since < 0.2)) {
    fr = 'atk';
    i = Math.min(atk[1] - 1, Math.floor((since / 0.45) * atk[1]));
  } else if (going) {
    fr = u.type == 'worker' && u.carry > 0 && u.ph == 'ret' ? 'carry' : 'walk';
    i = Math.floor(v.step * 1.05);
  } else if (u.type == 'worker') {
    if ((u.st == 'gather' && u.ph == 'work') || u.st == 'build') {
      fr = u.st == 'gather' && (u.ctype == 'food' || u.ctype == 'gem') ? 'pick' : 'chop';
      const w = (u.anim * 0.16 + u.id * 0.37) % 1;
      i = fr == 'pick' ? Math.floor(w * 4) : w < 0.3 ? 0 : w < 0.56 ? 1 : w < 0.64 ? 2 : w < 0.86 ? 3 : 0;
      if (fr == 'chop' && v.at && i == 3 && v.hitI != 3) chips(u, v, ix, iy);
      if (fr == 'pick' && v.at && i == 2 && v.hitI != 2) workSnd(u.ctype == 'gem' ? 'gem' : 'pick', ix, iy);
      v.hitI = i;
    } else if (u.st == 'gather' && u.ph == 'ret' && u.carry > 0) fr = 'carry';
  } else if (atk && u.st == 'attack' && u.type != 'elephant' && u.type != 'demon' && (!u.path || !u.path.length)) {
    fr = 'atk';
    i = atk[1] - 1;
  }
  if (!m.f[fr]) fr = 'idle';
  if (u.type == 'demon') {
    const p = 0.75 + 0.25 * Math.sin(time * 5),
      g = c.createRadialGradient(ix, iy - 46, 4, ix, iy - 46, 62);
    g.addColorStop(0, `rgba(255,120,30,${(0.2 + 0.3 * dk) * p})`);
    g.addColorStop(1, 'rgba(120,20,60,0)');
    c.fillStyle = g;
    c.fillRect(ix - 64, iy - 110, 128, 128);
    if (Math.random() < 0.35)
      G.fx.push({ k: 'ember', x: ix + (Math.random() - 0.5) * 40, y: iy - 60 - Math.random() * 35, vx: (Math.random() - 0.5) * 8, vy: -24, l: 0.8, r: 1.6 });
  }
  if (u.type == 'hero') {
    // a ring of gold light on the ground under the hero
    c.globalAlpha = 0.5 + 0.15 * Math.sin(time * 3);
    c.strokeStyle = '#ffd76a';
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(ix, iy, 19, 9, 0, 0, 7);
    c.stroke();
    c.globalAlpha = 0.16;
    c.fillStyle = '#ffd76a';
    c.fill();
    c.globalAlpha = 1;
  }
  const f = kindSprite(kind, col, v.h, fr, i, ix, iy, s, 0.3);
  if (f === false) return false;
  if (fr == 'carry') {
    const t = m.t[f * 6 + 5] / K,
      L = LOAD[u.ctype] || LOAD.food;
    for (const [x, y, k] of [
      [-3.4, 0.6, 0],
      [3.4, 0.6, 0],
      [0, -0.4, 1],
      [-1.6, 1.8, 1],
      [1.8, 1.8, 0],
    ]) {
      c.fillStyle = L[k];
      c.beginPath();
      if (u.ctype == 'wood') c.ellipse(ix + x * 1.2, iy + t + y + 1, 4.6, 1.5, 0.35, 0, 7);
      else c.arc(ix + x, iy + t + y + 1, u.ctype == 'stone' ? 2.6 : 2.2, 0, 7);
      c.fill();
    }
  }
  if (u.sick > 0)
    for (let k = 0; k < 3; k++) {
      const a = time * 3 + k * 2.1;
      c.fillStyle = 'rgba(120,200,80,.9)';
      c.beginPath();
      c.arc(ix + Math.cos(a) * 7, iy - m.u + 2 + Math.sin(a) * 2.5, 1.8, 0, 7);
      c.fill();
    }
  if (going && !U[u.type].air && Math.random() < (u.type == 'worker' || u.type == 'soldier' || u.type == 'archer' ? 0.012 : 0.07))
    G.fx.push({ k: 'dust', x: ix - Math.cos(v.h + Math.PI / 4) * 12, y: iy, vx: 0, vy: -6, l: 0.7, r: u.type == 'worker' ? 1.6 : 2.6 });
  return true;
}
function chips(u, v, ix, iy) {
  const col = u.st == 'build' ? '#d9c8a4' : u.ctype == 'stone' ? '#d4d6d8' : '#c98f55',
    [tx, ty] = iso(v.x + Math.cos(v.h) * 0.34, v.y + Math.sin(v.h) * 0.34);
  for (let k = 0; k < 4; k++)
    G.fx.push({ k: 'chip', x: tx, y: ty - 18, vx: (Math.random() - 0.5) * 46, vy: -30 - Math.random() * 30, l: 0.5, r: 1.3, c: col });
  const t = u.st == 'gather' ? resNear(u) : null;
  if (t) t.shk = now;
  workSnd(u.st == 'build' ? 'build' : u.ctype == 'stone' ? 'mine' : 'chop', ix, iy);
}
/* what is near the middle of the screen is heard best */
function workSnd(k, ix, iy) {
  if (G.demo || cam.z < 0.5) return;
  const sx = ((ix - cam.x) * cam.z) / (W / 2),
    sy = ((iy - cam.y) * cam.z) / (H / 2);
  if (Math.abs(sx) < 1.1 && Math.abs(sy) < 1.1) AUD.work(k, sx, Math.min(1, cam.z) * (1 - Math.hypot(sx, sy) / 3));
}
const tall = (u) => {
  const m = META[kindOf(u)];
  return (m ? m.u : 40) * (SIZE[u.type] || 1) + (u.type == 'heli' ? 44 : 0) - (u.type == 'soldier' ? 8 : 0);
};

/* ---------- wild and tame animals, fishermen on stilts ---------- */
function critSprite(a, time) {
  let v = V.get(a);
  if (!v) V.set(a, (v = { x: a.x, y: a.y, h: Math.random() * 6, step: 0 }));
  const dx = a.x - v.x,
    dy = a.y - v.y,
    d = Math.hypot(dx, dy),
    go = d > 0.0004;
  if (go) {
    const t = Math.atan2(dy, dx) - v.h;
    v.h += Math.atan2(Math.sin(t), Math.cos(t)) * 0.16;
    v.step += d * (a.k == 'dog' ? 9 : 7);
  }
  v.x = a.x;
  v.y = a.y;
  const [ix, iy] = iso(a.x, a.y),
    fan = a.k == 'pea' && a.w > 0 && Math.sin(time * 0.5 + a.x) > 0.3;
  return kindSprite(a.k, '#b5642a', v.h, go ? 'walk' : fan ? 'fan' : 'idle', Math.floor(v.step), ix, iy, a.k == 'ele' ? a.big || 1 : 1, 0.28) !== false;
}
function stiltSprite(o, time) {
  const [ix, iy] = iso(o.x, o.y);
  return kindSprite('stilt', '#c0392b', (Math.round(o.ph * 7) % 8) * (Math.PI / 4), 'idle', Math.floor(time * 2 + o.ph * 4) % 4, ix, iy, 0.9, 0.16) !== false;
}
/* start fetching what the teams in this game will need */
function warmUnits() {
  if (!G || !G.ents) return;
  const S = new Set();
  for (const e of G.ents) if (e.kind == 'u') S.add(e);
  for (const e of S) {
    const k = kindOf(e);
    if (META[k]) sheet(k, hex(tcol(e.team)), DPR * cam.z < K * 0.62 ? 0.5 : 1);
  }
}

export { source, kindOf, META, unitTick, unitSprite, critSprite, stiltSprite, kindSprite, feet, stand, tall, warmUnits };
