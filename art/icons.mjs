// Packs the small pictures for buttons and the mouse pointers.
// Run:  node art/icons.mjs UI_DIR BUILDING_DIR UNIT_DIR PATH_TO_PUPPETEER_CORE_MODULE
//   UI_DIR comes from art/ui.py, BUILDING_DIR from art/buildings.py, UNIT_DIR from art/units.py
// Writes public/icons.webp, public/cursors.webp and src/icons.json, and puts the pictures into index.html.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const [ui, bld, un, mod] = process.argv.slice(2);
const puppeteer = (await import(pathToFileURL(mod).href)).default;
const root = path.resolve(import.meta.dirname, '..');
const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const UM = JSON.parse(fs.readFileSync(path.join(un, 'meta.json'), 'utf8'));
const L = [];
for (const f of fs.readdirSync(ui)) if (/^i_.*\.png$/.test(f)) L.push([{ bow: 'bow', lotus: 'flower' }[f.slice(2, -4)] || f.slice(2, -4), path.join(ui, f)]);
for (const [k, f] of Object.entries({
  palace: 'palace_anc', house: 'house_anc', store: 'store_anc', paddy: 'paddy2', wewa: 'wewa', barracks: 'barracks_anc', stable: 'stable_pol', tower: 'tower_pol',
  heal: 'heal_pol', market: 'market_pol', cinnamon: 'cinnamon', tea: 'tea', foundry: 'foundry_kan', sigiriya: 'sigiriya', samudra: 'samudra', kpalace: 'kpalace',
  ninearch: 'ninearch', lotus: 'lotus', spire: 'spire', school: 'school_anc', hospital: 'hospital_col', lighthouse: 'lighthouse', indhall: 'indhall',
  wall: 'wall_anc3', gate: 'gate_anc_u', bodhi: 'bodhi', angam: 'angam',
}))
  L.push([k, path.join(bld, f + '.png')]);
