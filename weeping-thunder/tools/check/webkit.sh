#!/bin/bash
# What does an iPhone say to our shaders? Safari's own shader compiler (WebKit is open), built here once, and every shader of a `phone=1` run put through it.
#   tools/check/webkit.sh build <folder> [branch]              about 5 minutes on 4 cores; needs clang 18, cmake, ninja, ruby, python3 and libicu-dev. safari-7624.1.15-branch is Safari 26.4, the first the game draws with WebGPU in
#   tools/check/webkit.sh run <folder> <file with shaders>...  the output of story.cjs phone=1 probe=tools/check/shaders.js, or what film.cjs phone=1 leaves beside its picture
# A refused shader is a thing that is not drawn on the phone. Chrome's compiler takes some that Safari's does not, and the other way round.
set -e; here=$(cd "$(dirname "$0")" && pwd); do=$1; dir=$(mkdir -p "$2" && cd "$2" && pwd); shift 2
if [ "$do" = build ]; then
  [ -d "$dir/src" ] || { git clone -q --depth 1 --filter=blob:none --sparse ${1:+--branch "$1"} https://github.com/WebKit/webkit "$dir/src"; git -C "$dir/src" sparse-checkout set Source/WebGPU Source/WTF Source/bmalloc Source/cmake; }
  cd "$dir/src"; printf 'add_subdirectory(bmalloc)\nadd_subdirectory(WTF)\nadd_subdirectory(WebGPU/WGSL)\n' > Source/CMakeLists.txt # only the compiler and what it stands on, not the whole browser
  sed -i 's/WebKit::JavaScriptCore/WebKit::WTF/g; s/^\s*JavaScriptCore\s*$/    WTF/' Source/WebGPU/WGSL/CMakeLists.txt; sed -i 's/\[\[clang::suppress\]\]//g' Source/WTF/wtf/Compiler.h
  mkdir -p Tools/Scripts; : > Tools/CMakeLists.txt; for f in hmaptool webkit-build-directory rewrite-compile-commands set-webkit-configuration; do git show HEAD:Tools/Scripts/$f > Tools/Scripts/$f && chmod +x Tools/Scripts/$f || rm -f Tools/Scripts/$f; done
  mkdir -p "$dir/build"; cd "$dir/build"; CC=clang CXX=clang++ cmake -G Ninja -DPORT=JSCOnly -DCMAKE_BUILD_TYPE=Release -DENABLE_API_TESTS=OFF -DENABLE_STATIC_JSC=ON -DUSE_LIBBACKTRACE=OFF -DDEVELOPER_MODE=OFF -DDEVELOPER_MODE_FATAL_WARNINGS=OFF "$dir/src" > cmake.log; nice ninja -j3 wgslc > ninja.log; ls -la bin/wgslc
else
  python3 - "$dir/build/bin/wgslc" "$@" <<'P'
import json, subprocess, sys, tempfile, os
seen, bad = {}, 0
for f in sys.argv[2:]:
    s = open(f).read(); L = json.loads(s) if s.startswith('[[') else [p for l in s.split('\n') if l.startswith('WGSL ') for p in json.loads(l[5:])]
    for name, code in L: seen.setdefault(code, name)
t = os.path.join(tempfile.mkdtemp(), 'x.wgsl')
for code, name in seen.items():
    open(t, 'w').write(code); r = subprocess.run([sys.argv[1], '--apple-gpu-family=8', '--dump-generated-code', t], capture_output=True, text=True, errors='replace') # 8: A15 and A16
    if r.returncode or r.stderr.strip(): bad += 1; print('REFUSED', name, r.stderr.strip()[:400])
print(len(seen), 'shaders,', bad, 'refused')
P
fi
