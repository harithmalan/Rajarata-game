// Packs the sheets made by art/units.py: one small file per kind, the picture on top and the
// team-colour mask (grey) underneath, so the game can dye uniforms for every player.
// Run:  node art/packunits.mjs SHEET_DIR PATH_TO_PUPPETEER_CORE_MODULE [name,name]
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const [dir, mod, only] = process.argv.slice(2);
const puppeteer = (await import(pathToFileURL(mod).href)).default;
const root = path.resolve(import.meta.dirname, '..');
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const out = path.join(root, 'public/units'),
  idx = path.join(root, 'src/unitatlas.json');
fs.mkdirSync(out, { recursive: true });
const A = fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx, 'utf8')) : {};
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000 });
const pg = await br.newPage();
let sum = 0;
for (const k in meta) {
  if (only && !only.split(',').includes(k)) continue;
  const M = meta[k],
    rows = Math.max(...Object.values(M.f).map((f) => f[0] + f[1]));
  const r = await pg.evaluate(
    async (src, n, rows, M) => {
      const im = new Image();
      im.src = src;
      await im.decode();
      const cv = document.createElement('canvas');
      cv.width = im.width;
      cv.height = im.height;
      const x = cv.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, im.width, im.height),
        a = d.data,
        cw = im.width / n,
        ch = im.height / rows,
        mk = new Uint8ClampedArray(a.length / 4);
      for (let i = 0; i < a.length; i += 4) {
        if (a[i + 3] < 6) a[i + 3] = 0;
        const m = Math.max(0, Math.min(a[i], a[i + 2]) - a[i + 1]);
        mk[i >> 2] = m;
        a[i] -= m;
        a[i + 2] -= m;
      }
      x.putImageData(d, 0, 0);
      const F = [];
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < n; c++) {
          const X = Math.round(c * cw), Y = Math.round(r * ch);
          let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
          for (let j = 0; j < Math.floor(ch); j++)
            for (let i = 0; i < Math.floor(cw); i++)
              if (a[((Y + j) * im.width + X + i) * 4 + 3] > 8) {
                if (i < x0) x0 = i;
                if (i > x1) x1 = i;
                if (j < y0) y0 = j;
                if (j > y1) y1 = j;
              }
          if (x1 < 0) (x0 = y0 = 0), (x1 = y1 = 1);
          F.push({ i: F.length, X, Y, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
        }
      // shelves
      const W = 1024,
        L = [...F].sort((p, q) => q.h - p.h);
      let px = 0, py = 0, sh = 0;
      for (const f of L) {
        if (px + f.w + 2 > W) (px = 0), (py += sh + 2), (sh = 0);
        f.px = px;
        f.py = py;
        px += f.w + 2;
        sh = Math.max(sh, f.h);
      }
      const H = py + sh + 2,
        o = document.createElement('canvas');
      o.width = W;
      o.height = H * 2;
      const q = o.getContext('2d');
      const mc = document.createElement('canvas');
      mc.width = im.width;
      mc.height = im.height;
      const md = new ImageData(im.width, im.height);
      for (let i = 0; i < mk.length; i++) {
        md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = mk[i];
        md.data[i * 4 + 3] = 255;
      }
      mc.getContext('2d').putImageData(md, 0, 0);
      q.fillRect(0, H, W, H);
      for (const f of F) {
        q.drawImage(cv, f.X + f.x0, f.Y + f.y0, f.w, f.h, f.px, f.py, f.w, f.h);
        q.drawImage(mc, f.X + f.x0, f.Y + f.y0, f.w, f.h, f.px, f.py + H, f.w, f.h);
      }
      return {
        H,
        t: F.flatMap((f) => [f.px, f.py, f.w, f.h, Math.round(f.x0 - M.w * M.k), Math.round(f.y0 - M.u * M.k)]),
        b: o.toDataURL('image/webp', 0.84).split(',')[1],
      };
    },
    'data:image/png;base64,' + fs.readFileSync(path.join(dir, k + '.png')).toString('base64'),
    M.n,
    rows,
    M,
  );
  const buf = Buffer.from(r.b, 'base64');
  fs.writeFileSync(path.join(out, k + '.webp'), buf);
  sum += buf.length;
  A[k] = { n: M.n, u: M.u, f: M.f, H: r.H, t: r.t };
  console.log(k, r.H, Math.round(buf.length / 1024) + ' KB');
}
fs.writeFileSync(idx, JSON.stringify(A));
console.log('all', Math.round(sum / 1024) + ' KB', 'index', Math.round(fs.statSync(idx).size / 1024) + ' KB');
process.exit();
