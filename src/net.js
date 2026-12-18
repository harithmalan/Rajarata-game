import { rName, save, G, $, cam } from './core.js';
import { WORLDS, tideAt, rockFx } from './world.js';
import { renderRoom, netSay } from './lobby.js';
import { snd, frameIn } from './loop.js';
import { exec, bus, tellAll, runEv } from './cmd.js';
import { banner } from './ui.js';
import { AINAMES, startMatch, begin, updCritters } from './setup.js';
import { AMT } from './map.js';
import { b64, un64 } from './save.js';
import { sideVis, pName, unBell, idx, clampI, ecx, ecy, fire, inb, iso, sparkAt, updProj, chants } from './sim.js';
import { mkAI } from './ai.js';
import { U, BL, RES, ally, tcol, qT } from './data.js';
import { demo } from './demo.js';
import { show } from './screens.js';
import { endGame } from './rules.js';
import { groundReset, groundDirty } from './ground.js';
import { AUD } from './audio.js';
import { calcVis } from './vision.js';
import { ITEMS } from './deeds.js';

/* ---------- online play ----------
   No game server is needed. One player hosts: their device runs the match, checks every command
   and sends each player only what that player can see. Devices talk directly (WebRTC); the free
   PeerJS service is used only to introduce them to each other by room code.
   If a player lags or drops, the host lets an AI run their kingdom until they return. */
const NETV = 2,
  PRE = 'rajarata-v2-',
  LAG = 7000,
  SNAP = 0.125;
const NET = {
  role: null,
  code: '',
  pub: false,
  host: null,
  conn: null,
  lobby: null,
  cl: new Map(),
  team: 0,
  last: 0,
  ping: 0,
  acc: 0,
  pt: 0,
  retry: 0,
  lost: 0,
  closing: false,
  ver: 0,
};
const LOCAL = new URLSearchParams(location.search).get('net') == 'local'; // two tabs on one computer, for testing
const TOK = (() => {
  try {
    let t = sessionStorage.getItem('rajarata.tok');
    if (!t) {
      t = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('rajarata.tok', t);
    }
    return t;
  } catch (e) {
    return Math.random().toString(36).slice(2);
  }
})();

