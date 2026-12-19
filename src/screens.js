import { $$, G, $, save, ic, persist, mmss, esc, W, DPR, H, fmt } from './core.js';
import { hideTip, updSnd, updGod, renderSel } from './ui.js';
import { updRuler } from './boot.js';
import { renderRoom, SIDEN, roomAgain } from './lobby.js';
import { ERAS, ROMAN, PAL, CH, LMS, BL, tcol } from './data.js';
import { WORLDS } from './world.js';
import { SIZES, startSkirmish, mapSize, startChallenge, startSurvival } from './setup.js';
import { snd } from './loop.js';
import { genMap } from './map.js';
import { MMC } from './minimap.js';
import { savedMatch } from './save.js';
import { ST, chFmt, chBoard, chMedal, startStory, day } from './story.js';
import { playCine, demo } from './demo.js';
import { leaveRoom } from './net.js';
import { startTutorial } from './tutorial.js';
import { face } from './guide.js';

/* ---------- screens ---------- */
let helpBack = 'title';
function show(id) {
  $$('.screen').forEach((s) => (s.hidden = s.id !== 's-' + id));
  const ing = id == null && G && !G.demo;
  document.body.classList.toggle('menu', !ing);
  $('#hud').hidden = !ing;
  $('#bar').hidden = !ing;
  $('#acts').hidden = !ing;
  if (!ing) $('#god').hidden = true;
  hideTip();
  if (!ing) {
    $('#spire').hidden = true;
    $('#banner').classList.remove('on');
  }
  if (id != null) $('#feed').innerHTML = '';
  if (id == 'skirmish') renderSkirmish();
  if (id == 'challenges') renderCh();
  if (id == 'records') renderRecs();
  if (id == 'survival') $('#sv-best').innerHTML = save.surv ? `${ic('trophy')}Best wave ${save.surv}` : '';
  if (id == 'pause' || id == 'title') updSnd();
  if (id == 'title') {
    updRuler();
    updContinue();
  }
  if (id == 'room') renderRoom();
  if (id == 'pause') updGod();
  if (id == 'story') renderStory();
  if (id == 'help') renderHelp();
  if (id == 'intro') introGo(0);
  if (id == 'title')
    $('#t-eras').innerHTML = ERAS.slice(1)
      .map((e, i) => `<span><b>${ROMAN[i + 1]}</b>${e.name}</span>`)
      .join('');
  if (ing) renderSel(true);
}
const MAPS = () => [
  ...Object.entries(WORLDS).map(([k, w]) => [k, w.name, w.sub]),
  ['rajarata', 'Rajarata', 'Classic 1v1: river and tanks'],
  ['hills', 'Hill Country', 'Classic 1v1: rocks and jungle'],
  ['coast', 'Southern Coast', 'Classic 1v1: palms, lagoons'],
];
const SZN = { '1v1': '1 v 1', '2v2': '2 v 2', '3v3': '3 v 3', '4v4': '4 v 4', ffa: 'Free for all' };
function renderSkirmish() {
  const cur = save.map || 'lanka',
    big = !!WORLDS[cur],
    sz = big ? save.size || '1v1' : '1v1';
  $('#maps').innerHTML = MAPS().map(
    ([k, n, s]) =>
      `<button class="mp pn ${k == cur ? 'on' : ''}" data-m="${k}"><canvas></canvas>${n}<small>${s}</small></button>`,
  ).join('');
  $$('#maps [data-m]').forEach((b) => {
    prevMap(b.querySelector('canvas'), b.dataset.m, SIZES[sz].n);
    b.onclick = () => {
      save.map = b.dataset.m;
      persist();
      snd(480, 0.04);
      renderSkirmish();
    };
  });
  $('#sizes').innerHTML = Object.keys(SIZES)
    .map(
      (k) =>
        `<button class="btn ${k == sz ? 'go' : ''}" data-sz="${k}" ${big || k == '1v1' ? '' : 'disabled'}>${SZN[k]}</button>`,
    )
    .join('');
  $$('#sizes [data-sz]').forEach(
    (b) =>
      (b.onclick = () => {
        save.size = b.dataset.sz;
        persist();
        snd(480, 0.04);
        renderSkirmish();
      }),
  );
  $('#diffs').innerHTML = [1, 2, 3, 4]
    .map(
      (d) =>
        `<button class="card pn dcard" data-d="${d}"><span class="stars">${[1, 2, 3, 4]
          .slice(0, Math.max(3, d))
          .map((i) => ic('star', i > d ? 'off' : ''))
          .join(
            '',
          )}</span><b style="font:700 17px var(--disp)">${['', 'Easy', 'Normal', 'Hard', 'Expert'][d]}</b><span class="goalline muted">${ic('trophy')}${save.sk[d] || 0}</span></button>`,
    )
    .join('');
  $$('#diffs [data-d]').forEach(
    (b) =>
      (b.onclick = () => {
        snd(520, 0.05);
        startSkirmish(+b.dataset.d, cur, sz);
      }),
  );
}
const pvC = new Map();
function prevMap(cv2, mt, cnt = 2) {
  const w = 320,
    h = 160,
    key = mt + (WORLDS[mt] ? cnt : 2);
  cv2.width = w;
  cv2.height = h;
  let im = pvC.get(key);
  if (!im) {
    const big = WORLDS[mt],
      n = big ? mapSize(cnt) : 72,
      o = big
        ? { seed: 2024, type: mt, count: cnt }
        : {
            seed: 2024,
            bases: [
              [n - 17, n - 17, 1],
              [17, 17, -1],
            ],
            mirror: 1,
            type: mt,
          },
      T = genMap(n, o);
    im = document.createElement('canvas');
    im.width = n;
    im.height = n;
    const ix = im.getContext('2d'),
      d = ix.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const col = MMC[T[i].t] || MMC.g;
      d.data.set([...col, 255], i * 4);
    }
    ix.putImageData(d, 0, 0);
    o.bases.forEach((b, i) => {
      ix.fillStyle = PAL[i + 1];
      ix.fillRect(b[0] - 2, b[1] - 2, 5, 5);
    });
    for (const s of o.sites || []) {
      ix.fillStyle = '#fff';
      ix.fillRect(s.x - 1, s.y - 1, 3, 3);
    }
    pvC.set(key, im);
  }
  const x = cv2.getContext('2d'),
    n = im.width,
    k = w / (2 * n);
  x.translate(w / 2, 0);
  x.transform(k, k / 2, -k, k / 2, 0, 0);
  x.imageSmoothingEnabled = false;
  x.drawImage(im, 0, 0);
}
function updContinue() {
  const s = savedMatch(),
    b = $('#t-cont');
  b.hidden = !s;
  if (s) {
    const w = s.opt.st || s.opt.ch || (s.opt.mt && (MAPS().find((m) => m[0] == s.opt.mt) || [])[1]) || s.mode;
    $('#t-cont span').textContent =
      'Continue · ' + String((ST.find((x) => x.id == w) || CH.find((x) => x.id == w) || { name: w }).name) + ' ' + mmss(s.g.t);
  }
}
function renderCh() {
  $('#chs').innerHTML = CH.map((ch, i) => {
    const b = save.ch[ch.id];
    return `<button class="card pn ch" data-ch="${i}"><span class="port">${ic(ch.icon)}</span><span style="flex:1"><b>${ch.name}</b><span class="goalline"><span class="c-${ch.goal[0]}">${ic(ch.goal[0])}</span>${ch.goal[1]}${b ? `<span class="medal m${b.m}" style="margin-left:auto"></span>${chFmt(ch, b.v)}` : ''}</span></span></button>`;
  }).join('');
  $$('[data-ch]').forEach(
    (b) =>
      (b.onclick = () => {
        snd(520, 0.05);
        startChallenge(CH[+b.dataset.ch]);
      }),
  );
}
const boardHTML = (ch) =>
  (chBoard(ch).length ? '' : '<p class="muted" style="margin:4px 0">Not finished yet. Win it once and your time goes here.</p>') +
  '<table class="bd">' +
  chBoard(ch)
    .map(
      (r, i) =>
        `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td><span style="display:inline-flex;gap:6px;align-items:center"><span class="medal m${chMedal(ch, r.v)}"></span>${esc(r.n)}</span></td><td class="r">${chFmt(ch, r.v)}</td></tr>`,
    )
    .join('') +
  '</table>';
