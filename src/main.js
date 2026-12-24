import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/outfit/latin-500.css';
import '@fontsource/outfit/latin-600.css';
import '@fontsource/outfit/latin-700.css';
import '@fontsource/outfit/latin-800.css';
import '@fontsource/noto-serif-sinhala/sinhala-700.css';
import '@fontsource/abhaya-libre/sinhala-600.css';
import '@fontsource/abhaya-libre/sinhala-800.css';
import './style.css';
import './skin.css';
// offline cache for the website; the Android app (Capacitor) and the Windows app carry the game inside them
if (import.meta.env.PROD && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.Capacitor)
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {}));
import * as core from './core.js';
import * as data from './data.js';
import * as story from './story.js';
import * as world from './world.js';
import * as map from './map.js';
import * as setup from './setup.js';
import * as sim from './sim.js';
import * as place from './place.js';
import * as rules from './rules.js';
import * as ai from './ai.js';
import * as vision from './vision.js';
import * as cmd from './cmd.js';
import * as save from './save.js';
import * as draw from './draw.js';
import * as ground from './ground.js';
import * as render from './render.js';
import * as minimap from './minimap.js';
import * as sfx from './sfx.js';
import * as audio from './audio.js';
import * as input from './input.js';
import * as ui from './ui.js';
import * as screens from './screens.js';
import * as demo from './demo.js';
import * as loop from './loop.js';
import * as net from './net.js';
import * as lobby from './lobby.js';
import * as boot from './boot.js';
import * as tutorial from './tutorial.js';
import * as deeds from './deeds.js';
import * as guide from './guide.js';
import * as thumbs from './thumbs.js';
import * as units from './units.js';
// the styles are in: the splash in index.html fades into the loading screen
document.documentElement.classList.add('rj-up');
{
  const b = document.getElementById('boot');
  if (b) {
    b.classList.add('out');
    setTimeout(() => b.remove(), 700);
  }
}

if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) window.RJ = { ...{ core }, ...{ data }, ...{ story }, ...{ world }, ...{ map }, ...{ setup }, ...{ sim }, ...{ place }, ...{ rules }, ...{ ai }, ...{ vision }, ...{ cmd }, ...{ save }, ...{ draw }, ...{ ground }, ...{ render }, ...{ minimap }, ...{ audio }, ...{ input }, ...{ ui }, ...{ screens }, ...{ demo }, ...{ loop }, ...{ net }, ...{ lobby }, ...{ boot }, ...{ tutorial }, deeds, guide, thumbs, units };

loop.resize();
demo.demo(false);
screens.show('load');
requestAnimationFrame(loop.frame);
boot.boot();
