// Packs the pictures made by art/buildings.py into a few pages.
// Run:  node art/pack.mjs SPRITE_DIR PATH_TO_PUPPETEER_CORE_MODULE
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const [dir, mod] = process.argv.slice(2);
const puppeteer = (await import(pathToFileURL(mod).href)).default;
const root = path.resolve(import.meta.dirname, '..');
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const K = 2.5,
  SIZE = 2048,
  EDGE = 26;
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000 });
const pg = await br.newPage();
const items = [];
for (const k in meta)
  for (const s of ['', '.n']) {
    const f = path.join(dir, k + s + '.png');
    if (!fs.existsSync(f)) continue;
    // fade the edges so light and shadow never stop at a hard line, then cut away what is empty
    const r = await pg.evaluate(
      async (src, night, EDGE) => {
        const im = new Image();
        im.src = src;
        await im.decode();
        const cv = document.createElement('canvas'),
          w = (cv.width = im.width),
          h = (cv.height = im.height),
          x = cv.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0);
        const d = x.getImageData(0, 0, w, h),
          a = d.data;
        let x0 = w, y0 = h, x1 = 0, y1 = 0;
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const p = (j * w + i) * 4,
              e = Math.min(1, Math.min(i, j + 8, w - 1 - i, h - 1 - j) / EDGE),
              q = e * e * (3 - 2 * e);
            if (night) {
              for (let z = 0; z < 3; z++) a[p + z] = Math.max(0, a[p + z] - 5) * q;
              // light alone: keep it as colour with matching opacity
              const m = Math.max(a[p], a[p + 1], a[p + 2]);
              if (m > 0) for (let z = 0; z < 3; z++) a[p + z] = (a[p + z] * 255) / m;
              a[p + 3] = m;
            } else if (a[p + 3] < 250) a[p + 3] *= q;
            if (a[p + 3] > 5) {
              if (i < x0) x0 = i;
              if (i > x1) x1 = i;
              if (j < y0) y0 = j;
              if (j > y1) y1 = j;
            } else a[p + 3] = 0;
          }
        x.putImageData(d, 0, 0);
        const o = document.createElement('canvas');
        o.width = x1 - x0 + 1;
        o.height = y1 - y0 + 1;
        o.getContext('2d').drawImage(cv, -x0, -y0);
        (window.L ||= []).push(o);
        return [x0, y0, o.width, o.height, w];
      },
      'data:image/png;base64,' + fs.readFileSync(f).toString('base64'),
      !!s,
      EDGE,
    );
    const M = meta[k];
    items.push({ k: k + s, id: items.length, w: r[2], h: r[3], ox: r[0] / K - M.w, oy: r[1] / K - M.u, u: M.u, f: s ? null : M.f });
  }
// shelves, tallest first
items.sort((a, b) => b.h - a.h);
const pages = [];
for (const it of items) {
  let ok = false;
  for (const p of pages) {
    for (const s of p.sh)
      if (it.h <= s.h && s.x + it.w + 2 <= SIZE && (it.h > s.h * 0.6 || s.y + s.h >= SIZE - 60)) {
        Object.assign(it, { p: p.i, x: s.x, y: s.y });
        s.x += it.w + 2;
        ok = true;
        break;
      }
    if (!ok && p.y + it.h + 2 <= SIZE) {
      p.sh.push({ x: it.w + 2, y: p.y, h: it.h });
      Object.assign(it, { p: p.i, x: 0, y: p.y });
      p.y += it.h + 2;
      ok = true;
    }
    if (ok) break;
  }
  if (!ok) {
    const p = { i: pages.length, y: it.h + 2, sh: [{ x: it.w + 2, y: 0, h: it.h }] };
    pages.push(p);
    Object.assign(it, { p: p.i, x: 0, y: 0 });
  }
}
fs.mkdirSync(path.join(root, 'public/sprites'), { recursive: true });
const names = [];
for (const p of pages) {
  const b = await pg.evaluate(
    (L, w, h) => {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const x = cv.getContext('2d');
      for (const i of L) x.drawImage(window.L[i.id], i.x, i.y);
      return cv.toDataURL('image/webp', 0.86).split(',')[1];
    },
    items.filter((i) => i.p == p.i),
    SIZE,
    Math.min(SIZE, p.y + (p.y & 1)),
  );
  const f = `s${p.i}.webp`;
  fs.writeFileSync(path.join(root, 'public/sprites', f), Buffer.from(b, 'base64'));
  names.push(f);
  console.log(f, Math.round((b.length * 0.75) / 1024) + ' KB');
}
const r1 = (v) => Math.round(v * 100) / 100,
  s = {};
for (const i of items) s[i.k] = [i.p, i.x, i.y, i.w, i.h, r1(i.ox), r1(i.oy), i.u, ...(i.f ? i.f.map(r1) : [])];
fs.writeFileSync(
  path.join(root, 'src/atlas.js'),
  '/* made by art/pack.mjs: page, x, y, width, height, offset x, offset y, height above ground, flag x, flag y */\nexport const ATLAS = ' +
    JSON.stringify({ k: K, pages: names, s }).replace(/\],"/g, '],\n"') +
    ';\n',
);
await br.close();
