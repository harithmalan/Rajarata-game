import { c, ctx, DPR, H, W, G, cam, TW, TH, set_c } from './core.js';
import { drawGround, drawSites, drawResFast, drawVolcano, drawSiteLabels } from './ground.js';
import { RESOF } from './map.js';
import { BL, ally, tcol, isAir, nightF } from './data.js';
import { ecx, ecy, visE, iso, idx, inb, afford } from './sim.js';
import { drawBld, flag, drawDeco, drawStilt, drawCrit, drawUnit, ell, hpBar, line, drawSay } from './draw.js';
import { unitTick, feet, stand, tall } from './units.js';
import { fogCv, fogFar, EDGE, seaAround } from './vision.js';
import { drawClouds, drawReflections, drawGlitter, drawSky } from './sky.js';
import { drawHover } from './cursor.js';
import { wallLine, boxSel } from './input.js';
import { canPlace } from './place.js';
import { festDraw, festSprite } from './deeds.js';
import { decoSprite, spriteAt } from './sprites.js';

/* a forgotten shrine with a treasure inside */
function drawRelic(r, time) {
  const [ix, iy] = iso(r.x, r.y),
    p = 0.6 + 0.4 * Math.sin(time * 2 + r.x),
    g = c.createRadialGradient(ix, iy - 8, 2, ix, iy - 8, 46);
  g.addColorStop(0, `rgba(255,220,110,${0.5 * p})`);
  g.addColorStop(1, 'rgba(255,200,80,0)');
  c.fillStyle = g;
  c.fillRect(ix - 46, iy - 54, 92, 92);
  const s = decoSprite('relic');
  if (s) spriteAt(s, ix, iy);
  else ell(ix, iy - 6, 8, 6, '#e3b84a');
  for (let k = 0; k < 3; k++) {
    const a = (time * 0.5 + k / 3) % 1;
    c.globalAlpha = 1 - a;
    ell(ix + Math.sin(k * 9 + time) * 12, iy - 8 - a * 34, 1.5, 1.5, '#ffe9a0');
  }
  c.globalAlpha = 1;
}
/* rank marks and stars over a stunned head */
function drawBadge(u, time) {
  const [ix, iy] = feet(u),
    y = iy - tall(u) - 9;
  if (u.rank) {
    c.lineWidth = 2.6;
    for (const w of ['#4a2f0a', '#ffd257']) {
      c.strokeStyle = w;
      c.beginPath();
      for (let k = 0; k < u.rank; k++) {
        c.moveTo(ix - 4, y - k * 3.6);
        c.lineTo(ix, y - 3 - k * 3.6);
        c.lineTo(ix + 4, y - k * 3.6);
      }
      c.stroke();
      c.lineWidth = 1.4;
    }
  }
  if (u.stun > G.t)
    for (let k = 0; k < 3; k++) {
      const a = time * 5 + k * 2.1;
      ell(ix + Math.cos(a) * 9, y + 5 + Math.sin(a) * 3, 1.9, 1.9, '#ffe680');
    }
}

