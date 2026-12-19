#!/bin/sh
cd "$(dirname "$0")/云"
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 生成图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

给图像生成的提示词用英文：Four separate soft drifting clouds for a bird's-eye Song dynasty blue-green landscape painting, seen from above: long flat wispy cloud bands and soft billowy cloud puffs, off-white with very faint pale blue-grey shading and delicate thin ink contour lines in the traditional Chinese painting cloud style, slightly translucent looking. Each cloud clearly separated from the others with plenty of empty space between them, arranged in a 2 by 2 grid. Solid flat pure magenta (#FF00FF) background, no shadows, no landscape, no text. Wide 16:9 image." </dev/null > run.log 2>&1
ls gen*.png
