import { WORLDS, genWorld } from './world.js';

/* ---------- map ---------- */
function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const RESOF = { j: 'wood', p: 'wood', r: 'stone', m: 'gem', b: 'food' };
const AMT = { j: 140, p: 90, r: 300, m: 200, b: 180 };
const BLOCK = new Set(['j', 'p', 'r', 'm', 'b', 'w', 'o', 'h', 'v']);
function genMap(n, opt) {
  if (WORLDS[opt.type]) return genWorld(n, opt);
  const R = rng(opt.seed),
    T = new Array(n * n),
    ph = Array.from({ length: 8 }, () => R() * 6.28),
    c0 = (n - 1) / 2,
    bases = opt.bases,
    type = opt.type || 'rajarata';
  const near = (x, y, r) => bases.some((b) => Math.hypot(x - b[0], y - b[1]) < r);
  const isl = type == 'coast' ? 1.08 : 1;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (x - c0) / c0,
        dy = (y - c0) / c0,
        d =
          Math.hypot(dx, dy) * isl +
          0.1 * Math.sin(x * 0.23 + ph[4]) * Math.cos(y * 0.21 + ph[5]) +
          0.06 * Math.sin((x + y) * 0.4 + ph[6]);
      const v =
        Math.sin(x * 0.2 + ph[0]) * Math.cos(y * 0.17 + ph[1]) +
        0.6 * Math.sin((x + y) * 0.11 + ph[2]) +
        0.5 * Math.cos((x - y) * 0.15 + ph[3]);
      let t = 'g';
      if (d > 1.02) t = 'o';
      else if (d > 0.94) t = R() < 0.22 ? 'p' : 's';
      else {
        if (v > (type == 'hills' ? 0.55 : 0.78)) t = 'j';
        else if (v > 0.55 && R() < (type == 'coast' ? 0.7 : 0.4)) t = 'p';
        else if (v < (type == 'hills' ? -0.9 : -1.2) && R() < 0.55) t = 'r';
        else if (R() < 0.005) t = 'b';
        else if (R() < (type == 'hills' ? 0.004 : 0.0022)) t = 'm';
      }
      T[y * n + x] = { t, amt: 0, r: R(), x, y, sh: R() };
    }
  if (type == 'rajarata')
    for (let k = 0; k < 16; k++) {
      const cx = 6 + R() * (n - 12),
        cy = 6 + R() * (n - 12),
        rr = 2 + R() * 2.4;
      if (cx + cy > n - 4 || near(cx, cy, 12)) continue;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
          if (Math.hypot(x - cx, (y - cy) * 1.15) < rr + Math.sin(x * 1.3 + y) * 0.4 && T[y * n + x].t != 'o')
            T[y * n + x].t = 'w';
    }
  if (type == 'coast')
    for (let k = 0; k < 6; k++) {
      const cx = R() * n,
        cy = R() * n;
      if (cx + cy > n - 2 || near(cx, cy, 12)) continue;
      const rr = 2 + R() * 2.5;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - cx, y - cy) < rr) T[y * n + x].t = 'w';
    }
  if (type == 'hills')
    for (let k = 0; k < 14; k++) {
      const cx = R() * n,
        cy = R() * n;
      if (near(cx, cy, 11)) continue;
      const t = k % 3 ? 'r' : 'j',
        rr = 1.5 + R() * 2;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
          if (Math.hypot(x - cx, y - cy) < rr && T[y * n + x].t != 'o' && T[y * n + x].t != 's') T[y * n + x].t = t;
    }
  if (opt.mirror)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) if (x + y > n - 1) T[y * n + x].t = T[(n - 1 - y) * n + (n - 1 - x)].t;
  if (type == 'rajarata' && opt.mirror)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dd = x + y - (n - 1),
          q = x - y;
        if (Math.abs(dd) <= 1 && T[y * n + x].t != 'o' && ![-22, 0, 22].some((f) => Math.abs(q - f) <= 2)) T[y * n + x].t = 'w';
      }
  const put = (cx, cy, t, cnt, rad) => {
    for (let i = 0; i < cnt; i++) {
      const a = R() * 6.28,
        r = R() * rad,
        x = Math.round(cx + Math.cos(a) * r),
        y = Math.round(cy + Math.sin(a) * r);
      if (x >= 0 && y >= 0 && x < n && y < n && !['w', 'o'].includes(T[y * n + x].t)) T[y * n + x].t = t;
    }
  };
  for (const b of bases) {
    const s = b[2] || 1;
    put(b[0] + 5 * s, b[1] - 7 * s, 'j', 26, 2.8);
    put(b[0] - 7 * s, b[1] + 4 * s, 'j', 20, 2.5);
    put(b[0] + 8 * s, b[1] + 2 * s, 'p', 10, 2);
    put(b[0] - 6 * s, b[1] - 5 * s, 'r', 8, 1.4);
    put(b[0] + 6 * s, b[1] + 4 * s, 'b', 9, 1.4);
    put(b[0] - 1 * s, b[1] + 7 * s, 'b', 6, 1.2);
    put(b[0] + 2 * s, b[1] - 8 * s, 'm', 5, 1.1);
  }
  for (const t of T) {
    if (near(t.x, t.y, 5)) t.t = 'g';
    else if (near(t.x, t.y, 7) && t.t == 'g') t.t = 'd';
  }
  for (const t of T) {
    t.amt = AMT[t.t] || 0;
  }
  for (const t of T)
    if (t.t == 'w' || t.t == 'o') {
      for (const [a, b2] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const X = t.x + a,
          Y = t.y + b2;
        if (X >= 0 && Y >= 0 && X < n && Y < n && !['w', 'o'].includes(T[Y * n + X].t)) {
          t.shore = 1;
          break;
        }
      }
    }
  opt.deco = [];
  const cand = T.filter((t) => t.t == 'g' && !near(t.x, t.y, 13) && t.x < n - 3 && t.y < n - 3);
  for (let k = 0; k < Math.round(n / 14) && cand.length; k++) {
    const t = cand[Math.floor(R() * cand.length)];
    const ok = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ].every(([a, b2]) => {
      const q = T[(t.y + b2) * n + t.x + a];
      return q && q.t == 'g';
    });
    if (!ok) continue;
    for (const [a, b2] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      T[(t.y + b2) * n + t.x + a].t = 'h';
    opt.deco.push({ k: k % 3 == 2 ? 'ruin' : 'stupa', x: t.x, y: t.y, big: 0.8 + R() * 0.4 });
  }
  opt.stilts = T.filter((t) => (t.t == 'o' || t.t == 'w') && t.shore && R() < 0.06)
    .slice(0, 14)
    .map((t) => ({ x: t.x, y: t.y, ph: R() * 6 }));
  for (let r = 0; r < (opt.rot || 0); r++) {
    const T2 = new Array(n * n);
    for (const t of T) {
      const nx = n - 1 - t.y,
        ny = t.x;
      t.x = nx;
      t.y = ny;
      T2[ny * n + nx] = t;
    }
    for (let i = 0; i < n * n; i++) T[i] = T2[i];
    for (const o of opt.deco) {
      const nx = n - 2 - o.y,
        ny = o.x;
      o.x = nx;
      o.y = ny;
    }
    for (const o of opt.stilts) {
      const nx = n - 1 - o.y,
        ny = o.x;
      o.x = nx;
      o.y = ny;
    }
  }
  return T;
}
const rotPt = (n, x, y, r, s = 2) => {
  for (let k = 0; k < r; k++) {
    const nx = n - s - y,
      ny = x;
    x = nx;
    y = ny;
  }
  return [x, y];
};

export { rng, RESOF, AMT, BLOCK, genMap, rotPt };