/* ---------- render ---------- */
/* does building b hide any of the people in L that were drawn before it? */
function covers(b, L, out) {
  const d = BL[b.type];
  if (d.flat) return;
  const [bx, by] = iso(ecx(b), ecy(b)),
    w = b.s * 31,
    hh = d.lm ? Math.min(180, b.s * 55) : b.type == 'tower' ? 64 : d.wall ? 26 : 44,
    top = by - b.s * 16 - hh;
  for (const u of L) {
    if (out.has(u)) continue;
    const [ux, uy0] = iso(u.x, u.y),
      uy = uy0 - 14,
      dx = Math.abs(ux - bx);
    if (dx < w * 0.92 && uy > top + 6 && uy < by + b.s * 16 - dx / 2 - 4) out.add(u);
  }
}
function render(time) {
  unitTick(time);
  set_c(ctx);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bg = c.createLinearGradient(0, 0, 0, H);
  const sea = !G ? '#185c84' : seaAround() ? '#2172a3' : G.demo ? '#185c84' : '#0c1c28';
  bg.addColorStop(0, sea);
  bg.addColorStop(1, sea);
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  if (!G) return;
  const z = cam.z,
    wm = [DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cam.x * z), DPR * (H / 2 - cam.y * z)];
  ctx.setTransform(...wm);
  const vx0 = cam.x - W / 2 / z - TW * 2,
    vx1 = cam.x + W / 2 / z + TW * 2,
    vy0 = cam.y - H / 2 / z - 140,
    vy1 = cam.y + H / 2 / z + TH * 2;
  const inView = (x, y) => {
    const ix = (x - y) * 32,
      iy = (x + y) * 16;
    return ix > vx0 && ix < vx1 && iy > vy0 && iy < vy1;
  };
  const objs = [];
  drawGround(time, inView, (x, y, r) => {
    const ix = (x - y) * 32,
      iy = (x + y) * 16,
      a = r * 34,
      b = r * 17;
    return ix + a > vx0 && ix - a < vx1 && iy + b > vy0 && iy - b < vy1;
  });
  drawReflections(time, inView);
  drawGlitter(time, inView);
  drawSites(time);
  for (const t of G.tiles) if (RESOF[t.t] && G.exp[t.y * G.n + t.x] && inView(t.x, t.y)) objs.push({ k: t.x + t.y, t });
  const hideE = (e) => G.cine && e.kind == 'b' && BL[e.type].era > G.era[e.team];
  for (const e of G.ents)
    if (e.kind == 'b' && BL[e.type].flat && inView(ecx(e), ecy(e)) && visE(e) && !hideE(e)) drawBld(e, time);
  drawHover(time);
  for (const e of G.sel) {
    if (e.kind == 'u') {
      const [ix, iy] = feet(e),
        big = e.type == 'elephant' || e.type == 'tank' || e.type == 'truck' || e.type == 'heli';
      c.strokeStyle = e.team == 1 ? '#fff' : ally(1, e.team) ? '#9fe0ff' : '#ff8f84';
      c.lineWidth = 1.8;
      c.beginPath();
      c.ellipse(ix, iy, big ? 27 : e.type == 'rider' || e.type == 'cannon' ? 20 : 13, big ? 13 : e.type == 'rider' || e.type == 'cannon' ? 9.5 : 6.2, 0, 0, 7);
      c.stroke();
    } else {
      const s = e.s,
        pts = [
          iso(e.tx - 0.5, e.ty - 0.5),
          iso(e.tx + s - 0.5, e.ty - 0.5),
          iso(e.tx + s - 0.5, e.ty + s - 0.5),
          iso(e.tx - 0.5, e.ty + s - 0.5),
        ];
      c.strokeStyle = e.team == 1 ? '#fff' : ally(1, e.team) ? '#9fe0ff' : '#ff8f84';
      c.lineWidth = 2;
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
      c.closePath();
      c.stroke();
      const d = BL[e.type],
        rg = d.hrng || d.rng;
      if (rg && e.done) {
        const [cx4, cy4] = iso(ecx(e), ecy(e)),
          R2 = rg + (e.s - 1) / 2 + 0.5;
        c.setLineDash([6, 5]);
        c.strokeStyle = d.heal ? 'rgba(110,220,120,.9)' : 'rgba(255,255,255,.6)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(cx4, cy4, R2 * 45, R2 * 22.6, 0, 0, 7);
        c.stroke();
        c.setLineDash([]);
      }
      if (e.rally && e.team == 1) {
        const [rx, ry] = iso(e.rally.x, e.rally.y);
        c.setLineDash([4, 4]);
        c.strokeStyle = 'rgba(255,255,255,.7)';
        c.beginPath();
        c.moveTo(...iso(ecx(e), ecy(e)));
        c.lineTo(rx, ry);
        c.stroke();
        c.setLineDash([]);
        flag(rx, ry, 18, tcol(1), time);
      }
    }
  }
  for (const e of G.ents) {
    if ((e.kind == 'b' && BL[e.type].flat) || e.gar || hideE(e)) continue;
    const [x, y] = e.kind == 'u' ? stand(e) : [ecx(e), ecy(e)];
    if (!inView(x, y)) continue;
    if (!visE(e)) continue;
    objs.push({ k: e.kind == 'b' ? x + y + (e.s - 1) * 0.5 : x + y + (isAir(e) ? 4 : 0.05), e });
  }
  for (const a of G.crit) {
    if (!inView(a.x, a.y) || (!G.vis[idx(Math.round(a.x), Math.round(a.y))] && !G.demo)) continue;
    objs.push({ k: a.x + a.y, a });
  }
  for (const o of G.deco)
    if (o.k == 'volcano' || inView(o.x + 0.5, o.y + 0.5))
      objs.push({ k: o.x + o.y + (o.k == 'volcano' ? G.n * 0.06 : 1.2), d: o });
  for (const o of G.stilts) if (inView(o.x, o.y)) objs.push({ k: o.x + o.y, s: o });
  for (const r of G.relics) if (inView(r.x, r.y) && G.exp[idx(r.x, r.y)]) objs.push({ k: r.x + r.y, r });
  festDraw((k, x, y, h, kind, i, team) => inView(x, y) && objs.push({ k, f: { x, y, h, kind, i, team } }));
  objs.sort((a, b) => a.k - b.k);
  // people drawn so far, so that a building in front of them can be noticed
  const du = [],
    hid = new Set();
  for (const o of objs) {
    if (o.t) drawResFast(o.t, time);
    else if (o.d) o.d.k == 'volcano' ? drawVolcano(o.d, time) : drawDeco(o.d, time);
    else if (o.s) drawStilt(o.s, time);
    else if (o.r) drawRelic(o.r, time);
    else if (o.f) festSprite(o.f, time);
    else if (o.a) drawCrit(o.a, time);
    else if (o.e.kind == 'b') {
      drawBld(o.e, time);
      if (du.length) covers(o.e, du, hid);
    } else {
      drawUnit(o.e, time);
      if (!isAir(o.e) && o.e.type != 'boat') du.push(o.e);
    }
  }
  // whoever stands behind a building shows through it as a ghost
  for (const u of hid) {
    const [ix, iy] = feet(u);
    c.save();
    c.globalAlpha = 0.5;
    drawUnit(u, time);
    c.restore();
    c.strokeStyle = tcol(u.team);
    c.globalAlpha = 0.9;
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(ix, iy, 11, 5.2, 0, 0, 7);
    c.stroke();
    c.globalAlpha = 1;
  }
  for (const p of G.proj) {
    const [ix, iy] = iso(p.x, p.y),
      t = p.t,
      d = Math.hypot(ecx(t) - p.x, ecy(t) - p.y),
      f = p.d0 ? 1 - d / p.d0 : 0,
      ez = isAir(t) ? 2.2 : 0.5,
      zz =
        (p.z0 * (1 - f) + ez * f) * 16 + Math.sin(f * Math.PI) * (p.k == 'bullet' || p.k == 'missile' || p.k == 'shell' ? 2 : 14);
    if (p.k == 'missile' || p.k == 'shell') {
      if (Math.random() < (p.k == 'missile' ? 0.7 : 0.3))
        G.fx.push({ k: 'smoke', x: ix, y: iy - zz, vx: 0, vy: -4, l: 0.6, r: 2 });
      const [tx, ty] = iso(ecx(t), ecy(t)),
        ang = Math.atan2(ty - ez * 16 - (iy - zz), tx - ix);
      c.save();
      c.translate(ix, iy - zz);
      c.rotate(ang);
      if (p.k == 'missile') {
        c.fillStyle = '#f4f4f0';
        c.fillRect(-6, -1.2, 10, 2.4);
        ell(-7, 0, 2.6, 1.6, '#ffb347');
      } else {
        c.fillStyle = '#333';
        c.fillRect(-4, -1.4, 7, 2.8);
        ell(-5, 0, 2, 1.2, '#ffd27a');
      }
      c.restore();
      continue;
    }
    if (p.k == 'ball' || p.k == 'plasma') {
      const z2 = zz + Math.sin(f * Math.PI) * 26;
      ell(ix, iy, 3, 1.5, 'rgba(0,0,0,.25)');
      if (p.k == 'plasma') {
        c.globalAlpha = 0.4;
        ell(ix, iy - z2, 8, 8, '#47e3ff');
        c.globalAlpha = 1;
      }
      ell(ix, iy - z2, 3.6, 3.6, p.k == 'plasma' ? '#e6fbff' : '#1d1f22');
      continue;
    }
    const [tx, ty] = iso(ecx(t), ecy(t)),
      ang = Math.atan2(ty - iy, tx - ix);
    c.save();
    c.translate(ix, iy - zz);
    c.rotate(ang);
    if (p.k == 'bullet') {
      c.strokeStyle = '#ffe28a';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-10, 0);
      c.lineTo(2, 0);
      c.stroke();
    } else {
      c.strokeStyle = '#f3e6c4';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-6, 0);
      c.lineTo(4, 0);
      c.stroke();
    }
    c.restore();
  }
  drawClouds(time);
  for (const e of G.ents) {
    if ((BL[e.type] && BL[e.type].flat && e.hp >= e.max) || e.gar || G.cine) continue;
    const sel = G.sel.includes(e);
    if (e.kind == 'u' && (e.rank || e.stun > G.t) && visE(e) && inView(e.x, e.y)) drawBadge(e, time);
    if (e.hp >= e.max && !sel && e.done !== false) continue;
    if (!visE(e)) continue;
    const x = ecx(e),
      y = ecy(e);
    if (!inView(x, y)) continue;
    const [ix, iy] = e.kind == 'u' ? feet(e) : iso(x, y);
    if (e.kind == 'u')
      hpBar(
        ix,
        iy - tall(e) - 4,
        e.type == 'elephant' || e.type == 'tank' ? 26 : 18,
        e.hp / e.max,
      );
    else {
      const hy = iy - (BL[e.type].lm ? Math.min(150, e.s * 50) : e.s * 30) - 24;
      hpBar(ix, hy, e.s * 26, e.hp / e.max);
      if (!e.done) {
        c.fillStyle = 'rgba(0,0,0,.55)';
        c.fillRect(ix - e.s * 13 - 1, hy + 7, e.s * 26 + 2, 5);
        c.fillStyle = '#f5c23a';
        c.fillRect(ix - e.s * 13, hy + 8, e.s * 26 * e.prog, 3);
      }
    }
  }
  for (const f of G.fx) {
    if (f.k == 'smoke' || f.k == 'dust') {
      c.fillStyle =
        f.k == 'smoke' ? `rgba(235,235,228,${Math.max(0, f.l * 0.25)})` : `rgba(170,120,80,${Math.max(0, f.l * 0.4)})`;
      c.beginPath();
      c.arc(f.x, f.y, f.r * (1.6 - f.l * 0.3), 0, 7);
      c.fill();
    } else if (f.k == 'ring') {
      c.strokeStyle = f.c;
      c.globalAlpha = Math.max(0, f.l);
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(f.x, f.y, 14 * (1.4 - f.l * 0.6), 7 * (1.4 - f.l * 0.6), 0, 0, 7);
      c.stroke();
      c.globalAlpha = 1;
    } else if (f.k == 'shock') {
      const p = Math.min(1, Math.max(0, (f.m - f.l) / 0.7));
      if (f.l < f.m && p < 1) {
        c.strokeStyle = '#ffd76a';
        c.globalAlpha = 0.8 * (1 - p);
        c.lineWidth = 5 * (1 - p) + 1;
        c.beginPath();
        c.ellipse(f.x, f.y, 20 + 150 * p, 10 + 75 * p, 0, 0, 7);
        c.stroke();
        c.globalAlpha = 1;
      }
    } else if (f.k == 'die') {
      c.globalAlpha = Math.max(0, f.l);
      ell(f.x, f.y, 6, 3, '#5a2a1a');
      ell(f.x + 2, f.y - 2, 4, 2, f.c);
      c.globalAlpha = 1;
    } else if (f.k == 'boom') {
      const r = 26 * (1 - f.l / 0.6) + 6;
      c.globalAlpha = Math.max(0, f.l / 0.6);
      ell(f.x, f.y - 4, r, r * 0.55, f.pl ? '#47e3ff' : '#ffb347');
      ell(f.x, f.y - 4, r * 0.55, r * 0.3, '#fff2c0');
      c.globalAlpha = 1;
    } else if (f.k == 'beam') {
      const [x0, y0] = iso(f.x0, f.y0),
        [x1, y1] = iso(f.x1, f.y1),
        z0 = f.z0 || 18;
      c.globalAlpha = Math.min(1, f.l * 4);
      line(x0, y0 - z0, x1, y1 - 14, '#47e3ff', 2.5);
      line(x0, y0 - z0, x1, y1 - 14, '#fff', 1);
      c.globalAlpha = 1;
    } else if (f.k == 'spark') {
      c.globalAlpha = Math.max(0, f.l * 2);
      ell(f.x, f.y, 1.6, 1.6, '#ffe28a');
      c.globalAlpha = 1;
      f.vy += 3;
    } else if (f.k == 'chip') {
      c.globalAlpha = Math.min(1, f.l * 4);
      c.fillStyle = f.c;
      c.fillRect(f.x - f.r, f.y - f.r * 0.6, f.r * 2, f.r * 1.2);
      c.globalAlpha = 1;
      f.vy += 4;
    } else if (f.k == 'ember') {
      c.globalAlpha = Math.min(1, f.l * 2);
      ell(f.x, f.y, f.r, f.r, f.l > 0.4 ? '#ffd24a' : '#ff7a2a');
      c.globalAlpha = 1;
    } else if (f.k == 'num') {
      c.globalAlpha = Math.min(1, f.l * 2);
      c.font = '700 12px Outfit,sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(0,0,0,.7)';
      c.strokeText(f.txt, f.x, f.y);
      c.fillStyle = f.c;
      c.fillText(f.txt, f.x, f.y);
      c.globalAlpha = 1;
    } else if (f.k == 'say') {
      drawSay(f);
    } else if (f.k == 'plus') {
      c.globalAlpha = Math.max(0, f.l);
      c.fillStyle = '#7cff8a';
      c.fillRect(f.x - 1.5, f.y - 5, 3, 10);
      c.fillRect(f.x - 5, f.y - 1.5, 10, 3);
      c.globalAlpha = 1;
    }
  }
  c.save();
  c.transform(TW / 2, TH / 2, -TW / 2, TH / 2, 0, 0);
  c.imageSmoothingEnabled = true;
  const fw = G.n + EDGE * 2,
    fL = -0.5 - EDGE,
    fR = fL + fw;
  if (fogCv.width == fw) c.drawImage(fogCv, fL, fL, fw, fw);
  if (fogFar.a && seaAround()) {
    const m = G.n * 4;
    c.fillStyle = `rgba(12,28,40,${fogFar.a})`;
    c.beginPath();
    c.rect(fL - m, fL - m, fw + 2 * m, fw + 2 * m);
    c.rect(fL, fL, fw, fw);
    c.fill('evenodd');
  }
  c.restore();
  if (G.rocks)
    for (const k of G.rocks) {
      const dt = k.t - G.t;
      if (dt > 1.1 || dt < 0) continue;
      const [ix, iy] = iso(k.x, k.y),
        z = dt * 340;
      ell(ix, iy, 10 * (1.2 - dt), 5 * (1.2 - dt), 'rgba(0,0,0,.35)');
      c.globalAlpha = 0.5;
      ell(ix + z * 0.25, iy - z, 13, 13, '#ff8a3a');
      c.globalAlpha = 1;
      ell(ix + z * 0.25, iy - z, 7, 7, '#ffe9a8');
    }
  const nf = nightF();
  drawSky(time, inView, wm);
  if (G.sites.length) drawSiteLabels(time);
  if (G.rain > 0) {
    const a = Math.min(1, G.rain / 3, (45 - G.rain) / 3);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.fillStyle = `rgba(40,60,90,${0.16 * a})`;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = `rgba(220,235,248,${0.5 * a})`;
    c.lineWidth = 1.2;
    c.beginPath();
    for (let i = 0; i < 150; i++) {
      const x = ((i * 97.3 + time * 80) % (W + 40)) - 20,
        y = ((i * 53.7 + time * 760) % (H + 40)) - 20;
      c.moveTo(x, y);
      c.lineTo(x - 5, y + 16);
    }
    c.stroke();
    ctx.setTransform(...wm);
  } else if (nf < 0.2 && !G.demo) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.strokeStyle = 'rgba(30,30,30,.5)';
    c.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const x = ((time * 22 + i * 230) % (W + 200)) - 100,
        y = 90 + i * 37 + Math.sin(time + i) * 8,
        f = Math.sin(time * 8 + i) * 3;
      c.beginPath();
      c.moveTo(x - 6, y - f);
      c.lineTo(x, y);
      c.lineTo(x + 6, y - f);
      c.stroke();
    }
    ctx.setTransform(...wm);
  }
  if (G.place == 'wall' && G.hoverT) {
    const L = G.wallA ? wallLine(G.wallA, G.hoverT) : [G.hoverT];
    for (const [x, y] of L) {
      if (!inb(x, y)) continue;
      const ok = canPlace(1, 'wall', x, y),
        [ix, iy] = iso(x, y);
      c.beginPath();
      c.moveTo(ix, iy - TH / 2);
      c.lineTo(ix + TW / 2, iy);
      c.lineTo(ix, iy + TH / 2);
      c.lineTo(ix - TW / 2, iy);
      c.closePath();
      c.fillStyle = ok ? 'rgba(140,255,120,.4)' : 'rgba(255,90,80,.4)';
      c.fill();
    }
  } else if (G.place && G.hoverT) {
    const [tx, ty] = G.hoverT,
      k = G.place,
      ok = canPlace(1, k, tx, ty) && afford(1, BL[k].cost),
      s = BL[k].s;
    for (let y = ty; y < ty + s; y++)
      for (let x = tx; x < tx + s; x++) {
        if (!inb(x, y)) continue;
        const [ix, iy] = iso(x, y);
        c.beginPath();
        c.moveTo(ix, iy - TH / 2);
        c.lineTo(ix + TW / 2, iy);
        c.lineTo(ix, iy + TH / 2);
        c.lineTo(ix - TW / 2, iy);
        c.closePath();
        c.fillStyle = ok ? 'rgba(140,255,120,.35)' : 'rgba(255,90,80,.4)';
        c.fill();
      }
    c.globalAlpha = 0.6;
    drawBld({ type: k, tx, ty, s, team: 1, done: true, prog: 1, id: 0, kind: 'b' }, time);
    c.globalAlpha = 1;
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (boxSel) {
    const x = Math.min(boxSel.x0, boxSel.x1),
      y = Math.min(boxSel.y0, boxSel.y1);
    c.fillStyle = 'rgba(255,255,255,.12)';
    c.strokeStyle = '#fff';
    c.lineWidth = 1.5;
    c.fillRect(x, y, Math.abs(boxSel.x1 - boxSel.x0), Math.abs(boxSel.y1 - boxSel.y0));
    c.strokeRect(x, y, Math.abs(boxSel.x1 - boxSel.x0), Math.abs(boxSel.y1 - boxSel.y0));
  }
}

export { render };
