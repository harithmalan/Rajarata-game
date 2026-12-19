import {
  U,
  BL,
  canHit,
  bonus,
  atkMul,
  eraMul,
  lvM,
  isP,
  foe,
  RES,
  eraOK,
  TECH,
  ERAS,
  canUp,
  upCost,
  upTime,
  buff,
  RITS,
  ally,
  alive, popOf } from './data.js';
import { ecx, ecy, capOf, pay, trade, idx, nearestDrop, distRect, gatherB, nearestRes, gatherTile, buildOrder, ringBell, attack, unBell, moveGroup, dist, freeNear, inb, tileWalk, order } from './sim.js';
import { G } from './core.js';
import { aiBuild } from './place.js';
import { bag, useItem, buyItem, heroBusy, roar } from './deeds.js';
import { tell } from './cmd.js';
import { pName } from './sim.js';

/* ---------- computer kingdoms ----------
   Every second each AI writes a wish list in order of importance and spends on it from the top,
   saving up for what it cannot afford yet. Villagers are moved to whatever the list is short of.
   The army picks units that counter what the enemy fields, attacks only fights it expects to win,
   and retreats from the ones it is losing. Harder levels think better first and only then get a
   small economy bonus. */
const AIP = {
  // character: rush timing, villagers, towers, raids
  rusher: { w: 0.8, atk: 0.75, tower: 0, raid: 1, early: 1 },
  boomer: { w: 1.25, atk: 1.25, tower: 1, raid: 0.6, early: 0 },
  raider: { w: 1, atk: 1, tower: 0, raid: 2, early: 0 },
  builder: { w: 1.1, atk: 1.15, tower: 2, raid: 0.4, early: 0 },
  balanced: { w: 1, atk: 1, tower: 1, raid: 1, early: 0 },
};
function mkAI(team, diff) {
  const K = Object.keys(AIP);
  return {
    team,
    diff,
    pers: diff == 1 ? 'balanced' : K[Math.floor(Math.random() * K.length)],
    t: Math.random(),
    mt: 0,
    mult: [0, 0.85, 1.05, 1.2, 1.4][diff],
    wantW: [0, 16, 28, 36, 47][diff],
    first: [0, 380, 240, 170, 170][diff],
    ratio: [0, 1.5, 1.25, 1.1, 1.1][diff],
    lastAtk: 0,
    wave: 0,
    raidT: 0,
    need: {},
    mode: 'home',
    tries: {},
  };
}
const CV = { food: 1, wood: 1, stone: 1.25, gem: 1.5 },
  costV = (c) => Object.entries(c).reduce((a, [k, v]) => a + v * CV[k], 0);
/* fighting value of a group against another group */
const pw = (u, vs) => {
  const d = u.kind == 'u' ? U[u.type] : BL[u.type];
  if (!d.atk) return 0;
  let b = 1;
  if (vs && vs.length) {
    b = 0;
    const k = Math.min(8, vs.length);
    for (let i = 0; i < k; i++) {
      const e = vs[Math.floor((i * vs.length) / k)];
      b += canHit(u, e) ? bonus(u, e) : 0;
    }
    b /= k;
  }
  const dps = (d.atk / d.cd) * (u.kind == 'u' ? atkMul(u.team, u) : eraMul(u.team) * lvM(u)) * b * (d.ranged ? 1.25 : 1);
  return Math.sqrt(Math.max(1, Math.min(u.hp, u.kind == 'b' ? 500 : 1e9)) * dps);
};
const force = (L, vs) => {
  let s = 0;
  for (const u of L) s += pw(u, vs);
  return (s * Math.sqrt(Math.max(1, L.length))) / Math.sqrt(8);
};
const near3 = (L, x, y, r) => L.filter((e) => Math.abs(ecx(e) - x) <= r && Math.abs(ecy(e) - y) <= r);
const isMil = (e) => e.kind == 'u' && U[e.type].mil && !U[e.type].scout;

function aiTick(A, dt) {
  A.mt -= dt;
  if (A.diff >= 2 && A.mt <= 0) {
    A.mt = A.diff >= 3 ? 0.4 : 0.8;
    aiMicro(A);
  }
  A.t -= dt;
  if (A.t > 0) return;
  A.t = A.diff >= 2 ? 0.8 : 1.2;
  const T = A.team,
    D = A.diff,
    P = AIP[A.pers];
  const mine = [],
    foes = [];
  for (const e of G.ents) {
    if (e.team == T) mine.push(e);
    else if (isP(e.team) && foe(T, e.team) && !(e.kind == 'b' && BL[e.type].trap && !(G.t - (e.trT ?? -99) < 6))) foes.push(e);
  }
  if (!mine.length) return;
  const bs = mine.filter((e) => e.kind == 'b'),
    workers = mine.filter((e) => e.type == 'worker'),
    army = mine.filter(isMil),
    pals = bs.filter((b) => b.type == 'palace'),
    home = pals[0] || bs[0] || workers[0];
  if (!home) return;
  const S = {
    T,
    D,
    P,
    R: G.res[T],
    era: G.era[T],
    mine,
    bs,
    workers,
    army,
    foes,
    pals,
    home,
    hx: ecx(home),
    hy: ecy(home),
    pop: popOf(T),
    cap: capOf(T),
    cnt: (k) => bs.reduce((a, b) => a + (b.type == k ? 1 : 0), 0),
    done: (k) => bs.reduce((a, b) => a + (b.type == k && b.done ? 1 : 0), 0),
  };
  aiEconomy(A, S);
  aiWorkers(A, S);
  aiArmy(A, S);
}

