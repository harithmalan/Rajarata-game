import { G, ic, $, mmss } from './core.js';
import { U, BL, RES, isP, foe, ally, alive, tcol, eraMul, nightF, ERAS } from './data.js';
import { iso, ecx, ecy, idx, inb, tileWalk, hit, sideVis, spawnNear, pName, spawnAt, freeNear, visE } from './sim.js';
import { tell, tellAll, bus } from './cmd.js';
import { AUD } from './audio.js';
import { guideSay } from './guide.js';
import { kindSprite } from './units.js';

/* ---------- treasures: found in old shrines, or bought at the market ---------- */
const ITEMS = {
  oil: { name: 'Healing oil', icon: 'leaf', buy: 90, d: 'All your people get half of their health back, and fever is cured' },
  conch: { name: 'War conch', icon: 'conch', buy: 120, d: 'Your army hits 30% harder for 45 seconds' },
  amulet: { name: 'Pirith thread', icon: 'shield', buy: 110, d: 'Your people and buildings take 30% less damage for 1 minute' },
  rice: { name: 'Golden rice', icon: 'food', d: 'Fills the stores with food' },
  casket: { name: 'Gem casket', icon: 'gem', d: 'A casket of blue sapphires for the treasury' },
  mallet: { name: 'Master mason', icon: 'hammer', d: 'Finishes what you are building and repairs the rest by half' },
  map: { name: 'Palm-leaf map', icon: 'scroll', d: 'Shows the whole land' },
  banner: { name: 'Lion flag', icon: 'flag', d: 'Four soldiers join you at the palace' },
  fire: { name: 'Fire arrows', icon: 'fire', buy: 100, d: 'Your towers, forts and bunkers hit twice as hard for 1 minute' },
  thorn: { name: 'Iron caltrops', icon: 'axe', buy: 90, d: 'For 1 minute enemies near your buildings walk at half speed and bleed' },
  lime: { name: "Mason's lime", icon: 'wall', buy: 110, d: 'Walls, gates, towers and forts are fully repaired and take half damage for 90 seconds' },
};
const BAG = 4;
const bag = (t) => (G.items[t] || (G.items[t] = []));
function giveItem(t, k, quiet) {
  const L = bag(t),
    d = ITEMS[k];
  if (L.length >= BAG) {
    G.res[t].gem += 80;
    tell(t, ['feed', 'gem', 'Your bag is full: +80 gems instead']);
    return false;
  }
  L.push(k);
  if (!quiet) tell(t, ['banner', d.icon, d.name], ['feed', d.icon, d.name + ' · tap it to use it'], ['aud', 'treasure']);
  return true;
}
function useItem(t, k) {
  const L = bag(t),
    i = L.indexOf(k),
    d = ITEMS[k];
  if (i < 0) return;
  const mine = G.ents.filter((e) => e.team == t),
    B = G.buff[t],
    grow = 1 + 0.35 * (G.era[t] - 1);
  let msg = d.name;
  if (k == 'oil') {
    for (const u of mine)
      if (u.kind == 'u') {
        u.hp = Math.min(u.max, u.hp + u.max * 0.5);
        u.sick = 0;
        plus(u);
      }
    msg = 'Your people are healed';
  } else if (k == 'conch') {
    B.horn = G.t + 45;
    msg = 'The conch sounds: attack +30%';
  } else if (k == 'amulet') {
    B.gara = Math.max(B.gara || 0, G.t + 60);
    msg = 'Protected: 30% less damage';
  } else if (k == 'rice') {
    const n = Math.round(300 * grow);
    G.res[t].food += n;
    msg = '+' + n + ' food';
  } else if (k == 'casket') {
    const n = Math.round(140 * grow);
    G.res[t].gem += n;
    msg = '+' + n + ' gems';
  } else if (k == 'mallet') {
    for (const b of mine)
      if (b.kind == 'b') {
        if (b.done) b.hp = Math.min(b.max, b.hp + b.max * 0.5);
        else if (!BL[b.type].lm) {
          b.prog = 0.999;
          b.hp = Math.max(b.hp, b.max * 0.9);
        } else b.prog = Math.min(0.999, b.prog + 0.35);
      }
    msg = 'The master mason has done his work';
  } else if (k == 'map') {
    sideVis(G.side[t]).exp.fill(1);
    tell(t, ['map']);
    msg = 'The whole land lies before you';
  } else if (k == 'fire') {
    B.fire = G.t + 60;
    msg = 'Fire arrows on every tower';
  } else if (k == 'thorn') {
    B.thorn = G.t + 60;
    msg = 'Caltrops scattered around your buildings';
  } else if (k == 'lime') {
    for (const b of mine) if (b.kind == 'b' && b.done && (BL[b.type].wall || BL[b.type].atk)) b.hp = b.max;
    B.lime = G.t + 90;
    msg = 'The walls are mended and hardened';
  } else if (k == 'banner') {
    const p = mine.find((e) => e.type == 'palace' && e.done);
    if (!p) return;
    for (let n = 0; n < 4; n++) spawnNear(t, 'soldier', p);
    msg = 'Four soldiers follow the Lion flag';
  }
  L.splice(i, 1);
  tell(t, ['banner', d.icon, msg], ['feed', d.icon, d.name], ['aud', k == 'conch' ? 'conch' : 'treasure']);
}
function buyItem(t, k) {
  const d = ITEMS[k];
  if (!d || !d.buy || G.res[t].gem < d.buy || bag(t).length >= BAG) return;
  G.res[t].gem -= d.buy;
  giveItem(t, k, 1);
  tell(t, ['feed', d.icon, 'Bought: ' + d.name], ['aud', 'coins']);
}
function plus(u) {
  if (!visE(u)) return;
  const [ix, iy] = iso(u.x, u.y);
  G.fx.push({ k: 'plus', x: ix + (Math.random() - 0.5) * 10, y: iy - 20, vx: 0, vy: -16, l: 1 });
}

