#!/bin/sh
# 让 Codex 在 <项>/crop.png 的红框里补画一样东西，出两版 gen1.png gen2.png：./gen.sh mine
cd "$(dirname "$0")/$1"
desc=$(python3 -c "import json,sys;print(json.load(open('../items.json'))[sys.argv[1]]['desc'])" "$1")
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 改图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：crop.png（要改的图）和 crop_marked.png（同一张图，红框标出要加东西的位置）。

给图像生成的提示词用英文：Edit crop.png. Add exactly ONE new thing: $desc. It must be small, at the same scale as the nearby buildings, trees and people in this picture, drawn in exactly the same style (fine Song dynasty ink outlines, soft blue-green and ochre mineral colors, paper texture), and it must fit completely inside the red box area of crop_marked.png, sitting naturally on the ground there. Do not draw the red box. Everything outside that area must stay exactly the same: same framing, same scale, no zoom, no shift, same trees, rocks, roads, buildings, colors and texture. Output the same 4:3 aspect." </dev/null > run.log 2>&1
ls gen*.png
