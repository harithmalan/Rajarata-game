import { rng, AMT, BLOCK } from './map.js';
import { G } from './core.js';
import { tellAll, bus } from './cmd.js';
import { isP, U, foe, ally, MAXP } from './data.js';
import { pName, distRect, hit, idx, inb, setTile, iso, clampI } from './sim.js';
import { AUD } from './audio.js';

/* ---------- worlds: the three large maps and their living events ---------- */
const WORLDS = {
  lanka: {
    name: 'Lanka',
    sub: 'The island itself. Hold the ancient cities',
    icon: 'landmark',
    tip: 'Hold the ancient cities: each one pays food and gems to your side',
    max: 8,
  },
  setu: {
    name: 'Rama Setu',
    sub: 'Two shores, one tidal causeway',
    icon: 'wave',
    tip: 'The tide covers the causeways: armies wade slowly at high tide',
    max: 8,
  },
  gini: {
    name: 'Gini Duwa',
    sub: 'Ring of gems around a volcano',
    icon: 'fire',
    tip: 'The volcano throws fire, and leaves gems where it lands',
    max: 8,
  },
};

/* coast of Sri Lanka as longitude, latitude */
const LK = [
  [80.25, 9.83],
  [80.55, 9.45],
  [80.82, 9.27],
  [80.95, 8.95],
  [81.23, 8.57],
  [81.38, 8.2],
  [81.55, 7.95],
  [81.72, 7.7],
  [81.85, 7.3],
  [81.89, 6.95],
  [81.78, 6.5],
  [81.5, 6.28],
  [81.12, 6.12],
  [80.8, 5.97],
  [80.59, 5.92],
  [80.22, 6.03],
  [80.05, 6.3],
  [79.95, 6.65],
  [79.85, 6.93],
  [79.82, 7.25],
  [79.79, 7.58],
  [79.72, 8.05],
  [79.78, 8.3],
  [79.93, 8.55],
  [79.9, 8.98],
  [80.1, 9.2],
  [80.12, 9.48],
  [79.87, 9.62],
  [79.88, 9.75],
  [80.05, 9.82],
];
const CITY = [
  ['Anuradhapura', 80.4, 8.33, 'stupa'],
  ['Polonnaruwa', 81, 7.97, 'stupa'],
  ['Kandy', 80.64, 7.32, 'stupa'],
  ['Kataragama', 81.33, 6.45, 'stupa'],
  ['Jaffna', 80.08, 9.65, 'ruin'],
  ['Sigiriya', 80.75, 7.93, 'ruin'],
];
const LSTART = {
  A: [80.38, 8.75],
  B: [81.05, 6.6],
  C: [80.15, 6.98],
  D: [81.5, 7.4],
  E: [80.98, 8.55],
  F: [80.1, 7.95],
  G: [80.42, 6.3],
  H: [80.38, 9.3],
};
const LORD = { 2: 'AB', 3: 'ADC', 4: 'ADBC', 5: 'AEDBC', 6: 'AEDBCF', 7: 'AEDBGCF', 8: 'HEDBGCFA' };
const geo = (lon, lat, n) => {
  const u = (lon - 80.65) * 0.275 * n,
    v = (7.88 - lat) * 0.29 * n,
    c = (n - 1) / 2;
  return [c + (u + v) / Math.SQRT2, c + (v - u) / Math.SQRT2];
};
const inPoly = (x, y, P2) => {
  let r = false;
  for (let i = 0, j = P2.length - 1; i < P2.length; j = i++) {
    const [a, b] = P2[i],
      [d, e] = P2[j];
    if (b > y != e > y && x < ((d - a) * (y - b)) / (e - b) + a) r = !r;
  }
  return r;
};

