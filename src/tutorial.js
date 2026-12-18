import { iso, freeNear, spawnAt, moveGroup } from './sim.js';
import { cam, W, H, rTitle, rName, G, $, ic, me, persistP } from './core.js';
import { canPlace } from './place.js';
import { BL, alive } from './data.js';
import { RESOF } from './map.js';
import { AUD } from './audio.js';
import { demoing, newGame, setupBase, begin, set_demoing } from './setup.js';
import { snd } from './loop.js';
import { confetti } from './screens.js';
import { banner } from './ui.js';
import { demo } from './demo.js';
import { face } from './guide.js';

/* ---------- tutorial ---------- */
const t2s = (x, y) => {
  const [ix, iy] = iso(x, y);
  return [(ix - cam.x) * cam.z + W / 2, (iy - cam.y) * cam.z + H / 2];
};
let TUT = null,
  lastPT = 'mouse';
addEventListener(
  'pointerdown',
  (e) => {
    lastPT = e.pointerType || 'mouse';
  },
  true,
);
const cmdV = () => (lastPT == 'mouse' ? 'right-click' : 'tap');
const hon = () => rTitle() + ' ' + rName();
const tCount = (t) => G.ents.filter((e) => e.team == 1 && e.type == t).length;
const tFind = (t, f = () => true) => G.ents.find((e) => e.team == 1 && e.type == t && f(e));
const tPal = () => tFind('palace');
const selHas = (t) => G.sel.some((e) => e.type == t && e.team == 1);
function tGrove() {
  const p = tPal();
  let best = -1,
    bd = 1e9;
  for (const t of G.tiles)
    if (t.t == 'b' && t.amt > 0) {
      const d = Math.hypot(t.x - p.tx, t.y - p.ty);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
  return best && best.x != null ? best : null;
}
function tSpot(k) {
  const p = tPal();
  for (let r = 3; r < 10; r++)
    for (let i = 0; i < r * 8; i++) {
      const a = (i / (r * 8)) * 6.283 + 0.4,
        x = Math.round(p.tx + Math.cos(a) * r),
        y = Math.round(p.ty + Math.sin(a) * r);
      if (canPlace(1, k, x, y, false, 1)) return { x, y, s: BL[k].s };
    }
  return null;
}
const TS = [
  { m: 'bow', t: () => `Ayubowan, ${hon()}! I tell the stories of this land. I have sung of a hundred kings, and now it is your turn. Let me show you how to rule.`, tap: 1 },
  { m: 'smile', t: () => 'This is your palace, the heart of the kingdom. Your villagers live and work around it.', tap: 1, e: tPal, cam: 1 },
  {
    m: 'look',
    t: () => 'Tap a villager to choose them.',
    e: () => tFind('worker', (w) => w.st == 'idle') || tFind('worker'),
    until: () => selHas('worker'),
  },
  {
    t: () => 'Villagers build everything. Tap the Home button.',
    need: 'worker',
    el: '#cmds [data-c="b:house"]',
    until: () => G.place == 'house' || TUT.n0.house < tCount('house'),
  },
  {
    m: 'look',
    t: () => 'Now tap the glowing ground near the palace to place your home.',
    w: () => TUT.spot || (TUT.spot = tSpot('house')),
    until: () => TUT.n0.house < tCount('house'),
    back: () => (G.place != 'house' && TUT.n0.house >= tCount('house') ? 3 : 0),
  },
  {
    m: 'smile',
    t: () => 'Your villager is building it. Every home lets 6 more people live in your kingdom.',
    e: () => G.ents.filter((e) => e.team == 1 && e.type == 'house').pop(),
    until: () => G.ents.filter((e) => e.team == 1 && e.type == 'house' && e.done).length > TUT.hd0,
  },
  {
    m: 'worry',
    t: () => `Our people need food. Now ${cmdV()} the banana grove to gather.`,
    need: 'worker',
    w: () => {
      const g = tGrove();
      return g ? { x: g.x, y: g.y, s: 1 } : null;
    },
    until: () =>
      G.ents.some(
        (e) =>
          e.team == 1 &&
          e.type == 'worker' &&
          e.st == 'gather' &&
          (e.ctype == 'food' || (e.job && e.job.k == 'tile' && RESOF[G.tiles[e.job.i] && G.tiles[e.job.i].t] == 'food')),
      ),
  },
  { m: 'proud', t: () => 'Good! Food is carried back to the palace. Now tap the palace.', e: tPal, until: () => selHas('palace') },
  {
    m: 'smile',
    t: () => 'Train one more villager. More hands, more harvest!',
    need: 'palace',
    el: '#cmds [data-c="t:worker"]',
    until: () => tPal().queue.some((q) => q.u == 'worker') || tCount('worker') > TUT.n0.worker,
  },
  {
    m: 'stern',
    t: () => 'A kingdom needs protectors. Tap a villager, then build a Barracks.',
    need: 'worker',
    el: '#cmds [data-c="b:barracks"]',
    until: () => G.place == 'barracks' || tCount('barracks') > TUT.n0.barracks,
  },
  {
    t: () => 'Place the barracks near the palace.',
    w: () => TUT.spot2 || (TUT.spot2 = tSpot('barracks')),
    until: () => tCount('barracks') > TUT.n0.barracks,
    back: () => (G.place != 'barracks' && tCount('barracks') <= TUT.n0.barracks ? 9 : 0),
  },
  {
    m: 'think',
    t: () => 'The barracks is going up. Idle villagers are shown at the top, so keep them busy!',
    e: () => tFind('barracks'),
    until: () => !!tFind('barracks', (b) => b.done),
  },
  {
    m: 'stern',
    t: () => 'Tap the barracks and train a soldier.',
    e: () => tFind('barracks'),
    el2: '#cmds [data-c="t:soldier"]',
    need2: 'barracks',
    until: () => tCount('soldier') > TUT.n0.soldier,
  },
  {
    m: 'war',
    t: () => `Raiders are coming! Tap your soldiers, then ${cmdV()} an enemy to attack.`,
    on: () => {
      const p = tPal();
      const a = Math.random() * 6.28;
      const x = p.tx + Math.cos(a) * 9,
        y = p.ty + Math.sin(a) * 9,
        s = freeNear(Math.round(x), Math.round(y)) || [p.tx + 8, p.ty + 8];
      G.era[2] = 1;
      TUT.raid = [0, 1].map((i) => {
        const u = spawnAt(2, 'soldier', s[0] + i * 0.6, s[1]);
        u.max = u.hp = 28;
        return u;
      });
      moveGroup(TUT.raid, p.tx, p.ty, true);
      AUD.war();
    },
    // first your own soldier, then the enemy
    e: () => (!selHas('soldier') && tFind('soldier')) || (TUT.raid && TUT.raid.find((u) => u.hp > 0 && alive(u))),
    until: () => TUT.raid && !TUT.raid.some((u) => u.hp > 0 && alive(u)),
  },
  {
    m: 'wow',
    t: () =>
      `Victory, ${hon()}! Your kingdom grows through six eras, from Anuradhapura to Lanka 3000. Tap the palace and press the crown to move to the next era.`,
    el: '#h-era',
    tap: 1,
  },
  {
    m: 'think',
    t: () => 'Two secrets. A hero can be called at the palace, and soldiers fight harder beside them. And if you ever see a golden light in the wild, walk up to it: old shrines keep treasures.',
    tap: 1,
  },
  {
    m: 'proud',
    t: () => 'Rituals, landmarks, festivals and great battles are waiting. Your lessons are done, and my book is open at a clean page. Begin!',
    tap: 1,
    end: 1,
  },
];
function startTutorial() {
  set_demoing(true);
  newGame('tutorial', { n: 44, map: { seed: 4242, bases: [[23, 23, 1]], mirror: 0, type: 'rajarata' } });
  set_demoing(false);
  const b = setupBase(1, 22, 22);
  G.era[2] = 1;
  G.noFolk = true;
  G.rainT = 1e9;
  G.res[1] = { food: 300, wood: 350, stone: 120, gem: 60 };
  G.sickT = 1e9;
  TUT = { i: -1, t: 0, txt: '', n0: {}, id0: 0, hd0: G.ents.filter((e) => e.team == 1 && e.type == 'house' && e.done).length };
  begin();
  $('#tut').hidden = false;
  tutGo(0);
}
function tutGo(i) {
  TUT.i = i;
  TUT.t = 0;
  TUT.shown = 0;
  const S = TS[i];
  if (!S) return tutEnd(true);
  TUT.n0 = { house: tCount('house'), worker: tCount('worker'), barracks: tCount('barracks'), soldier: tCount('soldier') };
  TUT.id0 = G.ents.reduce((a, e) => Math.max(a, e.id || 0), 0);
  if (S.on) S.on();
  TUT.full = S.t();
  $('#tut-face').innerHTML = face(S.m);
  $('#tut-txt').textContent = '';
  $('#tut-step').textContent = i + 1 + ' / ' + TS.length;
  $('#tut-next').hidden = !S.tap;
  $('#tut-next').innerHTML = (S.end ? 'Begin my reign' : 'Next') + ic('next');
  TUT.focus = 1;
  snd(660, 0.04);
}
function tutFocus(T) {
  let x, y;
  if (T.e && alive(T.e)) {
    const e = T.e;
    x = e.kind == 'b' ? e.tx + (e.s - 1) / 2 : e.x;
    y = e.kind == 'b' ? e.ty + (e.s - 1) / 2 : e.y;
  } else if (T.w) {
    x = T.w.x + ((T.w.s || 1) - 1) / 2;
    y = T.w.y + ((T.w.s || 1) - 1) / 2;
  } else return;
  const [sx, sy] = t2s(x, y);
  if (sx < W * 0.12 || sx > W * 0.88 || sy < H * 0.38 || sy > H * 0.62) {
    const [ix, iy] = iso(x, y);
    cam.x = ix;
    cam.y = iy - (H * 0.02) / cam.z;
  }
}
function tutTarget(S) {
  if (S.need && !selHas(S.need) && !(S.need == 'worker' && G.place)) {
    const e = tFind(S.need, (x) => S.need != 'worker' || x.st == 'idle') || tFind(S.need);
    return {
      say:
        S.need == 'worker'
          ? 'First, tap a villager.'
          : S.need == 'palace'
            ? 'First, tap the palace.'
            : 'First, tap the barracks.',
      e,
    };
  }
  if (S.need2 && selHas(S.need2)) return { el: S.el2 };
  if (S.el) return { el: S.el };
  if (S.e) return { e: S.e() };
  if (S.w) return { w: S.w() };
  return {};
}
function tutTick(dt) {
  if (!G || G.mode != 'tutorial') {
    tutHide();
    TUT = null;
    return;
  }
  const scr = !!document.querySelector('.screen:not([hidden])');
  $('#tut').hidden = scr;
  if (scr) return;
  const S = TS[TUT.i];
  if (!S) return;
  TUT.t += dt;
  const T = tutTarget(S),
    full = T.say || TUT.full;
  if (TUT.cur != full) {
    TUT.cur = full;
    TUT.shown = 0;
    TUT.focus = 1;
  }
  TUT.shown = Math.min(full.length, TUT.shown + dt * 55);
  $('#tut-txt').textContent = full.slice(0, Math.ceil(TUT.shown));
  if (S.back) {
    const b = S.back();
    if (b) {
      tutGo(b);
      return;
    }
  }
  if (!S.tap && S.until && S.until() && TUT.t > 0.4) {
    tutGo(TUT.i + 1);
    return;
  }
  if (G.mode == 'tutorial') {
    for (const e of G.ents) if (e.team == 1 && e.kind == 'b' && !e.done && e.prog > 0) e.prog = Math.min(1, e.prog + dt * 0.06);
  }
  let r = null;
  if (T.el) {
    const el = $(T.el);
    if (el && el.offsetParent) {
      const p = el.closest('#cmds');
      if (p && !TUT.scrolled) {
        TUT.scrolled = 1;
        el.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
      const q = el.getBoundingClientRect();
      r = { x: q.left - 6, y: q.top - 6, w: q.width + 12, h: q.height + 12 };
    }
  } else if (T.e && alive(T.e)) {
    const e = T.e,
      s = e.kind == 'b' ? e.s : 1,
      [sx, sy] = t2s(e.kind == 'b' ? e.tx + (s - 1) / 2 : e.x, e.kind == 'b' ? e.ty + (s - 1) / 2 : e.y),
      sz = (e.kind == 'b' ? s * 46 : 30) * cam.z;
    r = { x: sx - sz, y: sy - sz * (e.kind == 'b' ? 1.3 : 1.4), w: sz * 2, h: sz * (e.kind == 'b' ? 1.9 : 1.8) };
  } else if (T.w) {
    const w = T.w,
      s = w.s || 1,
      [sx, sy] = t2s(w.x + (s - 1) / 2, w.y + (s - 1) / 2),
      sz = Math.max(34, s * 40 * cam.z);
    r = { x: sx - sz, y: sy - sz * 0.6, w: sz * 2, h: sz * 1.2 };
  }
  if (!T.el) TUT.scrolled = 0;
  if (TUT.focus && !T.el && (T.e || T.w)) {
    TUT.focus = 0;
    tutFocus(T);
  }
  const hole = $('#tut-hole'),
    hand = $('#tut-hand');
  if (r && r.x + r.w > 0 && r.x < W && r.y + r.h > 0 && r.y < H) {
    hole.hidden = false;
    Object.assign(hole.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    hand.hidden = false;
    const up = r.y < 170;
    hand.classList.toggle('up', up);
    hand.style.left = r.x + r.w / 2 - 22 + 'px';
    hand.style.top = (up ? r.y + r.h + 6 : r.y - 50) + 'px';
  } else {
    hole.hidden = true;
    hand.hidden = true;
  }
}
function tutHide() {
  $('#tut').hidden = true;
}
function tutEnd(done) {
  const p = me();
  if (p) {
    p.tut = 1;
    persistP();
  }
  tutHide();
  TUT = null;
  if (done) {
    confetti();
    banner('crown', 'Tutorial complete');
    AUD.eraUp(1);
    setTimeout(() => demo(), 1600);
  } else demo();
}
$('#tut-next').onclick = () => {
  if (!TUT) return;
  const S = TS[TUT.i];
  if (TUT.shown < TUT.full.length) {
    TUT.shown = TUT.full.length;
    return;
  }
  if (S.end) tutEnd(true);
  else tutGo(TUT.i + 1);
};
$('#tut-skip').onclick = () => {
  snd(300, 0.04);
  tutEnd(false);
};

export { TUT, startTutorial, tutTick, tutEnd };
