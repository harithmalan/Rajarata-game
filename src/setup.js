import { G, save, persist, rName, paused, cam, H, W, $, set_G, set_paused } from './core.js';
import { MKB, CH } from './data.js';
import { genMap, rotPt } from './map.js';
import { sideVis, initPath, inb, tileWalk, idx, addB, spawnNear, spawnAt, iso, ecx, ecy } from './sim.js';
import { waterDepth, groundReset } from './ground.js';
import { WORLDS } from './world.js';
import { mkAI } from './ai.js';
import { calcVis } from './vision.js';
import { setSel, updSpeedBtn, banner, feed } from './ui.js';
import { show } from './screens.js';
import { resetHud } from './deeds.js';

/* ---------- game setup ---------- */
const P10 = (f) => Array.from({ length: 10 }, (_, i) => f(i));
function newGame(mode, opt = {}) {
  const n = opt.n || 72;
  set_G({
    mode,
    opt,
    n,
    N: n * n,
    t: 0,
    ents: [],
    nid: 1,
    res: P10(() => ({ food: 250, wood: 250, stone: 150, gem: 120 })),
    tech: P10(() => ({})),
    proj: [],
    fx: [],
    sel: [],
    over: false,
    place: null,
    amove: false,
    speed: 1,
    stats: P10(() => ({ gath: { food: 0, wood: 0, stone: 0, gem: 0 }, kills: 0, lost: 0, trained: 0 })),
    wave: 0,
    waveT: 0,
    ais: P10(() => null),
    side: P10((i) => i),
    col: P10((i) => i),
    hum: P10((i) => i == 1),
    pl: [],
    hitT: P10(() => -99),
    popMax: opt.popMax || 200,
    sv: {},
    tlog: [],
    sites: [],
    tide: 0,
    diff: opt.diff || 2,
    era: P10(() => 1),
    mk: P10(() => ({ ...MKB })),
    rain: 0,
    rainT: 100 + Math.random() * 80,
    groups: {},
    rates: [],
    spire: null,
    crit: [],
    bless: P10(() => 0),
    buff: P10(() => ({})),
    items: P10(() => []),
    relics: [],
    quest: null,
    fest: [],
    god: false,
    sickT: 300 + Math.random() * 120,
    demonN: -1,
    sea: [],
  });
  G.tiles = genMap(n, opt.map);
  G.occ = new Array(G.N).fill(null);
  G.stat = G.stats[1];
  if (opt.sides)
    opt.sides.forEach((s, i) => {
      if (s != null) G.side[i] = s;
    });
  if (opt.cols)
    opt.cols.forEach((s, i) => {
      if (s != null) G.col[i] = s;
    });
  const sv = sideVis(G.side[1]);
  G.vis = sv.vis;
  G.exp = sv.exp;
  G.sites = opt.map.sites || [];
  G.dep = waterDepth();
  groundReset();
  initPath();
  spawnCritters();
  G.deco = opt.map.deco || [];
  G.stilts = opt.map.stilts || [];
  return G;
}
function spawnCritters() {
  const n = G.n,
    R = Math.random;
  for (let h = 0; h < Math.round(n / 18); h++) {
    const s = randWalk(n);
    if (!s) continue;
    for (let i = 0; i < 2 + Math.floor(R() * 2); i++)
      G.crit.push({
        k: 'ele',
        x: s[0] + R(),
        y: s[1] + R(),
        tx: s[0],
        ty: s[1],
        w: R() * 4,
        face: 1,
        anim: 0,
        big: i == 0 ? 1.15 : 0.8,
      });
  }
  for (let i = 0; i < Math.round(n / 12); i++) {
    const s = randWalk(n);
    if (s) G.crit.push({ k: 'dog', x: s[0], y: s[1], tx: s[0], ty: s[1], w: R() * 4, face: 1, anim: 0 });
  }
  for (let i = 0; i < Math.round(n / 5); i++) {
    const s = randWalk(n);
    if (s) G.crit.push({ k: 'pea', x: s[0], y: s[1], tx: s[0], ty: s[1], w: R() * 4, face: 1, anim: 0 });
  }
}
function randWalk(n) {
  for (let k = 0; k < 60; k++) {
    const x = Math.floor(Math.random() * n),
      y = Math.floor(Math.random() * n),
      t = G.tiles[y * n + x];
    if (
      (t.t == 'g' || t.t == 's') &&
      !G.occ[y * n + x] &&
      !(G.opt.map.bases || []).some((b) => Math.hypot(x - b[0], y - b[1]) < 12)
    )
      return [x, y];
  }
  return null;
}
function updCritters(dt) {
  for (const a of G.crit) {
    if (a.w > 0) {
      a.w -= dt;
      continue;
    }
    const dx = a.tx - a.x,
      dy = a.ty - a.y,
      d = Math.hypot(dx, dy),
      sp = (a.k == 'ele' ? 0.45 : a.k == 'dog' ? 1.8 : 0.9) * dt;
    if (d < 0.1) {
      a.w = 2 + Math.random() * 7;
      for (let k = 0; k < 6; k++) {
        const X = Math.round(a.x + (Math.random() - 0.5) * 8),
          Y = Math.round(a.y + (Math.random() - 0.5) * 8);
        if (inb(X, Y) && tileWalk(idx(X, Y))) {
          a.tx = X;
          a.ty = Y;
          break;
        }
      }
      continue;
    }
    const nx = a.x + (dx / d) * sp,
      ny = a.y + (dy / d) * sp;
    if (!inb(Math.round(nx), Math.round(ny)) || !tileWalk(idx(Math.round(nx), Math.round(ny)))) {
      a.tx = Math.round(a.x);
      a.ty = Math.round(a.y);
      continue;
    }
    a.x = nx;
    a.y = ny;
    a.anim += dt * 6;
    const fx = dx - dy;
    if (Math.abs(fx) > 0.05) a.face = fx > 0 ? 1 : -1;
  }
}
function setupBase(team, bx, by, full = true) {
  const b = addB(team, 'palace', bx, by, true);
  if (full) {
    for (let i = 0; i < 4; i++) spawnNear(team, 'worker', b);
    spawnNear(team, 'soldier', b);
  }
  return b;
}
const mapSize = (c) => (c <= 3 ? 84 : c <= 4 ? 96 : c <= 6 ? 112 : 128);
/* cfg: {mt, seed, rot, diff, mp, pl:[{team,name,ctl:'me'|'remote'|'ai',side,diff,col}]} - used for skirmish and online matches */
function startMatch(cfg) {
  const cnt = cfg.pl.length,
    w = WORLDS[cfg.mt],
    n = w ? mapSize(cnt) + (cfg.mt == 'lanka' ? 12 : 0) : 72,
    mt = cfg.mt;
  const sides = [],
    cols = [];
  for (const p of cfg.pl) {
    sides[p.team] = p.side;
    cols[p.team] = p.col;
  }
  const ord = cfg.pl.slice().sort((a, b) => a.side - b.side || a.team - b.team);
  let map, pos;
  if (w) map = { seed: cfg.seed, type: mt, count: cnt, shift: cfg.rot || 0, mirror: 0 };
  else {
    const q1 = [n - 18, n - 18],
      q2 = [16, 16],
      rot = cfg.rot || 0;
    map = {
      seed: cfg.seed,
      bases: [
        [q1[0] + 1, q1[1] + 1, 1],
        [q2[0] + 1, q2[1] + 1, -1],
      ],
      mirror: 1,
      type: mt,
      rot,
    };
    pos = [rotPt(n, ...q1, rot), rotPt(n, ...q2, rot)];
  }
  newGame('skirmish', {
    n,
    diff: cfg.diff,
    mt,
    cfg,
    map,
    sides,
    cols,
    popMax: cnt <= 2 ? 200 : cnt <= 4 ? 140 : cnt <= 6 ? 100 : 80,
  });
  G.mp = !!cfg.mp;
  G.pl = cfg.pl.map((p) => ({ ...p }));
  if (w) pos = map.bases.map((b) => [b[0] - 1, b[1] - 1]);
  for (const p of G.pl) G.hum[p.team] = p.ctl != 'ai';
  if (!cfg.client)
    ord.forEach((p, i) => {
      setupBase(p.team, ...pos[i]);
      if (p.ctl == 'ai') G.ais[p.team] = mkAI(p.team, p.diff || 2);
    });
  return G;
}
function startSkirmish(diff, mt, size = '1v1') {
  mt = mt || save.map || 'lanka';
  if (!WORLDS[mt]) size = '1v1';
  const rot = ((save.rot == null ? Math.floor(Math.random() * 4) : save.rot) + 1 + Math.floor(Math.random() * 3)) % 4;
  if (!demoing) {
    save.rot = rot;
    persist();
  }
  const Z = SIZES[size],
    pl = [];
  for (let i = 1; i <= Z.n; i++)
    pl.push({
      team: i,
      name: i == 1 ? rName() : AINAMES[(i * 5 + rot * 3) % AINAMES.length],
      ctl: i == 1 ? 'me' : 'ai',
      side: Z.side(i),
      diff: Z.side(i) == 1 ? Math.max(2, diff) : diff,
      col: i,
    });
  startMatch({ mt, seed: 1000 + Math.floor(Math.random() * 9000), rot, diff, size, pl });
  begin();
}
const SIZES = {
  '1v1': { n: 2, side: (i) => i },
  '2v2': { n: 4, side: (i) => (i <= 2 ? 1 : 2) },
  '3v3': { n: 6, side: (i) => (i <= 3 ? 1 : 2) },
  '4v4': { n: 8, side: (i) => (i <= 4 ? 1 : 2) },
  ffa: { n: 4, side: (i) => i },
};
const AINAMES = [
  'Dutugemunu',
  'Vijayabahu',
  'Parakrama',
  'Kashyapa',
  'Rajasinha',
  'Devanampiya',
  'Elara',
  'Nissanka',
  'Vimala',
  'Sugala',
  'Anula',
];
function startSurvival() {
  const n = 48,
    p = [22, 22];
  newGame('survival', { n, map: { seed: 4242, bases: [[23, 23, 1]], mirror: 0, type: 'coast' } });
  const pb = setupBase(1, ...p);
  for (let i = 0; i < 2; i++) spawnNear(1, 'worker', pb);
  spawnNear(1, 'archer', pb);
  G.res[1] = { food: 500, wood: 500, stone: 250, gem: 250 };
  G.waveT = 180;
  G.every = 90;
  G.breath = 60;
  begin();
}
function startChallenge(ch) {
  const n = 44;
  if (ch.kind == 'raid') {
    newGame('challenge', {
      n,
      ch,
      map: {
        seed: 777,
        bases: [
          [n - 9, n - 9, 1],
          [11, 11, -1],
        ],
        mirror: 0,
        type: 'rajarata',
      },
    });
    const e = addB(2, 'palace', 10, 10, true);
    addB(2, 'tower', 14, 9, true);
    addB(2, 'tower', 8, 14, true);
    addB(2, 'barracks', 14, 13, true);
    addB(2, 'house', 12, 8, true);
    addB(2, 'house', 7, 11, true);
    for (let i = 0; i < 6; i++) spawnNear(2, 'soldier', e);
    for (let i = 0; i < 4; i++) spawnNear(2, 'archer', e);
    for (let i = 0; i < 3; i++) spawnNear(2, 'worker', e);
    G.era[1] = 2;
    G.era[2] = 2;
    const f = [n - 9, n - 9];
    for (const [t, k] of [
      ['soldier', 6],
      ['archer', 5],
      ['rider', 3],
      ['elephant', 3],
    ])
      for (let i = 0; i < k; i++)
        spawnAt(
          1,
          t,
          f[0] - (i % 4) - Math.random(),
          f[1] - Math.floor(i / 4) - Math.random() * 0.5 - (t == 'archer' ? 2 : t == 'rider' ? 3 : t == 'elephant' ? 5 : 0),
        );
    G.res[1] = { food: 0, wood: 0, stone: 0, gem: 0 };
  } else if (ch.kind == 'fort') {
    newGame('challenge', { n, ch, map: { seed: 313, bases: [[22, 22, 1]], mirror: 0, type: 'coast' } });
    const b = setupBase(1, 19, 22);
    addB(1, 'sigiriya', 22, 18, true);
    addB(1, 'barracks', 23, 23, true);
    for (let i = 0; i < 4; i++) spawnNear(1, 'soldier', b);
    for (let i = 0; i < 4; i++) spawnNear(1, 'archer', b);
    G.res[1] = { food: 500, wood: 400, stone: 250, gem: 350 };
    G.waveT = 40;
    G.every = 40;
  } else {
    newGame('challenge', { n, ch, map: { seed: 500 + CH.indexOf(ch), bases: [[22, 22, 1]], mirror: 0, type: 'rajarata' } });
    setupBase(1, 21, 21);
  }
  begin();
}
let demoing = false;
function begin() {
  set_paused(false);
  G.speed = 1;
  calcVis();
  resetHud();
  if (demoing) return;
  const b = G.ents.find((e) => e.kind == 'b' && e.team == 1 && e.type == 'palace') || G.ents.find((e) => e.team == 1);
  const [ix, iy] = iso(ecx(b), ecy(b));
  cam.x = ix;
  cam.y = iy + 30;
  cam.z = H < 500 ? 0.85 : W < 700 ? 0.9 : 1.1;
  setSel([]);
  show(null);
  updSpeedBtn();
  $('#feed').innerHTML = '';
  if (G.mode == 'skirmish') {
    const w = WORLDS[G.opt.mt];
    if (w) {
      banner(w.icon, w.name);
      feed(w.icon, w.tip);
    } else banner('palace', 'Era I · Anuradhapura');
  } else if (G.mode == 'survival') banner('wave', 'First raid in 60 s', 1);
  else if (G.mode == 'tutorial') {
  } else if (G.mode == 'story') {
    banner(G.opt.st.icon, G.opt.st.yr + ' · ' + G.opt.st.name);
    feed(G.opt.st.icon, G.opt.st.goal);
  } else banner(G.opt.ch.icon, G.opt.ch.name);
}

const set_demoing = (v) => (demoing = v);
export {
  newGame,
  updCritters,
  setupBase,
  mapSize,
  startMatch,
  startSkirmish,
  SIZES,
  AINAMES,
  startSurvival,
  startChallenge,
  demoing,
  begin,
  set_demoing,
};
