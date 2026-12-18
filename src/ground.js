import { G, c, TW, TH, cam, DPR, set_c } from './core.js';
import { isWater, iso, idx } from './sim.js';
import { ell, drawRes, flag } from './draw.js';
import { resSprite, natSprite, spriteAt } from './sprites.js';
import { AMT } from './map.js';
import { tcol } from './data.js';
import { seaAround } from './vision.js';

/* ---------- ground: soft blended terrain, coast and water ----------
   Each 12x12 block of tiles is painted once into a small texture and then drawn by the
   graphics card, instead of drawing every tile as a flat diamond on every frame. */
const CH_T = 12,
  CH_K = 8,
  CH_W = CH_T * CH_K + 2;
let chunks = new Map();
function groundReset() {
  chunks = new Map();
}
function groundDirty(x, y) {
  const a = Math.floor(x / CH_T),
    b = Math.floor(y / CH_T);
  for (let j = b - 1; j <= b + 1; j++)
    for (let i = a - 1; i <= a + 1; i++) {
      if (x < i * CH_T - 2 || x > (i + 1) * CH_T + 1 || y < j * CH_T - 2 || y > (j + 1) * CH_T + 1) continue;
      const k = chunks.get(i + ',' + j);
      if (k) k.dirty = 1;
    }
}
function waterDepth() {
  const n = G.n,
    D = new Uint8Array(G.N).fill(12),
    Q = [];
  for (let i = 0; i < G.N; i++)
    if (!isWater(G.tiles[i])) {
      D[i] = 0;
      Q.push(i);
    }
  for (let h = 0; h < Q.length; h++) {
    const i = Q[h],
      x = i % n,
      y = (i - x) / n;
    if (D[i] >= 12) continue;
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
  return D;
}
const GC = {
  g: [126, 186, 78],
  x: [132, 180, 82],
  d: [196, 122, 76],
  s: [236, 218, 166],
  j: [82, 146, 66],
  p: [142, 190, 92],
  r: [150, 156, 128],
  m: [168, 124, 82],
  b: [122, 184, 78],
  h: [168, 176, 120],
  q: [226, 208, 152],
  v: [74, 52, 48],
};
const h2 = (x, y) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const vn = (x, y) => {
  const X = Math.floor(x),
    Y = Math.floor(y),
    a = x - X,
    b = y - Y,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b);
  return (h2(X, Y) * (1 - u) + h2(X + 1, Y) * u) * (1 - v) + (h2(X, Y + 1) * (1 - u) + h2(X + 1, Y + 1) * u) * v;
};
const SEA = [42, 133, 173],
  DEEP = [24, 92, 132],
  SHAL = [104, 196, 200],
  LAKE = [70, 164, 190],
  FOAM = [240, 250, 246],
  WETS = [206, 184, 132];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function groundAt(x, y) {
  const n = G.n,
    w1 = vn(x * 0.9, y * 0.9) - 0.5,
    w2 = vn(x * 0.9 + 50, y * 0.9 + 9) - 0.5,
    wx = x + w1 * 0.9,
    wy = y + w2 * 0.9;
  const X = Math.floor(wx),
    Y = Math.floor(wy),
    fx = wx - X,
    fy = wy - Y,
    sm = (v) => {
      v = Math.max(0, Math.min(1, (v - 0.5) * 1.9 + 0.5));
      return v * v * (3 - 2 * v);
    },
    u = sm(fx),
    v = sm(fy);
  let land = 0,
    r = 0,
    g = 0,
    b = 0,
    dep = 0,
    lake = 0;
  for (let k = 0; k < 4; k++) {
    const i = k & 1,
      j = k >> 1,
      q = (i ? fx : 1 - fx) * (j ? fy : 1 - fy),
      s = (i ? u : 1 - u) * (j ? v : 1 - v),
      tx = Math.max(0, Math.min(n - 1, X + i)),
      ty = Math.max(0, Math.min(n - 1, Y + j)),
      I = ty * n + tx,
      t = G.tiles[I];
    if (t.t == 'o' || t.t == 'w') {
      dep += q * G.dep[I];
      if (t.t == 'w') lake += q;
    } else {
      land += q;
      const C2 = GC[t.t] || GC.g,
        e = s + 0.0001;
      r += C2[0] * e;
      g += C2[1] * e;
      b += C2[2] * e;
    }
  }
  // past the edge of an island map the bottom drops away, until the sea is one even blue
  const out = Math.hypot(Math.max(0, -x, x - n + 1), Math.max(0, -y, y - n + 1));
  dep += out * 0.9;
  const L = land + (vn(x * 2.3 + 7, y * 2.3) - 0.5) * 0.16;
  let C2;
  if (L > 0.5) {
    const tot = 1 / Math.max(0.0001, sumLand(X, Y, u, v));
    C2 = [r * tot, g * tot, b * tot];
    const big = vn(x * 0.16 + 3, y * 0.16) - 0.5,
      fine = vn(x * 3.1, y * 3.1) - 0.5,
      k = 1 + big * 0.2 + fine * 0.1;
    C2 = [C2[0] * k, C2[1] * k, C2[2] * (k * 0.98)];
    if (L < 0.64 && land < 0.98) C2 = lerp3(WETS, C2, Math.max(0, (L - 0.5) / 0.14));
  } else {
    const lk = lake > 0 && lake >= (1 - land) * 0.5;
    C2 = lk
      ? lerp3(SHAL, LAKE, Math.min(1, dep / 1.6))
      : dep < 2
        ? lerp3(SHAL, SEA, dep / 2)
        : lerp3(SEA, DEEP, Math.min(1, (dep - 2) / 8));
    const k = 1 + (vn(x * 0.5, y * 0.5 + 20) - 0.5) * 0.1;
    C2 = [C2[0] * k, C2[1] * k, C2[2] * k];
    if (L > 0.43) C2 = lerp3(C2, FOAM, 0.75);
  }
  if (out) {
    const f = Math.min(1, out / (SEA_OUT - 2));
    C2 = lerp3(C2, OPEN, f * f * (3 - 2 * f));
  }
  return C2;
}
const SEA_OUT = 16,
  OPEN = [33, 114, 163]; // the colour behind everything, see render()
