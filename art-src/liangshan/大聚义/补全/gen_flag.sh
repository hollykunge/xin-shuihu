#!/bin/sh
cd "$(dirname "$0")/大旗"
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 生成图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：ref.png（全景画里山顶那面大旗，原图很小很糊）。

给图像生成的提示词用英文：Repaint the flag in ref.png as a crisp, sharp, high-detail illustration: the same tall dark wooden flagpole with a small finial on top, and the same apricot-yellow banner with a dark border fluttering to the right, ending in several flame-like swallowtail streamers, with the four black Chinese characters 替天行道 written vertically in two columns exactly as in the reference. Same shape, same proportions, same pose and the same colors as the reference, drawn in a fine Song dynasty ink painting style with thin ink outlines and soft mineral colors. Show the whole pole down to its base. Only the flag and pole, nothing else, on a solid flat pure magenta (#FF00FF) background, no shadows, no border. Same 13:10 aspect as the reference." </dev/null > run.log 2>&1
ls gen*.png