/* ---------- old shrines in the land ---------- */
const FIND = ['oil', 'conch', 'amulet', 'rice', 'casket', 'mallet', 'map', 'banner', 'fire', 'thorn', 'lime'];
function putRelic() {
  const pals = G.ents.filter((e) => e.kind == 'b');
  let best = null,
    bv = -1;
  for (let k = 0; k < 60; k++) {
    const x = 3 + Math.floor(Math.random() * (G.n - 6)),
      y = 3 + Math.floor(Math.random() * (G.n - 6)),
      i = idx(x, y);
    if (G.occ[i] || !tileWalk(i, 0) || !'gdsx'.includes(G.tiles[i].t)) continue;
    let d = 99;
    for (const b of pals) d = Math.min(d, Math.hypot(ecx(b) - x, ecy(b) - y));
    for (const r of G.relics) d = Math.min(d, Math.hypot(r.x - x, r.y - y) * 0.8);
    if (d < 9) continue;
    const v = Math.min(d, 22) + Math.random() * 9;
    if (v > bv) {
      bv = v;
      best = [x, y];
    }
  }
  if (!best) return false;
  G.relics.push({ x: best[0], y: best[1], k: FIND[Math.floor(Math.random() * FIND.length)] });
  return true;
}
function relicTick(dt) {
  if (G.demo || !['skirmish', 'survival', 'story'].includes(G.mode)) return;
  if (G.relT == null) {
    G.relT = 170;
    const teams = G.ents.reduce((s, e) => (e.type == 'palace' && isP(e.team) ? s.add(e.team) : s), new Set()).size;
    G.relMax = 2 + teams;
    for (let i = 0; i < G.relMax; i++) putRelic();
  }
  G.relT -= dt;
  if (G.relT <= 0) {
    G.relT = 170 + Math.random() * 60;
    if (G.relics.length < G.relMax && putRelic()) tellAll(() => [['feed', 'relic', 'People whisper of a treasure in the wild']]);
  }
  G.relS = (G.relS || 0) - dt;
  if (G.relS > 0 || !G.relics.length) return;
  G.relS = 0.3;
  for (const u of G.ents) {
    if (u.kind != 'u' || !isP(u.team) || u.gar || U[u.type].air || U[u.type].naval) continue;
    const r = G.relics.find((r) => Math.abs(r.x - u.x) < 1 && Math.abs(r.y - u.y) < 1);
    if (!r) continue;
    G.relics = G.relics.filter((x) => x !== r);
    giveItem(u.team, r.k);
    G.stats[u.team].relics = (G.stats[u.team].relics || 0) + 1;
    if (!G.relics.length) break;
  }
}

