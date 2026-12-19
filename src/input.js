import { G, cam, TW, TH, W, H, cv, $, rName, $$ } from './core.js';
import { visE, iso, ecx, ecy, clampI, afford, inb, idx } from './sim.js';
import { isAir, BL, U, foe, alive } from './data.js';
import {
  hideTip,
  updCmdState,
  setSel,
  flashRes,
  renderSel,
  banner,
  resume,
  openPause,
  togglePause,
  idleWorker,
  selArmy,
  feed,
  delAsk,
} from './ui.js';
import { snd } from './loop.js';
import { issue } from './cmd.js';
import { AUD } from './audio.js';
import { canPlace } from './place.js';

/* ---------- input ---------- */
const clampZ = (z) => Math.max(0.3, Math.min(2.4, z));
function clampCam() {
  if (!G) return;
  const n = G.n;
  cam.x = Math.max((-n * TW) / 2, Math.min((n * TW) / 2, cam.x));
  cam.y = Math.max(0, Math.min(n * TH, cam.y));
}
const s2w = (sx, sy) => [(sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y];
const w2t = (wx, wy) => [(wx / 32 + wy / 16) / 2, (wy / 16 - wx / 32) / 2];
function pickEnt(sx, sy) {
  const [wx, wy] = s2w(sx, sy);
  let best = null,
    bd = 1e9;
  for (const e of G.ents) {
    if (e.kind != 'u' || e.gar || !visE(e)) continue;
    const [ix, iy] = iso(e.x, e.y),
      air = isAir(e),
      big = e.type == 'elephant' || e.type == 'tank' || e.type == 'truck' || air,
      r = big ? 22 : 15,
      dd = Math.hypot(wx - ix, (wy - (iy - (air ? 42 : big ? 18 : 14))) * 1.1);
    if (dd < r + 4 / cam.z && dd < bd) {
      bd = dd;
      best = e;
    }
  }
  if (best) return best;
  for (const e of G.ents.filter((e) => e.kind == 'b').sort((a, b) => ecx(b) + ecy(b) - (ecx(a) + ecy(a)))) {
    if (!visE(e)) continue;
    const [ix, iy] = iso(ecx(e), ecy(e)),
      d = BL[e.type],
      hh = d.flat ? 8 : d.lm ? Math.min(180, e.s * 55) : e.type == 'tower' ? 64 : 44;
    if (
      Math.abs(wx - ix) < e.s * 31 &&
      wy < iy + e.s * 16 &&
      wy > iy - e.s * 16 - hh &&
      Math.abs(wx - ix) / (e.s * 32) + Math.max(0, wy - iy) / (e.s * 16) <= 1.05
    )
      return e;
  }
  return null;
}
const ptrs = new Map();
let drag = null,
  pinch = null,
  boxSel = null,
  boxMode = false,
  lastTap = { t: 0, e: null },
  mouse = { x: -1, y: -1, in: false };
const pd = () => {
  const [a, b] = [...ptrs.values()];
  return Math.hypot(a.x - b.x, a.y - b.y) || 1;
};
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (!G || G.demo || G.over) return;
  try {
    cv.setPointerCapture(e.pointerId);
  } catch (_) {}
  hideTip();
  if (e.pointerType == 'mouse') {
    if (e.button == 2) {
      command(e.clientX, e.clientY, e.shiftKey);
      return;
    }
    if (e.button == 1) {
      drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: true, pan: 1 };
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    if (G.place == 'wall') {
      G.wallA = tileAt(e.clientX, e.clientY);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      drag = { wall: 1 };
      return;
    }
    if (G.place) {
      placeAt(e.clientX, e.clientY, e.shiftKey);
      return;
    }
    if (G.amove) {
      command(e.clientX, e.clientY, false, true);
      return;
    }
    if (e.altKey) {
      // Alt + click marks a place for allies
      const [x, y] = tileAt(e.clientX, e.clientY);
      issue({ c: 'ping', x: Math.round(x), y: Math.round(y) });
      return;
    }
    boxSel = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, shift: e.shiftKey };
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    return;
  }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size == 1 && G.place == 'wall') {
    G.wallA = tileAt(e.clientX, e.clientY);
    drag = { wall: 1 };
    return;
  }
  if (ptrs.size == 1) {
    drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    if (boxMode) boxSel = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, touch: 1 };
  } else if (ptrs.size == 2) {
    pinch = { d: pd(), z: cam.z };
    boxSel = null;
    if (drag) drag.moved = true;
  }
});
cv.addEventListener('pointermove', (e) => {
  if (!G || G.demo) return;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.in = e.pointerType == 'mouse';
  if (G.place) {
    const [wx, wy] = s2w(e.clientX, e.clientY),
      [tx, ty] = w2t(wx, wy),
      s = BL[G.place].s;
    G.hoverT = [Math.round(tx - (s - 1) / 2), Math.round(ty - (s - 1) / 2)];
  }
  if (drag && drag.wall) {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    return;
  }
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (boxSel && (e.pointerType == 'mouse' || boxSel.touch)) {
    boxSel.x1 = e.clientX;
    boxSel.y1 = e.clientY;
    return;
  }
  if (pinch && ptrs.size >= 2) {
    cam.z = clampZ((pinch.z * pd()) / pinch.d);
    clampCam();
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 8) drag.moved = true;
    if (drag.moved) {
      cam.x = drag.cx - dx / cam.z;
      cam.y = drag.cy - dy / cam.z;
      clampCam();
    }
  }
});
const pend = (e) => {
  if (!ptrs.has(e.pointerId)) return;
  const was = ptrs.size;
  ptrs.delete(e.pointerId);
  if (drag && drag.wall) {
    drag = null;
    if (G.wallA && e.type == 'pointerup') placeWalls(G.wallA, tileAt(e.clientX, e.clientY));
    return;
  }
  if (boxSel) {
    const b = boxSel;
    boxSel = null;
    if (Math.hypot(b.x1 - b.x0, b.y1 - b.y0) < 8) clickAt(b.x0, b.y0, b.shift, e.pointerType != 'mouse');
    else boxSelect(b, b.shift);
    drag = null;
    return;
  }
  if (drag && !drag.moved && was == 1 && e.type == 'pointerup' && !drag.pan) clickAt(e.clientX, e.clientY, false, true);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size == 1) {
    const [q] = [...ptrs.values()];
    drag = { x: q.x, y: q.y, cx: cam.x, cy: cam.y, moved: true };
  }
  if (!ptrs.size) drag = null;
};
cv.addEventListener('pointerup', pend);
cv.addEventListener('pointercancel', pend);
cv.addEventListener('pointerleave', () => {
  mouse.in = false;
});
cv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (!G || G.demo) return;
    const [wx, wy] = s2w(e.clientX, e.clientY);
    cam.z = clampZ(cam.z * Math.exp(-e.deltaY * 0.0015));
    cam.x = wx - (e.clientX - W / 2) / cam.z;
    cam.y = wy - (e.clientY - H / 2) / cam.z;
    clampCam();
  },
  { passive: false },
);
function clickAt(sx, sy, shift, touch) {
  if (G.over) return;
  if (G.place) {
    placeAt(sx, sy, false);
    return;
  }
  if (G.amove) {
    command(sx, sy, false, true);
    return;
  }
  const e = pickEnt(sx, sy),
    mine = G.sel.filter((s) => s.team == 1);
  if (G.rally && mine.length == 1 && mine[0].kind == 'b') {
    command(sx, sy, false);
    G.rally = false;
    updCmdState();
    return;
  }
  if (
    touch &&
    mine.some((s) => s.kind == 'u') &&
    (!e ||
      e.team != 1 ||
      (e.kind == 'b' &&
        mine.some((s) => s.type == 'worker') &&
        (!e.done || e.type == 'paddy' || BL[e.type].prod) &&
        mine.every((s) => s.kind == 'u')))
  ) {
    command(sx, sy, false);
    return;
  }
  if (!e) {
    if (!touch) setSel([]);
    return;
  }
  const now = performance.now();
  if (e.team == 1 && e.kind == 'u' && lastTap.e && lastTap.e.type == e.type && now - lastTap.t < 350) {
    setSel(G.ents.filter((o) => o.team == 1 && o.kind == 'u' && o.type == e.type && onScreen(o)));
    lastTap = { t: 0, e: null };
    return;
  }
  lastTap = { t: now, e };
  if (shift && e.team == 1 && e.kind == 'u') {
    const s = G.sel.filter((x) => x.kind == 'u' && x.team == 1);
    setSel(s.includes(e) ? s.filter((x) => x !== e) : [...s, e]);
  } else setSel([e]);
  if (e.team == 1 && e.kind == 'u' && !U[e.type].naval) say(e, 'sel');
  else snd(520, 0.04);
}
const onScreen = (e) => {
  const [ix, iy] = iso(ecx(e), ecy(e)),
    sx = (ix - cam.x) * cam.z + W / 2,
    sy = (iy - cam.y) * cam.z + H / 2;
  return sx > 0 && sx < W && sy > 0 && sy < H;
};
function boxSelect(b, shift) {
  const x0 = Math.min(b.x0, b.x1),
    x1 = Math.max(b.x0, b.x1),
    y0 = Math.min(b.y0, b.y1),
    y1 = Math.max(b.y0, b.y1);
  const L = G.ents
    .filter((e) => e.team == 1 && e.kind == 'u')
    .filter((e) => {
      const [ix, iy] = iso(e.x, e.y),
        sx = (ix - cam.x) * cam.z + W / 2,
        sy = (iy - 12 - cam.y) * cam.z + H / 2;
      return sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1;
    });
  if (L.length) {
    const mil = L.filter((u) => u.type != 'worker');
    setSel([
      ...(shift ? G.sel.filter((e) => e.kind == 'u' && e.team == 1) : []),
      ...(mil.length && mil.length < L.length && !shift ? mil : L),
    ]);
    snd(520, 0.04);
  }
  if (boxMode) {
    boxMode = false;
    $('#b-box').classList.remove('on');
  }
}
const ids = (L) => L.map((e) => e.id);
function command(sx, sy, shift, am) {
  const units = G.sel.filter((e) => e.team == 1 && e.kind == 'u'),
    bsel = G.sel.length == 1 && G.sel[0].kind == 'b' && G.sel[0].team == 1 ? G.sel[0] : null;
  G.amove = false;
  updCmdState();
  const [wx, wy] = s2w(sx, sy),
    [ftx, fty] = w2t(wx, wy),
    x = clampI(ftx),
    y = clampI(fty),
    e = pickEnt(sx, sy);
  if (bsel && BL[bsel.type].train) {
    issue({ c: 'rally', b: bsel.id, x, y, e: e && e.team == 1 ? e.id : 0 });
    ring(x, y, '#fff');
    snd(480, 0.04);
    return;
  }
  if (!units.length) return;
  issue({ c: 'go', u: ids(units), x, y, e: e ? e.id : 0, am: am ? 1 : 0, q: shift ? 1 : 0 });
  if (e && foe(1, e.team)) {
    ring(ecx(e), ecy(e), '#ff6b5e');
    say(units[0], 'atk');
    return;
  }
  ring(x, y, am ? '#ff6b5e' : '#9fffa0');
  const sp = units[Math.floor(Math.random() * units.length)];
  say(sp, am ? 'atk' : sp.type == 'worker' ? 'worker' : 'mil');
}
const SAY = {
  worker: ['හරි!', 'ඔව්!', 'හොඳයි!', 'යමු!', 'වැඩේ කරමු!', 'එහෙමයි!'],
  mil: ['යමු!', 'ඔව් {N}!', 'හරි!', 'පෙරට!', '{N} ජයවේවා!'],
  atk: ['සටනට!', 'ජයවේවා!', 'පහර දෙන්න!'],
  sel: ['ඔව් {N}?', 'ආයුබෝවන් {N}!', 'කියන්න', 'මොකද?'],
  flee: ['දුවපල්ලා!', 'අනේ!', 'බේරෙන්න!', 'හංගන්න!'],
  demon: ['අනේ! යක්ෂයා!', 'මහසෝනා!', 'දුවපල්ලා!'],
};
function say(u, kind) {
  if (!u || G.demo) return;
  const L = SAY[kind] || SAY.worker,
    txt = L[Math.floor(Math.random() * L.length)].replace('{N}', rName());
  G.fx = G.fx.filter((f) => !(f.k == 'say' && f.u === u));
  G.fx.push({ k: 'say', u, txt, l: 1.8 });
  AUD.voice(u.fem, txt, u.type == 'worker');
}
function ring(x, y, col) {
  const [ix, iy] = iso(x, y);
  G.fx.push({ k: 'ring', x: ix, y: iy, l: 1, c: col });
}
function wallLine(a, b) {
  const L = [];
  let [x, y] = a;
  const [x1, y1] = b;
  L.push([x, y]);
  let n = 0;
  while ((x != x1 || y != y1) && n++ < 80) {
    const dx = x1 - x,
      dy = y1 - y;
    if (Math.abs(dx) >= Math.abs(dy)) x += Math.sign(dx);
    else y += Math.sign(dy);
    L.push([x, y]);
  }
  return L;
}
function tileAt(sx, sy) {
  const [wx, wy] = s2w(sx, sy),
    [tx, ty] = w2t(wx, wy);
  return [Math.round(tx), Math.round(ty)];
}
function placeWalls(a, b) {
  const ws = G.sel.filter((e) => e.team == 1 && e.type == 'worker');
  if (!afford(1, BL.wall.cost)) flashRes(BL.wall.cost);
  else if (wallLine(a, b).some(([x, y]) => inb(x, y) && canPlace(1, 'wall', x, y))) {
    issue({ c: 'walls', p: a, q: b, u: ids(ws) });
    snd(600);
    say(ws[0], 'worker');
  }
  G.wallA = null;
  G.place = null;
  G.hoverT = null;
  renderSel(true);
}
function placeAt(sx, sy, keep) {
  const k = G.place,
    [wx, wy] = s2w(sx, sy),
    [tx, ty] = w2t(wx, wy),
    s = BL[k].s,
    x = Math.round(tx - (s - 1) / 2),
    y = Math.round(ty - (s - 1) / 2);
  const o = k == 'gate' && inb(x, y) && G.occ[idx(x, y)],
    swap = o && o.type == 'wall' && o.team == 1;
  if (!swap && !canPlace(1, k, x, y)) {
    banner(BL[k].icon, BL[k].shore ? 'Build next to water' : 'Can’t build here', 1);
    snd(140);
    return;
  }
  if (!afford(1, BL[k].cost)) {
    snd(140);
    flashRes(BL[k].cost);
    return;
  }
  issue({ c: 'place', k, x, y, u: ids(G.sel.filter((e) => e.team == 1 && e.type == 'worker')) });
  snd(600);
  say(
    G.sel.find((e) => e.type == 'worker'),
    'worker',
  );
  if (!keep) {
    G.place = null;
    G.hoverT = null;
    renderSel(true);
  }
}
const keys = {};
addEventListener('keydown', (e) => {
  if (!G || G.demo || G.over) return;
  const k = e.key.toLowerCase();
  if (!$('#s-pause').hidden) {
    if (k == 'escape') resume();
    return;
  }
  if (!$$('.screen').every((s) => s.hidden)) return;
  if (k == 'escape') {
    if (G.place) {
      G.place = null;
      renderSel(true);
    } else if (G.amove) {
      G.amove = false;
      updCmdState();
    } else if (G.sel.length) setSel([]);
    else openPause();
  } else if (k == ' ') {
    e.preventDefault();
    togglePause();
  } else if (k == 'delete') delAsk();
  else if (k == 'x' && G.sel.some((x) => x.team == 1 && x.type == 'scout')) issue({ c: 'explore', u: ids(G.sel.filter((u) => u.kind == 'u' && u.team == 1)) });
  else if (k == '.') idleWorker();
  else if (k == 'q') selArmy();
  else if (k == 'h') {
    const b = G.ents.find((x) => x.team == 1 && x.type == 'palace');
    if (b) {
      setSel([b]);
      centerOn(b);
    }
  } else if (k == 'a' && G.sel.some((x) => x.kind == 'u' && x.team == 1)) {
    G.amove = true;
    updCmdState();
  } else if (k == 'r') {
    const h = G.ents.find((x) => x.team == 1 && x.type == 'hero');
    if (h && !((h.roarT || 0) > G.t)) issue({ c: 'roar', u: [h.id] });
  } else if (k == 's' && G.sel.length) issue({ c: 'stop', u: ids(G.sel.filter((u) => u.kind == 'u' && u.team == 1)) });
  else if (/^[1-9]$/.test(k)) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const L = G.sel.filter((x) => x.team == 1);
      if (L.length) {
        G.groups[k] = L;
        feed('army', 'Group ' + k);
      }
    } else {
      const L = (G.groups[k] || []).filter((x) => x.hp > 0 && alive(x));
      if (L.length) {
        const now = performance.now();
        if (G.lastGrp == k && now - G.lastGrpT < 400) {
          let mx = 0,
            my = 0;
          for (const u of L) {
            mx += ecx(u);
            my += ecy(u);
          }
          const [ix, iy] = iso(mx / L.length, my / L.length);
          cam.x = ix;
          cam.y = iy;
          clampCam();
        }
        G.lastGrp = k;
        G.lastGrpT = now;
        setSel(L);
      }
    }
  } else if (k == '+' || k == '=') cam.z = clampZ(cam.z * 1.15);
  else if (k == '-') cam.z = clampZ(cam.z / 1.15);
  else if ({ arrowleft: 1, arrowright: 1, arrowup: 1, arrowdown: 1, w: 1, d: 1 }[k]) {
    keys[k] = 1;
    e.preventDefault();
  }
});
addEventListener('keyup', (e) => {
  delete keys[e.key.toLowerCase()];
});
function centerOn(e) {
  const [ix, iy] = iso(ecx(e), ecy(e));
  cam.x = ix;
  cam.y = iy;
  clampCam();
}

const set_boxMode = (v) => (boxMode = v);
export { clampCam, s2w, w2t, ptrs, boxSel, boxMode, mouse, ids, say, wallLine, keys, centerOn, set_boxMode, pickEnt };
