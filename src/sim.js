import { TW, TH, G } from './core.js';
import { BLOCK, RESOF } from './map.js';
import {
  ally,
  BL,
  U,
  eraMul,
  blessed,
  aiM,
  schoolF,
  buff,
  lvM,
  isP,
  alive,
  atkMul,
  bonus,
  foe,
  isAir,
  canHit,
  qCost,
  tcol,
  qT,
  bname,
  ritK,
  TECH,
  uname,
  ROMAN,
  ERAS,
  RES,
  MAXP,
  MKB,
  RITS,
  nightN,
  nightF,
  DT, popOf, RANKS } from './data.js';
import { groundDirty } from './ground.js';
import { tellAll, tell, bus, exec } from './cmd.js';
import { deedsTick } from './deeds.js';
import { AUD } from './audio.js';
import { snd } from './loop.js';
import { say } from './input.js';
import { updCritters } from './setup.js';
import { aiTick } from './ai.js';
import { worldTick } from './world.js';
import { waveTick, endMatch, checkEnd } from './rules.js';
import { storyTick } from './story.js';
import { calcVis } from './vision.js';

/* ---------- entities ---------- */
const iso = (x, y) => [((x - y) * TW) / 2, ((x + y) * TH) / 2];
const idx = (x, y) => y * G.n + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < G.n && y < G.n;
let WT = 1;
const tileWalk = (i, team = WT) => {
  if (BLOCK.has(G.tiles[i].t)) return false;
  const o = G.occ[i];
  if (!o) return true;
  if (o.type == 'gate') return ally(o.team, team) && o.done;
  return !!BL[o.type].flat && o.type != 'wewa' && o.type != 'samudra';
};
const isWater = (t) => t && (t.t == 'w' || t.t == 'o');
function setTile(i, t, amt = 0) {
  const q = G.tiles[i];
  if (q.t != t) {
    q.t = t;
    groundDirty(q.x, q.y);
  }
  q.amt = amt;
  G.tlog.push(i);
}
const buildable = (t) => t.t == 'g' || t.t == 'd' || t.t == 's' || t.t == 'x';
function addB(team, type, tx, ty, done) {
  const d = BL[type],
    mh = d.hp * (G.tech[team] && G.tech[team].masonry ? 1.3 : 1) * (d.wall && G.tech[team] && G.tech[team].ramparts ? 1.6 : 1),
    b = {
      id: G.nid++,
      kind: 'b',
      team,
      type,
      tx,
      ty,
      s: d.s,
      max: mh,
      hp: done ? mh : mh * 0.1,
      done: !!done,
      prog: done ? 1 : 0,
      queue: [],
      qt: 0,
      rally: null,
      cd: 0,
      anim: Math.random() * 6,
      lv: 1,
    };
  for (let y = ty; y < ty + d.s; y++)
    for (let x = tx; x < tx + d.s; x++) {
      const i = idx(x, y);
      G.occ[i] = b;
      if (!buildable(G.tiles[i])) setTile(i, 'g', 0);
    }
  G.ents.push(b);
  nudgeOut();
  if (done) onDone(b);
  return b;
}
function onDone(b) {
  if (b.type == 'spire' && !G.spire) {
    G.spire = { team: b.team, t: 120, b };
    tellAll((t) =>
      ally(t, b.team)
        ? [
            ['banner', 'spire', 'Hold the Sky Spire for 2 minutes!'],
            ['feed', 'spire', 'Sky Spire rises'],
          ]
        : [
            ['banner', 'spire', 'Rival Sky Spire! Destroy it!', true],
            ['feed', 'spire', 'Rival Sky Spire', 'bad'],
          ],
    );
  }
}
function nudgeOut() {
  for (const u of G.ents)
    if (u.kind == 'u' && !u.gar && !U[u.type].air && !U[u.type].naval && !tileWalk(idx(clampI(u.x), clampI(u.y)), u.team)) {
      const s = freeNear(Math.round(u.x), Math.round(u.y));
      if (s) {
        u.x = s[0];
        u.y = s[1];
        u.path = null;
      }
    }
}
function freeNear(x, y, maxr = 8) {
  for (let r = 0; r <= maxr; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) != r) continue;
        const X = x + dx,
          Y = y + dy;
        if (inb(X, Y) && tileWalk(idx(X, Y))) return [X, Y];
      }
  return null;
}
function spawnAt(team, type, x, y) {
  const cx = Math.max(0, Math.min(G.n - 1, Math.round(x))),
    cy = Math.max(0, Math.min(G.n - 1, Math.round(y)));
  if (!tileWalk(idx(cx, cy))) {
    const f = freeNear(cx, cy);
    if (f) {
      x = f[0];
      y = f[1];
    }
  }
  x = Math.max(0, Math.min(G.n - 1, x));
  y = Math.max(0, Math.min(G.n - 1, y));
  const d = U[type],
    hp = d.hp * (d.mil ? eraMul(team) * (G.tech[team].armor ? 1.25 : 1) : 1);
  const u = {
    id: G.nid++,
    kind: 'u',
    team,
    type,
    x,
    y,
    hp,
    max: hp,
    st: 'idle',
    path: null,
    cd: 0,
    face: 1,
    anim: Math.random() * 6,
    carry: 0,
    ctype: null,
    lunge: 0,
    rep: 0,
    scan: Math.random() * 0.5,
    fem: type == 'worker' && nextFem(team),
    stance: 'agg',
    auto: d.scout ? 'scout' : 0,
  };
  G.ents.push(u);
  return u;
}
/* as many women as men among the villagers of a team */
function nextFem(team) {
  let d = 0;
  for (const e of G.ents) if (e.kind == 'u' && e.type == 'worker' && e.team == team) d += e.fem ? 1 : -1;
  return d < 0;
}
function spawnNear(team, type, b) {
  const cx = b.tx + b.s,
    cy = b.ty + b.s;
  const s = freeNear(cx, cy) || [cx, cy];
  return spawnAt(team, type, s[0] + (Math.random() - 0.5) * 0.4, s[1] + (Math.random() - 0.5) * 0.4);
}
const capOf = (team) => {
  let p = 0;
  for (const e of G.ents)
    if (e.kind == 'b' && e.team == team && e.done && BL[e.type].pop)
      p += BL[e.type].pop + ((e.lv || 1) - 1) * (e.type == 'house' ? 3 : 5);
  return Math.min(G.popMax, p);
};
const garCap = (b) => (BL[b.type].gar || 0) + ((b.lv || 1) - 1) * 2;
const afford = (team, cost) => Object.entries(cost).every(([k, v]) => G.res[team][k] >= v);
const pay = (team, cost, s = 1) => {
  for (const [k, v] of Object.entries(cost)) G.res[team][k] -= v * s;
};
const hasB = (team, type, done = true) =>
  G.ents.some((e) => e.kind == 'b' && e.team == team && e.type == type && (!done || e.done));

/* ---------- pathfinding ---------- */
let gS,
  came,
  stamp,
  cl,
  gen = 0;
function initPath() {
  gS = new Float32Array(G.N);
  came = new Int32Array(G.N);
  stamp = new Uint32Array(G.N);
  cl = new Uint32Array(G.N);
  gen = 0;
}
function astar(sx, sy, goals, maxIt = 0) {
  const n = G.n;
  if (!maxIt) maxIt = G.N + 64;
  sx = Math.max(0, Math.min(n - 1, Math.round(sx)));
  sy = Math.max(0, Math.min(n - 1, Math.round(sy)));
  const st = sy * n + sx;
  if (!goals.length) return null;
  const gset = new Set(goals);
  if (gset.has(st)) return [[sx, sy]];
  let gx = 0,
    gy = 0;
  for (const g of goals) {
    gx += g % n;
    gy += Math.floor(g / n);
  }
  gx /= goals.length;
  gy /= goals.length;
  gen++;
  const heap = [];
  const push = (f, i) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1,
          r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m == k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  const h = (i) => {
    const dx = Math.abs((i % n) - gx),
      dy = Math.abs(Math.floor(i / n) - gy);
    return Math.max(dx, dy) + 0.41 * Math.min(dx, dy);
  };
  stamp[st] = gen;
  gS[st] = 0;
  came[st] = -1;
  push(h(st), st);
  let best = st,
    bh = h(st),
    it = 0,
    found = -1;
  while (heap.length && it++ < maxIt) {
    const [, cur] = pop();
    if (cl[cur] == gen) continue;
    cl[cur] = gen;
    if (gset.has(cur)) {
      found = cur;
      break;
    }
    const hc = h(cur);
    if (hc < bh) {
      bh = hc;
      best = cur;
    }
    const cx = cur % n,
      cy = Math.floor(cur / n);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = cx + dx,
          Y = cy + dy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const ni = Y * n + X;
        if (!tileWalk(ni)) continue;
        if (dx && dy && (!tileWalk(cy * n + X) || !tileWalk(Y * n + cx))) continue;
        const ng = gS[cur] + (dx && dy ? 1.414 : 1);
        if (stamp[ni] == gen && ng >= gS[ni]) continue;
        stamp[ni] = gen;
        gS[ni] = ng;
        came[ni] = cur;
        push(ng + h(ni), ni);
      }
  }
  let end = found >= 0 ? found : best;
  if (end == st) return null;
  const path = [];
  while (end != -1 && end != st) {
    path.push([end % n, Math.floor(end / n)]);
    end = came[end];
  }
  path.reverse();
  if (found < 0) path.partial = true;
  return path;
}
function ringGoals(tx, ty, s) {
  const g = [];
  for (let y = ty - 1; y <= ty + s; y++)
    for (let x = tx - 1; x <= tx + s; x++) {
      if (x >= tx && x < tx + s && y >= ty && y < ty + s) continue;
      if (inb(x, y) && tileWalk(idx(x, y))) g.push(idx(x, y));
    }
  return g;
}
function adjGoals(i) {
  const n = G.n;
  return ringGoals(i % n, Math.floor(i / n), 1);
}
function distRect(u, b) {
  const dx = Math.max(b.tx - 0.5 - u.x, 0, u.x - (b.tx + b.s - 0.5)),
    dy = Math.max(b.ty - 0.5 - u.y, 0, u.y - (b.ty + b.s - 0.5));
  return Math.hypot(dx, dy);
}
const dist = (a, b) => (b.kind == 'b' ? distRect(a, b) : Math.hypot(a.x - b.x, a.y - b.y));
const ecx = (e) => (e.kind == 'b' ? e.tx + (e.s - 1) / 2 : e.x),
  ecy = (e) => (e.kind == 'b' ? e.ty + (e.s - 1) / 2 : e.y);
