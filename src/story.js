import { popOf } from './data.js';
import { G, mmss, save } from './core.js';
import { idx, spawnAt, moveGroup, ecx, ecy, spawnNear, addB } from './sim.js';
import { banner, feed } from './ui.js';
import { AUD } from './audio.js';
import { newGame, setupBase, begin } from './setup.js';
import { canPlace } from './place.js';
import { nearestOf, endGame } from './rules.js';

/* ---------- Lanka's Story: scenario modes ---------- */
const ST = [
  {
    id: 'kashyapa',
    name: "Kashyapa's Rock",
    yr: '477 AD',
    icon: 'sigiriya',
    d: 'King Kashyapa raises a palace in the sky on the Lion Rock. Finish Sigiriya, then hold it when Prince Moggallana returns with an army.',
    goal: 'Build Sigiriya, then beat 3 attacks',
    med: [600, 720, 900],
    era: 1,
  },
  {
    id: 'parakrama',
    name: 'Sea of Parakrama',
    yr: '1153',
    icon: 'samudra',
    d: '"Let not one drop of rain reach the sea without serving the people." Drought grips the land: dig 4 tanks and the great Parakrama Samudra in 12 minutes.',
    goal: 'Samudra + 4 tanks before 12:00',
    med: [420, 540, 720],
    era: 2,
  },
  {
    id: 'danture',
    name: 'Battle of Danture',
    yr: '1594',
    icon: 'kpalace',
    d: 'An invading Portuguese army marches on Kandy through the misty hills. Use the jungle passes to ambush its columns before they reach the palace.',
    goal: 'Stop all 3 columns',
    med: [0.8, 0.5, 0],
    score: 'hp',
    era: 3,
  },
  {
    id: 'galle',
    name: 'Spice Port of Galle',
    yr: '1640',
    icon: 'cinnamon',
    d: 'Cinnamon is worth more than gold. Earn 1500 gems before the rival merchant house does, while pirates raid from the sea.',
    goal: '1500 gems before your rival',
    med: [420, 500, 620],
    era: 3,
  },
  {
    id: 'rails',
    name: 'Rails to the Hills',
    yr: '1864',
    icon: 'ninearch',
    d: 'Steam trains are coming to the hill country. Plant tea, raise the Nine Arch Bridge and earn a fortune in gems.',
    goal: 'Nine Arch, 3 tea estates, 1200 gems',
    med: [480, 600, 780],
    era: 4,
  },
  {
    id: 'mahaweli',
    name: 'Mahaweli Waters',
    yr: '1985',
    icon: 'wewa',
    d: 'The great Mahaweli river scheme brings water, power and new farms to the dry zone. Build 5 reservoirs, 8 paddy fields and grow to 50 people in 15 minutes.',
    goal: '5 tanks, 8 paddies, 50 people',
    med: [480, 600, 900],
    era: 5,
  },
  {
    id: 'peace',
    name: 'The Long War',
    yr: '1983–2009',
    icon: 'hospital',
    d: 'For 26 years a civil war divided the island and took the lives of tens of thousands: soldiers, fighters and above all ordinary families. Shield the villages of the east through 4 attacks, keep the hospital open, and help the people build their homes again.',
    goal: 'Stop 4 attacks, keep the hospital, rebuild to 8 homes',
    med: [560, 680, 900],
    era: 5,
  },
  {
    id: 'sky',
    name: 'Guardians of 3000',
    yr: '3000',
    icon: 'spire',
    d: 'Drone swarms from beyond the horizon test the island of the future. Raise the Sky Spire and keep it standing for 2 minutes.',
    goal: 'Hold the Sky Spire',
    med: [480, 600, 780],
    era: 6,
  },
];
for (const s of ST) s.story = 1;
const sDone = (t, k) => G.ents.filter((e) => e.team == t && e.type == k && e.done).length;
function farLand(fx, fy, minD) {
  const c = G.tiles.filter(
    (t) => (t.t == 'g' || t.t == 's' || t.t == 'd') && !G.occ[idx(t.x, t.y)] && Math.hypot(t.x - fx, t.y - fy) > minD,
  );
  if (!c.length) return { x: 1, y: 1 };
  c.sort((a, b) => Math.hypot(b.x - fx, b.y - fy) - Math.hypot(a.x - fx, a.y - fy));
  return c[Math.floor(Math.random() * Math.min(30, c.length))];
}
function storyWave(comp, src, tgt) {
  const units = [];
  for (const [t, cn] of comp)
    for (let i = 0; i < cn; i++) {
      const u = spawnAt(2, t, src.x + (Math.random() - 0.5) * 3, src.y + (Math.random() - 0.5) * 3);
      units.push(u);
    }
  if (tgt) moveGroup(units, Math.round(ecx(tgt)), Math.round(ecy(tgt)), true);
  G.sw = (G.sw || 0) + 1;
  G.waveAt = G.t;
  if (!G.demo) {
    banner(
      'wave',
      G.opt.st.id == 'danture'
        ? 'A column approaches!'
        : G.opt.st.id == 'kashyapa'
          ? "Moggallana's army attacks!"
          : G.opt.st.id == 'sky'
            ? 'Drone swarm incoming!'
            : G.opt.st.id == 'peace'
              ? 'The villages are under attack!'
              : 'Pirates land!',
      1,
    );
    feed('wave', 'Enemies coming', 'bad');
    AUD.alarm();
    AUD.bera('thammattama');
  }
  return units;
}
function startStory(st) {
  const n = st.id == 'danture' ? 60 : 56,
    c = Math.round(n * 0.62),
    mt = {
      kashyapa: 'rajarata',
      parakrama: 'rajarata',
      danture: 'hills',
      galle: 'coast',
      rails: 'hills',
      mahaweli: 'rajarata',
      peace: 'coast',
      sky: 'coast',
    }[st.id];
  newGame('story', { n, st, map: { seed: 9000 + ST.indexOf(st) * 37, bases: [[c + 1, c + 1, 1]], mirror: 0, type: mt } });
  const b = setupBase(1, c, c);
  G.era[1] = st.era;
  G.era[2] = Math.min(6, st.era + (st.id == 'danture' ? 1 : st.id == 'kashyapa' ? 1 : 0));
  G.sw = 0;
  G.noFolk = ['danture', 'sky'].includes(st.id);
  for (let i = 0; i < 3; i++) spawnNear(1, 'worker', b);
  const R = {
    kashyapa: { food: 600, wood: 700, stone: 700, gem: 400 },
    parakrama: { food: 450, wood: 650, stone: 750, gem: 300 },
    danture: { food: 500, wood: 500, stone: 300, gem: 450 },
    galle: { food: 400, wood: 600, stone: 300, gem: 150 },
    rails: { food: 500, wood: 800, stone: 700, gem: 250 },
    mahaweli: { food: 400, wood: 700, stone: 900, gem: 400 },
    peace: { food: 600, wood: 700, stone: 500, gem: 350 },
    sky: { food: 1500, wood: 1200, stone: 1600, gem: 1600 },
  }[st.id];
  G.res[1] = R;
  if (st.id == 'kashyapa') {
    for (let i = 0; i < 2; i++) spawnNear(1, 'archer', b);
    G.plan = [
      [
        300,
        [
          ['soldier', 6],
          ['archer', 3],
        ],
      ],
      [
        420,
        [
          ['soldier', 8],
          ['archer', 4],
          ['elephant', 1],
        ],
      ],
      [
        540,
        [
          ['soldier', 10],
          ['archer', 6],
          ['elephant', 3],
        ],
      ],
    ];
  }
  if (st.id == 'parakrama') {
    G.drought = 1;
    G.rainT = 1e9;
  }
  if (st.id == 'danture') {
    addB(1, 'barracks', c - 4, c + 1, true);
    addB(1, 'stable', c + 1, c - 4, true);
    addB(1, 'kpalace', c - 5, c - 5, true);
    addB(1, 'tower', c + 4, c + 1, true);
    addB(1, 'tower', c + 1, c + 4, true);
    for (const [x, y] of [
      [c + 4, c - 2],
      [c - 2, c + 4],
      [c + 5, c - 3],
    ])
      if (canPlace(1, 'house', x, y, true)) addB(1, 'house', x, y, true);
    for (const [t, k] of [
      ['soldier', 8],
      ['archer', 6],
      ['elephant', 2],
      ['rider', 2],
    ])
      for (let i = 0; i < k; i++) spawnNear(1, t, b);
    G.plan = [
      [
        70,
        [
          ['soldier', 8],
          ['archer', 6],
        ],
      ],
      [
        180,
        [
          ['soldier', 10],
          ['archer', 8],
          ['cannon', 1],
        ],
      ],
      [
        300,
        [
          ['soldier', 12],
          ['archer', 10],
          ['cannon', 2],
          ['rider', 3],
        ],
      ],
    ];
    G.src = farLand(c, c, 30);
  }
  if (st.id == 'galle') {
    G.rival = 0;
    G.plan = [];
    for (let w = 1; w <= 7; w++)
      G.plan.push([
        60 + w * 95,
        [
          ['soldier', 1 + w],
          ['archer', Math.ceil(w / 2)],
          ['rider', Math.floor(w / 3)],
        ],
      ]);
  }
  if (st.id == 'peace') {
    // a small town: its homes are what the attacks are after
    addB(1, 'barracks', c - 4, c + 1, true);
    addB(1, 'hospital', c + 1, c - 5, true);
    addB(1, 'tower', c + 4, c + 2, true);
    let h = 0;
    for (let r = 4; r < 12 && h < 6; r++)
      for (let i = 0; i < 10 && h < 6; i++) {
        const a = (i / 10) * 6.283 + r,
          x = Math.round(c + Math.cos(a) * r),
          y = Math.round(c + Math.sin(a) * r);
        if (canPlace(1, 'house', x, y, true)) addB(1, 'house', x, y, true), h++;
      }
    for (const [t, k] of [
      ['soldier', 6],
      ['archer', 3],
      ['truck', 1],
    ])
      for (let i = 0; i < k; i++) spawnNear(1, t, b);
    G.plan = [
      [90, [['soldier', 6], ['archer', 3]]],
      [210, [['soldier', 8], ['archer', 4], ['truck', 1]]],
      [340, [['soldier', 9], ['archer', 6], ['truck', 2]]],
      [470, [['soldier', 11], ['archer', 7], ['truck', 2], ['tank', 1]]],
    ];
    G.src = farLand(c, c, 26);
  }
  if (st.id == 'sky') {
    addB(1, 'barracks', c - 4, c + 1, true);
    addB(1, 'garage', c + 1, c - 4, true);
    addB(1, 'aa', c + 3, c + 3, true);
    addB(1, 'aa', c - 3, c - 2, true);
    for (const [x, y] of [
      [c + 4, c - 2],
      [c - 2, c + 4],
    ])
      if (canPlace(1, 'house', x, y, true)) addB(1, 'house', x, y, true);
    for (let i = 0; i < 4; i++) spawnNear(1, 'archer', b);
    G.plan = [];
    for (let w = 1; w <= 12; w++)
      G.plan.push([
        45 + w * 75,
        [
          ['heli', 1 + Math.ceil(w * 0.8)],
          ['truck', Math.floor(w / 2)],
          ['tank', Math.floor(w / 3)],
        ],
      ]);
  }
  begin();
}
function storyTick(dt) {
  const st = G.opt.st,
    pal = G.ents.find((e) => e.team == 1 && e.type == 'palace');
  if (!pal) return;
  if (G.plan && G.plan.length && G.t >= G.plan[0][0]) {
    const [, comp] = G.plan.shift();
    const src =
      G.src ||
      (st.id == 'galle' || st.id == 'sky'
        ? G.tiles
            .filter((t) => t.t == 's' && !G.occ[idx(t.x, t.y)] && Math.hypot(t.x - ecx(pal), t.y - ecy(pal)) > 14)
            .sort(() => Math.random() - 0.5)[0] || farLand(ecx(pal), ecy(pal), 20)
        : farLand(ecx(pal), ecy(pal), 22));
    const tgt =
      (st.id == 'kashyapa' && G.ents.find((e) => e.team == 1 && e.type == 'sigiriya')) ||
      (st.id == 'sky' && G.spire && G.spire.team == 1 && G.spire.b) ||
      (st.id == 'peace' && G.ents.filter((e) => e.team == 1 && e.type == 'house').sort(() => Math.random() - 0.5)[0]) ||
      pal;
    storyWave(comp, src, tgt);
  }
  if (st.id == 'galle') G.rival += dt * 2.1 * (1 + G.t / 1000);
  if (st.id == 'kashyapa' && sDone(1, 'sigiriya')) G.sigDone = 1;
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
function storyProg() {
  const st = G.opt.st,
    t = G.t;
  switch (st.id) {
    case 'kashyapa': {
      const s = G.ents.find((e) => e.team == 1 && e.type == 'sigiriya');
      return [
        ['sigiriya', s ? (s.done ? '✓' : Math.floor(s.prog * 100) + '%') : '0%'],
        ['wave', (G.sw || 0) + '/3'],
        G.plan.length ? ['clock', mmss(Math.max(0, G.plan[0][0] - t))] : null,
      ];
    }
    case 'parakrama':
      return [
        ['samudra', sDone(1, 'samudra') ? '✓' : '–'],
        ['wewa', Math.min(4, sDone(1, 'wewa')) + '/4'],
        ['clock', mmss(Math.max(0, 720 - t))],
      ];
    case 'danture':
      return [
        ['wave', (G.sw || 0) + '/3'],
        G.plan.length
          ? ['clock', mmss(Math.max(0, G.plan[0][0] - t))]
          : ['skull', G.ents.filter((e) => e.team == 2 && e.kind == 'u').length],
      ];
    case 'galle':
      return [
        ['gem', Math.floor(G.stat.gath.gem) + '/1500'],
        ['skull', 'Rival ' + Math.floor(G.rival)],
      ];
    case 'rails':
      return [
        ['ninearch', sDone(1, 'ninearch') ? '✓' : '–'],
        ['tea', Math.min(3, sDone(1, 'tea')) + '/3'],
        ['gem', Math.floor(G.stat.gath.gem) + '/1200'],
      ];
    case 'mahaweli':
      return [
        ['wewa', Math.min(5, sDone(1, 'wewa')) + '/5'],
        ['paddy', Math.min(8, sDone(1, 'paddy')) + '/8'],
        ['pop', popOf(1) + '/50'],
        ['clock', mmss(Math.max(0, 900 - t))],
      ];
    case 'peace':
      return [
        ['wave', (G.sw || 0) + '/4'],
        ['house', Math.min(8, sDone(1, 'house')) + '/8'],
        ['hospital', sDone(1, 'hospital') ? '✓' : '✗'],
        G.plan.length ? ['clock', mmss(Math.max(0, G.plan[0][0] - t))] : null,
      ];
    case 'sky':
      return [
        ['spire', G.spire && G.spire.team == 1 ? mmss(Math.max(0, G.spire.t)) : sDone(1, 'spire') ? '✓' : '–'],
        ['wave', G.sw || 0],
      ];
  }
  return [];
}
function storyCheck() {
  const st = G.opt.st,
    noFoe = !G.ents.some((e) => e.team == 2 && e.kind == 'u');
  switch (st.id) {
    case 'kashyapa':
      if (G.sigDone && !G.ents.some((e) => e.team == 1 && e.type == 'sigiriya')) return endGame(false);
      if (G.sigDone && G.sw >= 3 && noFoe) return endGame(true);
      break;
    case 'parakrama':
      if (sDone(1, 'samudra') && sDone(1, 'wewa') >= 4) return endGame(true);
      if (G.t >= 720) return endGame(false);
      break;
    case 'danture':
      if (G.sw >= 3 && !G.plan.length && noFoe) return endGame(true);
      break;
    case 'galle':
      if (G.stat.gath.gem >= 1500) return endGame(true);
      if (G.rival >= 1500) return endGame(false);
      break;
    case 'rails':
      if (sDone(1, 'ninearch') && sDone(1, 'tea') >= 3 && G.stat.gath.gem >= 1200) return endGame(true);
      break;
    case 'peace':
      if (!G.ents.some((e) => e.team == 1 && e.type == 'hospital')) return endGame(false, 'The hospital has fallen');
      if (G.sw >= 4 && !G.plan.length && noFoe && sDone(1, 'house') >= 8) {
        banner('flower', 'Peace returns. Remember everyone who was lost.');
        return endGame(true);
      }
      break;
    case 'mahaweli':
      if (sDone(1, 'wewa') >= 5 && sDone(1, 'paddy') >= 8 && popOf(1) >= 50) return endGame(true);
      if (G.t >= 900) return endGame(false);
      break;
  }
}
/* your own finished runs on this device, best first, with the day they were played */
const runKey = (ch) => (ch.story ? 's:' : 'c:') + ch.id;
const day = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function chBoard(ch) {
  const L = ((save.top || {})[runKey(ch)] || []).slice(),
    me = (ch.story ? save.st : save.ch)[ch.id];
  if (!L.length && me) L.push({ v: me.v, d: 0 });
  return L.sort((a, b) => (ch.score == 'hp' ? b.v - a.v : a.v - b.v))
    .slice(0, 5)
    .map((r) => ({ n: r.d ? day(r.d) : 'Earlier best', v: r.v, you: !!r.d && r.d === save.lastRun }));
}
function addRun(ch, v) {
  const T = save.top || (save.top = {}),
    k = runKey(ch),
    L = T[k] || (T[k] = []),
    d = Date.now();
  L.push({ v, d });
  L.sort((a, b) => (ch.score == 'hp' ? b.v - a.v : a.v - b.v));
  L.length = Math.min(L.length, 5);
  save.lastRun = d;
}
const chMedal = (ch, v) =>
  ch.score == 'hp' ? (v >= ch.med[0] ? 3 : v >= ch.med[1] ? 2 : 1) : v <= ch.med[0] ? 3 : v <= ch.med[1] ? 2 : 1;
const chFmt = (ch, v) => (ch.score == 'hp' ? Math.round(v * 100) + '%' : mmss(v));

export { ST, startStory, storyTick, storyProg, storyCheck, chBoard, chMedal, chFmt, addRun, day };