/* ---------- spending ---------- */
function aiEconomy(A, S) {
  const { T, D, P, R, era, bs, workers, army, foes, pals, home, cnt, done, pop, cap } = S,
    B = { ...R },
    need = { food: 0, wood: 0, stone: 0, gem: 0 };
  const can = (c) => Object.entries(c).every(([k, v]) => B[k] >= v);
  // buy it now, or put the money aside for it
  const want = (c, f, hold = 1) => {
    if (can(c)) {
      const before = { ...R };
      if (f() !== false) {
        for (const k of RES) B[k] -= before[k] - R[k];
        return true;
      }
      return false;
    }
    for (const [k, v] of Object.entries(c)) {
      need[k] += Math.max(0, v - Math.max(0, B[k]));
      if (hold) B[k] -= v;
    }
    return false;
  };
  const open = (k) => bs.some((b) => b.type == k && !b.done),
    build = (k, hold = 1) => {
      if (!eraOK(T, BL[k]) || (open(k) && k != 'house' && k != 'paddy') || (A.tries[k] || 0) > G.t) return false;
      return want(
        BL[k].cost,
        () => {
          if (aiBuild(A, k, home, workers)) return true;
          A.tries[k] = G.t + 25;
          return false;
        },
        hold,
      );
    };
  const que = (b, q, c, hold = 1) =>
    want(
      c,
      () => {
        pay(T, c);
        b.queue.push(q);
      },
      hold,
    );
  const nW = workers.length,
    late = G.t > 420,
    maxW = Math.min(Math.round(G.popMax * 0.42), Math.round(A.wantW * P.w + era * 2));
  if (!pals.length) {
    if (nW) build('palace');
    A.need = need;
    return;
  }
  if (!(A.threat > 0)) A.underT = G.t;
  const under = A.threat > 0,
    trainers = bs.filter((b) => b.done && BL[b.type].train && b.type != 'palace' && b.type != 'fishhut');
  // homes ahead of need
  const room = cap - pop,
    slack = 3 + trainers.length * 2 + (nW > 15 ? 3 : 0);
  if (
    cap < G.popMax &&
    room < slack &&
    bs.filter((b) => b.type == 'house' && !b.done).length < (room < 3 && nW > 12 ? 3 : 1 + (nW > 22 ? 1 : 0) + (R.wood > 400 ? 1 : 0))
  )
    build('house');
  // villagers never stop, but a hungry kingdom with no army feeds its soldiers first
  const starve = R.food < 120 && nW >= 20 && army.length < 4 + era,
    wq = pals.reduce((a, p) => a + p.queue.filter((q) => q.u == 'worker').length, 0);
  if (nW < maxW && room > 0)
    for (const p of pals)
      if (p.done && p.queue.filter((q) => q.u).length < (p.queue.some((q) => q.era || q.tech) ? 1 : 2) && (!starve || wq < 1))
        que(p, { u: 'worker' }, U.worker.cost, starve ? 0 : 1);
  // defenders first when the enemy is at the gates
  if (under) aiTrain(A, S, want, B);
  const farmers = nW * 0.42,
    wild = aiWild(S),
    plots = cnt('paddy') + cnt('pen') * 2;
  if (plots < farmers - wild * 6 && bs.filter((b) => b.type == 'paddy' && !b.done).length < 3)
    build(plots > 5 && !cnt('pen') ? 'pen' : 'paddy');
  if (nW >= (P.early ? 6 : 8) && !cnt('barracks')) build('barracks');
  if (D >= 2 && nW >= 9) aiDrop(A, S, build);
  const tech = (k, b) => {
    if (!G.tech[T][k] && b && eraOK(T, TECH[k]) && !bs.some((x) => x.queue.some((q) => q.tech == k)))
      que(b, { tech: k }, TECH[k].cost);
  };
  const pal = pals.find((p) => p.done),
    bar = bs.find((b) => b.type == 'barracks' && b.done);
  if (pal && nW >= 12) tech('baskets', pal);
  // step up an era as soon as the economy carries it
  const gateW = [0, 0, 13, 18, 22, 26, 30][era + 1] * (D == 1 ? 0.8 : 1) * (P.w < 1 ? 0.85 : 1);
  if (era < 6 && pal && !bs.some((b) => b.queue.some((q) => q.era)) && nW >= Math.min(gateW, maxW - 1) && (!under || (A.threat < 4 && army.length > A.threat * 2) || G.t - (A.underT || G.t) > 60))
    que(pal, { era: era + 1 }, ERAS[era + 1].cost);
  if (D >= 2 && nW >= 14 && !cnt('school')) build('school');
  // one scout early to look around, and healers to walk with the army
  if (D >= 2 && pal && nW >= 12 && room > 1 && !S.mine.some((e) => e.type == 'scout') && !((A.scoutT || 0) > G.t)) {
    A.scoutT = G.t + 300;
    que(pal, { u: 'scout' }, U.scout.cost, 0);
  }
  const hb = bs.find((b) => b.type == 'heal' && b.done && !b.queue.length);
  if (D >= 2 && hb && army.length >= 6 && room > 1 && army.filter((a) => a.type == 'healer').length < Math.floor(army.length / 7))
    que(hb, { u: 'healer' }, U.healer.cost, 0);
  // a rich kingdom builds more places to train in
  const bank = R.food + R.wood + R.gem + R.stone;
  if (D >= 2 && nW >= 16 && bank > 1300 && trainers.length < 2 + era + (bank > 2600 ? 2 : 0)) build(trainers.filter((b) => b.type == 'barracks').length <= trainers.length / 2 ? 'barracks' : era >= 2 ? 'stable' : 'barracks', 0);
  if (army.length >= 5) {
    tech('steel', bar);
    tech('armor', bar);
  }
  if (!under) aiTrain(A, S, want, B);
  if (era == 6 && !cnt('spire') && G.mode == 'skirmish' && !G.spire) build('spire');
  if (era >= 2) {
    if (!cnt('market')) build('market', 0);
    if (nW >= 16 && !cnt('stable')) build('stable');
    if (cnt('paddy') >= 4 && cnt('wewa') < Math.ceil(cnt('paddy') / 8)) build('wewa', 0);
  }
  if (D >= 2) {
    if (era >= 3 && cnt('cinnamon') < (era >= 4 ? 2 : 3)) build('cinnamon');
    if (era >= 4 && cnt('tea') < 2 + (nW > 34 ? 2 : 0)) build('tea');
    if (nW >= 18 && cnt('barracks') < 2) build('barracks');
    if (nW >= 26 && era >= 2 && cnt('stable') < 2) build('stable', 0);
    if (era >= 3 && nW >= 20 && !cnt('foundry')) build('foundry', 0);
    if (era >= 5 && !cnt('garage')) build('garage');
    if (era >= 5 && D >= 3 && !cnt('airfield')) build('airfield', 0);
    if (era >= 2 && cnt('tower') < P.tower + (late ? 2 : 1) + (D >= 3 ? 1 : 0)) build('tower', 0);
    if (era >= 5 && foes.filter((e) => e.type == 'heli').length >= 2 && cnt('aa') < 4) build('aa');
    // stronger defences: forts, bunkers, a shield, hidden pits on the way in
    if (era >= 3 && nW >= 20 && cnt('bastion') < (P.tower >= 1 ? 1 : 0) + (under || late ? 1 : 0) + (D >= 3 && era >= 4 ? 1 : 0)) build('bastion', 0);
    if (era >= 5 && cnt('bunker') < 1 + (P.tower >= 1 ? 1 : 0) + (under ? 1 : 0)) build('bunker', 0);
    if (era >= 6 && !cnt('dome')) build('dome', 0);
    if (under && cnt('pit') < 3 + D) build('pit', 0);
    const tw = bs.find((b) => b.type == 'tower' && b.done);
    if (tw && (under || late) && nW >= 16) tech('slits', tw);
    if (era >= 2 && army.length > 6 && !cnt('heal')) build('heal', 0);
    if (era >= 4 && !cnt('hospital')) build('hospital', 0);
    if (late && !cnt('builder')) build('builder', 0);
    if (late && !cnt('shrine')) build('shrine', 0);
    if (D >= 3 && nW >= 24 && cnt('palace') < 2 && maxW > nW + 8) build('palace', 0);
    if (pal && nW >= 20) tech('masonry', pal);
    if (cnt('fishhut') < 2 && nW >= 10 && !G.sites.length) build('fishhut', 0);
    for (const b of bs)
      if (
        b.type == 'fishhut' &&
        b.done &&
        !b.queue.length &&
        room > 2 &&
        S.mine.filter((e) => e.type == 'boat' && e.home === b).length < 3
      )
        que(b, { u: 'boat' }, U.boat.cost, 0);
    // landmarks and upgrades from what is left over
    for (const k of ['samudra', 'kpalace', 'ninearch', 'lighthouse', 'indhall', 'sigiriya', 'lotus'])
      if (eraOK(T, BL[k]) && !cnt(k) && B.stone > BL[k].cost.stone * 0.8 && costV(B) > costV(BL[k].cost) * 1.3) {
        build(k, 0);
        break;
      }
    if (B.wood > 300 && B.gem > 160) {
      const pri = ['palace', 'barracks', 'paddy', 'tower', 'stable', 'school', 'cinnamon', 'tea', 'pen', 'garage', 'house'];
      for (const k of pri) {
        const b = bs.find((x) => x.type == k && canUp(x) && !x.queue.length);
        if (b) {
          const c2 = upCost(b);
          que(b, { up: b.lv + 1, t: upTime(b), c: c2 }, c2, 0);
          break;
        }
      }
    }
  }
  aiGear(A, S, B);
  if (pal && army.length >= (D >= 3 ? 3 : 5) && D >= 2 && room > 2 && !heroBusy(T)) que(pal, { u: 'hero' }, U.hero.cost);
  if (D >= 2 && nW >= 15 && !cnt('bodhi')) build('bodhi', 0);
  if (D >= 2 && era >= 2 && nW >= 18 && !cnt('angam') && (P.early || P.raid > 1 || late)) build('angam', 0);
  if (D >= 2 && pal && era >= 2 && nW >= 18 && !under && !buff(T, 'perahera') && !pal.queue.some((q) => q.rit) && B.food > 350 && B.gem > 200)
    que(pal, { rit: 'perahera' }, RITS.perahera.cost, 0);
  // rituals
  const shrine = bs.find((b) => b.type == 'shrine' && b.done);
  if (shrine && !shrine.queue.length) {
    const bf = G.buff[T],
      sick = workers.filter((w) => w.sick > 0).length;
    let k = null;
    if (sick >= 3) k = 'sanni';
    else if (G.ents.some((e) => e.type == 'demon' && Math.hypot(e.x - S.hx, e.y - S.hy) < 22)) k = 'samayama';
    else if ((A.mode == 'attack' || under) && !buff(T, 'gara') && army.length > 8) k = 'gara';
    else if (!buff(T, 'kohomba') && cnt('paddy') >= 6) k = 'kohomba';
    else if (nW < maxW - 8 && !buff(T, 'rata')) k = 'rata';
    if (k) que(shrine, { rit: k }, RITS[k].cost, 0);
  }
  // the market turns surplus into what is missing
  if (done('market')) {
    const over = ['wood', 'food', 'stone'].filter((k) => B[k] > 500).sort((a, b) => B[b] - B[a])[0],
      low = RES.filter((k) => need[k] > 0 && R[k] < 150).sort((a, b) => need[b] - need[a])[0];
    if (low == 'gem' && over) trade(T, over, false);
    else if (low && low != 'gem' && R.gem > G.mk[T][low] + 180) trade(T, low, true);
    else if (over && B[over] > 1200) trade(T, over, false);
  }
  A.need = need;
}
/* treasures: each is used when it helps most */
function aiGear(A, S, B) {
  const { T, D, army, workers } = S,
    L = bag(T),
    war = A.mode == 'attack' || A.threat > 2,
    hurt = army.length ? army.reduce((a, u) => a + u.hp / u.max, 0) / army.length : 1;
  for (const k of L.slice()) {
    const go =
      k == 'oil'
        ? (hurt < 0.62 && army.length > 3) || workers.filter((w) => w.sick > 0).length > 4
        : k == 'conch'
          ? army.length > 4 && army.filter((a) => a.st == 'attack').length > army.length * 0.4
          : k == 'amulet'
            ? war && army.filter((a) => a.st == 'attack').length > 4
            : k == 'fire' || k == 'thorn' || k == 'lime'
              ? A.threat > 2
              : k == 'mallet'
              ? S.bs.some((b) => !b.done || b.hp < b.max * 0.6)
              : true;
    if (go) {
      useItem(T, k);
      return;
    }
  }
  if (D >= 3 && S.done('market') && L.length < 3 && army.length > 12 && B.gem > 380) buyItem(T, Math.random() < 0.5 ? 'conch' : 'oil');
  else if (D >= 2 && S.done('market') && L.length < 2 && A.threat > 3 && B.gem > 260) buyItem(T, ['fire', 'thorn', 'lime'][Math.floor(Math.random() * 3)]);
}
const aiWild = (S) => {
  let k = 0;
  const r = 11;
  for (let y = Math.max(0, Math.round(S.hy) - r); y <= Math.min(G.n - 1, S.hy + r); y += 1)
    for (let x = Math.max(0, Math.round(S.hx) - r); x <= Math.min(G.n - 1, S.hx + r); x++) {
      const t = G.tiles[idx(x, y)];
      if (t.t == 'b') k += t.amt / 180;
    }
  return Math.min(3, k / 4);
};
/* a storehouse wherever villagers are walking too far */
function aiDrop(A, S, build) {
  if ((A.dropT || 0) > G.t) return;
  for (const r of ['wood', 'stone', 'gem']) {
    const W = S.workers.filter((w) => w.st == 'gather' && w.job && w.job.k == 'tile' && w.ctype == r);
    if (W.length < 2) continue;
    const w = W[0],
      t = G.tiles[w.job.i],
      d = nearestDrop(S.T, t.x, t.y);
    if (d && distRect(t, d) > 5) {
      A.dropAt = [t.x, t.y];
      if (build('store')) {
        A.dropT = G.t + 20;
      }
      return;
    }
  }
}
/* units that beat what the enemy has, for their price */
function aiTrain(A, S, want, B) {
  const { T, D, army, foes, bs, pop, cap } = S,
    en = foes.filter((e) => isMil(e)),
    pool = en.length ? en : foes.filter((e) => e.kind == 'u');
  const lim = D == 1 ? 14 : G.popMax;
  if (army.length >= lim) return;
  const have = {};
  for (const a of army) have[a.type] = (have[a.type] || 0) + 1;
  const val = (k) => {
    const d = U[k];
    let b = 0;
    const n = Math.min(14, pool.length);
    for (let i = 0; i < n; i++) {
      const e = pool[Math.floor((i * pool.length) / n)],
        f = { kind: 'u', type: k, team: T };
      b += canHit(f, e) ? bonus(f, e) : 0.1;
    }
    b = n ? b / n : 1;
    let v = (b * Math.sqrt((d.hp * d.atk) / d.cd) * (d.ranged ? 1.35 : 1)) / Math.sqrt(costV(d.cost) + d.pop * 25);
    if (d.siege) v *= foes.length && army.length > 7 ? 1.15 - (have[k] || 0) * 0.22 : 0.2;
    if (k == 'elephant') v *= 1.1;
    return v * (1 - (0.45 * (have[k] || 0)) / Math.max(5, army.length)) * (D >= 3 ? 1 : 0.7 + Math.random() * 0.6);
  };
  let room = cap - pop;
  const L = [],
    R = G.res[T],
    rich = R.food + R.wood + R.gem > 1100,
    qmax = rich ? 4 : 2;
  for (const b of bs)
    if (b.done && b.type != 'palace' && b.type != 'fishhut' && BL[b.type].train && b.queue.length < qmax)
      for (const k of BL[b.type].train) if (eraOK(T, U[k]) && !U[k].passive) L.push([val(k), k, b]);
  L.sort((a, b) => b[0] - a[0]);
  const top = L.length ? L[0][0] : 0;
  let k2 = 0;
  for (const [v, k, b] of L) {
    if (v < top * 0.45 || b.queue.length >= qmax || U[k].pop > room || k2 >= (A.threat > 0 || rich ? 8 : 4)) continue;
    if (
      want(
        U[k].cost,
        () => {
          pay(T, U[k].cost);
          b.queue.push({ u: k });
        },
        k2 == 0,
      )
    )
      room -= U[k].pop;
    k2++;
  }
}

