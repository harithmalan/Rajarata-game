"""Speak each line of the film into its own WAV and print the lengths.
usage: python lines.py VOICE OUTDIR SPEEDS_JSON LINES_JSON"""
import sys, json, numpy as np, soundfile as sf
from kokoro import KPipeline

voice, out = sys.argv[1], sys.argv[2]
speeds = json.loads(sys.argv[3])
lines = json.load(open(sys.argv[4], encoding='utf-8'))
lang = sys.argv[5] if len(sys.argv) > 5 else voice[0]
pipe = KPipeline(lang_code=lang)
res = []
for i, t in enumerate(lines):
    sp = speeds[i] if isinstance(speeds, list) else speeds
    chunks = [a for _, _, a in pipe(t, voice=voice, speed=sp)]
    a = np.concatenate(chunks)
    # trim silence at both ends
    nz = np.where(np.abs(a) > 0.01)[0]
    if len(nz):
        a = a[max(0, nz[0] - 240): nz[-1] + 1200]
    sf.write(f'{out}/l{i}.wav', a, 24000)
    res.append(round(len(a) / 24000, 2))
print(json.dumps(res))
