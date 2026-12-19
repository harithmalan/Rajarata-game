import { bldSprite, decoSprite, spriteAt } from './sprites.js';
import { kindSprite, unitSprite, critSprite, stiltSprite, feet, tall } from './units.js';
import { TW, TH, c, G } from './core.js';
import { STY, BL, nightF, tcol, alive, tdark, U } from './data.js';
import { iso, idx, ecx, ecy, garCount } from './sim.js';
import { AMT } from './map.js';

/* ---------- drawing primitives ---------- */
let OX = 0,
  OY = 0;
const P = (u, v, z) => [OX + ((u - v) * TW) / 2, OY + ((u + v) * TH) / 2 - z];
const at = (ix, iy, u = 0, v = 0) => {
  OX = ix + ((u - v) * TW) / 2;
  OY = iy + ((u + v) * TH) / 2;
};
function poly(pts, f) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  c.fillStyle = f;
  c.fill();
}
function ell(x, y, rx, ry, f) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, 7);
  c.fillStyle = f;
  c.fill();
}
function box(a, b, h, top, l, r, z0 = 0) {
  poly([P(-a, b, z0), P(a, b, z0), P(a, b, h), P(-a, b, h)], l);
  poly([P(a, b, z0), P(a, -b, z0), P(a, -b, h), P(a, b, h)], r);
  poly([P(-a, -b, h), P(a, -b, h), P(a, b, h), P(-a, b, h)], top);
}
function gable(a, b, h, rh, front, back, gab) {
  poly([P(-a, -b, h), P(a, -b, h), P(a, 0, h + rh), P(-a, 0, h + rh)], back);
  poly([P(a, -b, h), P(a, b, h), P(a, 0, h + rh)], gab);
  poly([P(-a, b, h), P(a, b, h), P(a, 0, h + rh), P(-a, 0, h + rh)], front);
}
function hip(a, b, h, rh, cf, cb, ce) {
  const z = h + rh;
  if (a >= b) {
    const k = b * 0.95,
      r1 = P(-a + k, 0, z),
      r2 = P(a - k, 0, z);
    poly([P(-a, -b, h), P(a, -b, h), r2, r1], cb);
    poly([P(a, -b, h), P(a, b, h), r2], ce);
    poly([P(-a, b, h), P(a, b, h), r2, r1], cf);
  } else {
    const k = a * 0.95,
      r1 = P(0, -b + k, z),
      r2 = P(0, b - k, z);
    poly([P(-a, -b, h), P(-a, b, h), r2, r1], cb);
    poly([P(-a, b, h), P(a, b, h), r2], cf);
    poly([P(a, -b, h), P(a, b, h), r2, r1], ce);
  }
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16),
    f = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function mix(a, b, t) {
  const A = parseInt(a.slice(1), 16),
    B2 = parseInt(b.slice(1), 16),
    ch = (s) => Math.round(((A >> s) & 255) * (1 - t) + ((B2 >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
function flag(x, y, h, col, time) {
  c.strokeStyle = '#5a4a38';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - h);
  c.stroke();
  const w = Math.sin(time * 5 + x) * 2;
  poly(
    [
      [x, y - h],
      [x + 13, y - h + 3 + w * 0.3],
      [x + 12 + w * 0.5, y - h + 7],
      [x, y - h + 8],
    ],
    col,
  );
}
function line(x0, y0, x1, y1, col, w) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
}

/* ---------- era styles ---------- */
const SP = {
  anc: { w: '#f1ebdd', wl: '#e4dac4', wr: '#c9bea5', base: '#a49d8e', rf: '#bb5a30', rb: '#914222', roof: 'hip', win: '#3b2f22' },
  pol: { w: '#c96e48', wl: '#b9623e', wr: '#9b4e31', base: '#918a7d', rf: '#a04828', rb: '#78341c', roof: 'hip', win: '#3b2a20' },
  kan: {
    w: '#f5f1e8',
    wl: '#e8e2d4',
    wr: '#cec6b3',
    base: '#7d6c57',
    rf: '#7f3d27',
    rb: '#5d2a19',
    roof: 'tier',
    win: '#5b3a24',
  },
  col: {
    w: '#f2dc9e',
    wl: '#e6cf8e',
    wr: '#cbb374',
    base: '#918a7d',
    rf: '#c6532e',
    rb: '#9a3c1d',
    roof: 'gable',
    win: '#2f6a48',
  },
  mod: {
    w: '#e7ebee',
    wl: '#d6dbde',
    wr: '#babfc4',
    base: '#7f878d',
    rf: '#a9b2b8',
    rb: '#8c959b',
    roof: 'flat',
    win: '#6fa8d6',
  },
  fut: {
    w: '#f7fafc',
    wl: '#e6edf2',
    wr: '#cad5dd',
    base: '#b5c1c9',
    rf: '#ffffff',
    rb: '#e0e8ee',
    roof: 'dome',
    win: '#47e3ff',
  },
};
const THATCH = {
  w: '#d8b07a',
  wl: '#cba26c',
  wr: '#ab8452',
  base: '#9c8a6a',
  rf: '#caa75c',
  rb: '#a8873f',
  roof: 'hip',
  win: '#4a3524',
};
const styleOf = (b) => STY[G && G.era ? G.era[b.team] : 1];
function bldg(a, b, h, S, o = {}) {
  box(a + 0.05, b + 0.05, 3, S.base, shade('#' + 'a49d8e', -10), shade('#' + 'a49d8e', -30));
  box(a, b, h, S.w, S.wl, S.wr, 3);
  const nw = o.nw || Math.max(1, Math.round(a * 4.5)),
    ww = Math.min(0.12, (a * 1.6) / nw / 2);
  for (let i = 0; i < nw; i++) {
    const u = -a + ((i + 0.5) * (2 * a)) / nw;
    if (o.door && i == Math.floor(nw / 2)) continue;
    poly([P(u - ww, b, h * 0.42), P(u + ww, b, h * 0.42), P(u + ww, b, h * 0.76), P(u - ww, b, h * 0.76)], S.win);
  }
  const nr = Math.max(1, Math.round(b * 3.5));
  for (let i = 0; i < nr; i++) {
    const v = -b + ((i + 0.5) * (2 * b)) / nr;
    poly([P(a, v - ww, h * 0.42), P(a, v + ww, h * 0.42), P(a, v + ww, h * 0.76), P(a, v - ww, h * 0.76)], S.win);
  }
  if (o.door !== false) {
    const u = 0;
    poly(
      [P(u - 0.07, b, 3), P(u + 0.07, b, 3), P(u + 0.07, b, h * 0.62), P(u - 0.07, b, h * 0.62)],
      shade(S.win.length == 7 ? S.win : '#3b2f22', -10),
    );
  }
  const rk = o.roof || S.roof,
    rh = o.rh || Math.min(18, (a + b) * 13);
  if (rk == 'hip') hip(a + 0.08, b + 0.08, h, rh, S.rf, S.rb, shade(S.rf.length == 7 ? S.rf : '#bb5a30', -18));
  else if (rk == 'tier') {
    hip(a + 0.12, b + 0.12, h, rh * 0.42, S.rf, S.rb, shade(S.rf, -18));
    const z = h + rh * 0.3;
    box(a * 0.55, b * 0.55, z + 7, S.w, S.wl, S.wr, z);
    hip(a * 0.62, b * 0.62, z + 7, rh * 0.62, S.rf, S.rb, shade(S.rf, -18));
  } else if (rk == 'gable') {
    gable(a + 0.08, b + 0.12, h, rh, S.rf, S.rb, S.wl);
    for (let i = 0; i <= 3; i++) {
      const u = -a + (i * (2 * a)) / 3;
      const [x, y] = P(u, b + 0.22, 0);
      c.fillStyle = '#fff';
      c.fillRect(x - 1.2, y - h + 2, 2.4, h - 2);
    }
    poly([P(-a, b, h - 2), P(a, b, h - 2), P(a, b + 0.24, h - 4), P(-a, b + 0.24, h - 4)], S.rf);
  } else if (rk == 'flat') {
    poly([P(-a - 0.03, -b - 0.03, h), P(a + 0.03, -b - 0.03, h), P(a + 0.03, b + 0.03, h), P(-a - 0.03, b + 0.03, h)], S.rf);
    box(a, b, h + 3, S.rb, S.rb, shade('#8c959b', -15), h);
    const [x, y] = P(-a * 0.4, -b * 0.3, h + 3);
    c.fillStyle = '#5f6b73';
    c.fillRect(x - 5, y - 9, 10, 9);
    ell(x, y - 9, 5, 2, '#7d8990');
  } else if (rk == 'dome') {
    const [x, y] = P(0, 0, h),
      rx = (a + b) * TW * 0.34,
      g = c.createLinearGradient(x - rx, y - rx, x + rx, y);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#c9d8e2');
    c.beginPath();
    c.ellipse(x, y, rx, rx * 0.85, 0, Math.PI, 0);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(71,227,255,.9)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(x, y, rx, rx * 0.3, 0, 0, Math.PI);
    c.stroke();
    ell(x, y - rx * 0.85 + 2, 3, 3, '#47e3ff');
  }
}

const eg2 = (b) => EG(G.era[b.team] || 1);
const aaAng = (a) => {
  if (a > 0) a = Math.abs(a) < 1.57 ? -0.35 : -2.8;
  return Math.max(-2.8, Math.min(-0.35, a));
};
function drawTruckBody(eg, tc, time, lg, mv) {
  const hov = eg >= 4;
  if (hov) {
    c.globalAlpha = 0.45 + 0.2 * Math.sin(time * 7);
    ell(0, 1, 16, 4, '#47e3ff');
    c.globalAlpha = 1;
  } else ell(0, 2, 16, 4.5, 'rgba(0,0,0,.28)');
  const by = hov ? -6 - Math.sin(time * 3) : 0,
    body = hov ? '#eef3f6' : '#5d6b55',
    dk = hov ? '#c9d5dd' : '#4a5644';
  if (!hov)
    for (const x of [-9, -2, 8]) {
      ell(x, -2, 3.6, 3.6, '#1f1f1f');
      ell(x, -2, 1.4, 1.4, '#777');
    }
  poly(
    [
      [-14, -4 + by],
      [12, -4 + by],
      [14, -10 + by],
      [-14, -10 + by],
    ],
    dk,
  );
  poly(
    [
      [-14, -10 + by],
      [6, -10 + by],
      [6, -17 + by],
      [-13, -17 + by],
    ],
    body,
  );
  poly(
    [
      [6, -10 + by],
      [14, -10 + by],
      [12, -16 + by],
      [6, -16 + by],
    ],
    body,
  );
  poly(
    [
      [7, -11 + by],
      [12, -11 + by],
      [11, -15 + by],
      [7, -15 + by],
    ],
    hov ? '#47e3ff' : '#9fc4d6',
  );
  c.fillStyle = tc;
  c.fillRect(-13, -14 + by, 18, 2.4);
  c.fillStyle = hov ? '#cfd9e0' : '#3f4a3a';
  c.fillRect(-6, -21 + by, 7, 4);
  c.save();
  c.translate(0, -19.5 + by);
  c.fillStyle = hov ? '#47e3ff' : '#2a2a2a';
  c.fillRect(0, -1, 13 - lg, 2);
  c.restore();
  if (lg > 0.5) {
    ell(14 - lg, -19.5 + by, 3, 2, '#ffe28a');
  }
}
function drawTankBody(eg, tc, time, lg, mv) {
  const hov = eg >= 4;
  if (hov) {
    c.globalAlpha = 0.45 + 0.2 * Math.sin(time * 6);
    ell(0, 1, 19, 5, '#47e3ff');
    c.globalAlpha = 1;
  } else ell(0, 2, 19, 5, 'rgba(0,0,0,.3)');
  const by = hov ? -6 - Math.sin(time * 2.5) : 0,
    body = hov ? '#eef3f6' : '#6a7560',
    dk = hov ? '#c9d5dd' : '#4c5546';
  if (!hov) {
    poly(
      [
        [-17, 0],
        [15, 0],
        [18, -6],
        [-19, -6],
      ],
      '#2a2a2a',
    );
    for (let i = 0; i < 7; i++) ell(-14 + i * 4.8, -3, 2, 2, '#555');
    const tr = (time * (mv ? 20 : 0)) % 4;
    c.strokeStyle = '#444';
    c.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      const x = -18 + i * 4 + tr;
      c.beginPath();
      c.moveTo(x, -6);
      c.lineTo(x, -5);
      c.stroke();
    }
  }
  poly(
    [
      [-17, -6 + by],
      [16, -6 + by],
      [13, -12 + by],
      [-15, -12 + by],
    ],
    body,
  );
  poly(
    [
      [-17, -6 + by],
      [16, -6 + by],
      [16, -7.5 + by],
      [-17, -7.5 + by],
    ],
    dk,
  );
  c.fillStyle = tc;
  c.fillRect(-14, -11 + by, 6, 2.6);
  ell(-1, -14 + by, 8, 4.5, hov ? '#f4f8fb' : '#5a6552');
  ell(-1, -15.5 + by, 6, 3, hov ? '#ffffff' : '#6f7a65');
  c.save();
  c.translate(4 - lg * 1.5, -15 + by);
  c.fillStyle = hov ? '#e6eef3' : '#3f4739';
  c.fillRect(0, -1.4, 19, 2.8);
  c.fillRect(17, -2, 3, 4);
  if (hov) {
    c.fillStyle = '#47e3ff';
    c.fillRect(4, -0.6, 14, 1.2);
  }
  c.restore();
  if (lg > 0.6) {
    ell(24, -15 + by, 4, 3, hov ? '#bff6ff' : '#ffd27a');
  }
}
function drawHeli(eg, tc, time, lg, flying) {
  const drone = eg >= 4,
    alt = flying ? -30 - Math.sin(time * 2) * 2 : -2;
  if (flying) {
    c.globalAlpha = 0.25;
    ell(0, 2, 13, 4, '#000');
    c.globalAlpha = 1;
  }
  c.save();
  c.translate(0, alt);
  if (drone) {
    c.fillStyle = '#eef3f6';
    c.fillRect(-7, -5, 14, 5);
    ell(0, -5, 6, 3, '#ffffff');
    for (const [x, y] of [
      [-11, -6],
      [11, -6],
      [-8, -9],
      [8, -9],
    ]) {
      line(0, -4, x, y, '#cfd9e0', 1.4);
      c.globalAlpha = 0.5;
      ell(x, y, 6, 1.6, '#47e3ff');
      c.globalAlpha = 1;
    }
    c.fillStyle = tc;
    c.fillRect(-4, -3, 8, 1.6);
    ell(4, -1, 1.5, 1.5, '#47e3ff');
  } else {
    const body = eg >= 3 ? '#5d6b55' : '#6a7560';
    ell(-1, -8, 10, 6, body);
    poly(
      [
        [-8, -10],
        [-26, -11],
        [-26, -8],
        [-8, -6],
      ],
      body,
    );
    c.fillStyle = tc;
    c.fillRect(-20, -11, 6, 2.2);
    ell(5, -9, 5, 3.6, '#9fc4d6');
    line(-26, -12, -26, -6, '#333', 1);
    c.globalAlpha = 0.6;
    ell(-26, -9, 1, 4 + Math.sin(time * 40) * 2, '#444');
    c.globalAlpha = 1;
    line(-6, -1, 8, -1, '#333', 1.4);
    line(-4, -6, -4, -1, '#333', 1);
    line(5, -6, 5, -1, '#333', 1);
    line(0, -14, 0, -17, '#333', 1.6);
    const r = time * 30;
    c.strokeStyle = 'rgba(40,40,40,.55)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(Math.cos(r) * 22, -17 + Math.sin(r) * 3);
    c.lineTo(-Math.cos(r) * 22, -17 - Math.sin(r) * 3);
    c.moveTo(Math.cos(r + 1.57) * 22, -17 + Math.sin(r + 1.57) * 3);
    c.lineTo(-Math.cos(r + 1.57) * 22, -17 - Math.sin(r + 1.57) * 3);
    c.stroke();
    c.globalAlpha = 0.12;
    ell(0, -17, 22, 3.5, '#333');
    c.globalAlpha = 1;
    c.fillStyle = '#2a2a2a';
    c.fillRect(6, -4, 7 - lg, 1.6);
  }
  c.restore();
}
function lvDecor(b, ix, iy, time) {
  const lv = b.lv || 1;
  if (lv < 2 || !b.done) return;
  const d = BL[b.type],
    s = b.s,
    a = s * 0.5 - 0.05,
    st = styleOf(b),
    old = st == 'anc' || st == 'pol' || st == 'kan',
    nf = nightF();
  at(ix, iy);
  if (d.flat || d.wall) {
    for (const [u, v] of [
      [a, a],
      [-a, a],
      [a, -a],
    ].slice(0, lv)) {
      const [x, y] = P(u, v, 0);
      line(x, y, x, y - (d.wall ? 26 : 18), '#b0822a', 1.6);
      poly(
        [
          [x, y - (d.wall ? 26 : 18)],
          [x + 9, y - (d.wall ? 23 : 15)],
          [x, y - (d.wall ? 20 : 12)],
        ],
        lv == 3 ? '#d8b257' : tcol(b.team),
      );
      ell(x, y - (d.wall ? 27 : 19), 1.6, 1.6, '#f2d68a');
    }
    return;
  }
  const sp = bldSprite(b),
    top = sp ? -sp.oy : LMH[b.type] || s * 20 + 14,
    ty = iy - top - (sp && sp.fx != null && sp.fy - 26 < sp.oy ? 18 : 6);
  // team banners on poles beside the entrance
  for (const [u, v] of lv >= 3
    ? [
        [-a * 0.62, a + 0.16],
        [a * 0.62, a + 0.16],
        [a + 0.16, -a * 0.1],
      ]
    : [
        [-a * 0.62, a + 0.16],
        [a * 0.62, a + 0.16],
      ]) {
    const [x, y] = P(u, v, 0),
      h = 27,
      w = Math.sin(time * 2.6 + u * 5) * 1.4;
    c.globalAlpha = 0.25;
    line(x, y, x + 18, y - 5, '#0a1408', 1.6);
    c.globalAlpha = 1;
    line(x, y, x, y - h, '#7a5a34', 1.5);
    line(x - 5, y - h + 2, x + 5, y - h + 2, '#d8b257', 1.4);
    ell(x, y - h - 1, 1.7, 1.7, '#f2d68a');
    poly(
      [
        [x - 4.4, y - h + 2.6],
        [x + 4.4, y - h + 2.6],
        [x + 4.4 + w, y - h + 15],
        [x + w, y - h + 19],
        [x - 4.4 + w, y - h + 15],
      ],
      tcol(b.team),
    );
    poly(
      [
        [x - 4.4, y - h + 2.6],
        [x - 2, y - h + 2.6],
        [x - 2 + w, y - h + 17],
        [x - 4.4 + w, y - h + 15],
      ],
      'rgba(255,255,255,.2)',
    );
    ell(x + w * 0.5, y - h + 9, 1.8, 1.8, '#f2d68a');
  }
  for (let i = 0; i < lv - 1; i++) {
    const x = ix + (i - (lv - 2) / 2) * 11;
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 2.1 : 4.8,
        t = (k * Math.PI) / 5 - Math.PI / 2;
      c.lineTo(x + Math.cos(t) * r, ty + Math.sin(t) * r);
    }
    c.closePath();
    c.fillStyle = '#ffd65a';
    c.strokeStyle = '#8a6420';
    c.lineWidth = 1;
    c.fill();
    c.stroke();
  }
}
const LMH = {
  palace: 52,
  house: 24,
  store: 30,
  barracks: 40,
  stable: 22,
  tower: 62,
  heal: 28,
  market: 32,
  foundry: 40,
  school: 36,
  builder: 22,
  hospital: 38,
  garage: 34,
  airfield: 40,
  aa: 22,
  bastion: 34,
  bunker: 22,
  dome: 44,
  fishhut: 28,
  shrine: 28,
  kpalace: 60,
  indhall: 64,
  sigiriya: 118,
  lighthouse: 130,
  lotus: 200,
  spire: 250,
  ninearch: 44,
};
/* ---------- terrain ---------- */
const TC = {
  g: ['#80c050', '#7aba4b', '#88c758', '#74b447'],
  d: ['#cf7c46', '#c77542', '#d6844d', '#c06d3d'],
  s: ['#ecdba6', '#e7d59e', '#f0e1b0', '#e3d197'],
  x: ['#80c050', '#7aba4b', '#88c758', '#74b447'],
  j: ['#4e9a3f', '#4a943b', '#53a044', '#478f39'],
  p: ['#86c556', '#7fbe50', '#8ccb5c', '#7ab84c'],
  r: ['#9fa18f', '#a3a593', '#9a9c8a', '#a7a997'],
  m: ['#b07a4e', '#a9744a', '#b58052', '#a46f45'],
  b: ['#7cbf4e', '#78b94a', '#82c454', '#74b447'],
};
function drawTile(t, time) {
  const [ix, iy] = iso(t.x, t.y),
    hw = TW / 2,
    hh = TH / 2;
  let top;
  if (t.t == 'w') top = '#4db1c8';
  else if (t.t == 'o') top = (t.x + t.y) % 2 ? '#2a85ad' : '#2b88b0';
  else top = (TC[t.t] || TC.g)[Math.floor(t.sh * 4)];
  if (t.t == 'p' && G.tiles[idx(t.x, t.y)] && t.r < 0.5 && (t.x < 4 || t.y < 4 || t.x > G.n - 5 || t.y > G.n - 5)) top = TC.s[0];
  c.beginPath();
  c.moveTo(ix, iy - hh - 0.5);
  c.lineTo(ix + hw + 0.5, iy);
  c.lineTo(ix, iy + hh + 0.5);
  c.lineTo(ix - hw - 0.5, iy);
  c.closePath();
  c.fillStyle = top;
  c.fill();
  if (t.t == 'w' || t.t == 'o') {
    const o = Math.sin(time * 1.6 + t.r * 9) * 6;
    c.strokeStyle = 'rgba(255,255,255,' + (t.t == 'o' ? 0.25 : 0.4) + ')';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(ix - 10 + o, iy - 2);
    c.lineTo(ix - 2 + o, iy + 2);
    c.moveTo(ix + 4 - o, iy - 6);
    c.lineTo(ix + 10 - o, iy - 3);
    c.stroke();
    if (t.shore) {
      c.strokeStyle = 'rgba(255,255,255,' + (0.45 + 0.25 * Math.sin(time * 2 + t.r * 6)) + ')';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(ix - hw * 0.7, iy - hh * 0.3);
      c.lineTo(ix, iy - hh * 0.75);
      c.lineTo(ix + hw * 0.7, iy - hh * 0.3);
      c.stroke();
    }
  } else if ((t.t == 'g' || t.t == 'x') && t.r < 0.3) {
    c.strokeStyle = 'rgba(40,100,30,.45)';
    c.lineWidth = 1.2;
    const a = (t.r - 0.15) * 90,
      b = (t.sh - 0.5) * 12;
    c.beginPath();
    c.moveTo(ix + a, iy + b);
    c.lineTo(ix + a - 2, iy + b - 4);
    c.moveTo(ix + a + 3, iy + b);
    c.lineTo(ix + a + 4, iy + b - 4);
    c.stroke();
    if (t.r < 0.06) {
      ell(ix + a + 8, iy + b - 2, 1.8, 1.8, t.sh < 0.5 ? '#f4e04d' : '#f28ab0');
    }
  } else if (t.t == 'd' && t.r < 0.25) {
    ell(ix + (t.r - 0.12) * 80, iy + (t.sh - 0.5) * 10, 2.5, 1.2, 'rgba(120,50,20,.35)');
  } else if (t.t == 's' && t.r < 0.12) {
    ell(ix + (t.r - 0.06) * 150, iy + (t.sh - 0.5) * 10, 2, 1.2, '#fff7e0');
  }
  if (t.t == 'x') {
    ell(ix, iy, 5, 2.5, '#6b4a2f');
    ell(ix, iy - 1.5, 4, 2, '#b08a5e');
  }
}
function drawRes(t, time) {
  const [ix, iy] = iso(t.x, t.y),
    k = 0.6 + 0.4 * Math.min(1, t.amt / (AMT[t.t] * 0.5));
  if (t.t == 'j') {
    for (const [u, v, s] of [
      [-0.2, -0.22, 1],
      [0.22, -0.06, 0.85],
      [-0.04, 0.22, 1.05],
    ]) {
      at(ix, iy, u, v);
      const q = s * k,
        x = OX,
        y = OY;
      ell(x + 3, y + 1, 10 * q, 4.5 * q, 'rgba(0,0,0,.2)');
      c.fillStyle = '#5d4027';
      c.fillRect(x - 1.6, y - 12 * q, 3.2, 12 * q);
      ell(x, y - 17 * q, 11 * q, 8 * q, '#2e6c33');
      ell(x - 3 * q, y - 21 * q, 8 * q, 6 * q, '#3f8a3f');
      ell(x + 3 * q, y - 23 * q, 6 * q, 4.5 * q, '#58a84a');
      ell(x - 4 * q, y - 25 * q, 3.5 * q, 2.5 * q, '#7cc461');
    }
  } else if (t.t == 'p') {
    for (const [u, v, s, lean] of [
      [-0.15, -0.1, 1, 0.5],
      [0.18, 0.15, 0.85, -0.4],
    ]) {
      at(ix, iy, u, v);
      const q = s * k,
        x = OX,
        y = OY;
      ell(x + 6, y + 1, 9 * q, 3.5 * q, 'rgba(0,0,0,.18)');
      const tx = x + lean * 12 * q,
        ty = y - 36 * q;
      c.strokeStyle = '#8a6a45';
      c.lineWidth = 3 * q;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + lean * 2, y - 20 * q, tx, ty);
      c.stroke();
      c.strokeStyle = 'rgba(60,40,20,.35)';
      c.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const f = i / 6,
          px = x + (tx - x) * f * f + lean * 2 * f * (1 - f) * 2,
          py = y + (ty - y) * f;
        c.beginPath();
        c.moveTo(px - 1.5 * q, py);
        c.lineTo(px + 1.5 * q, py);
        c.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + Math.sin(time * 0.8 + t.r * 6) * 0.06,
          L = 15 * q,
          ex = tx + Math.cos(a) * L,
          ey = ty + Math.sin(a) * L * 0.5 + 6 * q;
        c.strokeStyle = i % 2 ? '#2f8a3a' : '#45a84a';
        c.lineWidth = 3.2 * q;
        c.beginPath();
        c.moveTo(tx, ty);
        c.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.3 - 4 * q, ex, ey);
        c.stroke();
      }
      ell(tx - 2 * q, ty + 3 * q, 2.4 * q, 2.4 * q, '#7a5a2a');
      ell(tx + 2 * q, ty + 3.5 * q, 2.4 * q, 2.4 * q, '#6a4a22');
    }
  } else if (t.t == 'r') {
    ell(ix - 6, iy + 1, 12 * k, 7 * k, '#7d776b');
    ell(ix - 7, iy - 3 * k, 11 * k, 7.5 * k, '#aaa392');
    ell(ix + 8, iy + 3, 9 * k, 5 * k, '#7d776b');
    ell(ix + 7, iy, 8 * k, 5.5 * k, '#bdb6a5');
    ell(ix - 9, iy - 6 * k, 4 * k, 2.2 * k, '#dcd6c8');
    ell(ix + 5, iy - 2 * k, 3 * k, 1.6 * k, '#d6d0c2');
  } else if (t.t == 'm') {
    at(ix, iy);
    poly([P(-0.28, -0.2, 0), P(0.28, -0.2, 0), P(0.28, 0.25, 0), P(-0.28, 0.25, 0)], '#4a3524');
    poly([P(-0.2, -0.14, 0), P(0.2, -0.14, 0), P(0.2, 0.18, 0), P(-0.2, 0.18, 0)], '#2e2116');
    for (const [u, v] of [
      [-0.3, 0.27],
      [0.3, 0.27],
      [0.3, -0.22],
      [-0.3, -0.22],
    ]) {
      const [x, y] = P(u, v, 0);
      c.fillStyle = '#6b4a2f';
      c.fillRect(x - 1.2, y - 18, 2.4, 18);
    }
    hip(0.36, 0.3, 18, 8, '#c9a55b', '#a8873f', '#b8964c');
    const sp = Math.sin(time * 3 + t.r * 9);
    for (const [u, v, s] of [
      [-0.1, 0.05, 1],
      [0.08, -0.05, 0.8],
      [0.15, 0.12, 0.6],
    ]) {
      const [x, y] = P(u, v, 1);
      c.fillStyle = `rgba(80,150,255,${0.6 + 0.4 * sp * s})`;
      poly(
        [
          [x, y - 3],
          [x + 2.5, y],
          [x, y + 2],
          [x - 2.5, y],
        ],
        '#3d7fe6',
      );
      c.fillStyle = '#fff';
      c.fillRect(x - 0.6, y - 1.5, 1.2, 1.2);
    }
  } else if (t.t == 'b') {
    for (const [u, v, s] of [
      [-0.2, -0.12, 1],
      [0.2, 0.05, 0.9],
      [0, 0.25, 0.8],
    ]) {
      at(ix, iy, u, v);
      const q = s * k,
        x = OX,
        y = OY;
      ell(x + 2, y + 1, 8 * q, 3 * q, 'rgba(0,0,0,.18)');
      c.fillStyle = '#7a8a3a';
      c.fillRect(x - 1.5, y - 12 * q, 3, 12 * q);
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.6 + Math.sin(time + t.r * 5 + i) * 0.05;
        c.save();
        c.translate(x, y - 12 * q);
        c.rotate(a);
        ell(7 * q, 0, 8 * q, 2.6 * q, i % 2 ? '#5cae45' : '#73c254');
        c.restore();
      }
      ell(x + 3 * q, y - 9 * q, 2.5 * q, 3.5 * q, '#f0cf3a');
    }
  }
}

