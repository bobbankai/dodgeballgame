#!/bin/bash
# build the cast four at a time, then note for everybody which parts have no holes and may be drawn the quick way
cd "$(dirname "$0")/../.."; P=${PY:-python3}; echo ${@:-kaito itsuki itsuki_dark kagari hina shigure tsubaki mio father haru kaito_young kokurai shizuku shizuku_b shizuku_c yoroi kage oni} | tr ' ' '\n' | xargs -P 4 -I{} $P tools/chars/cast.py {} 2>&1 | cut -c1-400
$P tools/chars/solid.py | tail -n 1