const spdOf = (u) => {
  const b =
    U[u.type].spd *
    (hasLM(u.team, 'ninearch') ? 1.2 : 1) *
    (u.type == 'rider' && G.era[u.team] >= 5 ? 1.25 : 1) *
    (u.sick > 0 ? 0.7 : 1) *
    (u.slowT > G.t ? 0.5 : 1) *
    (G.tide > 0.5 && !U[u.type].air && !U[u.type].naval && onBar(u) ? 0.45 : 1);
  return u.st == 'move' && u.gs ? Math.min(u.gs, b) : b;
};
const onBar = (u) => {
  const x = Math.round(u.x),
    y = Math.round(u.y);
  return inb(x, y) && G.tiles[idx(x, y)].t == 'q';
};
const hasLM = (team, k) => {
  const C = G.lmC || (G.lmC = {}),
    key = team + k,
    q = C[key];
  if (q && G.t - q.t < 0.5 && G.t >= q.t) return q.v;
  const v = hasB(team, k);
  C[key] = { t: G.t, v };
  return v;
};
function follow(u, dt) {
  if (!u.path || !u.path.length) return true;
  const [tx, ty] = u.path[0],
    dx = tx - u.x,
    dy = ty - u.y,
    d = Math.hypot(dx, dy);
  const sp = spdOf(u) * dt;
  if (d <= sp || (d < 0.35 && u.path.length > 1)) {
    if (d <= sp) {
      u.x = tx;
      u.y = ty;
    }
    u.path.shift();
    if (u.path.length && !tileWalk(idx(u.path[0][0], u.path[0][1]))) {
      u.path = null;
      u.rep = 0;
      u.blocked = 1;
    }
    return !u.path || !u.path.length;
  }
  u.x += (dx / d) * sp;
  u.y += (dy / d) * sp;
  const fx = dx - dy;
  if (Math.abs(fx) > 0.05) u.face = fx > 0 ? 1 : -1;
  u.anim += dt * 10;
  return false;
}

/* healers treat the most hurt friend in reach, and walk over to one they can see */
const healable = (u, e) =>
  e !== u && e.kind == 'u' && !e.gar && e.hp > 0 && e.hp < e.max && ally(u.team, e.team) && U[e.type] && !U[e.type].veh && !U[e.type].air && !U[e.type].naval && e.type != 'demon';
function healTick(u, d, dt) {
  u.ht = (u.ht || 0) - dt;
  if (u.ht > 0) return;
  u.ht = 0.5;
  let best = null,
    bv = 1,
    far = null,
    fd = 1e9;
  for (const e of G.ents) {
    if (!healable(u, e)) continue;
    const q = Math.hypot(e.x - u.x, e.y - u.y);
    if (q <= d.rng) {
      const v = e.hp / e.max;
      if (v < bv) {
        bv = v;
        best = e;
      }
    } else if (q < d.sight + 1 && q < fd && e.hp < e.max * 0.85) {
      fd = q;
      far = e;
    }
  }
  if (best) {
    best.hp = Math.min(best.max, best.hp + d.healer * 0.5 * eraMul(u.team));
    u.lunge = 1;
    u.aimT = best;
    const fx = best.x - best.y - (u.x - u.y);
    if (Math.abs(fx) > 0.05) u.face = fx > 0 ? 1 : -1;
    if (G.vis[idx(clampI(best.x), clampI(best.y))] || best.team == 1) {
      const [ix, iy] = iso(best.x, best.y);
      G.fx.push({ k: 'ring', x: ix, y: iy, l: 0.7, c: 'rgba(110,230,130,.9)' });
    }
  } else if (far && u.st == 'idle' && !u.auto) {
    const s = freeNear(Math.round(far.x), Math.round(far.y), 2);
    if (s) {
      order(u, { st: 'move', dest: s });
      u.post = u.post || [Math.round(u.x), Math.round(u.y)];
    }
  }
}
/* a scout on Explore walks to the nearest land nobody on its side has seen, and runs from a fight */
function scoutNext(u) {
  const V = sideVis(G.side[u.team] || u.team).exp,
    n = G.n,
    x0 = Math.round(u.x),
    y0 = Math.round(u.y);
  if (G.t - (u.hurtT || -9) < 2.5) {
    const e = findEnemy(u, 7);
    if (e) {
      const dx = u.x - ecx(e),
        dy = u.y - ecy(e),
        q = Math.hypot(dx, dy) || 1,
        s = freeNear(clampI(u.x + (dx / q) * 7), clampI(u.y + (dy / q) * 7), 4);
      if (s) {
        order(u, { st: 'move', dest: s });
        return;
      }
    }
  }
  const tried = u.sTry || (u.sTry = new Set());
  let best = null,
    bd = 1e9;
  for (let r = 6; r < n && !best; r += 3)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + (u.id % 7) * 0.4,
        x = Math.round(x0 + Math.cos(a) * r),
        y = Math.round(y0 + Math.sin(a) * r);
      if (!inb(x, y)) continue;
      const i = idx(x, y);
      if (V[i] || tried.has(i) || !tileWalk(i)) continue;
      const q = Math.hypot(x - x0, y - y0) + (u.sdx != null ? Math.hypot(x - x0 - u.sdx * r, y - y0 - u.sdy * r) * 0.35 : 0);
      if (q < bd) {
        bd = q;
        best = [x, y];
      }
    }
  if (!best) {
    u.auto = 0;
    tell(u.team, ['feed', 'pin', 'Scout: there is nothing left to find']);
    return;
  }
  tried.add(idx(best[0], best[1]));
  if (tried.size > 60) tried.clear();
  const d = Math.hypot(best[0] - x0, best[1] - y0) || 1;
  u.sdx = (best[0] - x0) / d;
  u.sdy = (best[1] - y0) / d;
  order(u, { st: 'move', dest: best });
}
/* a unit that has a route but has not got anywhere for a while is shaken loose:
   first a fresh route, then a step to the nearest open ground */
function stuckTick(u, dt) {
  if (!u.path || !u.path.length) {
    u.sk = 0;
    u.skx = u.x;
    u.sky = u.y;
    u.skn = 0;
    return;
  }
  u.sk = (u.sk || 0) + dt;
  if (u.sk < 1.4) return;
  const m = Math.hypot(u.x - (u.skx ?? u.x), u.y - (u.sky ?? u.y));
  u.sk = 0;
  u.skx = u.x;
  u.sky = u.y;
  if (m > 0.3) {
    u.skn = 0;
    return;
  }
  u.skn = (u.skn || 0) + 1;
  const here = idx(clampI(u.x), clampI(u.y));
  if (!tileWalk(here) || u.skn >= 2) {
    const s = freeNear(clampI(u.x), clampI(u.y), 4);
    if (s && (s[0] != clampI(u.x) || s[1] != clampI(u.y) || u.skn >= 3)) {
      u.x = s[0] + (Math.random() - 0.5) * 0.3;
      u.y = s[1] + (Math.random() - 0.5) * 0.3;
    }
  }
  const last = u.path[u.path.length - 1];
  if (u.st == 'move' && u.dest) u.path = astar(u.x, u.y, [idx(u.dest[0], u.dest[1])]) || [];
  else if (u.st == 'move' && last) u.path = astar(u.x, u.y, [idx(last[0], last[1])]) || [];
  else u.path = null;
  u.rep = 0;
  if (u.skn >= 5 && u.st == 'move') {
    u.path = [];
    u.skn = 0;
  }
}

/* ---------- orders ---------- */
function order(u, o) {
  WT = u.team;
  u.gs = 0;
  u.st = o.st;
  u.path = null;
  u.tgt = o.tgt || null;
  u.dest = o.dest || null;
  u.job = o.job || u.job;
  u.ph = o.ph || 'go';
  u.bld = o.bld || null;
  u.am = o.am || null;
  u.rep = 0;
  u.fleeing = 0;
  u.fleeG = 0;
  u.prev = null;
  u.calm = 0;
  if (o.st == 'move') u.path = U[u.type] && U[u.type].air ? [] : astar(u.x, u.y, [idx(o.dest[0], o.dest[1])]) || [];
}
function moveGroup(units, tx, ty, am) {
  const used = new Set();
  let k = 0;
  const spots = [];
  for (let r = 0; r < 10 && spots.length < units.length; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) != r) continue;
        const X = tx + dx,
          Y = ty + dy;
        if (inb(X, Y) && tileWalk(idx(X, Y)) && !used.has(idx(X, Y))) {
          used.add(idx(X, Y));
          spots.push([X, Y]);
        }
      }
  const mil = units.filter((u) => U[u.type].mil),
    gs = mil.length > 1 ? Math.min(...mil.map(spdOf)) : 0;
  for (const u of units) {
    const s = spots[k++] || [tx, ty];
    u.amTry = 0;
    order(u, { st: 'move', dest: s });
    if (am) u.am = s;
    if (gs && U[u.type].mil) u.gs = gs;
    u.post = s;
  }
}
function attack(u, t) {
  order(u, { st: 'attack', tgt: t });
}
function gatherTile(u, i) {
  order(u, { st: 'gather', job: { k: 'tile', i } });
  u.ctype = RESOF[G.tiles[i].t];
}
function gatherB(u, b) {
  const d = BL[b.type],
    max = b.type == 'paddy' ? 1 : d.prod ? d.prod.max : 0;
  if (!max) return false;
  const n = G.ents.filter((e) => e.kind == 'u' && e !== u && e.st == 'gather' && e.job && e.job.b === b).length;
  if (n >= max) return false;
  order(u, { st: 'gather', job: { k: b.type == 'paddy' ? 'paddy' : 'prod', b } });
  return true;
}
function buildOrder(u, b) {
  order(u, { st: 'build', bld: b });
}
function stopU(u) {
  u.st = 'idle';
  u.path = null;
  u.tgt = null;
  u.am = null;
}

