#!/bin/sh
set -eu
cd "$(dirname "$0")"
test "$(magick atlas.png -format '%wx%h' info:)" = "1152x384"
test "$(magick atlas.png -format '%k' info:)" -le 48
test "$(magick atlas.png -alpha extract -format '%k' info:)" = 2
for i in $(seq 0 18); do
  cell="192x96+$((i%6*192))+$((i/6*96))"
  bounds=$(magick atlas.png -crop "$cell" +repage -format '%@' info:)
  # Reject empty or clipped frames; image content must leave all cell edges clear.
  printf '%s\n' "$bounds" | awk -F '[x+]' '$1>0 && $2>0 && $3>0 && $4>0 && $1+$3<192 && $2+$4<96 {ok=1} END {exit !ok}'
done
test "$(magick identify comparison-run.gif | wc -l)" -eq 8
echo "19 nonempty, unclipped 192x96 cells; hard alpha; <=48 colors; 8 comparison frames"