for (const [k, f] of Object.entries({ worker: 'worker_m1', soldier: 'soldier1', radar: 'aagun5', archer: 'archer1', rider: 'rider2', elephant: 'elephant1', cannon: 'cannon3', truck: 'truck5', tank: 'tank5', heli: 'heli5', fighter: 'angam1', king: 'hero1' })) {
  const m = UM[f];
  L.push([k, path.join(un, f + '.png'), [Math.round((m.n / 8) * (k == 'worker' ? 1 : k.match(/truck|tank|heli|cannon|rider|elephant|radar|archer/) ? 0 : 1)) * m.w * 2 * m.k, (k == 'archer' ? m.f.atk[0] + 3 : 0) * (m.u + m.d) * m.k, m.w * 2 * m.k, (m.u + m.d) * m.k]]);
}
const CUR = ['arrow', 'hand', 'grab', 'move', 'attack', 'wood', 'stone', 'food', 'build', 'home', 'rally', 'no'];
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000 });
const pg = await br.newPage();
const sheet = (L, S, C, pad) =>
  pg.evaluate(
    async (L, S, C, pad) => {
      const cv = document.createElement('canvas');
      cv.width = S * C;
      cv.height = S * Math.ceil(L.length / C);
      const X = cv.getContext('2d');
      X.imageSmoothingQuality = 'high';
      for (let n = 0; n < L.length; n++) {
        const [, src, cut] = L[n],
          im = new Image();
        im.src = src;
        await im.decode();
        const a = document.createElement('canvas'),
          [cx, cy, w, h] = (cut || [0, 0, im.width, im.height]).map(Math.floor);
        a.width = w;
        a.height = h;
        const c = a.getContext('2d', { willReadFrequently: true });
        c.drawImage(im, cx, cy, w, h, 0, 0, w, h);
        const D = c.getImageData(0, 0, w, h),
          d = D.data;
        if (cut) {
          // magenta cloth becomes royal blue
          for (let i = 0; i < d.length; i += 4) {
            const q = Math.min(d[i], d[i + 2]) - d[i + 1];
            if (q > 0) {
              d[i] += q * (-1 + 0.18);
              d[i + 1] += q * 0.45;
              d[i + 2] += q * (-1 + 0.92);
            }
          }
          c.putImageData(D, 0, 0);
        }
        let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
        if (pad >= 0) {
          (x0 = w), (y0 = h), (x1 = 0), (y1 = 0);
          for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++)
              if (d[(j * w + i) * 4 + 3] > 150) {
                if (i < x0) x0 = i;
                if (i > x1) x1 = i;
                if (j < y0) y0 = j;
                if (j > y1) y1 = j;
              }
        }
        if (x1 < x0) return ["empty " + L[n][0], 0, 0];
        const bw = x1 - x0 + 1,
          bh = y1 - y0 + 1,
          p = Math.max(0, pad),
          k = Math.min((S - p * 2) / bw, (S - p * 2) / bh),
          ox = (n % C) * S,
          oy = Math.floor(n / C) * S;
        X.save();
        X.beginPath();
        X.rect(ox + 0.5, oy + 0.5, S - 1, S - 1);
        X.clip();
        // halve step by step, so that small pictures stay crisp
        let g = a, gw = w, gh = h, kk = k, gx = x0, gy = y0, sw = bw, sh = bh;
        while (kk < 0.5) {
          const t = document.createElement('canvas');
          gw = Math.ceil(gw / 2);
          gh = Math.ceil(gh / 2);
          t.width = gw;
          t.height = gh;
          const z = t.getContext('2d');
          z.imageSmoothingQuality = 'high';
          z.drawImage(g, 0, 0, gw, gh);
          g = t;
          kk *= 2;
          gx /= 2;
          gy /= 2;
          sw /= 2;
          sh /= 2;
        }
        X.drawImage(g, gx, gy, sw, sh, ox + (S - sw * kk) / 2, oy + (S - sh * kk) / 2, sw * kk, sh * kk);
        X.restore();
      }
      return [cv.toDataURL('image/webp', 0.9), cv.width, cv.height];
    },
    L.map(([k, f, c]) => [k, uri(f), c]),
    S,
    C,
    pad,
  );
const save = (f, u) => {
  const b = Buffer.from(u.split(',')[1], 'base64');
  fs.writeFileSync(path.join(root, f), b);
  console.log(f, Math.round(b.length / 1024) + ' KB');
};
const C = 10,
  [a, w, h] = await sheet(L, 112, C, 3);
if (!w) throw new Error(a);
save('public/icons.webp', a);
const [b] = await sheet(CUR.map((k) => [k, path.join(ui, `c_${k}.png`)]), 96, 6, -1);
save('public/cursors.webp', b);
const hot = JSON.parse(fs.readFileSync(path.join(ui, 'hot.json'), 'utf8'));
fs.writeFileSync(path.join(root, 'src/cursors.json'), JSON.stringify(Object.fromEntries(CUR.map((k, i) => [k, [i % 6, Math.floor(i / 6), ...(hot['c_' + k] || [0.5, 0.5]).map((v) => +v.toFixed(3))]]))));
// symbols: a window of 24 x 24 units on the sheet
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const u = 24 / 112;
L.forEach(([k], i) => {
  const s = `<symbol id="i-${k}" class="pic" viewBox="0 0 24 24"><image href="./icons.webp" x="${-(i % C) * 24}" y="${-Math.floor(i / C) * 24}" width="${+(w * u).toFixed(3)}" height="${+(h * u).toFixed(3)}" preserveAspectRatio="none"/></symbol>`,
    re = new RegExp(`<symbol id="i-${k}"[^]*?</symbol>`);
  html = re.test(html) ? html.replace(re, s) : html.replace('</defs></svg>', s + '\n</defs></svg>');
});
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log(L.map((x) => x[0]).join(' '));
await br.close();
