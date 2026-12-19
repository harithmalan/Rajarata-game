import { $, $$, ic, esc, G, cam } from './core.js';
import { show, prevMap } from './screens.js';
import {
  netErr,
  hostRoom,
  quickMatch,
  joinRoom,
  NET,
  lobbyChanged,
  slot,
  hostStart,
  leaveRoom,
  teamMap,
  toggleAI,
} from './net.js';
import { WORLDS } from './world.js';
import { snd } from './loop.js';
import { PAL, ally, tcol, ROMAN, RES, RNAME } from './data.js';
import { SIZES } from './setup.js';
import { banner, flashRes } from './ui.js';
import { issue, bus } from './cmd.js';
import { w2t } from './input.js';
import { demo } from './demo.js';

/* ---------- online menu, room and player list ---------- */
const DIFN = ['', 'Easy', 'Normal', 'Hard', 'Expert'],
  SIDEN = ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
function netSay(t, bad) {
  const e = $('#on-msg');
  e.textContent = t || '';
  e.classList.toggle('bad', !!bad);
}
let busy = false;
async function netDo(msg, f) {
  if (busy) return;
  busy = true;
  netSay(msg);
  $$('#s-online .btn').forEach((b) => (b.disabled = true));
  try {
    if (await f()) show('room');
    else netSay('');
  } catch (e) {
    console.warn('online', (e && e.type) || e);
    netSay((e && e.msg) || netErr(e), 1);
  } finally {
    busy = false;
    $$('#s-online .btn').forEach((b) => (b.disabled = false));
  }
}
$('#on-create').onclick = () => netDo('Opening a room…', () => hostRoom(false));
$('#on-quick').onclick = () => netDo('Looking for players…', () => quickMatch());
const doJoin = () => {
  const v = $('#on-code').value.trim();
  if (v.length < 4) {
    netSay('Type the room code first', 1);
    $('#on-code').focus();
    return;
  }
  netDo('Joining…', () => joinRoom(v));
};
$('#on-join').onclick = doJoin;
$('#on-code').onkeydown = (e) => {
  e.stopPropagation();
  if (e.key == 'Enter') doJoin();
};
$('#on-code').onkeyup = (e) => e.stopPropagation();
$('#on-code').oninput = (e) => {
  e.target.value = e.target.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
};

