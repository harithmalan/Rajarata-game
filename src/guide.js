import { G, $, me, persistP, rTitle, rName, paused } from './core.js';
import { ERAS, nightF, popOf, isP, alive, foe } from './data.js';
import { capOf, afford } from './sim.js';

/* ---------- the storyteller: he teaches, warns and tells the story ---------- */
const MOOD = { calm: 0, look: 1, stern: 2, smile: 3, think: 4, war: 5, wow: 6, worry: 7, bow: 8, proud: 9 };
const WHO = 'The storyteller';
const face = (m = 'calm', cls = '') => {
  const n = MOOD[m] || 0;
  return `<i class="face ${cls}" style="background-position:${(n % 5) * 25}% ${n > 4 ? 100 : 0}%"></i>`;
};
const hon = () => rTitle() + ' ' + rName();

let cur = null,
  wait = [],
  quiet = 0,
  scan = 0,
  seenG = null,
  T = {};
/* say something in the corner of the screen; it never blocks the game */
function say(txt, mood = 'calm', secs) {
  if (!G || G.demo || G.mode == 'tutorial') return;
  wait.push({ txt, mood, secs: secs || 4 + txt.length * 0.055 });
  if (wait.length > 2) wait.shift();
}
/* once for every ruler */
function once(key, txt, mood) {
  const p = me(),
    S = p ? p.tips || (p.tips = {}) : T;
  if (S[key] || quiet > 0) return false;
  S[key] = 1;
  if (p) persistP();
  say(txt, mood);
  quiet = 22;
  return true;
}
const STORY = {
  kashyapa: ['In the year 477 a king who feared his own brother climbed a rock of 200 metres and built a palace among the clouds. Build it again, and hold it.', 'look'],
  parakrama: ['King Parakramabahu said that not one drop of rain should reach the sea without serving the people. Drought is here. Dig, and dig fast!', 'stern'],
  danture: ['The forests of Danture swallowed an army in 1594. Wait for them in the passes, not in front of your gate.', 'war'],
  galle: ['Ships from half the world come to Galle for a stick of cinnamon. Grow it, sell it, and be richer than your rival.', 'proud'],
  rails: ['They told us no bridge could cross that valley without steel. We built it with nine arches of stone. Show me how.', 'smile'],
  mahaweli: ['The longest river of the island can light every home and water every field. Guide it well.', 'think'],
  peace: ['This is the saddest chapter in my book. For twenty-six years brothers fought brothers, and every side buried its children. I will not tell it as a glory. Keep the families safe, and help them build again.', 'worry'],
  sky: ['I have told stories for a thousand years, and this one has no ending yet. Raise the Spire, and write it yourself.', 'wow'],
};
const LAND = {
  setu: ['This is Rama Setu, the bridge of sand. When the sea rises, armies wade slowly. March at low tide!', 'look'],
  gini: ['Gini Duwa, the island of fire. Keep away from the glowing stones, but come back for the gems they leave.', 'worry'],
  lanka: ['Our own Lanka. The ancient cities still give food and gems to whoever holds them. Send soldiers there early.', 'calm'],
};
function open() {
  const g = G;
  T = {};
  quiet = 14;
  if (g.mode == 'story' && g.opt.st && STORY[g.opt.st.id]) say(...STORY[g.opt.st.id]);
  else if (g.mode == 'survival') say(`Every wave is bigger than the last, ${hon()}. Walls and towers first, glory later.`, 'war');
  else if (g.mode == 'skirmish') {
    const L = LAND[g.opt.mt] || ['This land is young and has no name yet. Give it one, and I will write it in my book.', 'smile'];
    say(`Ayubowan, ${hon()}! ` + L[0], L[1]);
  }
}
/* looks over the kingdom once a second and gives the advice a new ruler needs */
function advise() {
  const t = G.t,
    W = [],
    M = [];
  let demon = null,
    raid = 0,
    hurt = 0,
    kinds = {};
  for (const e of G.ents) {
    if (e.team == 1) {
      if (e.kind == 'u') (e.type == 'worker' ? W : M).push(e);
      else kinds[e.type] = (kinds[e.type] || 0) + 1;
      if (e.kind == 'b' && e.done && e.hp < e.max * 0.6) hurt++;
    } else if (e.type == 'demon') demon = e;
    else if (e.kind == 'u' && isP(e.team) && foe(1, e.team)) raid++;
  }
  const idle = W.filter((u) => u.st == 'idle').length,
    R = G.res[1],
    era = G.era[1];
  if (demon && !T.demon) {
    T.demon = 1;
    quiet = 0;
    say('Listen... the drums have stopped. Mahasona walks tonight! Keep the villagers inside and meet him with many spears.', 'wow');
    quiet = 20;
    return;
  }
  if (!demon) T.demon = 0;
  if (quiet > 0) return;
  if (idle > 1 && t > 25 && once('idle', 'Some villagers stand with empty hands. Tap the villager button at the top to find them, then send them to trees, stone or bananas.', 'look')) return;
  if (popOf(1) >= capOf(1) && once('pop', 'Nobody new can come, there is no bed left! Build homes, each one has room for 6 people.', 'worry')) return;
  if (R.food < 40 && t > 60 && once('food', 'The rice pots are nearly empty. Build a paddy field near an irrigation tank, it never runs out.', 'worry')) return;
  if (nightF() > 0.5 && once('night', 'Night falls. Soldiers see less far in the dark, and on some nights something worse than an army walks out of the jungle.', 'think')) return;
  if (hurt && once('repair', 'That building is burning. Tap a villager and then the building to repair it, or raise a builder hut nearby.', 'stern')) return;
  if (era < 6 && afford(1, ERAS[era + 1].cost) && t > 90 && once('era' + era, `The stores are full enough for a new age. Tap the palace and press the crown: ${ERAS[era + 1].name} is waiting.`, 'proud')) return;
  if (M.length > 4 && !kinds.heal && era > 1 && once('heal', 'Your army is growing. An Ayurveda hall heals everyone who rests beside it.', 'smile')) return;
  if (M.length > 3 && once('group', 'Press Ctrl and a number to remember a group of soldiers, then that number to call them again. On a phone, use the army button.', 'calm')) return;
  if (kinds.barracks && !kinds.shrine && t > 200 && once('shrine', 'Build a Thovil ground. Our dancers and drums can cure fever, bless the harvest, and even burn a demon.', 'look')) return;
  if (t > 240 && !kinds.market && era > 1 && once('market', 'Too much wood and no gems? A market turns one into the other.', 'smile')) return;
}
function guideTick(dt) {
  const box = $('#guide');
  if (!G || G.demo || G.mode == 'tutorial' || G.over) {
    if (!box.hidden) box.hidden = true;
    document.body.classList.remove('telling');
    cur = null;
    wait = [];
    seenG = null;
    return;
  }
  if (document.querySelector('.screen:not([hidden])') || paused) {
    box.hidden = true;
    document.body.classList.remove('telling');
    return;
  }
  if (seenG !== G) {
    seenG = G;
    cur = null;
    wait = [];
    if (G.t < 5) open();
  }
  quiet -= dt;
  scan -= dt;
  if (scan <= 0) {
    scan = 1;
    if (G.t > 12 && !cur && !wait.length) advise();
  }
  if (cur) {
    cur.t += dt;
    const n = Math.min(cur.txt.length, Math.ceil(cur.t * 60));
    if (n != cur.n) {
      cur.n = n;
      $('#guide .txt').textContent = cur.txt.slice(0, n);
    }
    if (cur.t > cur.secs) close();
  }
  if (!cur && wait.length) {
    cur = Object.assign(wait.shift(), { t: 0, n: 0 });
    box.innerHTML = `${face(cur.mood)}<div class="gb pn"><div class="who">${WHO}</div><div class="txt"></div></div>`;
    box.classList.remove('in');
    void box.offsetWidth;
    box.classList.add('in');
  }
  box.hidden = !cur;
  document.body.classList.toggle('telling', !!cur);
  if (cur) {
    // up to the buttons on the right of the top bar
    const r = $('#h-right').getBoundingClientRect();
    box.style.setProperty('--gr', (r.width ? innerWidth - r.left + 8 : 260) + 'px');
  }
}
function close() {
  cur = null;
  $('#guide').hidden = true;
  document.body.classList.remove('telling');
}
$('#guide').onclick = () => {
  if (cur && cur.n < cur.txt.length) cur.t = cur.txt.length / 60;
  else close();
};

export { face, say as guideSay, once as guideOnce, guideTick, hon, WHO };
