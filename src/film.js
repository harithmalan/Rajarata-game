import { $, save } from './core.js';
import { AUD } from './audio.js';
import { face } from './guide.js';
import { show } from './screens.js';

/* ---------- the opening film ----------
   Ten shots modelled and rendered in Blender (art/cine.py, art/cine.sh) in one small video. The words
   are put on top here, so they stay sharp and can be changed without rendering anything again.
   The storyteller's voice (Kokoro TTS, art/voice.sh) and the music under it ("Voices of Bulgaria" by
   NoToneTyrone, CC BY 3.0) are one sound file, cine/film.mp3, kept in step with the video. */
const T = 100 / 21; // seconds of one shot
const SHOTS = [
  { d: T, m: 'calm', y: '', t: 'Lanka', si: 'ලංකාව', s: 'Come, sit by the fire. I will tell you of an island in the middle of the ocean.' },
  { d: T, m: 'bow', y: '377 BC', t: 'Anuradhapura', s: 'Kings dug lakes as wide as the sky, and raised domes white as the moon.' },
  { d: T, m: 'look', y: '477', t: 'Sigiriya', s: 'One king feared his brother so much, he built his palace on top of a rock.' },
  { d: T, m: 'war', y: '1055', t: 'Polonnaruwa', s: 'Invaders came over the sea. Our elephants answered them.', fx: ['war', 0.1] },
  { d: 84 / 21, m: 'wow', y: '', t: 'Mahasona', si: 'මහසෝනා', s: 'Some nights, when the drums fell silent, he walked out of the trees...', fx: ['lion', 2.9] },
  { d: T, m: 'smile', y: '1469', t: 'Kandy', s: 'In the hills, a last kingdom kept its spice, its gems and its fire.' },
  { d: T, m: 'think', y: '1815', t: 'Ceylon', s: 'Then came tea and steam, and arches of stone across the green valleys.' },
  { d: T, m: 'proud', y: '2027', t: 'Modern Lanka', s: 'We learned to light the night with our own hands.' },
  { d: T, m: 'wow', y: '3000', t: 'Lanka 3000', s: 'And one day we will climb higher than any king ever dreamed.' },
  { d: 6, m: 'bow', y: '', t: 'RAJARATA', si: 'රජරට', s: 'But who led them? That page is still empty. Write it with me.', end: 1 },
];
let run = null,
  voice = null;
const filmOn = () => !!run;
const soundOn = () => !!save.sound || save.music !== 0;
/* start the voice in step with the picture; if the browser will not play it, the game's own music plays instead */
function speak(R, t) {
  if (!soundOn()) return;
  const a = voice || (voice = new Audio());
  if (!a.src) {
    a.preload = 'auto';
    a.src = new URL('cine/film.mp3', document.baseURI).href;
  }
  a.volume = 0.95;
  a.currentTime = t;
  R.vo = 1;
  const p = a.play();
  if (p)
    p.catch(() => {
      if (run !== R) return;
      R.vo = 0;
      AUD.setScene('film');
    });
}

/* plays the film; calls done() when it ends or is skipped, or fail() when this browser cannot play it */
function playFilm(done, fail) {
  const v = $('#cin-vid');
  stop();
  const R = (run = { i: -1, done, t0: performance.now(), raf: 0, started: false });
  const broken = () => {
    if (run !== R) return;
    stop();
    fail();
  };
  v.hidden = false;
  v.muted = true; // the film has no sound of its own, the music comes from the game
  v.onerror = broken;
  v.src = new URL('cine/film.mp4', document.baseURI).href;
  v.currentTime = 0;
  document.body.classList.add('film');
  $('#cin-cap').innerHTML = $('#cin-tell').innerHTML = '';
  show('cine');
  AUD.setScene(soundOn() ? 'hush' : 'film');
  const p = v.play();
  if (p) p.catch(() => {});
  const tick = () => {
    if (run !== R) return;
    R.raf = requestAnimationFrame(tick);
    const t = v.currentTime;
    if (!R.started) {
      if (t > 0) {
        R.started = true;
        speak(R, t);
      } else if (performance.now() - R.t0 > 9000) broken(); // a very slow line: use the version made by the game itself
      return;
    }
    if (R.vo && voice) {
      // the picture waits for the network now and then: the voice waits with it
      const stall = v.paused || v.readyState < 3;
      if (stall && !voice.paused) voice.pause();
      else if (!stall) {
        if (voice.paused && !voice.ended) voice.play().catch(() => {});
        if (Math.abs(voice.currentTime - t) > 0.3) voice.currentTime = t;
      }
    }
    let i = 0,
      a = 0;
    while (i < SHOTS.length - 1 && t >= a + SHOTS[i].d) a += SHOTS[i++].d;
    const S = SHOTS[i];
    if (i != R.i) {
      R.i = i;
      R.fx = false;
      R.said = -1;
      const cap = $('#cin-cap');
      cap.classList.remove('on');
      void cap.offsetWidth;
      cap.className = 'on' + (S.end ? ' end' : '');
      cap.innerHTML = `${S.y ? `<div class="y">${S.y}</div>` : ''}<div class="t">${S.t}</div>${S.si ? `<div class="si">${S.si}</div>` : ''}`;
      $('#cin-tell').innerHTML = `${face(S.m)}<p></p>`;
    }
    const n = Math.min(S.s.length, Math.max(0, Math.floor((t - a - 0.25) * 44)));
    if (n != R.said) {
      R.said = n;
      $('#cin-tell p').textContent = S.s.slice(0, n);
    }
    if (S.fx && !R.fx && t - a >= S.fx[1]) {
      R.fx = true;
      if (save.sound) AUD[S.fx[0]]();
    }
    if (v.ended) finish();
  };
  tick();
}
function stop() {
  if (!run) return;
  cancelAnimationFrame(run.raf);
  run = null;
  const v = $('#cin-vid');
  v.onerror = null;
  v.pause();
  v.removeAttribute('src');
  v.load();
  v.hidden = true;
  if (voice) voice.pause();
  document.body.classList.remove('film');
  $('#cin-tell').innerHTML = '';
  AUD.setScene('');
}
function finish() {
  const d = run && run.done;
  stop();
  if (d) d();
}

export { playFilm, filmOn, finish as endFilm };
