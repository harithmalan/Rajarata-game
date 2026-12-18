// The walking elephant of the loading bar: takes one direction out of public/units/elephant1.webp,
// dyes the cloth and writes six steps side by side to public/march.webp.
// Run:  node art/march.mjs PATH_TO_PUPPETEER_CORE_MODULE
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const puppeteer = (await import(pathToFileURL(process.argv[2]).href)).default;
const root = path.resolve(import.meta.dirname, '..');
const M = JSON.parse(fs.readFileSync(path.join(root, 'src/unitatlas.json'), 'utf8')).elephant1;
const src = 'data:image/webp;base64,' + fs.readFileSync(path.join(root, 'public/units/elephant1.webp')).toString('base64');
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const pg = await br.newPage();
const out = await pg.evaluate(
  async (src, M) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    const S = 160,
      DIR = 7,
      cv = document.createElement('canvas');
    cv.width = S * 6;
    cv.height = S;
    const X = cv.getContext('2d');
    for (let i = 0; i < 6; i++) {
      const o = ((M.f.walk[0] + i) * M.n + DIR) * 6,
        [x, y, w, h, ox, oy] = M.t.slice(o, o + 6),
        a = document.createElement('canvas');
      a.width = w;
      a.height = h;
      const A = a.getContext('2d');
      A.drawImage(im, x, y + M.H, w, h, 0, 0, w, h);
      const k = A.getImageData(0, 0, w, h).data;
      A.clearRect(0, 0, w, h);
      A.drawImage(im, x, y, w, h, 0, 0, w, h);
      const d = A.getImageData(0, 0, w, h);
      for (let j = 0; j < k.length; j += 4) {
        d.data[j] += k[j] * 0.78;
        d.data[j + 1] += k[j] * 0.14;
        d.data[j + 2] += k[j] * 0.16;
      }
      A.putImageData(d, 0, 0);
      X.drawImage(a, i * S + S / 2 + ox, S - 22 + oy);
    }
    return cv.toDataURL('image/webp', 0.9);
  },
  src,
  M,
);
fs.writeFileSync(path.join(root, 'public/march.webp'), Buffer.from(out.split(',')[1], 'base64'));
await br.close();