function genWorld(n, opt) {
  const R = rng(opt.seed),
    ph = Array.from({ length: 8 }, () => R() * 6.28),
    type = opt.type,
    cnt = opt.count || 2,
    c0 = (n - 1) / 2;
  const N1 = (x, y) =>
    Math.sin(x * 0.2 + ph[0]) * Math.cos(y * 0.17 + ph[1]) +
    0.6 * Math.sin((x + y) * 0.13 + ph[2]) +
    0.5 * Math.cos((x - y) * 0.16 + ph[3]);
  const jag = (x, y) => Math.sin(x * 0.55 + ph[4]) * Math.cos(y * 0.5 + ph[5]) + 0.6 * Math.sin((x + y) * 0.9 + ph[6]);
  const T = new Array(n * n),
    at2 = (x, y) => (x >= 0 && y >= 0 && x < n && y < n ? T[y * n + x] : null);
  const near2 = (L, x, y, r) => L.some((b) => Math.hypot(x - b[0], y - b[1]) < r);
  // 1. land mask
  let land,
    starts = [];
  if (type == 'lanka') {
    const P2 = LK.map(([a, b]) => geo(a, b, n));
    land = (x, y) => inPoly(x + jag(x, y) * 0.7, y + jag(y, x) * 0.7, P2);
    starts = [...LORD[cnt]].map((k) => geo(...LSTART[k], n));
  } else if (type == 'setu') {
    const uv = (x, y) => [(x - y) / Math.SQRT2 / n, (x + y - (n - 1)) / Math.SQRT2 / n];
    land = (x, y) => {
      const [u, s] = uv(x, y),
        e = Math.max(Math.abs(x - c0), Math.abs(y - c0)) / n + jag(x, y) * 0.008;
      return (
        (e < 0.455 && Math.abs(s) > 0.085 + jag(x, y) * 0.012 + 0.02 * Math.cos(u * 14 + ph[7])) ||
        [-0.3, 0, 0.3].some((f) => Math.hypot(u - f, s) < 0.036 + jag(x, y) * 0.004)
      );
    };
    const S = {
        1: [[0, 0.33]],
        2: [
          [-0.2, 0.26],
          [0.2, 0.26],
        ],
        3: [
          [-0.31, 0.2],
          [0, 0.4],
          [0.31, 0.2],
        ],
        4: [
          [-0.36, 0.19],
          [-0.13, 0.37],
          [0.13, 0.37],
          [0.36, 0.19],
        ],
      },
      top = Math.ceil(cnt / 2);
    const ps = (u, s) => [c0 + ((u + s) * n) / Math.SQRT2, c0 + ((s - u) * n) / Math.SQRT2];
    starts = [...S[top].map(([u, s]) => ps(u, -s)), ...S[cnt - top].map(([u, s]) => ps(u, s))];
  } else {
    land = (x, y) => Math.hypot(x - c0, y - c0) / n + jag(x, y) * 0.011 + 0.012 * N1(x, y) < 0.452;
    starts = Array.from({ length: cnt }, (_, i) => {
      const a = (i / cnt) * 6.2832 + ph[7];
      return [c0 + Math.cos(a) * 0.325 * n, c0 + Math.sin(a) * 0.325 * n];
    });
  }
  starts = starts.map(([x, y]) => [Math.round(x), Math.round(y)]);
  const sh = (opt.shift || 0) % 2 ? [...starts.slice(Math.ceil(cnt / 2)), ...starts.slice(0, Math.ceil(cnt / 2))] : starts;
  const bases = (opt.bases = sh.map((b) => [b[0], b[1], 1]));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const L = x > 1 && y > 1 && x < n - 2 && y < n - 2 && land(x, y);
      T[y * n + x] = { t: L ? 'g' : 'o', amt: 0, r: R(), x, y, sh: R() };
    }
  // a start position must always be dry
  for (const b of bases)
    for (const t of T)
      if (Math.hypot(t.x - b[0], t.y - b[1]) < 7.5 && t.x > 1 && t.y > 1 && t.x < n - 2 && t.y < n - 2) t.t = 'g';
  // 2. distance inland
  const D = new Int16Array(n * n).fill(99),
    Q = [];
  for (let i = 0; i < n * n; i++)
    if (T[i].t == 'o') {
      D[i] = 0;
      Q.push(i);
    }
  for (let h = 0; h < Q.length; h++) {
    const i = Q[h],
      x = i % n,
      y = (i - x) / n;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const X = x + a,
        Y = y + b,
        j = Y * n + X;
      if (X >= 0 && Y >= 0 && X < n && Y < n && D[j] > D[i] + 1) {
        D[j] = D[i] + 1;
        Q.push(j);
      }
    }
  }
  // 3. ground cover
  const hills =
      type == 'lanka'
        ? [
            [...geo(80.76, 7.02, n), 0.15 * n],
            [...geo(80.82, 7.5, n), 0.08 * n],
          ]
        : [],
    wet = type == 'lanka' ? geo(80.25, 6.55, n) : null;
  for (const t of T) {
    if (t.t != 'g') continue;
    const { x, y } = t,
      d = D[y * n + x],
      v = N1(x, y);
    if (d <= 1 || (d == 2 && R() < 0.6)) {
      t.t = R() < 0.14 ? 'p' : 's';
      continue;
    }
    let hill = 0;
    for (const [hx, hy, hr] of hills) hill = Math.max(hill, 1 - Math.hypot(x - hx, y - hy) / hr);
    hill = Math.max(0, hill);
    const wt = wet ? Math.max(0, 1 - Math.hypot(x - wet[0], y - wet[1]) / (0.22 * n)) : 0,
      q = R();
    if (v > 1.02 - 0.45 * hill - 0.35 * wt) t.t = 'j';
    else if (d <= 5 && q < 0.1) t.t = 'p';
    else if (v < -1.15 + 0.6 * hill && q < 0.5) t.t = 'r';
    else if (q < 0.006) t.t = 'b';
    else if (q < 0.0085 + 0.008 * hill) t.t = 'm';
    else if (type == 'gini' && Math.hypot(x - c0, y - c0) < 0.2 * n) t.t = 'd';
  }
  const spot = (cx, cy, r, ty, ok) => {
    for (const t of T) if (Math.hypot(t.x - cx, t.y - cy) < r + Math.sin(t.x * 1.3 + t.y) * 0.35 && ok(t)) t.t = ty;
  };
  const inland = (t) => t.t != 'o' && !near2(bases, t.x, t.y, 10);
  opt.deco = [];
  opt.sites = [];
  const putDeco = (k, x, y, big) => {
    x = Math.round(x);
    y = Math.round(y);
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      {
      const t = at2(x + a, y + b);
      if (!t) return;
      t.t = 'h';
    }
    opt.deco.push({ k, x, y, big });
  };
  if (type == 'lanka') {
    for (const [lo, la, r] of [
      [80.52, 8.1, 0.02],
      [81.08, 7.78, 0.03],
      [80.2, 8.5, 0.016],
      [81.28, 6.9, 0.018],
      [80.72, 8.35, 0.018],
      [80.9, 6.35, 0.016],
    ]) {
      const [x, y] = geo(lo, la, n);
      spot(x, y, r * n, 'w', inland);
    }
    // Mahaweli river, with fords
    const W2 = [
      [80.6, 7.18],
      [80.9, 7.25],
      [81.02, 7.5],
      [81.03, 7.75],
      [81.12, 8.1],
      [81.22, 8.5],
    ].map(([a, b]) => geo(a, b, n));
    let k = 0;
    for (let i = 1; i < W2.length; i++) {
      const [a, b] = W2[i - 1],
        [d, e] = W2[i],
        L = Math.hypot(d - a, e - b);
      for (let s = 0; s < L; s += 0.45, k += 0.45) {
        if (k % 9 < 2.8) continue;
        const x = Math.round(a + ((d - a) * s) / L),
          y = Math.round(b + ((e - b) * s) / L);
        for (const [p, q] of [
          [0, 0],
          [1, 0],
        ]) {
          const t = at2(x + p, y + q);
          if (t && inland(t)) t.t = 'w';
        }
      }
    }
    for (const [name, lo, la, kind] of CITY) {
      const [x, y] = geo(lo, la, n).map(Math.round);
      if (near2(bases, x, y, 9.5) || opt.sites.length >= (cnt <= 2 ? 5 : 6)) continue;
      spot(x + 0.5, y + 0.5, 4.2, 'g', (t) => t.t != 'o');
      putDeco(kind, x, y, 1);
      opt.sites.push({ x: x + 0.5, y: y + 0.5, name, team: 0, p: 0, by: 0 });
    }
  } else if (type == 'setu') {
    // sand bars that join the shores and the three islets
    for (const t of T) {
      const u = (t.x - t.y) / Math.SQRT2 / n,
        s = (t.x + t.y - (n - 1)) / Math.SQRT2 / n;
      if (
        t.t == 'o' &&
        Math.abs(s) < 0.16 &&
        [-0.3, 0, 0.3].some((f) => Math.abs(u - f + 0.01 * Math.sin(s * 60 + ph[1])) < 1.9 / n)
      )
        t.t = 'q';
    }
    for (const f of [-0.3, 0, 0.3]) {
      const x = Math.round(c0 + (f * n) / Math.SQRT2),
        y = Math.round(c0 - (f * n) / Math.SQRT2);
      for (const [a, b] of [
        [1, -1],
        [-1, 1],
        [2, -1],
        [-1, 2],
        [0, 0],
      ]) {
        const t = at2(x + a, y + b);
        if (t && t.t != 'o' && t.t != 'q') t.t = 'm';
      }
    }
    for (const s of [-0.5, 0.5]) spot(c0 + s * n * 0.62, c0 + s * n * 0.62, 0.03 * n, 'w', inland);
  } else {
    spot(c0, c0, 0.085 * n, 'v', () => true);
    opt.deco.push({ k: 'volcano', x: c0 - 0.5, y: c0 - 0.5, big: n / 84 });
    for (let i = 0; i < cnt * 2; i++) {
      const a = ((i + 0.5) / (cnt * 2)) * 6.2832 + ph[7],
        x = c0 + Math.cos(a) * 0.17 * n,
        y = c0 + Math.sin(a) * 0.17 * n;
      spot(x, y, 1.5, i % 2 ? 'r' : 'm', (t) => t.t != 'v');
    }
  }
  // 4. the same supplies for every kingdom, wherever they fit
  for (const b of bases) {
    const used = [];
    let a0 = R() * 6.28;
    for (const [ty, c, rad, dist] of [
      ['j', 22, 3, 8.5],
      ['j', 18, 2.6, 9.5],
      ['p', 9, 2, 9],
      ['r', 9, 1.8, 8],
      ['b', 10, 1.9, 7.4],
      ['b', 6, 1.5, 8.4],
      ['m', 6, 1.5, 9],
    ]) {
      let best = null,
        bs = -1;
      for (let i = 0; i < 32; i++) {
        const a = a0 + (i / 32) * 6.2832,
          x = b[0] + Math.cos(a) * dist,
          y = b[1] + Math.sin(a) * dist;
        if (near2(used, x, y, 4.6)) continue;
        let s = R() * 0.3;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const t = at2(Math.round(x) + dx, Math.round(y) + dy);
            if (t && !['o', 'w', 'q', 'h', 'v'].includes(t.t)) s++;
          }
        if (s > bs) {
          bs = s;
          best = [x, y];
        }
      }
      if (!best) continue;
      used.push(best);
      T.filter(
        (t) =>
          !['o', 'w', 'q', 'h', 'v'].includes(t.t) &&
          Math.hypot(t.x - b[0], t.y - b[1]) > 5.6 &&
          Math.hypot(t.x - best[0], t.y - best[1]) < rad + 2,
      )
        .sort((p, q) => Math.hypot(p.x - best[0], p.y - best[1]) - Math.hypot(q.x - best[0], q.y - best[1]))
        .slice(0, c)
        .forEach((t) => (t.t = ty));
    }
  }
  for (const t of T) {
    if (t.t == 'h') continue;
    if (near2(bases, t.x, t.y, 5)) t.t = 'g';
    else if (near2(bases, t.x, t.y, 6.6) && t.t == 'g') t.t = 'd';
  }
  if (type != 'lanka') {
    const cand = T.filter((t) => t.t == 'g' && !near2(bases, t.x, t.y, 12) && D[t.y * n + t.x] > 4);
    for (let k = 0; k < n / 22 && cand.length; k++) {
      const t = cand[Math.floor(R() * cand.length)];
      if (
        [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ].every(([a, b]) => at2(t.x + a, t.y + b)?.t == 'g')
      )
        putDeco(k % 2 ? 'ruin' : 'stupa', t.x, t.y, 0.75 + R() * 0.3);
    }
  }
  carvePaths(T, n, bases, opt.sites);
  for (const t of T) {
    t.amt = AMT[t.t] || 0;
    if (t.t == 'w' || t.t == 'o')
      for (const [a, b] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const q = at2(t.x + a, t.y + b);
        if (q && q.t != 'w' && q.t != 'o') {
          t.shore = 1;
          break;
        }
      }
  }
  opt.stilts = T.filter((t) => t.t == 'o' && t.shore && R() < 0.05)
    .slice(0, 14)
    .map((t) => ({ x: t.x, y: t.y, ph: R() * 6 }));
  return T;
}