/* ---------- villagers ---------- */
function aiWorkers(A, S) {
  const { T, R, bs, workers, era, D } = S,
    J = { food: [], wood: [], stone: [], gem: [] };
  const jobOf = (w) =>
    w.job && w.st == 'gather'
      ? w.job.k == 'prod'
        ? BL[w.job.b.type].prod.res || 'gem'
        : w.job.k == 'paddy'
          ? 'food'
          : w.ctype
      : null;
  for (const w of workers) {
    const k = jobOf(w);
    if (k && J[k]) J[k].push(w);
  }
  const base = { food: 0.43, wood: 0.3, stone: era >= 2 ? 0.11 : 0.07, gem: era >= 2 ? 0.18 : 0.13 },
    N = A.need || {},
    tot = RES.reduce((a, k) => a + (N[k] || 0) * CV[k], 0) || 1,
    W = {};
  let sw = 0;
  for (const k of RES) {
    W[k] = base[k] * 0.55 + 0.45 * (((N[k] || 0) * CV[k]) / tot);
    if (R[k] > 900 && !N[k]) W[k] *= 0.35;
    if (R[k] < 60) W[k] *= 1.25;
    sw += W[k];
  }
  for (const k of RES) W[k] = (W[k] / sw) * workers.length;
  const send = (w, k) => {
    if (k == 'food') {
      const f = bs.find((b) => (b.type == 'paddy' || b.type == 'pen') && b.done && gatherB(w, b));
      if (f) return true;
    }
    if (k == 'gem') {
      const f = bs.find((b) => b.done && BL[b.type].prod && !BL[b.type].prod.res && gatherB(w, b));
      if (f) return true;
    }
    const i = nearestRes(k, S.hx, S.hy, k == 'wood' ? 24 : 20);
    if (i < 0) return false;
    const j = nearestRes(k, w.x, w.y, 8),
      q = j >= 0 && Math.hypot((j % G.n) - S.hx, Math.floor(j / G.n) - S.hy) < 26 ? j : i;
    gatherTile(w, q);
    return true;
  };
  // unfinished and damaged buildings
  const sites = bs.filter((b) => !b.done || (b.hp < b.max * 0.6 && !(A.threat > 0))),
    cnt = new Map();
  for (const w of workers) if (w.st == 'build' && w.bld) cnt.set(w.bld, (cnt.get(w.bld) || 0) + 1);
  for (const b of sites) {
    const wantN = BL[b.type].lm || b.type == 'palace' ? 5 : b.type == 'house' || b.type == 'paddy' ? 1 : 2,
      h = cnt.get(b) || 0;
    if (h >= wantN) continue;
    const w = workers
      .filter((w) => !w.fleeing && !w.gar && (w.st == 'idle' || (w.st == 'gather' && w.carry < 5)))
      .sort((a, c) => Math.hypot(a.x - b.tx, a.y - b.ty) - Math.hypot(c.x - b.tx, c.y - b.ty))[0];
    if (w) {
      buildOrder(w, b);
      if (b.done) b.rep = 1;
    }
  }
  for (const w of workers) {
    if (w.st != 'idle' || w.fleeing || w.gar) continue;
    const L = RES.slice().sort((a, b) => W[b] - J[b].length - (W[a] - J[a].length));
    for (const k of L)
      if (send(w, k)) {
        J[k].push(w);
        break;
      }
  }
  // move one or two from the fullest job to the emptiest, now and then, and never the same villager twice in a row
  if (D >= 2 && G.t >= (A.mvT || 0) && (A.mvT = G.t + 3))
    for (let z = 0; z < (D >= 3 ? 2 : 1); z++) {
      const L = RES.slice().sort((a, b) => W[b] - J[b].length - (W[a] - J[a].length)),
        to = L[0],
        fr = L[3];
      if (W[to] - J[to].length < 1.6 || J[fr].length - W[fr] < 1.6) break;
      const w = J[fr].find((w) => w.ph != 'ret' && w.carry < 3 && !((w.jobT || 0) > G.t));
      if (!w || !send(w, to)) break;
      w.jobT = G.t + 25;
      J[fr].splice(J[fr].indexOf(w), 1);
      J[to].push(w);
    }
}

