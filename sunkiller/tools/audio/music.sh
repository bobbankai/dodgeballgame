#!/bin/bash
# music.sh <src dir> : levels, trims and encodes the score. name:file:start:length(seconds)
SRC=$1; OUT=public/music; mkdir -p $OUT
one() { IFS=: read -r n f a l <<< "$1"; ffmpeg -y -loglevel error -ss "$a" -t "$l" -i "$SRC/$f.mp3" -af "loudnorm=I=-17:TP=-1.5:LRA=12,afade=t=in:d=0.05,afade=t=out:st=$((l-5)):d=5" -ar 44100 -c:a libmp3lame -b:a 80k -joint_stereo 1 "$OUT/$n.mp3"; }
export -f one; export SRC OUT
printf '%s\n' title:the_distant_sun:0:225 prologue:childhood:0:180 icarus:icarus:0:209 surface:permafrost:0:235 nightfall:nightfall:0:200 hearthdeep:passage_of_time:0:235 combat:ambush:0:200 chase:venom:0:75 mourner:primal_carnage:0:160 hesper:legionnaire:0:225 abyss:descent:0:140 lake:undertow:0:200 falsedawn:red:0:200 twist:absolution:0:225 orli:moonlight:0:225 memory:tears_in_rain:0:215 crown:ashes_of_a_fallen_year:0:210 nadir:catalyst:0:225 lastlight:helios:0:235 sunrise:she_moved_mountains:0:220 stars:last_and_first_light:0:240 sun:never_dying:0:220 credits:the_endurance:0:240 | xargs -P 3 -I{} bash -c 'one "{}"'