/* ---------- the hero ---------- */
const heroOf = (t) => G.ents.find((e) => e.team == t && e.type == 'hero');
const heroBusy = (t) => !!heroOf(t) || G.ents.some((e) => e.team == t && e.queue && e.queue.some((q) => q.u == 'hero'));
const ROAR = 45;
function roar(u) {
  if (u.type != 'hero' || (u.roarT || 0) > G.t) return;
  const dm = 26 * eraMul(u.team);
  for (const e of G.ents.slice())
    if (e.kind == 'u' && e.hp > 0 && !e.gar && foe(u.team, e.team) && Math.hypot(e.x - u.x, e.y - u.y) < 3.6) {
      e.stun = G.t + (e.type == 'demon' ? 1.2 : 2.8);
      hit(e, dm, u);
    }
  tellAll(() => [['roar', u.id]]);
}
/* shown on every device */
function roarFx(id) {
  const u = G.ents.find((e) => e.id == id);
  if (!u) return;
  u.roarT = G.t + ROAR;
  u.roarAt = G.t;
  if (!visE(u)) return;
  const [ix, iy] = iso(u.x, u.y);
  for (let k = 0; k < 4; k++) G.fx.push({ k: 'shock', x: ix, y: iy, l: 0.9 + k * 0.16, m: 0.9 + k * 0.16 });
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * 6.283;
    G.fx.push({ k: 'dust', x: ix + Math.cos(a) * 20, y: iy + Math.sin(a) * 10, vx: Math.cos(a) * 90, vy: Math.sin(a) * 45 - 8, l: 0.8, r: 4 });
  }
  AUD.lion();
}

/* ---------- the Esala Perahera: elephants and dancers around the palace ---------- */
function festDraw(push) {
  if (!G.fest) return;
  G.fest = G.fest.filter((f) => f.until > G.t && alive(f.b = G.ents.find((e) => e.id == f.id)));
  for (const f of G.fest) {
    if (!visE(f.b)) continue;
    const R = f.b.s / 2 + 1.15,
      cx = ecx(f.b),
      cy = ecy(f.b),
      P = 8 * R;
    for (let i = 0; i < 11; i++) {
      // walk around the square, one behind the other
      let d = (((G.t * 0.55 - i * 1.02) % P) + P) % P;
      const side = Math.floor(d / (2 * R)),
        q = (d % (2 * R)) - R,
        [x, y, h] = [
          [cx + q, cy - R, 0],
          [cx + R, cy + q, Math.PI / 2],
          [cx - q, cy + R, Math.PI],
          [cx - R, cy - q, -Math.PI / 2],
        ][side];
      push(x + y, x, y, h, i % 5 == 2 ? 'elephant1' : 'dancer', i, f.b.team);
    }
  }
}
function festSprite(o, time) {
  const [ix, iy] = iso(o.x, o.y),
    el = o.kind != 'dancer',
    dk = nightF();
  kindSprite(o.kind, el ? tcol(o.team) : '#c9302a', o.h, el ? 'walk' : 'idle', Math.floor(time * (el ? 5 : 9) + o.i * 3), ix, iy, el ? 0.8 : 0.92, 0.3);
  if (el || dk < 0.2) return;
  return [ix, iy];
}
function festStart(id) {
  (G.fest || (G.fest = [])).push({ id, until: G.t + 60 });
}

