#!/bin/sh
# 让 Codex 照全景里的样子把一座建筑单独画完整，出 gen1.png gen2.png：./gen.sh forge
cd "$(dirname "$0")/$1"
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 生成图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：ref.png（全景画的一角）和 ref_marked.png（同一张图，红框标出要画的那座建筑）。

给图像生成的提示词用英文：Using ref.png and ref_marked.png as reference, paint ONLY the structure inside the red box of ref_marked.png as a standalone illustration for a game building list. It must be the same building: same design, roof shape, materials, colors, details and proportions, seen from the same bird's-eye three-quarter angle, in exactly the same fine Song dynasty blue-green ink painting style with thin ink outlines and soft mineral colors. Draw it complete: fill in any parts hidden by trees or other buildings in the reference. Include only the building's own base, platform, steps, fences or props that belong to it; no surrounding trees, rocks, grass, ground, water, roads or other buildings. Centered, filling about 85 percent of the frame, square 1:1 image, on a solid flat pure magenta (#FF00FF) background with no shadows, no gradient, no border and no text." </dev/null > run.log 2>&1
ls gen*.png
