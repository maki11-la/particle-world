#!/bin/sh
# ImageMagick (OSS) packs all frames and limits colors across the *whole* animation.
set -eu
cd "$(dirname "$0")"
magick montage .render/[0-9][0-9].png -tile 6x -geometry 192x96+0+0 -background none miff:- |
  magick miff:- -alpha on -channel A -threshold 50% +channel +dither -colors 48 PNG32:atlas.png
