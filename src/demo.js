import { demoing, startSkirmish, set_demoing } from './setup.js';
import { G, $, cam, W, H, save, persist, me } from './core.js';
import { bannerT, setSel, set_bannerT } from './ui.js';
import { mkAI } from './ai.js';
import { clearFog } from './vision.js';
import { iso, ecx, ecy, addB } from './sim.js';
import { AUD } from './audio.js';
import { show } from './screens.js';
import { canPlace } from './place.js';
import { LMS } from './data.js';
import { startTutorial } from './tutorial.js';
import { playFilm, filmOn, endFilm } from './film.js';

/* ---------- title demo ---------- */
function demo(scr = true) {
  set_demoing(true);
  startSkirmish(2, ['lanka', 'setu', 'gini', 'lanka'][Math.floor(Math.random() * 4)]);
  set_demoing(false);
  G.demo = true;
  set_bannerT(0);
  $('#banner').classList.remove('on');

  for (const t of [1, 2]) {
    G.ais[t] = mkAI(t, 3);
    G.ais[t].mult = 1.7;
    G.ais[t].first = 70;
  }
  G.exp.fill(1);
  G.vis.fill(1);
  clearFog();
  for (const t of [1, 2]) Object.assign(G.res[t], { food: 800, wood: 800, stone: 400, gem: 500 });
  const b = G.ents.find((e) => e.team == 1 && e.type == 'palace');
  cam.z = W < 700 ? 0.8 : 1.05;
  const [ix, iy] = iso(ecx(b) - 2, ecy(b) - 2);
  cam.x = ix;
  cam.y = iy + (H * 0.2) / cam.z;
  AUD.setEra(1);
  if (scr) show('title');
  else $('#hud').hidden = $('#bar').hidden = $('#acts').hidden = true;
  setSel([]);
}