/* every kingdom and city must be reachable on foot: open the cheapest way through if it is not */
function carvePaths(T, n, bases, sites) {
  const cost = (t) => (t == 'v' || t == 'h' ? 60 : t == 'o' || t == 'w' ? 14 : BLOCK.has(t) ? 9 : 0),
    src = bases[0][1] * n + bases[0][0];
  const dist = new Int32Array(n * n).fill(1e9),
    from = new Int32Array(n * n).fill(-1),
    B = [[src]];
  dist[src] = 0;
  for (let d = 0; d < B.length; d++) {
    const L = B[d];
    if (!L) continue;
    for (let h = 0; h < L.length; h++) {
      const i = L[h];
      if (dist[i] != d) continue;
      const x = i % n,
        y = (i - x) / n;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const X = x + a,
          Y = y + b;
        if (X < 1 || Y < 1 || X >= n - 1 || Y >= n - 1) continue;
        const j = Y * n + X,
          k = d + cost(T[j].t);
        if (k < dist[j]) {
          dist[j] = k;
          from[j] = i;
          (B[k] || (B[k] = [])).push(j);
        }
      }
    }
  }
  for (const g of [...bases.slice(1), ...sites.map((s) => [Math.round(s.x + 1.5), Math.round(s.y)])]) {
    let i = g[1] * n + g[0];
    while (i != src && i >= 0) {
      const t = T[i];
      if (BLOCK.has(t.t) && t.t != 'h') t.t = t.t == 'o' || t.t == 'w' ? 'q' : 'g';
      i = from[i];
    }
  }
}

