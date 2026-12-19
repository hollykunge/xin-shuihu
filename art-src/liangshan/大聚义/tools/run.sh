#!/bin/sh
# 从母版重新切全部分层：./run.sh [母版路径]，结果在 ../分层/
set -e
cd "$(dirname "$0")"
export MASTER="$(cd .. && pwd)/${1:-母版.png}"
export STAGE="$(mktemp -d)"
export OUT="$(cd .. && pwd)/分层"
rm -rf "$OUT" && mkdir -p "$OUT"
node build.cjs
cp -R "$STAGE"/. "$OUT"/
node wild.cjs
python3 ../补路/fill.py "$OUT"
python3 ../抠图/split.py "$OUT"
node view.cjs
rm -rf "$STAGE"
node check.cjs
