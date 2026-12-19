import { G, save, persist } from './core.js';
import { banner, feed, setSel } from './ui.js';
import { snd } from './loop.js';
import { moveGroup, ecx, ecy, idx, spawnAt } from './sim.js';
import { demo } from './demo.js';
import { isP, ally } from './data.js';
import { tellAll, tell, bus } from './cmd.js';
import { storyCheck, chMedal, addRun } from './story.js';
import { dropMatch } from './save.js';
import { showResult } from './screens.js';

/* ---------- waves ---------- */
function waveTick(dt) {
  const fort = G.opt.ch && G.opt.ch.kind == 'fort';
  G.raiders = G.ents.reduce((a, e) => a + (e.team == 2 && e.kind == 'u' ? 1 : 0), 0);
  if (!fort && G.raiders > 0 && G.t - (G.waveAt || 0) < 150) {
    G.waveT = Math.max(G.waveT, G.breath);
  } else G.waveT -= dt;
  if (fort && G.wave >= 6) G.waveT = 0;
  else if (G.waveT <= 0) {
    G.wave++;
    G.waveT = G.every;
    G.waveAt = G.t;
    G.era[2] = Math.min(6, 1 + Math.floor(G.wave / (fort ? 3 : 4)));
    spawnWave(G.wave, fort);
    banner('wave', 'Wave ' + G.wave, 1);
    feed('wave', 'Raiders land', 'bad');
    snd(220, 0.3, 'sawtooth', 0.05);
  }
  for (const e of G.ents)
    if (e.team == 2 && e.kind == 'u' && e.st == 'idle') {
      e.idleT = (e.idleT || 0) + dt;
      if (e.idleT > 1.5) {
        e.idleT = 0;
        const tg = nearestOf(1, e.x, e.y, true);
        if (tg) moveGroup([e], Math.round(ecx(tg)), Math.round(ecy(tg)), true);
      }
    }
}
function nearestOf(team, x, y, bOnly) {
  let best = null,
    bd = 1e9;
  for (const e of G.ents)
    if (e.team == team && (!bOnly || e.kind == 'b')) {
      const d = Math.hypot(ecx(e) - x, ecy(e) - y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
  return best;
}
function spawnWave(w, fort) {
  const comp = [
    ['soldier', Math.ceil(w * 0.8) + 1],
    ['archer', Math.floor(w / 3)],
    ['rider', Math.max(0, Math.floor((w - 3) / 3))],
    ['elephant', Math.max(0, Math.floor((w - 6) / 4))],
    ['cannon', Math.max(0, Math.floor((w - 10) / 4))],
  ];
  if (fort) {
    comp[0][1] = w + 2;
    comp[1][1] = w;
  }
  const beach = G.tiles.filter(
    (t) => t.t == 's' && !G.occ[idx(t.x, t.y)] && Math.hypot(t.x - G.n / 2, t.y - G.n / 2) > G.n * 0.3,
  );
  const land = beach[Math.floor(Math.random() * beach.length)] || { x: 1, y: 1 };
  const tg = G.ents.find((e) => e.team == 1 && e.type == 'palace');
  const units = [];
  for (const [t, cn] of comp)
    for (let i = 0; i < cn; i++) {
      const u = spawnAt(2, t, land.x + (Math.random() - 0.5) * 3, land.y + (Math.random() - 0.5) * 3);
      if (w > 8) {
        u.max *= 1 + (w - 8) * 0.08;
        u.hp = u.max;
      }
      units.push(u);
    }
  if (tg) moveGroup(units, Math.round(ecx(tg)), Math.round(ecy(tg)), true);
}

/* ---------- end ---------- */
function checkEnd() {
  if (G.over) return;
  const b1 = G.ents.some((e) => e.team == 1 && e.type == 'palace'),
    b2 = G.ents.some((e) => e.team == 2 && e.type == 'palace');
  if (G.demo) {
    if (!b1 || !b2 || G.t > 1500) demo(false);
    return;
  }
  if (G.mode == 'tutorial') return;
  if (G.mode == 'skirmish') {
    const own = new Set(),
      live = new Set();
    for (const e of G.ents)
      if (e.type == 'palace' && isP(e.team)) {
        own.add(e.team);
        live.add(G.side[e.team]);
      }
    for (const p of G.pl)
      if (!own.has(p.team) && !p.out) {
        p.out = 1;
        tellAll((h) => [
          ['feed', 'skull', h == p.team ? 'Your palace has fallen' : p.name + ' has fallen', ally(h, p.team) ? 'bad' : ''],
        ]);
        if (G.mp && !live.has(p.side)) tell(p.team, ['banner', 'skull', 'Defeated. You can keep watching', 1]);
      } else if (p.out && own.has(p.team)) p.out = 0;
    if (live.size <= 1) return endMatch([...live][0]);
    if (!G.mp && !live.has(G.side[1])) return endMatch(-1);
  } else if (G.mode == 'survival') {
    if (!b1) return endGame(false);
  } else if (G.mode == 'story') {
    if (!b1) return endGame(false);
    storyCheck();
  } else {
    const ch = G.opt.ch;
    if (!b1 && ch.kind != 'raid') return endGame(false);
    if (ch.kind == 'raid') {
      if (!b2) return endGame(true);
      if (!G.ents.some((e) => e.team == 1 && e.kind == 'u')) return endGame(false);
    } else if (ch.kind == 'fort') {
      if (!G.ents.some((e) => e.team == 1 && e.type == 'sigiriya')) return endGame(false);
      if (G.wave >= 6 && !G.ents.some((e) => e.team == 2 && e.kind == 'u')) return endGame(true);
    } else if (ch.check(G)) endGame(true);
  }
}
/* a whole side has won: tell every player, then show the local result */
function endMatch(side, why) {
  if (G.over) return;
  if (bus.end) bus.end(side, why);
  endGame(G.side[1] == side, why);
}
function endGame(win, why) {
  G.over = true;
  dropMatch();
  setSel([]);
  G.place = null;
  let medal = 0,
    val = 0,
    best = false;
  if (G.mode == 'skirmish' && G.mp) {
    if (win) {
      save.mpw = (save.mpw || 0) + 1;
      persist();
    }
  } else if (G.mode == 'skirmish') {
    if (win) {
      save.sk[G.diff] = (save.sk[G.diff] || 0) + 1;
      persist();
    }
  } else if (G.mode == 'survival') {
    val = win ? G.wave : Math.max(0, G.wave - 1);
    medal = val >= 15 ? 3 : val >= 10 ? 2 : val >= 5 ? 1 : 0;
    if (val > (save.surv || 0)) {
      save.surv = val;
      best = true;
      persist();
    }
  } else if (win) {
    const ch = G.opt.ch || G.opt.st,
      SV = ch.story ? save.st || (save.st = {}) : save.ch;
    if (ch.score == 'hp') {
      const b = G.ents.find((e) => e.team == 1 && e.type == (ch.story ? 'palace' : 'sigiriya'));
      val = b ? Math.round((b.hp / b.max) * 100) / 100 : 0;
    } else val = Math.round(G.t);
    medal = chMedal(ch, val);
    addRun(ch, val);
    const p = SV[ch.id];
    if (!p || (ch.score == 'hp' ? val > p.v : val < p.v)) {
      SV[ch.id] = { v: val, m: Math.max(medal, p ? p.m : 0) };
      best = true;
    } else p.m = Math.max(p.m, medal);
    persist();
  }
  logGame(win, val);
  if (win || medal) {
    [660, 880, 1320].forEach((f, i) => setTimeout(() => snd(f, 0.2), i * 130));
  } else snd(160, 0.4, 'sawtooth', 0.05);
  setTimeout(() => showResult(win, medal, val, best, why), 900);
}

/* a line in the records for every game that is played to the end */
function logGame(win, val) {
  const ch = G.opt.ch || G.opt.st,
    S = G.stat,
    L = save.runs || (save.runs = []);
  L.unshift({
    d: Date.now(),
    m: G.mp ? 'online' : G.mode,
    n: ch ? ch.name : G.mode == 'survival' ? 'Survival' : (G.opt.cfg && G.opt.cfg.size) || '1v1',
    w: win ? 1 : 0,
    t: Math.round(G.t),
    k: S.kills,
    l: S.lost,
    e: G.era[1],
    v: G.mode == 'survival' ? val : undefined,
    df: G.mode == 'skirmish' && !G.mp ? G.diff : undefined,
  });
  L.length = Math.min(L.length, 40);
  const C = save.car || (save.car = { g: 0, w: 0, t: 0, k: 0, l: 0, ga: 0 });
  C.g++;
  C.w += win ? 1 : 0;
  C.t += Math.round(G.t);
  C.k += S.kills;
  C.l += S.lost;
  C.ga += Math.round(S.gath.food + S.gath.wood + S.gath.stone + S.gath.gem);
  persist();
}

export { waveTick, nearestOf, checkEnd, endMatch, endGame };