/* ---------- living events ---------- */
const TIDE = 150; // seconds for one full tide
const tideAt = (t) => Math.max(0, Math.min(1, 0.5 - 1.6 * Math.cos((t / TIDE) * 6.2832)));
function worldTick(dt) {
  const mt = G.opt.map && G.opt.map.type;
  if (mt == 'setu') {
    const p = G.tide;
    G.tide = tideAt(G.t);
    if (p <= 0.5 && G.tide > 0.5)
      tellAll(() => [
        ['banner', 'wave', 'High tide: the causeways are under water', 1],
        ['feed', 'wave', 'High tide', 'bad'],
      ]);
    else if (p > 0.5 && G.tide <= 0.5)
      tellAll(() => [
        ['banner', 'wave', 'Low tide: the causeways are open'],
        ['feed', 'wave', 'Low tide'],
      ]);
  }
  if (mt == 'gini') volcanoTick(dt);
  if (G.sites.length) siteTick(dt);
}
function siteTick(dt) {
  G.siteT = (G.siteT || 0) - dt;
  if (G.siteT > 0) return;
  G.siteT = 0.5;
  for (const s of G.sites) {
    const c = {};
    for (const e of G.ents)
      if (
        e.kind == 'u' &&
        isP(e.team) &&
        !e.gar &&
        U[e.type].mil &&
        !U[e.type].air &&
        Math.abs(e.x - s.x) < 4 &&
        Math.abs(e.y - s.y) < 4
      )
        c[e.team] = (c[e.team] || 0) + 1;
    const ts = Object.keys(c).map(Number),
      sides = new Set(ts.map((t) => G.side[t]));
    if (sides.size == 1) {
      const t = ts.sort((a, b) => c[b] - c[a])[0];
      if (!s.team || foe(s.team, t)) {
        if (s.by && foe(s.by, t)) s.p = 0;
        s.by = t;
        s.p += 0.5 / 6;
        if (s.p >= 1) {
          const old = s.team;
          s.team = t;
          s.p = 0;
          s.by = 0;
          tellAll((h) =>
            [
              ['feed', 'landmark', (h == t ? 'You hold ' : pName(t) + ' holds ') + s.name, ally(h, t) ? '' : 'bad'],
              h == t && ['banner', 'landmark', s.name + ' is yours: +food, +gems'],
              old && ally(h, old) && ['banner', 'landmark', s.name + ' was taken!', 1],
            ].filter(Boolean),
          );
        }
      } else {
        s.p = 0;
        s.by = 0;
      }
    } else if (!sides.size && s.p > 0) {
      s.p = Math.max(0, s.p - 0.04);
      if (!s.p) s.by = 0;
    }
    if (s.team)
      for (let t = 1; t <= MAXP; t++)
        if ((G.pl.length ? G.pl.some((p) => p.team == t && !p.out) : t <= 2) && ally(t, s.team)) {
          G.res[t].gem += 0.22;
          G.res[t].food += 0.3;
          G.stats[t].gath.gem += 0.22;
          G.stats[t].gath.food += 0.3;
        }
  }
}
function volcanoTick(dt) {
  if (G.volT == null) G.volT = 170;
  G.volT -= dt;
  if (!G.volW && G.volT < 9) {
    G.volW = 1;
    tellAll(() => [
      ['banner', 'fire', 'The volcano is waking! Leave the centre', 1],
      ['feed', 'fire', 'Eruption soon', 'bad'],
      ['aud', 'alarm'],
    ]);
  }
  if (G.volT <= 0) {
    G.volT = 150 + Math.random() * 70;
    G.volW = 0;
    G.rocks = [];
    const c = G.n / 2;
    for (let i = 0; i < 14 + G.pl.length * 3; i++) {
      const a = Math.random() * 6.28,
        r = (0.1 + Math.random() * 0.15) * G.n;
      G.rocks.push({ x: c + Math.cos(a) * r, y: c + Math.sin(a) * r, t: G.t + 1 + Math.random() * 9 });
    }
    if (bus.fx)
      bus.fx(
        'rocks',
        G.rocks.map((k) => [+k.x.toFixed(1), +k.y.toFixed(1), +k.t.toFixed(1)]),
      );
  }
  if (G.rocks) {
    G.rocks = G.rocks.filter((k) => {
      if (G.t < k.t) return true;
      rockFx(k);
      for (const e of G.ents.slice())
        if (e.hp > 0) {
          const d = e.kind == 'b' ? distRect(k, e) : Math.hypot(e.x - k.x, e.y - k.y);
          if (d < 1.5) hit(e, e.kind == 'b' ? 110 : 65, null);
        }
      const x = Math.round(k.x),
        y = Math.round(k.y),
        i = idx(x, y);
      if (
        inb(x, y) &&
        ['g', 'd', 'x'].includes(G.tiles[i].t) &&
        !G.occ[i] &&
        Math.random() < 0.4 &&
        !G.ents.some((e) => e.kind == 'u' && Math.round(e.x) == x && Math.round(e.y) == y)
      )
        setTile(i, 'm', 120);
      return false;
    });
    if (!G.rocks.length) G.rocks = null;
  }
}
function rockFx(k) {
  const [ix, iy] = iso(k.x, k.y);
  G.fx.push({ k: 'boom', x: ix, y: iy, l: 0.6 });
  for (let q = 0; q < 10; q++)
    G.fx.push({
      k: 'smoke',
      x: ix + (Math.random() - 0.5) * 24,
      y: iy - 6,
      vx: (Math.random() - 0.5) * 30,
      vy: -18 - Math.random() * 20,
      l: 1.2,
      r: 4 + Math.random() * 4,
    });
  if (!G.demo && G.vis[idx(clampI(k.x), clampI(k.y))]) AUD.boom();
}

export { WORLDS, genWorld, tideAt, worldTick, rockFx };