function sumLand(X, Y, u, v) {
  const n = G.n;
  let s = 0;
  for (let k = 0; k < 4; k++) {
    const i = k & 1,
      j = k >> 1,
      t = G.tiles[Math.max(0, Math.min(n - 1, Y + j)) * n + Math.max(0, Math.min(n - 1, X + i))].t;
    if (t != 'o' && t != 'w') s += (i ? u : 1 - u) * (j ? v : 1 - v) + 0.0001;
  }
  return s;
}
function chunkOf(i, j) {
  const key = i + ',' + j;
  let k = chunks.get(key);
  if (k && !k.dirty) return k.cv;
  if (!k) {
    k = { cv: document.createElement('canvas') };
    k.cv.width = k.cv.height = CH_W;
    chunks.set(key, k);
  }
  k.dirty = 0;
  const x2 = k.cv.getContext('2d'),
    im = x2.createImageData(CH_W, CH_W),
    d = im.data;
  let p = 0;
  for (let b = 0; b < CH_W; b++)
    for (let a = 0; a < CH_W; a++) {
      const q = groundAt(i * CH_T - 0.5 + (a - 0.5) / CH_K, j * CH_T - 0.5 + (b - 0.5) / CH_K);
      d[p++] = q[0];
      d[p++] = q[1];
      d[p++] = q[2];
      d[p++] = 255;
    }
  x2.putImageData(im, 0, 0);
  return k.cv;
}
function drawGround(time, inView, near) {
  const n = G.n,
    m = Math.ceil(n / CH_T),
    isl = seaAround(),
    e = isl ? Math.ceil(SEA_OUT / CH_T) : 0;
  c.save();
  c.transform(TW / 2, TH / 2, -TW / 2, TH / 2, 0, 0);
  c.imageSmoothingEnabled = true;
  for (let j = -e; j < m + e; j++)
    for (let i = -e; i < m + e; i++) {
      const x0 = i * CH_T,
        y0 = j * CH_T;
      if (!near(x0 + CH_T / 2, y0 + CH_T / 2, CH_T)) continue;
      c.drawImage(chunkOf(i, j), x0 - 0.5 - 1 / CH_K, y0 - 0.5 - 1 / CH_K, CH_W / CH_K, CH_W / CH_K);
    }
  c.restore();
  if (cam.z < 0.5) return;
  // moving light on the water and grass detail, batched into a few strokes
  const wv = new Path2D(),
    gr = new Path2D(),
    td = G.tide,
    bars = td > 0.02 ? new Path2D() : null;
  for (const t of G.tiles) {
    if (!inView(t.x, t.y)) continue;
    const [ix, iy] = iso(t.x, t.y);
    if (t.t == 'o' || t.t == 'w') {
      if (t.r < 0.45) {
        const o = Math.sin(time * 1.3 + t.r * 19) * 7,
          a = (t.sh - 0.5) * 26;
        wv.moveTo(ix - 9 + o + a, iy - 1);
        wv.quadraticCurveTo(ix + o + a, iy - 4, ix + 9 + o + a, iy - 1);
      }
    } else if (t.t == 'q') {
      if (bars) {
        bars.moveTo(ix, iy - TH / 2 - 1);
        bars.lineTo(ix + TW / 2 + 1, iy);
        bars.lineTo(ix, iy + TH / 2 + 1);
        bars.lineTo(ix - TW / 2 - 1, iy);
        bars.closePath();
      }
    } else if ((t.t == 'g' || t.t == 'x') && t.r < 0.4 && !G.occ[t.y * n + t.x]) {
      const a = (t.r - 0.2) * 90,
        b = (t.sh - 0.5) * 14,
        s = Math.sin(time * 1.4 + t.x) * 0.8;
      gr.moveTo(ix + a, iy + b);
      gr.lineTo(ix + a - 2 + s, iy + b - 5);
      gr.moveTo(ix + a + 3, iy + b);
      gr.lineTo(ix + a + 4 + s, iy + b - 6);
      gr.moveTo(ix + a + 6, iy + b);
      gr.lineTo(ix + a + 8 + s, iy + b - 4);
      if (t.r < 0.05) ell(ix + a + 9, iy + b - 3, 1.9, 1.9, t.sh < 0.5 ? '#f4e04d' : '#f28ab0');
    }
    if (t.t == 'x') {
      ell(ix, iy, 5, 2.5, '#6b4a2f');
      ell(ix, iy - 1.5, 4, 2, '#b08a5e');
    }
  }
  if (isl)
    for (let y = -SEA_OUT; y < n + SEA_OUT; y++)
      for (let x = -SEA_OUT; x < n + SEA_OUT; x++) {
        if (x >= 0 && y >= 0 && x < n && y < n) {
          x = n - 1;
          continue;
        }
        if (!inView(x, y)) continue;
        const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1,
          far = Math.hypot(Math.max(0, -x, x - n + 1), Math.max(0, -y, y - n + 1));
        if (h > 0.45 * (1 - far / SEA_OUT)) continue;
        const [ix, iy] = iso(x, y),
          o = Math.sin(time * 1.3 + h * 41) * 7;
        wv.moveTo(ix - 9 + o, iy - 1);
        wv.quadraticCurveTo(ix + o, iy - 4, ix + 9 + o, iy - 1);
      }
  c.strokeStyle = 'rgba(255,255,255,.26)';
  c.lineWidth = 1.4;
  c.stroke(wv);
  c.strokeStyle = 'rgba(44,108,34,.5)';
  c.lineWidth = 1.2;
  c.stroke(gr);
  if (bars) {
    c.fillStyle = `rgba(70,164,196,${0.72 * td})`;
    c.fill(bars);
  }
}

