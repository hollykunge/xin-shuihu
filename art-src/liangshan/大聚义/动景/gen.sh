#!/bin/sh
# 全景里会动的小东西：Codex 照原画画风画在品红底上，出 gen1.png gen2.png：./gen.sh 行人
cd "$(dirname "$0")/$1"
case "$1" in
行人) what="a sprite sheet of 8 separate tiny people seen from the same high bird's-eye three-quarter angle, each walking toward the right, evenly spaced in two rows of four with lots of empty space between them: a soldier in a red tunic carrying a spear on his shoulder, a soldier with a sword and round shield, a porter carrying two baskets on a shoulder pole, a woodcutter carrying a bundle of firewood on his back, a farmer with a hoe, a monk-like warrior with a staff, a man leading a small brown horse, a man pushing a wooden wheelbarrow" ;;
行船) what="a sprite sheet of 4 separate small boats seen from the same high bird's-eye three-quarter angle, each heading toward the right, evenly spaced in a 2x2 grid with lots of empty space between them: a small fishing sampan with one boatman poling, a small boat with a woven bamboo awning and one rower, a small sailing boat with one tan matting sail, a narrow patrol boat with three rowers and a small red flag. Show only the boats with a tiny bit of water wake, no lake" ;;
esac
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 生成图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：ref.png（全景原画里的一块，只看画风，不要照抄构图）。

给图像生成的提示词用英文：Using ref.png only as a style reference, draw $what. Same fine Song dynasty blue-green ink painting style as ref.png: thin dark ink outlines, soft mineral colors, muted reds and ochres, simple tiny figures like in a panoramic scroll painting. Pure flat solid magenta background #FF00FF everywhere else, no ground, no shadows on the background, no text, no grid lines, no borders. Each item fully separate and not touching the others. Landscape 3:2." </dev/null > run.log 2>&1
/bin/ls gen*.png