function renderRoom() {
  const L = NET.lobby;
  if (!L) return;
  const host = NET.role == 'host',
    mine = host ? 0 : NET.you;
  $('#rm-code').textContent = L.code;
  $('#rm-kind').textContent = L.pub ? 'Public room' : 'Room code';
  $('#rm-maps').innerHTML = Object.entries(WORLDS)
    .map(
      ([k, w]) =>
        `<button class="mp pn ${k == L.mt ? 'on' : ''}" data-rm="${k}" ${host ? '' : 'disabled'}><canvas></canvas>${w.name}<small>${w.sub}</small></button>`,
    )
    .join('');
  $$('[data-rm]').forEach((b) => {
    prevMap(b.querySelector('canvas'), b.dataset.rm, Math.max(2, L.slots.filter((s) => s.ctl != 'closed').length));
    b.onclick = () => {
      if (!host) return;
      L.mt = b.dataset.rm;
      snd(480, 0.04);
      lobbyChanged();
    };
  });
  $('#rm-size').hidden = !host;
  const sides = L.slots.map((s) => s.side),
    A = sides.filter((v) => v == 1).length,
    B = sides.filter((v) => v == 2).length,
    now = sides.length > 2 && new Set(sides).size == sides.length ? 'ffa' : A == B && A + B == sides.length ? A + 'v' + B : '';
  $$('#rm-size [data-z]').forEach((b) => b.classList.toggle('on', b.dataset.z == now));
  $('#rm-slots').innerHTML = L.slots
    .map((s, i) => {
      const human = s.ctl == 'host' || s.ctl == 'human';
      return `<div class="slot pn ${i == mine ? 'me' : ''} ${s.ctl}"><i class="dot" style="background:${PAL[i + 1]}"></i><button class="who" data-seat="${i}" ${human || (!host && s.ctl != 'open') ? 'disabled' : ''}>${ic(human ? (s.ctl == 'host' ? 'crown' : 'user') : s.ctl == 'ai' ? 'bolt' : 'plus')}<span>${human ? esc(s.name) + (i == mine ? ' (you)' : '') : s.ctl == 'ai' ? 'AI · ' + DIFN[s.diff] : host ? 'Waiting for a player' : 'Open seat: tap to sit here'}</span></button><button class="side s${s.side}" data-side="${i}" ${host ? '' : 'disabled'} title="Team">Team ${SIDEN[s.side]}</button>${host && i ? `<button class="xs" data-kick="${i}" title="Remove seat">${ic('x')}</button>` : '<span class="xs"></span>'}</div>`;
    })
    .join('');
  $$('[data-seat]').forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.seat,
          s = L.slots[i];
        snd(480, 0.04);
        if (!host) {
          if (s.ctl == 'open') NET.conn.send({ t: 'seat', i });
          return;
        }
        // host: open seat > AI easy..expert > open seat
        if (s.ctl == 'open') {
          s.ctl = 'ai';
          s.diff = 2;
        } else if (s.ctl == 'ai') {
          if (s.diff < 4) s.diff++;
          else s.ctl = 'open';
        }
        lobbyChanged();
      }),
  );
  $$('[data-side]').forEach(
    (b) =>
      (b.onclick = () => {
        if (!host) return;
        const s = L.slots[+b.dataset.side];
        s.side = (s.side % Math.min(8, L.slots.length)) + 1;
        snd(480, 0.04);
        lobbyChanged();
      }),
  );
  $$('[data-kick]').forEach(
    (b) =>
      (b.onclick = () => {
        const s = L.slots[+b.dataset.kick];
        if (L.slots.length <= 2 && s.ctl != 'human') return;
        for (const c2 of NET.cl.values())
          if (s.tok && c2.tok == s.tok) {
            c2.k.send({ t: 'no', m: 'The host removed you from the room' });
            NET.cl.delete(c2.tok);
            c2.dup = 1;
            setTimeout(() => c2.k.close(), 300);
          }
        if (s.ctl == 'human') Object.assign(s, { ctl: 'open', tok: null, name: '' });
        else L.slots.splice(+b.dataset.kick, 1);
        snd(300, 0.04);
        lobbyChanged();
      }),
  );
  $('#rm-add').hidden = !host || L.slots.length >= 8;
  $('#rm-go').hidden = !host;
  const free = L.slots.filter((s) => s.ctl == 'open').length;
  $('#rm-note').textContent = host
    ? free
      ? `${free} empty ${free > 1 ? 'seats' : 'seat'}: AI will play ${free > 1 ? 'them' : 'it'} if you start now`
      : 'Everyone is ready'
    : 'Waiting for the host to start';
}
$('#rm-add').onclick = () => {
  const L = NET.lobby;
  if (!L || L.slots.length >= 8) return;
  const a = L.slots.filter((s) => s.side == 1).length,
    b = L.slots.filter((s) => s.side == 2).length;
  L.slots.push({ ...slot(1, a <= b ? 1 : 2) });
  snd(520, 0.04);
  lobbyChanged();
};
$$('#rm-size [data-z]').forEach(
  (b) =>
    (b.onclick = () => {
      const L = NET.lobby,
        Z = SIZES[b.dataset.z];
      if (!L || NET.role != 'host') return;
      const ppl = L.slots.filter((s) => s.ctl == 'host' || s.ctl == 'human');
      if (ppl.length > Z.n) {
        banner('user', 'Too many players for that size', 1);
        $('#rm-note').textContent = 'Too many players in the room for that size';
        return;
      }
      const rest = L.slots.filter((s) => s.ctl == 'ai');
      L.slots = [...ppl, ...rest].slice(0, Z.n);
      while (L.slots.length < Z.n) L.slots.push(slot(1, 1));
      // seat people so that friends spread over the teams in turn
      L.slots.forEach((s, i) => {
        s.side = b.dataset.z == 'ffa' ? i + 1 : (i % 2) + 1;
      });
      snd(520, 0.04);
      lobbyChanged();
    }),
);
$('#rm-go').onclick = () => {
  snd(620, 0.06);
  hostStart();
};
$('#rm-back').onclick = () => {
  leaveRoom();
  show('online');
  netSay('');
};
const roomLink = () => {
  const u = new URL(location.href);
  u.hash = '';
  u.searchParams.set('room', NET.code);
  return u.href;
};
$('#rm-share').onclick = async () => {
  const url = roomLink(),
    b = $('#rm-share span');
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches)
      await navigator.share({ title: 'Rajarata', text: 'Join my kingdom in Rajarata. Room ' + NET.code, url });
    else {
      await navigator.clipboard.writeText(url);
      b.textContent = 'Link copied';
      setTimeout(() => (b.textContent = 'Invite friends'), 2000);
    }
  } catch (e) {
    if (e && e.name != 'AbortError') {
      b.textContent = 'Code: ' + NET.code;
    }
  }
};
/* opened from an invite link */
const invite = () => {
  const p = new URLSearchParams(location.search).get('room');
  if (!p) return false;
  const u = new URL(location.href);
  u.searchParams.delete('room');
  history.replaceState(null, '', u);
  show('online');
  $('#on-code').value = p
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  doJoin();
  return true;
};

