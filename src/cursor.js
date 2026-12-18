import { G, cv, c, paused } from './core.js';
import { BL, U, foe, ally } from './data.js';
import { iso, ecx, ecy, idx, visE, clampI } from './sim.js';
import { RESOF } from './map.js';
import { mouse, ptrs, pickEnt, s2w, w2t } from './input.js';
import HOT from './cursors.json';

/* ---------- mouse pointers that tell what a click will do ----------
   Cast in bronze: modelled in Blender (art/ui.py), packed into cursors.webp. Tools swing while they
   are over something they can work on, and every pointer dips when the button goes down. */
const SIZE = 42,
  CELL = 96;
const FALL = { arrow: 'default', hand: 'pointer', move: 'move', attack: 'crosshair', no: 'not-allowed' };
const CUR = {}; // name -> { f: [css, ...], p: css }
const SWING = {
  wood: [0, -14, -26, -10, 8, 14],
  stone: [0, -14, -26, -10, 8, 14],
  build: [0, -12, -22, -8, 8, 12],
  food: [0, -10, -16, -6, 6, 10],
  attack: [0, -5, -9, -4, 2, 4],
};
let cur = '',
  last = 0,
  hov = null,
  down = false;
function shot(im, k, deg, scale) {
  const [col, row, hx, hy] = HOT[k],
    url = (px) => {
      const q = document.createElement('canvas');
      q.width = q.height = px;
      const x = q.getContext('2d');
      x.imageSmoothingQuality = 'high';
      // a tool turns around its handle; a pressed pointer shrinks towards its tip
      const ox = scale < 1 ? hx * px : px * 0.75,
        oy = scale < 1 ? hy * px : px * 0.85;
      x.translate(ox, oy);
      x.rotate((deg * Math.PI) / 180);
      x.scale(scale, scale);
      x.drawImage(im, col * CELL, row * CELL, CELL, CELL, -ox, -oy, px, px);
      return `url("${q.toDataURL('image/png')}")`;
    },
    X = Math.min(SIZE - 1, Math.round(hx * SIZE)),
    Y = Math.min(SIZE - 1, Math.round(hy * SIZE)),
    f = FALL[k] || 'pointer';
  return devicePixelRatio > 1.2 ? `image-set(${url(SIZE)} 1x, ${url(SIZE * 2)} 2x) ${X} ${Y}, ${f}` : `${url(SIZE)} ${X} ${Y}, ${f}`;
}
const im = new Image();
im.onload = () => {
  for (const k in HOT) CUR[k] = { f: (SWING[k] || [0]).map((d) => shot(im, k, d, 1)), p: shot(im, k, 0, 0.86) };
  const S = document.documentElement.style;
  S.setProperty('--cur', CUR.arrow.f[0]);
  S.setProperty('--hand', CUR.hand.f[0]);
  S.setProperty('--press', CUR.hand.p);
  cur = '';
};
im.src = new URL('cursors.webp', document.baseURI).href;
addEventListener('pointerdown', () => (down = true), true);
addEventListener('pointerup', () => (down = false), true);

function what(e, x, y) {
  if (G.place) return 'build';
  if (G.amove) return 'attack';
  const mine = G.sel.filter((s) => s.team == 1),
    units = mine.filter((s) => s.kind == 'u' && !U[s.type].naval),
    i = idx(x, y),
    t = G.tiles[i];
  if (mine.length == 1 && mine[0].kind == 'b' && G.rally) return 'rally';
  if (e && foe(1, e.team)) return units.some((u) => U[u.type].atk) ? 'attack' : 'arrow';
  if (!units.length) return e && e.team == 1 ? 'hand' : 'arrow';
  if (G.exp[i] && G.relics.some((r) => Math.abs(r.x - x) < 2 && Math.abs(r.y - y) < 2)) return 'grab';
  const w = units.some((u) => u.type == 'worker');
  if (e && e.kind == 'b' && ally(1, e.team) && w) {
    if (!e.done || e.hp < e.max) return 'build';
    if (e.type == 'paddy' || e.type == 'pen') return 'food';
    if (BL[e.type].prod) return 'food';
    if (BL[e.type].gar) return 'home';
  }
  if (e && e.team == 1) return 'hand';
  if (w && RESOF[t.t] && G.exp[i]) return { wood: 'wood', stone: 'stone', gem: 'stone', food: 'food' }[RESOF[t.t]];
  if ((t.t == 'o' || t.t == 'w' || t.t == 'v') && G.exp[i] && !units.some((u) => U[u.type].air)) return 'no';
  return 'move';
}
/* called every frame, works about 12 times a second */
function cursorTick(now) {
  if (now - last < 80) return;
  last = now;
  hov = null;
  let k = 'arrow';
  if (G && !G.demo && !G.over && mouse.in && !ptrs.size) {
    const e = pickEnt(mouse.x, mouse.y),
      [wx, wy] = s2w(mouse.x, mouse.y),
      [tx, ty] = w2t(wx, wy);
    hov = e;
    if (paused && !e) k = 'arrow';
    else if (tx > -1 && ty > -1 && tx < G.n && ty < G.n) k = what(e, clampI(tx), clampI(ty));
  }
  const C = CUR[k];
  if (!C) return;
  const s = down ? C.p : C.f[Math.floor(now / 95) % C.f.length];
  if (s !== cur) {
    cur = s;
    cv.style.cursor = s;
  }
}
/* a soft ring under whatever the mouse is on */
function drawHover(time) {
  const e = hov;
  if (!e || e.dead || G.demo || G.sel.includes(e) || !visE(e)) return;
  const [ix, iy] = iso(ecx(e), ecy(e)),
    r = e.kind == 'u' ? 14 : e.s * 34;
  c.globalAlpha = 0.55 + 0.2 * Math.sin(time * 6);
  c.strokeStyle = e.team == 1 ? '#d8ffc9' : ally(1, e.team) ? '#bfe8ff' : '#ffb0a6';
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(ix, iy, r, r * 0.48, 0, 0, 7);
  c.stroke();
  c.globalAlpha = 1;
}

export { cursorTick, drawHover };
