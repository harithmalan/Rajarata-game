// Cuts the ten faces of the storyteller out of Characters/story teller.jpeg and puts them in one
// small picture with a clear background: public/guide.webp, 5 x 2 cells of 220 px.
// Run:  node art/guide.mjs PATH_TO_PUPPETEER_CORE_MODULE
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const puppeteer = (await import(pathToFileURL(process.argv[2]).href)).default;
const root = path.resolve(import.meta.dirname, '..');
// x, y, width, height of each bust on the sheet
const R = [
  [853, 24, 144, 164], [1010, 24, 142, 164], [1164, 24, 143, 164], [924, 196, 144, 162], [1092, 196, 146, 162],
  [853, 394, 152, 162], [1020, 394, 138, 162], [1171, 394, 137, 162], [909, 562, 172, 173], [1099, 562, 165, 173],
];
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const pg = await br.newPage();
const out = await pg.evaluate(
  async (src, R) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    const S = 220,
      cv = document.createElement('canvas');
    cv.width = S * 5;
    cv.height = S * 2;
    const X = cv.getContext('2d');
    R.forEach(([x, y, w, h], n) => {
      const a = document.createElement('canvas');
      a.width = w;
      a.height = h;
      const c = a.getContext('2d', { willReadFrequently: true });
      c.drawImage(im, x, y, w, h, 0, 0, w, h);
      const D = c.getImageData(0, 0, w, h),
        d = D.data,
        bg = [d[4 * 3], d[4 * 3 + 1], d[4 * 3 + 2]],
        diff = (i) => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]),
        seen = new Uint8Array(w * h),
        q = [];
      // paper that can be reached from the rim
      for (let i = 0; i < w; i++) q.push(i);
      for (let j = 0; j < h; j++) q.push(j * w, j * w + w - 1);
      while (q.length) {
        const i = q.pop();
        if (seen[i] || diff(i) > 34) continue;
        seen[i] = 1;
        const px = i % w;
        if (px) q.push(i - 1);
        if (px < w - 1) q.push(i + 1);
        if (i >= w) q.push(i - w);
        if (i < w * (h - 1)) q.push(i + w);
      }
      for (let i = 0; i < w * h; i++) {
        if (seen[i]) {
          d[i * 4 + 3] = 0;
          continue;
        }
        let near = 0;
        for (const o of [-1, 1, -w, w, -w - 1, w + 1, 1 - w, w - 1]) if (seen[i + o]) near++;
        if (near) {
          // the rim: partly paper, so make it partly clear
          const k = Math.min(1, diff(i) / 150);
          d[i * 4 + 3] = 255 * k;
          if (k > 0.05) for (let p = 0; p < 3; p++) d[i * 4 + p] = Math.max(0, Math.min(255, (d[i * 4 + p] - bg[p] * (1 - k)) / k));
        }
      }
      c.putImageData(D, 0, 0);
      const s = Math.min(S / w, S / h),
        dw = w * s,
        dh = h * s;
      X.imageSmoothingQuality = 'high';
      X.drawImage(a, (n % 5) * S + (S - dw) / 2, Math.floor(n / 5) * S + S - dh, dw, dh);
    });
    return cv.toDataURL('image/webp', 0.9);
  },
  'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, 'Characters/story teller.jpeg')).toString('base64'),
  R,
);
fs.writeFileSync(path.join(root, 'public/guide.webp'), Buffer.from(out.split(',')[1], 'base64'));
await br.close();