const MODEN = { skirmish: 'Skirmish', online: 'Online', survival: 'Survival', challenge: 'Challenge', story: 'Story' };
const hrs = (s) => (s >= 3600 ? Math.floor(s / 3600) + 'h ' : '') + Math.floor((s % 3600) / 60) + 'm';
function renderRecs() {
  const C = save.car || { g: 0, w: 0, t: 0, k: 0, l: 0, ga: 0 },
    R = (save.runs || []).slice(0, 10);
  $('#recs').innerHTML =
    `<div class="card pn"><div class="h3">${ic('crown')}Your reign</div><div class="stats car">${[
      ['flag', C.g, 'games'],
      ['trophy', C.w + (C.g ? ` <small class="muted">${Math.round((C.w / C.g) * 100)}%</small>` : ''), 'won'],
      ['clock', hrs(C.t), 'played'],
      ['sword', fmt(C.k), 'defeated'],
      ['skull', fmt(C.l), 'lost'],
      ['food', fmt(C.ga), 'gathered'],
      ['users', save.mpw || 0, 'online wins'],
    ]
      .map(([i, v, l]) => `<div>${ic(i)}<span>${v}<em>${l}</em></span></div>`)
      .join('')}</div></div>` +
    `<div class="card pn"><div class="h3">${ic('scroll')}Recent games</div>${R.length ? '<table class="bd">' + R.map((r) => `<tr><td>${r.w ? ic('trophy') : ic('skull')}</td><td>${esc(MODEN[r.m] || r.m)} · ${esc(r.n)}${r.df ? ' ' + ['', 'Easy', 'Normal', 'Hard', 'Expert'][r.df] : ''}${r.v != null ? ' · wave ' + r.v : ''}<br><small class="muted">${day(r.d)} · Era ${ROMAN[r.e] || r.e} · ${r.k} defeated</small></td><td class="r">${mmss(r.t)}</td></tr>`).join('') + '</table>' : '<p class="muted" style="margin:4px 0">Finish a game and it shows up here.</p>'}</div>` +
    `<div class="card pn"><div class="h3">${ic('sword')}Skirmish wins</div><div class="stats">${[1, 2, 3, 4].map((d) => `<div><span class="stars">${[1, 2, 3].map((i) => ic('star', i > d ? 'off' : '')).join('')}</span>${save.sk[d] || 0}</div>`).join('')}</div></div><div class="card pn"><div class="h3">${ic('wave')}Survival</div><div class="big">${ic('trophy')}${save.surv || 0}</div></div>` +
    [...ST, ...CH]
      .map((ch) => `<div class="card pn"><div class="h3">${ic(ch.icon)}${ch.name}</div>${boardHTML(ch)}</div>`)
      .join('');
}
function renderStory() {
  $('#st-tell').innerHTML = face('look') + '<p>Sit down, sit down. Eight stories, each of them true in its heart. Which one shall we live again?</p>';
  $('#sts').innerHTML = ST.map((s, i) => {
    const b = save.st[s.id];
    return `<button class="card pn ch st" data-st="${i}"><span class="yr">${s.yr}</span><span class="port">${ic(s.icon)}</span><span style="flex:1;min-width:0"><b>${s.name}</b><span class="sd">${esc(s.d)}</span><span class="goalline">${ic('flag')}${esc(s.goal)}${b ? `<span class="medal m${b.m}" style="margin-left:auto"></span>${chFmt(s, b.v)}` : ''}</span></span></button>`;
  }).join('');
  $$('[data-st]').forEach(
    (b) =>
      (b.onclick = () => {
        snd(520, 0.05);
        startStory(ST[+b.dataset.st]);
      }),
  );
}
const TRACKS = ['Fairytale Waltz', 'Frost Waltz', 'Teller of the Tales', 'Lord of the Land', 'Dhaka', 'Jalandhar', 'Eastern Thought', 'Enchanted Valley', 'Court of the Queen', 'Vadodora Chill Mix', 'Floating Cities', 'Firesong', 'Five Armies', 'Shamanistic'];
function renderHelp() {
  $('#help').innerHTML = `
 <div class="card pn" style="margin-bottom:12px"><div class="h3">${ic('crown')}The six eras</div><div class="tl">${ERAS.slice(1)
   .map((e, i) => `<div><em>${ROMAN[i + 1]}</em>${ic(e.icon)}<b>${e.name}</b><small>${e.yr}</small></div>`)
   .join(
     '',
   )}</div><p class="muted" style="margin:10px 0 0">Advance at your palace with the crown button. Each era unlocks new buildings and units, makes your army 12% stronger, and changes how your kingdom looks.</p></div>
 <div class="hgrid">${[
   [
     ['worker', 'next', 'food', 'wood', 'stone', 'gem'],
     'Gather',
     'Select villagers, then tap (or right-click) fruit groves, jungle, palms, rocks or gem pits. They carry loads to your palace or a storehouse.',
   ],
   [
     ['paddy', 'wewa'],
     'Farm',
     'Paddy fields give endless food. An irrigation tank next to them makes them grow 40% faster. Monsoon rain adds more.',
   ],
   [
     ['hammer', 'next', 'house'],
     'Build',
     'Choose a building from the panel at the bottom, then tap the map. Homes let 6 more people live in your kingdom. Quick actions such as stop, stances and the bell sit on the right.',
   ],
   [
     ['up', 'next', 'star'],
     'Upgrade',
     'Select any finished building and press the upgrade arrow. Level II and III buildings are tougher, produce more, train faster, heal more and hit harder, and they get lanterns, banners and gold trim.',
   ],
   [
     ['hammer', 'school', 'hospital'],
     'Town',
     'A builder hut repairs damaged buildings nearby by itself. A pirivena (school) makes eras and research finish faster and villagers work faster. Hospitals (Era IV) heal a wide ring and cure fever.',
   ],
   [
     ['truck', 'tank', 'heli', 'radar'],
     'Modern army',
     'In Era V the motor pool builds armoured trucks (fast, good against infantry) and tanks (smash buildings and vehicles). The airfield builds gunships, later drones. Only ranged units, towers and air defence guns can hit aircraft.',
   ],
   [
     ['cinnamon', 'tea', 'next', 'gem'],
     'Gems',
     'Gems are your money. Mine gem pits, or send villagers to cinnamon gardens (Kandy era) and tea estates (Ceylon era). Or trade at the market.',
   ],
   [
     ['soldier', 'next', 'rider', 'next', 'archer', 'next', 'soldier'],
     'Counters',
     'Soldiers beat riders and elephants, riders beat archers, archers beat soldiers. Elephants and cannons smash buildings.',
   ],
   [['heal', 'next', 'heart'], 'Heal', 'Hurt units near an Ayurveda hall get their health back.'],
   [
     ['wall', 'gate', 'tower'],
     'Defend',
     'Drag across the map to draw a wall. Gates let only your own people through. Towers shoot at raiders. At a tower, research Arrow slits (stronger, longer shots) and Ramparts (tougher walls).',
   ],
   [
     ['axe', 'cannon', 'bolt'],
     'Save the base',
     'Spike pits are cheap and hidden: enemies walk in, get hurt and slowed, and the pit sets itself again. From Era III build a bastion, a fort whose cannon shells burst among a crowd. In Era V bunkers hold a machine gun, and in Era VI a shield dome makes everything near it take 40% less damage. The market sells Fire arrows, Iron caltrops and Mason\'s lime for when the enemy is at the gate.',
   ],
   [
     ['bell', 'next', 'palace'],
     'Shelter',
     'Ring the palace bell and villagers hide inside the palace, towers, bastions and bunkers. Each one inside adds extra arrows. Tap a damaged building with villagers to repair it.',
   ],
   [
     ['users', 'next', 'star'],
     'Play online',
     'Create a room and send the code or the link to friends, or press Quick match. Up to 8 seats: team up or fight each other, and AI fills empty seats. If a player drops out, AI plays for them until they return. If the host leaves, the match ends.',
   ],
   [
     ['star', 'flag'],
     'Three battlefields',
     'Lanka: hold the ancient cities for steady food and gems. Rama Setu: the tide covers the causeways, and armies wade slowly at high tide. Gini Duwa: the volcano throws fire, and leaves gems where it lands.',
   ],
   [['shield', 'pin', 'sword'], 'Stances', 'Choose for your army: chase enemies, defend a spot, or hold position.'],
   [['fish', 'boat', 'buffalo'], 'More food', 'A fishing hut by the water sends out oruwa canoes. A buffalo pen gives curd.'],
   [
     ['mask', 'next', 'heart'],
     'Thovil',
     'The Thovil ground holds five rituals with drums and chanting. Sanni Yakuma cures fever, Kohomba Kankariya boosts the harvest, Rata Yakuma speeds up new villagers, Gara Yakuma protects from harm, and Mahasona Samayama banishes demons.',
   ],
   [
     ['king', 'hero', 'next', 'star'],
     'Your hero',
     'Call one hero at the palace. Soldiers near the hero hit 20% harder. Press the lion (or R) for a roar that hurts and stuns every enemy around. Soldiers who beat 3, 7 and 14 enemies earn golden marks: each gives +12% attack and +10% health.',
   ],
   [
     ['relic', 'next', 'conch', 'leaf', 'scroll'],
     'Treasures',
     'Golden lights in the wild are old shrines. Walk up to one to take its treasure, then tap it in your bag (bottom left) to use it. The market sells some of them too. New ones appear every few minutes.',
   ],
   [
     ['scroll', 'next', 'gem'],
     'Storyteller’s tasks',
     'In skirmish and survival the storyteller asks for small deeds: a harvest, a new field, a treasure. Finish them in time for gems, goods or a treasure.',
   ],
   [
     ['festival', 'elephant', 'bodhi'],
     'Perahera and Bo tree',
     'From Era II the palace can hold the Esala Perahera: for 2 minutes work and training are 25% faster and everyone heals. A sacred Bo tree heals, protects and cheers everyone around it.',
   ],
   [
     ['angam', 'next', 'fighter'],
     'Angampora',
     'The hall trains masters of the old fighting art. They are quick and deadly to archers and cannons, but weak against riders and elephants.',
   ],
   [
     ['pin', 'next', 'heart'],
     'Scouts and healers',
     'The palace trains scouts: fast, with sharp eyes. A new scout sets off to explore by itself and runs from fights; press Explore (X) to send it out again. From Era II the Ayurveda hall trains healers (Vedarala) who walk with your army and heal the wounded around them.',
   ],
   [
     ['trash', 'house'],
     'Pull down, send away',
     'Select your own building or units and press the red Destroy button (or Delete) twice. An unfinished building gives most of its cost back.',
   ],
   [
     ['flag', 'users'],
     'Computer allies',
     'Allies defend your buildings when they are attacked and join your attacks. Mark a place on the map (Alt + click, or the flag in the players list) and they march there.',
   ],
   [
     ['worker', 'next', 'house'],
     'Run!',
     'Villagers run from demons and raiders. They hide in the nearest palace or tower, then go back to work when it is safe.',
   ],
   [
     ['moon', 'mask'],
     'Mahasona',
     'On some nights the demon Mahasona walks out of the jungle to hunt villagers. Defeat him for 120 gems.',
   ],
   [
     ['sword', 'palace'],
     'Win',
     'Destroy the rival palace. Or raise the Lanka Sky Spire in Era VI and keep it standing for 2 minutes. Your starting corner changes every match.',
   ],
   [
     ['scroll', 'sigiriya'],
     "Lanka's Story",
     "Eight scenes from Sri Lankan history, from Kashyapa's Rock to the year 3000. Each has its own goal and medals.",
   ],
   [
     ['crown', 'user'],
     'Rulers',
     'Tap your name at the top-left of the main menu to switch rulers or add a new one. Each ruler keeps their own progress on this device. The cap button replays the tutorial.',
   ],
   [
     ['bolt'],
     'God mode',
     'For testing: turn it on from the pause menu. Endless resources, instant building and training, no damage and the whole map shown.',
   ],
   [
     ['army', 'box'],
     'Controls',
     'Phone: tap to select, tap the map to give orders, drag to move, pinch to zoom. Computer: left-click or drag a box to select, right-click to order, Ctrl + 1–9 to save groups. Hold Shift to give several orders in a row.',
   ],
   [['rain', 'moon'], 'Weather', 'Monsoon rain comes every few minutes. Night falls often; your buildings light up.'],
 ]
   .map(
     ([is, t, p]) =>
       `<div class="card pn hc"><div class="ics">${is.map((i) => (i == 'next' ? ic('next', 'ar') : ic(i))).join('')}</div><b>${t}</b><p>${p}</p></div>`,
   )
   .join('')}</div>
 <div class="card pn" style="margin-top:12px"><div class="h3">${ic('landmark')}Landmarks</div>${LMS.map((k) => `<div class="lmrow">${ic(BL[k].icon)}<div><b>${BL[k].name}</b> <span class="muted">· Era ${ROMAN[BL[k].era]}</span><br><span>${BL[k].d}</span></div></div>`).join('')}</div>`;
  $('#help').insertAdjacentHTML(
    'beforeend',
    `<div class="card pn credits" style="margin-top:12px"><div class="h3">${ic('music')}Credits</div><p><b>Music</b> by Kevin MacLeod (<a href="https://incompetech.com" target="_blank" rel="noopener">incompetech.com</a>), licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons: By Attribution 4.0</a>: ${TRACKS.join(', ')}.</p><p><b>Film music</b>: NoToneTyrone, "Voices of Bulgaria", licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">Creative Commons BY 3.0</a> (<a href="https://soundcloud.com/notonetyrone" target="_blank" rel="noopener">soundcloud.com/notonetyrone</a>), via BreakingCopyright. The storyteller's voice was made with Kokoro, an open text-to-speech model.</p><p><b>Sound effects</b> are free CC0 recordings from OpenGameArt (Kenney, rubberduck) and SFX Kit by Wyzowl, with drums, conch and bells made in code. <b>Pictures</b> were modelled and rendered in Blender for this game.</p></div>`,
  );
  $('#s-help .back').onclick = () => show(helpBack);
  helpBack = 'title';
}
/* intro */
const INTRO = [
  {
    yr: '377 BC',
    t: 'The land of kings',
    p: 'In Rajarata, kings rule from Anuradhapura. They build great cities, giant tanks to hold the rain, and a fortress on the Lion Rock.',
    ill: ['palace', 'elephant', 'sigiriya'],
  },
  {
    yr: '1055',
    t: 'Water is life',
    p: 'Polonnaruwa rises around the Sea of Parakrama. Paddy fields turn the dry plains green.',
    ill: ['wewa', 'samudra', 'paddy'],
  },
  {
    yr: '1469 – 1815',
    t: 'Spice and hill country',
    p: 'The Kingdom of Kandy guards the mountains. Cinnamon and gems draw traders from across the ocean.',
    ill: ['cinnamon', 'kpalace', 'gem'],
  },
  {
    yr: '1815 – 2027',
    t: 'Tea, rails and a new nation',
    p: 'Tea covers the hills and trains cross the Nine Arch Bridge. Then Colombo reaches for the sky with the Lotus Tower.',
    ill: ['tea', 'ninearch', 'lotus'],
  },
  {
    yr: '3000',
    t: 'Your story begins',
    p: 'Lead your people through six eras, from ancient Anuradhapura to Lanka 3000. Defeat rival kingdoms, or raise the Sky Spire.',
    ill: ['crown', 'spire', 'star'],
  },
];
let introI = 0;
function introGo(i) {
  introI = i;
  const s = INTRO[i],
    b = $('#ic-body');
  b.classList.remove('slide');
  void b.offsetWidth;
  b.classList.add('slide');
  b.innerHTML = `<div class="ill">${s.ill.map((x) => `<div>${ic(x)}</div>`).join('')}</div><div class="yr">${s.yr}</div><h3>${s.t}</h3><p>${s.p}</p>`;
  $('#ic-dots').innerHTML = INTRO.map((_, k) => `<i class="${k == i ? 'on' : ''}"></i>`).join('');
  $('#ic-next').innerHTML = i == INTRO.length - 1 ? `Play${ic('play')}` : `Next${ic('next')}`;
}
$('#ic-next').onclick = () => {
  snd(500, 0.04);
  if (introI < INTRO.length - 1) introGo(introI + 1);
  else {
    save.intro = 1;
    persist();
    show('title');
  }
};
$('#ic-skip').onclick = () => {
  save.intro = 1;
  persist();
  show('title');
};
$$('[data-go]').forEach(
  (b) =>
    (b.onclick = () => {
      snd(480, 0.04);
      if (b.dataset.go == 'intro') {
        playCine();
        return;
      }
      show(b.dataset.go);
    }),
);
$('#sv-go').onclick = () => {
  snd(520, 0.05);
  startSurvival();
};
function confetti() {
  const cc = $('#confetti'),
    x = cc.getContext('2d');
  cc.hidden = false;
  cc.width = W * DPR;
  cc.height = H * DPR;
  const C = ['#d8b257', '#b0822a', '#fff', '#2f7fd6', '#3d8f37', '#f08ac0'],
    P2 = Array.from({ length: 150 }, () => ({
      x: Math.random() * W,
      y: -20 - Math.random() * H * 0.6,
      vx: (Math.random() - 0.5) * 60,
      vy: 80 + Math.random() * 120,
      r: Math.random() * 6,
      s: 4 + Math.random() * 5,
      c: C[Math.floor(Math.random() * C.length)],
    }));
  let t0 = performance.now();
  (function f(now) {
    const dt = Math.min(0.05, (now - t0) / 1000);
    t0 = now;
    x.setTransform(DPR, 0, 0, DPR, 0, 0);
    x.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of P2) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += dt * 6;
      if (p.y < H + 20) alive++;
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.r);
      x.fillStyle = p.c;
      x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      x.restore();
    }
    if (alive && !$('#s-result').hidden) requestAnimationFrame(f);
    else {
      x.clearRect(0, 0, W, H);
      cc.hidden = true;
    }
  })(t0);
}
function showResult(win, medal, val, best, why) {
  const S = G.stat,
    mode = G.mode,
    ch = G.opt.ch || G.opt.st;
  const title = mode == 'survival' ? 'Waves survived' : win ? (why == 'spire' ? 'The Sky Spire stands!' : 'Victory') : 'Defeat';
  const head =
    mode == 'survival'
      ? `<div class="big">${ic('wave')}${val}</div>`
      : win
        ? `<div class="big">${ic(why == 'spire' ? 'spire' : 'trophy')}${medal ? `<span class="medal m${medal}" style="width:46px;height:46px;border-width:4px"></span>` : ''}</div>`
        : `<div class="big" style="color:var(--bad)">${ic('skull')}</div>`;
  const mp = G.mp,
    ppl =
      G.pl.length > 2 || mp
        ? `<div class="plist">${G.pl
            .slice()
            .sort((a, b) => a.side - b.side)
            .map(
              (p) =>
                `<span><i class="dot" style="background:${tcol(p.team)}"></i>${esc(p.name)} · ${SIDEN[p.side] || p.side}</span>`,
            )
            .join('')}</div>`
        : '';
  const v =
    (mode == 'challenge' || mode == 'story') && win
      ? `<div class="goalline" style="font-size:20px">${ic(ch.score == 'hp' ? 'heart' : 'clock')}${chFmt(ch, val)}${best ? `<span class="muted">· New best</span>` : ''}</div>`
      : mode == 'survival' && medal
        ? `<div class="goalline"><span class="medal m${medal}"></span>${best ? 'New best' : ''}</div>`
        : '';
  $('#result').innerHTML =
    `<div class="top"><h2>${title}</h2></div><div class="card pn" style="display:flex;flex-direction:column;gap:14px">${head}${v}
 <div class="goalline muted">${ic('crown')}Era ${ROMAN[G.era[1]]} · ${ERAS[G.era[1]].name}</div>
 <div class="stats"><div title="Time">${ic('clock')}${mmss(G.t)}</div><div title="Enemies defeated">${ic('sword')}${S.kills}</div><div title="Units lost">${ic('skull')}${S.lost}</div><div title="Units trained">${ic('pop')}${S.trained}</div>${S.relics ? `<div title="Treasures found">${ic('relic')}${S.relics}</div>` : ''}${S.quests ? `<div title="Tasks done for the storyteller">${ic('scroll')}${S.quests}</div>` : ''}<div class="c-food" title="Food">${ic('food')}<span style="color:var(--ink)">${fmt(S.gath.food)}</span></div><div class="c-wood" title="Wood">${ic('wood')}<span style="color:var(--ink)">${fmt(S.gath.wood)}</span></div><div class="c-stone" title="Stone">${ic('stone')}<span style="color:var(--ink)">${fmt(S.gath.stone)}</span></div><div class="c-gem" title="Gems">${ic('gem')}<span style="color:var(--ink)">${fmt(S.gath.gem)}</span></div></div>
 ${ppl}${ch ? boardHTML(ch) : ''}
 <div class="acts"><button class="btn go" id="r-again">${ic(mp ? 'users' : 'retry')}${mp ? 'Back to the room' : 'Play again'}</button><button class="btn" id="r-home">${ic('home')}Menu</button></div></div>`;
  const peace = G.opt.st && G.opt.st.id == 'peace';
  const say = peace
    ? win
      ? ['The guns are quiet. The families are home. Let us never forget the ones who did not come back, from any side.', 'bow']
      : ['The hospital is gone, and the people have nowhere to go. War takes everything. Try again, and protect them.', 'worry']
    : win
      ? ['They will sing of this day for a thousand years. I will make sure of it!', 'proud']
      : mode == 'survival'
        ? [val >= 10 ? 'Even the sea was afraid of your walls. What a story!' : 'The sea always comes back, and so do we. Once more?', val >= 5 ? 'smile' : 'think']
        : ['Every great story has a dark chapter. This was yours. Turn the page, and try again.', 'worry'];
  $('#result .card').insertAdjacentHTML('afterbegin', `<div class="tell">${face(say[1])}<p>${say[0]}</p></div>`);
  show('result');
  $$('#result .big').forEach((x) => x.classList.add('pop'));
  if ((win || medal) && !peace) confetti();
  $('#r-again').onclick = mp ? roomAgain : restart;
  $('#r-home').onclick = () => {
    if (mp) leaveRoom();
    demo();
    show(mode == 'challenge' ? 'challenges' : mode == 'story' ? 'story' : 'title');
  };
}
function restart() {
  const m = G.mode;
  if (m == 'tutorial') return startTutorial();
  if (m == 'skirmish') startSkirmish(G.diff, G.opt.mt, G.opt.cfg.size || '1v1');
  else if (m == 'survival') startSurvival();
  else if (m == 'story') startStory(G.opt.st);
  else startChallenge(G.opt.ch);
}

const set_helpBack = (v) => (helpBack = v);
export { helpBack, show, prevMap, confetti, showResult, restart, set_helpBack };
