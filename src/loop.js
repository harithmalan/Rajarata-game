import { DPR, W, H, cv, G, paused, STEP, cam, $, set_DPR, set_W, set_H } from './core.js';
import { feed, hud, bannerT, tipT, hideTip, openPause, set_bannerT, set_tipT } from './ui.js';
import { TUT, tutTick } from './tutorial.js';
import { clientTick, netTick, heartbeat, NET } from './net.js';
import { tick } from './sim.js';
import { CIN, cineTick } from './demo.js';
import { keys, mouse, ptrs, clampCam } from './input.js';
import { drawMM } from './minimap.js';
import { saveMatch } from './save.js';
import { render } from './render.js';
import { cursorTick } from './cursor.js';
import { skyTick } from './sky.js';
import { AUD } from './audio.js';
import { guideTick } from './guide.js';
import { filmOn } from './film.js';

/* ---------- loop ---------- */
function resize() {
  set_DPR(Math.min(2, devicePixelRatio || 1));
  set_W(innerWidth);
  set_H(innerHeight);
  cv.width = W * DPR;
  cv.height = H * DPR;
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';
}
addEventListener('resize', resize);
let last = performance.now(),
  hudT = 0,
  mmT = 0,
  sim = 0;
let errN = 0,
  saveT = 20;
function frame(now) {
  requestAnimationFrame(frame);
  try {
    frameIn(now);
  } catch (err) {
    errN++;
    console.error(err);
    if (errN < 4) {
      try {
        feed('x', 'Error: ' + String((err && err.message) || err).slice(0, 80), 'bad');
      } catch (_) {}
    }
  }
}
function frameIn(now, hidden) {
  const rdt = Math.min(0.1, (now - last) / 1000),
    time = now / 1000;
  last = now;
  if (filmOn()) return;
  if (TUT) tutTick(rdt);
  if (G) {
    if (G.client) {
      if (!G.over && !G.fresh) clientTick(rdt);
    } else if (G.demo || (G.mp && !G.over) || (!paused && !G.over)) {
      sim += rdt * (G.demo ? 1.5 : G.speed);
      let k = 0;
      while (sim >= STEP && k++ < 10) {
        sim -= STEP;
        tick(STEP);
      }
      if (k >= 10) sim = 0;
    }
    for (const f of G.fx) {
      f.l -= rdt;
      if (f.vx != null) {
        f.x += f.vx * rdt;
        f.y += f.vy * rdt;
      }
    }
    G.fx = G.fx.filter((f) => f.l > 0);
    if (CIN) cineTick(rdt);
    else if (G.demo) {
      cam.x += Math.sin(time * 0.07) * 0.18;
    } else {
      const sp = (700 * rdt) / cam.z;
      if (keys.arrowleft) cam.x -= sp;
      if (keys.arrowright || keys.d) cam.x += sp;
      if (keys.arrowup || keys.w) cam.y -= sp;
      if (keys.arrowdown) cam.y += sp;
      if (mouse.in && !ptrs.size && document.hasFocus()) {
        const m = 10;
        if (mouse.x < m) cam.x -= sp;
        else if (mouse.x > W - m) cam.x += sp;
        if (mouse.y < m) cam.y -= sp;
        else if (mouse.y > H - m) cam.y += sp;
      }
      clampCam();
      hudT -= rdt;
      if (hudT <= 0) {
        hudT = 0.2;
        hud();
      }
      mmT -= rdt;
      if (mmT <= 0) {
        mmT = 0.4;
        drawMM();
      }
    }
  }
  if (G && !paused) skyTick();
  netTick(rdt);
  if (hidden) return;
  saveT -= rdt;
  if (saveT <= 0) {
    saveT = 20;
    if (!paused) saveMatch();
  }
  if (bannerT > 0) {
    set_bannerT(bannerT - rdt);
    if (bannerT <= 0) $('#banner').classList.remove('on');
  }
  if (tipT > 0 && tipT < 50) {
    set_tipT(tipT - rdt);
    if (tipT <= 0) hideTip();
  }
  guideTick(rdt);
  cursorTick(now);
  render(time);
}

/* ---------- sound ---------- */
function snd(f, d = 0.08, type = 'square', v = 0.035) {
  if (G && G.demo) return;
  AUD.tone(f, d, type, v);
}

const wake = () => {
  AUD.init();
  const a = AUD.ctx();
  if (a && a.state == 'suspended') a.resume();
};
addEventListener('pointerdown', wake, true);
addEventListener('keydown', wake, true);
document.addEventListener('visibilitychange', () => {
  heartbeat(document.hidden && G && G.mp && NET.role == 'host');
  if (document.hidden && G && !G.demo && !G.over && !G.mp) openPause();
});

export { frameIn, snd, resize, frame };