/* ---------- buildings ---------- */
function scaffold(a, b, p) {
  c.strokeStyle = '#7a5a3a';
  c.lineWidth = 1.8;
  for (const [u, v] of [
    [-a, b],
    [a, b],
    [a, -b],
  ]) {
    const [x, y] = P(u, v, 0);
    line(x, y, x, y - 24, '#7a5a3a', 1.8);
  }
  const [x1, y1] = P(-a, b, 18),
    [x2, y2] = P(a, b, 18),
    [x3, y3] = P(a, -b, 18);
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.lineTo(x3, y3);
  c.stroke();
}
/* a rendered model: rises behind its scaffold while it is being built */
/* what moves on top of a finished picture: water, fire, dancers, the gun of the missile battery */
function extras(b, ix, iy, time) {
  at(ix, iy);
  if (b.type == 'wewa' || b.type == 'samudra') {
    const R = b.s * 0.3;
    c.strokeStyle = 'rgba(235,250,255,.38)';
    c.lineWidth = 1.2;
    for (let i = 0; i < b.s * 3; i++) {
      const a = i * 2.4,
        k = R * (0.25 + 0.75 * ((i * 0.37) % 1)) * 1.1,
        [x, y] = P(Math.cos(a) * k, Math.sin(a) * k, 0),
        o = Math.sin(time * 1.2 + i * 1.7) * 5;
      c.beginPath();
      c.moveTo(x - 8 + o, y);
      c.quadraticCurveTo(x - 4 + o, y - 2, x + o, y);
      c.quadraticCurveTo(x + 4 + o, y + 2, x + 8 + o, y);
      c.stroke();
    }
  } else if (b.type == 'shrine') {
    const fl = Math.sin(time * 12) * 2;
    c.globalAlpha = 0.25 + 0.2 * nightF();
    ell(ix, iy - 6, 34 + fl, 20, '#ff9a2a');
    c.globalAlpha = 1;
    for (const [dx, h, col] of [
      [-4, 15, '#ff7a1e'],
      [4, 17, '#ff8f24'],
      [0, 22, '#ffb02e'],
      [0, 13, '#ffe27a'],
    ]) {
      const w = Math.sin(time * 9 + dx * 2 + h) * 2.4;
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(ix + dx - 5, iy - 3);
      c.quadraticCurveTo(ix + dx - 6, iy - h * 0.6, ix + dx + w, iy - h - fl);
      c.quadraticCurveTo(ix + dx + 6, iy - h * 0.55, ix + dx + 5, iy - 3);
      c.closePath();
      c.fill();
    }
    if (Math.random() < 0.2) G.fx.push({ k: 'smoke', x: ix, y: iy - 22, vx: (Math.random() - 0.5) * 6, vy: -18, l: 1.2, r: 3 });
    if (Math.random() < 0.25) G.fx.push({ k: 'ember', x: ix + (Math.random() - 0.5) * 10, y: iy - 16, vx: (Math.random() - 0.5) * 14, vy: -26, l: 0.9, r: 1.3 });
    if (b.dance) {
      const L = [];
      for (let k = 0; k < 5; k++) {
        const a = time * 0.8 + (k * Math.PI * 2) / 5;
        L.push([Math.cos(a) * 0.56, Math.sin(a) * 0.56, a + Math.PI / 2, k]);
      }
      L.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
      for (const [u, v, h, k] of L) kindSprite('dancer', '#c9302a', h, 'idle', Math.floor(time * 9 + k * 3), ...P(u, v, 0), 0.92, 0.3);
    }
  } else if (b.type == 'aa') {
    const t = b.aimT && alive(b.aimT) ? b.aimT : null,
      want = t ? Math.atan2(ecy(t) - ecy(b), ecx(t) - ecx(b)) : (b.aim || 0) + 0.004,
      d = Math.atan2(Math.sin(want - (b.aim || 0)), Math.cos(want - (b.aim || 0)));
    b.aim = (b.aim || 0) + Math.max(-0.07, Math.min(0.07, d));
    if (b.cd > (b.lastCd || 0) + 0.1) b.shotT = time;
    b.lastCd = b.cd;
    kindSprite(G.era[b.team] >= 6 ? 'aagun6' : 'aagun5', tcol(b.team), b.aim, time - (b.shotT || -9) < 0.15 ? 'atk' : 'idle', 0, ix, iy - 3, 1, 0.25);
  } else if (b.type == 'builder' && b.repT && alive(b.repT)) {
    const [x1, y1] = iso(ecx(b.repT), ecy(b.repT));
    c.setLineDash([3, 4]);
    c.strokeStyle = 'rgba(255,220,120,.7)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(ix, iy - 16);
    c.lineTo(x1, y1 - 14);
    c.stroke();
    c.setLineDash([]);
  }
}
function drawModel(b, sp, ix, iy, time, tc) {
  if (b.done) spriteAt(sp, ix, iy);
  else {
    const top = iy - sp.u,
      bot = iy + b.s * 18,
      y = bot - (bot - top) * (0.12 + 0.88 * b.prog);
    c.globalAlpha = 0.22;
    spriteAt(sp, ix, iy);
    c.globalAlpha = 1;
    c.save();
    c.beginPath();
    c.rect(ix - 200, y, 400, bot - y + 60);
    c.clip();
    spriteAt(sp, ix, iy);
    c.restore();
    return;
  }
  extras(b, ix, iy, time);
  if (sp.fx != null) flag(ix + sp.fx, iy + sp.fy + 2, b.s > 1 ? 22 : 16, tc, time);
  if ((b.type == 'house' || b.type == 'foundry') && STY[G.era[b.team]] != 'fut' && b.id && Math.random() < (b.type == 'foundry' ? 0.09 : 0.02)) {
    const [x, y] = b.type == 'foundry' ? [ix + 29, iy - 51] : [ix - 1, iy - 36];
    G.fx.push({ k: 'smoke', x, y, vx: 3 + Math.random() * 4, vy: -12, l: 1.6, r: b.type == 'foundry' ? 5 : 3 });
  }
}
function drawBld(b, time) {
  const d = BL[b.type],
    [ix, iy] = iso(ecx(b), ecy(b)),
    tc = tcol(b.team),
    st = styleOf(b),
    S = SP[st],
    s = b.s;
  at(ix, iy);
  const old = st == 'anc' || st == 'pol' || st == 'kan',
    fut = st == 'fut',
    hm = b.done ? 1 : Math.max(0.2, b.prog);
  const sp = bldSprite(b);
  if (sp) {
    drawModel(b, sp, ix, iy, time, tc);
    return finishBld(b, d, ix, iy, s, time);
  }
  if (!d.flat) ell(ix, iy + 3, s * 24, s * 11, 'rgba(0,0,0,.18)');
  if (!b.done && !d.flat) c.globalAlpha = 0.6;
  const a = s * 0.5 - 0.1;
  switch (b.type) {
    case 'paddy': {
      poly([P(-0.48, -0.48, 0), P(0.48, -0.48, 0), P(0.48, 0.48, 0), P(-0.48, 0.48, 0)], '#8a6a3e');
      poly([P(-0.42, -0.42, 0), P(0.42, -0.42, 0), P(0.42, 0.42, 0), P(-0.42, 0.42, 0)], b.done ? '#6fb3b8' : '#9c8a62');
      if (b.done) {
        const g = 0.5 + 0.5 * Math.sin(time * 0.2 + b.id);
        for (let r = 0; r < 4; r++)
          for (let k = 0; k < 5; k++) {
            const [x, y] = P(-0.32 + k * 0.16, -0.32 + r * 0.21, 0);
            const hh2 = 3 + 3 * g;
            line(x, y, x - 1, y - hh2, mix('#8ccf4f', '#d9c95a', g * 0.5), 1.6);
            line(x, y, x + 1.5, y - hh2 + 1, '#6fbf45', 1.3);
          }
        c.strokeStyle = 'rgba(255,255,255,.3)';
        c.lineWidth = 1;
        const o = Math.sin(time + b.id) * 4;
        const [x, y] = P(0.1, 0, 0);
        c.beginPath();
        c.moveTo(x - 6 + o, y);
        c.lineTo(x + o, y + 2);
        c.stroke();
      }
      if (fut) {
        const [x, y] = P(0.45, 0.45, 0);
        c.fillStyle = '#cfd8de';
        c.fillRect(x - 1, y - 14, 2, 14);
        ell(x, y - 15, 3, 3, '#47e3ff');
      }
      break;
    }
    case 'wewa': {
      poly(
        [P(-a - 0.08, -a - 0.08, 0), P(a + 0.08, -a - 0.08, 0), P(a + 0.08, a + 0.08, 0), P(-a - 0.08, a + 0.08, 0)],
        '#9a9282',
      );
      poly(
        [P(-a + 0.05, -a + 0.05, 0), P(a - 0.05, -a + 0.05, 0), P(a - 0.05, a - 0.05, 0), P(-a + 0.05, a - 0.05, 0)],
        b.done ? '#3fa2bd' : '#8a7a5a',
      );
      if (b.done) {
        c.strokeStyle = 'rgba(255,255,255,.4)';
        c.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          const o = Math.sin(time * 1.3 + i * 2) * 6;
          const [x, y] = P(-0.2 + i * 0.2, -0.1 + i * 0.12, 0);
          c.beginPath();
          c.moveTo(x - 8 + o, y);
          c.lineTo(x + o, y + 3);
          c.stroke();
        }
        for (const [u, v] of [
          [-0.3, 0.2],
          [0.25, -0.25],
          [0.3, 0.3],
        ]) {
          const [x, y] = P(u, v, 0);
          ell(x, y, 6, 3, '#3f8a3a');
          ell(x + 1, y - 2, 2.6, 2.6, '#f08ac0');
          ell(x + 1, y - 2.6, 1.2, 1.2, '#ffd6ea');
        }
      }
      break;
    }
    case 'cinnamon': {
      poly([P(-a, -a, 0), P(a, -a, 0), P(a, a, 0), P(-a, a, 0)], '#a8743f');
      if (b.done)
        for (let r = 0; r < 4; r++)
          for (let k = 0; k < 4; k++) {
            const [x, y] = P(-a + 0.2 + k * 0.27, -a + 0.2 + r * 0.27, 0);
            line(x, y, x, y - 12, '#9a4f2a', 1.6);
            ell(x, y - 13, 4, 3, '#4f9a3a');
            ell(x + 1, y - 15, 2.5, 2, '#7cc461');
          }
      {
        const [x, y] = P(a - 0.1, a - 0.05, 0);
        line(x - 10, y - 10, x + 10, y - 10, '#6b4a2f', 2);
        for (let i = 0; i < 6; i++) line(x - 8 + i * 3, y - 10, x - 8 + i * 3, y - 3, '#b2693a', 2);
      }
      break;
    }
    case 'tea': {
      poly([P(-a, -a, 0), P(a, -a, 0), P(a, a, 0), P(-a, a, 0)], '#7a5a34');
      if (b.done)
        for (let r = 0; r < 4; r++)
          for (let k = 0; k < 5; k++) {
            const [x, y] = P(-a + 0.15 + k * 0.2, -a + 0.18 + r * 0.28, 0);
            ell(x, y - 3, 7, 4.5, '#2f7a37');
            ell(x - 1, y - 5, 4, 2, '#5fae4a');
          }
      at(ix, iy, -a + 0.25, -a + 0.25);
      bldg(0.22, 0.18, 12, old ? THATCH : S, { nw: 1, rh: 8 });
      at(ix, iy);
      break;
    }
    case 'house': {
      const H = old ? THATCH : S;
      if (st == 'fut') {
        const [x, y] = P(0, 0, 0);
        ell(x, y - 8, 18, 14, '#eef3f6');
        ell(x - 4, y - 12, 8, 5, '#ffffff');
        c.strokeStyle = '#47e3ff';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(x, y - 2, 17, 6, 0, 0, Math.PI);
        c.stroke();
      } else bldg(0.36, 0.26, 11 * hm, H, { rh: old ? 13 : 10, nw: 1 });
      if (b.done && old) {
        const [x, y] = P(0.45, 0.1, 0);
        ell(x, y - 2, 4, 2.4, '#9a5a30');
      }
      if (b.done) {
        if (Math.random() < 0.025) {
          const [x, y] = P(0.1, -0.1, old ? 22 : 14);
          G.fx.push({ k: 'smoke', x, y, vx: 3 + Math.random() * 4, vy: -12, l: 1.6, r: 3 });
        }
        if (!fut)
          for (let k = 0; k < 2; k++) {
            const ph = b.id * 3 + k * 2.1,
              u = 0.55 + Math.sin(time * 0.25 + ph) * 0.25,
              v = -0.1 + Math.cos(time * 0.21 + ph) * 0.35,
              [x, y] = P(u, v, 0),
              pk = Math.sin(time * 6 + ph) > 0.7 ? 2 : 0;
            ell(x, y, 3, 1.2, 'rgba(0,0,0,.2)');
            ell(x, y - 3 + pk * 0.5, 3, 2.4, k ? '#f2ece0' : '#a8562a');
            ell(x + 2.4, y - 5 + pk, 1.4, 1.4, k ? '#f2ece0' : '#a8562a');
            ell(x + 3.4, y - 5 + pk, 0.8, 0.5, '#e0a020');
            c.fillStyle = '#d8302a';
            c.fillRect(x + 1.8, y - 7 + pk, 1.2, 1);
          }
      }
      break;
    }
    case 'store': {
      if (old) {
        for (const [u, v] of [
          [-0.22, 0.22],
          [0.22, 0.22],
          [0.22, -0.22],
          [-0.22, -0.22],
        ]) {
          const [x, y] = P(u, v, 0);
          c.fillStyle = '#6b4a2f';
          c.fillRect(x - 1.4, y - 9, 2.8, 9);
        }
        box(0.26, 0.26, 20 * hm, '#d8b07a', '#cba26c', '#ab8452', 9);
        if (b.done) {
          const [x, y] = P(0, 0, 20);
          poly(
            [
              [x - 24, y + 2],
              [x, y - 20],
              [x + 24, y + 2],
              [x, y + 12],
            ],
            '#caa75c',
          );
          poly(
            [
              [x, y - 20],
              [x + 24, y + 2],
              [x, y + 12],
            ],
            '#a8873f',
          );
        }
      } else bldg(0.34, 0.3, 15 * hm, S, { nw: 1 });
      break;
    }
    case 'palace': {
      bldg(0.8, 0.62, (fut ? 20 : 24) * hm, S, { nw: 5, rh: 20, door: true });
      if (b.done) {
        if (st == 'anc' || st == 'pol') {
          const [x, y] = P(0, 0.86, 0);
          ell(x, y, 14, 6, '#e9e2d2');
          c.strokeStyle = 'rgba(120,100,80,.6)';
          c.lineWidth = 1;
          for (let r = 4; r < 14; r += 3) {
            c.beginPath();
            c.ellipse(x, y, r, r * 0.43, 0, Math.PI, 0);
            c.stroke();
          }
          for (const u of [-0.25, 0.25]) {
            const [gx, gy] = P(u, 0.78, 0);
            c.fillStyle = '#cfc8b8';
            c.fillRect(gx - 2, gy - 12, 4, 12);
          }
        }
        if (st == 'pol') {
          for (let i = 0; i < 4; i++) {
            const [x, y] = P(-0.7 + i * 0.47, 0.95, 0);
            c.fillStyle = '#bdb5a4';
            c.fillRect(x - 2, y - 18, 4, 18);
            c.fillStyle = '#9e9686';
            c.fillRect(x - 3, y - 19, 6, 2);
          }
        }
        if (st == 'kan') {
          const N = 10;
          for (let i = 0; i < N; i++) {
            const u0 = -0.9 + (i * 1.8) / N,
              u1 = u0 + 1.8 / N;
            poly([P(u0, 0.98, 0), P(u1, 0.98, 0), P(u1, 0.98, 7), P(u0, 0.98, 7)], '#f4efe4');
            const [x, y] = P((u0 + u1) / 2, 0.98, 7);
            ell(x, y, 4, 2.5, '#f4efe4');
          }
        }
        if (st == 'col') {
          at(ix, iy, 0.65, -0.5);
          box(0.14, 0.14, 40, S.w, S.wl, S.wr);
          hip(0.18, 0.18, 40, 10, S.rf, S.rb, shade('#c6532e', -18));
          const [x, y] = P(0.14, 0, 32);
          ell(x + 1, y, 3.5, 3.5, '#fff');
          at(ix, iy);
        }
        if (st == 'mod') {
          at(ix, iy, -0.2, -0.15);
          box(0.45, 0.35, 44, S.w, S.wl, S.wr, 22);
          for (let i = 0; i < 3; i++) {
            const u = -0.35 + i * 0.35;
            poly([P(u, 0.35, 26), P(u + 0.2, 0.35, 26), P(u + 0.2, 0.35, 40), P(u, 0.35, 40)], S.win);
          }
          at(ix, iy);
        }
        if (fut) {
          const [x, y] = P(0, 0, 40);
          line(x, y, x, y - 34, '#dfe8ee', 2.5);
          ell(x, y - 36, 4, 4, '#47e3ff');
          c.globalAlpha = 0.25 + 0.15 * Math.sin(time * 3);
          ell(x, y - 36, 9, 9, '#47e3ff');
          c.globalAlpha = b.done ? 1 : 0.6;
        }
        const [fx, fy] = P(-0.6, -0.45, fut ? 50 : 48);
        flag(fx, fy + 18, 24, tc, time);
      }
      break;
    }
    case 'barracks': {
      bldg(a, a * 0.75, 18 * hm, old ? SP[st] : S, { nw: 3 });
      if (b.done) {
        for (let i = 0; i < 3; i++) {
          const [x, y] = P(-a + 0.25 + i * 0.25, a * 0.75 + 0.3, 0);
          const tip = fut ? '#47e3ff' : '#ddd';
          line(x, y, x + 3, y - 22, '#5b3d24', 1.6);
          poly(
            [
              [x + 3, y - 22],
              [x + 1, y - 17],
              [x + 5, y - 17],
            ],
            tip,
          );
        }
        const [fx, fy] = P(a * 0.6, -a * 0.4, 36);
        flag(fx, fy + 14, 24, tc, time);
      }
      break;
    }
    case 'stable': {
      const fence = st == 'mod' || fut ? '#8c959b' : '#7a5a3a';
      for (let i = 0; i <= 8; i++) {
        const u = -a + (i * (2 * a)) / 8;
        for (const v of [a]) {
          const [x, y] = P(u, v, 0);
          c.fillStyle = fence;
          c.fillRect(x - 1.2, y - 10, 2.4, 10);
        }
      }
      for (let i = 0; i <= 8; i++) {
        const v = -a + (i * (2 * a)) / 8;
        const [x, y] = P(a, v, 0);
        c.fillStyle = fence;
        c.fillRect(x - 1.2, y - 10, 2.4, 10);
      }
      {
        const [x0, y0] = P(-a, a, 7),
          [x1, y1] = P(a, a, 7),
          [x2, y2] = P(a, -a, 7);
        c.strokeStyle = fence;
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
      }
      at(ix, iy, -0.35, -0.35);
      bldg(0.4, 0.3, 14 * hm, old ? THATCH : S, { nw: 1, rh: 10 });
      at(ix, iy);
      if (b.done) {
        const [x, y] = P(0.25, 0.2, 3);
        ell(x, y, 9, 4.5, '#e3c35a');
        ell(x - 2, y - 2, 6, 3, '#f0d46e');
      }
      break;
    }
    case 'tower': {
      if (old) {
        box(0.26, 0.26, 8, '#a49d8e', '#99927f', '#827b6a');
        for (const [u, v] of [
          [-0.22, 0.22],
          [0.22, 0.22],
          [0.22, -0.22],
        ]) {
          const [x, y] = P(u, v, 8);
          c.fillStyle = '#6b4a2f';
          c.fillRect(x - 1.6, y - 34 * hm, 3.2, 34 * hm);
        }
        box(0.3, 0.3, 46 * hm, '#8a6a45', '#7a5a3a', '#634a2f', 38 * hm);
        if (b.done) hip(0.36, 0.36, 46, 12, THATCH.rf, THATCH.rb, '#b8964c');
      } else if (st == 'col') {
        box(0.26, 0.26, 48 * hm, '#e9e4d8', '#dcd6c8', '#bfb8a8');
        if (b.done) {
          for (const [u, v] of [
            [-0.26, 0.26],
            [0, 0.26],
            [0.26, 0.26],
            [0.26, 0],
            [0.26, -0.26],
          ]) {
            const [x, y] = P(u, v, 48);
            c.fillStyle = '#cfc8b8';
            c.fillRect(x - 3, y - 6, 6, 6);
          }
        }
      } else if (st == 'mod') {
        box(0.22, 0.22, 54 * hm, '#cfd5d9', '#c0c6ca', '#a3aaaf');
        if (b.done) {
          box(0.32, 0.32, 60, '#8c959b', '#7d868c', '#6a7379', 54);
          const [x, y] = P(0, 0, 60);
          ell(x, y - 4, 5, 3, '#fff6b0');
        }
      } else {
        const [x, y] = P(0, 0, 0);
        poly(
          [
            [x - 10, y],
            [x + 10, y],
            [x + 3, y - 60 * hm],
            [x - 3, y - 60 * hm],
          ],
          '#eef3f6',
        );
        poly(
          [
            [x, y],
            [x + 10, y],
            [x + 3, y - 60 * hm],
            [x, y - 60 * hm],
          ],
          '#cdd8e0',
        );
        if (b.done) {
          ell(x, y - 64, 7, 7, '#47e3ff');
          c.globalAlpha = 0.3;
          ell(x, y - 64, 13, 13, '#47e3ff');
          c.globalAlpha = 1;
        }
      }
      if (b.done) {
        const [fx, fy] = P(0, 0, old ? 58 : st == 'mod' ? 64 : st == 'col' ? 54 : 70);
        flag(fx, fy, 16, tc, time);
      }
      break;
    }
    case 'school': {
      const old2 = old;
      if (fut) {
        const [x, y] = P(0, 0, 0);
        box(0.8, 0.6, 4, '#eef3f6', '#dfe7ec', '#c7d2da');
        ell(x, y - 20, 30, 20, '#f4f8fb');
        ell(x - 6, y - 26, 12, 6, '#ffffff');
        c.globalAlpha = 0.6 + 0.2 * Math.sin(time * 2);
        c.fillStyle = '#47e3ff';
        c.fillRect(x + 10, y - 40, 16, 10);
        c.globalAlpha = 1;
      } else if (old2) {
        box(0.85, 0.62, 5, '#d8d2c4', '#c8c1b1', '#aca594');
        for (const [u, v] of [
          [-0.75, 0.55],
          [-0.25, 0.55],
          [0.25, 0.55],
          [0.75, 0.55],
          [0.75, 0.1],
          [0.75, -0.4],
        ]) {
          const [x, y] = P(u, v, 5);
          c.fillStyle = st == 'kan' ? '#f2eee4' : '#6b4a2f';
          c.fillRect(x - 1.8, y - 18 * hm, 3.6, 18 * hm);
        }
        if (b.done) {
          hip(0.92, 0.7, 23, 16, st == 'kan' ? SP.kan.rf : THATCH.rf, st == 'kan' ? SP.kan.rb : THATCH.rb, '#a8873f');
          for (let r = 0; r < 2; r++)
            for (let k = 0; k < 4; k++) {
              const [x, y] = P(-0.5 + k * 0.3, -0.1 + r * 0.32, 5),
                sw = Math.sin(time * 2 + k + r) * 0.6;
              ell(x, y - 3 + sw, 2.6, 2.6, r == 0 && k == 1 ? '#e0902a' : '#f4efe4');
              ell(x, y - 7 + sw, 1.8, 1.8, SKIN);
            }
          const [tx, ty] = P(-0.95, -0.75, 0);
          ell(tx, ty - 2, 10, 4, '#e9e2d2');
          c.fillStyle = '#6b4a2f';
          c.fillRect(tx - 2, ty - 22, 4, 20);
          ell(tx, ty - 28, 16, 11, '#3f8a3a');
          ell(tx - 5, ty - 32, 9, 6, '#5aa64a');
          ell(tx + 6, ty - 30, 8, 6, '#4f9a3a');
        }
      } else {
        bldg(0.85, 0.55, (st == 'mod' ? 30 : 20) * hm, S, { nw: 5, door: true, rh: 14 });
        if (b.done) {
          if (st == 'col') {
            at(ix, iy, 0.55, -0.35);
            box(0.1, 0.1, 40, S.w, S.wl, S.wr, 20);
            const [x, y] = P(0, 0, 40);
            poly(
              [
                [x - 6, y],
                [x + 6, y],
                [x, y - 9],
              ],
              S.rf,
            );
            ell(x, y + 4, 2.4, 2.4, '#d8b257');
            at(ix, iy);
          }
          if (st == 'mod') {
            const [x, y] = P(0.95, 0.6, 0);
            line(x - 8, y, x - 8, y - 14, '#c04040', 1.6);
            line(x + 8, y, x + 8, y - 14, '#c04040', 1.6);
            line(x - 9, y - 14, x + 9, y - 14, '#c04040', 1.8);
            const sw = Math.sin(time * 2) * 4;
            line(x - 3, y - 14, x - 3 + sw, y - 5, '#555', 0.8);
            c.fillStyle = '#e8c040';
            c.fillRect(x - 5 + sw, y - 5, 5, 2);
          }
          for (let k = 0; k < 3; k++) {
            const ph = b.id + k * 2,
              u = 0.2 + Math.sin(time * 0.4 + ph) * 0.5,
              [x, y] = P(u, 0.85, 0);
            ell(x, y - 3, 2.4, 3, k % 2 ? '#f4f4f4' : '#3a5aa0');
            ell(x, y - 7, 1.7, 1.7, SKIN);
          }
        }
      }
      if (b.done) {
        const [fx, fy] = P(-0.7, -0.5, old ? 34 : 38);
        flag(fx, fy + 10, 18, tc, time);
      }
      break;
    }
    case 'builder': {
      if (fut) {
        const [x, y] = P(0, 0, 0);
        ell(x, y, 16, 7, '#dfe8ee');
        c.strokeStyle = '#47e3ff';
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(x, y, 12, 5, 0, 0, 7);
        c.stroke();
        const hy = y - 22 + Math.sin(time * 3) * 3;
        ell(x, hy + 18, 6, 2, 'rgba(0,0,0,.2)');
        c.fillStyle = '#eef3f6';
        c.fillRect(x - 6, hy - 2, 12, 4);
        for (const dx of [-8, 8]) {
          c.globalAlpha = 0.5;
          ell(x + dx, hy - 3, 5, 1.5, '#47e3ff');
          c.globalAlpha = 1;
        }
      } else {
        const W2 = old ? THATCH : S;
        for (const [u, v] of [
          [-0.3, 0.3],
          [0.3, 0.3],
          [0.3, -0.3],
        ]) {
          const [x, y] = P(u, v, 0);
          c.fillStyle = '#6b4a2f';
          c.fillRect(x - 1.4, y - 14 * hm, 2.8, 14 * hm);
        }
        if (b.done) {
          old ? hip(0.36, 0.36, 14, 10, W2.rf, W2.rb, '#a8873f') : hip(0.36, 0.36, 14, 6, '#8c959b', '#7d868c', '#6a7379');
          for (let i = 0; i < 4; i++) {
            const [x, y] = P(-0.2 + i * 0.04, 0.42, 2 + i * 3);
            c.fillStyle = i % 2 ? '#c08a4e' : '#a0703f';
            c.fillRect(x - 10, y - 2, 20, 3);
          }
          const [lx, ly] = P(0.42, -0.2, 0);
          line(lx, ly, lx + 4, ly - 24, '#8a6a45', 1.4);
          line(lx + 5, ly, lx + 9, ly - 24, '#8a6a45', 1.4);
          for (let i = 1; i < 6; i++) line(lx + i * 0.7, ly - i * 4, lx + 5 + i * 0.7, ly - i * 4, '#8a6a45', 1);
          const [wx, wy] = P(0.05, 0.0, 0),
            arm = Math.sin(time * 9 + b.id) * 4;
          ell(wx, wy, 4, 1.6, 'rgba(0,0,0,.25)');
          poly(
            [
              [wx - 3, wy - 1],
              [wx + 3, wy - 1],
              [wx + 2.4, wy - 12],
              [wx - 2.4, wy - 12],
            ],
            st == 'mod' ? '#f08a24' : '#f4efe4',
          );
          ell(wx, wy - 15, 2.8, 2.8, SKIN);
          if (st == 'mod') ell(wx, wy - 17, 3.4, 1.6, '#f0c020');
          line(wx + 2, wy - 10, wx + 7, wy - 12 + arm, '#5b3d24', 1.6);
          c.fillStyle = '#777';
          c.fillRect(wx + 6, wy - 14 + arm, 3, 3);
        }
        if (st == 'mod' && b.done) {
          const [x, y] = P(-0.35, -0.35, 0);
          line(x, y, x, y - 40, '#e0a020', 2);
          line(x - 4, y - 40, x + 26, y - 40, '#e0a020', 2);
          line(x + 22, y - 40, x + 22, y - 26 + Math.sin(time) * 3, '#555', 0.8);
        }
      }
      if (b.repT && alive(b.repT)) {
        const [x0, y0] = P(0, 0, 16),
          [x1, y1] = iso(ecx(b.repT), ecy(b.repT));
        c.setLineDash([3, 4]);
        c.strokeStyle = 'rgba(255,220,120,.7)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x1, y1 - 14);
        c.stroke();
        c.setLineDash([]);
      }
      break;
    }
    case 'hospital': {
      if (fut) {
        const [x, y] = P(0, 0, 0);
        box(0.8, 0.7, 5, '#eef3f6', '#dfe7ec', '#c7d2da');
        ell(x, y - 22, 32, 22, '#f6fafc');
        c.fillStyle = '#3fd18a';
        c.fillRect(x - 2.5, y - 38, 5, 15);
        c.fillRect(x - 7.5, y - 33, 15, 5);
      } else {
        bldg(
          0.85,
          0.65,
          (st == 'mod' ? 34 : 26) * hm,
          { ...S, w: '#f7f7f4', wl: '#ebebe6', wr: '#cfcfc8' },
          { nw: 5, door: true, rh: 12 },
        );
        if (b.done) {
          const [x, y] = P(0.2, 0.66, st == 'mod' ? 30 : 22);
          c.fillStyle = '#fff';
          c.fillRect(x - 7, y - 7, 14, 14);
          c.fillStyle = '#1f9a6a';
          c.fillRect(x - 1.8, y - 5.5, 3.6, 11);
          c.fillRect(x - 5.5, y - 1.8, 11, 3.6);
          if (st == 'mod') {
            const [ax, ay] = P(0.95, 0.35, 0);
            c.save();
            c.translate(ax, ay);
            c.fillStyle = '#f6f6f2';
            c.fillRect(-12, -10, 22, 9);
            c.fillStyle = '#d23a2a';
            c.fillRect(-12, -6, 22, 1.6);
            c.fillStyle = '#6fa8d6';
            c.fillRect(4, -9, 5, 4);
            ell(-7, -1, 2.6, 2.6, '#222');
            ell(5, -1, 2.6, 2.6, '#222');
            if (Math.sin(time * 6) > 0) ell(0, -11, 2, 1.4, '#3a7bff');
            c.restore();
          }
        }
      }
      if (b.healing) {
        c.strokeStyle = 'rgba(110,220,120,' + (0.35 + 0.25 * Math.sin(time * 4)) + ')';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(ix, iy, (d.hrng + 0.5) * 45, (d.hrng + 0.5) * 22.6, 0, 0, 7);
        c.stroke();
      }
      break;
    }
    case 'garage': {
      const fu = fut;
      if (fu) {
        box(0.85, 0.7, 22 * hm, '#eef3f6', '#dfe7ec', '#c7d2da');
        for (const u of [-0.4, 0.25]) {
          poly([P(u, 0.7, 0), P(u + 0.4, 0.7, 0), P(u + 0.4, 0.7, 16), P(u, 0.7, 16)], 'rgba(71,227,255,.5)');
        }
      } else {
        box(0.85, 0.7, 24 * hm, '#9aa3a9', '#8c959b', '#737c82');
        if (b.done) {
          poly([P(-0.9, -0.75, 24), P(0.9, -0.75, 24), P(0.9, 0, 32), P(-0.9, 0, 32)], '#7d868c');
          poly([P(-0.9, 0.75, 24), P(0.9, 0.75, 24), P(0.9, 0, 32), P(-0.9, 0, 32)], '#a9b2b8');
          poly([P(0.9, -0.75, 24), P(0.9, 0.75, 24), P(0.9, 0, 32)], '#8c959b');
          for (const u of [-0.6, 0.1]) {
            poly([P(u, 0.71, 0), P(u + 0.45, 0.71, 0), P(u + 0.45, 0.71, 17), P(u, 0.71, 17)], '#5f6b73');
            for (let z = 3; z < 17; z += 3)
              poly([P(u, 0.72, z), P(u + 0.45, 0.72, z), P(u + 0.45, 0.72, z + 0.8), P(u, 0.72, z + 0.8)], '#4d5860');
          }
          for (const [u, v] of [
            [0.95, -0.5],
            [0.95, -0.3],
          ]) {
            const [x, y] = P(u, v, 0);
            c.fillStyle = '#3a6a4a';
            c.fillRect(x - 3, y - 8, 6, 8);
            ell(x, y - 8, 3, 1.2, '#2f5a3c');
          }
        }
      }
      if (b.done) {
        const [x, y] = P(0.2, 1.05, 0);
        c.save();
        c.translate(x, y);
        drawTruckBody(eg2(b), tc, time, 0, 0);
        c.restore();
        const [fx, fy] = P(-0.8, -0.6, fu ? 24 : 32);
        flag(fx, fy + 8, 18, tc, time);
      }
      break;
    }
    case 'airfield': {
      poly([P(-0.95, -0.95, 0), P(0.95, -0.95, 0), P(0.95, 0.95, 0), P(-0.95, 0.95, 0)], fut ? '#dfe8ee' : '#5c6468');
      poly([P(-0.88, -0.88, 0), P(0.88, -0.88, 0), P(0.88, 0.88, 0), P(-0.88, 0.88, 0)], fut ? '#eef3f6' : '#6b7478');
      const [x, y] = P(0.15, 0.15, 0);
      c.strokeStyle = fut ? 'rgba(71,227,255,.9)' : '#f2f2ee';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(x, y, 26, 13, 0, 0, 7);
      c.stroke();
      if (!fut) {
        c.fillStyle = '#f2f2ee';
        c.fillRect(x - 7, y - 5, 2.5, 10);
        c.fillRect(x + 4.5, y - 5, 2.5, 10);
        c.fillRect(x - 5, y - 1, 10, 2);
      }
      for (let i = 0; i < 6; i++) {
        const [lx, ly] = P(-0.9 + i * 0.36, 0.92, 0);
        ell(lx, ly, 1.6, 1, Math.sin(time * 4 - i) > 0.5 ? '#ffe28a' : '#9a8a5a');
      }
      at(ix, iy, -0.6, -0.6);
      box(0.22, 0.22, (fut ? 30 : 26) * hm, S.w, S.wl, S.wr);
      if (b.done) {
        box(0.28, 0.28, fut ? 38 : 34, 'rgba(111,168,214,.85)', 'rgba(90,150,200,.85)', 'rgba(70,130,180,.85)', fut ? 30 : 26);
        poly(
          [P(-0.3, -0.3, fut ? 38 : 34), P(0.3, -0.3, fut ? 38 : 34), P(0.3, 0.3, fut ? 38 : 34), P(-0.3, 0.3, fut ? 38 : 34)],
          '#5f6b73',
        );
      }
      at(ix, iy);
      if (b.done) {
        const [sx, sy] = P(0.85, -0.85, 0);
        line(sx, sy, sx, sy - 26, '#888', 1.4);
        const w = Math.sin(time * 3) * 2;
        poly(
          [
            [sx, sy - 26],
            [sx + 12, sy - 24 + w],
            [sx + 12, sy - 20 + w],
            [sx, sy - 21],
          ],
          '#f08a24',
        );
        if (!b.queue.length) {
          c.save();
          c.translate(x, y);
          drawHeli(eg2(b), tc, time, 0, b.queue.length ? 1 : 0);
          c.restore();
        }
      }
      break;
    }
    case 'pit': {
      const mo = st == 'mod' || fut,
        open = G.t - (b.trT ?? -99) < 1.6;
      poly([P(-0.44, -0.44, 0), P(0.44, -0.44, 0), P(0.44, 0.44, 0), P(-0.44, 0.44, 0)], mo ? '#6d6a60' : '#6a5438');
      poly([P(-0.32, -0.32, 0), P(0.32, -0.32, 0), P(0.32, 0.32, 0), P(-0.32, 0.32, 0)], '#2a2016');
      if (b.done) {
        if (mo) {
          // a buried mine with a tripwire
          const [x, y] = P(0, 0, 0);
          ell(x, y - 2, 7, 3.6, '#4d5a52');
          ell(x, y - 3.4, 3, 1.6, fut ? '#47e3ff' : '#c9302a');
          line(...P(-0.4, 0.3, 1), ...P(0.4, -0.3, 1), 'rgba(220,220,220,.6)', 0.8);
        } else
          for (let k = 0; k < 9; k++) {
            const [x, y] = P(-0.21 + (k % 3) * 0.21, -0.21 + Math.floor(k / 3) * 0.21, 0),
              lean = k % 2 ? 2.2 : -2.2;
            line(x, y, x + lean, y - (open ? 11 : 8), '#c9a46a', 1.8);
            ell(x + lean, y - (open ? 11 : 8), 0.8, 0.8, '#efe6cf');
          }
        // the cover of leaves, seen only by its owner
        if (!open) {
          c.globalAlpha *= 0.55;
          poly([P(-0.34, -0.34, 0), P(0.34, -0.34, 0), P(0.34, 0.34, 0), P(-0.34, 0.34, 0)], mo ? '#7d7a6e' : '#6f8a3a');
          c.globalAlpha /= 0.55;
        }
      }
      break;
    }
    case 'bastion': {
      const mo = st == 'mod' || fut,
        W = fut ? ['#eef3f6', '#dfe7ec', '#c7d2da'] : mo ? ['#b9bdb6', '#a6aaa3', '#8b8f88'] : ['#c4b592', '#b0a07c', '#8e8062'],
        h = 15 * hm,
        corner = (u, v) => {
          at(ix, iy, u, v);
          box(0.26, 0.26, h + 2, W[0], W[1], W[2]);
          at(ix, iy);
        };
      corner(-0.74, -0.74);
      box(0.78, 0.78, h, W[0], W[1], W[2]);
      corner(-0.74, 0.74);
      corner(0.74, -0.74);
      corner(0.74, 0.74);
      if (b.done) {
        c.fillStyle = W[1];
        for (let i = 0; i < 6; i++) {
          const [x, y] = P(-0.5 + i * 0.2, 0.78, h);
          c.fillRect(x - 2, y - 4, 4, 4);
        }
        c.fillStyle = W[2];
        for (let i = 0; i < 6; i++) {
          const [x, y] = P(0.78, 0.5 - i * 0.2, h);
          c.fillRect(x - 2, y - 4, 4, 4);
        }
        // the gun turns to face its target
        const [x, y] = P(0, 0, h),
          tg = b.aimT && alive(b.aimT) ? b.aimT : null;
        if (tg) {
          const [tx, ty] = iso(ecx(tg), ecy(tg));
          b.aim = Math.atan2(ty - y, tx - x);
        }
        if (b.cd > (b.lastCd || 0) + 0.1) b.shotT = time;
        b.lastCd = b.cd;
        ell(x, y, 12, 6, fut ? '#dfe8ee' : '#6b6152');
        c.save();
        c.translate(x, y - 4);
        c.rotate(b.aim || 0.6);
        const kick = time - (b.shotT || -9) < 0.15 ? -3 : 0;
        c.fillStyle = fut ? '#f3f7fa' : '#2b2b2b';
        c.fillRect(kick, -2.4, 18, 4.8);
        if (fut) {
          c.fillStyle = '#47e3ff';
          c.fillRect(14 + kick, -1.4, 5, 2.8);
        }
        if (kick) ell(21, 0, 4, 3, fut ? '#9ff3ff' : '#ffd65a');
        c.restore();
        ell(x, y - 4, 5, 3.6, fut ? '#c7d2da' : '#3d3d3d');
        const [fx, fy] = P(-0.74, -0.74, h + 2);
        line(fx, fy, fx, fy - 24, '#5a4630', 1.4);
        const w = Math.sin(time * 3) * 1.5;
        poly(
          [
            [fx, fy - 24],
            [fx + 11, fy - 21 + w],
            [fx, fy - 17],
          ],
          tc,
        );
      }
      break;
    }
    case 'bunker': {
      const fu = fut,
        bag = (k0, k1) => {
          for (let i = k0; i < k1; i++) {
            const a2 = (i / 16) * 6.283,
              [x, y] = P(Math.cos(a2) * 0.44, Math.sin(a2) * 0.44, 0);
            ell(x, y - 3, 5, 3, fu ? '#d9e2e8' : '#a89668');
            ell(x, y - 5, 4, 2, fu ? '#eef3f6' : '#c4b182');
          }
        };
      bag(8, 16);
      const [x, y] = P(0, 0, 0);
      c.beginPath();
      c.ellipse(x, y - 4, 15, 13 * hm, 0, Math.PI, 0);
      c.fillStyle = fu ? '#f3f7fa' : '#8e948a';
      c.fill();
      ell(x, y - 4, 15, 6, fu ? '#e3eaef' : '#80867c');
      if (b.done) {
        c.fillStyle = '#1a1a1a';
        c.fillRect(x - 8, y - 11, 16, 2.6);
        if (b.cd > (b.lastCd || 0) + 0.05) b.shotT = time;
        b.lastCd = b.cd;
        if (time - (b.shotT || -9) < 0.07) ell(x + (b.aimT && alive(b.aimT) && ecx(b.aimT) - ecy(b.aimT) < ecx(b) - ecy(b) ? -6 : 6), y - 10, 3.4, 2.2, fu ? '#9ff3ff' : '#ffd65a');
      }
      bag(0, 8);
      break;
    }
    case 'dome': {
      const R = (BL.dome.shield + ((b.lv || 1) - 1)) * 0.707,
        [x, y] = P(0, 0, 0),
        hot = G.t - (b.glowT ?? -9) < 0.4;
      if (b.done) {
        c.save();
        c.globalAlpha = hot ? 0.16 : 0.07 + 0.03 * Math.sin(time * 2);
        ell(x, y, R * TW, R * TH, '#47e3ff');
        c.globalAlpha = hot ? 0.6 : 0.28;
        c.strokeStyle = '#7feaff';
        c.lineWidth = 1.2;
        c.setLineDash([6, 5]);
        c.lineDashOffset = -time * 8;
        c.beginPath();
        c.ellipse(x, y, R * TW, R * TH, 0, 0, 7);
        c.stroke();
        c.restore();
      }
      box(0.3, 0.3, 5, '#e3eaef', '#cfd9df', '#b4c1c9');
      box(0.12, 0.12, 34 * hm, '#f3f7fa', '#dfe7ec', '#c7d2da', 5);
      if (b.done) {
        const [ox, oy] = P(0, 0, 40),
          p = 0.5 + 0.5 * Math.sin(time * 3);
        c.save();
        c.globalAlpha = 0.35 + 0.25 * p;
        ell(ox, oy, 11 + p * 3, 11 + p * 3, '#47e3ff');
        c.restore();
        ell(ox, oy, 5.5, 5.5, '#bff6ff');
        for (const s of [-1, 1]) line(ox, oy, ox + s * 9, oy + 10, '#9aa3a9', 1.4);
      }
      break;
    }
    case 'aa': {
      const fu = fut;
      box(0.42, 0.42, 6, fu ? '#eef3f6' : '#a49d8e', fu ? '#dfe7ec' : '#99927f', fu ? '#c7d2da' : '#827b6a');
      if (!fu)
        for (let i = 0; i < 8; i++) {
          const a2 = (i / 8) * 6.28,
            [x, y] = P(Math.cos(a2) * 0.42, Math.sin(a2) * 0.42, 6);
          ell(x, y, 4.5, 2.6, '#b9a77a');
        }
      if (b.done) {
        const [x, y] = P(0, 0, 6);
        const tg = b.aimT && alive(b.aimT) ? b.aimT : null;
        b.aim = tg ? Math.atan2(iso(ecx(tg), ecy(tg))[1] - 36 - (y - 8), iso(ecx(tg), ecy(tg))[0] - x) : (b.aim || 0) + 0.01;
        ell(x, y - 6, 10, 6, fu ? '#dfe8ee' : '#5d6b62');
        c.save();
        c.translate(x, y - 10);
        c.rotate(aaAng(b.aim));
        for (const off of [-2.5, 2.5]) {
          c.fillStyle = fu ? '#f3f7fa' : '#4d5a52';
          c.fillRect(0, off - 1.4, 20, 2.8);
          if (fu) {
            c.fillStyle = '#47e3ff';
            c.fillRect(16, off - 1, 5, 2);
          }
        }
        c.restore();
        const [rx, ry] = P(-0.25, 0.25, 6);
        line(rx, ry, rx, ry - 16, '#777', 1.6);
        c.save();
        c.translate(rx, ry - 18);
        c.scale(Math.cos(time * 2), 1);
        ell(0, 0, 7, 4, fu ? '#eef3f6' : '#c8ccd2');
        ell(0, 0, 2, 1.5, '#666');
        c.restore();
      }
      break;
    }
    case 'heal': {
      if (fut) {
        const [x, y] = P(0, 0, 0);
        ell(x, y - 8, 16, 12, '#f2f7fa');
        c.fillStyle = '#3fd18a';
        c.fillRect(x - 1.5, y - 16, 3, 9);
        c.fillRect(x - 4.5, y - 13, 9, 3);
      } else {
        box(0.4, 0.4, 3, '#a49d8e', '#99927f', '#827b6a');
        for (const [u, v] of [
          [-0.34, 0.34],
          [0.34, 0.34],
          [0.34, -0.34],
          [0, 0.34],
          [0.34, 0],
        ]) {
          const [x, y] = P(u, v, 3);
          c.fillStyle = old ? '#6b4a2f' : S.wl;
          c.fillRect(x - 1.6, y - 15, 3.2, 15);
        }
        if (b.done) old ? hip(0.46, 0.46, 18, 12, THATCH.rf, THATCH.rb, '#b8964c') : bldg(0.38, 0.38, 14, S, { nw: 1 });
        for (const [u, v] of [
          [-0.15, 0.42],
          [0.45, -0.1],
        ]) {
          const [x, y] = P(u, v, 0);
          ell(x, y, 4, 2.5, '#9a5a30');
          ell(x, y - 4, 3.5, 3, '#4f9a3a');
        }
      }
      if (b.healing) {
        c.strokeStyle = 'rgba(110,220,120,' + (0.35 + 0.25 * Math.sin(time * 4)) + ')';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(ix, iy, (d.hrng + 0.5) * 45, (d.hrng + 0.5) * 22.6, 0, 0, 7);
        c.stroke();
      }
      break;
    }
    case 'market': {
      box(a, a * 0.7, 9 * hm, '#c9a46a', '#b08a50', '#94723f');
      if (b.done) {
        const pc = st == 'mod' || fut ? '#9aa3a9' : '#6b4a2f';
        for (const [u, v] of [
          [-a, a * 0.7],
          [a, a * 0.7],
          [a, -a * 0.7],
          [-a, -a * 0.7],
        ]) {
          const [x, y] = P(u, v, 0);
          c.fillStyle = pc;
          c.fillRect(x - 1.5, y - 26, 3, 26);
        }
        const W6 = (2 * a + 0.1) / 6;
        for (let i = 0; i < 6; i++) {
          const u0 = -a - 0.05 + i * W6,
            u1 = u0 + W6;
          poly(
            [P(u0, -a * 0.7 - 0.12, 22), P(u1, -a * 0.7 - 0.12, 22), P(u1, 0, 31), P(u0, 0, 31)],
            i % 2 ? '#ddd6c4' : tdark(b.team),
          );
        }
        for (let i = 0; i < 6; i++) {
          const u0 = -a - 0.05 + i * W6,
            u1 = u0 + W6;
          poly([P(u0, a * 0.7 + 0.12, 22), P(u1, a * 0.7 + 0.12, 22), P(u1, 0, 31), P(u0, 0, 31)], i % 2 ? '#f5f0e4' : tc);
        }
        at(ix, iy);
        for (const [u, v, col] of [
          [-0.35, 0.25, '#e8d9a8'],
          [-0.1, 0.3, '#b2693a'],
          [0.15, 0.3, '#2f7a37'],
          [0.4, 0.2, '#3d7fe6'],
        ]) {
          const [x, y] = P(u, v, 9);
          ell(x, y - 2, 5, 4, col);
        }
      }
      break;
    }
    case 'foundry': {
      bldg(a, a * 0.75, 18 * hm, S, { nw: 3, roof: fut ? 'dome' : st == 'mod' ? 'flat' : 'gable', rh: 12 });
      at(ix, iy, a * 0.5, -a * 0.5);
      if (!fut) box(0.1, 0.1, 52 * hm, '#7c321c', '#a24a2b', '#8b3b22');
      at(ix, iy);
      if (b.done && Math.random() < 0.1) {
        at(ix, iy, a * 0.5, -a * 0.5);
        const [x, y] = P(0, 0, 54);
        G.fx.push({ k: 'smoke', x, y, vx: 6 + Math.random() * 6, vy: -14, l: 2, r: 5 });
        at(ix, iy);
      }
      if (b.done) {
        const [x, y] = P(0.1, a * 0.75 + 0.35, 0);
        c.save();
        c.translate(x, y - 8);
        c.rotate(-0.2);
        c.fillStyle = fut ? '#e6eef3' : '#2c2f33';
        c.fillRect(-8, -3, 20, 6);
        c.restore();
        const [fx, fy] = P(-a + 0.1, -a * 0.5, 30);
        flag(fx, fy + 10, 20, tc, time);
      }
      break;
    }
    case 'sigiriya': {
      const [x, y] = P(0, 0, 0),
        Hh = 110 * hm;
      c.beginPath();
      c.moveTo(x - 70, y + 6);
      c.bezierCurveTo(x - 72, y - Hh * 0.5, x - 58, y - Hh * 0.95, x - 20, y - Hh);
      c.bezierCurveTo(x + 20, y - Hh * 1.04, x + 54, y - Hh * 0.9, x + 62, y - Hh * 0.5);
      c.bezierCurveTo(x + 68, y - Hh * 0.2, x + 70, y, x + 66, y + 10);
      c.lineTo(x, y + 34);
      c.closePath();
      c.fillStyle = '#a65a37';
      c.fill();
      c.beginPath();
      c.moveTo(x + 4, y - Hh);
      c.bezierCurveTo(x + 30, y - Hh * 1.02, x + 54, y - Hh * 0.9, x + 62, y - Hh * 0.5);
      c.bezierCurveTo(x + 68, y - Hh * 0.2, x + 70, y, x + 66, y + 10);
      c.lineTo(x, y + 34);
      c.bezierCurveTo(x + 8, y - Hh * 0.3, x + 12, y - Hh * 0.7, x + 4, y - Hh);
      c.fillStyle = '#86462a';
      c.fill();
      for (let i = 0; i < 6; i++) {
        c.strokeStyle = 'rgba(60,25,10,.3)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(x - 60 + i * 8, y - Hh * 0.2 - i * 6);
        c.quadraticCurveTo(x - 30 + i * 10, y - Hh * 0.35 - i * 5, x + i * 9, y - Hh * 0.3 - i * 7);
        c.stroke();
      }
      if (b.done) {
        c.globalAlpha = 0.9;
        ell(x - 34, y - Hh * 0.52, 10, 6, '#5a2a14');
        for (let k = 0; k < 3; k++) {
          const fx2 = x - 40 + k * 6,
            fy2 = y - Hh * 0.52;
          ell(fx2, fy2 - 1, 1.6, 2.6, ['#e8a050', '#d8803a', '#f0b060'][k]);
          ell(fx2, fy2 - 4, 1.2, 1.2, '#c87a3a');
        }
        c.globalAlpha = 1;
        c.strokeStyle = 'rgba(242,214,138,.85)';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(x - 6, y - 20);
        c.lineTo(x - 22, y - Hh * 0.55);
        c.stroke();
        for (const [u0, v0, u1, v1] of [
          [0.95, -0.75, 1.45, 0.1],
          [-0.75, 0.95, 0.1, 1.45],
        ]) {
          poly([P(u0, v0, 0), P(u1, v0, 0), P(u1, v1, 0), P(u0, v1, 0)], '#cfc8b8');
          poly(
            [P(u0 + 0.06, v0 + 0.06, 0), P(u1 - 0.06, v0 + 0.06, 0), P(u1 - 0.06, v1 - 0.06, 0), P(u0 + 0.06, v1 - 0.06, 0)],
            '#3fa2bd',
          );
          for (let k = 0; k < 2; k++) {
            const [jx, jy] = P(u0 + (u1 - u0) * (0.3 + k * 0.4), v0 + (v1 - v0) * (0.3 + k * 0.4), 0),
              jh = 6 + Math.abs(Math.sin(time * 3 + k + u0)) * 5;
            c.globalAlpha = 0.8;
            line(jx, jy, jx, jy - jh, '#e6f7ff', 1.4);
            ell(jx, jy - jh, 2.4, 1.4, '#ffffff');
            c.globalAlpha = 1;
          }
        }
        ell(x - 4, y - Hh + 6, 48, 12, '#5f8f3f');
        ell(x - 10, y - Hh + 3, 30, 7, '#78aa4c');
        for (const dx of [-26, -6, 16]) {
          c.fillStyle = '#e6dccb';
          c.fillRect(x + dx - 5, y - Hh - 4, 10, 8);
          poly(
            [
              [x + dx - 7, y - Hh - 4],
              [x + dx + 7, y - Hh - 4],
              [x + dx, y - Hh - 10],
            ],
            '#b8562f',
          );
        }
        for (const dx of [-16, 10]) {
          c.beginPath();
          c.moveTo(x + dx - 8, y + 20);
          c.quadraticCurveTo(x + dx - 9, y + 8, x + dx, y + 6);
          c.quadraticCurveTo(x + dx + 9, y + 8, x + dx + 8, y + 20);
          c.closePath();
          c.fillStyle = '#d6c39a';
          c.fill();
          for (let k = -1; k <= 1; k++) line(x + dx + k * 4, y + 20, x + dx + k * 4, y + 16, '#8a7a5a', 1.2);
        }
        c.strokeStyle = '#e0d4bc';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x - 3, y + 16);
        c.lineTo(x - 6, y - 20);
        c.lineTo(x - 22, y - Hh * 0.55);
        c.lineTo(x - 14, y - Hh * 0.8);
        c.stroke();
        const [fx, fy] = [x - 20, y - Hh - 6];
        flag(fx, fy, 22, tc, time);
      }
      break;
    }
    case 'samudra': {
      poly([P(-1.45, -1.45, 0), P(1.45, -1.45, 0), P(1.45, 1.45, 0), P(-1.45, 1.45, 0)], '#9a9282');
      poly([P(-1.3, -1.3, 0), P(1.3, -1.3, 0), P(1.3, 1.3, 0), P(-1.3, 1.3, 0)], b.done ? '#2f93b5' : '#8a7a5a');
      poly([P(-1.45, 1.3, 0), P(1.45, 1.3, 0), P(1.45, 1.45, 5), P(-1.45, 1.45, 5)], '#b5ad9b');
      if (b.done) {
        {
          const [sx, sy] = P(1.42, -1.1, 5);
          poly(
            [
              [sx - 4, sy],
              [sx + 4, sy],
              [sx + 3, sy - 4],
              [sx - 3, sy - 4],
            ],
            '#9a9488',
          );
          poly(
            [
              [sx - 3, sy - 4],
              [sx + 3, sy - 4],
              [sx + 2.4, sy - 20],
              [sx - 2.4, sy - 20],
            ],
            '#8f8a80',
          );
          ell(sx, sy - 23, 2.8, 3.2, '#8f8a80');
          ell(sx, sy - 26, 3.2, 1.4, '#7f7a70');
          c.fillStyle = '#a8a296';
          c.fillRect(sx - 5, sy - 15, 6, 3);
        }
        {
          const [gx, gy] = P(0, 1.45, 0);
          c.fillStyle = '#8a8478';
          c.fillRect(gx - 8, gy - 14, 16, 10);
          c.fillStyle = '#5a544a';
          c.fillRect(gx - 5, gy - 12, 10, 8);
          c.globalAlpha = 0.7;
          c.fillStyle = '#bfe8f6';
          c.fillRect(gx - 4, gy - 4, 8, 6 + Math.sin(time * 4));
          c.globalAlpha = 1;
        }
        c.strokeStyle = 'rgba(255,255,255,.4)';
        c.lineWidth = 1.4;
        for (let i = 0; i < 7; i++) {
          const o = Math.sin(time * 1.1 + i * 1.7) * 8,
            [x, y] = P(-1 + i * 0.33, -0.8 + (i % 3) * 0.6, 0);
          c.beginPath();
          c.moveTo(x - 10 + o, y);
          c.lineTo(x + o, y + 3);
          c.stroke();
        }
        for (const [u, v] of [
          [-0.8, 0.6],
          [0.6, -0.7],
          [0.9, 0.8],
          [-0.3, -1],
        ]) {
          const [x, y] = P(u, v, 0);
          ell(x, y, 7, 3.5, '#3f8a3a');
          ell(x + 1, y - 2, 3, 3, '#f08ac0');
        }
        const [fx, fy] = P(1.4, 1.4, 5);
        flag(fx, fy, 22, tc, time);
      }
      break;
    }
    case 'kpalace': {
      at(ix, iy, -0.2, -0.25);
      bldg(1.15, 0.75, 26 * hm, SP.kan, { nw: 7, rh: 22, door: true });
      at(ix, iy, 0.95, 0.85);
      if (b.done) {
        box(0.32, 0.32, 34, '#f5f1e8', '#e8e2d4', '#cec6b3', 3);
        hip(0.4, 0.4, 34, 12, SP.kan.rf, SP.kan.rb, '#6a3020');
        hip(0.24, 0.24, 46, 10, SP.kan.rf, SP.kan.rb, '#6a3020');
      }
      at(ix, iy);
      if (b.done) {
        {
          const [mx, my] = P(-0.95, 0.95, 0);
          ell(mx, my + 4, 26, 9, '#3f8fb0');
          c.strokeStyle = 'rgba(255,255,255,.35)';
          c.lineWidth = 1;
          c.beginPath();
          c.ellipse(mx + Math.sin(time) * 3, my + 5, 14, 3, 0, 0, 7);
          c.stroke();
          c.fillStyle = '#f5f1e8';
          c.fillRect(mx - 9, my - 26, 18, 22);
          c.fillStyle = '#e3ddcf';
          c.fillRect(mx, my - 26, 9, 22);
          for (let k = 0; k < 3; k++) {
            c.fillStyle = '#5b3a24';
            c.fillRect(mx - 7 + k * 5, my - 20, 3, 6);
          }
          poly(
            [
              [mx - 12, my - 26],
              [mx + 12, my - 26],
              [mx + 7, my - 34],
              [mx - 7, my - 34],
            ],
            '#7f3d27',
          );
          poly(
            [
              [mx - 8, my - 34],
              [mx + 8, my - 34],
              [mx, my - 42],
            ],
            '#5d2a19',
          );
          ell(mx, my - 43, 2, 2, '#e0c060');
        }
        const N = 14;
        for (let i = 0; i < N; i++) {
          const u0 = -1.4 + (i * 2.6) / N,
            u1 = u0 + 2.6 / N;
          poly([P(u0, 1.42, 0), P(u1, 1.42, 0), P(u1, 1.42, 7), P(u0, 1.42, 7)], '#f4efe4');
          const [x, y] = P((u0 + u1) / 2, 1.42, 7);
          ell(x, y, 4, 2.5, '#f4efe4');
        }
        const [fx, fy] = P(-1.1, -0.8, 52);
        flag(fx, fy + 14, 26, tc, time);
      }
      break;
    }
    case 'ninearch': {
      const span = 1.4,
        Hh = 38 * hm;
      for (const v of [0.12]) {
        poly([P(-span, v, 0), P(span, v, 0), P(span, v, Hh), P(-span, v, Hh)], '#b7a48a');
      }
      poly([P(span, 0.12, 0), P(span, -0.12, 0), P(span, -0.12, Hh), P(span, 0.12, Hh)], '#958468');
      poly([P(-span, -0.12, Hh), P(span, -0.12, Hh), P(span, 0.12, Hh), P(-span, 0.12, Hh)], '#cbb99c');
      for (let i = 0; i < 9; i++) {
        const u = -span + 0.16 + (i * (2 * span - 0.32)) / 8,
          [x, y] = P(u, 0.12, 0);
        c.beginPath();
        c.moveTo(x - 9, y);
        c.lineTo(x - 9, y - Hh * 0.5);
        c.quadraticCurveTo(x, y - Hh * 0.82, x + 9, y - Hh * 0.5);
        c.lineTo(x + 9, y);
        c.closePath();
        c.fillStyle = 'rgba(60,80,50,.75)';
        c.fill();
      }
      if (b.done) {
        for (let r = 0; r < 2; r++)
          for (let k2 = 0; k2 < 7; k2++) {
            const [x, y] = P(-1.3 + k2 * 0.42, 0.45 + r * 0.3, 0);
            ell(x, y - 3, 6, 3.6, '#2f7a37');
            ell(x - 1, y - 5, 3.4, 1.6, '#5fae4a');
          }
        const k = ((time * 0.12) % 1) * 2.6 - 1.3;
        for (let j = 0; j < 4; j++) {
          at(ix, iy, k - j * 0.22, 0);
          box(0.1, 0.07, Hh + 10, j ? '#3b6fb0' : '#2a2a2a', j ? '#2f5f9a' : '#1f1f1f', j ? '#264f84' : '#151515', Hh);
          if (j) {
            for (let w = 0; w < 2; w++) {
              const [wx2, wy2] = P(-0.05 + w * 0.07, 0.07, Hh + 5);
              c.fillStyle = '#ffe9a8';
              c.fillRect(wx2 - 1, wy2 - 2, 2, 2);
            }
          } else {
            const [cx2, cy2] = P(0.05, 0, Hh + 10);
            c.fillStyle = '#2a2a2a';
            c.fillRect(cx2 - 1.5, cy2 - 6, 3, 6);
            if (Math.random() < 0.25) G.fx.push({ k: 'smoke', x: cx2, y: cy2 - 7, vx: -6, vy: -14, l: 1.4, r: 4 });
          }
        }
        at(ix, iy);
        const [fx, fy] = P(-span, 0, Hh);
        flag(fx, fy, 20, tc, time);
      }
      break;
    }
    case 'lotus': {
      const [x, y] = P(0, 0, 0),
        Hh = 200 * hm,
        nfL = nightF();
      box(0.95, 0.95, 5, '#d8dde1', '#c8ced3', '#b0b8be');
      for (let i = 0; i < 5; i++) {
        const [sx, sy] = P(-0.3 + i * 0.15, 0.98, 0);
        c.fillStyle = '#e8ecef';
        c.fillRect(sx - 5, sy - 1 - i * 0.6, 10, 1.6);
      }
      box(0.6, 0.6, 14, '#eef1f3', '#dde2e6', '#c4cbd0', 5);
      poly(
        [
          [x - 9, y - 10],
          [x + 9, y - 10],
          [x + 4, y - Hh * 0.78],
          [x - 4, y - Hh * 0.78],
        ],
        '#4c9a6a',
      );
      poly(
        [
          [x, y - 10],
          [x + 9, y - 10],
          [x + 4, y - Hh * 0.78],
          [x, y - Hh * 0.78],
        ],
        '#3a7d55',
      );
      if (b.done) {
        const ty = y - Hh * 0.8;
        for (let i = -4; i <= 4; i++) {
          c.save();
          c.translate(x, ty + 4);
          c.rotate(i * 0.3);
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(9, -14, 0, -24);
          c.quadraticCurveTo(-9, -14, 0, 0);
          c.fillStyle = nfL > 0.2 ? `hsl(${(time * 50 + i * 40) % 360},70%,${55 + 10 * nfL}%)` : i % 2 ? '#b860a0' : '#8a4a98';
          c.fill();
          c.restore();
        }
        for (let i = -3; i <= 3; i++) {
          c.save();
          c.translate(x, ty);
          c.rotate(i * 0.28);
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(12, -18, 0, -34);
          c.quadraticCurveTo(-12, -18, 0, 0);
          c.fillStyle =
            nfL > 0.2 ? `hsl(${(time * 50 + i * 40 + 180) % 360},75%,${60 + 10 * nfL}%)` : i % 2 ? '#c773b0' : '#9a5aa8';
          c.fill();
          c.restore();
        }
        c.strokeStyle = 'rgba(255,255,255,.85)';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(x, ty - 8, 14, 4, 0, 0, 7);
        c.stroke();
        for (let k = 0; k < 4; k++) {
          const yy = y - 14 - (k * (Hh * 0.78 - 20)) / 4;
          c.fillStyle = 'rgba(255,255,255,.5)';
          c.fillRect(x - 7, yy, 14, 1.4);
        }
        line(x, ty - 30, x, ty - 62, '#e8e8f0', 2);
        const nf = G && G.t != null ? nightF() : 0;
        if (nf > 0.1) {
          c.globalAlpha = 0.35 * nf;
          ell(x, ty - 14, 26, 26, '#ff7ad9');
          c.globalAlpha = 1;
        }
        const [fx, fy] = [x + 12, y - 12];
        flag(fx, fy, 18, tc, time);
      }
      break;
    }
    case 'wall':
    case 'gate': {
      const H = (b.done ? 1 : Math.max(0.25, b.prog)) * (st == 'mod' || fut ? 18 : 16),
        isG = b.type == 'gate';
      if (fut) {
        for (const [u, v] of [
          [-0.42, -0.42],
          [0.42, -0.42],
          [0.42, 0.42],
          [-0.42, 0.42],
        ]) {
          const [x, y] = P(u, v, 0);
          c.fillStyle = '#e8eef2';
          c.fillRect(x - 2, y - H - 6, 4, H + 6);
          ell(x, y - H - 7, 3, 3, '#47e3ff');
        }
        c.globalAlpha = 0.28 + 0.12 * Math.sin(time * 4 + b.id);
        box(0.42, 0.42, H, '#47e3ff', '#47e3ff', '#2fc6e0');
        c.globalAlpha = 1;
        if (isG) {
          poly([P(-0.15, 0.42, 0), P(0.15, 0.42, 0), P(0.15, 0.42, H * 0.8), P(-0.15, 0.42, H * 0.8)], tc);
        }
        break;
      }
      const W =
        st == 'anc' || st == 'pol'
          ? ['#c98c5e', '#b5764b', '#9a6240', '#e8dcc4']
          : st == 'kan'
            ? ['#f2eee4', '#e3ddcf', '#c9c1ae', '#ffffff']
            : st == 'col'
              ? ['#b4b1a6', '#a19e93', '#86837a', '#c8c5ba']
              : ['#cdd2d5', '#bcc1c4', '#a0a6aa', '#dfe3e6'];
      box(0.5, 0.5, H, W[3], W[1], W[2]);
      if (st == 'anc' || st == 'pol') {
        c.strokeStyle = 'rgba(80,40,20,.35)';
        c.lineWidth = 1;
        for (let z = 4; z < H; z += 4) {
          const [a1, b1] = P(-0.5, 0.5, z),
            [a2, b2] = P(0.5, 0.5, z),
            [a3, b3] = P(0.5, -0.5, z);
          c.beginPath();
          c.moveTo(a1, b1);
          c.lineTo(a2, b2);
          c.lineTo(a3, b3);
          c.stroke();
        }
      }
      if (st == 'kan') {
        for (const [u, v] of [
          [-0.25, 0.5],
          [0.25, 0.5],
          [0.5, 0.25],
          [0.5, -0.25],
        ]) {
          const [x, y] = P(u, v, H);
          ell(x, y, 5.5, 3, '#ffffff');
          ell(x, y + 1, 5.5, 1.2, 'rgba(0,0,0,.08)');
        }
        poly([P(-0.5, 0.5, H * 0.15), P(0.5, 0.5, H * 0.15), P(0.5, 0.5, H * 0.15 + 2), P(-0.5, 0.5, H * 0.15 + 2)], '#b8562f');
      }
      if (st == 'col') {
        for (const [u, v] of [
          [-0.5, 0.5],
          [0.5, 0.5],
          [0.5, -0.5],
        ]) {
          const [x, y] = P(u, v, H);
          c.fillStyle = W[0];
          c.fillRect(x - 3, y - 5, 6, 5);
        }
      }
      if (st == 'mod') {
        for (const u of [-0.25, 0.25]) {
          const [x, y] = P(u, 0.5, H * 0.5);
          c.fillStyle = 'rgba(240,200,40,.8)';
          c.fillRect(x - 3, y - 1, 6, 2);
        }
      }
      if (isG) {
        poly([P(-0.2, 0.5, 0), P(0.2, 0.5, 0), P(0.2, 0.5, H * 0.85), P(-0.2, 0.5, H * 0.85)], '#2a2014');
        poly(
          [P(-0.17, 0.5, 0), P(0.17, 0.5, 0), P(0.17, 0.5, H * 0.78), P(-0.17, 0.5, H * 0.78)],
          b.team ? mix(tc, '#6b4a2f', 0.5) : '#6b4a2f',
        );
        const [fx, fy] = P(0.45, 0.45, H);
        flag(fx, fy, 12, tc, time);
      }
      break;
    }
    case 'fishhut': {
      for (const [u, v] of [
        [-0.3, 0.3],
        [0.3, 0.3],
        [0.3, -0.3],
        [-0.3, -0.3],
      ]) {
        const [x, y] = P(u, v, 0);
        c.fillStyle = '#6b4a2f';
        c.fillRect(x - 1.3, y - 8, 2.6, 8);
      }
      box(0.32, 0.3, 18 * hm, old ? '#d8b07a' : S.w, old ? '#cba26c' : S.wl, old ? '#ab8452' : S.wr, 8);
      if (b.done) {
        old || st == 'col'
          ? hip(0.38, 0.36, 18, 9, old ? THATCH.rf : S.rf, old ? THATCH.rb : S.rb, '#a8873f')
          : hip(0.36, 0.34, 18, 5, '#8c959b', '#7d868c', '#6a7379');
        const [x, y] = P(0.55, -0.1, 0);
        c.strokeStyle = '#6b4a2f';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x - 8, y);
        c.lineTo(x - 8, y - 16);
        c.moveTo(x + 8, y);
        c.lineTo(x + 8, y - 16);
        c.stroke();
        c.strokeStyle = 'rgba(60,60,60,.55)';
        c.lineWidth = 0.7;
        for (let i = 0; i < 5; i++) {
          c.beginPath();
          c.moveTo(x - 8, y - 15 + i * 3);
          c.lineTo(x + 8, y - 15 + i * 3);
          c.stroke();
        }
        for (let i = 0; i < 5; i++) {
          c.beginPath();
          c.moveTo(x - 8 + i * 4, y - 15);
          c.lineTo(x - 8 + i * 4, y - 3);
          c.stroke();
        }
        const [fx, fy] = P(-0.3, -0.3, 26);
        flag(fx, fy, 12, tc, time);
      }
      break;
    }
    case 'pen': {
      const fence = st == 'mod' || fut ? '#9aa3a9' : '#7a5a3a';
      poly([P(-a, -a, 0), P(a, -a, 0), P(a, a, 0), P(-a, a, 0)], '#b99a62');
      for (let i = 0; i <= 8; i++) {
        for (const [u, v] of [
          [-a + (i * (2 * a)) / 8, a],
          [a, -a + (i * (2 * a)) / 8],
        ]) {
          const [x, y] = P(u, v, 0);
          c.fillStyle = fence;
          c.fillRect(x - 1, y - 9, 2, 9);
        }
      }
      {
        const [x0, y0] = P(-a, a, 6),
          [x1, y1] = P(a, a, 6),
          [x2, y2] = P(a, -a, 6);
        c.strokeStyle = fence;
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
      }
      if (b.done) {
        for (const [u, v, f, ph] of [
          [-0.3, -0.1, 1, 0],
          [0.25, 0.2, -1, 2],
        ]) {
          const [x, y] = P(u, v, 0),
            bob = Math.sin(time * 1.2 + ph + b.id) * 0.8;
          c.save();
          c.translate(x, y);
          c.scale(f, 1);
          ell(0, 1, 11, 3.5, 'rgba(0,0,0,.2)');
          c.fillStyle = '#3a3a3c';
          for (const lx of [-6, -2, 3, 7]) c.fillRect(lx - 1.2, -6, 2.4, 6);
          ell(0, -9, 11, 6, '#46464a');
          ell(10, -9 + bob, 4.5, 4, '#3f3f43');
          c.strokeStyle = '#d8d2c4';
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(12, -14 + bob, 4, Math.PI * 1.1, Math.PI * 1.9);
          c.stroke();
          c.restore();
        }
        for (const [u, v] of [
          [-0.45, 0.45],
          [-0.3, 0.5],
          [-0.15, 0.55],
        ]) {
          const [x, y] = P(u, v, 0);
          ell(x, y - 3, 3.5, 3.5, '#8a4a2a');
          ell(x, y - 6, 3.4, 1.2, '#f3efe4');
        }
      }
      break;
    }
    case 'shrine': {
      poly([P(-a, -a, 0), P(a, -a, 0), P(a, a, 0), P(-a, a, 0)], '#e9d9aa');
      const [cx5, cy5] = P(0, 0, 0);
      ell(cx5, cy5, 30, 15, 'rgba(150,110,60,.25)');
      for (const [u, v] of [
        [-a + 0.1, -a + 0.1],
        [a - 0.1, -a + 0.1],
        [a - 0.1, a - 0.1],
        [-a + 0.1, a - 0.1],
      ]) {
        const [x, y] = P(u, v, 0);
        c.fillStyle = '#8a6a45';
        c.fillRect(x - 1.5, y - 26, 3, 26);
      }
      if (b.done) {
        const [x0, y0] = P(-a + 0.1, a - 0.1, 26),
          [x1, y1] = P(a - 0.1, a - 0.1, 26),
          [x2, y2] = P(a - 0.1, -a + 0.1, 26);
        c.strokeStyle = '#c9b04a';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x0, y0);
        c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 8, x1, y1);
        c.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - 8, x2, y2);
        c.stroke();
        for (let i = 0; i <= 10; i++) {
          const f = i / 10,
            x = x0 + (x1 - x0) * f,
            y = y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * 8;
          poly(
            [
              [x - 2, y],
              [x + 2, y],
              [x, y + 7],
            ],
            i % 2 ? '#e8d45a' : '#bfd45a',
          );
        }
        for (let i = 1; i < 10; i++) {
          const f = i / 10,
            x = x1 + (x2 - x1) * f,
            y = y1 + (y2 - y1) * f - Math.sin(f * Math.PI) * 8;
          poly(
            [
              [x - 2, y],
              [x + 2, y],
              [x, y + 7],
            ],
            i % 2 ? '#e8d45a' : '#bfd45a',
          );
        }
        const mask = (x, y, s2, col) => {
          ell(x, y, 5 * s2, 6 * s2, col);
          ell(x - 2 * s2, y - 1.5 * s2, 1.6 * s2, 1.8 * s2, '#ffe14a');
          ell(x + 2 * s2, y - 1.5 * s2, 1.6 * s2, 1.8 * s2, '#ffe14a');
          ell(x - 2 * s2, y - 1.5 * s2, 0.7 * s2, 0.8 * s2, '#111');
          ell(x + 2 * s2, y - 1.5 * s2, 0.7 * s2, 0.8 * s2, '#111');
          c.fillStyle = '#fff';
          c.fillRect(x - 2.5 * s2, y + 2.5 * s2, 1 * s2, 2 * s2);
          c.fillRect(x + 1.5 * s2, y + 2.5 * s2, 1 * s2, 2 * s2);
          for (let k = -2; k <= 2; k++)
            poly(
              [
                [x + k * 2 * s2 - 1.2 * s2, y - 5 * s2],
                [x + k * 2 * s2 + 1.2 * s2, y - 5 * s2],
                [x + k * 2 * s2, y - 9 * s2],
              ],
              k % 2 ? '#2a8a3a' : '#e0a020',
            );
        };
        mask(...P(-0.2, a - 0.1, 20), 1, '#c8302a');
        mask(...P(a - 0.1, -0.2, 20), 1, '#1f6fb0');
        mask(...P(0.3, a - 0.1, 20), 0.85, '#e07a20');
        const fl = Math.sin(time * 12) * 1.5;
        ell(cx5, cy5, 6, 3, '#5a3a22');
        ell(cx5, cy5 - 4, 4, 6 + fl, '#ff9a2a');
        ell(cx5, cy5 - 6, 2.2, 4 + fl, '#ffe06a');
        if (Math.random() < 0.2)
          G.fx.push({ k: 'smoke', x: cx5, y: cy5 - 10, vx: (Math.random() - 0.5) * 6, vy: -18, l: 1.2, r: 3 });
        if (b.dance) {
          for (let k = 0; k < 3; k++) {
            const ang = time * 1.6 + k * 2.09,
              dx = Math.cos(ang) * 22,
              dy = Math.sin(ang) * 10,
              x = cx5 + dx,
              y = cy5 + dy,
              jump = Math.abs(Math.sin(time * 8 + k)) * 3;
            ell(x, y, 5, 2, 'rgba(0,0,0,.25)');
            poly(
              [
                [x - 5, y - 2 - jump],
                [x + 5, y - 2 - jump],
                [x + 3, y - 12 - jump],
                [x - 3, y - 12 - jump],
              ],
              '#f4efe4',
            );
            poly(
              [
                [x - 4, y - 12 - jump],
                [x + 4, y - 12 - jump],
                [x + 3, y - 19 - jump],
                [x - 3, y - 19 - jump],
              ],
              '#c8302a',
            );
            mask(x, y - 23 - jump, 0.75, k == 1 ? '#1f6fb0' : '#c8302a');
            const tx2 = x + Math.cos(ang * 2) * 8,
              ty2 = y - 20 - jump;
            line(x, y - 15 - jump, tx2, ty2, '#6b4a2f', 1.4);
            ell(tx2, ty2 - 2, 2.4, 3.4 + Math.random(), '#ffb02a');
          }
        }
      }
      break;
    }
    case 'lighthouse': {
      const [x, y] = P(0, 0, 0),
        Hh = 120 * hm;
      if (b.done) {
        c.strokeStyle = 'rgba(255,255,255,.6)';
        c.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) {
          const o = (time * 14 + k * 12) % 36;
          c.globalAlpha = 1 - o / 36;
          c.beginPath();
          c.ellipse(x, y + 4, 40 + o, 16 + o * 0.4, 0, 0.2, Math.PI - 0.2);
          c.stroke();
        }
        c.globalAlpha = 1;
      }
      box(0.95, 0.95, 8, '#8f8b7e', '#7f7b6e', '#6a665a');
      for (let i = 0; i < 8; i++) {
        const [bx2, by2] = P(-0.9 + i * 0.25, 0.95, 8);
        c.fillStyle = '#9a968a';
        c.fillRect(bx2 - 3, by2 - 4, 6, 4);
      }
      box(0.7, 0.7, 10, '#b4b1a6', '#a19e93', '#86837a', 8);
      c.fillStyle = '#f6f4ee';
      c.fillRect(x - 11, y - Hh, 22, Hh - 10);
      c.fillStyle = '#d9d6cc';
      c.fillRect(x, y - Hh, 11, Hh - 10);
      ell(x, y - 10, 11, 5, '#d9d6cc');
      for (let i = 1; i < 6; i++) {
        c.fillStyle = 'rgba(0,0,0,.18)';
        c.fillRect(x - 3, y - 14 - (i * Hh) / 6.5, 6, 7);
      }
      if (b.done) {
        ell(x, y - Hh, 14, 5, '#2d2d2d');
        c.fillStyle = '#2d2d2d';
        c.fillRect(x - 8, y - Hh - 16, 16, 16);
        c.fillStyle = 'rgba(255,235,150,.9)';
        c.fillRect(x - 6, y - Hh - 14, 12, 10);
        poly(
          [
            [x - 10, y - Hh - 16],
            [x + 10, y - Hh - 16],
            [x, y - Hh - 26],
          ],
          '#2d2d2d',
        );
        const nf = nightF();
        if (nf > 0.1) {
          c.save();
          c.globalAlpha = 0.35 * nf;
          c.translate(x, y - Hh - 9);
          c.rotate(Math.sin(time * 0.6) * 1.2);
          const g = c.createLinearGradient(0, 0, 180, 0);
          g.addColorStop(0, 'rgba(255,240,170,1)');
          g.addColorStop(1, 'rgba(255,240,170,0)');
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(180, -22);
          c.lineTo(180, 22);
          c.closePath();
          c.fill();
          c.restore();
        }
        const [fx, fy] = [x + 14, y - 12];
        flag(fx, fy, 16, tc, time);
      }
      break;
    }
    case 'indhall': {
      box(1.4, 1.4, 6, '#c9c5ba', '#bbb7ab', '#a09c90');
      for (let i = 0; i < 4; i++) {
        const [x, y] = P(-0.6 + i * 0.4, 1.5, 0);
        c.fillStyle = '#d8d4c8';
        c.fillRect(x - 6, y - 3 - i * 0.5, 12, 3);
      }
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 6; k++) {
          const u = -1.15 + k * 0.46,
            v = -1.1 + r * 0.72;
          const [x, y] = P(u, v, 6);
          c.fillStyle = '#f0ece2';
          c.fillRect(x - 2, y - 26 * hm, 4, 26 * hm);
          c.fillStyle = '#d6d0c2';
          c.fillRect(x, y - 26 * hm, 2, 26 * hm);
        }
      if (b.done) {
        hip(1.4, 1.4, 32, 14, '#8a3f27', '#5d2a19', '#6a3020');
        box(0.75, 0.75, 48, '#f4f0e7', '#e6e0d2', '#cdc5b2', 44);
        hip(0.85, 0.85, 48, 14, '#8a3f27', '#5d2a19', '#6a3020');
        for (const u of [-0.35, 0.35]) {
          const [x, y] = P(u, 1.55, 0);
          ell(x, y - 6, 4, 5, '#e3b84a');
          ell(x + 1, y - 11, 3, 3, '#e8c25a');
        }
        for (const [u, v] of [
          [1.5, 1.5],
          [-1.2, 1.6],
          [1.6, -1.2],
        ]) {
          const [x, y] = P(u, v, 0);
          flag(x, y, 30, u > 1.4 && v > 1.4 ? '#d8b257' : tc, time);
        }
        for (let k = 0; k < 6; k++) {
          const [x, y] = P(-1.3 + k * 0.5, 1.75, 0);
          ell(x, y - 3, 5, 3, '#3f8a3a');
          ell(x, y - 5, 1.4, 1.4, k % 2 ? '#f08ac0' : '#ffe14a');
        }
        const [fx, fy] = P(0, 0, 62);
        flag(fx, fy, 20, tc, time);
      }
      break;
    }
    case 'spire': {
      const [x, y] = P(0, 0, 0),
        Hh = 250 * hm;
      box(1.3, 1.3, 12, '#f2f6f9', '#e2e9ee', '#c9d4dc');
      poly(
        [
          [x - 26, y - 12],
          [x + 26, y - 12],
          [x + 4, y - Hh],
          [x - 4, y - Hh],
        ],
        '#f6f9fb',
      );
      poly(
        [
          [x, y - 12],
          [x + 26, y - 12],
          [x + 4, y - Hh],
          [x, y - Hh],
        ],
        '#d2dde5',
      );
      if (b.done) {
        for (let i = 1; i <= 4; i++) {
          const yy = y - 12 - (i * Hh) / 5.2,
            rr = 30 - i * 4;
          c.strokeStyle = 'rgba(71,227,255,' + (0.6 + 0.3 * Math.sin(time * 2 + i)) + ')';
          c.lineWidth = 2.5;
          c.beginPath();
          c.ellipse(x, yy + Math.sin(time * 1.5 + i) * 2, rr, rr * 0.3, 0, 0, 7);
          c.stroke();
        }
        for (let i = -2; i <= 2; i++) {
          c.save();
          c.translate(x, y - Hh * 0.55);
          c.rotate(i * 0.35);
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(10, -12, 0, -24);
          c.quadraticCurveTo(-10, -12, 0, 0);
          c.fillStyle = 'rgba(255,255,255,.9)';
          c.fill();
          c.restore();
        }
        ell(x, y - Hh - 2, 6, 6, '#47e3ff');
        c.globalAlpha = 0.3 + 0.2 * Math.sin(time * 3);
        ell(x, y - Hh - 2, 16, 16, '#47e3ff');
        c.globalAlpha = 1;
        for (let k = 0; k < 6; k++) {
          const a2 = time * 0.8 + k * 1.047,
            yy = y - Hh * 0.35 - Math.sin(time * 0.5 + k) * Hh * 0.25;
          ell(x + Math.cos(a2) * 46, yy + Math.sin(a2) * 12, 2.6, 2.6, '#bff6ff');
          c.globalAlpha = 0.25;
          ell(x + Math.cos(a2) * 46, yy + Math.sin(a2) * 12, 6, 6, '#47e3ff');
          c.globalAlpha = 1;
        }
        for (const sgn of [-1, 1]) {
          const px = x + sgn * 44,
            py = y - Hh * 0.42 + Math.sin(time + sgn) * 4;
          ell(px, py, 14, 5, '#eef3f6');
          c.strokeStyle = '#47e3ff';
          c.lineWidth = 1.4;
          c.beginPath();
          c.ellipse(px, py, 14, 5, 0, 0, Math.PI);
          c.stroke();
          line(px, py, x + sgn * 8, py + 10, 'rgba(200,240,255,.6)', 1);
        }
        const [fx, fy] = [x + 30, y - 14];
        flag(fx, fy, 20, tc, time);
      }
      break;
    }
  }
  c.globalAlpha = 1;
  finishBld(b, d, ix, iy, s, time);
}
function finishBld(b, d, ix, iy, s, time) {
  const a = s * 0.5 - 0.1;
  if (b.lv > 1 && b.id) lvDecor(b, ix, iy, time);
  if (!b.done && !d.flat && !d.wall) {
    at(ix, iy);
    scaffold(Math.min(a, 0.9), Math.min(a, 0.9), b.prog);
  }
  if (d.gar && b.done && G.ents) {
    const n = garCount(b);
    if (n) {
      const bx = ix + s * 18,
        by = iy - s * 22 - 20;
      c.fillStyle = 'rgba(42,35,23,.85)';
      c.beginPath();
      c.arc(bx, by, 8, 0, 7);
      c.fill();
      c.fillStyle = '#ffe08a';
      c.font = '700 10px Outfit,sans-serif';
      c.textAlign = 'center';
      c.fillText(n, bx, by + 3.5);
    }
  }
}

