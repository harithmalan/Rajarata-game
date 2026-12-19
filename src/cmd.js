import { G } from './core.js';
import {
  MAXP,
  U,
  BL,
  eraOK,
  TECH,
  ERAS,
  canUp,
  upCost,
  upTime,
  RITS,
  qCost,
  MKB,
  RES,
  ally,
  RNAME,
  foe,
  canHit,
} from './data.js';
import { feed, banner, renderSel } from './ui.js';
import { snd } from './loop.js';
import { AUD } from './audio.js';
import {
  WT,
  stopU,
  idx,
  kill,
  afford,
  pay,
  addB,
  buildOrder,
  hasB,
  trade,
  ringBell,
  ungar,
  pName,
  sideVis,
  visT,
  attack,
  moveGroup,
  gatherB,
  nearestRes,
  gatherTile,
  garCount,
  garCap,
  garrison,
  set_WT,
} from './sim.js';
import { RESOF } from './map.js';
import { canPlace } from './place.js';
import { wallLine } from './input.js';
import { useItem, buyItem, ITEMS, heroBusy, roar, roarFx, festStart } from './deeds.js';

/* ---------- messages to players ----------
   The simulation never talks to the screen directly. It tells a team what happened:
   team 1 is the player on this device, other human teams get it over the network. */
const bus = { tell: null, shot: null, died: null, end: null, fx: null, send: null };
function tell(team, ...L) {
  if (G.demo || !G.hum[team]) return;
  L = L.filter(Boolean);
  if (!L.length) return;
  if (team == 1) L.forEach(runEv);
  else if (bus.tell) bus.tell(team, L);
}
function tellAll(f) {
  if (G.demo) return;
  for (let t = 1; t <= MAXP; t++) if (G.hum[t]) tell(t, ...f(t));
}
function runEv([k, ...a]) {
  if (k == 'feed') feed(...a);
  else if (k == 'banner') banner(...a);
  else if (k == 'snd') snd(...a);
  else if (k == 'aud') {
    if (typeof AUD[a[0]] == 'function') AUD[a[0]](...a.slice(1));
  } else if (k == 'alert') {
    G.lastHitT = G.t;
    G.alertAt = a;
  } else if (k == 'sel') renderSel(true);
  else if (k == 'map') G.exp.fill(1);
  else if (k == 'roar') roarFx(...a);
  else if (k == 'fest') festStart(...a);
  else if (k == 'fx' && a[0] == 'rocks' && G.client) G.rocks = a[1].map(([x, y, t]) => ({ x: +x, y: +y, t: +t }));
}

/* ---------- player commands ----------
   Everything a player can do is one small message. Offline it runs at once; online the
   host checks it first, so a player can only ever move their own kingdom. */