/* ---------- tasks from the storyteller ---------- */
const cnt = (k, done = true) => G.ents.filter((e) => e.team == 1 && e.type == k && (!done || e.done)).length;
const milN = () => G.ents.filter((e) => e.team == 1 && e.kind == 'u' && U[e.type].mil).length;
/* each task: when it may come, how much is wanted, what counts, and the words */
const QUESTS = {
  food: { icon: 'food', n: () => 250 * G.era[1], v: () => G.stat.gath.food, d: 1, t: 'Gather food', s: 'A king is remembered by his rice pots. Fill them, and I will open an old granary for you.' },
  wood: { icon: 'wood', n: () => 250 * G.era[1], v: () => G.stat.gath.wood, d: 1, t: 'Cut wood', s: 'The carpenters sit with folded hands. Bring them timber!' },
  stone: { icon: 'stone', ok: () => G.era[1] > 1, n: () => 150 * G.era[1], v: () => G.stat.gath.stone, d: 1, t: 'Break stone', s: 'Stone remembers what people forget. Cut enough for a shrine.' },
  paddy: { icon: 'paddy', ok: () => cnt('paddy', false) < 6, n: () => 3, v: () => cnt('paddy'), d: 1, t: 'Build paddy fields', s: 'My mother used to say: plant rice, and even the birds will sing your name.' },
  bodhi: { icon: 'bodhi', ok: () => !cnt('bodhi', false), n: () => 1, v: () => cnt('bodhi'), t: 'Plant a sacred Bo tree', s: 'In Anuradhapura a Bo tree has stood for more than two thousand years. Plant its child here.' },
  homes: { icon: 'house', n: () => 3, v: () => cnt('house'), d: 1, t: 'Build homes', s: 'Families are coming up the road with everything they own. Give them a roof.' },
  army: { icon: 'army', n: () => Math.min(30, milN() + 5), v: milN, t: 'Raise an army', s: 'I have seen how peace ends. Have soldiers ready before the drums begin.' },
  hero: { icon: 'king', ok: () => !heroBusy(1), n: () => 1, v: () => (heroOf(1) ? 1 : 0), t: 'Call your hero', s: 'Every song I sing needs a hero. Call yours at the palace!' },
  relic: { icon: 'relic', ok: () => G.relics.length > 0, n: () => 1, v: () => G.stat.relics || 0, d: 1, t: 'Find a treasure', s: 'An old shrine lies forgotten in the wild. Look for a golden light, and walk up to it.' },
  kills: { icon: 'sword', ok: () => milN() > 4, n: () => 6 + 2 * G.era[1], v: () => G.stat.kills, d: 1, t: 'Defeat enemies', s: 'Their scouts laugh at our walls. Teach them to whisper.' },
  up: { icon: 'up', n: () => 1, v: () => G.ents.reduce((a, e) => a + (e.team == 1 && e.kind == 'b' ? e.lv - 1 : 0), 0), d: 1, t: 'Upgrade a building', s: 'Good is the enemy of great. Choose a building and make it better.' },
  fest: { icon: 'festival', ok: () => G.era[1] > 1, n: () => 1, v: () => G.stat.fests || 0, d: 1, t: 'Hold the Perahera', s: 'It is the month of Esala. Let the elephants walk, and the whole land will work with joy.' },
  site: { icon: 'landmark', ok: () => G.sites.length && !G.sites.some((s) => s.team == 1) && milN() > 3, n: () => 1, v: () => G.sites.filter((s) => s.team == 1).length, t: 'Take an ancient city', s: 'A city of our fathers stands empty. Send soldiers to hold it.' },
  era: { icon: 'crown', ok: () => G.era[1] < 6, n: () => G.era[1] + 1, v: () => G.era[1], t: 'Reach the next era', s: 'Time is a river. Do not stand at the edge, step in!' },
};
const REWARD = () => {
  const r = Math.random(),
    g = 1 + 0.4 * (G.era[1] - 1);
  if (r < 0.45 && bag(1).length < BAG) return { item: FIND[Math.floor(Math.random() * FIND.length)] };
  const k = ['gem', 'gem', 'food', 'wood', 'stone'][Math.floor(Math.random() * 5)];
  return { res: k, n: Math.round((k == 'gem' ? 100 : 180) * g / 10) * 10 };
};
function questTick(dt) {
  if (G.demo || G.mp || G.client || !['skirmish', 'survival'].includes(G.mode) || G.over) return;
  if (G.questT == null) G.questT = 50;
  const q = G.quest;
  if (!q) {
    G.questT -= dt;
    if (G.questT > 0) return;
    const L = Object.keys(QUESTS).filter((k) => k != G.questL && (!QUESTS[k].ok || QUESTS[k].ok()));
    const first = !G.stat.quests && G.t < 90,
      k = first && L.includes('food') ? 'food' : L[Math.floor(Math.random() * L.length)],
      d = QUESTS[k],
      v = d.v();
    if (!k) return;
    G.quest = { k, from: d.d ? v : 0, n: d.n(), until: G.t + (k == 'era' ? 420 : 300), rew: REWARD() };
    G.questL = k;
    guideSay(d.s, ['hero', 'army', 'kills'].includes(k) ? 'war' : ['relic', 'bodhi'].includes(k) ? 'look' : 'smile');
    return;
  }
  q.s = (q.s || 0) - dt;
  if (q.s > 0) return;
  q.s = 0.5;
  const d = QUESTS[q.k];
  q.v = Math.max(0, d.v() - q.from);
  if (q.v >= q.n) {
    G.stat.quests = (G.stat.quests || 0) + 1;
    if (q.rew.item) giveItem(1, q.rew.item);
    else {
      G.res[1][q.rew.res] += q.rew.n;
      tell(1, ['feed', q.rew.res, '+' + q.rew.n + ' from the storyteller']);
    }
    guideSay(['Well done! Take this, it was waiting for someone like you.', 'I will sing of this tonight. Here is your reward.', 'Yes! Just as I told them you would.'][Math.floor(Math.random() * 3)], 'proud');
    AUD.treasure();
    G.quest = null;
    G.questT = 45 + Math.random() * 40;
  } else if (G.t > q.until) {
    G.quest = null;
    G.questT = 60;
    tell(1, ['feed', 'scroll', 'The storyteller will ask for something else']);
  }
}

