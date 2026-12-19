#!/bin/sh
# 聚义厅一级时的草厅：Codex 在 caoting/crop.png 红框里补画，出 gen1.png gen2.png
cd "$(dirname "$0")/caoting"
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 改图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：crop.png（要改的图）和 crop_marked.png（同一张图，红框标出要加东西的位置）。

给图像生成的提示词用英文：Edit crop.png. Add exactly ONE humble bandits' meeting hall, a rustic straw hall: a single wide low building with a thick thatched straw roof, rough unpainted timber posts and plank walls, an open front showing a dim interior, a few rough stone steps, standing on a small packed-dirt yard with a simple low wooden fence at the sides. It is bigger than a farm hut but clearly poor and makeshift, nothing like a palace. It must fit completely inside the red box of crop_marked.png, sitting naturally on the ground, at the same scale and bird's-eye three-quarter angle as the other buildings in this picture, drawn in exactly the same fine Song dynasty blue-green ink painting style. Do not draw the red box. Everything outside the red box must stay exactly the same: same framing, same scale, no zoom, no shift, same trees, rocks, roads, colors and paper texture. Output the same 4:3 aspect." </dev/null > run.log 2>&1
ls gen*.png