/* ---------- transport ---------- */
function wrap(raw) {
  const k = {
    on: null,
    closed: null,
    open: true,
    parts: new Map(),
    pn: 0,
    send(o) {
      if (!k.open) return;
      const s = JSON.stringify(o);
      try {
        if (s.length < 12000) raw.send(s);
        else {
          const n = Math.ceil(s.length / 12000),
            id = ++k.pn;
          for (let i = 0; i < n; i++) raw.send('~' + id + '~' + i + '~' + n + '~' + s.slice(i * 12000, (i + 1) * 12000));
        }
      } catch (e) {}
    },
    recv(s) {
      if (typeof s != 'string') return;
      try {
        if (s[0] == '~') {
          const [, id, i, n] = s.split('~', 4),
            body = s.slice(id.length + i.length + n.length + 4),
            N = +n;
          if (!(N > 0 && N < 400)) return;
          let p = k.parts.get(id);
          if (!p) {
            if (k.parts.size > 20) k.parts.clear();
            k.parts.set(id, (p = { a: [], c: 0 }));
          }
          if (p.a[+i] == null) {
            p.a[+i] = body;
            p.c++;
          }
          if (p.c < N) return;
          k.parts.delete(id);
          s = p.a.join('');
        }
        if (k.on) k.on(JSON.parse(s));
      } catch (e) {
        console.warn('bad message', e);
      }
    },
    end() {
      if (k.open) {
        k.open = false;
        if (k.closed) k.closed();
      }
    },
    busy: () => (raw.busy ? raw.busy() : 0),
    close() {
      raw.close();
      k.end();
    },
  };
  return k;
}
const loadPeer = () => import('peerjs').then((m) => m.Peer);
async function openHost(code, onConn) {
  if (LOCAL) {
    const ch = new BroadcastChannel('rj' + code),
      me2 = new Map();
    const taken = await new Promise((r) => {
      const t = setTimeout(() => r(false), 250);
      ch.onmessage = (e) => {
        if (e.data.k == 'iam') {
          clearTimeout(t);
          r(true);
        }
      };
      ch.postMessage({ k: 'who' });
    });
    if (taken) {
      ch.close();
      throw { type: 'unavailable-id' };
    }
    ch.onmessage = (e) => {
      const d = e.data;
      if (d.k == 'who') ch.postMessage({ k: 'iam' });
      else if (d.k == 'join') {
        const k = wrap({
          send: (s) => ch.postMessage({ k: 'h', to: d.from, s }),
          close: () => {
            ch.postMessage({ k: 'x', to: d.from });
            me2.delete(d.from);
          },
        });
        me2.set(d.from, k);
        ch.postMessage({ k: 'ok', to: d.from });
        onConn(k);
      } else if (d.k == 'g' && me2.has(d.from)) me2.get(d.from).recv(d.s);
      else if (d.k == 'gx' && me2.has(d.from)) {
        me2.get(d.from).end();
        me2.delete(d.from);
      }
    };
    return { close: () => ch.close() };
  }
  const Peer = await loadPeer();
  return new Promise((res, rej) => {
    const p = new Peer(PRE + code, { debug: 0 });
    let ok = false;
    const to = setTimeout(() => {
      if (!ok) {
        p.destroy();
        rej({ type: 'timeout' });
      }
    }, 15000);
    p.on('open', () => {
      if (ok) return;
      ok = true;
      clearTimeout(to);
      res({ close: () => p.destroy() });
    });
    p.on('connection', (d) => {
      d.on('open', () => onConn(wrapDC(d)));
    });
    p.on('disconnected', () => {
      if (ok && !p.destroyed)
        setTimeout(() => {
          try {
            if (!p.destroyed) p.reconnect();
          } catch (e) {}
        }, 2000);
    });
    p.on('error', (e) => {
      if (!ok) {
        clearTimeout(to);
        p.destroy();
        rej(e);
      }
    });
  });
}
function wrapDC(d) {
  const k = wrap({
    send: (s) => d.send(s),
    close: () => d.close(),
    busy: () => (d.dataChannel ? d.dataChannel.bufferedAmount : 0),
  });
  d.on('data', (s) => k.recv(s));
  d.on('close', () => k.end());
  d.on('error', () => k.end());
  if (d.peerConnection)
    d.peerConnection.addEventListener('connectionstatechange', () => {
      if (d.peerConnection.connectionState == 'failed') k.end();
    });
  return k;
}
async function openGuest(code) {
  if (LOCAL) {
    const ch = new BroadcastChannel('rj' + code),
      id = Math.random().toString(36).slice(2);
    return new Promise((res, rej) => {
      const to = setTimeout(() => {
        ch.close();
        rej({ type: 'peer-unavailable' });
      }, 500);
      const k = wrap({
        send: (s) => ch.postMessage({ k: 'g', from: id, s }),
        close: () => {
          ch.postMessage({ k: 'gx', from: id });
          ch.close();
        },
      });
      ch.onmessage = (e) => {
        const d = e.data;
        if (d.to != id) return;
        if (d.k == 'ok') {
          clearTimeout(to);
          res(k);
        } else if (d.k == 'h') k.recv(d.s);
        else if (d.k == 'x') k.end();
      };
      ch.postMessage({ k: 'join', from: id });
    });
  }
  const Peer = await loadPeer();
  return new Promise((res, rej) => {
    const p = new Peer({ debug: 0 });
    let ok = false;
    const fail = (e) => {
        if (ok) return;
        ok = true;
        clearTimeout(to);
        p.destroy();
        rej(e);
      },
      to = setTimeout(() => fail({ type: 'timeout' }), 15000);
    p.on('open', () => {
      const d = p.connect(PRE + code, { reliable: true, serialization: 'raw' });
      d.on('open', () => {
        if (ok) return;
        ok = true;
        clearTimeout(to);
        const k = wrapDC(d),
          cl0 = k.close;
        k.close = () => {
          cl0();
          p.destroy();
        };
        res(k);
      });
    });
    p.on('error', fail);
  });
}
const netErr = (e) =>
  ({
    'peer-unavailable': 'No room with that code',
    'unavailable-id': 'That room code is in use',
    timeout: 'Could not connect. Check the internet and try again',
    network: 'No connection to the meeting service',
    'browser-incompatible': 'This browser cannot play online',
  })[e && e.type] || 'Could not connect';