/* ---------- economy ---------- */
function nearestDrop(team, x, y) {
  let best = null,
    bd = 1e9;
  for (const e of G.ents)
    if (e.kind == 'b' && e.team == team && e.done && BL[e.type].drop) {
      const d = Math.hypot(ecx(e) - x, ecy(e) - y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
  return best;
}
function nearestRes(res, x, y, maxR = 14) {
  const n = G.n;
  x = Math.round(x);
  y = Math.round(y);
  let best = -1,
    bd = 1e9;
  for (let r = 0; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) != r) continue;
        const X = x + dx,
          Y = y + dy;
        if (!inb(X, Y)) continue;
        const i = Y * n + X,
          t = G.tiles[i];
        if (RESOF[t.t] != res || t.amt <= 0 || (G.bad && G.bad.has(i))) continue;
        if (!adjGoals(i).length) continue;
        const d = Math.hypot(dx, dy);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    if (best >= 0 && r > bd + 1) break;
  }
  return best;
}
/* the peace around a sacred Bo tree */
function nearBo(team, x, y) {
  let C = G.boC;
  if (!C || G.t - C.t > 1 || G.t < C.t) C = G.boC = { t: G.t, L: G.ents.filter((e) => e.kind == 'b' && e.type == 'bodhi' && e.done) };
  for (const b of C.L) if (b.team == team && Math.abs(ecx(b) - x) < 5.6 && Math.abs(ecy(b) - y) < 5.6) return true;
  return false;
}
const gRate = (u, k) =>
  ({ food: 0.95, wood: 0.9, stone: 0.7, gem: 0.6, paddy: 0.75 })[k] *
  (u.sick > 0 ? 0.5 : 1) *
  (blessed(u.team) ? 1.2 : 1) *
  (hasLM(u.team, 'indhall') ? 1.1 : 1) *
  (G.rain > 0 && (k == 'food' || k == 'paddy') ? 1.3 : 1) *
  (G.tech[u.team].baskets ? 1.25 : 1) *
  aiM(u.team) *
  (1 + 0.04 * schoolF(u.team)) *
  (buff(u.team, 'perahera') ? 1.25 : 1) *
  (nearBo(u.team, u.x, u.y) ? 1.1 : 1) *
  (buff(u.team, 'kohomba') && (k == 'food' || k == 'paddy') ? 1.5 : 1);
function paddyMul(b) {
  let m = lvM(b) * (G.drought && !hasLM(b.team, 'samudra') ? 0.5 : 1);
  if (hasLM(b.team, 'samudra')) m += 0.4;
  for (const e of G.ents)
    if (
      e.kind == 'b' &&
      e.type == 'wewa' &&
      e.done &&
      e.team == b.team &&
      Math.abs(ecx(e) - b.tx) <= 3.5 &&
      Math.abs(ecy(e) - b.ty) <= 3.5
    ) {
      m += 0.4;
      break;
    }
  return m;
}
function trade(team, k, buy) {
  const m = G.mk[team],
    r = G.res[team],
    ml = Math.max(1, ...G.ents.filter((e) => e.team == team && e.type == 'market' && e.done).map(lvM));
  if (buy) {
    const p = Math.round(m[k]);
    if (r.gem < p) return false;
    r.gem -= p;
    r[k] += 100;
    m[k] = Math.min(400, m[k] + 8);
  } else {
    if (r[k] < 100) return false;
    r[k] -= 100;
    const g = Math.floor(m[k] * 0.8 * (1 + 0.4 * (ml - 1)));
    r.gem += g;
    G.stats[team].gath.gem += g;
    m[k] = Math.max(30, m[k] - 8);
  }
  return true;
}