/* ---------- war ---------- */
function aiArmy(A, S) {
  const { T, D, P, army, bs, foes, hx, hy, workers } = S,
    fm = foes.filter(isMil).concat(G.ents.filter((e) => e.type == 'demon'));
  // who is threatening us, or a friend?
  let thr = [],
    at3 = null;
  for (const b of bs) {
    if (BL[b.type].wall) continue;
    const L = near3(fm, ecx(b), ecy(b), b.type == 'palace' ? 12 : 7);
    if (L.length > thr.length) {
      thr = L;
      at3 = b;
    }
  }
  // raiders in the fields: villagers count as much as walls
  if (D >= 2)
    for (const w of workers) {
      if (w.gar || (w.hurtT || -9) < G.t - 4) continue;
      const L = near3(fm, w.x, w.y, 6);
      if (L.length && L.length >= thr.length) {
        thr = L;
        at3 = w;
      }
    }
  A.threat = thr.length;
  let help = 0;
  if (!thr.length && D >= 2 && !((A.helpT || 0) > G.t)) {
    let best = 1;
    for (const e of G.ents)
      if (e.kind == 'b' && e.team != T && isP(e.team) && ally(T, e.team) && !BL[e.type].wall) {
        const L = near3(fm, ecx(e), ecy(e), e.type == 'palace' ? 12 : 8),
          v = L.length * (G.hum[e.team] ? 1.5 : 1) * (e.type == 'palace' ? 1.3 : 1);
        if (L.length >= 2 && v > best && (A.mode != 'attack' || L.length >= 5 || G.hum[e.team])) {
          best = v;
          thr = L;
          at3 = e;
          help = 1;
        }
      }
    if (!help) A.helpT = G.t + 2;
  }
  const free = army.filter((a) => !a.ret);
  if (thr.length) {
    const near = free.filter((a) => A.mode != 'attack' || Math.hypot(a.x - ecx(at3), a.y - ecy(at3)) < 24),
      mineF =
        force(near, thr) +
        (help
          ? 0
          : force(
              near3(
                bs.filter((b) => BL[b.type].atk && b.done),
                ecx(at3),
                ecy(at3),
                9,
              ),
              thr,
            )),
      theirs = force(thr, near);
    if (A.mode == 'attack' && !help && near.length < free.length && theirs > mineF * 1.1) {
      A.mode = 'home';
    }
    if (!help && theirs > mineF * 1.7 && D >= 2 && workers.length && thr.length > 3) {
      if (!A.bell) {
        A.bell = G.t;
        ringBell(T);
      }
    }
    if (mineF > theirs * 0.55 || thr.length < 4 || near3(thr, hx, hy, 9).length) {
      const t = thr
        .slice()
        .sort((a, b) => Math.hypot(a.x - ecx(at3), a.y - ecy(at3)) - Math.hypot(b.x - ecx(at3), b.y - ecy(at3)));
      for (const a of near)
        if (a.st != 'attack' || !a.tgt || a.tgt.kind == 'b') {
          const q = t.find((e) => canHit(a, e));
          if (q) attack(a, q);
        }
    } else if (near.length)
      aiGo(
        near.filter((a) => a.st == 'idle'),
        hx + 1,
        hy + 2,
      );
    if (A.mode != 'attack') return;
  }
  if (A.bell && !A.threat && G.t - A.bell > 8) {
    A.bell = 0;
    unBell(T);
  }
  if (G.spire && foe(T, G.spire.team) && alive(G.spire.b) && free.length) {
    A.mode = 'attack';
    A.tgt = G.spire.b;
    A.since = A.since || G.t;
    A.all = 1;
    for (const a of free) if (a.st == 'idle') aiGo([a], ecx(G.spire.b), ecy(G.spire.b));
    return;
  }
  const main = free.filter((a) => !a.squad || !(a.squad > G.t));
  if (aiFriend(A, S, main)) return;
  if (A.mode == 'attack' && A.stage && alive(A.tgt)) {
    // wait at the gathering place until most of the army is there
    const [sx, sy] = A.stage,
      there = main.filter((a) => Math.hypot(a.x - sx, a.y - sy) < 7).length;
    if (there >= main.length * 0.75 || G.t - A.stageT > 32) {
      A.stage = null;
      A.since = G.t;
      aiGo(main, ecx(A.tgt), ecy(A.tgt));
    } else {
      const late = main.filter((a) => a.st == 'idle' && Math.hypot(a.x - sx, a.y - sy) >= 7);
      if (late.length) aiGo(late, sx, sy);
    }
    return;
  }
  if (A.mode == 'attack') {
    const tg = A.tgt;
    if (!alive(tg) || !main.length) {
      const nx = main.length ? aiTarget2(A, S, main[0].x, main[0].y) : null;
      if (!nx || main.length < 3) {
        A.mode = 'home';
        A.since = 0;
        aiGo(main, hx + 2, hy + 2);
        return;
      }
      A.tgt = nx;
      aiGo(main, ecx(nx), ecy(nx));
      return;
    }
    let mx = 0,
      my = 0;
    const front = main
      .slice()
      .sort((a, b) => Math.hypot(a.x - ecx(tg), a.y - ecy(tg)) - Math.hypot(b.x - ecx(tg), b.y - ecy(tg)))
      .slice(0, Math.ceil(main.length * 0.7));
    for (const a of front) {
      mx += a.x;
      my += a.y;
    }
    mx /= front.length;
    my /= front.length;
    const en = near3(fm.concat(foes.filter((e) => e.kind == 'b' && e.done && BL[e.type].atk)), mx, my, 9),
      us = near3(main, mx, my, 11);
    // D>=2 breaks off a losing fight and comes back stronger
    if (D >= 2 && en.length > 2 && !A.all) {
      const f = force(us, en),
        g = force(en, us);
      if (f < g * (D >= 3 ? 0.62 : 0.5)) {
        A.mode = 'home';
        A.wave++;
        A.lastAtk = G.t;
        for (const a of main) a.am = null;
        moveGroup(main, ...aiPt(hx + 2, hy + 2));
        return;
      }
    }
    if (!en.length) {
      const lag = main.filter((a) => Math.hypot(a.x - mx, a.y - my) > 11).length;
      for (const a of main)
        if (a.st == 'idle' && (lag < main.length * 0.4 || G.t - (A.since || 0) > 50)) aiGo([a], ecx(tg), ecy(tg));
    }
    // fresh troops from home march to the front together
    const far = main.filter((a) => a.st == 'idle' && Math.hypot(a.x - mx, a.y - my) > 14);
    if (far.length >= 3 || (far.length && G.t - (A.reT || 0) > 20)) {
      A.reT = G.t;
      aiGo(far, mx, my);
    }
    // siege goes for buildings, the rest covers
    const bl = near3(
      foes.filter((e) => e.kind == 'b'),
      mx,
      my,
      10,
    );
    if (bl.length)
      for (const a of main)
        if (
          (U[a.type].siege || a.type == 'elephant') &&
          (a.st == 'idle' || (a.st == 'attack' && a.tgt && a.tgt.kind == 'u' && U[a.type].siege))
        ) {
          const b = bl.sort((p, q) => (BL[q.type].atk ? 1 : 0) - (BL[p.type].atk ? 1 : 0) || dist(a, p) - dist(a, q))[0];
          attack(a, b);
        }
    return;
  }
  // at home: gather, take cities, raid, and decide when to march
  const rx = A.rx ?? (A.rx = 0),
    idle = main.filter((a) => a.st == 'idle');
  const tgt = aiTarget2(A, S, hx, hy);
  if (tgt) {
    const d = Math.hypot(ecx(tgt) - hx, ecy(tgt) - hy) || 1,
      px = hx + ((ecx(tgt) - hx) / d) * 6,
      py = hy + ((ecy(tgt) - hy) / d) * 6;
    for (const a of idle) if (Math.hypot(a.x - px, a.y - py) > 5) aiGo([a], px, py);
  }
  if (G.sites.length && D >= 2 && main.length >= 4 && !(A.siteT > G.t)) {
    const s = G.sites
      .filter((s) => !s.team || foe(T, s.team))
      .sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy))[0];
    if (s) {
      const gd = near3(fm, s.x, s.y, 7),
        sq = main.filter((a) => !U[a.type].siege && !U[a.type].air).slice(0, Math.max(3, Math.ceil(main.length * 0.4)));
      if (force(sq, gd) > force(gd, sq) * 1.2) {
        A.siteT = G.t + 30;
        for (const a of sq) a.squad = G.t + 34;
        aiGo(sq, s.x, s.y - 1.6);
      }
    }
  }
  // send the quickest pair of feet for a treasure
  if (G.relics.length && D >= 2 && idle.length > 1 && !(A.relT > G.t)) {
    const r = G.relics.slice().sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy))[0];
    if (Math.hypot(r.x - hx, r.y - hy) < (D >= 3 ? 45 : 28) && !near3(fm, r.x, r.y, 6).length) {
      const u = idle
        .filter((a) => !U[a.type].air && !U[a.type].siege && a.type != 'hero')
        .sort((a, b) => U[b.type].spd - U[a.type].spd || Math.hypot(a.x - r.x, a.y - r.y) - Math.hypot(b.x - r.x, b.y - r.y))[0];
      if (u) {
        A.relT = G.t + 40;
        u.squad = G.t + 45;
        moveGroup([u], r.x, r.y);
      }
    }
  }
  if (D >= 2 && P.raid && S.era >= 2 && G.t - A.raidT > 150 / P.raid) {
    const fast = main.filter((a) => ['rider', 'truck', 'heli'].includes(a.type));
    if (fast.length >= 3) {
      const tw = foes.filter(
        (e) =>
          e.type == 'worker' &&
          !e.gar &&
          !foes.some((t) => t.kind == 'b' && BL[t.type].atk && Math.hypot(ecx(t) - e.x, ecy(t) - e.y) < 8),
      );
      if (tw.length) {
        const v = tw[Math.floor(Math.random() * tw.length)];
        A.raidT = G.t;
        for (const a of fast.slice(0, 7)) {
          attack(a, v);
          a.am = [Math.round(v.x), Math.round(v.y)];
          a.squad = G.t + 40;
        }
      }
    }
  }
  if (!tgt || G.t < A.first * P.atk || (G.tide > 0.5 && S.era < 5) || main.length < [0, 6, 6, 5, 5][D]) return;
  const et = tgt.team,
    def = near3(fm, ecx(tgt), ecy(tgt), 16),
    tow = near3(
      foes.filter((e) => e.kind == 'b' && e.done && BL[e.type].atk),
      ecx(tgt),
      ecy(tgt),
      9,
    ),
    all = def.concat(tow),
    pal2 = G.ents.some(
      (e) =>
        ally(T, e.team) &&
        e.team != T &&
        G.ais[e.team] &&
        G.ais[e.team].mode == 'attack' &&
        G.ais[e.team].tgt &&
        G.ais[e.team].tgt.team == et,
    );
  const f = force(main, all),
    g = Math.max(
      force(all, main),
      force(
        foes.filter((e) => isMil(e) && e.team == et),
        main,
      ) * 0.8,
    ),
    full = S.pop >= G.popMax * 0.93,
    wait = G.t - A.lastAtk;
  if (f > g * A.ratio * (pal2 ? 0.6 : 1) * (wait > 260 ? 0.75 : 1) || (full && wait > 60) || (D == 1 && wait > 200)) {
    A.mode = 'attack';
    A.tgt = tgt;
    A.since = G.t;
    A.lastAtk = G.t;
    A.all = full ? 1 : 0;
    const d = Math.hypot(ecx(tgt) - hx, ecy(tgt) - hy) || 1,
      f = Math.max(0.25, Math.min(0.5, 12 / d));
    if (D >= 2 && d > 22) {
      A.stage = aiPt(hx + (ecx(tgt) - hx) * f, hy + (ecy(tgt) - hy) * f);
      A.stageT = G.t;
      aiGo(main, ...A.stage);
    } else aiGo(main, ecx(tgt), ecy(tgt));
  }
}
/* a computer ally follows its friends: it answers a marked place, and joins a human ally's attack */
function aiFriend(A, S, main) {
  const { T, D, hx, hy } = S;
  if (D < 2 || main.length < 3) return false;
  const P = G.ping;
  if (P && P.team != T && ally(T, P.team) && G.t - P.t < 4 && A.pingSeen !== P.t) {
    A.pingSeen = P.t;
    const foes = G.ents.filter((e) => foe(T, e.team) && isP(e.team) && Math.hypot(ecx(e) - P.x, ecy(e) - P.y) < 10),
      b = foes.filter((e) => e.kind == 'b').sort((a, c) => Math.hypot(ecx(a) - P.x, ecy(a) - P.y) - Math.hypot(ecx(c) - P.x, ecy(c) - P.y))[0];
    const go = b ? main : main.slice(0, Math.max(3, Math.ceil(main.length * 0.6)));
    A.mode = 'attack';
    A.stage = null;
    A.tgt = b || foes[0] || null;
    A.since = G.t;
    A.all = 1;
    aiGo(go, P.x, P.y);
    if (!A.tgt) {
      A.mode = 'home';
      A.lastAtk = G.t;
    }
    tell(P.team, ['feed', 'flag', pName(T) + ': on our way!']);
    return true;
  }
  if (A.mode == 'attack' || (A.joinT || 0) > G.t) return false;
  A.joinT = G.t + 5;
  // a human friend's soldiers fighting near an enemy building: go and help finish it
  for (const p of G.pl) {
    if (p.team == T || !G.hum[p.team] || !ally(T, p.team)) continue;
    const war = G.ents.filter((e) => e.team == p.team && isMil(e) && (e.st == 'attack' || e.am));
    if (war.length < 5) continue;
    let mx = 0,
      my = 0;
    for (const u of war) {
      mx += u.x;
      my += u.y;
    }
    mx /= war.length;
    my /= war.length;
    if (Math.hypot(mx - hx, my - hy) < 10) continue;
    const b = S.foes
      .filter((e) => e.kind == 'b' && !BL[e.type].wall && Math.hypot(ecx(e) - mx, ecy(e) - my) < 14)
      .sort((a, c) => Math.hypot(ecx(a) - mx, ecy(a) - my) - Math.hypot(ecx(c) - mx, ecy(c) - my))[0];
    if (!b) continue;
    A.mode = 'attack';
    A.stage = null;
    A.tgt = b;
    A.since = G.t;
    A.lastAtk = G.t;
    A.all = 0;
    aiGo(main, ecx(b), ecy(b));
    tell(p.team, ['feed', 'army', pName(T) + ' joins your attack']);
    return true;
  }
  return false;
}
const aiPt = (x, y) => {
  const a = Math.max(0, Math.min(G.n - 1, Math.round(x))),
    b = Math.max(0, Math.min(G.n - 1, Math.round(y)));
  return freeNear(a, b) || [a, b];
};
const aiGo = (L, x, y) => {
  if (L.length) {
    const [a, b] = aiPt(x, y);
    moveGroup(L, a, b, true);
  }
};
/* nearest and weakest enemy kingdom, then something exposed on its edge */
function aiTarget2(A, S, x, y) {
  if (A.tc && alive(A.tc) && G.t - A.tcT < 12) return A.tc;
  const by = {};
  for (const e of S.foes) (by[e.team] || (by[e.team] = [])).push(e);
  let best = null,
    bv = 1e9;
  for (const t in by) {
    const L = by[t],
      bs = L.filter((e) => e.kind == 'b' && !BL[e.type].wall);
    if (!bs.length) continue;
    const p = bs.find((e) => e.type == 'palace') || bs[0],
      d = Math.hypot(ecx(p) - x, ecy(p) - y),
      f = force(L.filter(isMil)),
      joint = Object.keys(G.ais).some((k) => G.ais[k] && +k != S.T && ally(S.T, +k) && G.ais[k].tgt && G.ais[k].tgt.team == +t)
        ? -18
        : 0,
      v = d + f * 0.12 + joint;
    if (v < bv) {
      bv = v;
      best = [bs, p];
    }
  }
  if (!best) return null;
  const [bs, p] = best;
  let pick = p;
  if (S.D >= 2 && A.wave % 3 != 2) {
    const s = bs
      .filter((b) => !BL[b.type].atk)
      .sort((a, b) => Math.hypot(ecx(a) - x, ecy(a) - y) - Math.hypot(ecx(b) - x, ecy(b) - y))[0];
    if (s && S.army.length < 22) pick = s;
  }
  A.tc = pick;
  A.tcT = G.t;
  return pick;
}