/* ---------- rooms ---------- */
const newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
const slot = (i, side) => ({ ctl: i ? 'open' : 'host', name: i ? '' : rName(), side, diff: 3, tok: i ? null : TOK });
async function hostRoom(pub, code) {
  leaveRoom();
  for (let k = 0; k < 4; k++) {
    const id = code || newCode();
    try {
      NET.ver++;
      const v = NET.ver,
        h = await openHost(id, onGuest);
      if (v != NET.ver) {
        h.close();
        return false;
      }
      Object.assign(NET, { role: 'host', code: id, pub: !!pub, host: h, team: 1, closing: false });
      NET.lobby = {
        code: id,
        pub: !!pub,
        mt: WORLDS[save.map] ? save.map : 'lanka',
        slots: [slot(0, 1), slot(1, 1), slot(2, 2), slot(3, 2)],
        on: false,
      };
      lobbyChanged();
      return true;
    } catch (e) {
      if (!e || e.type != 'unavailable-id' || code) throw e;
    }
  }
  throw { type: 'unavailable-id' };
}
function lobbyChanged() {
  if (NET.role == 'host')
    for (const c2 of NET.cl.values())
      c2.k.send({ t: 'lobby', l: pubLobby(), you: NET.lobby.slots.findIndex((s) => s.tok == c2.tok) });
  renderRoom();
}
const pubLobby = () => ({
  ...NET.lobby,
  slots: NET.lobby.slots.map((s) => ({ ctl: s.ctl, name: s.name, side: s.side, diff: s.diff, away: s.away })),
});
function onGuest(k) {
  const c2 = { k, tok: null, name: '', last: performance.now(), team: 0, n: 0, nt: 0, ping: 0 };
  k.on = (m) => {
    c2.last = performance.now();
    if (m.t == 'hi') {
      if (m.v != NETV) {
        k.send({ t: 'no', m: 'Please refresh: the game was updated' });
        return;
      }
      c2.tok = String(m.tok).slice(0, 40);
      c2.name =
        String(m.name || 'Player')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 16) || 'Player';
      const L = NET.lobby;
      if (!L) return;
      const old = NET.cl.get(c2.tok);
      if (old && old !== c2) {
        old.dup = 1;
        old.k.close();
      }
      let s = L.slots.find((s) => s.tok == c2.tok);
      if (L.on) {
        if (!s) {
          k.send({ t: 'no', m: 'That match has already started' });
          return;
        }
        NET.cl.set(c2.tok, c2);
        c2.team = L.slots.indexOf(s) + 1;
        joinMatch(c2);
        return;
      }
      if (!s) {
        s = L.slots.find((s) => s.ctl == 'open');
        if (!s) {
          k.send({ t: 'no', m: 'That room is full' });
          return;
        }
        Object.assign(s, { ctl: 'human', tok: c2.tok });
      }
      s.name = c2.name;
      s.away = 0;
      NET.cl.set(c2.tok, c2);
      snd(720, 0.08);
      lobbyChanged();
      return;
    }
    if (!c2.tok || NET.cl.get(c2.tok) !== c2) return;
    if (m.t == 'ping') {
      c2.ping = +m.p || 0;
      k.send({ t: 'pong', at: m.at });
      return;
    }
    if (m.t == 'seat' && !NET.lobby.on) {
      const L = NET.lobby,
        a = L.slots.findIndex((s) => s.tok == c2.tok),
        b = L.slots[m.i];
      if (a > 0 && b && b.ctl == 'open') {
        b.ctl = 'human';
        b.tok = c2.tok;
        b.name = c2.name;
        Object.assign(L.slots[a], { ctl: 'open', tok: null, name: '' });
        lobbyChanged();
      }
      return;
    }
    if (m.t == 'bye') {
      dropGuest(c2, true);
      return;
    }
    if (m.t == 'cmd' && G && G.mp && NET.lobby.on && c2.team) {
      const now = performance.now();
      if (now - c2.nt > 1000) {
        c2.nt = now;
        c2.n = 0;
      }
      if (++c2.n > 40) return;
      if (!c2.ai)
        try {
          exec(c2.team, m.c);
        } catch (e) {
          console.warn('command refused', e);
        }
    }
  };
  k.closed = () => {
    if (!c2.dup) dropGuest(c2, false);
  };
  setTimeout(() => {
    if (!c2.tok) k.close();
  }, 8000);
}
function dropGuest(c2, left) {
  const L = NET.lobby;
  if (!L || !c2.tok || NET.cl.get(c2.tok) !== c2) return;
  const s = L.slots.find((s) => s.tok == c2.tok);
  if (L.on) {
    c2.gone = 1;
    c2.left = left;
    takeOver(c2, left ? 'left' : 'lost connection');
  } else {
    NET.cl.delete(c2.tok);
    if (s) Object.assign(s, { ctl: 'open', tok: null, name: '' });
    lobbyChanged();
  }
}
async function joinRoom(code) {
  leaveRoom();
  NET.ver++;
  const v = NET.ver;
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const k = await openGuest(code);
  if (v != NET.ver) {
    k.close();
    return false;
  }
  return new Promise((res, rej) => {
    let done = false;
    const to = setTimeout(() => {
      if (!done) {
        done = true;
        k.close();
        rej({ type: 'timeout' });
      }
    }, 8000);
    NET.closing = false;
    NET.conn = k;
    NET.code = code;
    k.on = (m) => {
      NET.last = performance.now();
      if (!done) {
        if (m.t == 'no') {
          done = true;
          clearTimeout(to);
          NET.conn = null;
          k.close();
          rej({ type: 'no', msg: m.m });
          return;
        }
        if (m.t == 'lobby' || m.t == 'start') {
          done = true;
          clearTimeout(to);
          NET.role = 'guest';
          res(true);
        }
      }
      onHost(m);
    };
    k.closed = () => hostLost();
    k.send({ t: 'hi', v: NETV, tok: TOK, name: rName() });
  });
}
/* meet a stranger: walk a short list of public rooms, join the first with a free seat or open the next one */
async function quickMatch() {
  for (let i = 1; i <= 9; i++) {
    const code = 'PUB' + i;
    for (let z = 0; z < 2; z++) {
      try {
        if (await joinRoom(code)) return true;
        return false;
      } catch (e) {
        if (e.type == 'no') break;
        if (e.type != 'peer-unavailable') throw e;
        try {
          return await hostRoom(true, code);
        } catch (e2) {
          if (e2.type != 'unavailable-id') throw e2;
        }
      }
    }
  }
  throw { type: 'no', msg: 'All public rooms are busy. Create your own room' };
}
function leaveRoom() {
  NET.ver++;
  NET.closing = true;
  if (NET.role == 'host') {
    for (const c2 of NET.cl.values()) {
      c2.dup = 1;
      c2.k.send({ t: 'bye' });
      const k = c2.k;
      setTimeout(() => k.close(), 300);
    }
    const h = NET.host;
    if (h) setTimeout(() => h.close(), 400);
  } else if (NET.conn) {
    const k = NET.conn;
    k.closed = null;
    k.send({ t: 'bye' });
    setTimeout(() => k.close(), 300);
  }
  NET.cl = new Map();
  Object.assign(NET, { role: null, host: null, conn: null, lobby: null, lost: 0, code: '' });
  for (const b of ['tell', 'shot', 'died', 'end', 'fx', 'send']) bus[b] = null;
  $('#netmsg').hidden = true;
}