/* ---------- player list during a match ---------- */
let pplOpen = false,
  pplSig = '';
$('#b-ppl').onclick = () => {
  pplOpen = !pplOpen;
  pplSig = '';
  updPpl();
  snd(460, 0.04);
};
const SAYS = ['Attack together!', 'Help my city!', 'Send food please', 'Well played!', 'Defend the spire!'];
function updPpl() {
  const many = G && !G.demo && G.pl.length && (G.mp || G.pl.length > 2);
  $('#b-ppl').hidden = !many;
  const el = $('#ppl');
  if (!many || !pplOpen) {
    el.hidden = true;
    pplSig = '';
    return;
  }
  const host = NET.role == 'host',
    ping = (t) => {
      for (const c2 of NET.cl.values()) if (c2.team == t) return c2.gone ? 'away' : c2.ping ? c2.ping + ' ms' : '';
      return '';
    };
  const P2 = G.pl.slice().sort((a, b) => a.side - b.side || a.team - b.team),
    sig = JSON.stringify(P2.map((p) => [p.team, p.ai, p.out, G.era[p.team], host ? ping(p.team) : 0]));
  el.hidden = false;
  if (sig == pplSig) return;
  pplSig = sig;
  el.innerHTML =
    P2.map((p) => {
      const fr = ally(1, p.team) && p.team != 1,
        ai = p.ctl == 'ai' || p.ai;
      return `<div class="pr ${p.out ? 'out' : ''}"><i class="dot" style="background:${tcol(p.team)}"></i><b>${esc(p.name)}</b><small>Team ${SIDEN[p.side] || p.side} · ${ROMAN[G.era[p.team]]}${ai ? ' · AI' : ''}${host && p.ctl == 'remote' && !ai && ping(p.team) ? ' · ' + ping(p.team) : ''}</small>${host && p.ctl == 'remote' ? `<button class="xs" data-tai="${p.team}" title="${p.ai ? 'Give control back' : 'Let AI play this seat'}">${ic(p.ai ? 'user' : 'bolt')}</button>` : ''}${fr && !p.out ? `<span class="gifts">${RES.map((k) => `<button class="xs c-${k}" data-gift="${p.team}:${k}" title="Send 100 ${RNAME[k]}">${ic(k)}</button>`).join('')}</span>` : ''}</div>`;
    }).join('') +
    (G.mp
      ? `<div class="says">${SAYS.map((s, i) => `<button data-say="${i}">${s}</button>`).join('')}<button data-ping="1">${ic('flag')}Mark this place</button></div>`
      : G.pl.some((p) => p.team != 1 && ally(1, p.team))
        ? `<div class="says"><button data-ping="1">${ic('flag')}Mark the middle of the screen for your allies</button></div>`
        : '');
  el.querySelectorAll('[data-gift]').forEach(
    (b) =>
      (b.onclick = () => {
        const [t, k] = b.dataset.gift.split(':');
        if (G.res[1][k] < 100) {
          flashRes({ [k]: 100 });
          snd(140);
          return;
        }
        issue({ c: 'gift', t: NET.role == 'guest' ? teamMap(+t, NET.you + 1) : +t, k });
        snd(620, 0.05);
      }),
  );
  el.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => issue({ c: 'say', s: SAYS[+b.dataset.say] })));
  const pg = el.querySelector('[data-ping]');
  if (pg)
    pg.onclick = () => {
      const [x, y] = w2t(cam.x, cam.y);
      issue({ c: 'ping', x: Math.round(x), y: Math.round(y) });
    };
  el.querySelectorAll('[data-tai]').forEach(
    (b) =>
      (b.onclick = () => {
        toggleAI(+b.dataset.tai);
        pplSig = '';
        updPpl();
      }),
  );
}

function roomAgain() {
  const L = NET.lobby;
  if (!L || !NET.role) {
    demo();
    show('online');
    netSay('The room has closed', 1);
    return;
  }
  if (NET.role == 'host' && L.on) {
    L.on = false;
    for (const s of L.slots)
      if (s.ctl == 'human') {
        const c2 = NET.cl.get(s.tok);
        if (!c2 || c2.gone || performance.now() - c2.last > 5000) {
          NET.cl.delete(s.tok);
          Object.assign(s, { ctl: 'open', tok: null, name: '' });
        }
      }
    for (const c2 of NET.cl.values()) {
      c2.sent = null;
      c2.ai = 0;
      c2.hold = 0;
    }
    for (const b of ['tell', 'shot', 'died', 'end', 'fx']) bus[b] = null;
    lobbyChanged();
  }
  demo();
  show('room');
}

export { SIDEN, netSay, renderRoom, invite, updPpl, roomAgain };
