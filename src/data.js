import { G } from './core.js';

/* ---------- data ---------- */
const RES = ['food', 'wood', 'stone', 'gem'];
const RNAME = { food: 'Food', wood: 'Wood', stone: 'Stone', gem: 'Gems' };
const ERAS = [
  null,
  { name: 'Anuradhapura', yr: '377 BC', icon: 'palace' },
  { name: 'Polonnaruwa', yr: '1055', icon: 'samudra', cost: { food: 250, wood: 150 }, t: 22 },
  { name: 'Kandy', yr: '1469', icon: 'kpalace', cost: { food: 400, wood: 250, gem: 100 }, t: 26 },
  { name: 'Ceylon', yr: '1815', icon: 'tea', cost: { food: 550, wood: 300, stone: 150, gem: 200 }, t: 30 },
  { name: 'Modern Lanka', yr: '1972', icon: 'lotus', cost: { food: 700, wood: 350, stone: 250, gem: 300 }, t: 34 },
  { name: 'Lanka 3000', yr: '3000', icon: 'spire', cost: { food: 900, wood: 450, stone: 350, gem: 450 }, t: 38 },
];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const STY = [null, 'anc', 'pol', 'kan', 'col', 'mod', 'fut'];
const U = {
  worker: {
    name: 'Villager',
    hp: 30,
    atk: 3,
    rng: 0.6,
    cd: 1.5,
    spd: 1.8,
    sight: 4,
    cost: { food: 50 },
    t: 7,
    pop: 1,
    icon: 'worker',
  },
  soldier: {
    name: 'Soldier',
    hp: 65,
    atk: 7,
    rng: 0.6,
    cd: 1.3,
    spd: 1.6,
    sight: 4,
    cost: { food: 50, gem: 15 },
    t: 8,
    pop: 1,
    icon: 'soldier',
    mil: 1,
  },
  archer: {
    name: 'Archer',
    hp: 38,
    atk: 6,
    rng: 5,
    cd: 1.6,
    spd: 1.6,
    sight: 6,
    cost: { wood: 30, gem: 35 },
    t: 9,
    pop: 1,
    icon: 'archer',
    ranged: 1,
    mil: 1,
  },
  rider: {
    name: 'Rider',
    hp: 95,
    atk: 9,
    rng: 0.6,
    cd: 1.5,
    spd: 2.8,
    sight: 5,
    cost: { food: 60, gem: 50 },
    t: 11,
    pop: 1,
    icon: 'rider',
    era: 2,
    mil: 1,
  },
  elephant: {
    name: 'War elephant',
    hp: 260,
    atk: 22,
    rng: 0.8,
    cd: 2.4,
    spd: 1.2,
    sight: 4,
    cost: { food: 120, gem: 90, stone: 40 },
    t: 17,
    pop: 2,
    icon: 'elephant',
    era: 2,
    mil: 1,
  },
  boat: {
    name: 'Oruwa',
    hp: 70,
    atk: 0,
    rng: 0,
    cd: 2,
    spd: 1.7,
    sight: 5,
    cost: { wood: 50 },
    t: 8,
    pop: 1,
    icon: 'boat',
    naval: 1,
  },
  hero: {
    name: 'Hero',
    hp: 320,
    atk: 17,
    rng: 0.7,
    cd: 1.2,
    spd: 2,
    sight: 7,
    cost: { food: 180, gem: 110 },
    t: 18,
    pop: 2,
    icon: 'king',
    mil: 1,
    hero: 1,
    d: 'Your champion. Soldiers near the hero hit 20% harder, and the lion’s roar stuns enemies. Only one at a time',
  },
  fighter: {
    name: 'Angam fighter',
    hp: 56,
    atk: 11,
    rng: 0.7,
    cd: 0.9,
    spd: 2.3,
    sight: 5,
    cost: { food: 70, gem: 40 },
    t: 10,
    pop: 1,
    icon: 'fighter',
    era: 2,
    mil: 1,
    d: 'Master of the old fighting art: fast, and deadly to archers and cannons',
  },
  demon: { name: 'Mahasona', hp: 450, atk: 16, rng: 0.8, cd: 1.5, spd: 1.5, sight: 8, cost: {}, t: 1, pop: 0, icon: 'mask' },
  cannon: {
    name: 'Cannon',
    hp: 130,
    atk: 48,
    rng: 7.5,
    cd: 4.2,
    spd: 1,
    sight: 7,
    cost: { wood: 150, gem: 150 },
    t: 20,
    pop: 2,
    icon: 'cannon',
    ranged: 1,
    siege: 1,
    era: 3,
    mil: 1,
    noair: 1,
  },
  truck: {
    name: 'Armoured truck',
    hp: 250,
    atk: 9,
    rng: 4.5,
    cd: 0.7,
    spd: 3,
    sight: 6,
    cost: { wood: 120, stone: 60, gem: 80 },
    t: 14,
    pop: 2,
    icon: 'truck',
    ranged: 1,
    era: 5,
    mil: 1,
    veh: 1,
  },
  tank: {
    name: 'Tank',
    hp: 640,
    atk: 46,
    rng: 6,
    cd: 3.2,
    spd: 1.6,
    sight: 7,
    cost: { wood: 80, stone: 220, gem: 220 },
    t: 22,
    pop: 3,
    icon: 'tank',
    ranged: 1,
    era: 5,
    mil: 1,
    veh: 1,
    noair: 1,
    siege: 1,
  },
  heli: {
    name: 'Gunship',
    hp: 230,
    atk: 13,
    rng: 4.5,
    cd: 0.9,
    spd: 3.4,
    sight: 8,
    cost: { wood: 100, stone: 80, gem: 240 },
    t: 20,
    pop: 2,
    icon: 'heli',
    ranged: 1,
    era: 5,
    mil: 1,
    air: 1,
  },
};
const UN = {
  hero: ['', 'Dutugemunu', 'Parakramabahu', 'Rajasinha', 'Keppetipola', 'General', 'Star commander'],
  boat: ['', 'Oruwa', 'Oruwa', 'Oruwa', 'Oruwa', 'Motorboat', 'Hover boat'],
  demon: ['', 'Mahasona', 'Mahasona', 'Mahasona', 'Mahasona', 'Mahasona', 'Mahasona'],
  soldier: ['', 'Spearman', 'Swordsman', 'Kandyan guard', 'Rifleman', 'Ranger', 'Sentinel'],
  archer: ['', 'Archer', 'Archer', 'Archer', 'Musketeer', 'Marksman', 'Laser archer'],
  rider: ['', 'Horseman', 'Horseman', 'Horseman', 'Dragoon', 'Biker', 'Hover rider'],
  elephant: ['', 'War elephant', 'War elephant', 'War elephant', 'War elephant', 'Armoured elephant', 'Mech elephant'],
  cannon: ['', 'Cannon', 'Cannon', 'Cannon', 'Field gun', 'Artillery', 'Plasma cannon'],
  worker: ['', 'Villager', 'Villager', 'Villager', 'Villager', 'Worker', 'Technician'],
  truck: ['', '', '', '', '', 'Armoured truck', 'Hover truck'],
  tank: ['', '', '', '', '', 'Tank', 'Hover tank'],
  heli: ['', '', '', '', '', 'Gunship', 'Drone'],
};
const BN = {
  school: ['', 'Pirivena', 'Pirivena', 'Pirivena', 'Mission school', 'School', 'Academy'],
  heal: ['', 'Ayurveda hall', 'Ayurveda hall', 'Ayurveda hall', 'Ayurveda hall', 'Ayurveda clinic', 'Wellness pod'],
  builder: ['', 'Builder hut', 'Builder hut', 'Builder hut', 'Works yard', 'Works depot', 'Drone bay'],
  hospital: ['', '', '', '', 'Hospital', 'Hospital', 'Med-centre'],
};
const bname = (t, team) => (BN[t] && BN[t][G.era[team]]) || BL[t].name;
const uname = (t, team) => (UN[t] || [])[G.era[team]] || U[t].name;
const BL = {
  palace: {
    name: 'Palace',
    s: 2,
    hp: 1600,
    sight: 8,
    cost: { wood: 300, stone: 200 },
    t: 60,
    pop: 10,
    atk: 5,
    rng: 6,
    cd: 2,
    train: ['worker', 'hero'],
    tech: ['baskets', 'masonry'],
    drop: 1,
    icon: 'palace',
    gar: 12,
  },
  house: { name: 'Home', s: 1, hp: 320, sight: 3, cost: { wood: 30 }, t: 10, pop: 6, icon: 'house' },
  bodhi: {
    name: 'Sacred Bo tree',
    s: 2,
    hp: 600,
    sight: 6,
    cost: { wood: 60, stone: 60, gem: 40 },
    t: 20,
    heal: 1.5,
    hrng: 5,
    uniq: 1,
    icon: 'bodhi',
    d: 'Around it your people heal, take 15% less damage and gather 10% faster. Only one',
  },
  store: { name: 'Storehouse', s: 1, hp: 420, sight: 4, cost: { wood: 60 }, t: 14, drop: 1, icon: 'store' },
  paddy: { name: 'Paddy field', s: 1, hp: 160, sight: 2, cost: { wood: 45 }, t: 8, flat: 1, icon: 'paddy' },
  wewa: { name: 'Irrigation tank', s: 2, hp: 500, sight: 3, cost: { stone: 80, wood: 40 }, t: 20, flat: 1, icon: 'wewa' },
  barracks: {
    name: 'Barracks',
    s: 2,
    hp: 850,
    sight: 4,
    cost: { wood: 150 },
    t: 22,
    train: ['soldier', 'archer'],
    tech: ['steel', 'armor'],
    icon: 'barracks',
  },
  angam: {
    name: 'Angampora hall',
    s: 2,
    hp: 800,
    sight: 4,
    cost: { wood: 140, gem: 50 },
    t: 22,
    train: ['fighter'],
    icon: 'angam',
    era: 2,
    d: 'Trains masters of the old fighting art',
  },
  stable: {
    name: 'Elephant kraal',
    s: 2,
    hp: 850,
    sight: 4,
    cost: { wood: 150, stone: 80 },
    t: 28,
    train: ['rider', 'elephant'],
    icon: 'stable',
    era: 2,
  },
  tower: {
    name: 'Watchtower',
    s: 1,
    hp: 700,
    sight: 7,
    cost: { wood: 50, stone: 100 },
    t: 24,
    atk: 8,
    rng: 6,
    cd: 1.5,
    icon: 'tower',
    era: 2,
    gar: 5,
  },
  heal: {
    name: 'Ayurveda hall',
    s: 1,
    hp: 420,
    sight: 4,
    cost: { wood: 80, food: 40 },
    t: 18,
    heal: 4,
    hrng: 3,
    icon: 'heal',
    era: 2,
  },
  market: { name: 'Market', s: 2, hp: 700, sight: 4, cost: { wood: 175 }, t: 24, icon: 'market', era: 2 },
  cinnamon: {
    name: 'Cinnamon garden',
    s: 2,
    hp: 350,
    sight: 3,
    cost: { wood: 120, food: 60 },
    t: 20,
    prod: { rate: 0.9, max: 3 },
    flat: 1,
    icon: 'cinnamon',
    era: 3,
  },
  tea: {
    name: 'Tea estate',
    s: 2,
    hp: 400,
    sight: 3,
    cost: { wood: 160, stone: 60 },
    t: 24,
    prod: { rate: 1.3, max: 4 },
    flat: 1,
    icon: 'tea',
    era: 4,
  },
  foundry: {
    name: 'Foundry',
    s: 2,
    hp: 750,
    sight: 4,
    cost: { wood: 200, stone: 100 },
    t: 28,
    train: ['cannon'],
    icon: 'foundry',
    era: 3,
  },
  sigiriya: {
    name: 'Sigiriya',
    s: 3,
    hp: 3500,
    sight: 12,
    cost: { stone: 500, food: 300, gem: 200 },
    t: 70,
    atk: 12,
    rng: 8,
    cd: 1.1,
    lm: 1,
    icon: 'sigiriya',
    era: 1,
    d: 'Rock fortress. Its archers shoot far.',
  },
  samudra: {
    name: 'Parakrama Samudra',
    s: 3,
    hp: 2500,
    sight: 5,
    cost: { stone: 400, wood: 300, gem: 150 },
    t: 60,
    lm: 1,
    flat: 1,
    icon: 'samudra',
    era: 2,
    d: 'Great reservoir. All paddies grow 40% faster.',
  },
  kpalace: {
    name: 'Kandy Royal Palace',
    s: 3,
    hp: 3200,
    sight: 7,
    cost: { wood: 500, stone: 400, gem: 300 },
    t: 70,
    lm: 1,
    pop: 10,
    icon: 'kpalace',
    era: 3,
    d: 'All units train 30% faster.',
  },
  ninearch: {
    name: 'Nine Arch Bridge',
    s: 3,
    hp: 3000,
    sight: 6,
    cost: { stone: 700, wood: 300, gem: 300 },
    t: 70,
    lm: 1,
    icon: 'ninearch',
    era: 4,
    d: 'Railway. All units move 20% faster.',
  },
  lotus: {
    name: 'Lotus Tower',
    s: 2,
    hp: 2600,
    sight: 14,
    cost: { stone: 600, gem: 500, wood: 200 },
    t: 70,
    lm: 1,
    icon: 'lotus',
    era: 5,
    d: 'Shows the whole island and every enemy.',
  },
  lighthouse: {
    name: 'Galle Lighthouse',
    s: 2,
    hp: 2400,
    sight: 16,
    cost: { stone: 500, wood: 200, gem: 250 },
    t: 60,
    lm: 1,
    icon: 'lighthouse',
    era: 4,
    d: 'Sees far over the sea. Fishing boats catch 50% more.',
  },
  indhall: {
    name: 'Independence Hall',
    s: 3,
    hp: 3000,
    sight: 7,
    cost: { stone: 600, wood: 400, gem: 400 },
    t: 70,
    lm: 1,
    pop: 25,
    icon: 'indhall',
    era: 5,
    d: 'Room for 25 more people. Villagers work 10% faster.',
  },
  wall: { name: 'Wall', s: 1, hp: 650, sight: 2, cost: { stone: 6, wood: 4 }, t: 4, icon: 'wall', wall: 1 },
  gate: { name: 'Gate', s: 1, hp: 1000, sight: 3, cost: { stone: 20, wood: 15 }, t: 10, icon: 'gate', wall: 1 },
  fishhut: { name: 'Fishing hut', s: 1, hp: 350, sight: 5, cost: { wood: 60 }, t: 12, train: ['boat'], icon: 'fish', shore: 1 },
  pen: {
    name: 'Buffalo pen',
    s: 2,
    hp: 350,
    sight: 3,
    cost: { wood: 90 },
    t: 16,
    prod: { rate: 0.8, max: 2, res: 'food' },
    flat: 1,
    icon: 'buffalo',
  },
  shrine: { name: 'Thovil ground', s: 2, hp: 500, sight: 4, cost: { wood: 80, gem: 40 }, t: 18, icon: 'mask', rit: 1 },
  school: {
    name: 'Pirivena',
    s: 2,
    hp: 650,
    sight: 4,
    cost: { wood: 140, stone: 40 },
    t: 22,
    icon: 'school',
    d: 'Learning: eras and research finish faster, villagers work faster (up to 3 levels)',
  },
  builder: {
    name: 'Builder hut',
    s: 1,
    hp: 400,
    sight: 5,
    cost: { wood: 70 },
    t: 12,
    icon: 'hammer',
    rep: 14,
    rrng: 6,
    d: 'Craftsmen repair damaged buildings nearby',
  },
  hospital: {
    name: 'Hospital',
    s: 2,
    hp: 950,
    sight: 5,
    cost: { wood: 150, stone: 150, gem: 80 },
    t: 26,
    heal: 11,
    hrng: 6,
    cure: 1,
    icon: 'hospital',
    era: 4,
    d: 'Strong healing in a wide ring. Cures fever.',
  },
  garage: {
    name: 'Motor pool',
    s: 2,
    hp: 1150,
    sight: 5,
    cost: { wood: 200, stone: 200 },
    t: 28,
    train: ['truck', 'tank'],
    icon: 'truck',
    era: 5,
    d: 'Armoured trucks and tanks',
  },
  airfield: {
    name: 'Airfield',
    s: 2,
    hp: 1000,
    sight: 8,
    cost: { stone: 250, gem: 150, wood: 100 },
    t: 30,
    train: ['heli'],
    icon: 'heli',
    era: 5,
    d: 'Gunships and drones. Only ranged units and towers can hit them.',
  },
  aa: {
    name: 'Air defence',
    s: 1,
    hp: 900,
    sight: 9,
    cost: { stone: 120, gem: 80 },
    t: 20,
    atk: 36,
    rng: 8.5,
    cd: 0.9,
    aa: 1,
    icon: 'radar',
    era: 5,
    d: 'Shoots down aircraft',
  },
  spire: {
    name: 'Lanka Sky Spire',
    s: 3,
    hp: 5000,
    sight: 9,
    cost: { stone: 1200, gem: 1200, food: 800, wood: 600 },
    t: 110,
    lm: 1,
    icon: 'spire',
    era: 6,
    d: 'Keep it standing 2 minutes to win.',
  },
};
const BUILDS = [
  'house',
  'paddy',
  'pen',
  'store',
  'fishhut',
  'wewa',
  'builder',
  'shrine',
  'bodhi',
  'school',
  'barracks',
  'angam',
  'stable',
  'tower',
  'wall',
  'gate',
  'heal',
  'hospital',
  'market',
  'cinnamon',
  'tea',
  'foundry',
  'garage',
  'airfield',
  'aa',
  'palace',
];
const LMS = ['sigiriya', 'samudra', 'kpalace', 'ninearch', 'lighthouse', 'lotus', 'indhall', 'spire'];
const TECH = {
  baskets: { name: 'Big baskets', cost: { food: 100, wood: 100 }, t: 20 },
  masonry: { name: 'Masonry', cost: { stone: 150, wood: 100 }, t: 24, era: 2 },
  steel: { name: 'Steel weapons', cost: { wood: 100, gem: 100 }, t: 24, era: 2 },
  armor: { name: 'Padded armour', cost: { food: 120, gem: 100 }, t: 24, era: 3 },
};
const eraOK = (team, d) => !d.era || G.era[team] >= d.era;
const RITS = {
  sanni: {
    name: 'Sanni Yakuma',
    icon: 'mask',
    cost: { food: 100, gem: 60 },
    t: 15,
    d: 'Cures fever and blesses your people: +20% work for 2 min',
  },
  kohomba: {
    name: 'Kohomba Kankariya',
    icon: 'food',
    cost: { food: 60, wood: 120, gem: 60 },
    t: 18,
    d: 'Harvest festival: paddies, herds and fishing +50% for 3 min',
  },
  rata: {
    name: 'Rata Yakuma',
    icon: 'worker',
    cost: { food: 150, gem: 60 },
    t: 16,
    d: 'Blessing of children: villagers train twice as fast for 3 min',
  },
  gara: {
    name: 'Gara Yakuma',
    icon: 'shield',
    cost: { stone: 60, gem: 140 },
    t: 18,
    d: 'Protection: your people and buildings take 30% less damage for 2 min',
  },
  samayama: {
    name: 'Mahasona Samayama',
    icon: 'fire',
    cost: { food: 100, gem: 180 },
    t: 22,
    d: 'Banish demons: burns every Mahasona near you and guards your land for 3 nights',
  },
};
RITS.perahera = {
  name: 'Esala Perahera',
  icon: 'festival',
  at: 'palace',
  era: 2,
  cost: { food: 220, gem: 80 },
  t: 14,
  d: 'Elephants and dancers walk around the palace. For 2 minutes work and training are 25% faster and everyone heals',
};
const RIT = RITS.sanni,
  ritK = (q) => (q.rit === 1 || q.rit === true ? 'sanni' : q.rit);