/* ---------- cinematic intro ---------- */
let CIN = null;
const SCN = [
  {
    era: 1,
    f: 'sea',
    z: [0.42, 0.55],
    d: 6,
    n: 0,
    cap: '<div class="si">ලංකාව</div><div class="t">Lanka</div><div class="s">An island in the Indian Ocean</div>',
  },
  {
    era: 1,
    f: 'sigiriya',
    z: [0.9, 1.05],
    d: 6,
    n: 0,
    cap: '<div class="y">377 BC</div><div class="t">Anuradhapura</div><div class="s">Kings build great cities, tanks, and a fortress on the Lion Rock</div>',
  },
  {
    era: 2,
    f: 'samudra',
    z: [0.85, 1],
    d: 5.5,
    n: 0,
    cap: '<div class="y">1055</div><div class="t">Polonnaruwa</div><div class="s">The Sea of Parakrama turns the dry plains green</div>',
  },
  {
    era: 3,
    f: 'kpalace',
    z: [0.9, 1.05],
    d: 5.5,
    n: 0,
    cap: '<div class="y">1469</div><div class="t">Kandy</div><div class="s">The hill kingdom guards its spice, its gems and its masks</div>',
  },
  {
    era: 4,
    f: 'ninearch',
    z: [0.85, 1],
    d: 5.5,
    n: 0,
    cap: '<div class="y">1815</div><div class="t">Ceylon</div><div class="s">Tea, cinnamon and the railway change the island</div>',
  },
  {
    era: 5,
    f: 'lotus',
    z: [0.62, 0.75],
    d: 5.5,
    n: 0.85,
    cap: '<div class="y">2027</div><div class="t">Modern Lanka</div><div class="s">The Lotus Tower lights up the night</div>',
  },
  {
    era: 6,
    f: 'spire',
    z: [0.55, 0.68],
    d: 6,
    n: 0.6,
    cap: '<div class="y">3000</div><div class="t">Lanka 3000</div><div class="s">And the story is still being written</div>',
  },
  {
    era: 6,
    f: 'palace',
    z: [0.5, 0.42],
    d: 5,
    n: 0.3,
    cap: '<div class="t" style="font-size:clamp(48px,11vw,96px);letter-spacing:.08em;color:#f2d68a">RAJARATA</div><div class="si">රජරට</div><div class="s">Recreate the memories of ancient Lanka, and how it grew</div>',
  },
];
function playCine() {
  playFilm(introDone, playLive);
}
function playLive() {
  set_demoing(true);
  startSkirmish(2, 'rajarata');
  set_demoing(false);
  G.demo = true;
  G.cine = true;
  G.exp.fill(1);
  G.vis.fill(1);
  clearFog();
  const b = G.ents.find((e) => e.team == 1 && e.type == 'palace');
  G.era[1] = 6;
  const put = (k, r0) => {
    for (let r = r0; r < 20; r++)
      for (let i = 0; i < r * 8; i++) {
        const a = (i / (r * 8)) * 6.283,
          x = Math.round(b.tx + Math.cos(a) * r),
          y = Math.round(b.ty + Math.sin(a) * r);
        if (canPlace(1, k, x, y, true, 1)) return addB(1, k, x, y, true);
      }
  };
  const F = { palace: b };
  for (const k of [
    'house',
    'house',
    'paddy',
    'paddy',
    'wewa',
    'shrine',
    'pen',
    'market',
    'tea',
    'barracks',
    'tower',
    'house',
    'store',
  ])
    put(k, 3);
  for (const k of LMS) F[k] = put(k, 6);
  G.spire = null;
  for (const t of [1, 2]) Object.assign(G.res[t], { food: 2000, wood: 2000, stone: 1500, gem: 1500 });
  const sea = G.tiles.filter((t) => t.t == 'o' && t.x > G.n * 0.55 && t.y > G.n * 0.55);
  F.sea = { tx: (sea[0] || b).x || b.tx, ty: (sea[0] || b).y || b.ty, s: 1 };
  CIN = { i: -1, t: 0, F, b };
  nextScene();
  show('cine');
}
function nextScene() {
  CIN.i++;
  CIN.t = 0;
  if (CIN.i >= SCN.length) {
    endCine();
    return;
  }
  const S = SCN[CIN.i],
    cap = $('#cin-cap');
  cap.className = '';
  cap.style.opacity = 0;
  setTimeout(() => {
    cap.innerHTML = S.cap;
    cap.style.opacity = 1;
  }, 350);
  G.era[1] = G.era[2] = S.era;
  G.forceN = S.n;
  AUD.setEra(S.era);
  const f = CIN.F[S.f] || CIN.b;
  const fx = f.tx != null ? f.tx + (f.s - 1) / 2 : f.x,
    fy = f.ty != null ? f.ty + (f.s - 1) / 2 : f.y;
  const [ix, iy] = iso(fx, fy);
  CIN.from = [ix - 90, iy + 40];
  CIN.to = [ix + 60, iy - 10];
  if (S.f == 'sea') {
    const [bx, by] = iso(CIN.b.tx, CIN.b.ty);
    CIN.from = [ix, iy];
    CIN.to = [bx, by];
  }
}
function cineTick(rdt) {
  if (!CIN) return;
  const S = SCN[CIN.i];
  CIN.t += rdt;
  const k = Math.min(1, CIN.t / S.d),
    e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  cam.x = CIN.from[0] + (CIN.to[0] - CIN.from[0]) * e;
  cam.y = CIN.from[1] + (CIN.to[1] - CIN.from[1]) * e - (W < 700 ? 0 : 20);
  cam.z = (S.z[0] + (S.z[1] - S.z[0]) * e) * (W < 700 ? 0.8 : 1);
  if (CIN.t >= S.d) nextScene();
}
function endCine() {
  CIN = null;
  $('#cin-cap').style.opacity = '';
  introDone();
}
function introDone() {
  save.intro = 1;
  persist();
  const p = me();
  if (p && !p.tut) startTutorial();
  else demo();
}
function showStart() {
  show('start');
}
$('#st-go').onclick = () => {
  AUD.init();
  const a = AUD.ctx();
  if (a && a.state == 'suspended') a.resume();
  playCine();
};
$('#st-skip').onclick = () => {
  introDone();
};
$('#cin-skip').onclick = () => {
  if (filmOn()) endFilm();
  else if (CIN) {
    endCine();
  }
};

export { demo, CIN, playCine, cineTick, showStart };