/* ---------- host: run the match ---------- */
const teamMap = (t, P2) => (t == P2 ? 1 : t == 1 ? P2 : t);
function hostStart() {
  const L = NET.lobby;
  if (!L) return;
  const act = L.slots.filter((s) => s.ctl != 'closed');
  if (new Set(act.map((s) => s.side)).size < 2) {
    banner('flag', 'Put players on at least two teams', 1);
    return;
  }
  const taken = new Set();
  L.slots.forEach((s, i) => {
    if (s.ctl == 'open') s.ctl = 'ai';
    if (s.ctl == 'ai') {
      let k = i * 4 + 1,
        nm;
      do nm = AINAMES[k++ % AINAMES.length];
      while (taken.has(nm));
      taken.add(nm);
      s.name = nm;
    }
  });
  L.on = true;
  L.slots = L.slots.filter((s) => s.ctl != 'closed');
  for (const c2 of NET.cl.values()) c2.team = L.slots.findIndex((s) => s.tok == c2.tok) + 1;
  NET.cfg = {
    mt: L.mt,
    seed: 1000 + Math.floor(Math.random() * 9000),
    rot: Math.floor(Math.random() * 4),
    diff: 3,
    mp: 1,
    pl: L.slots.map((s, i) => ({
      team: i + 1,
      name: s.name,
      ctl: s.ctl == 'host' ? 'me' : s.ctl == 'human' ? 'remote' : 'ai',
      side: s.side,
      diff: s.diff,
      col: i + 1,
    })),
  };
  startMatch(NET.cfg);
  hookHost();
  begin();
  for (const c2 of NET.cl.values()) joinMatch(c2);
}
const clOf = (t) => {
  for (const c2 of NET.cl.values()) if (c2.team == t && !c2.gone) return c2;
  return null;
};
function hookHost() {
  bus.tell = (t, L) => {
    const c2 = clOf(t);
    if (c2 && c2.sent) c2.q.push(...L);
  };
  bus.shot = (u, t) => {
    for (const c2 of NET.cl.values())
      if (c2.sent && !c2.gone && u.id != null && c2.sent.has(u.id) && c2.sh.length < 90) c2.sh.push([u.id, t.id]);
  };
  bus.died = (e) => {
    for (const c2 of NET.cl.values()) if (c2.sent && c2.sent.has(e.id)) c2.dead.push(e.id);
  };
  bus.fx = (k, d) => {
    for (const c2 of NET.cl.values()) if (c2.sent) c2.q.push(['fx', k, d]);
  };
  bus.end = (side, why) => {
    for (const c2 of NET.cl.values()) {
      if (c2.gone || !c2.sent) continue;
      snapTo(c2);
      c2.k.send({ t: 'end', side, why, st: G.stats[c2.team] });
    }
  };
}
function joinMatch(c2) {
  const P2 = c2.team,
    cfg = {
      ...NET.cfg,
      client: 1,
      pl: NET.cfg.pl.map((p) => ({ ...p, team: teamMap(p.team, P2), ctl: p.team == P2 ? 'me' : p.ctl == 'ai' ? 'ai' : 'human' })),
    };
  Object.assign(c2, { sent: new Map(), q: [], sh: [], dead: [], meta: '', tc: G.tlog.length, gone: 0, left: 0 });
  c2.k.send({
    t: 'start',
    cfg,
    tt: G.tiles.map((t) => t.t).join(''),
    ta: G.tiles.map((t, i) => (t.amt > 0 && t.amt < AMT[t.t] ? [i, Math.round(t.amt)] : 0)).filter(Boolean),
    ex: b64(packBits(sideVis(G.side[P2]).exp)),
    gt: G.t,
  });
  if (c2.ai || G.ais[P2]) giveBack(c2);
}
const packBits = (a) => {
    const o = new Uint8Array(Math.ceil(a.length / 8));
    for (let i = 0; i < a.length; i++) if (a[i]) o[i >> 3] |= 1 << (i & 7);
    return o;
  },
  unBits = (o, a) => {
    for (let i = 0; i < a.length; i++) a[i] = (o[i >> 3] >> (i & 7)) & 1;
  };
