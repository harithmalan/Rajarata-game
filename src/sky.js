import { G, c, ctx, cam, W, H, DPR, TW, TH } from './core.js';
import { BL, LIGHT, U, dayPart, nightF } from './data.js';
import { iso, visE, ecx, ecy } from './sim.js';
import { tell } from './cmd.js';
import { AUD } from './audio.js';
import { bldSprite, resSprite, spriteAt } from './sprites.js';

/* ---------- sky: sunrise, sunset, night, reflections and weather light ----------
   Darkness is one small "light map": it is filled with the colour of the hour, lamps are painted
   into it, and then it is multiplied over the whole scene. So a lamp really lights what is near it. */
const KEYS = [
  // part of the day, colour of the light, warm haze
  [0.0, [255, 226, 200], 0.2],
  [0.07, [255, 250, 240], 0.04],
  [0.16, [255, 255, 255], 0],
  [0.46, [255, 255, 255], 0],
  [0.54, [255, 230, 190], 0.14],
  [0.6, [250, 184, 146], 0.22],
  [0.655, [158, 130, 172], 0.1],
  [0.71, [78, 98, 168], 0],
  [0.89, [78, 98, 168], 0],
  [0.94, [140, 122, 172], 0.04],
  [0.975, [246, 186, 172], 0.18],
  [1.0, [255, 226, 200], 0.2],
];
function skyNow() {
  const p = dayPart();
  let i = 1;
  while (i < KEYS.length - 1 && KEYS[i][0] < p) i++;
  const [a, A, h] = KEYS[i - 1],
    [b, B, k] = KEYS[i],
    t = Math.max(0, Math.min(1, (p - a) / (b - a || 1)));
  return { p, c: A.map((v, j) => v + (B[j] - v) * t), haze: h + (k - h) * t };
}
const PARTS = [
  [0, 'sun', 'Sunrise'],
  [0.57, 'sun', 'The sun is setting'],
  [0.68, 'moon', 'Night falls'],
];
function skyTick() {
  if (G.demo || G.over || G.mode == 'tutorial' || G.forceN != null) return;
  const p = dayPart();
  let k = 0;
  PARTS.forEach((q, i) => {
    if (p >= q[0]) k = i;
  });
  if (G.skyK == null) G.skyK = k;
  else if (G.skyK != k) {
    G.skyK = k;
    tell(1, ['banner', PARTS[k][1], PARTS[k][2]]);
  }
}

const soft = (r, g, b, n = 128) => {
  const s = document.createElement('canvas');
  s.width = s.height = n;
  const x = s.getContext('2d'),
    q = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  q.addColorStop(0, `rgba(${r},${g},${b},1)`);
  q.addColorStop(0.35, `rgba(${r},${g},${b},.55)`);
  q.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = q;
  x.fillRect(0, 0, n, n);
  return s;
};
const WARM = soft(255, 196, 120),
  CYAN = soft(120, 230, 255),
  FIRE = soft(255, 130, 60),
  CLOUD = soft(16, 34, 56, 160),
  MIST = soft(255, 250, 246, 160),
  FLY = soft(214, 255, 120, 32);
const map = document.createElement('canvas'),
  mx = map.getContext('2d'),
  MK = 3;

/* shade of drifting clouds on land and water */
function drawClouds(time) {
  if (G.cine) return;
  const n = G.n,
    k = 1 - nightF() * 0.8,
    wet = G.rain > 0 ? 1.8 : 1;
  c.globalAlpha = Math.min(0.3, 0.15 * k * wet);
  for (let i = 0; i < 7; i++) {
    const sp = n * TW + 1600,
      x = ((time * (9 + (i % 3) * 3) + i * 977) % sp) - sp / 2,
      y = ((i * 613) % (n * TH)) + Math.sin(i * 3 + time * 0.01) * 60,
      w = 620 + (i % 3) * 240;
    c.drawImage(CLOUD, x - w / 2, y - w / 4, w, w / 2);
    c.drawImage(CLOUD, x - w * 0.1, y - w * 0.34, w * 0.7, w * 0.36);
  }
  c.globalAlpha = 1;
}

/* mirror images on lakes and the sea, broken up by small waves */
const DN = [
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [1, 2],
  [2, 2],
  [3, 2],
  [2, 3],
];
const wetAt = (x, y) => {
  const t = x >= 0 && y >= 0 && x < G.n && y < G.n && G.tiles[y * G.n + x];
  return !!t && (t.t == 'o' || t.t == 'w');
};
let reflT = -9,
  reflG = null,
  REFL = [];