/* ---------- battlefield control ---------- */
function aiMicro(A) {
  const T = A.team,
    D = A.diff;
  let heal = null;
  const army = [],
    en = [];
  for (const e of G.ents) {
    if (e.team == T) {
      if (isMil(e)) army.push(e);
      else if (e.kind == 'b' && e.done && (e.type == 'hospital' || e.type == 'heal')) heal = e;
      else if (e.type == 'palace' && !heal) heal = e;
    } else if (e.kind == 'u' && !e.gar && foe(T, e.team)) en.push(e);
  }
  for (const a of army) {
    const d = U[a.type];
    if (a.type == 'hero' && !((a.roarT || 0) > G.t) && en.filter((e) => Math.hypot(e.x - a.x, e.y - a.y) < 3.3).length >= 4) roar(a);
    if (a.ret) {
      if (a.hp >= a.max * 0.8 || !heal || G.t - a.ret > 45) {
        a.ret = 0;
      } else if (a.st == 'idle' && Math.hypot(a.x - ecx(heal), a.y - ecy(heal)) > 4)
        moveGroup([a], ...aiPt(ecx(heal) + 2, ecy(heal) + 1));
      continue;
    }
    if (a.kite) {
      if (G.t >= a.kite) {
        a.kite = 0;
        if (alive(a.kt)) {
          const am = a.kam;
          attack(a, a.kt);
          a.am = am;
        }
      }
      continue;
    }
    if (a.st != 'attack') continue;
    const close = [];
    for (const e of en) {
      const q = Math.abs(e.x - a.x),
        w = Math.abs(e.y - a.y);
      if (q < d.rng + 2 && w < d.rng + 2) close.push(e);
    }
    if (!close.length) continue;
    // the wounded fall back only when there is somewhere to heal
    if (
      heal &&
      heal.type != 'palace' &&
      a.hp < a.max * 0.25 &&
      a.type != 'elephant' &&
      !U[a.type].veh &&
      Math.hypot(a.x - ecx(heal), a.y - ecy(heal)) < 40
    ) {
      a.ret = G.t;
      moveGroup([a], ...aiPt(ecx(heal) + 2, ecy(heal) + 1));
      continue;
    }
    // archers step back from swords while reloading
    if (D >= 2 && (a.type == 'archer' || (D >= 3 && U[a.type].ranged && !U[a.type].siege && !U[a.type].veh)) && a.cd > 0.7) {
      let m = null,
        md = 1.9;
      for (const e of close)
        if (!U[e.type].ranged && U[e.type].spd <= 1.7 && U[e.type].mil) {
          const q = Math.hypot(e.x - a.x, e.y - a.y);
          if (q < md) {
            md = q;
            m = e;
          }
        }
      if (m) {
        const q = md || 1,
          x = Math.round(a.x + ((a.x - m.x) / q) * 2),
          y = Math.round(a.y + ((a.y - m.y) / q) * 2);
        if (inb(x, y) && tileWalk(idx(x, y), T)) {
          const kt = a.tgt,
            am = a.am;
          order(a, { st: 'move', dest: [x, y] });
          a.kite = G.t + 0.7;
          a.kt = kt;
          a.kam = am;
          continue;
        }
      }
    }
    // focus the target we can kill soonest and counter best
    if (U[a.type].siege && a.tgt && a.tgt.kind == 'b') continue;
    let best = a.tgt,
      bv = -1e9;
    for (const e of close) {
      if (!canHit(a, e)) continue;
      const q = Math.hypot(e.x - a.x, e.y - a.y);
      if (q > d.rng + (d.ranged ? 0.6 : 1.2)) continue;
      const dm = d.atk * bonus(a, e),
        v =
          Math.min(1.5, dm / e.hp) * 2 +
          bonus(a, e) * 1.4 -
          e.hp / e.max +
          (U[e.type].ranged ? 0.5 : 0) +
          (U[e.type].siege ? 0.9 : 0) -
          q * (d.ranged ? 0.1 : 0.5) -
          (U[e.type].mil || e.type == 'demon' ? 0 : 1.2) +
          (e === a.tgt ? 0.35 : 0);
      if (v > bv) {
        bv = v;
        best = e;
      }
    }
    if (best && best !== a.tgt) {
      const am = a.am;
      attack(a, best);
      a.am = am;
    }
  }
}

export { mkAI, aiTick };
