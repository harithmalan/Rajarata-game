#!/bin/bash
# Renders the opening film and packs it into public/cine/film.mp4 and public/poster.webp.
# Run (Git Bash):  bash art/cine.sh WORK_DIR [pack]      "pack" skips the rendering
# Frames that are already in WORK_DIR are not rendered twice.
set -e
OUT="$1"
ART="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
PUB="$ART/../public"
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
SHOTS="sea stupa rock war demon kandy train lotus spire" # the order of the film, as in src/film.js

if [ "$2" != pack ]; then
  for s in $SHOTS; do "$BLENDER" -b --factory-startup -P "$ART/cine.py" -- "$OUT" $s 1 100 1280 720 20; done
  "$BLENDER" -b --factory-startup -P "$ART/cine.py" -- "$OUT/still" war 96 96 1920 1080 160
fi

mkdir -p "$PUB/cine" "$OUT/part"
LOOK="vignette=PI/9,eq=contrast=1.05:brightness=0.015:saturation=1.16"
ENC="-an -c:v libx264 -preset veryslow -crf 25 -pix_fmt yuv420p -r 21"
: > "$OUT/part/list.txt"
for s in $SHOTS; do
  n=100
  IN="fade=t=in:st=0:d=0.45"
  END="fade=t=out:st=4.36:d=0.4"
  # Mahasona: cut on the roar, with a flash of fire
  [ $s = demon ] && n=84 && END="fade=t=out:st=3.72:d=0.28:color=#ffb04a"
  [ $s = kandy ] && IN="fade=t=in:st=0:d=0.5:color=#ffb04a"
  ffmpeg -v error -y -framerate 21 -i "$OUT/$s/%04d.jpg" -frames:v $n -vf "$LOOK,$IN,$END" $ENC "$OUT/part/$s.mp4"
  echo "file '$s.mp4'" >> "$OUT/part/list.txt"
done
# the last picture: a slow push towards the army, under the name of the game
ffmpeg -v error -y -loop 1 -framerate 21 -i "$OUT/still/war/0096.jpg" -frames:v 126 \
  -vf "scale=3840:-1,zoompan=z='1+0.0009*on':x='iw/2-(iw/zoom/2)':y='ih*0.45-(ih/zoom*0.45)':d=1:s=1280x720:fps=21,$LOOK,fade=t=in:st=0:d=0.8" $ENC "$OUT/part/end.mp4"
echo "file 'end.mp4'" >> "$OUT/part/list.txt"
ffmpeg -v error -y -f concat -i "$OUT/part/list.txt" -c copy -movflags +faststart "$PUB/cine/film.mp4"
ffmpeg -v error -y -i "$OUT/still/war/0096.jpg" -vf "scale=1600:-1,eq=contrast=1.05:saturation=1.06" -c:v libwebp -quality 80 "$PUB/poster.webp"
ls -l "$PUB/cine/film.mp4" "$PUB/poster.webp"