/* ---------- unit update ---------- */
function updUnit(u, dt) {
  WT = u.team;
  if (u.cd > 0) u.cd -= dt;
  if (u.lunge > 0) u.lunge -= dt * 4;
  if (u.sick > 0) u.sick -= dt;
  if (u.sayT > 0) u.sayT -= dt;
  const d = U[u.type];
  if (u.stun > G.t) return;
  if (u.hp < u.max && isP(u.team)) {
    if (d.hero && G.t - (u.hurtT || -9) > 5) u.hp = Math.min(u.max, u.hp + 4 * dt);
    if (buff(u.team, 'perahera')) u.hp = Math.min(u.max, u.hp + 1.5 * dt);
  }
  // orders given with Shift wait for their turn
  if (u.st == 'idle' && u.wq && u.wq.length) {
    const m = u.wq.shift(),
      w = WT;
    exec(u.team, { ...m, c: 'go', u: [u.id], k: 1 });
    WT = w;
    if (u.st != 'idle') return;
  }
  if (u.type == 'worker' && isP(u.team)) fleeTick(u, dt);
  if (d.air) {
    updAir(u, dt);
    return;
  }
  if (!d.naval && !u.gar) stuckTick(u, dt);
  if (d.healer) healTick(u, d, dt);
  if (u.st == 'gar') {
    if (!u.gar || !alive(u.gar)) {
      ungar(u);
      return;
    }
    u.hp = Math.min(u.max, u.hp + 2 * dt);
    return;
  }
  if (d.naval) {
    updBoat(u, dt);
    return;
  }
  if (u.type == 'demon') {
    updDemon(u, dt);
    if (u.st != 'attack' && u.st != 'move') return;
  }
  if (u.st == 'gargo') {
    const b = u.garB;
    if (!b || !alive(b) || garCount(b) >= garCap(b)) {
      u.st = 'idle';
      return;
    }
    if (distRect(u, b) <= 0.95 && (!u.path || !u.path.length)) {
      u.st = 'gar';
      u.gar = b;
      u.path = null;
      return;
    }
    if (!u.path) {
      u.path = astar(u.x, u.y, ringGoals(b.tx, b.ty, b.s));
      if (!u.path) {
        u.st = 'idle';
        return;
      }
    }
    if (follow(u, dt) && distRect(u, b) > 0.95) u.path = null;
    return;
  }
  if (u.st == 'idle') {
    u.anim = 0;
    u.gs = 0;
    u.scan -= dt;
    if (u.scan <= 0) {
      u.scan = 0.5;
      if (u.auto == 'scout') {
        scoutNext(u);
        return;
      }
      if (u.type != 'worker' && !d.passive) {
        const e = findEnemy(u, u.stance == 'hold' ? d.rng + 0.5 : d.sight);
        if (e) attack(u, e);
        else if (u.stance == 'def' && u.post && Math.hypot(u.x - u.post[0], u.y - u.post[1]) > 1.5)
          order(u, { st: 'move', dest: u.post });
      }
    }
  } else if (u.st == 'move') {
    if (u.am) {
      u.scan -= dt;
      if (u.scan <= 0) {
        u.scan = 0.4;
        const e = findEnemy(u, d.sight);
        if (e) {
          const am = u.am;
          attack(u, e);
          u.am = am;
          return;
        }
      }
    }
    if (follow(u, dt) && u.blocked && u.dest && (u.reb = (u.reb || 0) + 1) < 4) {
      u.blocked = 0;
      u.path = astar(u.x, u.y, [idx(u.dest[0], u.dest[1])]) || [];
      return;
    }
    if (!u.path || !u.path.length) {
      u.blocked = 0;
      u.reb = 0;
      u.st = 'idle';
      if (u.am && Math.hypot(u.x - u.am[0], u.y - u.am[1]) > 1.5 && (u.amTry = (u.amTry || 0) + 1) <= 3) {
        const am = u.am;
        order(u, { st: 'move', dest: am });
        u.am = am;
      } else {
        u.am = null;
        u.amTry = 0;
      }
    }
  } else if (u.st == 'attack') {
    const t = u.tgt;
    if (!t || t.hp <= 0 || !alive(t)) {
      const am = u.am;
      u.st = 'idle';
      u.tgt = null;
      if (am) {
        order(u, { st: 'move', dest: am });
        u.am = am;
      } else u.scan = 0;
      return;
    }
    const dd = dist(u, t),
      reach = d.rng + (t.kind == 'b' ? 0.3 : 0.45);
    if (dd <= reach) {
      u.path = null;
      const fx = ecx(t) - ecy(t) - (u.x - u.y);
      if (Math.abs(fx) > 0.05) u.face = fx > 0 ? 1 : -1;
      if (u.cd <= 0) {
        u.cd = d.cd;
        u.lunge = 1;
        const dm = d.atk * atkMul(u.team, u) * bonus(u, t);
        fire(u, t, dm);
      }
    } else {
      if (u.stance == 'hold') {
        u.st = 'idle';
        u.tgt = null;
        return;
      }
      if (u.stance == 'def' && u.post && Math.hypot(u.x - u.post[0], u.y - u.post[1]) > 7) {
        u.tgt = null;
        order(u, { st: 'move', dest: u.post });
        return;
      }
      u.rep -= dt;
      const gx = ecx(t),
        gy = ecy(t),
        moved = u.pgt !== t || Math.hypot(gx - u.pgx, gy - u.pgy) > (dd > 8 ? 2.5 : 1.2);
      if (!u.path || (u.rep <= 0 && (moved || !u.path.length))) {
        const ti = idx(clampI(t.x != null ? t.x : gx), clampI(t.y != null ? t.y : gy));
        const goals = t.kind == 'b' ? ringGoals(t.tx, t.ty, t.s) : [ti, ...adjGoals(ti)].filter((i) => tileWalk(i));
        u.path = astar(u.x, u.y, goals);
        u.pgt = t;
        u.pgx = gx;
        u.pgy = gy;
        u.rep = u.path && u.path.partial ? 2.5 : 0.6;
        if (!u.path) {
          u.st = 'idle';
          u.tgt = null;
          return;
        }
        if (u.path.partial && U[u.type].mil) {
          const end = u.path[u.path.length - 1] || [u.x, u.y];
          const w = G.ents.find(
            (e) => e.kind == 'b' && foe(u.team, e.team) && BL[e.type].wall && Math.hypot(ecx(e) - end[0], ecy(e) - end[1]) < 2.5,
          );
          if (w && w !== t) {
            const am = u.am;
            attack(u, w);
            u.am = am || [Math.round(t.x != null ? t.x : ecx(t)), Math.round(t.y != null ? t.y : ecy(t))];
            return;
          }
        }
      }
      follow(u, dt);
    }
  } else if (u.st == 'gather') updGather(u, dt);
  else if (u.st == 'build') {
    const b = u.bld;
    if (!b || !alive(b) || (b.done && b.hp >= b.max)) {
      u.st = 'idle';
      if (b && !b.rep) afterBuild(u, b);
      return;
    }
    if (distRect(u, b) <= 0.95 && (!u.path || !u.path.length)) {
      u.path = null;
      u.anim += dt * 8;
      const bd = BL[b.type];
      if (b.done) {
        b.hp = Math.min(b.max, b.hp + (b.max * dt) / (bd.t * 2));
        if (Math.random() < dt * 3) sparkAt(b);
        return;
      }
      b.prog = Math.min(1, b.prog + (dt / bd.t) * aiM(u.team) * (u.team == 1 && G.god ? 25 : 1));
      b.hp = Math.min(b.max, b.hp + (b.max * 0.9 * dt) / bd.t);
      if (b.prog >= 1) {
        b.done = true;
        if (b.team == 1 && G.god) b.hp = b.max;
        onDone(b);
        tell(
          b.team,
          ['feed', BL[b.type].icon, BL[b.type].name],
          !BL[b.type].wall && ['aud', 'complete', G.era[b.team]],
          BL[b.type].lm && ['banner', BL[b.type].icon, BL[b.type].name],
        );
        for (const w of G.ents)
          if (w.kind == 'u' && w.st == 'build' && w.bld === b) {
            w.st = 'idle';
            afterBuild(w, b);
          }
      }
    } else {
      if (!u.path) {
        u.path = astar(u.x, u.y, ringGoals(b.tx, b.ty, b.s));
        if (!u.path || (u.path.partial && !u.path.length)) {
          u.st = 'idle';
          return;
        }
      }
      if (follow(u, dt) && distRect(u, b) > 0.95) u.path = null;
    }
  }
}
function fire(u, t, dm) {
  if (bus.shot) bus.shot(u, t);
  const d = U[u.type] || BL[u.type],
    era = G.era[u.team] || 1,
    ux = ecx(u),
    uy = ecy(u);
  if (!G.demo && (u.team == 1 || t.team == 1 || G.vis[idx(Math.round(ux), Math.round(uy))]))
    AUD.hit(era, !!d.ranged || u.kind == 'b', t.kind == 'b', u.type == 'cannon' || u.type == 'tank' ? 'shell' : '');
  if (u.kind == 'u' && !d.ranged) {
    hit(t, dm, u);
    return;
  }
  let k = 'arrow';
  const bd = u.kind == 'b' ? BL[u.type] : null;
  if (bd && bd.aa) k = 'missile';
  else if (bd && bd.splash) k = era >= 6 ? 'plasma' : 'ball';
  else if (u.type == 'cannon') k = era >= 6 ? 'plasma' : 'ball';
  else if (u.type == 'tank') k = era >= 6 ? 'plasma' : 'shell';
  else if (u.type == 'truck' || u.type == 'heli') {
    if (era >= 6) {
      hit(t, dm, u);
      G.fx.push({ k: 'beam', x0: ux, y0: uy, x1: ecx(t), y1: ecy(t), l: 0.2, z0: u.type == 'heli' ? 40 : 18 });
      return;
    }
    k = 'bullet';
  } else if (u.type == 'archer' || (u.kind == 'b' && era >= 4)) {
    if (era >= 6) {
      hit(t, dm, u);
      G.fx.push({ k: 'beam', x0: ux, y0: uy, x1: ecx(t), y1: ecy(t), l: 0.25 });
      return;
    }
    if (era >= 4) k = 'bullet';
  }
  G.proj.push({
    x: ux,
    y: uy,
    t,
    dmg: dm,
    src: u,
    sp: k == 'bullet' ? 18 : k == 'missile' ? 13 : k == 'shell' ? 14 : k == 'ball' || k == 'plasma' ? 7 : 10,
    team: u.team,
    z0: u.kind == 'b' ? (u.type == 'sigiriya' ? 4 : 2.2) : isAir(u) ? 2.6 : 0.6,
    k,
  });
}
function afterBuild(u, b) {
  if (!b || (u.wq && u.wq.length)) return;
  if (b.done && (b.type == 'paddy' || BL[b.type].prod)) {
    if (gatherB(u, b)) return;
  }
  if (b.type == 'store' || b.type == 'palace') {
    for (const r of ['wood', 'stone', 'gem', 'food']) {
      const i = nearestRes(r, ecx(b), ecy(b), 4);
      if (i >= 0) {
        gatherTile(u, i);
        return;
      }
    }
  }
  const nb = G.ents.find((e) => e.kind == 'b' && e.team == u.team && !e.done && Math.hypot(ecx(e) - u.x, ecy(e) - u.y) < 9);
  if (nb) buildOrder(u, nb);
}
function updGather(u, dt) {
  const j = u.job;
  if (!j) {
    u.st = 'idle';
    return;
  }
  if (j.k == 'tile') {
    const t = G.tiles[j.i];
    if (u.ph != 'ret' && (t.amt <= 0 || RESOF[t.t] != u.ctype)) {
      if (u.carry > 0) {
        u.ph = 'ret';
        u.path = null;
      } else {
        const ni = nearestRes(u.ctype, t.x, t.y, 9);
        if (ni >= 0) {
          j.i = ni;
          u.path = null;
        } else {
          u.st = 'idle';
          return;
        }
      }
    }
  } else if (!j.b || !alive(j.b) || !j.b.done) {
    if (u.carry > 0 && j.k == 'paddy') u.ph = 'ret';
    else {
      u.st = 'idle';
      return;
    }
  }
  if (u.ph == 'go') {
    if (j.k == 'tile') {
      const near = Math.max(Math.abs(Math.round(u.x) - (j.i % G.n)), Math.abs(Math.round(u.y) - Math.floor(j.i / G.n))) <= 1;
      if (near && (!u.path || !u.path.length)) {
        u.ph = 'work';
        u.path = null;
        return;
      }
      if (!u.path) {
        u.path = astar(u.x, u.y, adjGoals(j.i));
        if (!u.path || u.path.partial) {
          (G.bad || (G.bad = new Set())).add(j.i);
          const ni = nearestRes(u.ctype, j.i % G.n, Math.floor(j.i / G.n), 9);
          u.path = null;
          if (ni >= 0) j.i = ni;
          else u.st = 'idle';
          return;
        }
      }
      follow(u, dt);
      if ((!u.path || !u.path.length) && !near) u.path = null;
    } else {
      const b = j.b,
        inside = Math.abs(u.x - ecx(b)) <= b.s / 2 && Math.abs(u.y - ecy(b)) <= b.s / 2,
        arrived = j.k == 'paddy' || BL[b.type].flat ? inside : distRect(u, b) <= 0.95;
      if (arrived && (!u.path || !u.path.length)) {
        u.ph = 'work';
        u.path = null;
        if (j.k == 'paddy' && u.ctype != 'food') {
          u.carry = 0;
          u.ctype = 'food';
        }
        return;
      }
      if (!u.path) {
        const goals = [];
        for (let y = b.ty; y < b.ty + b.s; y++) for (let x = b.tx; x < b.tx + b.s; x++) goals.push(idx(x, y));
        u.path = astar(u.x, u.y, goals);
        if (!u.path) {
          u.st = 'idle';
          return;
        }
      }
      if (follow(u, dt) && !arrived) u.path = null;
    }
  } else if (u.ph == 'work') {
    u.anim += dt * 8;
    if (j.k == 'prod') {
      const pd = BL[j.b.type].prod,
        rk = pd.res || 'gem',
        a =
          pd.rate *
          dt *
          lvM(j.b) *
          (rk == 'food' && buff(u.team, 'kohomba') ? 1.5 : 1) *
          (1 + 0.04 * schoolF(u.team)) *
          aiM(u.team) *
          (G.tech[u.team].baskets ? 1.15 : 1) *
          (u.sick > 0 ? 0.5 : 1) *
          (buff(u.team, 'perahera') ? 1.25 : 1) *
          (blessed(u.team) ? 1.2 : 1);
      G.res[u.team][rk] += a;
      G.stats[u.team].gath[rk] += a;
      return;
    }
    const k = j.k == 'paddy' ? 'paddy' : u.ctype;
    let rate = gRate(u, k) * dt;
    if (j.k == 'paddy') rate *= paddyMul(j.b);
    if (j.k == 'tile') {
      const t = G.tiles[j.i];
      const fx = t.x - t.y - (u.x - u.y);
      if (Math.abs(fx) > 0.05) u.face = fx > 0 ? 1 : -1;
      const a = Math.min(rate, t.amt);
      const q0 = Math.ceil(t.amt / 25);
      t.amt -= a;
      u.carry += a;
      if (t.amt <= 0) setTile(j.i, t.t == 'j' || t.t == 'p' ? 'x' : t.t == 'm' ? 'd' : 'g', 0);
      else if (Math.ceil(t.amt / 25) != q0) G.tlog.push(j.i);
    } else u.carry += rate;
    if (u.carry >= 10) {
      u.carry = 10;
      u.ph = 'ret';
      u.path = null;
    }
  } else if (u.ph == 'ret') {
    const dr = nearestDrop(u.team, u.x, u.y);
    if (!dr) {
      u.st = 'idle';
      return;
    }
    if (distRect(u, dr) <= 0.95) {
      const cv = u.carry * (1 + 0.1 * ((dr.lv || 1) - 1));
      G.res[u.team][u.ctype] += cv;
      G.stats[u.team].gath[u.ctype] += cv;
      u.carry = 0;
      u.ph = 'go';
      u.path = null;
      return;
    }
    if (!u.path || !u.path.length) {
      u.path = astar(u.x, u.y, ringGoals(dr.tx, dr.ty, dr.s));
      if (!u.path) {
        u.st = 'idle';
        return;
      }
    }
    follow(u, dt);
  }
}
const sideVis = (s) => G.sv[s] || (G.sv[s] = { vis: new Uint8Array(G.N), exp: new Uint8Array(G.N) });
const clampI = (v) => Math.max(0, Math.min(G.n - 1, Math.round(v)));
const visT = (t, e) => {
  if (ally(t, e.team)) return true;
  const V = sideVis(G.side[t]);
  return e.kind == 'b' ? !!V.exp[idx(e.tx, e.ty)] : !!V.vis[idx(clampI(e.x), clampI(e.y))];
};
const sprung = (b) => G.t - (b.trT ?? -99) < 6;
const visE = (e) =>
  ally(1, e.team) ||
  (e.kind == 'b' && BL[e.type].trap && !sprung(e) ? false : e.kind == 'b'
    ? !!G.exp[idx(e.tx, e.ty)]
    : !!G.vis[idx(Math.max(0, Math.min(G.n - 1, Math.round(e.x))), Math.max(0, Math.min(G.n - 1, Math.round(e.y))))]);