/* ---------- sprites for trees, palms, rocks, gem pits and bananas ---------- */
let spr = new Map();
function sprite(t, lv) {
  const v = Math.floor(t.r * 3),
    k = Math.max(1, Math.ceil(Math.min(1, t.amt / (AMT[t.t] * 0.5)) * 3)),
    key = t.t + v + k + lv;
  let s = spr.get(key);
  if (s) return s;
  s = document.createElement('canvas');
  s.width = 96 * lv;
  s.height = 84 * lv;
  const old = c;
  set_c(s.getContext('2d'));
  c.setTransform(lv, 0, 0, lv, 48 * lv, 60 * lv);
  drawRes({ t: t.t, x: 0, y: 0, r: (v + 0.5) / 3, sh: 0.5, amt: (AMT[t.t] * 0.5 * k) / 3 }, 0);
  set_c(old);
  spr.set(key, s);
  return s;
}
function drawResModel(t, sp, time) {
  const [ix, iy] = iso(t.x, t.y),
    k = (0.62 + 0.38 * Math.min(1, t.amt / (AMT[t.t] * 0.5))) * (0.9 + 0.22 * t.sh),
    x = ix + (t.t == 'm' ? 0 : (t.r * 11) % 1 - 0.5) * 14,
    y = iy + (t.t == 'm' ? 0 : (t.sh * 13) % 1 - 0.5) * 7;
  const hit = t.shk ? time - t.shk : 9;
  if (t.t == 'p' || t.t == 'b' || (t.t == 'j' && (cam.z > 0.7 || hit < 0.5))) {
    const sw = Math.sin(time * 0.9 + t.r * 9) * (t.t == 'j' ? 0.018 : 0.04) + (hit < 0.5 ? Math.sin(hit * 38) * 0.05 * (1 - hit * 2) : 0);
    c.save();
    c.transform(1, 0, sw, 1, x, y);
    spriteAt(sp, 0, 0, k);
    c.restore();
  } else spriteAt(sp, x, y, k);
}
function drawResFast(t, time) {
  const sp = resSprite(t);
  if (sp) return drawResModel(t, sp, time);
  const [ix, iy] = iso(t.x, t.y),
    q = DPR * cam.z,
    lv = q <= 1 ? 1 : q <= 2 ? 2 : 3,
    s = sprite(t, lv);
  if (t.t == 'p' || t.t == 'b') {
    const sw = Math.sin(time * 0.9 + t.r * 9) * 0.035;
    c.save();
    c.transform(1, 0, sw, 1, ix, iy);
    c.drawImage(s, -48, -60, 96, 84);
    c.restore();
  } else c.drawImage(s, ix - 48, iy - 60, 96, 84);
  if (t.t == 'm') {
    const p = (time * 0.7 + t.r * 7) % 1;
    if (p < 0.3) {
      c.globalAlpha = 1 - p / 0.3;
      ell(ix - 4 + t.sh * 9, iy - 3, 2.2, 2.2, '#d9ecff');
      c.globalAlpha = 1;
    }
  }
}

