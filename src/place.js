import { BL, eraOK } from './data.js';
import { ecx, ecy, nearestRes, pay, addB, buildOrder, inb, isWater, idx, buildable, sideVis, hasB, tileWalk } from './sim.js';
import { G } from './core.js';

function aiBuild(A, k, bung, workers) {
  const T = bung.team,
    d = BL[k];
  let cx = ecx(bung),
    cy = ecy(bung);
  if (k == 'fishhut') {
    let best = null,
      bd = 1e9;
    for (const t of G.tiles)
      if (t.shore) {
        const d = Math.hypot(t.x - cx, t.y - cy);
        if (d < bd && d < 22) {
          bd = d;
          best = t;
        }
      }
    if (!best) return false;
    cx = best.x;
    cy = best.y;
  }
  if (k == 'store') {
    const n = G.ents.filter((e) => e.team == T && e.type == 'store').length,
      i = nearestRes(['wood', 'stone', 'gem'][n % 3], cx, cy, 20);
    if (i >= 0) {
      cx = i % G.n;
      cy = Math.floor(i / G.n);
    }
  }
  const spot = findSpot(T, k, Math.round(cx), Math.round(cy), k == 'store' ? 2 : k == 'fishhut' ? 0 : 3);
  if (!spot) return false;
  pay(T, d.cost);
  const b = addB(T, k, spot[0], spot[1], false);
  const w = workers
    .filter((w) => w.st != 'build')
    .sort((a, c) => Math.hypot(a.x - spot[0], a.y - spot[1]) - Math.hypot(c.x - spot[0], c.y - spot[1]))[0];
  if (w) buildOrder(w, b);
  if (k != 'house' && k != 'paddy') {
    const w2 = workers.find((x) => x !== w && x.st != 'build');
    if (w2 && workers.length > 8) buildOrder(w2, b);
  }
  return true;
}
function findSpot(team, k, cx, cy, r0) {
  for (let r = r0; r < 16; r++)
    for (let i = 0; i < r * 8; i++) {
      const a = (i / (r * 8)) * 6.283 + team * 1.3,
        x = Math.round(cx + Math.cos(a) * r),
        y = Math.round(cy + Math.sin(a) * r);
      if (canPlace(team, k, x, y, true, 1) && (BL[k].flat || BL[k].wall || openRing(x, y, BL[k].s))) return [x, y];
    }
  return null;
}
/* the computer leaves a walkway round what it builds, so it never shuts its own people in */
function openRing(tx, ty, s) {
  let n = 0,
    bad = 0;
  for (let y = ty - 1; y <= ty + s; y++)
    for (let x = tx - 1; x <= tx + s; x++) {
      if (x >= tx && x < tx + s && y >= ty && y < ty + s) continue;
      n++;
      if (!inb(x, y) || !tileWalk(idx(x, y))) bad++;
    }
  return bad <= n * 0.25;
}
function canPlace(team, k, tx, ty, ignoreFog, gap = 0) {
  const d = BL[k],
    s = d.s;
  if (d.wall) gap = 0;
  if (d.shore) {
    let ok = false;
    for (let y = ty - 1; y <= ty + s; y++)
      for (let x = tx - 1; x <= tx + s; x++) if (inb(x, y) && isWater(G.tiles[idx(x, y)])) ok = true;
    if (!ok) return false;
  }
  for (let y = ty - gap; y < ty + s + gap; y++)
    for (let x = tx - gap; x < tx + s + gap; x++) {
      const inner = x >= tx && x < tx + s && y >= ty && y < ty + s;
      if (!inb(x, y)) {
        if (inner) return false;
        continue;
      }
      const i = idx(x, y);
      if (inner) {
        if (!buildable(G.tiles[i]) || G.occ[i]) return false;
        if (!ignoreFog && !sideVis(G.side[team]).exp[i]) return false;
      } else if (G.occ[i] && !BL[G.occ[i].type].flat && !BL[G.occ[i].type].wall && !d.wall) return false;
    }
  if (!eraOK(team, d)) return false;
  if ((d.lm || d.uniq) && hasB(team, k, false)) return false;
  return true;
}

export { aiBuild, canPlace };
