#!/bin/sh
# 让 Codex 把 <项>/crop.png 里被前面房子挡掉一截的建筑画完整，出 gen1.png gen2.png：./gen.sh kitchen
cd "$(dirname "$0")/$1"
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 改图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：crop.png（要改的图）和 crop_marked.png（同一张图，红框标出要改的地方）。

给图像生成的提示词用英文：Edit crop.png. The building right next to the red box of crop_marked.png is cut off along a hard line: part of it was hidden behind another building that is not there now. Inside the red box, complete that cut-off building so it becomes one whole building: continue its roof, walls, posts, front, stone base and steps exactly as they would naturally continue, same design, same scale, same perspective, same colors and the same fine Song dynasty blue-green ink painting style. Do not add any other building or object. Do not draw the red box. Everything else must stay exactly the same: same framing, same scale, no zoom, no shift, same trees, rocks, roads, colors and paper texture. Output the same 4:3 aspect." </dev/null > run.log 2>&1
ls gen*.png
