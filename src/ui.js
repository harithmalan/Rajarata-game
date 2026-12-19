import { G, ic, esc, $, $$, cam, W, H, fmt, mmss, paused, save, persist, set_paused } from './core.js';
import {
  BL,
  eraOK,
  ROMAN,
  alive,
  LMS,
  BUILDS,
  U,
  isP,
  uname,
  bname,
  tcol,
  atkMul,
  lvM,
  schoolF,
  TECH,
  ERAS,
  RNAME,
  RITS,
  canUp,
  upCost,
  qIcon,
  qT,
  RES,
  blessed,
  nightF,
  ally, popOf } from './data.js';
import { hasB, garCount, pName, spdOf, paddyMul, afford, capOf } from './sim.js';
import { centerOn, w2t, ids, say, boxMode, set_boxMode } from './input.js';
import { issue } from './cmd.js';
import { snd } from './loop.js';
import { AUD } from './audio.js';
import { updPpl, netSay } from './lobby.js';
import { storyProg } from './story.js';
import { saveMatch, canSave } from './save.js';
import { show, restart, helpBack, set_helpBack } from './screens.js';
import { tutEnd } from './tutorial.js';
import { leaveRoom } from './net.js';
import { demo } from './demo.js';
import { calcVis } from './vision.js';
import { thumbB, thumbU, thumbVer } from './thumbs.js';
import { ITEMS, BAG, heroBusy, deedsHud, ROAR } from './deeds.js';

/* ---------- selection UI ---------- */
function setSel(L) {
  G.sel = L;
  G.place = null;
  G.amove = false;
  G.rally = false;
  G.bTab = null;
  renderSel(true);
}
/* the building list, sorted into drawers */
const TABS = {
  all: ['hammer', 'All buildings', BUILDS],
  eco: ['food', 'Food and goods', ['paddy', 'pen', 'store', 'fishhut', 'wewa', 'market', 'cinnamon', 'tea']],
  town: ['house', 'Town', ['house', 'palace', 'bodhi', 'builder', 'school', 'shrine', 'heal', 'hospital']],
  war: ['sword', 'Army', ['barracks', 'angam', 'stable', 'foundry', 'garage', 'airfield']],
  def: ['shield', 'Defence', ['tower', 'bastion', 'pit', 'wall', 'gate', 'aa', 'bunker', 'dome']],
  lm: ['landmark', 'Landmarks', LMS],
};
const pic = (i) => (i[0] == '<' ? i : ic(i));
let selSig = '';
const costHTML = (cost) =>
  `<span class="cs">${Object.entries(cost)
    .map(([k, v]) => `<span class="c-${k}">${ic(k)}${v}</span>`)
    .join('')}</span>`;
