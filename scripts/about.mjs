// Web build only: puts the game's website (site/) into the build as /about/.
// The Android and Windows builds call `vite build` directly, so they do not carry it.
import { cpSync, existsSync, rmSync } from 'node:fs';

const from = 'site', to = 'dist/about';
if (!existsSync('dist/index.html')) throw new Error('Build the game first (vite build).');
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log('website copied to dist/about/');