/* ---------- map features ---------- */
function volcanoModel(sp, ix, iy, s, k, hot) {
  const top = iy - 2.9 * 39.19 * k;
  spriteAt(sp, ix, iy, k);
  if (sp.night) {
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.25 + 0.6 * hot;
    spriteAt(sp.night, ix, iy, k);
    c.globalCompositeOperation = 'source-over';
  }
  c.globalAlpha = 0.3 * hot;
  ell(ix, top, 70 * s, 34 * s, '#ff8a3a');
  c.globalAlpha = 1;
  if (Math.random() < (hot > 0.9 ? 0.8 : 0.12))
    G.fx.push({ k: 'smoke', x: ix + (Math.random() - 0.5) * 50 * s, y: top, vx: 8 + Math.random() * 10, vy: -20 - hot * 30, l: 1.6, r: 7 + Math.random() * 9 * s });
}
function drawVolcano(o, time) {
  const [ix, iy] = iso(o.x + 0.5, o.y + 0.5),
    s = o.big,
    w = 268 * s,
    h = 178 * s,
    hot = G.volW || G.rocks ? 1 : 0.35 + 0.15 * Math.sin(time),
    sp = natSprite('volcano');
  if (sp) return volcanoModel(sp, ix, iy, s, w / 95, hot);
  const g = c.createLinearGradient(ix - w, iy, ix + w, iy);
  g.addColorStop(0, '#7a5a4e');
  g.addColorStop(0.45, '#5d433c');
  g.addColorStop(1, '#3a2a28');
  ell(ix, iy + 6 * s, w * 1.02, w * 0.5, 'rgba(40,24,20,.45)');
  c.beginPath();
  c.moveTo(ix - w, iy);
  c.bezierCurveTo(ix - w * 0.55, iy - h * 0.25, ix - w * 0.36, iy - h * 0.8, ix - w * 0.2, iy - h);
  c.lineTo(ix + w * 0.2, iy - h);
  c.bezierCurveTo(ix + w * 0.36, iy - h * 0.8, ix + w * 0.55, iy - h * 0.25, ix + w, iy);
  c.ellipse(ix, iy, w, w * 0.46, 0, 0, Math.PI);
  c.closePath();
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = 'rgba(30,18,16,.35)';
  c.lineWidth = 3 * s;
  for (let k = -3; k <= 3; k++) {
    c.beginPath();
    c.moveTo(ix + k * 13 * s, iy - h * 0.94);
    c.quadraticCurveTo(ix + k * 34 * s, iy - h * 0.45, ix + k * 66 * s, iy + w * 0.4 * (1 - Math.abs(k) * 0.1));
    c.stroke();
  }
  c.strokeStyle = `rgba(255,120,40,${0.5 + 0.5 * hot})`;
  c.lineWidth = 5 * s;
  c.lineCap = 'round';
  for (const [k, l] of [
    [-1.2, 0.75],
    [0.5, 1],
    [2, 0.6],
  ]) {
    c.beginPath();
    c.moveTo(ix + k * 11 * s, iy - h * 0.96);
    c.quadraticCurveTo(ix + k * 30 * s, iy - h * 0.5, ix + k * 48 * s, iy - h * 0.96 + h * 1.2 * l);
    c.stroke();
  }
  c.lineCap = 'butt';
  ell(ix, iy - h, w * 0.2, w * 0.075, '#2a1a18');
  ell(ix, iy - h + 2 * s, w * 0.16, w * 0.055, hot > 0.9 ? '#ffb347' : '#e0622a');
  c.globalAlpha = 0.35 * hot;
  ell(ix, iy - h - 6 * s, w * 0.3, w * 0.16, '#ff8a3a');
  c.globalAlpha = 1;
  if (Math.random() < (hot > 0.9 ? 0.8 : 0.12))
    G.fx.push({
      k: 'smoke',
      x: ix + (Math.random() - 0.5) * 50 * s,
      y: iy - h - 6,
      vx: 8 + Math.random() * 10,
      vy: -20 - hot * 30,
      l: 1.6,
      r: 7 + Math.random() * 9 * s,
    });
}
function drawSites(time) {
  for (const s of G.sites) {
    const [ix, iy] = iso(s.x, s.y),
      col = s.team ? tcol(s.team) : '#fff';
    c.setLineDash([10, 8]);
    c.lineDashOffset = -time * 8;
    c.strokeStyle = col;
    c.globalAlpha = 0.75;
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(ix, iy, 4 * 45, 4 * 22.6, 0, 0, 7);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
    if (s.p > 0 && s.by) {
      c.strokeStyle = tcol(s.by);
      c.lineWidth = 6;
      c.beginPath();
      c.ellipse(ix, iy, 4 * 45, 4 * 22.6, 0, -1.57, -1.57 + 6.283 * Math.min(1, s.p));
      c.stroke();
    }
  }
}
function drawSiteLabels(time) {
  for (const s of G.sites) {
    if (!G.exp[idx(Math.floor(s.x), Math.floor(s.y))]) continue;
    const [ix, iy] = iso(s.x, s.y);
    if (s.team) flag(ix + 34, iy - 8, 34, tcol(s.team), time);
    c.font = '700 13px Cinzel,serif';
    c.textAlign = 'center';
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(20,30,20,.75)';
    c.strokeText(s.name, ix, iy + 34);
    c.fillStyle = '#fff6dc';
    c.fillText(s.name, ix, iy + 34);
  }
}

export { groundReset, groundDirty, waterDepth, drawGround, drawResFast, drawVolcano, drawSites, drawSiteLabels };
