#!/bin/sh
# 一级的简陋版：Codex 在 <地块>/crop.png 红框里补画，出 gen1.png gen2.png：./gen.sh hut1
cd "$(dirname "$0")/$1"
desc=$(python3 -c "import json,sys;print(json.load(open('../items.json'))[sys.argv[1]]['desc'])" "$1")
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 改图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：crop.png（要改的图）和 crop_marked.png（同一张图，红框标出要加东西的位置）。

给图像生成的提示词用英文：Edit crop.png. Add $desc. It must sit naturally in place and fit completely inside the red box of crop_marked.png, at the same scale and bird's-eye three-quarter angle as the other things in this picture, drawn in exactly the same fine Song dynasty blue-green ink painting style with thin ink outlines and soft mineral colors. Do not draw the red box. Everything outside the red box must stay exactly the same: same framing, same scale, no zoom, no shift, same trees, rocks, water, roads, colors and paper texture. Output the same 4:3 aspect." </dev/null > run.log 2>&1
/bin/ls gen*.png
