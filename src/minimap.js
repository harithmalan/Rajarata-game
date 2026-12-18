import { $, G, DPR, W, H, cam } from './core.js';
import { visE, idx, iso } from './sim.js';
import { tcol } from './data.js';
import { s2w, w2t, clampCam } from './input.js';

/* ---------- minimap ---------- */
const mm = $('#mm'),
  mmc = mm.getContext('2d'),
  mmImg = document.createElement('canvas'),
  mmi = mmImg.getContext('2d');
const MMC = {
  q: [222, 200, 140],
  v: [90, 52, 44],
  h: [235, 232, 222],
  o: [38, 120, 165],
  w: [70, 170, 200],
  s: [230, 212, 160],
  j: [46, 108, 52],
  p: [90, 160, 80],
  r: [160, 160, 148],
  m: [150, 100, 60],
  b: [110, 180, 70],
  d: [205, 125, 70],
  g: [128, 190, 85],
  x: [128, 190, 85],
};
function drawMM() {
  if (!G || G.demo) return;
  const r = mm.getBoundingClientRect(),
    w = r.width,
    h = r.height;
  if (!w) return;
  mm.width = w * DPR;
  mm.height = h * DPR;
  const n = G.n;
  mmImg.width = n;
  mmImg.height = n;
  const d = mmi.createImageData(n, n);
  for (let i = 0; i < G.N; i++) {
    const col = !G.exp[i] ? [30, 45, 55] : MMC[G.tiles[i].t] || MMC.g,
      f = G.exp[i] && !G.vis[i] ? 0.62 : 1;
    d.data[i * 4] = col[0] * f;
    d.data[i * 4 + 1] = col[1] * f;
    d.data[i * 4 + 2] = col[2] * f;
    d.data[i * 4 + 3] = 255;
  }
  for (const e of G.ents) {
    if (!visE(e)) continue;
    if (e.gar) continue;
    const hx = parseInt(tcol(e.team).slice(1), 16),
      col = [hx >> 16, (hx >> 8) & 255, hx & 255],
      pts = [];
    if (e.kind == 'b') {
      for (let y = e.ty; y < e.ty + e.s; y++) for (let x = e.tx; x < e.tx + e.s; x++) pts.push(y * n + x);
    } else pts.push(idx(Math.max(0, Math.min(n - 1, Math.round(e.x))), Math.max(0, Math.min(n - 1, Math.round(e.y)))));
    for (const i of pts) {
      d.data[i * 4] = col[0];
      d.data[i * 4 + 1] = col[1];
      d.data[i * 4 + 2] = col[2];
    }
  }
  for (const s of G.sites) {
    const q = s.team ? parseInt(tcol(s.team).slice(1), 16) : 0xffffff;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      const i = idx(Math.floor(s.x) + a, Math.floor(s.y) + b);
      d.data[i * 4] = q >> 16;
      d.data[i * 4 + 1] = (q >> 8) & 255;
      d.data[i * 4 + 2] = q & 255;
    }
  }
  for (const r of G.relics)
    if (G.exp[idx(r.x, r.y)])
      for (const [a, b] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const i = idx(Math.min(n - 1, r.x + a), Math.min(n - 1, r.y + b));
        d.data[i * 4] = 255;
        d.data[i * 4 + 1] = 214;
        d.data[i * 4 + 2] = 70;
      }
  mmi.putImageData(d, 0, 0);
  mmc.setTransform(DPR, 0, 0, DPR, 0, 0);
  mmc.clearRect(0, 0, w, h);
  const k = Math.min(w / (2 * n), h / n) * 0.95;
  mmc.save();
  mmc.translate(w / 2, (h - n * k) / 2);
  mmc.transform(k, k / 2, -k, k / 2, 0, 0);
  mmc.imageSmoothingEnabled = false;
  mmc.drawImage(mmImg, 0, 0);
  mmc.restore();
  const cs = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ].map(([sx, sy]) => {
    const [wx, wy] = s2w(sx, sy),
      [tx, ty] = w2t(wx, wy);
    return [w / 2 + (tx - ty + 0) * k, (h - n * k) / 2 + ((tx + ty + 1) * k) / 2];
  });
  mmc.strokeStyle = '#2a2317';
  mmc.lineWidth = 1.4;
  mmc.beginPath();
  cs.forEach((p, i) => (i ? mmc.lineTo(...p) : mmc.moveTo(...p)));
  mmc.closePath();
  mmc.stroke();
  if (G.alertAt && G.t - G.lastHitT < 4) {
    const [ax, ay] = G.alertAt;
    mmc.strokeStyle = '#e0402e';
    mmc.lineWidth = 2;
    mmc.beginPath();
    mmc.arc(w / 2 + (ax - ay) * k, (h - n * k) / 2 + ((ax + ay + 1) * k) / 2, 6 + ((G.t * 3) % 1) * 6, 0, 7);
    mmc.stroke();
  }
  mm._k = k;
}
function mmGo(e) {
  const r = mm.getBoundingClientRect(),
    k = mm._k || 1,
    n = G.n,
    x = e.clientX - r.left - r.width / 2,
    y = e.clientY - r.top - (r.height - n * k) / 2;
  const tx = (x / k + (2 * y) / k) / 2 - 0.5,
    ty = ((2 * y) / k - x / k) / 2 - 0.5;
  const [ix, iy] = iso(tx, ty);
  cam.x = ix;
  cam.y = iy;
  clampCam();
}
mm.addEventListener('pointerdown', (e) => {
  if (!G) return;
  mm.setPointerCapture(e.pointerId);
  mmGo(e);
  mm._d = 1;
});
mm.addEventListener('pointermove', (e) => {
  if (mm._d) mmGo(e);
});
mm.addEventListener('pointerup', () => (mm._d = 0));
/* CC0 sound effects: "SFX Kit" by Wyzowl (github.com/wyzowl/sfx-kit), CC0 1.0, via @fastmotion/sfx */

export { MMC, drawMM };