/* ---------- on screen: bag, blessings and the task ---------- */
const BUFS = {
  horn: ['conch', 'Attack +30%'],
  gara: ['shield', '30% less damage'],
  kohomba: ['food', 'Harvest +50%'],
  rata: ['worker', 'Villagers train twice as fast'],
  perahera: ['festival', 'Perahera: work and training +25%, people heal'],
};
let sig = '';
function deedsHud() {
  const L = G.items[1] || [],
    B = G.buff[1] || {},
    q = G.quest,
    act = Object.keys(BUFS).filter((k) => B[k] > G.t);
  if (G.bless[1] > G.t) act.unshift('bless');
  const s = L.join() + '|' + act.join() + '|' + (q ? q.k + Math.floor(q.v || 0) + q.n : '');
  if (s != sig) {
    sig = s;
    $('#items').innerHTML = L.map((k) => `<button class="itm" data-k="${k}" data-n="${ITEMS[k].name} — ${ITEMS[k].d}">${ic(ITEMS[k].icon)}</button>`).join('');
    $('#items').hidden = !L.length;
    $('#buffs').innerHTML = act
      .map((k) => {
        const [i, t] = BUFS[k] || ['sun', 'Blessed: work +20%'];
        return `<span class="bf" data-b="${k}" title="${t}">${ic(i)}<b></b></span>`;
      })
      .join('');
    if (q) {
      const d = QUESTS[q.k],
        w = q.rew.item ? ic(ITEMS[q.rew.item].icon) + ITEMS[q.rew.item].name : ic(q.rew.res) + q.rew.n;
      $('#quest').innerHTML = `<span class="qi">${ic(d.icon)}</span><span class="qt"><b>${d.t}</b><span class="qb"><i style="width:${Math.min(100, ((q.v || 0) / q.n) * 100)}%"></i></span><small><span>${Math.floor(Math.min(q.n, q.v || 0))}/${q.n}</span><span data-t></span><span class="rw">${w}</span></small></span>`;
    }
  }
  $('#quest').hidden = !q;
  if (q) $('#quest [data-t]').textContent = mmss(Math.max(0, q.until - G.t));
  for (const el of document.querySelectorAll('#buffs .bf')) {
    const k = el.dataset.b;
    el.querySelector('b').textContent = Math.max(0, Math.ceil((k == 'bless' ? G.bless[1] : B[k]) - G.t));
  }
}
const resetHud = () => (sig = '?');

function deedsTick(dt) {
  relicTick(dt);
  questTick(dt);
}

export { ITEMS, BAG, bag, giveItem, useItem, buyItem, heroOf, heroBusy, ROAR, roar, roarFx, festDraw, festSprite, festStart, QUESTS, deedsTick, deedsHud, resetHud };