const qT = (q) => (q.t ? q.t : q.rit ? RITS[ritK(q)].t : q.u ? U[q.u].t : q.tech ? TECH[q.tech].t : ERAS[q.era].t),
  qCost = (q) => (q.c ? q.c : q.rit ? RITS[ritK(q)].cost : q.u ? U[q.u].cost : q.tech ? TECH[q.tech].cost : ERAS[q.era].cost),
  qIcon = (q) => (q.up ? 'up' : q.rit ? RITS[ritK(q)].icon : q.u ? U[q.u].icon : q.tech ? 'up' : 'crown');
const lvM = (b) => 1 + 0.25 * (((b && b.lv) || 1) - 1);
function upCost(b) {
  const d = BL[b.type],
    m = b.lv == 2 ? 1.3 : 0.8,
    c = {};
  for (const [k, v] of Object.entries(d.cost)) c[k] = Math.max(5, Math.round((v * m) / 5) * 5);
  c.gem = (c.gem || 0) + (d.wall ? 5 : 35 * b.lv);
  return c;
}
const upTime = (b) => Math.max(5, Math.round(BL[b.type].t * 0.7 * b.lv));
const canUp = (b) => b.done && (b.lv || 1) < 3 && b.type != 'spire';
const buff = (team, k) => !!(G.buff && G.buff[team] && G.buff[team][k] > G.t);
const nightN = () => Math.floor(G.t / 240);
function schoolF(team) {
  let s = 0;
  for (const e of G.ents) if (e.kind == 'b' && e.team == team && e.type == 'school' && e.done) s += lvM(e);
  return Math.min(3, s);
}
const MKB = { food: 100, wood: 100, stone: 130 };
const LIGHT = {
  palace: 90,
  bodhi: 60,
  angam: 46,
  house: 40,
  heal: 44,
  tower: 54,
  barracks: 48,
  market: 50,
  foundry: 56,
  store: 34,
  sigiriya: 90,
  kpalace: 100,
  ninearch: 70,
  lotus: 140,
  spire: 160,
};
/* one day lasts DAY seconds: sunrise at 0, sunset near 0.6, night until 0.94 */
const DAY = 300;
const dayPart = () => (G.forceN != null ? (G.forceN > 0 ? 0.56 + 0.2 * G.forceN : 0.3) : (G.t / DAY + 0.03) % 1);
const nightF = () => {
  if (G.forceN != null) return G.forceN;
  const p = dayPart(),
    s = (a, b) => {
      const t = Math.max(0, Math.min(1, (p - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
  return s(0.59, 0.71) * (1 - s(0.89, 0.975));
};
const PAL = [null, '#2f7fd6', '#d2453b', '#2f9e58', '#e0a020', '#8a4fd0', '#e07ab0', '#22a7a7', '#8a5a34', '#6a2a8a'],
  PALD = [null, '#1f5aa0', '#9a2c22', '#1f6e3c', '#a57210', '#5f3396', '#a84e7e', '#157474', '#5e3b1f', '#3a1450'];
const tcol = (t) => PAL[G && G.col ? G.col[t] : t],
  tdark = (t) => PALD[G && G.col ? G.col[t] : t];
/* teams 1..MAXP are players (1 is always the player on this device), 9 is the spirit world */
const MAXP = 8,
  DT = 9;
const isP = (t) => t >= 1 && t <= MAXP;
const ally = (a, b) => a == b || G.side[a] == G.side[b];
const foe = (a, b) => a != 0 && b != 0 && G.side[a] != G.side[b];
const alive = (e) => !!e && !e.dead;
const aiM = (t) => (G.ais[t] ? G.ais[t].mult : 1);
const blessed = (team) => G.bless && G.bless[team] > G.t;
const eraMul = (team) => 1 + 0.12 * (G.era[team] - 1);
/* soldiers fight better when their hero stands near */
function heroNear(team, u) {
  if (u.x == null || u.type == 'hero') return false;
  let C = G.heroC;
  if (!C || G.t - C.t > 0.5 || G.t < C.t) C = G.heroC = { t: G.t, L: G.ents.filter((e) => e.type == 'hero' && e.hp > 0) };
  for (const h of C.L) if (h.team == team && Math.abs(h.x - u.x) < 4.5 && Math.abs(h.y - u.y) < 4.5) return true;
  return false;
}
/* medals for enemies beaten: three steps, each +12% attack and +10% health */
const RANKS = [3, 7, 14];
const atkMul = (team, u) =>
  U[u.type].mil
    ? eraMul(team) *
      (G.tech[team].steel ? 1.25 : 1) *
      (blessed(team) ? 1.1 : 1) *
      (1 + 0.12 * (u.rank || 0)) *
      (buff(team, 'horn') ? 1.3 : 1) *
      (heroNear(team, u) ? 1.2 : 1)
    : 1;
const isAir = (e) => e && e.kind == 'u' && !!(U[e.type] || {}).air;
function canHit(a, t) {
  const ad = a.kind == 'b' ? BL[a.type] : U[a.type];
  if (!ad) return true;
  const ta = isAir(t);
  if (ad.aa) return ta;
  if (ta) return !!(ad.ranged || (a.kind == 'b' && ad.atk)) && !ad.noair;
  return true;
}
function bonus(a, tg) {
  const at = a.type,
    tv = tg.kind == 'u' && U[tg.type] && U[tg.type].veh;
  if (a.kind == 'b' && BL[at] && BL[at].aa) return 1;
  if (at == 'cannon') return tg.kind == 'b' ? 3 : tv ? 1.2 : 0.5;
  if (at == 'tank') return tg.kind == 'b' ? 2.2 : tv ? 1.6 : 0.8;
  if (at == 'truck') return tg.kind == 'b' ? 0.4 : tv ? 0.6 : 1.5;
  if (at == 'heli') return tg.kind == 'b' ? 0.6 : tv ? 1.8 : 1;
  if (tv) return at == 'archer' ? 0.7 : at == 'elephant' ? 1 : at == 'hero' ? 0.9 : 0.45;
  if (isAir(tg)) return at == 'archer' ? 1.5 : 1;
  if (tg.kind == 'b')
    return at == 'elephant' ? 3 : at == 'worker' ? 0.5 : at == 'archer' || a.kind == 'b' ? 0.35 : at == 'rider' ? 0.8 : 1;
  const tt = tg.type;
  if (at == 'soldier' && (tt == 'rider' || tt == 'elephant')) return 2.4;
  if (at == 'archer' && tt == 'soldier') return 1.5;
  if (at == 'rider' && (tt == 'archer' || tt == 'worker' || tt == 'cannon' || tt == 'fighter')) return 2;
  if (at == 'fighter') return tt == 'archer' || tt == 'cannon' ? 2 : tt == 'elephant' || tt == 'rider' ? 0.7 : 1.1;
  if (at == 'elephant' && tt != 'soldier') return 1.3;
  return 1;
}

const CH = [
  {
    id: 'harvest',
    name: 'First Harvest',
    icon: 'food',
    goal: ['food', 500],
    med: [150, 210, 300],
    kind: 'eco',
    check: (S) => S.stat.gath.food >= 500,
    prog: (S) => S.stat.gath.food / 500,
  },
  {
    id: 'village',
    name: 'Growing Village',
    icon: 'pop',
    goal: ['pop', 30],
    med: [300, 420, 600],
    kind: 'eco',
    check: (S) => popOf(1) >= 30,
    prog: (S) => popOf(1) / 30,
  },
  {
    id: 'gems',
    name: 'Gem Rush',
    icon: 'gem',
    goal: ['gem', 400],
    med: [300, 420, 600],
    kind: 'eco',
    check: (S) => S.stat.gath.gem >= 400,
    prog: (S) => S.stat.gath.gem / 400,
  },
  { id: 'fort', name: 'Defend Sigiriya', icon: 'sigiriya', goal: ['wave', 6], med: [0.75, 0.45, 0], kind: 'fort', score: 'hp' },
  { id: 'raid', name: "Kandula's Charge", icon: 'elephant', goal: ['palace', 1], med: [150, 220, 330], kind: 'raid' },
];

const popOf = (team) => {
  let p = 0;
  for (const e of G.ents) if (e.kind == 'u' && e.team == team) p += U[e.type].pop;
  return p;
};

export {
  popOf,
  RES,
  RNAME,
  ERAS,
  ROMAN,
  STY,
  U,
  bname,
  uname,
  BL,
  BUILDS,
  LMS,
  TECH,
  eraOK,
  RITS,
  ritK,
  qT,
  qCost,
  qIcon,
  lvM,
  upCost,
  upTime,
  canUp,
  buff,
  nightN,
  schoolF,
  MKB,
  LIGHT,
  nightF,
  DAY,
  dayPart,
  PAL,
  tcol,
  tdark,
  MAXP,
  DT,
  isP,
  ally,
  foe,
  alive,
  aiM,
  blessed,
  eraMul,
  atkMul,
  heroNear,
  RANKS,
  isAir,
  canHit,
  bonus,
  CH,
};
