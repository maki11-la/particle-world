#!/bin/sh
# A/B renders at the same 96px cell scale, fixed roots, no motion interpolation.
set -eu
cd "$(dirname "$0")"
old=../../assets/elen/ram-v1.png
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cell() {
  image=$1 index=$2 gravity=$3
  magick "$image" -crop "192x96+$((index%6*192))+$((index/6*96))" +repage \
    -gravity "$gravity" -background '#39454b' -extent 192x104 -alpha remove -alpha off miff:-
}
for i in 0 1 2 3 4 5 6 7 8; do
  if [ "$i" -eq 0 ]; then oldindex=18; else oldindex=$((18+i)); fi
  cell "$old" "$oldindex" north > "$tmp/old.miff"
  cell atlas.png "$i" south > "$tmp/new.miff"
  magick "$tmp/old.miff" "$tmp/new.miff" +append -filter point -resize 300% \
    -gravity north -background '#222d35' -splice 0x44 \
    -font DejaVu-Sans -pointsize 21 -fill '#e8eef1' \
    -gravity northwest -annotate +24+11 'CURRENT  |  2D art' \
    -gravity northwest -annotate +600+11 'PROTOTYPE  |  3D projection' "$tmp/$i.png"
done
cp "$tmp/0.png" comparison.png
magick -delay 8 -loop 0 "$tmp/1.png" "$tmp/2.png" "$tmp/3.png" "$tmp/4.png" "$tmp/5.png" "$tmp/6.png" "$tmp/7.png" "$tmp/8.png" -layers optimize comparison-run.gif
