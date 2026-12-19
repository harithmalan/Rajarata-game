// The opening film's sound: the storyteller's lines, each placed at the start of its shot, over the music.
//
//  1. speak the lines (Kokoro, Python 3.10-3.12 with `pip install kokoro soundfile`):
//       python art/voice.py bm_george OUT "[1.05,1.12,1.1,1,1.12,1.12,1.06,1,1,1]" art/voice-lines.json
//     art/voice-lines.json holds the `s` text of every shot in src/film.js, in order.
//  2. node art/voice.mjs OUT music.wav
//     music.wav: the part of the track that plays under the film (here "Voices of Bulgaria" by
//     NoToneTyrone, CC BY 3.0, from 21.5 s, 49 s long, faded in and out).
//  Writes public/cine/film.mp3. The music dips under the voice and rises between the lines.
import { execFileSync } from 'child_process';
import fs from 'fs';

const [OUT, MUSIC] = process.argv.slice(2);
const T = 100 / 21,
  D = [T, T, T, T, 84 / 21, T, T, T, T, 6], // shot lengths, as in src/film.js
  LEAD = 0.2; // the voice starts a moment after the shot
const starts = D.map((_, i) => D.slice(0, i).reduce((a, b) => a + b, 0));
const len = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString();
const args = ['-v', 'error', '-y', '-i', MUSIC];
let f = '';
starts.forEach((s, i) => {
  const w = `${OUT}/l${i}.wav`,
    room = D[i] - LEAD - 0.05;
  if (len(w) > room) console.log(`line ${i} is ${len(w).toFixed(2)} s, its shot leaves ${room.toFixed(2)} s`);
  args.push('-i', w);
  const ms = Math.round((s + LEAD) * 1000);
  f += `[${i + 1}]aresample=44100,pan=stereo|c0=c0|c1=c0,adelay=${ms}|${ms}[v${i}];`;
});
f += `${D.map((_, i) => `[v${i}]`).join('')}amix=inputs=${D.length}:normalize=0:duration=longest,apad=whole_dur=49[vo];`;
f += `[vo]asplit[vk][vm];`;
f += `[0]volume=0.6[mu];[mu][vk]sidechaincompress=threshold=0.015:ratio=9:attack=30:release=450:makeup=1[md];`;
f += `[vm]volume=1.25[vv];[md][vv]amix=inputs=2:normalize=0:duration=first,atrim=0:48.4,afade=t=out:st=46.6:d=1.8,loudnorm=I=-16:TP=-1.5:LRA=11[out]`;
args.push('-filter_complex', f, '-map', '[out]', '-ar', '44100', '-ac', '2', '-b:a', '128k', 'public/cine/film.mp3');
execFileSync('ffmpeg', args, { stdio: 'inherit' });
console.log('wrote public/cine/film.mp3', fs.statSync('public/cine/film.mp3').size, 'bytes');