const delBtn = () => cmdBtn('del', 'trash', null, 'Destroy (Delete): press twice. Unfinished buildings give most of their cost back', 'del');
/* destroying needs a second press within three seconds */
let delArm = 0;
function delAsk(btn) {
  const own = G.sel.filter((e) => e.team == 1 && alive(e));
  if (!own.length) return;
  const now = performance.now();
  if (now < delArm) {
    delArm = 0;
    issue({ c: 'del', u: ids(own.filter((e) => e.kind == 'u')), b: ids(own.filter((e) => e.kind == 'b')) });
    snd(120, 0.3, 'sawtooth', 0.05);
    setSel([]);
    return;
  }
  delArm = now + 3000;
  const L = own.filter((e) => e.kind == 'b');
  banner('trash', 'Press again to destroy ' + (own.length == 1 ? (L.length ? bname(own[0].type, 1) : uname(own[0].type, 1)) : own.length + ' selected'), 1);
  snd(300, 0.06);
  const B = btn || $('#acts .cmd[data-c="del"]');
  if (B) {
    B.classList.add('arm');
    setTimeout(() => B.classList.remove('arm'), 3000);
  }
}
function cmdBtn(id, icon, cost, name, cls = '', badge = '') {
  return `<button class="cmd ${cls}" data-c="${id}" data-n="${esc(name)}" ${cost ? `data-cost='${JSON.stringify(cost)}'` : ''}>${pic(icon)}${badge ? `<em>${badge}</em>` : ''}${cost ? costHTML(cost) : ''}</button>`;
}
function bBtn(k) {
  const d = BL[k],
    ok = eraOK(1, d),
    built = (d.lm || d.uniq) && hasB(1, k, false);
  return cmdBtn(
    'b:' + k,
    thumbB(k),
    built ? null : d.cost,
    d.name + (ok ? '' : ' · Era ' + ROMAN[d.era]) + (d.d ? ' — ' + d.d : ''),
    (G.place == k ? 'on' : '') + (ok && !built ? '' : ' lock'),
    built ? '✓' : ok ? '' : ROMAN[d.era],
  );
}
function stanceBtns(L) {
  const cur = L.every((u) => u.stance == L[0].stance) ? L[0].stance : '';
  return (
    cmdBtn('st:agg', 'sword', null, 'Stance: aggressive (chase enemies)', cur == 'agg' ? 'on' : '') +
    cmdBtn('st:def', 'shield', null, 'Stance: defend this spot', cur == 'def' ? 'on' : '') +
    cmdBtn('st:hold', 'pin', null, 'Stance: hold position', cur == 'hold' ? 'on' : '')
  );
}
function renderSel(force) {
  if (!G) return;
  const S = G.sel.filter((e) => e.hp > 0 && alive(e));
  if (S.length != G.sel.length) G.sel = S;
  const sig =
    'E' +
    G.era[1] +
    (G.bTab || '') +
    thumbVer() +
    (S.some((e) => e.type == 'palace') && heroBusy(1) ? 'H' : '') +
    (S.some((e) => e.type == 'market') ? G.items[1].length : '') +
    (S.some((e) => e.type == 'market') ? Object.values(G.mk[1]).map(Math.round).join() : '') +
    S.map(
      (e) =>
        e.id +
        (e.kind == 'b'
          ? ':' +
            e.done +
            ':' +
            e.lv +
            ':' +
            e.queue.length +
            ':' +
            e.queue.map((q) => q.u || q.tech || q.era || q.rit || 'u' + q.up).join(',') +
            Object.keys(G.tech[1]).join('') +
            (BL[e.type].gar ? garCount(e) : '')
          : e.stance || ''),
    ).join('|') +
    '#' +
    G.place +
    G.amove;
  if (!force && sig == selSig) {
    updSelLive();
    return;
  }
  selSig = sig;
  const sp = $('#selp'),
    cm = $('#cmds'),
    ac = $('#acts');
  let h = '',
    cmds = '',
    acts = '';
  if (!S.length) {
    sp.innerHTML = '';
    cm.innerHTML = '';
    ac.innerHTML = '';
    $('#tabs').innerHTML = '';
    return;
  }
  const wk = S.some((e) => e.team == 1 && e.type == 'worker'),
    tab = G.bTab || 'all',
    tabs = () =>
      Object.entries(TABS)
        .map(([k, [i, n]]) => `<button class="tab ${k == tab ? 'on' : ''}" data-t="${k}" title="${n}">${ic(i)}<span>${n}</span></button>`)
        .join(''),
    buildMenu = () => TABS[tab][2].map(bBtn).join('');
  let tb = '';
  if (S.length == 1) {
    const e = S[0],
      d = e.kind == 'u' ? U[e.type] : BL[e.type],
      tc = e.team == 1 ? 't1' : 't2',
      own = G.pl.length > 2 && e.team != 1 && isP(e.team) ? ' · ' + pName(e.team) : '',
      nm = e.kind == 'u' ? uname(e.type, e.team) : bname(e.type, e.team),
      lv = e.kind == 'b' ? e.lv || 1 : 0;
    h = `<div class="port ${tc}" style="color:${tcol(e.team)}">${e.kind == 'u' ? (d.icon == 'mask' ? ic('mask') : thumbU(e.type, e.team, e.fem)) : thumbB(e.type, e.team)}${lv > 1 ? `<em class="lv">${ROMAN[lv]}</em>` : ''}</div><div class="sinfo"><div class="nm">${esc(nm + own)}${lv ? `<span class="lvs">${[1, 2, 3].map((i) => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</span>` : ''}</div><div class="srow"><span>${ic('heart')}<b data-l="hp"></b></span>${e.rank ? `<span title="Veteran: +${e.rank * 12}% attack, ${e.kills || ''} enemies beaten">${ic('star')}${ROMAN[e.rank]}</span>` : ''}${e.kind == 'u' && d.atk ? `<span title="Attack">${ic('sword')}${Math.round(d.atk * atkMul(e.team, e))}</span>` : d.atk ? `<span title="Attack">${ic('sword')}${Math.round(d.atk * lvM(e))}</span>` : ''}${e.kind == 'u' && d.ranged ? `<span title="Range">${ic('archer')}${d.rng}</span>` : ''}${d.air ? `<span title="Flies">${ic('heli')}</span>` : ''}${e.kind == 'u' ? `<span title="Speed">${ic('ff')}${spdOf(e).toFixed(1)}</span>` : ''}${e.type == 'worker' ? `<span data-l="carry"></span>` : ''}${d.heal ? `<span>${ic('heart')}+${Math.round(d.heal * lvM(e))}/s</span>` : ''}${d.rep ? `<span title="Repairs">${ic('hammer')}+${Math.round(d.rep * lvM(e))}/s</span>` : ''}${d.prod ? `<span data-l="prod"></span>` : ''}${e.type == 'paddy' ? `<span title="Growth">${ic('food')}×${paddyMul(e).toFixed(1)}</span>` : ''}${e.type == 'school' ? `<span title="Learning">${ic('up')}+${Math.round(schoolF(1) * 12)}%</span>` : ''}</div><div class="hpb"><i data-l="hpb"></i></div>${e.kind == 'b' ? `<div class="q" data-l="q"></div>` : ''}</div>`;
    if (e.team == 1) {
      if (e.kind == 'u') {
        if (e.type == 'worker') {
          cmds = buildMenu();
          tb = tabs();
        }
        if (U[e.type].scout) acts += cmdBtn('explore', 'pin', null, 'Explore (X): walk the unknown land by itself', e.auto ? 'on' : 'key');
        if (e.type == 'hero') acts += cmdBtn('roar', 'hero', null, 'Lion’s roar (R) — Hurts and stuns every enemy around the hero', 'key');
        acts +=
          cmdBtn('stop', 'stop', null, 'Stop') +
          (U[e.type].mil ? cmdBtn('amove', 'amove', null, 'Attack-move', G.amove ? 'on' : '') + stanceBtns([e]) : '');
        acts += delBtn();
      } else if (e.done) {
        for (const t of d.train || []) {
          const ok = eraOK(1, U[t]),
            have = t == 'hero' && heroBusy(1);
          cmds += cmdBtn(
            't:' + t,
            thumbU(t, 1, t == 'worker' && e.id % 2 == 0),
            have ? null : U[t].cost,
            uname(t, 1) + (ok ? '' : ' · Era ' + ROMAN[U[t].era]) + (U[t].d ? ' — ' + U[t].d : U[t].air ? ' — Flies over everything' : ''),
            ok && !have ? '' : 'lock',
            ok ? (have ? '✓' : '') : ROMAN[U[t].era],
          );
        }
        for (const t of d.tech || [])
          if (!G.tech[1][t] && !e.queue.some((q) => q.tech == t)) {
            const ok = eraOK(1, TECH[t]);
            cmds += cmdBtn(
              'r:' + t,
              'up',
              TECH[t].cost,
              TECH[t].name + (ok ? '' : ' · Era ' + ROMAN[TECH[t].era]) + (TECH[t].d ? ' — ' + TECH[t].d : ''),
              'key' + (ok ? '' : ' lock'),
              ok ? '' : ROMAN[TECH[t].era],
            );
          }
        if (e.type == 'palace' && G.era[1] < 6 && !e.queue.some((q) => q.era)) {
          const n = G.era[1] + 1;
          cmds += cmdBtn(
            'e:' + n,
            ERAS[n].icon,
            ERAS[n].cost,
            'Advance to ' + ERAS[n].name + ' (' + ERAS[n].yr + ')',
            'era',
            ROMAN[n],
          );
        }
        if (e.type == 'market')
          for (const k of ['food', 'wood', 'stone']) {
            const p = Math.round(G.mk[1][k]);
            cmds +=
              cmdBtn('mb:' + k, k, { gem: p }, 'Buy 100 ' + RNAME[k], '', '+') +
              cmdBtn(
                'ms:' + k,
                k,
                { [k]: 100 },
                'Sell 100 ' + RNAME[k] + ' for ' + Math.floor(p * 0.8 * (1 + 0.4 * (lvM(e) - 1))) + ' gems',
                '',
                '−',
              );
          }
        if (e.type == 'market')
          for (const [k, i] of Object.entries(ITEMS))
            if (i.buy) cmds += cmdBtn('it:' + k, i.icon, { gem: i.buy }, i.name + ' — ' + i.d, 'era');
        if (e.type == 'palace' && !e.queue.some((q) => q.rit)) {
          const r = RITS.perahera,
            ok = eraOK(1, r);
          cmds += cmdBtn('rit:perahera', r.icon, r.cost, r.name + (ok ? '' : ' · Era ' + ROMAN[r.era]) + ' — ' + r.d, 'era' + (ok ? '' : ' lock'), ok ? '' : ROMAN[r.era]);
        }
        if (d.rit && !e.queue.length)
          for (const [k, r] of Object.entries(RITS)) if (!r.at) cmds += cmdBtn('rit:' + k, r.icon, r.cost, r.name + ' — ' + r.d, 'era');
        if (canUp(e) && !e.queue.some((q) => q.up)) {
          const c2 = upCost(e);
          cmds += cmdBtn(
            'up',
            'up',
            c2,
            'Upgrade to level ' +
              ROMAN[e.lv + 1] +
              ': stronger' +
              (d.prod || e.type == 'paddy' ? ', produces more' : '') +
              (d.atk ? ', hits harder' : '') +
              (d.train ? ', trains faster' : '') +
              (d.heal ? ', heals more' : '') +
              (d.pop ? ', more room' : '') +
              (d.rep ? ', repairs faster' : ''),
            'key',
            ROMAN[e.lv + 1],
          );
        }
        if (e.type == 'palace') acts += cmdBtn('bell', 'bell', null, 'Ring the bell: villagers shelter inside', 'key');
        if (d.gar && garCount(e)) acts += cmdBtn('ungar', 'exit', null, 'Let everyone out (' + garCount(e) + ')', 'key');
        if (d.train) acts += cmdBtn('rally', 'flag', null, 'Rally point');
      }
      if (e.kind == 'b') acts += delBtn();
    }
    acts += cmdBtn('desel', 'x', null, 'Deselect');
  } else {
    h = `<div class="grid">${S.slice(0, 30)
      .map(
        (e) =>
          `<button class="mini" style="color:${tcol(e.team)}" data-id="${e.id}" title="${esc(uname(e.type, e.team))}">${thumbU(e.type, e.team, e.fem)}<span class="hpb"><i style="width:${(e.hp / e.max) * 100}%"></i></span></button>`,
      )
      .join('')}</div>`;
    if (wk) {
      cmds += buildMenu();
      tb = tabs();
    }
    acts += cmdBtn('stop', 'stop', null, 'Stop');
    if (S.some((e) => e.team == 1 && U[e.type] && U[e.type].scout)) acts += cmdBtn('explore', 'pin', null, 'Explore (X): scouts walk the unknown land', 'key');
    if (S.some((e) => U[e.type].mil))
      acts += cmdBtn('amove', 'amove', null, 'Attack-move', G.amove ? 'on' : '') + stanceBtns(S.filter((e) => U[e.type].mil));
    if (S.some((e) => e.team == 1)) acts += delBtn();
    acts += cmdBtn('desel', 'x', null, 'Deselect');
  }
  sp.innerHTML = h;
  $('#tabs').innerHTML = tb;
  cm.innerHTML = cmds;
  ac.innerHTML = acts;
  updSelLive();
  updCmdState();
  sp.querySelectorAll('.mini').forEach(
    (b) =>
      (b.onclick = () => {
        const e = G.ents.find((x) => x.id == b.dataset.id);
        if (e) {
          setSel([e]);
          centerOn(e);
        }
      }),
  );
}
function updSelLive() {
  const S = G.sel;
  if (S.length != 1) return;
  const e = S[0],
    sp = $('#selp'),
    hp = sp.querySelector('[data-l=hp]');
  if (!hp) return;
  hp.textContent = Math.ceil(e.hp) + '/' + Math.round(e.max);
  sp.querySelector('[data-l=hpb]').style.width = (e.hp / e.max) * 100 + '%';
  const ca = sp.querySelector('[data-l=carry]');
  if (ca)
    ca.innerHTML =
      e.carry > 0
        ? `<span class="c-${e.ctype}" style="display:flex;gap:3px;align-items:center">${ic(e.ctype)}${Math.floor(e.carry)}</span>`
        : '';
  const pr = sp.querySelector('[data-l=prod]');
  if (pr) {
    const n = G.ents.filter((w) => w.st == 'gather' && w.job && w.job.b === e).length;
    pr.innerHTML = `${ic('worker')}${n}/${BL[e.type].prod.max} ${ic('next')}<span class="c-gem" style="display:flex">${ic('gem')}</span>`;
  }
  const q = sp.querySelector('[data-l=q]');
  if (q) {
    if (!e.done)
      q.innerHTML = `<span class="muted" style="display:flex;gap:4px;align-items:center">${ic('hammer')}${Math.floor(e.prog * 100)}%</span>`;
    else {
      const sig = e.queue.map((x) => x.u || x.tech || x.era || x.rit || 'u' + x.up).join(',');
      if (q.dataset.sig !== sig) {
        q.dataset.sig = sig;
        q.innerHTML = e.queue.map((x, i) => `<button data-qi="${i}" title="Cancel">${x.u ? thumbU(x.u, e.team) : ic(qIcon(x))}<i></i></button>`).join('');
        q.querySelectorAll('button').forEach(
          (b) =>
            (b.onclick = () => {
              const i = +b.dataset.qi,
                it = e.queue[i];
              if (!it) return;
              issue({ c: 'cancel', b: e.id, i });
              snd(300, 0.04);
              renderSel(true);
            }),
        );
      }
      const f = q.querySelector('button i');
      if (f && e.queue[0]) f.style.width = (e.qt / qT(e.queue[0])) * 100 + '%';
    }
  }
}
function updCmdState() {
  $$('#cmds .cmd,#acts .cmd').forEach((b) => {
    const c2 = b.dataset.cost;
    if (c2) b.classList.toggle('no', !afford(1, JSON.parse(c2)));
    const id = b.dataset.c;
    if (id == 'amove') b.classList.toggle('on', !!G.amove);
    if (id == 'rally') b.classList.toggle('on', !!G.rally);
    if (id == 'roar') {
      const h = G.sel[0],
        w = h ? Math.max(0, (h.roarT || 0) - G.t) : 0;
      b.classList.toggle('no', w > 0);
      b.style.setProperty('--cd', w / ROAR);
      b.dataset.cd = w > 0 ? Math.ceil(w) : '';
    }
    if (id.startsWith('b:')) b.classList.toggle('on', G.place == id.slice(2));
  });
}
function onCmd(e) {
  const b = e.target.closest('.cmd');
  if (!b || !G) return;
  const id = b.dataset.c;
  showTip(b, true);
  const lockOf = () =>
    id.startsWith('b:') ? BL[id.slice(2)] : id.startsWith('t:') ? U[id.slice(2)] : id.startsWith('r:') ? TECH[id.slice(2)] : id == 'rit:perahera' ? RITS.perahera : null;
  const ld = lockOf();
  if (ld && !eraOK(1, ld)) {
    banner('crown', 'Needs Era ' + ROMAN[ld.era] + ' · ' + ERAS[ld.era].name, 1);
    snd(140);
    return;
  }
  if (id == 'b:wall' && !G.place) banner('wall', 'Drag across the map to draw a wall');
  if (id.startsWith('b:')) {
    const k = id.slice(2);
    if ((BL[k].lm || BL[k].uniq) && hasB(1, k, false)) {
      banner(BL[k].icon, 'Already built', 1);
      return;
    }
    if (!afford(1, BL[k].cost)) {
      flashRes(BL[k].cost);
      snd(140);
      return;
    }
    G.place = G.place == k ? null : k;
    G.amove = false;
    const [cx3, cy3] = w2t(cam.x, cam.y);
    G.hoverT = [Math.round(cx3), Math.round(cy3)];
    updCmdState();
    snd(460, 0.04);
  } else if (id == 'roar') {
    const h = G.sel[0];
    if (h && !((h.roarT || 0) > G.t)) issue({ c: 'roar', u: [h.id] });
    else snd(140);
  } else if (id.startsWith('it:')) {
    const k = id.slice(3);
    if (G.items[1].length >= BAG) {
      banner('relic', 'Your bag is full: use something first', 1);
      snd(140);
    } else if (G.res[1].gem < ITEMS[k].buy) {
      flashRes({ gem: ITEMS[k].buy });
      snd(140);
    } else issue({ c: 'buy', k });
  } else if (id.startsWith('t:')) {
    const t = id.slice(2),
      bd = G.sel[0];
    if (t == 'hero' && heroBusy(1)) {
      banner('king', 'Your hero is already with you', 1);
      return;
    }
    if (!afford(1, U[t].cost)) {
      flashRes(U[t].cost);
      snd(140);
      return;
    }
    if (bd.queue.length >= 5) return;
    issue({ c: 'train', b: bd.id, k: t });
    snd(560, 0.04);
  } else if (id.startsWith('r:')) {
    const t = id.slice(2),
      bd = G.sel[0];
    if (!afford(1, TECH[t].cost)) {
      flashRes(TECH[t].cost);
      snd(140);
      return;
    }
    issue({ c: 'tech', b: bd.id, k: t });
    snd(560, 0.04);
  } else if (id.startsWith('e:')) {
    const n = +id.slice(2),
      bd = G.sel[0];
    if (!afford(1, ERAS[n].cost)) {
      flashRes(ERAS[n].cost);
      snd(140);
      return;
    }
    issue({ c: 'era', b: bd.id });
    snd(560, 0.04);
    renderSel(true);
  } else if (id.startsWith('mb:') || id.startsWith('ms:')) {
    const k = id.slice(3),
      buy = id[1] == 'b';
    if (buy ? G.res[1].gem >= Math.round(G.mk[1][k]) : G.res[1][k] >= 100) {
      issue({ c: 'trade', k, buy: buy ? 1 : 0 });
      AUD.coins();
      renderSel(true);
    } else {
      flashRes(buy ? { gem: Math.round(G.mk[1][k]) } : { [k]: 100 });
      snd(140);
    }
  } else if (id == 'bell') {
    issue({ c: 'bell' });
    renderSel(true);
  } else if (id == 'ungar') {
    const b = G.sel[0];
    issue({ c: 'ungar', b: b.id });
    renderSel(true);
    snd(500, 0.05);
  } else if (id.startsWith('rit:')) {
    const k = id.slice(4),
      R = RITS[k],
      b = G.sel[0];
    if (!afford(1, R.cost)) {
      flashRes(R.cost);
      snd(140);
      return;
    }
    issue({ c: 'rit', b: b.id, k });
    AUD.bera(k == 'perahera' ? 'thammattama' : 'yak');
    renderSel(true);
  } else if (id == 'up') {
    const b = G.sel[0];
    if (!canUp(b)) return;
    const c2 = upCost(b);
    if (!afford(1, c2)) {
      flashRes(c2);
      snd(140);
      return;
    }
    issue({ c: 'up', b: b.id });
    snd(560, 0.04);
    renderSel(true);
  } else if (id.startsWith('st:')) {
    const v = id.slice(3);
    issue({ c: 'stance', u: ids(G.sel.filter((u) => u.kind == 'u' && U[u.type].mil)), v });
    renderSel(true);
    say(G.sel[0], 'mil');
  } else if (id == 'del') delAsk(b);
  else if (id == 'explore') {
    issue({ c: 'explore', u: ids(G.sel.filter((u) => u.kind == 'u' && u.team == 1)) });
    snd(620, 0.05);
    setTimeout(() => renderSel(true), 60);
  }
  else if (id == 'stop') issue({ c: 'stop', u: ids(G.sel.filter((u) => u.kind == 'u')) });
  else if (id == 'amove') {
    G.amove = !G.amove;
    updCmdState();
  } else if (id == 'rally') {
    G.rally = !G.rally;
    updCmdState();
  } else if (id == 'desel') {
    setSel([]);
  }
}
$('#cmds').addEventListener('click', onCmd);
$('#acts').addEventListener('click', onCmd);
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('.tab');
  if (!b || !G) return;
  G.bTab = b.dataset.t;
  G.place = null;
  $('#cmds').scrollTop = $('#cmds').scrollLeft = 0;
  renderSel(true);
  snd(380, 0.04);
});
$('#items').addEventListener('click', (e) => {
  const b = e.target.closest('.itm');
  if (!b || !G) return;
  hideTip();
  issue({ c: 'item', k: b.dataset.k });
});
function flashRes(cost) {
  for (const [k, v] of Object.entries(cost))
    if (G.res[1][k] < v) {
      const el = $('#r-' + k).parentElement;
      el.classList.add('warn');
      setTimeout(() => el.classList.remove('warn'), 900);
    }
}
const tip = $('#tip');
let tipT = 0;
function showTip(b, touch) {
  const n = b.dataset.n;
  if (!n) return;
  const [nm, ...ds] = n.split(' — ');
  tip.innerHTML = `<b>${nm}</b>${ds.length ? `<span>${ds.join(' — ')}</span>` : ''}${b.dataset.cost ? costHTML(JSON.parse(b.dataset.cost)) : ''}`;
  tip.hidden = false;
  const r = b.getBoundingClientRect(),
    tr = tip.getBoundingClientRect();
  tip.style.left = Math.max(6, Math.min(W - tr.width - 6, r.left + r.width / 2 - tr.width / 2)) + 'px';
  tip.style.top = (r.top - tr.height - 8 < 6 ? r.bottom + 8 : r.top - tr.height - 8) + 'px';
  if (r.left > W - 260 && r.top < H * 0.6) {
    tip.style.left = Math.max(6, r.left - tr.width - 10) + 'px';
    tip.style.top = Math.max(6, r.top + r.height / 2 - tr.height / 2) + 'px';
  }
  tipT = touch ? 2.2 : 99;
}
function hideTip() {
  tip.hidden = true;
}
for (const s of ['#cmds', '#acts', '#items']) {
  $(s).addEventListener('pointerover', (e) => {
    const b = e.target.closest('.cmd,.itm');
    if (b && e.pointerType == 'mouse') showTip(b);
  });
  $(s).addEventListener('pointerout', (e) => {
    if (e.pointerType == 'mouse') hideTip();
  });
}
$$('#hud [title]').forEach((el) => {
  el.addEventListener('pointerover', (e) => {
    if (e.pointerType != 'mouse') return;
    tip.innerHTML = `<span>${esc(el.title)}</span>`;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(W - 200, r.left)) + 'px';
    tip.style.top = r.bottom + 6 + 'px';
    tipT = 99;
  });
  el.addEventListener('pointerout', hideTip);
});

