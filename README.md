# Rajarata

An isometric strategy game of Sri Lanka, from Anuradhapura to the year 3000. It runs in the browser on PC and on phones (held sideways).

## Run it on your PC

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run dev
```

Then open the address it prints. To try multiplayer alone, open the game in two browser windows.

## Publish it for free

Build first. The finished game is the `dist` folder.

```
npm run build
```

Then pick one host:

- **Cloudflare Pages** (easiest, gives you a `something.pages.dev` address): make a free account, choose Workers & Pages, create a Pages project with "Upload assets", and drop in the `dist` folder.
- **itch.io** (good for being found by players): make a new project, kind "HTML", upload a zip of what is *inside* `dist`, tick "This file will be played in the browser", set the size to 1280 x 720 and allow full screen. Players join by typing the room code; invite links do not work inside itch.io.
- **GitHub Pages**: put the project in a public GitHub repository and publish the `dist` folder.
- **Vercel**: import the GitHub repository; it finds Vite by itself (build `npm run build`, output `dist`). Keep `node_modules` and `dist` out of the repository (see `.gitignore`), so Vercel installs and builds on its own machines. The free plan is for non-commercial use.

The host must use https. All three do.

## How multiplayer works, and why it costs nothing

Players connect directly to each other (WebRTC). The player who makes the room runs the match. The free public PeerJS service is used only so that players can find each other by room code.

- If the host leaves, the match ends for everyone.
- If another player drops or lags badly, the computer plays for them until they return.
- Some mobile networks and strict office networks block direct connections. Fixing that needs a relay (TURN) server; add its address in `src/net.js`.

## Change the art

Everything you see is a 3D model made by a script and rendered in Blender. Each script takes a folder for its renders; names at the end render only those. The packers need Chrome and the path of `puppeteer-core.js` (called PUPPETEER below).

| What | Render | Pack |
| --- | --- | --- |
| Buildings, trees, landmarks | `blender -b --factory-startup -P art/buildings.py -- DIR` | `node art/pack.mjs DIR PUPPETEER` |
| People, animals, vehicles | `blender -b --factory-startup -P art/units.py -- DIR` | `node art/packunits.mjs DIR PUPPETEER` |
| Icons and mouse pointers | `blender -b --factory-startup -P art/ui.py -- DIR` | `node art/icons.mjs DIR BUILDINGS_DIR UNITS_DIR PUPPETEER` |
| Opening film and poster | `bash art/cine.sh DIR` | `bash art/cine.sh DIR pack` |
| Faces of the storyteller | cut out of `Characters/` | `node art/guide.mjs PUPPETEER` |
| Elephant of the loading bar | uses the packed elephant | `node art/march.mjs PUPPETEER` |

The words of the film are in `src/film.js` and can be changed without rendering.

## Android and Windows apps

The same game is wrapped as an Android app (Capacitor) and a Windows program (Electron). Both carry the whole game inside them and work offline; online play works as on the website.

- **Windows**: `npm run build:pc` writes `release/Rajarata-Setup-<version>.exe` (installer) and `release/Rajarata-<version>-portable.exe` (runs without installing). `npm run pc` opens it without packaging. F11 toggles full screen.
- **Android**: `npm run build:android` copies the game into `android/`, then in `android/` run `gradlew bundleRelease` (the `.aab` for Google Play, in `app/build/outputs/bundle/release/`) or `gradlew assembleRelease` (an `.apk` to install directly). Needs the Android SDK and Java 17 or 21. Raise `versionCode` in `android/app/build.gradle` for every upload to Google Play.
- **Signing key**: release builds are signed with the upload key in `keys/` (`rajarata-upload.jks` and `keystore.properties`). That folder is kept out of git. Keep a backup somewhere safe: every update to Google Play must be signed with the same key.
- **Privacy policy** for the store listing: `privacy.html` on the website.

## Credits

- **Film music**: NoToneTyrone, "Voices of Bulgaria", licensed under [Creative Commons BY 3.0](https://creativecommons.org/licenses/by/3.0/) ([soundcloud.com/notonetyrone](https://soundcloud.com/notonetyrone)), found through BreakingCopyright. It plays under the storyteller in the opening film.
- **Storyteller voice**: made with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), an open text-to-speech model run on this computer.
- **Music**: Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). The licence allows use in a published game as long as this credit stays. It is also shown in the game under "How to play".
- **Sound effects**: CC0 recordings from [OpenGameArt](https://opengameart.org) (Kenney, rubberduck) and SFX Kit by Wyzowl. Drums, conch, bells and voices are made in code.
- **Characters**: the sheets in `Characters/`.

## Where things are

| Folder or file | What it holds |
| --- | --- |
| `src/data.js` | Units, buildings, eras, prices, strength |
| `src/world.js` | The maps |
| `src/ai.js` | The computer opponent |
| `src/net.js`, `src/lobby.js` | Multiplayer and rooms |
| `src/deeds.js` | Hero, treasures, items, tasks and the Perahera |
| `src/guide.js` | What the storyteller says, and when |
| `src/film.js` | The opening film and its words |
| `src/sky.js` | Day, night, weather and reflections |
| `legacy/index-v1.html` | The original one-file game |
# Rajarata-game
