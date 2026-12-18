import { G } from './core.js';
import { sideVis, ecx, ecy } from './sim.js';
import { BL, U } from './data.js';

/* ---------- vision ---------- */
/* Each side of the match has its own fog of war; allies share what they see. */
const fogCv = document.createElement('canvas'),
  fogCtx = fogCv.getContext('2d'),
  EDGE = 14, // tiles of fog painted past the edge of the map
  fogFar = { a: 0 }; // how dark it is beyond that
// true when the map is an island: then the sea simply goes on past the edge
function seaAround() {
  if (G.seaAll == null) {
    const n = G.n;
    let wet = 0;
    for (let i = 0; i < n; i++)
      for (const t of [G.tiles[i], G.tiles[(n - 1) * n + i], G.tiles[i * n], G.tiles[i * n + n - 1]]) if (t && t.t == 'o') wet++;
    G.seaAll = wet > n * 3.8;
  }
  return G.seaAll;
}
let buf = [];
function fogSize() {
  const w = G.n + EDGE * 2;
  if (fogCv.width != w) fogCv.width = fogCv.height = w;
  return w;
}
function clearFog() {
  const w = fogSize();
  fogCtx.clearRect(0, 0, w, w);
  fogFar.a = 0;
}
function calcVis() {
  const n = G.n,
    S = new Set([G.side[1]]);
  if (!G.client) for (const p of G.pl) if (p.ctl == 'remote') S.add(G.side[p.team]);
  for (const s of S) {
    const V = sideVis(s),
      vis = V.vis,
      exp = V.exp;
    vis.fill(0);
    let all = s == G.side[1] && G.god;
    if (!all)
      for (const e of G.ents)
        if (e.type == 'lotus' && e.done && G.side[e.team] == s) {
          all = 1;
          break;
        }
    if (all) {
      vis.fill(1);
      exp.fill(1);
      continue;
    }
    for (const e of G.ents) {
      if (G.side[e.team] != s) continue;
      const r = e.kind == 'b' ? BL[e.type].sight : U[e.type].sight,
        cx = ecx(e),
        cy = ecy(e),
        r2 = r * r,
        y1 = Math.min(n - 1, Math.ceil(cy + r)),
        x0 = Math.max(0, Math.floor(cx - r)),
        x1 = Math.min(n - 1, Math.ceil(cx + r));
      for (let y = Math.max(0, Math.floor(cy - r)); y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) {
            vis[y * n + x] = 1;
            exp[y * n + x] = 1;
          }
    }
  }
  if (G.mode == 'survival' || (G.opt.ch && G.opt.ch.kind == 'fort')) G.exp.fill(1);
  const w = fogSize(),
    sea = seaAround(),
    fd = fogCtx.createImageData(w, w),
    D = fd.data,
    al = (x, y) => (G.vis[y * n + x] ? 0 : G.exp[y * n + x] ? 110 : 255);
  // the far sea is as dark as most of the coast; the last row melts into it, so no edge shows
  let far = 0;
  if (sea) {
    for (let i = 0; i < n; i++) far += al(i, 0) + al(i, n - 1) + al(0, i) + al(n - 1, i);
    far /= n * 4;
  } else far = 255;
  fogFar.a = sea ? far / 255 : 0;
  if (buf.length != w * w) buf = new Float32Array(w * w);
  for (let j = 0, i = 0; j < w; j++)
    for (let k = 0; k < w; k++, i++) {
      const x = k - EDGE,
        y = j - EDGE,
        cx = x < 0 ? 0 : x >= n ? n - 1 : x,
        cy = y < 0 ? 0 : y >= n ? n - 1 : y,
        out = Math.hypot(x - cx, y - cy);
      let a = al(cx, cy);
      if (out) {
        const q = Math.min(1, out / (EDGE - 1));
        a = sea ? a + (far - a) * q * q * (3 - 2 * q) : 255;
      }
      buf[i] = a;
    }
  // a little blur makes the edge of what is known round and soft
  for (let j = 0, i = 0; j < w; j++)
    for (let k = 0; k < w; k++, i++) {
      const l = k ? i - 1 : i,
        r = k < w - 1 ? i + 1 : i,
        u = j ? -w : 0,
        d = j < w - 1 ? w : 0,
        o = i * 4;
      D[o] = 12;
      D[o + 1] = 28;
      D[o + 2] = 40;
      D[o + 3] = (buf[i] * 4 + (buf[l] + buf[r] + buf[i + u] + buf[i + d]) * 2 + buf[l + u] + buf[r + u] + buf[l + d] + buf[r + d]) / 16;
    }
  fogCtx.putImageData(fd, 0, 0);
}

export { fogCv, fogFar, EDGE, clearFog, seaAround, calcVis };