function findRefl() {
  REFL = [];
  for (const t of G.tiles)
    if ((t.t == 'j' || t.t == 'p' || t.t == 'b' || t.t == 'r') && wetAt(t.x + 1, t.y + 1)) REFL.push({ t, x: t.x, y: t.y, s: 1 });
  for (const e of G.ents)
    if (e.kind == 'b' && e.done && !BL[e.type].flat && !BL[e.type].wall) {
      const a = e.tx + e.s - 1,
        b = e.ty + e.s - 1;
      if (wetAt(a + 1, b + 1) || wetAt(a + 1, b) || wetAt(a, b + 1)) REFL.push({ e, x: a, y: b, s: e.s });
    }
}
function drawReflections(time, inView) {
  if (cam.z < 0.5) return;
  if (G !== reflG || Math.abs(G.t - reflT) > 3) {
    reflG = G;
    reflT = G.t;
    findRefl();
  }
  const a0 = 0.36 - 0.12 * nightF();
  for (const o of REFL) {
    if (!inView(o.x, o.y) || !G.exp[o.y * G.n + o.x] || (o.e && (o.e.dead || !visE(o.e)))) continue;
    const sp = o.t ? resSprite(o.t) : bldSprite(o.e);
    if (!sp) continue;
    c.save();
    c.beginPath();
    for (const [dx, dy] of DN)
      if (wetAt(o.x + dx, o.y + dy)) {
        const [ix, iy] = iso(o.x + dx, o.y + dy);
        c.moveTo(ix, iy - TH / 2);
        c.lineTo(ix + TW / 2, iy);
        c.lineTo(ix, iy + TH / 2);
        c.lineTo(ix - TW / 2, iy);
      }
    c.clip();
    const [bx, by] = o.t ? iso(o.x, o.y) : iso(ecx(o.e), ecy(o.e)),
      base = o.t ? 5 : o.s * 13,
      q = Math.min(96, sp.u) / 4;
    c.globalAlpha = a0;
    // four strips, each swaying on its own
    for (let i = 0; i < 4; i++) {
      c.save();
      c.beginPath();
      c.rect(bx - 120, by + base + i * q, 240, q + 0.6);
      c.clip();
      c.translate(bx + Math.sin(time * 1.7 + i * 1.3 + o.x) * (0.6 + i * 0.7), by + base);
      c.scale(1, -0.85);
      spriteAt(sp, 0, base);
      c.restore();
    }
    c.restore();
  }
  c.globalAlpha = 1;
}

/* the path of the sun or the moon on the water, and rain rings */
function drawGlitter(time, inView) {
  if (cam.z < 0.45) return;
  const s = skyNow(),
    n = nightF(),
    low = Math.max(0, 1 - Math.abs(s.p - 0.6) / 0.09, 1 - Math.min(Math.abs(s.p - 1), s.p) / 0.07),
    k = Math.max(0.2 * (1 - n), low, n * 0.85),
    mid = cam.x + (W * (n > 0.5 ? 0.18 : -0.14)) / cam.z,
    wd = (W * 0.2) / cam.z,
    A = new Path2D(),
    B = new Path2D(),
    rain = G.rain > 0 ? new Path2D() : null;
  for (const t of G.tiles) {
    if ((t.t != 'o' && t.t != 'w') || !inView(t.x, t.y)) continue;
    const [ix, iy] = iso(t.x, t.y);
    if (rain) {
      const f = (time * 1.3 + t.r * 7) % 1,
        x = ix + (t.sh - 0.5) * 34,
        y = iy + (t.r - 0.5) * 14;
      if (f < 0.7) {
        rain.moveTo(x + 9 * f, y);
        rain.ellipse(x, y, 9 * f, 4.5 * f, 0, 0, 6.3);
      }
    }
    const d = Math.abs(ix - mid + Math.sin(iy * 0.02) * 40) / wd;
    if (d > 1) continue;
    for (let j = 0; j < 3; j++) {
      const tw = Math.sin(time * (1.6 + j * 0.7) + t.r * 40 + j * 2.1);
      if (tw < d * 0.9) continue;
      const x = ix + (((t.sh * 7 + j * 0.37) % 1) - 0.5) * 46,
        y = iy + (((t.r * 5 + j * 0.31) % 1) - 0.5) * 20,
        L = (2 + 6 * tw) * (1 - d * 0.6),
        P = d < 0.45 ? A : B;
      P.moveTo(x - L, y);
      P.lineTo(x + L, y);
    }
  }
  const col = n > 0.5 ? '214,228,255' : low > 0.15 ? '255,206,130' : '255,255,255';
  c.lineCap = 'round';
  c.lineWidth = 1.7;
  c.strokeStyle = `rgba(${col},${0.75 * k})`;
  c.stroke(A);
  c.lineWidth = 1.2;
  c.strokeStyle = `rgba(${col},${0.4 * k})`;
  c.stroke(B);
  c.lineCap = 'butt';
  if (rain) {
    c.strokeStyle = 'rgba(225,240,250,.5)';
    c.lineWidth = 1;
    c.stroke(rain);
  }
}

let flash = 0,
  nextF = 4,
  lastT = 0;
