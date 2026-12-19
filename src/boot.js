import { $, me, PROF, save, LKEY, ic, esc, delRuler, useRuler, addRuler } from './core.js';
import { show } from './screens.js';
import { showStart, demo } from './demo.js';
import { startTutorial } from './tutorial.js';
import { invite } from './lobby.js';
import { AUD } from './audio.js';
import { snd } from './loop.js';
import { updSnd } from './ui.js';
import { face } from './guide.js';
import { pagesDone } from './sprites.js';

/* ---------- loading screen: the storyteller talks while the pictures arrive ---------- */
const TIPS = [
  ['Send a scout out early. Quick feet find treasures, cities and enemy camps long before an army does.', 'look'],
  ['A Vedarala with herbs walking behind your soldiers keeps them fighting much longer.', 'calm'],
  ['Every home has beds for six people. A kingdom without homes stops growing.', 'calm'],
  ['When you hear the war horn, ring the palace bell. Your villagers will hide inside.', 'war'],
  ['The Thovil ground holds its rituals with drums and masks. Even Mahasona fears them.', 'wow'],
  ['Kings once built a palace on top of Sigiriya, the Lion Rock. Can you imagine carrying the bricks?', 'smile'],
  ['Parakrama Samudra is so wide that people called it a sea.', 'look'],
  ['Give a building its third level and the roof gets a trim of gold.', 'proud'],
  ['Dig spike pits where raiders come in. They never see them until it is too late.', 'stern'],
  ['Enemy at the gate? Buy Mason\'s lime at the market and your walls take half the damage.', 'war'],
  ['A spear cannot reach the sky. Against aircraft you need archers, towers and guns.', 'stern'],
  ['Tea and cinnamon once brought ships from half the world. They still fill a treasury with gems.', 'think'],
  ['Something shines in the grass? Send a soldier. Old kings hid their treasures everywhere.', 'look'],
  ['Your hero can roar like a lion. Keep friends close when it happens, and enemies closer.', 'war'],
];
const STEPS = ['Gathering the scrolls', 'Raising the island', 'Building the temples', 'Waking the villagers', 'Tuning the bera drums'];
function boot() {
  const bar = $('#l-bar'),
    st = $('#l-stat'),
    tip = $('#l-tip');
  let ti = Math.floor(Math.random() * TIPS.length),
    shown = 0,
    over = false;
  const t0 = performance.now();
  const showTip = () => {
    const [txt, mood] = TIPS[ti++ % TIPS.length];
    tip.textContent = txt;
    $('#l-face').innerHTML = face(mood);
  };
  showTip();
  const tipI = setInterval(showTip, 3600);
  // what the first minute of play needs
  let got = 0;
  const one = (p) => p.then(() => got++, () => got++);
  const pic = (f) =>
    new Promise((ok) => {
      const im = new Image();
      im.onload = im.onerror = ok;
      im.src = new URL(f, document.baseURI).href;
    });
  const jobs = [
    document.fonts ? document.fonts.ready : Promise.resolve(),
    ...['guide', 'icons', 'cursors', 'poster', 'units/worker_m1', 'units/worker_f1', 'units/soldier1', 'units/archer1', 'units/elephant1'].map((f) => pic(f + '.webp')),
  ];
  jobs.forEach(one);
  const tick = () => {
    if (over) return;
    const s = (performance.now() - t0) / 1000,
      real = 0.35 * (got / jobs.length) + 0.65 * pagesDone(),
      full = real >= 1 || s > 25; // never lock anybody out because one picture is missing
    shown = Math.min(full ? 1 : 0.97, Math.max(shown, Math.min(real, s / 3.2)));
    bar.style.width = (shown * 100).toFixed(1) + '%';
    st.textContent = shown >= 1 ? 'Ready' : `${STEPS[Math.min(STEPS.length - 1, Math.floor(shown * STEPS.length))]}… ${Math.round(shown * 100)}%`;
    if (shown >= 1) {
      over = true;
      clearInterval(tipI);
      setTimeout(route, 350);
      return;
    }
    setTimeout(tick, 60);
  };
  tick();
}
function route() {
  if (!me()) return showLogin(PROF.list.length ? 'list' : 'new');
  if (!save.intro) {
    show('title');
    showStart();
    return;
  }
  if (!me().tut) {
    startTutorial();
    return;
  }
  demo();
  invite();
}
/* ---------- rulers (simple sign-in on this device) ---------- */
let loginTitle = 'king';
function showLogin(mode) {
  const c = $('#l-card');
  if (mode == 'list' && PROF.list.length) {
    c.innerHTML = `<h2>Choose your ruler</h2><p>Who is playing today?</p><div class="rlist">${PROF.list
      .slice()
      .sort((a, b) => (b.last || 0) - (a.last || 0))
      .map((p) => {
        let m = 0;
        try {
          const s = JSON.parse(localStorage.getItem(LKEY + '.' + p.id) || '{}');
          m =
            Object.values(s.ch || {})
              .concat(Object.values(s.st || {}))
              .filter((x) => x && x.m).length + Object.values(s.sk || {}).reduce((a, b) => a + (+b || 0), 0);
        } catch (e) {}
        return `<div class="ruler card pn" data-r="${p.id}"><span class="port">${ic(p.title == 'queen' ? 'flower' : 'crown')}</span><span style="min-width:0"><b>${esc(p.name)}</b><span class="s">${p.title == 'queen' ? 'Queen' : 'King'} · ${m} medals and wins</span></span><button class="del" data-del="${p.id}" title="Remove">${ic('trash')}</button></div>`;
      })
      .join(
        '',
      )}</div><button class="btn" id="l-new">${ic('plus')}New ruler</button>${me() ? `<button class="btn" id="l-cancel">${ic('back')}Back</button>` : ''}`;
    if ($('#l-cancel')) $('#l-cancel').onclick = () => show('title');
    c.querySelectorAll('[data-r]').forEach(
      (el) =>
        (el.onclick = (e) => {
          const dl = e.target.closest('[data-del]');
          if (dl) {
            e.stopPropagation();
            if (dl.classList.contains('sure')) {
              delRuler(dl.dataset.del);
              showLogin(PROF.list.length ? 'list' : 'new');
            } else {
              dl.classList.add('sure');
              dl.textContent = 'Remove?';
              setTimeout(() => {
                if (dl.isConnected) {
                  dl.classList.remove('sure');
                  dl.innerHTML = ic('trash');
                }
              }, 3000);
            }
            return;
          }
          AUD.init();
          useRuler(el.dataset.r);
          snd(620, 0.05);
          updSnd();
          route();
        }),
    );
    $('#l-new').onclick = () => showLogin('new');
    show('login');
    return;
  }
  c.innerHTML = `${face('bow', 'lg')}<h2>Ayubowan!</h2><p>I am the storyteller of Rajarata. A new chapter begins today. Whose name shall I write in my book?</p>
  <input id="l-name" maxlength="16" placeholder="Your name" autocomplete="nickname" enterkeyhint="go">
  <div class="ttl"><button class="btn ${loginTitle == 'king' ? 'on' : ''}" data-t="king">${ic('crown')}King<small>රජු</small></button><button class="btn ${loginTitle == 'queen' ? 'on' : ''}" data-t="queen">${ic('flower')}Queen<small>බිසව</small></button></div>
  <button class="btn go" id="l-go" style="font-size:20px">${ic('play')}Enter the kingdom</button>${PROF.list.length ? `<button class="btn" id="l-back">${ic('back')}Back</button>` : ''}`;
  c.querySelectorAll('[data-t]').forEach(
    (b) =>
      (b.onclick = () => {
        loginTitle = b.dataset.t;
        c.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b));
        snd(540, 0.04);
      }),
  );
  const inp = $('#l-name'),
    go = () => {
      const n = inp.value.replace(/\s+/g, ' ').trim();
      if (!n) {
        inp.focus();
        inp.style.borderColor = 'var(--bad)';
        snd(140);
        return;
      }
      AUD.init();
      addRuler(n.slice(0, 16), loginTitle);
      updSnd();
      snd(720, 0.06);
      route();
    };
  $('#l-go').onclick = go;
  inp.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key == 'Enter') go();
  };
  inp.onkeyup = (e) => e.stopPropagation();
  if ($('#l-back')) $('#l-back').onclick = () => showLogin('list');
  show('login');
  setTimeout(() => {
    try {
      inp.focus({ preventScroll: true });
    } catch (e) {}
  }, 60);
}
function updRuler() {
  const p = me();
  $('#t-ruler').hidden = !p;
  if (p) {
    $('#t-ruler')
      .querySelector('use')
      .setAttribute('href', p.title == 'queen' ? '#i-flower' : '#i-crown');
    $('#t-rname').textContent = (p.title == 'queen' ? 'Queen ' : 'King ') + p.name;
  }
}
$('#t-ruler').onclick = () => {
  snd(500, 0.04);
  showLogin('list');
};
$('#t-tut').onclick = () => {
  snd(500, 0.04);
  startTutorial();
};

export { updRuler, boot };