/* soldiers standing nearby come to help a friend, a villager or a building that is attacked */
function callHelp(t, src) {
  if ((t.callT || 0) > G.t) return;
  t.callT = G.t + 1.2;
  const x = ecx(t),
    y = ecy(t),
    sx = ecx(src),
    sy = ecy(src);
  let n = 0;
  for (const u of G.ents) {
    if (u.team != t.team || u.kind != 'u' || u.gar || u === t) continue;
    const d = U[u.type];
    if (!d.mil || d.passive || u.stance == 'hold' || d.naval) continue;
    if (!(u.st == 'idle' || (u.st == 'move' && u.am) || (u.st == 'attack' && u.tgt && u.tgt.kind == 'b' && !d.siege))) continue;
    if (Math.abs(u.x - x) > 9 || Math.abs(u.y - y) > 9 || Math.hypot(u.x - x, u.y - y) > 9) continue;
    if (u.stance == 'def' && u.post && Math.hypot(sx - u.post[0], sy - u.post[1]) > 8) continue;
    if (!canHit(u, src)) continue;
    const am = u.am;
    attack(u, src);
    u.am = am;
    if (++n >= 14) break;
  }
}
function findEnemy(u, r) {
  let best = null,
    bd = 1e9;
  const sg = u.kind == 'u' && U[u.type] && U[u.type].siege;
  for (const e of G.ents) {
    if (e.hp <= 0 || e.gar || !foe(u.team, e.team)) continue;
    if (e.kind == 'b' && BL[e.type].trap && !sprung(e)) continue;
    const ddx = ecx(e) - u.x,
      ddy = ecy(e) - u.y;
    if (ddx > r + 3 || ddx < -r - 3 || ddy > r + 3 || ddy < -r - 3) continue;
    if (G.hum[u.team] && !visT(u.team, e)) continue;
    if (!canHit(u, e)) continue;
    const d = dist(u, e);
    if (d > r) continue;
    const s =
      d +
      (e.kind == 'b' ? (sg ? -2 : 3) : sg ? 1.5 : 0) +
      (e.type == 'worker' ? 1 : 0) -
      (u.kind == 'u' ? Math.min(2.5, (bonus(u, e) - 1) * 1.6) : 0) -
      (e.tgt && e.tgt === u ? 1 : 0) -
      (e.kind == 'u' ? (1 - e.hp / e.max) * 1.2 : 0) +
      (e.kind == 'b' && BL[e.type].wall ? 2 : 0);
    if (s < bd) {
      bd = s;
      best = e;
    }
  }
  return best;
}
function hit(t, dm, src) {
  if (t.hp <= 0 || G.client) return;
  if (G.god && t.team == 1) return;
  if (buff(t.team, 'gara')) dm *= 0.7;
  if (t.kind == 'b' && buff(t.team, 'lime') && (BL[t.type].wall || BL[t.type].atk)) dm *= 0.5;
  if (G.shields && G.shields.length) {
    const x = ecx(t),
      y = ecy(t);
    for (const s of G.shields)
      if (s.team == t.team && Math.hypot(ecx(s) - x, ecy(s) - y) <= BL[s.type].shield + ((s.lv || 1) - 1)) {
        dm *= 0.6;
        s.glowT = G.t;
        break;
      }
  }
  if (t.kind == 'b') dm /= 1 + 0.15 * ((t.lv || 1) - 1);
  if (isP(t.team) && nearBo(t.team, ecx(t), ecy(t))) dm *= 0.85;
  t.hp -= dm;
  t.hurtT = G.t;
  if (!G.demo && dm >= 2 && (t.team == 1 || visE(t))) {
    const [ix, iy] = iso(ecx(t), ecy(t));
    G.fx.push({
      k: 'num',
      x: ix + (Math.random() - 0.5) * 12,
      y: iy - (t.kind == 'b' ? 44 : 30),
      vx: 0,
      vy: -22,
      l: 0.8,
      txt: Math.round(dm),
      c: t.team == 1 ? '#ff8a7a' : '#ffe08a',
    });
  }
  if (
    t.kind == 'u' &&
    (t.st == 'idle' ||
      (t.st == 'move' && t.am) ||
      (t.st == 'attack' && t.tgt && t.tgt.kind == 'b' && !U[t.type].siege && src && src.kind == 'u' && dist(t, src) < U[t.type].rng + 2.5)) &&
    t.type != 'worker' &&
    !U[t.type].passive &&
    src &&
    src.hp > 0 &&
    canHit(t, src)
  ) {
    const am = t.am;
    attack(t, src);
    t.am = am;
  }
  if (src && src.hp > 0 && foe(src.team, t.team) && isP(t.team)) callHelp(t, src);
  if (G.hum[t.team] && src && !G.demo && G.t - G.hitT[t.team] > 12) {
    G.hitT[t.team] = G.t;
    tell(
      t.team,
      ['alert', ecx(t), ecy(t)],
      ['banner', 'sword', 'Under attack!', 1],
      ['feed', 'sword', 'Under attack', 'bad'],
      ['aud', 'alert'],
      ['aud', 'war'],
    );
  }
  if (t.hp <= 0) kill(t, src);
}
function kill(t, src) {
  if (t.dead) return;
  t.hp = 0;
  t.dead = 1;
  if (t.kind == 'b' && BL[t.type].gar) for (const u of G.ents.filter((e) => e.gar === t || e.garB === t)) ungar(u);
  if (
    t.kind == 'u' &&
    !G.demo &&
    (t.team == 1 ||
      G.vis[idx(Math.max(0, Math.min(G.n - 1, Math.round(t.x))), Math.max(0, Math.min(G.n - 1, Math.round(t.y))))]) &&
    U[t.type] &&
    (U[t.type].veh || U[t.type].air)
  )
    AUD.boom();
  const i = G.ents.indexOf(t);
  if (i >= 0) G.ents.splice(i, 1);
  if (bus.died) bus.died(t);
  if (t.type == 'demon') {
    const [ix, iy] = iso(t.x, t.y);
    for (let k = 0; k < 20; k++)
      G.fx.push({
        k: 'smoke',
        x: ix + (Math.random() - 0.5) * 20,
        y: iy - 20 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 30,
        vy: -20,
        l: 1.5,
        r: 6,
      });
    if (src && isP(src.team)) {
      G.res[src.team].gem += 120;
      tell(src.team, ['banner', 'mask', 'Mahasona defeated! +120 gems'], ['feed', 'gem', '+120 gems']);
    }
  }
  if (t.kind == 'b') {
    for (let y = t.ty; y < t.ty + t.s; y++) for (let x = t.tx; x < t.tx + t.s; x++) G.occ[idx(x, y)] = null;
    const [ix, iy] = iso(ecx(t), ecy(t));
    for (let k = 0; k < 22; k++)
      G.fx.push({
        k: 'dust',
        x: ix + (Math.random() - 0.5) * 40 * t.s,
        y: iy + (Math.random() - 0.5) * 20 * t.s,
        vx: (Math.random() - 0.5) * 20,
        vy: -10 - Math.random() * 20,
        l: 1.2,
        r: 5 + Math.random() * 6,
      });
    for (const q of t.queue) pay(t.team, qCost(q), -1);
    if (t.team == 1 || G.vis[idx(t.tx, t.ty)]) snd(90, 0.35, 'sawtooth', 0.05);
    if (G.spire && G.spire.b === t) {
      G.spire = null;
      tellAll((h) => [['feed', 'spire', 'Sky Spire destroyed', ally(h, t.team) ? 'bad' : '']]);
    }
  } else {
    const [ix, iy] = iso(t.x, t.y);
    G.fx.push({ k: 'die', x: ix, y: iy, l: 1, c: tcol(t.team) });
  }
  if (src && foe(src.team, t.team)) {
    G.stats[src.team].kills++;
    if (src.kind == 'u' && U[src.type].mil && src.hp > 0 && t.type != 'wall') praise(src, t);
  }
  if (t.type == 'hero') tell(t.team, ['banner', 'king', uname('hero', t.team) + ' has fallen. Call a new hero at the palace', 1], ['feed', 'king', 'Your hero has fallen', 'bad']);
  if (t.kind == 'u') G.stats[t.team].lost++;
  G.sel = G.sel.filter((e) => e !== t);
}
/* a soldier who has beaten enough enemies earns a rank */
function praise(u, t) {
  u.kills = (u.kills || 0) + (t.type == 'demon' || t.type == 'hero' ? 4 : 1);
  const r = RANKS.filter((n) => u.kills >= n).length;
  if (r <= (u.rank || 0)) return;
  for (let k = u.rank || 0; k < r; k++) {
    u.max *= 1.1;
    u.hp = Math.min(u.max, u.hp * 1.1 + u.max * 0.25);
  }
  u.rank = r;
  if (u.team == 1 && !G.demo) {
    const [ix, iy] = iso(u.x, u.y);
    for (let k = 0; k < 10; k++)
      G.fx.push({ k: 'ember', x: ix + (Math.random() - 0.5) * 20, y: iy - 10 - Math.random() * 20, vx: (Math.random() - 0.5) * 20, vy: -34, l: 0.9, r: 1.6 });
  }
  tell(u.team, ['feed', 'star', uname(u.type, u.team) + ['', ' is now a veteran', ' is now a champion', ' is now a legend'][r]], ['snd', 760]);
}
function updBuilding(b, dt) {
  if (!b.done) return;
  const d = BL[b.type],
    L = lvM(b);
  if (d.heal) {
    b.ht = (b.ht || 0) - dt;
    if (b.ht <= 0) {
      b.ht = 0.5;
      b.healing = 0;
      const cx = ecx(b),
        cy = ecy(b),
        R = d.hrng + 0.5 + (L - 1) * 2;
      for (const u of G.ents)
        if (
          u.kind == 'u' &&
          u.team == b.team &&
          (u.hp < u.max || (d.cure && u.sick > 0)) &&
          Math.hypot(u.x - cx, u.y - cy) <= R
        ) {
          u.hp = Math.min(u.max, u.hp + d.heal * 0.5 * L);
          if (d.cure) u.sick = 0;
          b.healing = 1;
          if (Math.random() < 0.5 && (b.team == 1 || G.vis[idx(Math.round(u.x), Math.round(u.y))])) {
            const [ix, iy] = iso(u.x, u.y);
            G.fx.push({ k: 'plus', x: ix + (Math.random() - 0.5) * 10, y: iy - 20, vx: 0, vy: -16, l: 1 });
          }
        }
    }
  }
  if (d.rep) {
    b.rt = (b.rt || 0) - dt;
    if (b.rt <= 0) {
      b.rt = 1;
      b.repT = null;
      let best = null,
        bd = 1e9;
      const R = d.rrng + (L - 1) * 2;
      for (const o of G.ents)
        if (o.kind == 'b' && o.team == b.team && o.done && o !== b && o.hp < o.max) {
          const dd = Math.hypot(ecx(o) - ecx(b), ecy(o) - ecy(b)) - o.s / 2;
          if (dd <= R && o.hp / o.max < bd) {
            bd = o.hp / o.max;
            best = o;
          }
        }
      if (best) {
        best.hp = Math.min(best.max, best.hp + d.rep * L * aiM(b.team));
        b.repT = best;
        sparkAt(best);
      }
    }
  }
  if (d.trap) {
    b.cd = (b.cd || 0) - dt;
    if (b.cd <= 0) {
      b.cd = 0.25;
      const cx = ecx(b),
        cy = ecy(b);
      let n = 0;
      for (const e of G.ents.slice())
        if (
          e.kind == 'u' &&
          e.hp > 0 &&
          !e.gar &&
          foe(b.team, e.team) &&
          !isAir(e) &&
          !U[e.type].naval &&
          Math.abs(e.x - cx) < 0.85 &&
          Math.abs(e.y - cy) < 0.85
        ) {
          e.slowT = G.t + 3.5;
          hit(e, d.trap * eraMul(b.team) * L * (e.type == 'demon' ? 0.5 : U[e.type].veh ? 0.7 : 1), b);
          n++;
        }
      if (n) {
        b.cd = 7;
        b.trT = G.t;
        if (!G.demo && (b.team == 1 || G.vis[idx(b.tx, b.ty)])) {
          const [ix, iy] = iso(cx, cy);
          for (let k = 0; k < 10; k++)
            G.fx.push({ k: 'dust', x: ix + (Math.random() - 0.5) * 18, y: iy + (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 26, vy: -8 - Math.random() * 16, l: 0.8, r: 3 + Math.random() * 3 });
          AUD.hit(G.era[b.team] || 1, false, false, G.era[b.team] >= 5 ? 'shell' : '');
          if (G.era[b.team] >= 5) AUD.boom();
        }
        if (G.hum[b.team]) tell(b.team, ['feed', 'axe', bname('pit', b.team) + ' caught an enemy']);
      }
    }
  }
  if (d.atk) {
    b.cd -= dt;
    if (b.cd <= 0) {
      const gn = d.gar ? garCount(b) : 0,
        sl = G.tech[b.team].slits && !d.lm && !d.aa,
        e = findEnemy({ x: ecx(b), y: ecy(b), team: b.team, kind: 'b', type: b.type }, d.rng + (b.s - 1) / 2 + (L - 1) * 0.5 + (sl ? 1 : 0));
      if (e) {
        b.aimT = e;
        b.cd = d.cd / (1 + 0.35 * gn);
        fire(
          b,
          e,
          d.atk * eraMul(b.team) * L * (1 + 0.15 * gn) * (e.kind == 'b' ? 0.35 : 1) * (sl ? 1.3 : 1) * (buff(b.team, 'fire') ? 2 : 1),
        );
      } else b.cd = 0.4;
    }
  }
  if (b.queue.length) {
    const q = b.queue[0],
      T = qT(q);
    if (q.u && popOf(b.team) + U[q.u].pop > capOf(b.team)) {
      if (G.hum[b.team] && !(G.t - b.popWarn < 8)) {
        b.popWarn = G.t;
        tell(b.team, ['banner', 'house', capOf(b.team) >= G.popMax ? 'Population limit reached' : 'Build more homes', 1]);
      }
      return;
    }
    let sp =
      dt *
      aiM(b.team) *
      L *
      (q.u && hasLM(b.team, 'kpalace') ? 1.3 : 1) *
      (q.u == 'worker' && buff(b.team, 'rata') ? 2 : 1) *
      (q.u && buff(b.team, 'perahera') ? 1.25 : 1) *
      (q.tech || q.era ? 1 + 0.12 * schoolF(b.team) : 1) *
      (b.team == 1 && G.god ? 25 : 1);
    b.qt += sp;
    if (b.qt >= T) {
      b.qt = 0;
      b.queue.shift();
      if (q.up) {
        b.lv = q.up;
        const m = (1 + 0.25 * (q.up - 1)) / (1 + 0.25 * (q.up - 2));
        b.max *= m;
        b.hp = Math.min(b.max, b.hp * m + b.max * 0.15);
        tell(
          b.team,
          ['feed', 'up', bname(b.type, b.team) + ' · Level ' + q.up],
          ['aud', 'complete', G.era[b.team]],
          ['aud', 'bera', 'geta'],
        );
      } else if (q.rit) {
        ritualDone(b, ritK(q));
      } else if (q.era) {
        eraUp(b.team, q.era);
      } else if (q.tech) {
        G.tech[b.team][q.tech] = 1;
        if (q.tech == 'armor')
          for (const u of G.ents)
            if (u.kind == 'u' && u.team == b.team && U[u.type].mil) {
              u.max *= 1.25;
              u.hp *= 1.25;
            }
        if (q.tech == 'ramparts')
          for (const o of G.ents)
            if (o.kind == 'b' && o.team == b.team && BL[o.type].wall) {
              o.max *= 1.6;
              o.hp *= 1.6;
            }
        if (q.tech == 'masonry')
          for (const o of G.ents)
            if (o.kind == 'b' && o.team == b.team) {
              o.max *= 1.3;
              o.hp *= 1.3;
            }
        tell(b.team, ['feed', 'up', TECH[q.tech].name], ['snd', 880]);
      } else {
        const u = U[q.u].naval ? spawnBoat(b) : spawnNear(b.team, q.u, b);
        if (U[q.u].air) {
          u.x = ecx(b);
          u.y = ecy(b);
        }
        G.stats[b.team].trained++;
        tell(b.team, ['snd', 700, 0.06, 'triangle', 0.04], ['feed', U[q.u].icon, uname(q.u, b.team)]);
        if (q.u == 'hero') tell(b.team, ['banner', 'king', uname('hero', b.team) + ' answers your call'], ['aud', 'conch']);
        if (b.rally) {
          const r = b.rally;
          if (r.e && r.e.kind == 'b' && u.type == 'worker' && r.e.team == u.team) {
            if (!r.e.done) buildOrder(u, r.e);
            else gatherB(u, r.e);
          } else if (r.i != null && u.type == 'worker' && RESOF[G.tiles[r.i].t]) gatherTile(u, r.i);
          else order(u, { st: 'move', dest: [r.x, r.y] });
        }
      }
    }
  }
}
function sparkAt(o) {
  if (G.demo && Math.random() < 0.5) return;
  if (o.team != 1 && !G.vis[idx(o.tx, o.ty)]) return;
  const [ix, iy] = iso(ecx(o), ecy(o));
  for (let k = 0; k < 3; k++)
    G.fx.push({
      k: 'spark',
      x: ix + (Math.random() - 0.5) * o.s * 30,
      y: iy - 10 - Math.random() * o.s * 20,
      vx: (Math.random() - 0.5) * 40,
      vy: -30 - Math.random() * 30,
      l: 0.5,
    });
}
/* ---------- villagers flee from danger ---------- */
function threatNear(u, mul = 1) {
  let best = null,
    bd = 1e9;
  for (const e of G.ents) {
    if (e.kind != 'u' || e.gar || !foe(u.team, e.team)) continue;
    const ed = U[e.type];
    const R = (e.type == 'demon' ? 7 : ed.mil ? 4.2 : 0) * mul;
    if (!R) continue;
    const dx = e.x - u.x,
      dy = e.y - u.y;
    if (Math.abs(dx) > R || Math.abs(dy) > R) continue;
    const d = Math.hypot(dx, dy);
    if (d < R && d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}
function fleeTick(u, dt) {
  u.fl = (u.fl || 0) - dt;
  if (u.fl > 0) return;
  u.fl = 0.5;
  if (u.fleeing || u.fleeG) {
    if (threatNear(u, 1.9)) {
      u.calm = 0;
      return;
    }
    u.calm = (u.calm || 0) + 0.5;
    if (u.calm < 4) return;
    const p = u.prev,
      fg = u.fleeG;
    if (fg && (u.gar || u.garB)) ungar(u);
    u.fleeing = 0;
    u.fleeG = 0;
    u.prev = null;
    u.calm = 0;
    if (p) {
      if (p.st == 'gather' && p.job && (p.job.k == 'tile' || (p.job.b && alive(p.job.b)))) {
        order(u, { st: 'gather', job: p.job });
        u.ctype = p.ctype;
        if (u.carry > 0) u.ph = 'ret';
      } else if (p.st == 'build' && p.bld && alive(p.bld)) buildOrder(u, p.bld);
    }
    return;
  }
  if (u.st == 'attack' || u.st == 'gar' || u.st == 'gargo') return;
  const t = threatNear(u);
  if (!t) return;
  const prev = { st: u.st, job: u.job, bld: u.bld, ctype: u.ctype };
  let sh = null,
    sd = 1e9;
  for (const b of G.ents)
    if (b.kind == 'b' && b.team == u.team && b.done && BL[b.type].gar) {
      const free = garCap(b) - garCount(b) - G.ents.filter((e) => e.garB === b && e.st == 'gargo').length;
      if (free <= 0) continue;
      const d = Math.hypot(ecx(b) - u.x, ecy(b) - u.y);
      if (d < sd && d < 13 && Math.hypot(ecx(b) - t.x, ecy(b) - t.y) > 2.5) {
        sd = d;
        sh = b;
      }
    }
  if (sh) {
    garrison(u, sh);
    u.fleeG = 1;
  } else {
    const dx = u.x - t.x,
      dy = u.y - t.y,
      d = Math.hypot(dx, dy) || 1,
      s = freeNear(
        Math.max(0, Math.min(G.n - 1, Math.round(u.x + (dx / d) * 7))),
        Math.max(0, Math.min(G.n - 1, Math.round(u.y + (dy / d) * 7))),
      );
    if (!s) return;
    order(u, { st: 'move', dest: s });
    u.fleeing = 1;
  }
  u.prev = prev;
  if (u.team == 1 && Math.random() < 0.5) say(u, t.type == 'demon' ? 'demon' : 'flee');
}
/* ---------- aircraft ---------- */
function updAir(u, dt) {
  const d = U[u.type];
  u.anim += dt * 20;
  if (u.st == 'idle') {
    u.scan -= dt;
    if (u.scan <= 0) {
      u.scan = 0.5;
      const e = findEnemy(u, u.stance == 'hold' ? d.rng + 0.5 : d.sight);
      if (e) attack(u, e);
    }
    return;
  }
  if (u.st == 'move') {
    if (u.am) {
      u.scan -= dt;
      if (u.scan <= 0) {
        u.scan = 0.4;
        const e = findEnemy(u, d.sight);
        if (e) {
          const am = u.am;
          attack(u, e);
          u.am = am;
          return;
        }
      }
    }
    const t = u.dest;
    if (!t) {
      u.st = 'idle';
      return;
    }
    if (steer(u, t[0], t[1], dt)) {
      u.st = 'idle';
      u.am = null;
    }
    return;
  }
  if (u.st == 'attack') {
    const t = u.tgt;
    if (!t || t.hp <= 0 || !alive(t)) {
      const am = u.am;
      u.st = 'idle';
      u.tgt = null;
      if (am) {
        order(u, { st: 'move', dest: am });
        u.am = am;
      } else u.scan = 0;
      return;
    }
    const dd = dist(u, t);
    if (dd <= d.rng + 0.3) {
      const fx = ecx(t) - ecy(t) - (u.x - u.y);
      if (Math.abs(fx) > 0.05) u.face = fx > 0 ? 1 : -1;
      if (u.cd <= 0) {
        u.cd = d.cd;
        fire(u, t, d.atk * atkMul(u.team, u) * bonus(u, t));
      }
    } else {
      if (u.stance == 'hold') {
        u.st = 'idle';
        u.tgt = null;
        return;
      }
      const a = Math.atan2(ecy(t) - u.y, ecx(t) - u.x);
      steer(u, ecx(t) - Math.cos(a) * d.rng * 0.8, ecy(t) - Math.sin(a) * d.rng * 0.8, dt);
    }
  } else u.st = 'idle';
}
function eraUp(team, e) {
  const f = (1 + 0.12 * (e - 1)) / (1 + 0.12 * (e - 2));
  G.era[team] = e;
  for (const u of G.ents)
    if (u.kind == 'u' && u.team == team && U[u.type].mil) {
      u.max *= f;
      u.hp *= f;
    }
  tellAll((h) =>
    h == team
      ? [
          ['banner', 'crown', 'Era ' + ROMAN[e] + ' · ' + ERAS[e].name],
          ['feed', 'crown', ERAS[e].name + ' · ' + ERAS[e].yr],
          ['aud', 'eraUp', e],
          ['sel'],
        ]
      : G.mode == 'skirmish'
        ? [['feed', 'crown', pName(team) + ' enters ' + ERAS[e].name, ally(h, team) ? '' : 'bad']]
        : [],
  );
}
const pName = (t) => {
  const p = G.pl.find((p) => p.team == t);
  return p ? p.name : 'Rival';
};
function updProj(p, dt) {
  const t = p.t;
  if (!t || t.hp <= 0 || !alive(t)) return false;
  const tx = ecx(t),
    ty = ecy(t),
    dx = tx - p.x,
    dy = ty - p.y,
    d = Math.hypot(dx, dy),
    s = p.sp * dt;
  p.d0 = p.d0 || d;
  if (d <= s + 0.3) {
    const src = p.src && p.src.hp > 0 ? p.src : null;
    hit(t, p.dmg, src);
    if (p.k == 'ball' || p.k == 'plasma') {
      const [ix, iy] = iso(tx, ty);
      G.fx.push({ k: 'boom', x: ix, y: iy, l: 0.6, pl: p.k == 'plasma' });
      for (let k = 0; k < 8; k++)
        G.fx.push({
          k: 'dust',
          x: ix + (Math.random() - 0.5) * 20,
          y: iy + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 30,
          vy: -10 - Math.random() * 20,
          l: 0.9,
          r: 4 + Math.random() * 4,
        });
      for (const o of G.ents.slice())
        if (o !== t && o.kind == 'u' && foe(p.team, o.team) && Math.hypot(o.x - tx, o.y - ty) < 1.1) hit(o, p.dmg * 0.3, src);
      if (G.vis[idx(Math.round(tx), Math.round(ty))] && !G.demo) AUD.boom();
    }
    return false;
  }
  p.x += (dx / d) * s;
  p.y += (dy / d) * s;
  return true;
}
function separate() {
  const us = G.ents.filter((e) => e.kind == 'u' && !e.gar && !U[e.type].naval && !U[e.type].air);
  const grid = new Map();
  for (const u of us) {
    const k = Math.floor(u.x) * 1000 + Math.floor(u.y);
    let L = grid.get(k);
    if (!L) grid.set(k, (L = []));
    L.push(u);
  }
  for (const u of us) {
    const gx = Math.floor(u.x),
      gy = Math.floor(u.y);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const L = grid.get((gx + dx) * 1000 + gy + dy);
        if (!L) continue;
        for (const o of L) {
          if (o.id <= u.id) continue;
          let ex = u.x - o.x,
            ey = u.y - o.y,
            d = Math.hypot(ex, ey);
          const rr = u.type == 'elephant' || o.type == 'elephant' ? 0.55 : 0.34;
          if (d < rr) {
            if (u.st == 'move' && o.st == 'move') continue;
            if (d < 1e-4) {
              ex = Math.random() - 0.5;
              ey = Math.random() - 0.5;
              d = 0.01;
            }
            const push = (rr - d) * 0.35,
              mu = u.st == 'move' ? 0.3 : 1,
              mo = o.st == 'move' ? 0.3 : 1;
            const nux = u.x + (ex / d) * push * mu,
              nuy = u.y + (ey / d) * push * mu,
              nox = o.x - (ex / d) * push * mo,
              noy = o.y - (ey / d) * push * mo;
            const ax = Math.round(nux),
              ay = Math.round(nuy),
              bx = Math.round(nox),
              by = Math.round(noy);
            if (inb(ax, ay) && tileWalk(idx(ax, ay), u.team)) {
              u.x = nux;
              u.y = nuy;
            }
            if (inb(bx, by) && tileWalk(idx(bx, by), o.team)) {
              o.x = nox;
              o.y = noy;
            }
          }
        }
      }
  }
}

/* Iron caltrops: enemies near the buildings of a team that scattered them walk slowly and bleed */
function thornTick() {
  for (const t in G.buff) {
    if (!buff(+t, 'thorn')) continue;
    const bs = G.ents.filter((e) => e.kind == 'b' && e.team == +t),
      dm = 2.5 * eraMul(+t);
    for (const u of G.ents.slice())
      if (u.kind == 'u' && u.hp > 0 && !u.gar && foe(+t, u.team) && !isAir(u) && !U[u.type].naval)
        for (const b of bs)
          if (distRect(u, b) < 3.5) {
            u.slowT = G.t + 0.8;
            hit(u, dm, null);
            break;
          }
  }
}
function tick(dt) {
  G.t += dt;
  if (G.god) {
    for (const k of RES) if (G.res[1][k] < 50000) G.res[1][k] = 50000;
  }
  for (const e of G.ents.slice())
    if (e.hp > 0) {
      if (e.kind == 'u') updUnit(e, dt);
      else updBuilding(e, dt);
    }
  G.proj = G.proj.filter((p) => updProj(p, dt));
  G.shields = G.ents.filter((e) => e.kind == 'b' && e.done && BL[e.type].shield);
  G.thT = (G.thT || 0) - dt;
  if (G.thT <= 0) {
    G.thT = 0.5;
    thornTick();
  }
  separate();
  updCritters(dt);
  for (const A of G.ais) if (A) aiTick(A, dt);
  worldTick(dt);
  if (G.mode == 'survival' || (G.opt.ch && G.opt.ch.kind == 'fort')) waveTick(dt);
  if (G.mode == 'story') storyTick(dt);
  if (G.rain > 0) {
    G.rain -= dt;
    if (G.rain <= 0) G.rainT = 150 + Math.random() * 120;
  } else {
    G.rainT -= dt;
    if (G.rainT <= 0) {
      G.rain = 45;
      tellAll(() => [
        ['aud', 'thunder'],
        ['banner', 'rain', 'Monsoon: paddies grow faster'],
        ['feed', 'rain', 'Monsoon'],
      ]);
    }
  }
  for (let t = 1; t <= MAXP; t++) for (const k in MKB) G.mk[t][k] += (MKB[k] - G.mk[t][k]) * dt * 0.01;
  eventsTick(dt);
  deedsTick(dt);
  if (G.spire) {
    G.spire.t -= dt;
    if (G.spire.t <= 0 && !G.over && !G.demo) endMatch(G.side[G.spire.team], 'spire');
  }
  if (!G.demo) {
    G.vt = (G.vt || 0) - dt;
    if (G.vt <= 0) {
      G.vt = 0.25;
      calcVis();
    }
  }
  G.chk = (G.chk || 0) - dt;
  if (G.chk <= 0) {
    G.chk = 0.5;
    checkEnd();
  }
}

/* ---------- defence: garrison ---------- */
const garCount = (b) => G.ents.reduce((a, e) => a + (e.gar === b ? 1 : 0), 0);
function garrison(u, b) {
  order(u, { st: 'gargo' });
  u.garB = b;
}
function ungar(u) {
  const b = u.gar || u.garB;
  u.gar = null;
  u.garB = null;
  u.st = 'idle';
  u.path = null;
  if (b) {
    const s = freeNear(b.tx + b.s, b.ty + b.s) || [b.tx + b.s, b.ty + b.s];
    u.x = s[0] + (Math.random() - 0.5) * 0.3;
    u.y = s[1] + (Math.random() - 0.5) * 0.3;
  }
}
function ringBell(team) {
  const hs = G.ents.filter((e) => e.kind == 'b' && e.team == team && e.done && BL[e.type].gar);
  if (!hs.length) return 0;
  let n = 0;
  for (const u of G.ents.filter((e) => e.kind == 'u' && e.team == team && e.type == 'worker' && !e.gar && e.st != 'gargo')) {
    let best = null,
      bd = 1e9;
    for (const b of hs) {
      const free = garCap(b) - garCount(b) - G.ents.filter((e) => e.garB === b && e.st == 'gargo').length;
      if (free <= 0) continue;
      const d = Math.hypot(ecx(b) - u.x, ecy(b) - u.y);
      if (d < bd && d < 30) {
        bd = d;
        best = b;
      }
    }
    if (best) {
      garrison(u, best);
      n++;
    }
  }
  return n;
}
function unBell(team) {
  for (const u of G.ents.filter((e) => e.team == team && (e.gar || e.st == 'gargo'))) ungar(u);
}

/* ---------- fishing ---------- */
function dockOf(b) {
  if (b.dock) return b.dock;
  let best = null;
  for (let y = b.ty - 1; y <= b.ty + b.s; y++)
    for (let x = b.tx - 1; x <= b.tx + b.s; x++)
      if (inb(x, y) && isWater(G.tiles[idx(x, y)])) {
        best = [x, y];
        break;
      }
  b.dock = best;
  return best;
}
function spawnBoat(b) {
  const d = dockOf(b) || [b.tx, b.ty];
  const u = spawnAt(b.team, 'boat', b.tx, b.ty);
  u.x = d[0];
  u.y = d[1];
  u.home = b;
  u.ph = 'go';
  return u;
}
function lineWater(x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.4);
  for (let i = 1; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n),
      y = Math.round(y0 + ((y1 - y0) * i) / n);
    if (!inb(x, y) || !isWater(G.tiles[idx(x, y)])) return false;
  }
  return true;
}
function fishSpot(u) {
  const d = dockOf(u.home);
  if (!d) return null;
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * 6.28,
      r = 3 + Math.random() * 7,
      x = Math.round(d[0] + Math.cos(a) * r),
      y = Math.round(d[1] + Math.sin(a) * r);
    if (inb(x, y) && isWater(G.tiles[idx(x, y)]) && lineWater(d[0], d[1], x, y)) return [x, y];
  }
  return null;
}
function steer(u, tx, ty, dt) {
  const dx = tx - u.x,
    dy = ty - u.y,
    d = Math.hypot(dx, dy),
    s = spdOf(u) * dt;
  u.anim += dt * 6;
  if (d <= s) {
    u.x = tx;
    u.y = ty;
    return true;
  }
  u.x += (dx / d) * s;
  u.y += (dy / d) * s;
  const fx = dx - dy;
  if (Math.abs(fx) > 0.05) u.face = fx > 0 ? 1 : -1;
  return false;
}
function updBoat(u, dt) {
  const h = u.home;
  if (!h || !alive(h)) {
    u.st = 'idle';
    return;
  }
  const d = dockOf(h);
  if (!d) return;
  if (u.ph == 'go') {
    if (!u.spot) u.spot = fishSpot(u);
    if (!u.spot) return;
    u.st = 'move';
    if (steer(u, u.spot[0], u.spot[1], dt)) {
      u.ph = 'work';
      u.st = 'gather';
    }
  } else if (u.ph == 'work') {
    u.st = 'gather';
    u.carry +=
      0.9 *
      dt *
      lvM(h) *
      (hasLM(u.team, 'lighthouse') ? 1.5 : 1) *
      (blessed(u.team) ? 1.2 : 1) *
      (buff(u.team, 'kohomba') ? 1.5 : 1);
    u.ctype = 'food';
    if (u.carry >= 12) {
      u.carry = 12;
      u.ph = 'ret';
    }
  } else if (u.ph == 'ret') {
    u.st = 'move';
    if (steer(u, d[0], d[1], dt)) {
      if (u.team == 1 && !G.demo && Math.random() < 0.3) AUD.splash();
      G.res[u.team].food += u.carry;
      G.stats[u.team].gath.food += u.carry;
      u.carry = 0;
      u.ph = 'go';
      if (Math.random() < 0.3) u.spot = null;
    }
  }
}

