import { save, G } from './core.js';
import { nightF } from './data.js';
import { SFX64 } from './sfx.js';

/* ---------- audio: music, sound effects, nature, voices ----------
   Music: Kevin MacLeod (incompetech.com), CC BY 4.0, in public/music. The opening film has its own sound (film.js).
   Effects: CC0 recordings in public/snd, a few made in code. The credits are in README.md and in the help screen. */
const SCENES = {
  film: ['armies'],
  hush: [],
  menu: ['waltz', 'frost', 'tales'],
  e1: ['lord', 'tales'],
  e2: ['dhaka', 'lord'],
  e3: ['jalandhar', 'eastern'],
  e4: ['enchanted', 'court'],
  e5: ['chill', 'enchanted'],
  e6: ['floating', 'chill'],
  war: ['firesong', 'armies'],
  demon: ['shaman'],
};
const MUSIC_VOL = 0.5,
  SOUND_VOL = 0.6;
const BANK = {
  chop: 3, mine: 3, pick: 2, gem: 3, build: 3, clash: 3, slice: 2, thud: 3, shot: 2, boom: 1, crumble: 2, coins: 2,
  splash: 2, gong: 1, bell: 1, roar: 3, fire: 3, draw: 3, step: 1, click: 1, page: 1, wood: 1,
};
const AUD = (() => {
  let ac = null,
    master,
    mus,
    sfx,
    amb,
    revIn,
    noiseBuf,
    era = 1,
    lastHit = 0,
    lastVoice = 0,
    lastWork = 0,
    warT = -99,
    demonT = -99,
    bird = 0,
    cricket = 0;
  const A = {},
    BUF = {};
  const rr = (a, b) => a + Math.random() * (b - a);
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const url = (p) => new URL(p, document.baseURI).href;
  A.init = () => {
    if (ac) return;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      return;
    }
    master = ac.createDynamicsCompressor();
    master.threshold.value = -10;
    master.ratio.value = 5;
    master.connect(ac.destination);
    mus = gainTo(master, save.music === 0 ? 0 : MUSIC_VOL);
    sfx = gainTo(master, save.sound ? SOUND_VOL : 0);
    amb = gainTo(sfx, 1);
    const rev = ac.createConvolver(),
      L = ac.sampleRate * 2,
      ib = ac.createBuffer(2, L, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ib.getChannelData(ch);
      for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.8);
    }
    rev.buffer = ib;
    rev.connect(gainTo(sfx, 0.4));
    revIn = rev;
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    loadS();
    conduct();
    setInterval(conduct, 400);
    document.addEventListener('visibilitychange', conduct);
  };
  async function decode(k, u8) {
    try {
      BUF[k] = await ac.decodeAudioData(u8);
    } catch (e) {}
  }
  async function loadS() {
    for (const [k, v] of Object.entries(SFX64)) {
      const bin = atob(v),
        u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      decode(k, u8.buffer);
    }
    for (const k in BANK)
      for (let i = 1; i <= BANK[k]; i++)
        fetch(url(`snd/${k}${i}.mp3`))
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((b) => b && decode(k + i, b))
          .catch(() => {});
  }

  /* ---------- music: one track at a time, melting into the next ---------- */
  const TR = {};
  let cur = null,
    forced = '',
    scene = '';
  const turn = {};
  function track(k) {
    let t = TR[k];
    if (t) return t;
    const el = new Audio();
    el.src = url(`music/${k}.mp3`);
    el.preload = 'auto';
    const g = gainTo(mus, 0);
    ac.createMediaElementSource(el).connect(g);
    t = TR[k] = { k, el, g, stop: 0 };
    el.onended = () => {
      el.currentTime = 0;
      if (cur == t) {
        turn[scene] = (turn[scene] || 0) + 1;
        cur = null;
        conduct();
      }
    };
    return t;
  }
  function setting() {
    if (forced) return forced;
    if (!G || G.demo) return 'menu';
    const t = ac.currentTime;
    if (t - demonT < 50 && G.ents.some((e) => e.type == 'demon' && e.hp > 0)) return 'demon';
    if (t - warT < 32) return 'war';
    return 'e' + Math.max(1, Math.min(6, era));
  }
  function fade(t, v, sec) {
    const n = ac.currentTime;
    t.g.gain.cancelScheduledValues(n);
    t.g.gain.setTargetAtTime(v, n, sec / 3);
  }
  function conduct() {
    if (!ac) return;
    const on = save.music !== 0 && !document.hidden && ac.state == 'running' && forced != 'hush';
    if (!on) {
      for (const k in TR) TR[k].el.pause();
      return;
    }
    const s = setting(),
      n = ac.currentTime;
    if (s != scene || !cur) {
      scene = s;
      const L = SCENES[s],
        t = track(L[(turn[s] || 0) % L.length]);
      if (t != cur) {
        if (cur) {
          fade(cur, 0, 2.4);
          cur.stop = n + 4;
        }
        cur = t;
        t.stop = 0;
        fade(t, 1, s == 'war' || s == 'demon' ? 1.2 : 3);
      }
    }
    for (const k in TR) {
      const t = TR[k];
      if (t == cur) {
        if (t.el.paused) t.el.play().catch(() => {});
      } else if (!t.el.paused && n > t.stop) t.el.pause();
    }
    nature(n);
  }
  A.playing = () => (cur && !cur.el.paused ? cur.k : '');
  A.setEra = (e) => (era = e || 1);
  A.setScene = (s) => {
    forced = s;
    if (s && TR[SCENES[s][0]]) TR[SCENES[s][0]].el.currentTime = 0;
    conduct();
  };
  A.alert = () => {
    warT = ac ? ac.currentTime : -99;
  };
  A.ctx = () => ac;
  A.setOn = () => {
    if (!ac) return;
    const t = ac.currentTime;
    mus.gain.setTargetAtTime(save.music === 0 ? 0 : MUSIC_VOL, t, 0.2);
    sfx.gain.setTargetAtTime(save.sound ? SOUND_VOL : 0, t, 0.05);
    conduct();
  };

  /* ---------- nature: birds by day, crickets by night ---------- */
  function nature(n) {
    if (!save.sound || !G || G.demo || G.t == null) return;
    const dk = nightF();
    if (dk < 0.35 && !(G.rain > 0) && n > bird) {
      bird = n + rr(5, 14);
      const f = rr(2300, 3800),
        c = 2 + Math.floor(Math.random() * 4),
        p = panTo(amb, rr(-0.8, 0.8)),
        up = Math.random() < 0.5;
      for (let i = 0; i < c; i++) {
        const t = n + i * rr(0.13, 0.2),
          g = gainTo(p);
        g.connect(gainTo(revIn, 0.5));
        env(g, t, 0.015, 0.09, 0.014);
        const o = osc('sine', f * (up ? 0.85 : 1.15), t, 0.12, g);
        o.frequency.exponentialRampToValueAtTime(f * (up ? 1.2 : 0.8), t + 0.09);
      }
    }
    if (dk > 0.5 && n > cricket) {
      cricket = n + rr(0.9, 2.2);
      const f = rr(3900, 4500),
        p = panTo(amb, rr(-0.9, 0.9));
      for (let i = 0; i < 4; i++) {
        const g = gainTo(p);
        env(g, n + i * 0.055, 0.012, 0.03, 0.007);
        osc('sine', f, n + i * 0.055, 0.05, g);
      }
    }
  }

  /* ---------- building blocks ---------- */
  function gainTo(dest, v = 1) {
    const g = ac.createGain();
    g.gain.value = v;
    g.connect(dest);
    return g;
  }
  function panTo(dest, v) {
    if (!ac.createStereoPanner) return dest;
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, v));
    p.connect(dest);
    return p;
  }
  function env(g, t, a, d, v) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function osc(type, f, t, dur, dest) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  function noise(t, dur, dest) {
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    s.connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur);
    return s;
  }
  function filt(type, f, q, dest) {
    const b = ac.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q || 1;
    b.connect(dest);
    return b;
  }
  let sN = 0,
    sT = 0;
  /* a recorded sound; a name from the bank picks one of its takes */
  function play(k, v = 0.3, rate = 1, o = {}) {
    if (!ac || !save.sound) return false;
    const b = BUF[BANK[k] ? k + (1 + Math.floor(Math.random() * BANK[k])) : k];
    if (!b) return false;
    const n = ac.currentTime,
      t = n + (o.d || 0);
    if (n - sT > 0.1) {
      sT = n;
      sN = 0;
    }
    if (++sN > 9) return true;
    const s = ac.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    let d = sfx;
    if (o.pan) d = panTo(d, o.pan);
    if (o.lp) d = filt('lowpass', o.lp, 0.7, d);
    const g = gainTo(d, v);
    if (o.rev) g.connect(gainTo(revIn, o.rev));
    s.connect(g);
    s.start(t);
    if (o.dur) s.stop(t + o.dur);
    return true;
  }

  /* ---------- the drums of the island: geta bera, yak bera, thammattama, daula ---------- */
  function skin(t, f0, f1, dec, v, slap = 0) {
    const g = gainTo(sfx);
    env(g, t, 0.002, dec, v);
    const o = osc('sine', f0, t, dec + 0.05, g);
    o.frequency.exponentialRampToValueAtTime(f1, t + dec * 0.6);
    if (slap) {
      const g2 = gainTo(sfx);
      env(g2, t, 0.001, 0.05, v * slap);
      noise(t, 0.06, filt('bandpass', f0 * 6, 1.5, g2));
    }
  }
  const BERA = {
    geta: [[0, 1, 0.9], [0.14, 0, 0.6], [0.28, 1, 0.5], [0.36, 1, 0.4], [0.5, 0, 0.9], [0.64, 1, 0.5], [0.72, 1, 0.6], [0.86, 2, 1]],
    yak: [[0, 0, 0.7], [0.08, 1, 0.5], [0.16, 1, 0.5], [0.24, 0, 0.7], [0.3, 1, 0.4], [0.36, 1, 0.4], [0.42, 1, 0.5], [0.48, 0, 0.8], [0.56, 1, 0.4], [0.62, 1, 0.4], [0.68, 1, 0.5], [0.74, 1, 0.6], [0.8, 0, 1]],
    thammattama: [[0, 1, 0.8], [0.1, 1, 0.6], [0.2, 1, 0.8], [0.26, 1, 0.5], [0.32, 1, 0.9], [0.5, 1, 0.8], [0.56, 1, 0.6], [0.62, 1, 0.9], [0.74, 0, 1]],
    daula: [[0, 0, 1], [0.3, 1, 0.6], [0.45, 0, 0.9]],
  };
  A.bera = (k = 'geta', when = 0) => {
    if (!ac || !save.sound) return;
    const t = ac.currentTime + 0.02 + when;
    for (const [dt, hi, v] of BERA[k] || BERA.geta) {
      const tt = t + dt * (k == 'yak' ? 0.9 : 1) + rr(0, 0.006);
      if (k == 'thammattama') skin(tt, hi ? 520 : 300, hi ? 380 : 200, 0.09, 0.2 * v, 1.2);
      else if (k == 'daula') skin(tt, hi ? 240 : 95, hi ? 160 : 48, hi ? 0.12 : 0.4, 0.3 * v, hi ? 0.8 : 0.3);
      else if (hi == 2) {
        skin(tt, 170, 60, 0.35, 0.28 * v, 0.4);
        skin(tt, 620, 400, 0.08, 0.1 * v, 0.8);
      } else if (hi) skin(tt, k == 'yak' ? 560 : 640, k == 'yak' ? 420 : 460, 0.07, 0.14 * v, 1);
      else skin(tt, k == 'yak' ? 140 : 120, 55, 0.3, 0.28 * v, 0.3);
    }
  };
  // ankle bells of the dancers
  function anklets(t0, n, gap, v = 0.02) {
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const t = t0 + i * gap + k * 0.012,
          g = gainTo(sfx);
        env(g, t, 0.001, 0.09, v * (i % 4 ? 0.6 : 1));
        osc('sine', rr(5200, 7400), t, 0.1, g);
      }
  }
  /* a Thovil night: drums and ankle bells */
  let chantI = null,
    beat = 0;
  function dance() {
    if (!ac || !save.sound || document.hidden) return;
    beat++;
    A.bera('yak', 0);
    A.bera(beat % 2 ? 'yak' : 'geta', 1.2);
    anklets(ac.currentTime + 0.05, 10, 0.24);
    if (beat % 4 == 0) play('bell', 0.12, 1.1, { d: 1.2, rev: 0.4 });
  }
  A.chantStart = () => {
    A.chantStop();
    if (!ac) return;
    dance();
    chantI = setInterval(dance, 2450);
  };
  A.chantStop = () => {
    if (chantI) clearInterval(chantI);
    chantI = null;
  };

  /* ---------- the conch shell (hakgediya): pure tones with breath, sliding up to the note ---------- */
  A.conch = (dur = 1.6, v = 0.16) => {
    if (!ac || !save.sound) return;
    const t = ac.currentTime,
      g = gainTo(sfx);
    g.connect(gainTo(revIn, 0.9));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.22);
    g.gain.setValueAtTime(v, t + dur - 0.45);
    g.gain.linearRampToValueAtTime(0, t + dur);
    [1, 2, 3, 4].forEach((m, i) => {
      const o = osc('sine', 205 * m, t, dur, gainTo(g, [1, 0.42, 0.2, 0.07][i]));
      o.frequency.linearRampToValueAtTime(233 * m, t + 0.26);
      o.frequency.setValueAtTime(233 * m, t + dur - 0.4);
      o.frequency.linearRampToValueAtTime(216 * m, t + dur);
    });
    noise(t, dur, filt('bandpass', 700, 1.2, gainTo(g, 0.06)));
  };
  A.bell = (f = 880, v = 0.12) => {
    if (!ac || !save.sound) return;
    const t = ac.currentTime;
    for (const [m, a] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
      const g = gainTo(sfx);
      g.connect(gainTo(revIn, 0.2));
      env(g, t, 0.002, 1.6 / m, v * a);
      osc('sine', f * m, t, 1.8, g);
    }
  };
  const mallet = (t, f, v) => {
    const g = gainTo(sfx);
    g.connect(gainTo(revIn, 0.3));
    env(g, t, 0.003, 0.5, v);
    osc('sine', f, t, 0.6, g);
    const g2 = gainTo(sfx);
    env(g2, t, 0.002, 0.1, v * 0.3);
    osc('sine', f * 3.98, t, 0.15, g2);
  };

  /* ---------- buttons: the pitch asked for tells what kind of touch it is ---------- */
  A.tone = (f, d = 0.08, type = 'square') => {
    if (!ac || !save.sound) return;
    const t = ac.currentTime;
    if (type == 'sawtooth') {
      if (f < 120) play('crumble', 0.5, rr(0.8, 1));
      else {
        play('gong', 0.4, 0.6, { rev: 0.4 });
        mallet(t, 196, 0.12);
        mallet(t + 0.22, 155.6, 0.12);
      }
    } else if (f < 200) {
      play('wood', 0.3, 0.62);
      play('wood', 0.26, 0.55, { d: 0.1 });
    } else if (f < 400) play('page', 0.28, 0.9);
    else if (f < 600) play('click', 0.24, 0.9 + (f - 500) / 900);
    else {
      mallet(t, f * 0.84, 0.07);
      mallet(t + 0.075, f * 1.26, 0.07);
    }
  };
  A.coins = () => play('coins', 0.35, rr(0.95, 1.1));
  // something precious is found
  A.treasure = () => {
    if (!ac || !save.sound) return;
    play('gem', 0.3, 0.9);
    play('coins', 0.25, 1.1, { d: 0.12 });
    const t = ac.currentTime;
    [587.3, 740, 880, 1174.7].forEach((f, i) => mallet(t + 0.1 + i * 0.09, f, 0.08));
  };
  A.lion = () => {
    if (!ac || !save.sound) return;
    play('roar', 0.55, 0.85, { rev: 0.6 });
    play('cinematic-drum-big', 0.35, 1, { d: 0.05 });
  };

  /* ---------- work: an axe in the wood, a pick on the rock ---------- */
  A.work = (k, pan = 0, v = 1) => {
    if (!ac || !save.sound) return;
    const t = ac.currentTime;
    if (t - lastWork < 0.11) return;
    lastWork = t;
    const L = { chop: [0.2, 0.85, 1.1], mine: [0.17, 0.9, 1.25], pick: [0.1, 0.9, 1.3], gem: [0.1, 0.9, 1.2], build: [0.17, 0.9, 1.25] }[k];
    if (L) play(k, L[0] * v, rr(L[1], L[2]), { pan: pan * 0.7 });
  };
  A.complete = (e) => {
    if (!ac || !save.sound) return;
    play('build', 0.35, 1);
    play('build', 0.3, 1.12, { d: 0.14 });
    const t = ac.currentTime + 0.32;
    if (e <= 4) [523.3, 659.3, 784].forEach((f, i) => mallet(t + i * 0.12, f, 0.1));
    else [659.3, 880, 1318.5].forEach((f, i) => mallet(t + i * 0.08, f, 0.08));
  };

  /* ---------- battle ---------- */
  A.hit = (e, ranged, onB, kind) => {
    if (!ac || !save.sound) return;
    const t = ac.currentTime;
    if (t - lastHit < 0.07) return;
    lastHit = t;
    if (kind == 'shell' || kind == 'ball') {
      play('boom', 0.3, rr(0.85, 1.1), { lp: 2600 });
      return;
    }
    if (e >= 6) {
      const g = gainTo(sfx);
      env(g, t, 0.002, 0.13, 0.045);
      const o = osc('sine', rr(1200, 1500), t, 0.14, filt('lowpass', 3000, 1, g));
      o.frequency.exponentialRampToValueAtTime(240, t + 0.13);
      return;
    }
    if (ranged) {
      if (e >= 4) play('shot', 0.2, rr(0.9, 1.2));
      else {
        play('whoosh-fast-hard', 0.1, rr(1.8, 2.4));
        play('thud', 0.12, rr(1.2, 1.6), { d: 0.16 });
      }
      return;
    }
    if (onB) {
      play('thud', 0.32, rr(0.7, 0.95));
      play('chop', 0.16, rr(0.7, 0.9), { d: 0.03 });
      return;
    }
    if (e >= 4 && Math.random() < 0.5) play('thud', 0.25, rr(0.9, 1.2));
    else {
      play('slice', 0.16, rr(1, 1.4));
      play('clash', 0.2, rr(0.95, 1.35), { d: 0.05, rev: 0.12 });
    }
  };
  A.boom = () => {
    if (!ac || !save.sound) return;
    play('boom', 0.5, rr(0.75, 0.95));
    play('crumble', 0.3, rr(0.8, 1), { d: 0.12 });
  };
  A.war = () => {
    if (!ac || !save.sound) return;
    A.bera('thammattama', 0);
    A.bera('thammattama', 0.9);
    A.conch(1.5, 0.12);
  };
  A.alarm = () => {
    if (!ac || !save.sound) return;
    A.bera('thammattama', 0.1);
    for (let k = 0; k < 3; k++) play('bell', 0.3, 1.25, { d: k * 0.42, rev: 0.2 });
  };

  /* ---------- Mahasona ---------- */
  A.demon = () => {
    demonT = ac ? ac.currentTime : -99;
    if (!ac || !save.sound) return;
    play('roar', 0.6, 0.62, { rev: 0.8 });
    play('cinematic-drum-big', 0.4, 0.8, { d: 0.1 });
    A.bera('yak', 0.9);
  };
  A.strike = (fire) => {
    if (!ac || !save.sound) return;
    if (demonT < 0) demonT = ac.currentTime;
    if (fire) {
      play('roar', 0.4, rr(0.65, 0.8), { rev: 0.4 });
      play('fire', 0.45, rr(0.8, 1), { d: 0.08 });
    } else {
      play('swish-hard', 0.3, rr(0.7, 0.9));
      play('fire', 0.22, rr(1.1, 1.4));
      play('thud', 0.35, 0.65, { d: 0.12 });
    }
  };

  /* ---------- great moments ---------- */
  A.thunder = () => play('cinematic-thunder-big', 0.4, rr(0.8, 1), { lp: 2500 });
  A.splash = () => play('splash', 0.16, rr(0.9, 1.2));
  A.fireworks = () => play('celebration-fireworks', 0.3, 1);
  A.eraUp = (e) => {
    if (!ac || !save.sound) return;
    A.bera('geta', 0);
    A.bera('daula', 0.95);
    play('gong', 0.55, 0.8, { d: 0.95, rev: 0.6 });
    setTimeout(() => A.conch(2), 1200);
    if (e >= 5) setTimeout(A.fireworks, 1600);
  };
  A.ritual = () => {
    if (!ac || !save.sound) return;
    A.bera('yak', 0);
    A.bera('yak', 0.9);
    anklets(ac.currentTime, 14, 0.12);
    setTimeout(() => A.conch(1.6), 1500);
  };

  /* ---------- an answer from the people: spoken Sinhala where the device has such a voice, else a small sound of work or arms ---------- */
  A.voice = (fem, text, work) => {
    if (!ac || !save.sound) return;
    const now = ac.currentTime;
    if (now - lastVoice < 0.35) return;
    lastVoice = now;
    try {
      const vs = window.speechSynthesis && text ? speechSynthesis.getVoices().filter((v) => /^si/i.test(v.lang)) : [];
      if (vs.length) {
        const u = new SpeechSynthesisUtterance(text);
        u.voice = vs[0];
        u.lang = vs[0].lang;
        u.rate = 1.15;
        u.pitch = fem ? 1.3 : 0.9;
        u.volume = 0.8;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
        return;
      }
    } catch (e) {}
    if (work) play('step', 0.28, fem ? 1.25 : 1);
    else play('draw', 0.22, rr(0.9, 1.1));
  };
  return A;
})();
window.AUD = AUD;

export { AUD };