function issue(cmd) {
  if (G.client) {
    if (bus.send) bus.send(cmd);
  } else exec(1, cmd);
}
const int = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v || 0)));
function exec(T, m) {
  if (!G || G.over || !m) return;
  const n = G.n,
    ent = (id) => (id ? G.ents.find((e) => e.id == id) : null);
  const units = () => {
    const S = new Set(m.u || []);
    return G.ents.filter((e) => e.kind == 'u' && e.team == T && S.has(e.id) && !e.gar);
  };
  const own = () => {
    const b = ent(m.b);
    return b && b.team == T && b.kind == 'b' && b.done ? b : null;
  };
  set_WT(T);
  switch (m.c) {
    case 'go': {
      let L = units();
      const x = int(m.x, 0, n - 1),
        y = int(m.y, 0, n - 1);
      if (m.q) {
        const busy = L.filter((u) => u.st != 'idle');
        for (const u of busy) {
          if (!u.wq) u.wq = [];
          if (u.wq.length < 8) u.wq.push({ x, y, e: +m.e || 0, am: m.am ? 1 : 0 });
        }
        L = L.filter((u) => u.st == 'idle');
      } else if (!m.k) for (const u of L) u.wq = null;
      for (const u of L) u.auto = 0;
      return exGo(T, L, x, y, ent(m.e), m.am);
    }
    case 'item':
      if (Object.hasOwn(ITEMS, m.k)) useItem(T, m.k);
      return;
    case 'buy':
      if (Object.hasOwn(ITEMS, m.k) && hasB(T, 'market')) buyItem(T, m.k);
      return;
    case 'roar': {
      const u = units().find((u) => u.type == 'hero');
      if (u) roar(u);
      return;
    }
    case 'explore':
      for (const u of units())
        if (U[u.type].scout) {
          u.wq = null;
          stopU(u);
          u.auto = 'scout';
        }
      return;
    case 'stop':
      for (const u of units())
        if (!U[u.type].naval) {
          u.wq = null;
          u.auto = 0;
          stopU(u);
        }
      return;
    case 'stance':
      if (!['agg', 'def', 'hold'].includes(m.v)) return;
      for (const u of units())
        if (U[u.type].mil) {
          u.stance = m.v;
          u.post = [Math.round(u.x), Math.round(u.y)];
        }
      return;
    case 'rally': {
      const b = own(),
        e = ent(m.e);
      if (!b || !BL[b.type].train) return;
      const x = int(m.x, 0, n - 1),
        y = int(m.y, 0, n - 1),
        i = idx(x, y);
      b.rally = { x, y, e: e && e.team == T ? e : null, i: RESOF[G.tiles[i].t] ? i : null };
      return;
    }
    case 'place': {
      const k = m.k,
        d = BL[k];
      if (!d || !Object.hasOwn(BL, k)) return;
      const x = int(m.x, 0, n - 1),
        y = int(m.y, 0, n - 1);
      if (k == 'gate') {
        const o = G.occ[idx(x, y)];
        if (o && o.type == 'wall' && o.team == T) kill(o, null);
      }
      if (!canPlace(T, k, x, y)) {
        tell(T, ['banner', d.icon, 'Can’t build here', 1]);
        return;
      }
      if (!afford(T, d.cost)) return;
      pay(T, d.cost);
      const b = addB(T, k, x, y, false);
      for (const w of units()) if (w.type == 'worker') buildOrder(w, b);
      return;
    }
    case 'walls': {
      const made = [],
        ws = units().filter((u) => u.type == 'worker');
      for (const [x, y] of wallLine(
        m.p.map((v) => int(v, 0, n - 1)),
        m.q.map((v) => int(v, 0, n - 1)),
      )) {
        if (!canPlace(T, 'wall', x, y)) continue;
        if (!afford(T, BL.wall.cost)) break;
        pay(T, BL.wall.cost);
        made.push(addB(T, 'wall', x, y, false));
      }
      if (made.length)
        for (const w of ws) {
          let best = made[0],
            bd = 1e9;
          for (const q of made) {
            const d = Math.hypot(q.tx - w.x, q.ty - w.y);
            if (d < bd) {
              bd = d;
              best = q;
            }
          }
          buildOrder(w, best);
        }
      return;
    }
    case 'train': {
      const b = own(),
        d = U[m.k];
      if (!b || !d || !(BL[b.type].train || []).includes(m.k) || !eraOK(T, d) || b.queue.length >= 5 || !afford(T, d.cost))
        return;
      if (m.k == 'hero' && heroBusy(T)) return;
      pay(T, d.cost);
      b.queue.push({ u: m.k });
      return;
    }
    case 'tech': {
      const b = own(),
        d = TECH[m.k];
      if (
        !b ||
        !d ||
        !(BL[b.type].tech || []).includes(m.k) ||
        !eraOK(T, d) ||
        G.tech[T][m.k] ||
        G.ents.some((e) => e.team == T && e.queue && e.queue.some((q) => q.tech == m.k)) ||
        !afford(T, d.cost)
      )
        return;
      pay(T, d.cost);
      b.queue.push({ tech: m.k });
      return;
    }
    case 'era': {
      const b = own(),
        e = G.era[T] + 1;
      if (
        !b ||
        b.type != 'palace' ||
        e > 6 ||
        G.ents.some((x) => x.team == T && x.queue && x.queue.some((q) => q.era)) ||
        !afford(T, ERAS[e].cost)
      )
        return;
      pay(T, ERAS[e].cost);
      b.queue.push({ era: e });
      return;
    }
    case 'up': {
      const b = own();
      if (!b || !canUp(b) || b.queue.some((q) => q.up)) return;
      const c2 = upCost(b);
      if (!afford(T, c2)) return;
      pay(T, c2);
      b.queue.push({ up: b.lv + 1, t: upTime(b), c: c2 });
      return;
    }
    case 'rit': {
      const b = own(),
        r = RITS[m.k];
      if (!b || !r || !Object.hasOwn(RITS, m.k) || !eraOK(T, r) || !afford(T, r.cost)) return;
      if (r.at ? b.type != r.at || b.queue.length >= 5 || b.queue.some((q) => q.rit) : !BL[b.type].rit || b.queue.length) return;
      pay(T, r.cost);
      b.queue.push({ rit: m.k });
      return;
    }
    case 'cancel': {
      const b = own(),
        i = int(m.i, 0, 9);
      if (!b || !b.queue[i]) return;
      const q = b.queue.splice(i, 1)[0];
      if (i == 0) b.qt = 0;
      pay(T, qCost(q), -1);
      return;
    }
    case 'trade':
      if (Object.hasOwn(MKB, m.k) && hasB(T, 'market')) trade(T, m.k, !!m.buy);
      return;
    case 'bell': {
      const k = ringBell(T);
      tell(T, ['aud', 'alarm'], ['banner', 'bell', k ? k + ' villagers take shelter' : 'No room inside', !k]);
      return;
    }
    case 'ungar': {
      const b = own();
      if (b) for (const u of G.ents.filter((x) => x.team == T && (x.gar === b || x.garB === b))) ungar(u);
      return;
    }
    case 'gift': {
      const t = int(m.t, 1, MAXP),
        k = m.k;
      if (t == T || !RES.includes(k) || !ally(T, t) || !G.pl.some((p) => p.team == t) || G.res[T][k] < 100) return;
      G.res[T][k] -= 100;
      G.res[t][k] += 100;
      tell(t, ['feed', k, pName(T) + ' sent you 100 ' + RNAME[k].toLowerCase()]);
      tell(T, ['feed', k, 'Sent 100 ' + RNAME[k].toLowerCase() + ' to ' + pName(t)]);
      return;
    }
    case 'say': {
      const s = String(m.s || '').slice(0, 80);
      if (s) tellAll((h) => (m.all || ally(h, T) ? [['feed', 'user', pName(T) + ': ' + s]] : []));
      return;
    }
    case 'del': {
      // a ruler may pull down their own buildings and send their own people away
      let n = 0;
      for (const u of units().slice(0, 80))
        if (U[u.type] && u.type != 'demon') {
          kill(u, null);
          n++;
        }
      const S = new Set((m.b || []).slice(0, 40));
      for (const b of G.ents.filter((e) => e.kind == 'b' && e.team == T && S.has(e.id))) {
        if (!b.done) pay(T, BL[b.type].cost, -Math.max(0, 1 - (b.prog || 0)) * 0.8);
        kill(b, null);
        n++;
      }
      if (n) tell(T, ['feed', 'trash', n == 1 ? 'Destroyed' : n + ' destroyed']);
      return;
    }
    case 'ping': {
      const x = int(m.x, 0, n - 1),
        y = int(m.y, 0, n - 1);
      G.ping = { x, y, t: G.t, team: T };
      tellAll((h) =>
        ally(h, T)
          ? [
              ['alert', x, y],
              ['feed', 'flag', pName(T) + ' marked a place'],
              ['snd', 880, 0.12, 'sine', 0.06],
            ]
          : [],
      );
      return;
    }
  }
}
function exGo(T, units, tx, ty, e, am) {
  if (!units.length) return;
  const n = G.n,
    ti = idx(tx, ty),
    tile = G.tiles[ti],
    V = sideVis(G.side[T]);
  units = units.filter((u) => !U[u.type].naval);
  if (!units.length) return;
  if (e && foe(T, e.team)) {
    if (!visT(T, e)) return;
    const can = units.filter((u) => canHit(u, e));
    for (const u of can) attack(u, e);
    const rest = units.filter((u) => !can.includes(u));
    if (rest.length) moveGroup(rest, tx, ty);
    if (!can.length) tell(T, ['banner', 'heli', 'Only ranged units and towers can hit aircraft', 1]);
    return;
  }
  const workers = units.filter((u) => u.type == 'worker'),
    others = units.filter((u) => u.type != 'worker');
  let used = false;
  if (workers.length && e && e.kind == 'b' && ally(T, e.team)) {
    const mine = e.team == T;
    if (!e.done) {
      for (const w of workers) buildOrder(w, e);
      used = true;
    } else if (mine && (e.type == 'paddy' || BL[e.type].prod)) {
      let k = 0;
      for (const w of workers) if (gatherB(w, e)) k++;
      used = k > 0;
      for (const w of workers) if (w.st != 'gather' || !w.job || w.job.b !== e) moveGroup([w], tx, ty);
    } else if (mine && BL[e.type].drop && workers.some((w) => w.carry > 0)) {
      for (const w of workers) {
        const ri = w.carry > 0 ? nearestRes(w.ctype, w.x, w.y) : -1;
        if (ri >= 0) {
          gatherTile(w, ri);
          w.ph = 'ret';
        } else moveGroup([w], tx, ty);
      }
      used = true;
    } else if (e.hp < e.max) {
      for (const w of workers) buildOrder(w, e);
      e.rep = 1;
      used = true;
      tell(T, ['feed', 'hammer', 'Repairing']);
    } else if (mine && BL[e.type].gar) {
      for (const w of workers) if (garCount(e) < garCap(e)) garrison(w, e);
      used = true;
    }
  }
  if (!used && workers.length && RESOF[tile.t] && V.exp[ti]) {
    for (const w of workers) gatherTile(w, ti);
    used = true;
  }
  if (!used && workers.length) moveGroup(workers, tx, ty);
  if (others.length) moveGroup(others, tx, ty, am && !(e && ally(T, e.team)));
}

export { bus, tell, tellAll, runEv, issue, exec };