/* ---------- folklore: Sanni fever, Thovil, Mahasona ---------- */
function ritualDone(b, k = 'sanni') {
  const T = b.team,
    B = G.buff[T] || (G.buff[T] = {}),
    R = RITS[k];
  let n = 0,
    msg = '';
  b.dance = 0;
  if (k == 'sanni') {
    for (const u of G.ents)
      if (u.team == T && u.sick > 0) {
        u.sick = 0;
        n++;
      }
    G.bless[T] = G.t + 120;
    msg = n ? n + ' cured · blessed 2 min' : 'Blessed for 2 minutes';
  } else if (k == 'kohomba') {
    B.kohomba = G.t + 180;
    msg = 'Harvest +50% for 3 minutes';
  } else if (k == 'rata') {
    B.rata = G.t + 180;
    msg = 'Villagers train twice as fast';
  } else if (k == 'gara') {
    B.gara = G.t + 120;
    msg = 'Protected: 30% less damage';
  } else if (k == 'perahera') {
    B.perahera = G.t + 120;
    G.stats[T].fests = (G.stats[T].fests || 0) + 1;
    tellAll(() => [['fest', b.id]]);
    msg = 'work and training +25%';
  } else if (k == 'samayama') {
    B.ward = nightN() + 3;
    for (const u of G.ents.slice())
      if (u.type == 'demon') {
        const own = G.ents.some((p) => p.team == T && p.kind == 'b' && Math.hypot(ecx(p) - u.x, ecy(p) - u.y) < 16);
        if (own) {
          const [ix, iy] = iso(u.x, u.y);
          for (let q = 0; q < 18; q++)
            G.fx.push({
              k: 'smoke',
              x: ix + (Math.random() - 0.5) * 20,
              y: iy - 20,
              vx: (Math.random() - 0.5) * 30,
              vy: -24,
              l: 1.6,
              r: 6,
            });
          kill(u, b);
          n++;
        }
      }
    msg = n ? 'Mahasona banished!' : 'Demons cannot enter for 3 nights';
  }
  tell(T, ['banner', R.icon, R.name + ' · ' + msg], ['feed', R.icon, R.name], ['aud', 'ritual']);
}
function chants() {
  if (G.demo) return;
  for (const b of G.ents)
    if (b.type == 'shrine' && b.team == 1) {
      if (b.dance && !b.chant && b.queue[0]) {
        b.chant = 1;
        AUD.chantStart(ritK(b.queue[0]));
      } else if (!b.dance && b.chant) {
        b.chant = 0;
        AUD.chantStop();
      }
    }
}
function eventsTick(dt) {
  if ((G.mode != 'challenge' || G.opt.ch.kind == 'eco') && !G.noFolk) {
    G.sickT -= dt;
    if (G.sickT <= 0) {
      G.sickT = 280 + Math.random() * 160;
      const sk = {};
      for (const u of G.ents)
        if (u.kind == 'u' && u.type == 'worker' && isP(u.team) && Math.random() < 0.35) {
          u.sick = 150;
          sk[u.team] = (sk[u.team] || 0) + 1;
        }
      tellAll((t) =>
        sk[t]
          ? [
              ['banner', 'mask', 'Sanni fever! Perform a Thovil ritual', 1],
              ['feed', 'mask', sk[t] + ' villagers sick', 'bad'],
            ]
          : [],
      );
    }
  }
  for (const b of G.ents) if (b.type == 'shrine') b.dance = b.queue.length && b.queue[0].rit ? 1 : 0;
  chants();
  const nf = nightF(),
    night = Math.floor(G.t / 240);
  if (nf > 0.45 && G.demonN != night && G.mode != 'challenge' && !G.noFolk) {
    if (Math.random() < dt * 0.05) {
      G.demonN = night;
      spawnDemon();
    }
  }
  if (nf == 0)
    for (const u of G.ents.slice())
      if (u.type == 'demon') {
        const [ix, iy] = iso(u.x, u.y);
        for (let k = 0; k < 12; k++)
          G.fx.push({
            k: 'smoke',
            x: ix + (Math.random() - 0.5) * 16,
            y: iy - 20,
            vx: (Math.random() - 0.5) * 20,
            vy: -18,
            l: 1.4,
            r: 6,
          });
        const i = G.ents.indexOf(u);
        u.dead = 1;
        if (i >= 0) G.ents.splice(i, 1);
      }
}
function spawnDemon() {
  const pals = G.ents.filter((e) => e.type == 'palace' && !((G.buff[e.team] || {}).ward > nightN()));
  if (!pals.length) return;
  const c = G.tiles.filter(
    (t) =>
      t.t == 'j' &&
      pals.every((p) => Math.hypot(t.x - ecx(p), t.y - ecy(p)) > 14) &&
      pals.some((p) => Math.hypot(t.x - ecx(p), t.y - ecy(p)) < 26),
  );
  const t = c[Math.floor(Math.random() * c.length)];
  if (!t) return;
  const f = freeNear(t.x, t.y);
  if (!f) return;
  const u = spawnAt(DT, 'demon', f[0], f[1]);
  u.max = u.hp = 450 * (1 + 0.15 * (Math.max(...G.era) - 1));
  tellAll(() => [
    ['feed', 'mask', 'Mahasona walks tonight', 'bad'],
    ['aud', 'demon'],
  ]);
}
function updDemon(u, dt) {
  u.scan -= dt;
  if (u.scan > 0 && u.st == 'attack') return;
  u.scan = 1;
  const t = u.tgt;
  if (t && t.hp > 0 && alive(t)) return;
  let best = null,
    bd = 1e9;
  for (const e of G.ents)
    if (e.kind == 'u' && isP(e.team) && !e.gar && !isAir(e) && !((G.buff[e.team] || {}).ward > nightN())) {
      const d = Math.hypot(e.x - u.x, e.y - u.y) + (e.type == 'worker' ? 0 : 4);
      if (d < bd && d < 22) {
        bd = d;
        best = e;
      }
    }
  if (best) attack(u, best);
  else if (u.st == 'idle') {
    const s = freeNear(Math.round(u.x + (Math.random() - 0.5) * 8), Math.round(u.y + (Math.random() - 0.5) * 8));
    if (s) order(u, { st: 'move', dest: s });
  }
}

const set_WT = (v) => (WT = v);
export { iso, idx, inb, WT, tileWalk, isWater, setTile, buildable, addB, freeNear, spawnAt, spawnNear, capOf, garCap, afford, pay, hasB, initPath, distRect, dist, ecx, ecy, spdOf, order, moveGroup, attack, gatherTile, gatherB, buildOrder, stopU, nearestDrop, nearestRes, paddyMul, trade, fire, sideVis, clampI, visT, visE, hit, kill, sparkAt, pName, updProj, tick, garCount, garrison, ungar, ringBell, unBell, chants, set_WT };