/* ---------- units ---------- */
const EG = (e) => (e <= 2 ? 0 : e - 2);
const SKIN = '#8a5a3c';
function drawUnit(u, time) {
  if (unitSprite(u, time)) return;
  const [ix, iy] = iso(u.x, u.y),
    tc = tcol(u.team),
    td = tdark(u.team),
    eg = EG(G.era[u.team]),
    moving = u.st == 'move' || (u.path && u.path.length);
  const bob = moving ? Math.abs(Math.sin(u.anim)) * 1.6 : 0,
    work = (u.st == 'gather' && u.ph == 'work') || (u.st == 'build' && !(u.path && u.path.length)) ? Math.sin(u.anim) * 2 : 0,
    lg = Math.max(0, u.lunge) * 3,
    sw = moving ? Math.sin(u.anim) * 2.2 : 0;
  if (u.type == 'boat') {
    drawBoat(ix, iy, u.face, eg, tc, time, u.st == 'gather', u.carry);
    return;
  }
  if (u.type == 'truck' || u.type == 'tank' || u.type == 'heli') {
    c.save();
    c.translate(ix, iy);
    c.scale(u.face * 1.15, 1.15);
    const lgv = Math.max(0, u.lunge) * 3;
    if (u.type == 'truck') drawTruckBody(eg, tc, time, lgv, moving);
    else if (u.type == 'tank') drawTankBody(eg, tc, time, lgv, moving);
    else drawHeli(eg, tc, time, lgv, 1);
    c.restore();
    if (moving && !U[u.type].air && eg < 4 && Math.random() < 0.08)
      G.fx.push({ k: 'dust', x: ix - u.face * 14, y: iy, vx: -u.face * 8, vy: -6, l: 0.7, r: 3 });
    return;
  }
  c.save();
  c.translate(ix, iy);
  c.scale(u.face * 1.25, 1.25);
  if (u.type == 'demon') {
    c.scale(1.6, 1.6);
    const fl = Math.sin(time * 10) * 1.5,
      st2 = Math.sin(u.anim) * 2;
    c.globalAlpha = 0.35;
    ell(0, -14, 14, 18, '#2a0a3a');
    c.globalAlpha = 1;
    ell(0, 2, 9, 3, 'rgba(0,0,0,.35)');
    line(-3, 0, -3 + st2 * 0.4, -9, '#1a1020', 3);
    line(3, 0, 3 - st2 * 0.4, -9, '#1a1020', 3);
    for (let k = -3; k <= 3; k++)
      poly(
        [
          [k * 2 - 1.5, -8],
          [k * 2 + 1.5, -8],
          [k * 2, -2],
        ],
        k % 2 ? '#3f6a2a' : '#2e5520',
      );
    poly(
      [
        [-6, -8],
        [6, -8],
        [5, -20],
        [-5, -20],
      ],
      '#1d1430',
    );
    line(5 + lg, -16, 12 + lg * 2, -26, '#5b3d24', 3);
    ell(12 + lg * 2, -27, 3, 3, '#3b2a1e');
    for (let k = -3; k <= 3; k++)
      poly(
        [
          [k * 2.4 - 1.6, -30],
          [k * 2.4 + 1.6, -30],
          [k * 2.6, -37 - Math.abs(Math.sin(time * 9 + k)) * 4 - fl],
        ],
        k % 2 ? '#ff8a2a' : '#ffd24a',
      );
    ell(0, -24, 7, 8, '#c8302a');
    ell(0, -21, 5, 3, '#a02020');
    ell(-3, -26, 2.4, 2.8, '#ffe14a');
    ell(3, -26, 2.4, 2.8, '#ffe14a');
    ell(-3, -26, 1, 1.2, '#000');
    ell(3, -26, 1, 1.2, '#000');
    c.fillStyle = '#fff';
    c.fillRect(-4, -19, 1.4, 3.2);
    c.fillRect(2.6, -19, 1.4, 3.2);
    c.fillStyle = '#1d1d1d';
    c.fillRect(-2.5, -20, 5, 1.2);
    const nf = G && G.t != null ? nightF() : 0;
    if (nf > 0.2) {
      c.globalAlpha = 0.5 * nf;
      ell(-3, -26, 4, 4, '#ffe14a');
      ell(3, -26, 4, 4, '#ffe14a');
      c.globalAlpha = 1;
    }
    c.restore();
    return;
  }
  if (u.type == 'elephant') {
    const mech = eg >= 4,
      arm = eg == 3,
      body = mech ? '#c9d2d9' : '#8b8f93',
      dk = mech ? '#9aa6af' : '#6f7377';
    ell(0, 2, 17, 6, 'rgba(0,0,0,.25)');
    c.fillStyle = dk;
    for (const x of [-9, -3, 5, 10]) c.fillRect(x - 2, -8 + (x % 2 ? sw : -sw) * 0.5, 5, 9);
    ell(0, -14 - bob, 15, 10, body);
    ell(13 + lg, -16 - bob, 7, 7, mech ? '#d8e0e6' : '#959a9f');
    c.strokeStyle = body;
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(18 + lg, -14 - bob);
    c.quadraticCurveTo(23 + lg, -6, 19 + lg, -1 + work);
    c.stroke();
    ell(9 + lg, -17 - bob, 4, 6, dk);
    c.strokeStyle = mech ? '#47e3ff' : '#f2efe6';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(16 + lg, -11 - bob);
    c.lineTo(21 + lg, -8 - bob);
    c.stroke();
    if (mech) {
      ell(15 + lg, -18 - bob, 1.6, 1.6, '#47e3ff');
    }
    if (arm) {
      c.fillStyle = '#6d7a74';
      c.fillRect(-12, -21 - bob, 22, 7);
    } else {
      poly(
        [
          [-12, -16 - bob],
          [10, -16 - bob],
          [8, -8 - bob],
          [-10, -8 - bob],
        ],
        eg >= 1 ? '#c99a2e' : tc,
      );
    }
    c.fillStyle = tc;
    c.fillRect(-8, -27 - bob, 13, 7);
    c.fillStyle = td;
    c.fillRect(-8, -27 - bob, 13, 2);
    ell(-1, -31 - bob, 3, 3, SKIN);
    c.restore();
    return;
  }
  if (u.type == 'rider') {
    if (eg >= 3) {
      ell(0, 2, 13, 4, 'rgba(0,0,0,.25)');
      if (eg == 4) {
        c.globalAlpha = 0.5 + 0.3 * Math.sin(time * 8);
        ell(0, 0, 12, 3, '#47e3ff');
        c.globalAlpha = 1;
      }
      const by = eg == 4 ? -6 - Math.sin(time * 3) * 1.5 : 0;
      if (eg == 3) {
        c.strokeStyle = '#222';
        c.lineWidth = 2.4;
        c.beginPath();
        c.arc(-8, -4, 4, 0, 7);
        c.arc(9, -4, 4, 0, 7);
        c.stroke();
      }
      poly(
        [
          [-10, -8 + by],
          [10, -9 + by],
          [12, -13 + by],
          [-6, -14 + by],
        ],
        eg == 4 ? '#eef3f6' : tc,
      );
      poly(
        [
          [-10, -8 + by],
          [10, -9 + by],
          [9, -7 + by],
          [-9, -6 + by],
        ],
        eg == 4 ? '#47e3ff' : td,
      );
      poly(
        [
          [-4, -14 + by],
          [3, -14 + by],
          [2, -25 + by],
          [-3, -25 + by],
        ],
        tc,
      );
      ell(0, -28 + by, 3, 3, eg == 4 ? '#e6eef3' : '#333');
      c.restore();
      return;
    }
    ell(0, 2, 12, 4.5, 'rgba(0,0,0,.25)');
    c.fillStyle = '#5a3a22';
    for (const x of [-7, -3, 4, 8]) c.fillRect(x - 1, -8, 2.5, 9 + (x > 0 ? sw : -sw) * 0.4);
    ell(0, -11 - bob, 10, 5.5, eg == 2 ? '#3b2a1e' : '#7a5232');
    c.strokeStyle = eg == 2 ? '#3b2a1e' : '#7a5232';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(8, -12 - bob);
    c.lineTo(12 + lg, -19 - bob);
    c.stroke();
    ell(13 + lg, -19 - bob, 3.5, 2.6, '#6a4428');
    poly(
      [
        [-4, -14 - bob],
        [4, -14 - bob],
        [3, -26 - bob],
        [-3, -26 - bob],
      ],
      tc,
    );
    ell(0, -29 - bob, 3, 3, SKIN);
    if (eg == 1) ell(0, -31 - bob, 3.4, 1.8, '#f4f0e6');
    if (eg == 2)
      poly(
        [
          [-3, -31 - bob],
          [3, -31 - bob],
          [2, -35 - bob],
          [-2, -35 - bob],
        ],
        '#222',
      );
    line(-2, -22 - bob, 14 + lg * 2, -30 - bob, '#ccc', 1.6);
    c.restore();
    return;
  }
  if (u.type == 'cannon') {
    ell(0, 2, 15, 5, 'rgba(0,0,0,.25)');
    const fut = eg >= 4;
    if (eg == 3) {
      poly(
        [
          [-12, -3],
          [9, -3],
          [11, -10],
          [-10, -10],
        ],
        '#5d6b62',
      );
      poly(
        [
          [4, -6],
          [10, -6],
          [10, -18],
          [4, -16],
        ],
        '#6d7b72',
      );
    } else
      poly(
        [
          [-12, -3],
          [9, -3],
          [11, -9],
          [-10, -9],
        ],
        fut ? '#dfe8ee' : '#7a5232',
      );
    c.save();
    c.translate(1 - lg * 1.5, -12);
    c.rotate(-0.28);
    c.fillStyle = fut ? '#f3f7fa' : eg == 3 ? '#4d5a52' : '#b0813a';
    c.fillRect(-5, -3.5, 22, 7);
    ell(17, 0, 2.4, 3.5, fut ? '#47e3ff' : '#1a1a1a');
    if (fut) {
      c.fillStyle = '#47e3ff';
      c.fillRect(0, -1, 14, 2);
    }
    c.restore();
    c.strokeStyle = fut ? '#9aa6af' : '#5b3d24';
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(-3, -5, 6, 0, 7);
    c.stroke();
    poly(
      [
        [-19, -3 - bob],
        [-13, -3 - bob],
        [-14, -13 - bob],
        [-18, -13 - bob],
      ],
      tc,
    );
    ell(-16, -15.5 - bob, 2.6, 2.6, SKIN);
    c.restore();
    return;
  }
  // humans
  const by = -bob,
    fut = eg >= 4,
    fem = u.fem;
  ell(0, 1, 6, 2.4, 'rgba(0,0,0,.25)');
  if (u.type == 'worker') {
    if (fem) {
      const skirt =
          eg == 0
            ? '#f4efe4'
            : eg == 1
              ? '#f4efe4'
              : eg == 2
                ? mix(tc, '#ffffff', 0.25)
                : eg == 3
                  ? mix(tc, '#ffffff', 0.45)
                  : '#eef3f6',
        top = eg == 0 ? '#f4efe4' : eg == 1 ? tc : eg == 2 ? mix(tc, '#000000', 0.15) : eg == 3 ? '#f3efe6' : '#dfe8ee';
      poly(
        [
          [-5, 0 + by * 0.3],
          [5, 0 + by * 0.3],
          [3, -11 + by],
          [-3, -11 + by],
        ],
        skirt,
      );
      if (eg <= 1) {
        c.fillStyle = tc;
        c.fillRect(-5, -1 + by * 0.3, 10, 1.6);
      }
      poly(
        [
          [-3.2, -11 + by],
          [3.2, -11 + by],
          [2.8, -18 + by],
          [-2.8, -18 + by],
        ],
        top,
      );
      if (eg == 2) line(-3, -18 + by, 4, -6 + by, mix(tc, '#000000', 0.3), 2.4);
      if (eg >= 1 && eg <= 2)
        poly(
          [
            [-3.2, -17 + by],
            [-1, -17 + by],
            [-1.6, -13 + by],
            [-3.6, -14 + by],
          ],
          SKIN,
        );
      ell(0, -21 + by, 3.2, 3.2, fut ? '#dfe8ee' : SKIN);
      ell(-2.4, -22 + by, 2.2, 2.2, '#1d1510');
      ell(0, -23.4 + by, 3, 1.4, '#1d1510');
      if (fut) {
        c.fillStyle = '#47e3ff';
        c.fillRect(-0.5, -22 + by, 4, 1.6);
      }
    } else {
      line(-2, 0, -1.5 + sw * 0.5, -6, '#3e2a1c', 2);
      line(2, 0, 1.5 - sw * 0.5, -6, '#3e2a1c', 2);
      const low =
          eg == 0 ? '#f4efe4' : eg == 1 ? '#c8a35a' : eg == 2 ? mix(tc, '#2a2317', 0.35) : eg == 3 ? '#3a4a66' : '#e6edf2',
        top = eg <= 1 ? SKIN : eg == 2 ? '#f4f0e6' : eg == 3 ? tc : '#f4f8fb';
      poly(
        [
          [-4.5, -3 + by],
          [4.5, -3 + by],
          [4, -10 + by],
          [-4, -10 + by],
        ],
        low,
      );
      if (eg == 2) {
        c.strokeStyle = 'rgba(255,255,255,.35)';
        c.lineWidth = 0.8;
        for (let k = -3; k <= 3; k += 2) {
          c.beginPath();
          c.moveTo(k, -3 + by);
          c.lineTo(k, -10 + by);
          c.stroke();
        }
      }
      poly(
        [
          [-4, -10 + by],
          [4, -10 + by],
          [3, -18 + by],
          [-3, -18 + by],
        ],
        top,
      );
      if (eg <= 1) line(-3.5, -17 + by, 3.5, -11 + by, tc, 2.4);
      if (fut) {
        c.fillStyle = tc;
        c.fillRect(-3, -15 + by, 6, 2);
      }
      ell(0, -21 + by, 3.3, 3.3, fut ? '#dfe8ee' : SKIN);
      ell(0, -23.6 + by, 3.2, 1.4, '#1d1510');
      if (eg == 1) ell(0, -23.5 + by, 3.8, 1.8, '#f4f0e6');
      if (eg == 2) ell(0, -23 + by, 6, 1.8, '#d9c38a');
      if (eg == 3) {
        ell(0, -23.5 + by, 3.6, 2, tc);
        c.fillStyle = tc;
        c.fillRect(0, -24 + by, 5, 1.5);
      }
      if (fut) {
        c.fillStyle = '#47e3ff';
        c.fillRect(-1, -22 + by, 5, 1.8);
      }
    }
    if (u.sick > 0) {
      c.fillStyle = 'rgba(120,200,80,.85)';
      for (let k = 0; k < 3; k++) {
        const a2 = time * 3 + k * 2.1;
        ell(Math.cos(a2) * 4, -29 + by + Math.sin(a2) * 1.5, 1.2, 1.2, '#8fd14f');
      }
    }
    ell(-5, -12 + by, 3.6, 3.4, eg >= 3 ? '#5a6670' : '#9a6a35');
    if (u.carry > 0)
      ell(
        -5,
        -15 + by,
        3,
        1.8,
        u.ctype == 'wood' ? '#a0703f' : u.ctype == 'stone' ? '#c8ccd2' : u.ctype == 'gem' ? '#3d7fe6' : '#f2e8c8',
      );
    if (work) line(3, -13 + by, 8, -17 + by + work * 2, '#5b3d24', 1.6);
  } else {
    line(-2, 0, -1.5 + sw * 0.5, -7, eg == 3 ? '#4f5c47' : '#3e2a1c', 2);
    line(2, 0, 1.5 - sw * 0.5, -7, eg == 3 ? '#4f5c47' : '#3e2a1c', 2);
    const lowc = eg == 0 ? '#f4efe4' : eg == 1 ? '#f4efe4' : eg == 2 ? '#f4f0e6' : eg == 3 ? '#5d6b55' : '#e6edf2',
      coat = eg == 0 ? SKIN : eg == 1 ? '#f4efe4' : eg == 2 ? tc : eg == 3 ? '#5d6b55' : '#eef3f6';
    poly(
      [
        [-4.6, -6 + by],
        [4.6, -6 + by],
        [4.2, -11 + by],
        [-4.2, -11 + by],
      ],
      lowc,
    );
    poly(
      [
        [-4.2, -11 + by],
        [4.2, -11 + by],
        [3, -18 + by],
        [-3, -18 + by],
      ],
      coat,
    );
    if (eg <= 1) {
      c.fillStyle = tc;
      c.fillRect(-4.3, -12 + by, 8.6, 2.2);
      line(-3, -17 + by, 3, -12 + by, eg ? '#c8302a' : tc, 1.8);
    }
    if (eg == 2 || eg == 3) {
      line(-3, -17 + by, 3, -11 + by, eg == 2 ? '#f4f0e6' : tc, 1.6);
      line(3, -17 + by, -3, -11 + by, eg == 2 ? '#f4f0e6' : tc, 1.6);
    }
    if (fut) {
      c.fillStyle = tc;
      c.fillRect(-3, -15 + by, 6, 3);
    }
    ell(0, -21 + by, 3.3, 3.3, fut ? '#dfe8ee' : SKIN);
    if (eg == 0) {
      ell(0, -23.6 + by, 3.2, 1.5, '#1d1510');
      ell(0, -25 + by, 1.8, 1.6, '#1d1510');
    }
    if (eg == 1) {
      ell(0, -23.5 + by, 4, 2.4, '#f4f0e6');
      ell(1.5, -25 + by, 1.6, 1.6, '#c8302a');
    }
    if (eg == 2) {
      poly(
        [
          [-3, -23 + by],
          [3, -23 + by],
          [2.5, -28.5 + by],
          [-2.5, -28.5 + by],
        ],
        '#1d1d1d',
      );
      c.fillStyle = tc;
      c.fillRect(-3, -24.5 + by, 6, 1.4);
    }
    if (eg == 3) ell(0, -23 + by, 4.2, 2.6, '#4f5c47');
    if (fut) {
      c.fillStyle = '#47e3ff';
      c.fillRect(-1, -22 + by, 5, 1.8);
      ell(0, -23.5 + by, 3.8, 2, '#f4f8fb');
    }
    if (u.type == 'soldier') {
      if (eg == 0) {
        line(5 + lg, -4 + by, 7 + lg * 2, -30 + by, '#5b3d24', 1.8);
        poly(
          [
            [7 + lg * 2, -30 + by],
            [5.5 + lg * 2, -25 + by],
            [8.5 + lg * 2, -25 + by],
          ],
          '#e8e8e8',
        );
        ell(-4, -12 + by, 4.8, 5.8, td);
        ell(-4, -12 + by, 2, 2.6, '#e6c06a');
      } else if (eg == 1) {
        c.strokeStyle = '#e8e8e8';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(3, -12 + by);
        c.quadraticCurveTo(10 + lg * 2, -20 + by, 8 + lg * 2, -27 + by);
        c.stroke();
        ell(3, -12 + by, 1.6, 1.6, '#e0b030');
        ell(-4, -12 + by, 4.6, 5.6, '#9a6a35');
        ell(-4, -12 + by, 3.2, 4, td);
        ell(-4, -12 + by, 1.4, 1.8, '#e6c06a');
      } else if (eg <= 3) {
        line(-2, -8 + by, 12 + lg * 2, -20 + by, eg == 2 ? '#6b4a2f' : '#333', 2.2);
        line(12 + lg * 2, -20 + by, 15 + lg * 2, -22.5 + by, '#ddd', 1.4);
      } else {
        line(4 + lg, -2 + by, 8 + lg * 2, -32 + by, '#dfe8ee', 2);
        c.globalAlpha = 0.8;
        line(8 + lg * 2, -32 + by, 9 + lg * 2, -37 + by, '#47e3ff', 3);
        c.globalAlpha = 1;
        poly(
          [
            [-9, -17 + by],
            [-2, -19 + by],
            [-2, -6 + by],
            [-9, -8 + by],
          ],
          'rgba(71,227,255,.35)',
        );
      }
    } else if (u.type == 'archer') {
      if (eg <= 1) {
        c.strokeStyle = '#6b4a2f';
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc(5, -14 + by, 8, -1.2, 1.2);
        c.stroke();
        c.strokeStyle = '#ddd';
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(5 + 8 * Math.cos(1.2), -14 + by - 8 * Math.sin(1.2));
        c.lineTo(5 - lg, -14 + by);
        c.lineTo(5 + 8 * Math.cos(1.2), -14 + by + 8 * Math.sin(1.2));
        c.stroke();
        ell(-4, -15 + by, 1.6, 4, '#8a5a2a');
      } else if (eg <= 3) {
        line(-3, -14 + by, 13, -17 + by, eg == 2 ? '#5b3d24' : '#2a2a2a', 2.4);
        if (lg > 1) {
          ell(14, -17.4 + by, 3, 2, '#ffe28a');
        }
      } else {
        line(-3, -14 + by, 12, -17 + by, '#dfe8ee', 3);
        line(12, -17 + by, 14, -17.4 + by, '#47e3ff', 3);
      }
    }
  }
  c.restore();
}
function drawBoat(ix, iy, face, eg, tc, time, fishing, carry) {
  c.save();
  c.translate(ix, iy + Math.sin(time * 2 + ix) * 1.2);
  c.scale(face * 1.2, 1.2);
  c.globalAlpha = 0.35;
  ell(0, 2, 18, 4, '#ffffff');
  c.globalAlpha = 1;
  if (eg >= 4) {
    ell(0, -2, 16, 5, '#f2f6f9');
    ell(0, -3, 13, 3.5, '#ffffff');
    c.globalAlpha = 0.4 + 0.2 * Math.sin(time * 6);
    ell(0, 2, 16, 3, '#47e3ff');
    c.globalAlpha = 1;
    ell(4, -7, 4, 3, 'rgba(71,227,255,.6)');
  } else if (eg == 3) {
    poly(
      [
        [-16, -2],
        [14, -2],
        [18, -7],
        [-14, -7],
      ],
      '#f4f6f8',
    );
    poly(
      [
        [-16, -2],
        [14, -2],
        [13, 0],
        [-14, 0],
      ],
      tc,
    );
    c.fillStyle = '#333';
    c.fillRect(-17, -6, 3, 7);
  } else {
    poly(
      [
        [-17, -3],
        [15, -3],
        [19, -7],
        [-18, -7],
      ],
      '#7a5232',
    );
    poly(
      [
        [-17, -3],
        [15, -3],
        [14, -1],
        [-15, -1],
      ],
      '#5d3d22',
    );
    c.strokeStyle = '#6b4a2f';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-6, -6);
    c.quadraticCurveTo(-6, -14, -2, -15);
    c.moveTo(6, -6);
    c.quadraticCurveTo(6, -14, 2, -15);
    c.stroke();
    ell(0, -15, 12, 1.6, '#8a6a45');
    c.strokeStyle = '#5b3d24';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(2, -7);
    c.lineTo(2, -34);
    c.stroke();
    poly(
      [
        [3, -33],
        [15, -30],
        [14, -10],
        [3, -9],
      ],
      eg == 2 ? mix(tc, '#f4efe4', 0.6) : '#efe6cf',
    );
    poly(
      [
        [3, -33],
        [15, -30],
        [15, -28],
        [3, -31],
      ],
      tc,
    );
  }
  poly(
    [
      [-8, -7],
      [-4, -7],
      [-5, -14],
      [-7, -14],
    ],
    eg >= 3 ? tc : '#f4efe4',
  );
  ell(-6, -16.5, 2.4, 2.4, '#8a5a3c');
  if (fishing) {
    c.strokeStyle = 'rgba(60,40,20,.8)';
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(-6, -14);
    c.lineTo(-20, -22);
    c.lineTo(-24, 2 + Math.sin(time * 3) * 1.5);
    c.stroke();
  }
  if (carry > 0) ell(8, -9, 3.5, 2, '#c8d6e0');
  c.restore();
}
function drawDeco(o, time) {
  const [ix, iy] = iso(o.x + 0.5, o.y + 0.5);
  at(ix, iy);
  const sp = decoSprite(o.k);
  if (sp) return spriteAt(sp, ix, iy, o.k == 'stupa' ? 0.7 + 0.3 * o.big : 1);
  if (o.k == 'stupa') {
    const s = o.big;
    poly([P(-0.95, -0.95, 0), P(0.95, -0.95, 0), P(0.95, 0.95, 0), P(-0.95, 0.95, 0)], '#bdb6a5');
    box(0.85, 0.85, 6, '#d8d2c4', '#c8c1b1', '#aca594');
    for (const [u, v] of [
      [-0.9, 0.9],
      [0, 0.95],
      [0.9, 0.9],
      [0.95, 0],
    ]) {
      const [x, y] = P(u, v, 0);
      c.fillStyle = '#cfc8b8';
      c.fillRect(x - 1.5, y - 9, 3, 9);
    }
    const [x, y] = P(0, 0, 6);
    const R2 = 34 * s,
      g = c.createLinearGradient(x - R2, y - R2, x + R2, y);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#dcd6ca');
    c.beginPath();
    c.moveTo(x - R2, y);
    c.bezierCurveTo(x - R2, y - R2 * 1.25, x + R2, y - R2 * 1.25, x + R2, y);
    c.ellipse(x, y, R2, R2 * 0.32, 0, 0, Math.PI);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    for (let k = 0; k < 3; k++) {
      c.strokeStyle = 'rgba(150,140,120,.35)';
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(x, y - k * 3, R2 * (1 - k * 0.02), R2 * 0.32, 0, 0, Math.PI);
      c.stroke();
    }
    const top = y - R2 * 0.94;
    c.fillStyle = '#f2efe8';
    c.fillRect(x - 7 * s, top - 9 * s, 14 * s, 9 * s);
    c.fillStyle = '#ddd7cb';
    c.fillRect(x, top - 9 * s, 7 * s, 9 * s);
    poly(
      [
        [x - 4 * s, top - 9 * s],
        [x + 4 * s, top - 9 * s],
        [x + 1 * s, top - 34 * s],
        [x - 1 * s, top - 34 * s],
      ],
      '#d9d3c6',
    );
    ell(x, top - 35 * s, 2 * s, 2 * s, '#e0c060');
    c.globalAlpha = 0.25;
    ell(x - R2 * 0.45, y - R2 * 0.6, R2 * 0.25, R2 * 0.4, '#ffffff');
    c.globalAlpha = 1;
  } else {
    poly([P(-0.95, -0.95, 0), P(0.95, -0.95, 0), P(0.95, 0.95, 0), P(-0.95, 0.95, 0)], '#b9b2a1');
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) {
        if ((r * 4 + k + o.x) % 5 == 0) continue;
        const [x, y] = P(-0.7 + k * 0.47, -0.7 + r * 0.47, 0),
          h = (r * 7 + k * 3 + o.y) % 3 == 0 ? 10 : 24;
        c.fillStyle = '#cdc6b5';
        c.fillRect(x - 2, y - h, 4, h);
        c.fillStyle = '#b3ac9b';
        c.fillRect(x, y - h, 2, h);
        c.fillStyle = '#d9d3c3';
        c.fillRect(x - 2.6, y - h - 1.6, 5.2, 1.6);
      }
    const [x, y] = P(0, 0.95, 0);
    ell(x, y, 11, 4.5, '#e4dece');
    c.strokeStyle = 'rgba(120,100,80,.5)';
    c.lineWidth = 1;
    for (let r = 3; r < 11; r += 2.5) {
      c.beginPath();
      c.ellipse(x, y, r, r * 0.42, 0, Math.PI, 0);
      c.stroke();
    }
  }
}
function drawStilt(o, time) {
  if (stiltSprite(o, time)) return;
  const [ix, iy] = iso(o.x, o.y);
  const x = ix + 8,
    y = iy;
  line(x, y + 2, x - 3, y - 16, '#6b4a2f', 1.6);
  line(x - 9, y - 11, x + 3, y - 11, '#6b4a2f', 1.4);
  c.globalAlpha = 0.35;
  c.strokeStyle = '#fff';
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(x, y + 2, 6 + Math.sin(time * 2 + o.ph) * 1.5, 2, 0, 0, 7);
  c.stroke();
  c.globalAlpha = 1;
  poly(
    [
      [x - 6, y - 11],
      [x, y - 11],
      [x - 1, y - 18],
      [x - 5, y - 18],
    ],
    '#f4efe4',
  );
  ell(x - 3, y - 20.5, 2.4, 2.4, '#8a5a3c');
  ell(x - 3, y - 22.5, 3.6, 1.2, '#d9c38a');
  const rod = Math.sin(time * 1.3 + o.ph) * 2;
  c.strokeStyle = '#5b3d24';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x - 1, y - 15);
  c.lineTo(x + 16, y - 26 + rod);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.6)';
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(x + 16, y - 26 + rod);
  c.lineTo(x + 18, y + 1);
  c.stroke();
}
function drawSay(f) {
  const u = f.u;
  if (!u || !alive(u) || u.gar) return;
  const [ix, iy] = feet(u),
    y = iy - tall(u) - 12;
  c.font = '700 15px "Abhaya Libre","Noto Serif Sinhala",Outfit,sans-serif';
  const w = c.measureText(f.txt).width + 14;
  c.globalAlpha = Math.min(1, f.l * 2);
  c.fillStyle = '#fffdf6';
  c.strokeStyle = '#b0822a';
  c.lineWidth = 1.2;
  c.beginPath();
  c.roundRect ? c.roundRect(ix - w / 2, y - 20, w, 20, 8) : c.rect(ix - w / 2, y - 20, w, 20);
  c.fill();
  c.stroke();
  poly(
    [
      [ix - 4, y],
      [ix + 4, y],
      [ix, y + 6],
    ],
    '#fffdf6',
  );
  c.fillStyle = '#2a2317';
  c.textAlign = 'center';
  c.fillText(f.txt, ix, y - 6);
  c.globalAlpha = 1;
}
function drawCrit(a, time) {
  if (critSprite(a, time)) return;
  const [ix, iy] = iso(a.x, a.y);
  c.save();
  c.translate(ix, iy);
  c.scale(a.face, 1);
  const w = a.w <= 0 ? Math.sin(a.anim) : 0;
  if (a.k == 'dog') {
    ell(0, 1, 6, 2, 'rgba(0,0,0,.2)');
    c.fillStyle = '#b07a3e';
    for (const x of [-4, -1, 2, 4]) c.fillRect(x - 0.8, -4, 1.6, 4 + (x % 2 ? w : -w) * 0.5);
    ell(0, -5, 6, 3, '#c08a4e');
    ell(6, -7, 2.6, 2.4, '#c08a4e');
    poly(
      [
        [5, -9],
        [6.5, -9],
        [5.6, -11],
      ],
      '#8a5a2a',
    );
    line(-6, -6, -8, -9 + Math.sin(time * 8) * 1.5, '#c08a4e', 1.4);
  } else if (a.k == 'ele') {
    const s = a.big;
    c.scale(s, s);
    ell(0, 2, 15, 5, 'rgba(0,0,0,.2)');
    c.fillStyle = '#7a7d80';
    for (const x of [-8, -2, 5, 9]) c.fillRect(x - 2, -8 + (x % 2 ? w : -w), 4.5, 9);
    ell(0, -13, 14, 9, '#8f9396');
    ell(12, -15, 6.5, 6.5, '#999da0');
    c.strokeStyle = '#8f9396';
    c.lineWidth = 3.6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(16, -13);
    c.quadraticCurveTo(21, -6, 18, -1);
    c.stroke();
    ell(8, -16, 4, 6, '#7d8184');
    line(15, -11, 19, -9, '#f2efe6', 1.6);
  } else {
    ell(0, 1, 5, 2, 'rgba(0,0,0,.2)');
    if (a.w > 0 && Math.sin(time * 0.5 + a.x) > 0.6) {
      for (let i = -4; i <= 4; i++) {
        const ang = -Math.PI / 2 + i * 0.28;
        line(-3, -6, -3 + Math.cos(ang) * 14, -6 + Math.sin(ang) * 14, '#2f8a5a', 2.4);
        ell(-3 + Math.cos(ang) * 13, -6 + Math.sin(ang) * 13, 1.8, 1.8, '#2a5fd0');
      }
    } else {
      line(-2, -6, -14, -4, '#2f8a5a', 3);
    }
    ell(0, -7, 4, 3.4, '#2a5fd0');
    line(2, -9, 4, -15, '#2a5fd0', 2);
    ell(4.5, -16, 1.8, 1.8, '#2a5fd0');
    line(4.5, -18, 4.5, -20, '#2a5fd0', 0.8);
    line(-1, -4, -1, 0, '#8a7a5a', 1);
    line(1, -4, 1, 0, '#8a7a5a', 1);
  }
  c.restore();
}
function hpBar(x, y, w, f) {
  c.fillStyle = 'rgba(0,0,0,.55)';
  c.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
  c.fillStyle = f > 0.5 ? '#6fd65a' : f > 0.25 ? '#f5c23a' : '#ff6b5e';
  c.fillRect(x - w / 2, y, w * f, 3);
}

export { ell, flag, line, drawRes, drawBld, drawUnit, drawDeco, drawStilt, drawSay, drawCrit, hpBar };
