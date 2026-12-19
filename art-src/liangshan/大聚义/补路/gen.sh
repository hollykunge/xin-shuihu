#!/bin/sh
# 让 Codex 把 <块>/crop.png 红框里平涂的路面补成真路：./gen.sh p3
cd "$(dirname "$0")/$1"
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 改图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：crop.png（要改的图）和 crop_marked.png（同一张图，红框标出要改的地方）。

给图像生成的提示词用英文：Edit crop.png. Inside the red boxes of crop_marked.png there are unfinished areas: flat, untextured pale cream blobs where something used to stand. Repaint ONLY those flat blobs. Where a dirt mountain path runs into a blob, continue that path through it naturally at its normal width (same thin ink edge lines, same pale ochre color and fine texture), so it joins up with the same path where it comes out on the other side; if a path just ends in a blob, let it fade out gently. Fill all the rest of each blob with the surrounding hillside exactly as it looks around it: grass slopes, pine trees, shrubs and rocks in the same style. Do not add any buildings, walls, gates, people or objects. Do not draw the red boxes. Everything outside the red boxes must stay exactly the same: same framing, same scale, no zoom, no shift, same trees, rocks, roads, colors and paper texture, fine Song dynasty blue-green ink painting style. Output the same 4:3 aspect." </dev/null > run.log 2>&1
ls gen*.png