function takeOver(c2, why) {
  if (c2.ai || !G || !G.mp || G.over) return;
  c2.ai = 1;
  const A = mkAI(c2.team, 3);
  A.mult = 1;
  A.pers = 'balanced';
  A.first = Math.max(A.first, G.t > 200 ? 0 : 200);
  G.ais[c2.team] = A;
  const p = G.pl.find((p) => p.team == c2.team);
  if (p) p.ai = 1;
  tellAll(() => [['feed', 'user', pName(c2.team) + ' ' + why + '. AI takes over', 'bad']]);
}
function giveBack(c2) {
  c2.ai = 0;
  G.ais[c2.team] = null;
  unBell(c2.team);
  const p = G.pl.find((p) => p.team == c2.team);
  if (p) p.ai = 0;
  tellAll(() => [['feed', 'user', pName(c2.team) + ' is back in command']]);
}
/* the host can also hand a seat to the AI, or give it back */
function toggleAI(t) {
  for (const c2 of NET.cl.values())
    if (c2.team == t) {
      if (c2.ai) {
        if (!c2.gone) {
          c2.hold = 0;
          giveBack(c2);
        }
      } else {
        c2.hold = 1;
        takeOver(c2, 'is resting');
      }
      return;
    }
}

const UT = Object.keys(U),
  BT = Object.keys(BL),
  SL = ['idle', 'move', 'attack', 'gather', 'build', 'gar', 'gargo'],
  CT = ['', 'food', 'wood', 'stone', 'gem'],
  STN = ['agg', 'def', 'hold'];
function encE(e, P2) {
  const own = e.team == P2,
    T = teamMap(e.team, P2);
  if (e.kind == 'u') {
    const mv = e.st == 'move' || (e.path && e.path.length) ? 1 : 0;
    return [
      e.id,
      T,
      UT.indexOf(e.type),
      Math.round(e.x * 32),
      Math.round(e.y * 32),
      Math.ceil(e.hp),
      Math.round(e.max),
      SL.indexOf(e.st),
      (e.face > 0 ? 1 : 0) |
        (e.fem ? 2 : 0) |
        (mv ? 4 : 0) |
        (e.sick > 0 ? 8 : 0) |
        (e.gar ? 16 : 0) |
        (e.ph == 'work' ? 32 : 0) |
        (e.ph == 'ret' ? 64 : 0) |
        (STN.indexOf(e.stance) << 7) |
        ((e.rank || 0) << 9) |
        (e.stun > G.t ? 2048 : 0),
      e.carry > 0 ? Math.ceil(e.carry / (own ? 1 : 10)) : 0,
      CT.indexOf(e.ctype || ''),
      own ? (e.gar ? e.gar.id : e.job && e.job.b && e.st == 'gather' ? e.job.b.id : 0) : 0,
    ];
  }
  const q = own ? e.queue.map((x) => x) : [];
  return [
    e.id,
    T,
    100 + BT.indexOf(e.type),
    e.tx,
    e.ty,
    Math.ceil(e.hp),
    Math.round(e.max),
    Math.round(e.prog * 100),
    e.lv,
    (e.done ? 1 : 0) | (e.dance ? 2 : 0) | (e.healing ? 4 : 0),
    q,
    own && q.length ? Math.round(e.qt * 4) / 4 : 0,
    own && e.rally ? [e.rally.x, e.rally.y] : 0,
    e.repT ? e.repT.id : 0,
  ];
}
function snapTo(c2) {
  const P2 = c2.team,
    S = G.side[P2],
    V = sideVis(S),
    up = [],
    rm = [],
    seen = new Set();
  for (const e of G.ents) {
    const al = G.side[e.team] == S;
    if (!al) {
      if (e.gar) continue;
      if (e.kind == 'b' ? !V.exp[idx(e.tx, e.ty)] : !V.vis[idx(clampI(e.x), clampI(e.y))]) continue;
      // a building under fog stays as it was last seen
      if (
        e.kind == 'b' &&
        c2.sent.has(e.id) &&
        !V.vis[idx(Math.min(G.n - 1, Math.round(ecx(e))), Math.min(G.n - 1, Math.round(ecy(e))))]
      ) {
        seen.add(e.id);
        continue;
      }
    }
    seen.add(e.id);
    const a = encE(e, P2),
      s = JSON.stringify(a);
    if (c2.sent.get(e.id) !== s) {
      c2.sent.set(e.id, s);
      up.push(a);
    }
  }
  for (const id of c2.sent.keys())
    if (!seen.has(id)) {
      c2.sent.delete(id);
      if (!c2.dead.includes(id)) rm.push(id);
    }
  const re = (a) => a.map((_, i) => a[teamMap(i, P2)]),
    R = G.res[P2],
    B = G.buff[P2],
    meta = {
      r: RES.map((k) => Math.floor(R[k])),
      era: re(G.era),
      tech: G.tech[P2],
      mk: G.mk[P2],
      bf: Object.fromEntries(Object.entries(B).map(([k, v]) => [k, Math.round(v)])),
      bl: re(G.bless),
      rain: G.rain > 0 ? Math.ceil(G.rain) : 0,
      sp: G.spire ? [teamMap(G.spire.team, P2), Math.ceil(G.spire.t), G.spire.b.id] : 0,
      si: G.sites.map((s) => [teamMap(s.team, P2), +s.p.toFixed(1), teamMap(s.by, P2)]),
      vw: G.volW || 0,
      it: G.items[P2],
      rl: G.relics.filter((r) => V.exp[idx(r.x, r.y)]).map((r) => [r.x, r.y]),
      pl: G.pl.map((p) => [teamMap(p.team, P2), p.ai || p.ctl == 'ai' ? 1 : 0, p.out || 0]),
      g: RES.map((k) => Math.floor(G.stats[P2].gath[k])),
    },
    ms = JSON.stringify(meta);
  const m = { t: 's', g: +G.t.toFixed(2) };
  if (up.length) m.e = up;
  if (rm.length) m.x = rm;
  if (c2.dead.length) m.d = c2.dead;
  if (c2.sh.length) m.f = c2.sh;
  if (c2.q.length) m.q = c2.q;
  if (ms !== c2.meta) {
    c2.meta = ms;
    m.m = meta;
  }
  if (c2.tc < G.tlog.length) {
    const I = new Set(G.tlog.slice(c2.tc));
    c2.tc = G.tlog.length;
    m.l = [...I].map((i) => [i, G.tiles[i].t, Math.round(G.tiles[i].amt)]);
  }
  c2.dead = [];
  c2.sh = [];
  c2.q = [];
  c2.k.send(m);
}
function netTick(rdt) {
  if (!NET.role) return;
  const now = performance.now();
  if (NET.role == 'host') {
    if (NET.lobby && !NET.lobby.on) for (const c2 of [...NET.cl.values()]) if (now - c2.last > 12000) dropGuest(c2, false);
    if (!G || !G.mp || !NET.lobby || !NET.lobby.on || G.over) return;
    for (const c2 of NET.cl.values()) {
      const lag = now - c2.last > LAG;
      if (!c2.gone && !c2.hold) {
        if (lag && !c2.ai) takeOver(c2, 'is lagging');
        else if (!lag && c2.ai) giveBack(c2);
      }
    }
    NET.acc += rdt;
    if (NET.acc >= SNAP) {
      NET.acc = 0;
      for (const c2 of NET.cl.values()) if (c2.sent && !c2.gone && c2.k.busy() < 400000 && now - c2.last < 30000) snapTo(c2);
    }
  } else {
    NET.pt -= rdt;
    if (NET.pt <= 0 && NET.conn) {
      NET.pt = 1;
      NET.conn.send({ t: 'ping', at: now, p: NET.ping });
    }
    if (G && G.client && !G.over) {
      const quiet = now - NET.last > 3000;
      $('#netmsg').hidden = !quiet;
      if (quiet) {
        $('#netmsg span').textContent = NET.lost ? 'Connection lost. Coming back…' : 'Waiting for the host…';
        if (now - NET.last > 9000) hostLost();
      }
    }
  }
}

