#!/bin/sh
# 让 Codex 给 <块>/crop.png 做抠图底板：人造的东西原样留着，其余全涂成纯品红，出 gen1.png gen2.png：./gen.sh t0
cd "$(dirname "$0")/$1"
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 改图，出两张候选，分别存成本目录的 gen1.png 和 gen2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：crop.png（要改的图）。

给图像生成的提示词用英文：Edit crop.png into a cut-out matte. Keep every man-made structure exactly as it is, pixel for pixel, in exactly the same position and size: buildings, roofs, walls, gatehouses, stone platforms, terraces and stairs that are part of a building, pavilions, towers, fences, palisades, piers and docks, boats, flags, banners, weapon racks, furnaces, and people. Paint EVERYTHING else as solid flat pure magenta (#FF00FF): trees and their trunks and foliage (even trees standing in front of a building), grass, bushes, rocks, cliffs, bare ground, dirt paths, open paved plazas and courtyards, fields, water, reeds and sky. Hard clean edges between structure and magenta, no outlines, no shadows, no gradients. Do not redraw, move, resize or restyle any structure. Same framing, no zoom, same 4:3 aspect." </dev/null > run.log 2>&1
ls gen*.png
