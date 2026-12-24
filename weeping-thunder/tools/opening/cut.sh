#!/bin/bash
# bash tools/opening/cut.sh <dir of pictures> <out.mp4> [crf=28] : the pictures of film.cjs, 24 to the second, as a film every phone can play. No sound in it: the game
# plays the song itself (audio.ts, reel), so that it follows the volume in the settings. The colours are marked as those of a web page, or an iPhone shows them paler
# than the game around them.
set -e; [ -n "$2" ] || { sed -n 2,4p "$0"; exit 1; }; mkdir -p "$(dirname "$2")"
n=$(ls "$1" | grep -c '^[0-9]*\.jpg$'); [ "$n" = 1044 ] || echo "only $n of 1044 pictures"
nice ffmpeg -y -v error -framerate 24 -i "$1/%04d.jpg" -vf "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p" \
  -c:v libx264 -profile:v high -level 4.0 -preset veryslow -tune animation -crf "${3:-28}" -maxrate 7M -bufsize 10M -x264-params "keyint=48:min-keyint=2:aq-mode=3" \
  -color_primaries bt709 -color_trc iec61966-2-1 -colorspace bt709 -color_range tv -movflags +faststart -an "$2"
ls -la "$2" | awk '{ printf "%.1f MB\n", $5 / 1e6 }'