/* ---------- guest ---------- */
/* never trust text or numbers that come from another device */
const num = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v || 0)));
const cleanLobby = (l) => ({
  code: String(l.code).replace(/\W/g, '').slice(0, 8),
  pub: !!l.pub,
  mt: Object.hasOwn(WORLDS, l.mt) ? l.mt : 'lanka',
  on: !!l.on,
  slots: l.slots.slice(0, 8).map((s) => ({
    ctl: ['open', 'ai', 'host', 'human'].includes(s.ctl) ? s.ctl : 'open',
    name: String(s.name || '').slice(0, 20),
    side: num(s.side, 1, 8),
    diff: num(s.diff, 1, 4),
  })),
});
function onHost(m) {
  if (m.t == 'pong') {
    NET.ping = Math.round(performance.now() - m.at);
    return;
  }
  if (m.t == 'lobby') {
    const fresh = !NET.lobby;
    NET.lobby = cleanLobby(m.l);
    NET.you = m.you;
    if (G && G.client && G.over) {
      NET.back = 1;
      return;
    }
    if (fresh || !$('#s-room').hidden || (G && G.demo)) renderRoom();
    return;
  }
  if (m.t == 'no') {
    leaveRoom();
    demo();
    show('online');
    netSay(m.m, 1);
    return;
  }
  if (m.t == 'bye') {
    const was = G && G.client && !G.over;
    leaveRoom();
    if (was) {
      demo();
    }
    if (was || !$('#s-room').hidden) {
      show('online');
      netSay('The host closed the room', 1);
    }
    return;
  }
  if (m.t == 'start') {
    clientStart(m);
    return;
  }
  if (!G || !G.client) return;
  if (m.t == 's') applySnap(m);
  else if (m.t == 'end' && !G.over) {
    Object.assign(G.stat, m.st);
    endGame(m.side == G.side[1], m.why);
  }
}
async function hostLost() {
  if (NET.closing || NET.role != 'guest' || NET.lost) return;
  const code = NET.code;
  NET.lost = 1;
  const inGame = G && G.client && !G.over;
  const v = NET.ver;
  if (NET.conn) {
    const k = NET.conn;
    k.closed = null;
    k.close();
    NET.conn = null;
  }
  for (let i = 0; i < 8 && v == NET.ver; i++) {
    try {
      const k = await openGuest(code);
      if (v != NET.ver) {
        k.close();
        return;
      }
      NET.conn = k;
      NET.last = performance.now();
      k.on = (m) => {
        NET.last = performance.now();
        onHost(m);
      };
      k.closed = () => hostLost();
      NET.lost = 0;
      k.send({ t: 'hi', v: NETV, tok: TOK, name: rName() });
      return;
    } catch (e) {
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
  if (v != NET.ver) return;
  leaveRoom();
  if (inGame) demo();
  show('online');
  netSay('The host has gone. The match cannot continue', 1);
}
let CM = new Map();
function clientStart(m) {
  const keep = G && G.client && !G.over ? [cam.x, cam.y, cam.z] : null;
  startMatch(m.cfg);
  G.client = 1;
  G.mp = true;
  CM = new Map();
  bus.send = (c2) => {
    if (NET.conn) NET.conn.send({ t: 'cmd', c: c2 });
  };
  for (let i = 0; i < G.N; i++) {
    G.tiles[i].t = m.tt[i];
    G.tiles[i].amt = AMT[m.tt[i]] || 0;
  }
  for (const [i, a] of m.ta) G.tiles[i].amt = a;
  unBits(un64(m.ex), G.exp);
  G.t = m.gt;
  G.tide = G.opt.mt == 'setu' ? tideAt(G.t) : 0;
  groundReset();
  G.fresh = 1;
  G.keep = keep;
}
function applySnap(m) {
  const now = performance.now(),
    quiet = G.fresh;
  G.t = Math.abs(G.t - m.g) > 0.6 ? m.g : G.t + (m.g - G.t) * 0.2;
  if (m.l)
    for (const [i, t, a] of m.l) {
      const q = G.tiles[i];
      if (q.t != t) {
        q.t = t;
        groundDirty(q.x, q.y);
      }
      q.amt = a;
    }
  if (m.d)
    for (const id of m.d) {
      const e = CM.get(id);
      if (e) {
        if (!quiet) deathFx(e);
        dropE(e);
      }
    }
  if (m.x)
    for (const id of m.x) {
      const e = CM.get(id);
      if (e) dropE(e);
    }
  if (m.e) for (const a of m.e) putE(a, now, quiet);
  if (m.m) {
    const q = m.m;
    RES.forEach((k, i) => {
      G.res[1][k] = q.r[i];
      G.stat.gath[k] = q.g[i];
    });
    G.era = q.era;
    G.tech[1] = q.tech;
    G.mk[1] = q.mk;
    G.buff[1] = q.bf;
    G.bless = q.bl;
    G.rain = q.rain;
    G.volW = q.vw;
    G.items[1] = (q.it || []).filter((k) => Object.hasOwn(ITEMS, k));
    G.relics = (q.rl || []).map(([x, y]) => ({ x: num(x, 0, G.n - 1), y: num(y, 0, G.n - 1) }));
    G.spire = q.sp ? { team: q.sp[0], t: q.sp[1], b: CM.get(q.sp[2]) } : null;
    q.si.forEach((s, i) => {
      if (G.sites[i]) [G.sites[i].team, G.sites[i].p, G.sites[i].by] = s;
    });
    for (const [t, ai, out] of q.pl) {
      const p = G.pl.find((p) => p.team == t);
      if (p) {
        p.ai = ai;
        p.out = out;
      }
    }
  }
  if (m.f && !quiet)
    for (const [a, b] of m.f) {
      const u = CM.get(a),
        t = CM.get(b);
      if (u && t) {
        u.lunge = 1;
        u.aimT = t;
        fire(u, t, 0);
      }
    }
  if (m.q) for (const q of m.q) runEv(q);
  if (G.fresh && m.e) {
    G.fresh = 0;
    const k = G.keep;
    begin();
    if (k) {
      cam.x = k[0];
      cam.y = k[1];
      cam.z = k[2];
    }
  }
}
function putE(a, now, quiet) {
  const id = a[0];
  let e = CM.get(id);
  if (a[2] < 100) {
    const x = a[3] / 32,
      y = a[4] / 32;
    if (!e) {
      e = { id, kind: 'u', team: a[1], type: UT[a[2]], x, y, hp: a[5], cd: 0, anim: Math.random() * 6, lunge: 0, rep: 0 };
      CM.set(id, e);
      G.ents.push(e);
    }
    if (!quiet) hurtFx(e, e.hp - a[5]);
    e.hp = a[5];
    e.max = a[6];
    e.st = SL[a[7]];
    const f = a[8];
    e.face = f & 1 ? 1 : -1;
    e.fem = !!(f & 2);
    e.mv = f & 4;
    e.path = f & 4 ? [[0, 0]] : null;
    e.sick = f & 8 ? 9 : 0;
    e.ph = f & 32 ? 'work' : f & 64 ? 'ret' : 'go';
    e.stance = STN[(f >> 7) & 3];
    e.rank = (f >> 9) & 3;
    e.stun = f & 2048 ? 1e9 : 0;
    e.carry = a[9];
    e.ctype = CT[a[10]] || null;
    const o = a[11] ? CM.get(a[11]) : null;
    e.gar = f & 16 ? o || {} : null;
    e.job = o && !(f & 16) ? { k: 'prod', b: o } : null;
    const jump = Math.hypot(x - e.x, y - e.y) > 4;
    e.x0 = jump ? x : e.x;
    e.y0 = jump ? y : e.y;
    e.x1 = x;
    e.y1 = y;
    e.t0 = now;
    return;
  }
  const type = BT[a[2] - 100];
  if (!e) {
    e = {
      id,
      kind: 'b',
      team: a[1],
      type,
      tx: a[3],
      ty: a[4],
      s: BL[type].s,
      hp: a[5],
      queue: [],
      qt: 0,
      cd: 0,
      anim: Math.random() * 6,
    };
    CM.set(id, e);
    G.ents.push(e);
    for (let y = e.ty; y < e.ty + e.s; y++) for (let x = e.tx; x < e.tx + e.s; x++) if (inb(x, y)) G.occ[idx(x, y)] = e;
  }
  if (!quiet) hurtFx(e, e.hp - a[5]);
  e.hp = a[5];
  e.max = a[6];
  e.prog = a[7] / 100;
  e.lv = a[8];
  e.done = !!(a[9] & 1);
  e.dance = a[9] & 2 ? 1 : 0;
  e.healing = a[9] & 4 ? 1 : 0;
  e.queue = a[10];
  if (Math.abs(e.qt - a[11]) > 1 || !a[10].length) e.qt = a[11];
  e.rally = a[12] ? { x: a[12][0], y: a[12][1] } : null;
  e.repT = a[13] ? CM.get(a[13]) : null;
}
function dropE(e) {
  e.dead = 1;
  CM.delete(e.id);
  const i = G.ents.indexOf(e);
  if (i >= 0) G.ents.splice(i, 1);
  if (e.kind == 'b')
    for (let y = e.ty; y < e.ty + e.s; y++)
      for (let x = e.tx; x < e.tx + e.s; x++) if (inb(x, y) && G.occ[idx(x, y)] === e) G.occ[idx(x, y)] = null;
  if (G.sel.includes(e)) G.sel = G.sel.filter((x) => x !== e);
}
function hurtFx(t, dm) {
  if (dm < 2) return;
  const [ix, iy] = iso(ecx(t), ecy(t));
  G.fx.push({
    k: 'num',
    x: ix + (Math.random() - 0.5) * 12,
    y: iy - (t.kind == 'b' ? 44 : 30),
    vx: 0,
    vy: -22,
    l: 0.8,
    txt: Math.round(dm),
    c: ally(1, t.team) ? '#ff8a7a' : '#ffe08a',
  });
}
function deathFx(t) {
  const [ix, iy] = iso(ecx(t), ecy(t));
  if (t.kind == 'b') {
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
    snd(90, 0.35, 'sawtooth', 0.05);
  } else {
    G.fx.push({ k: 'die', x: ix, y: iy, l: 1, c: tcol(t.team) });
    if (U[t.type].veh || U[t.type].air) AUD.boom();
  }
}
/* between two messages the guest glides units along and plays the same effects */
function clientTick(dt) {
  const now = performance.now();
  G.t += dt;
  if (G.opt.mt == 'setu') G.tide = tideAt(G.t);
  for (const e of G.ents) {
    if (e.lunge > 0) e.lunge -= dt * 4;
    if (e.kind == 'u') {
      if (e.t0) {
        const k = Math.min(1, (now - e.t0) / (SNAP * 1000 * 1.25));
        e.x = e.x0 + (e.x1 - e.x0) * k;
        e.y = e.y0 + (e.y1 - e.y0) * k;
      }
      const air = U[e.type].air;
      if (air) e.anim += dt * 20;
      else if (e.mv) e.anim += dt * 10;
      else if ((e.ph == 'work' && e.st == 'gather') || e.st == 'build') e.anim += dt * 8;
      else e.anim = 0;
    } else if (e.queue.length) {
      e.qt = Math.min(qT(e.queue[0]), e.qt + dt);
    } else if (e.repT && Math.random() < dt) sparkAt(e.repT);
  }
  if (G.spire) G.spire.t -= dt;
  if (G.rain > 0) G.rain -= dt;
  G.proj = G.proj.filter((p) => updProj(p, dt));
  updCritters(dt);
  chants();
  if (G.rocks)
    G.rocks = G.rocks.filter((k) => {
      if (G.t < k.t) return true;
      rockFx(k);
      return false;
    });
  G.vt = (G.vt || 0) - dt;
  if (G.vt <= 0) {
    G.vt = 0.25;
    calcVis();
  }
}

/* keep hosting while the host looks at another tab */
let hb = null;
function heartbeat(on) {
  if (on && !hb) {
    try {
      hb = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' })));
      hb.onmessage = () => {
        if (document.hidden && G && G.mp) frameIn(performance.now(), true);
      };
    } catch (e) {}
  } else if (!on && hb) {
    hb.terminate();
    hb = null;
  }
}

export { NET, netErr, slot, hostRoom, lobbyChanged, joinRoom, quickMatch, leaveRoom, teamMap, hostStart, toggleAI, netTick, clientTick, heartbeat };