/* ---------- HUD ---------- */
let bannerT = 0;
function feed(icon, txt, cls = '') {
  if (!G || G.demo) return;
  const f = $('#feed'),
    d = document.createElement('div');
  d.className = 'fi pn ' + cls;
  d.innerHTML = ic(icon) + `<span>${esc(txt)}</span>`;
  f.prepend(d);
  while (f.children.length > 5) f.lastChild.remove();
  setTimeout(() => {
    d.classList.add('out');
    setTimeout(() => d.remove(), 450);
  }, 5000);
}
function banner(icon, txt, bad) {
  const b = $('#banner');
  b.innerHTML = ic(icon) + (txt ? `<span>${esc(txt)}</span>` : '');
  b.classList.toggle('bad', !!bad);
  b.classList.add('on');
  bannerT = 2.6;
}
function hud() {
  const r = G.res[1];
  updPpl();
  for (const k of RES) $('#r-' + k).textContent = fmt(r[k]);
  const p = popOf(1),
    cp = capOf(1);
  $('#r-pop').textContent = cp ? p + '/' + cp : p;
  $('#c-pop').classList.toggle('warn', !!cp && p >= cp);
  $('#r-era').textContent = ROMAN[G.era[1]];
  $('#h-era').style.boxShadow = blessed(1) ? '0 0 0 3px #f2d68a,var(--shadow)' : '';
  $('#r-eran').textContent = ERAS[G.era[1]].name;
  $('#h-era').title = 'Era ' + ROMAN[G.era[1]] + ' · ' + ERAS[G.era[1]].name + ' · ' + ERAS[G.era[1]].yr;
  const wx = G.rain > 0 ? 'rain' : nightF() > 0.15 ? 'moon' : 'sun',
    we = $('#h-wx');
  if (we.className != wx) {
    we.className = wx;
    we.innerHTML = ic(wx);
  }
  if (!G.rates.length || G.t - G.rates[G.rates.length - 1].t >= 5) {
    G.rates.push({ t: G.t, g: { ...G.stat.gath } });
    while (G.rates.length > 13) G.rates.shift();
  }
  {
    const o = G.rates[0],
      spn = G.t - o.t;
    for (const k of RES) {
      const v = spn > 10 ? ((G.stat.gath[k] - o.g[k]) * 60) / spn : 0;
      $('#rt-' + k).textContent = v >= 1 ? '+' + Math.round(v) : '';
    }
  }
  const idle = G.ents.filter((e) => e.team == 1 && e.type == 'worker' && e.st == 'idle').length;
  AUD.setEra(G.era[1]);
  $('#n-idle').hidden = !idle;
  $('#n-idle').textContent = idle;
  const hw = $('#h-wave');
  if (G.mode == 'survival' || (G.opt.ch && G.opt.ch.kind == 'fort')) {
    const surv = G.mode == 'survival';
    if (hw.dataset.m != 'w') {
      hw.dataset.m = 'w';
      hw.title = 'Wave · next raid';
      hw.innerHTML = `${ic('wave')}<span data-w></span><span data-i style="display:flex"></span><span data-t></span><button class="hb" id="b-call" title="Call the next wave now for bonus gems" style="width:auto;height:30px;padding:0 8px;font:700 13px var(--body);gap:4px;display:flex">${ic('ff')}<span data-g></span>${ic('gem')}</button>`;
    }
    const on = surv && G.raiders > 0,
      q = (k) => hw.querySelector('[data-' + k + ']');
    q('w').textContent = G.wave;
    const icn = on ? 'skull' : 'clock';
    if (q('i').dataset.v != icn) {
      q('i').dataset.v = icn;
      q('i').innerHTML = ic(icn);
    }
    q('t').textContent = on ? G.raiders + ' raiders' : mmss(Math.ceil(G.waveT));
    q('t').style.color = on ? 'var(--bad)' : '';
    q('g').textContent = '+' + (30 + G.wave * 10);
    $('#b-call').hidden = !surv || on || G.waveT <= 5;
  } else if (G.mode == 'story') {
    hw.dataset.m = '';
    const L = storyProg().filter(Boolean),
      sg = L.map((x) => x.join(':')).join('|');
    if (hw.dataset.s != sg) {
      hw.dataset.s = sg;
      hw.innerHTML = L.map(([i, v]) => `${ic(i)}<span>${v}</span>`).join('');
    }
  } else if (G.mode == 'challenge' && G.opt.ch.prog) {
    hw.dataset.m = '';
    hw.innerHTML = `${ic(G.opt.ch.icon)}<span>${Math.min(100, Math.floor(G.opt.ch.prog(G) * 100))}%</span>${ic('clock')}<span>${mmss(G.t)}</span>`;
  } else {
    hw.dataset.m = '';
    hw.innerHTML = `${ic('clock')}<span>${mmss(G.t)}</span>`;
  }
  const sp = $('#spire');
  if (G.spire) {
    sp.hidden = false;
    sp.innerHTML = `${ic('spire')}<span>${G.spire.team == 1 ? 'Your' : ally(1, G.spire.team) ? 'Allied' : 'Rival'} Sky Spire · ${mmss(Math.max(0, G.spire.t))}</span>`;
    sp.style.color = ally(1, G.spire.team) ? '' : 'var(--bad)';
  } else sp.hidden = true;
  $('#god').hidden = !G.god;
  renderSel(false);
  updCmdState();
  deedsHud();
}
function idleWorker() {
  const L = G.ents.filter((e) => e.team == 1 && e.type == 'worker' && e.st == 'idle');
  if (!L.length) return;
  G.idleI = ((G.idleI || 0) + 1) % L.length;
  const w = L[G.idleI];
  setSel([w]);
  centerOn(w);
  snd(500, 0.04);
}
function selArmy() {
  const L = G.ents.filter((e) => e.team == 1 && e.kind == 'u' && U[e.type].mil);
  if (L.length) {
    setSel(L);
    snd(500, 0.04);
  }
}
$('#h-wave').addEventListener('pointerdown', (e) => {
  if (!G || !e.target.closest('#b-call') || G.raiders > 0) return;
  e.preventDefault();
  G.res[1].gem += 30 + G.wave * 10;
  G.waveT = 0;
  snd(500, 0.05);
});
$('#b-idle').onclick = idleWorker;
$('#b-army').onclick = selArmy;
$('#b-box').onclick = () => {
  set_boxMode(!boxMode);
  $('#b-box').classList.toggle('on', boxMode);
};
function updSpeedBtn() {
  const b = $('#b-speed');
  b.innerHTML =
    ic(paused ? 'pause' : G && G.speed > 1 ? 'ff' : 'play') + (G && G.speed > 1 && !paused ? `<b>${G.speed}×</b>` : '');
  b.classList.toggle('on', !!(G && G.speed > 1) || paused);
  b.hidden = !!(G && G.mp);
}
function togglePause() {
  if (G.mp) return;
  set_paused(!paused);
  updSpeedBtn();
}
$('#b-speed').onclick = () => {
  if (G.mp) return;
  if (paused) set_paused(false);
  else G.speed = G.speed >= 3 ? 1 : G.speed + 1;
  updSpeedBtn();
  snd(400, 0.04);
};
function openPause() {
  if (!G || G.demo || G.over) return;
  if (!G.mp) {
    set_paused(true);
    saveMatch();
  }
  show('pause');
  $('#p-rst').hidden = $('#p-god').hidden = !!G.mp;
  $('#p-title').textContent = G.mp ? 'Menu' : 'Paused';
  $('#p-quit').lastChild.textContent = G.mp ? 'Leave match' : canSave() ? 'Save and quit' : 'Quit';
}
function resume() {
  set_paused(false);
  show(null);
  updSpeedBtn();
}
$('#b-menu').onclick = openPause;
$('#p-res').onclick = resume;
$('#p-rst').onclick = restart;
$('#p-quit').onclick = () => {
  const m = G.mode;
  if (m == 'tutorial') {
    tutEnd(false);
    return;
  }
  if (G.mp) {
    leaveRoom();
    demo();
    show('online');
    netSay('');
    return;
  }
  saveMatch();
  demo();
  show(m == 'challenge' ? 'challenges' : m == 'story' ? 'story' : 'title');
};
function updGod() {
  $('#p-god').innerHTML = ic('bolt') + 'God mode ' + (G && G.god ? 'on' : 'off');
  $('#p-god').classList.toggle('go', !!(G && G.god));
}
$('#p-god').onclick = () => {
  if (!G || G.demo || G.mp) return;
  G.god = !G.god;
  if (G.god) {
    G.exp.fill(1);
    for (const k of RES) G.res[1][k] = Math.max(G.res[1][k], 50000);
  }
  calcVis();
  updGod();
  snd(G.god ? 900 : 300, 0.08);
};
$('#god').onclick = () => {
  if (G) {
    G.god = false;
    calcVis();
    hud();
    snd(300, 0.08);
  }
};
$('#p-snd').onclick = () => {
  save.sound = save.sound ? 0 : 1;
  persist();
  updSnd();
  snd(600, 0.05);
};
$('#p-help').onclick = () => {
  set_helpBack('pause');
  show('help');
};
function updSnd() {
  $('#p-snd').innerHTML = ic(save.sound ? 'sound' : 'mute') + 'Sound ' + (save.sound ? 'on' : 'off');
  $('#t-snd').innerHTML = ic(save.sound ? 'sound' : 'mute');
  $('#p-mus').innerHTML = ic('music') + 'Music ' + (save.music !== 0 ? 'on' : 'off');
  $('#t-mus').style.opacity = save.music !== 0 ? 1 : 0.45;
  AUD.setOn();
}
$('#p-mus').onclick = $('#t-mus').onclick = () => {
  save.music = save.music === 0 ? 1 : 0;
  persist();
  updSnd();
};
$('#t-snd').onclick = () => {
  save.sound = save.sound ? 0 : 1;
  persist();
  updSnd();
  snd(600, 0.05);
};

const set_bannerT = (v) => (bannerT = v);
const set_tipT = (v) => (tipT = v);
export { delAsk, setSel, renderSel, updCmdState, flashRes, tipT, hideTip, bannerT, feed, banner, hud, idleWorker, selArmy, updSpeedBtn, togglePause, openPause, resume, updGod, updSnd, set_bannerT, set_tipT };