/* colour of the hour, lamps, fireflies, mist and lightning; runs after the scene and the fog */
function drawSky(time, inView, wm) {
  const s = skyNow(),
    n = nightF(),
    g = G.rain > 0 ? 0.84 : 1,
    col = s.c.map((v) => Math.round(v * g)),
    dt = Math.min(0.1, Math.max(0, time - lastT));
  lastT = time;
  if (col[0] + col[1] + col[2] < 735) {
    const w = Math.ceil(W / MK),
      h = Math.ceil(H / MK);
    if (map.width != w || map.height != h) {
      map.width = w;
      map.height = h;
    }
    mx.globalCompositeOperation = 'source-over';
    mx.globalAlpha = 1;
    mx.fillStyle = `rgb(${col})`;
    mx.fillRect(0, 0, w, h);
    if (n > 0.04) {
      const z = cam.z / MK,
        put = (img, ix, iy, r, a) => {
          mx.globalAlpha = Math.max(0, Math.min(1, a * n));
          mx.drawImage(img, (ix - cam.x - r) * z + w / 2, (iy - cam.y - r * 0.72) * z + h / 2, 2 * r * z, 1.44 * r * z);
        };
      mx.globalCompositeOperation = 'lighter';
      let k = 0;
      for (const e of G.ents) {
        const x = ecx(e),
          y = ecy(e);
        if (e.gar || !inView(x, y) || !visE(e)) continue;
        const [ix, iy] = iso(x, y);
        if (e.kind == 'b') {
          if (!e.done || BL[e.type].flat || BL[e.type].wall) continue;
          const r = (LIGHT[e.type] || 46) * 2.1 * (1 + 0.03 * Math.sin(time * 6 + e.id));
          put(G.era[e.team] >= 6 || e.type == 'spire' ? CYAN : WARM, ix, iy - 6, r, 0.85);
        } else if (k++ < 160) {
          const d = U[e.type];
          put(WARM, ix, iy - 8, d.veh || d.air ? 92 : d.mil ? 54 : 46, d.air ? 0.4 : 0.5);
        }
      }
      for (const p of G.proj) {
        const [ix, iy] = iso(p.x, p.y);
        put(FIRE, ix, iy - 16, 46, 0.8);
      }
      for (const f of G.fx) if (f.k == 'boom') put(FIRE, f.x, f.y, 170, f.l * 1.6);
      if (G.rocks || G.volW) put(FIRE, 0, (G.n - 1) * 16 - 120, 620, 0.9);
      mx.globalAlpha = 1;
    }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.imageSmoothingEnabled = true;
    c.globalCompositeOperation = 'multiply';
    c.drawImage(map, 0, 0, w * MK, h * MK);
    c.globalCompositeOperation = 'source-over';
    ctx.setTransform(...wm);
  }
  if (n > 0.04) {
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = n;
    for (const e of G.ents) {
      if (e.kind != 'b' || !e.done || !inView(ecx(e), ecy(e)) || !visE(e)) continue;
      const sp = bldSprite(e);
      c.globalAlpha = G.era[e.team] >= 6 || e.type == 'spire' ? n * 0.55 : n;
      if (sp && sp.night) spriteAt(sp.night, ...iso(ecx(e), ecy(e)));
    }
    // fireflies over the grass
    if (cam.z > 0.6) {
      let k = 0;
      for (const t of G.tiles) {
        if (t.sh > 0.035 || t.t == 'o' || t.t == 's' || t.t == 'q' || !inView(t.x, t.y) || !G.vis[t.y * G.n + t.x]) continue;
        if (k++ > 60) break;
        const [ix, iy] = iso(t.x, t.y),
          q = t.r * 60,
          on = Math.sin(time * 1.9 + q);
        if (on < 0) continue;
        c.globalAlpha = on * n;
        c.drawImage(FLY, ix + Math.sin(time * 0.6 + q) * 22 - 4, iy - 16 + Math.cos(time * 0.83 + q) * 10 - 4, 8, 8);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (s.haze > 0.01 && !(G.rain > 0)) {
    const x0 = s.p > 0.3 && s.p < 0.9 ? 0 : W,
      q = c.createRadialGradient(x0, -H * 0.1, 0, x0, -H * 0.1, Math.max(W, H) * 1.1);
    q.addColorStop(0, `rgba(255,176,96,${s.haze * 1.7})`);
    q.addColorStop(0.5, `rgba(255,140,90,${s.haze * 0.5})`);
    q.addColorStop(1, 'rgba(255,130,90,0)');
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = q;
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  }
  // early mist
  const mist = Math.max(0, 1 - Math.min(Math.abs(s.p - 0.99), Math.abs(s.p + 0.01)) / 0.06);
  if (mist > 0 && !G.cine) {
    c.globalAlpha = 0.15 * mist;
    for (let i = 0; i < 6; i++) {
      const x = ((time * (7 + i) + i * 331) % (W + 900)) - 450;
      c.drawImage(MIST, x - 360, H * (0.12 + i * 0.15) - 90, 720, 180);
    }
    c.globalAlpha = 1;
  }
  // lightning in the monsoon
  if (G.rain > 3 && !G.demo) {
    nextF -= dt;
    if (nextF <= 0) {
      nextF = 7 + Math.random() * 10;
      flash = 1;
      setTimeout(() => AUD.thunder(), 500 + Math.random() * 900);
    }
  }
  if (flash > 0) {
    c.fillStyle = `rgba(226,236,255,${0.22 * flash})`;
    c.fillRect(0, 0, W, H);
    flash -= dt * 2.6;
  }
  ctx.setTransform(...wm);
}

export { skyNow, skyTick, drawClouds, drawReflections, drawGlitter, drawSky };
