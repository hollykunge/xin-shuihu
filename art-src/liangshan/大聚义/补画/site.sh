#!/bin/sh
# 让 Codex 在选中的那版补画上把建筑去掉、只留它周围整出来的地面，存成 <项>/site1.png site2.png：./site.sh mine
cd "$(dirname "$0")/$1"
read pick site <<EOF2
$(python3 -c "import json,sys;it=json.load(open('../items.json'))[sys.argv[1]];print(it.get('pick',1),it['site'])" "$1")
EOF2
cp "gen$pick.png" built.png
codex exec --skip-git-repo-check --sandbox workspace-write -C "$PWD" "用 image_gen.imagegen 改图，出两张候选，分别存成本目录的 site1.png 和 site2.png（把生成出来的图复制过来），然后结束，别做别的。

参考图：built.png（要改的图）。

给图像生成的提示词用英文：Edit built.png. In the middle of this picture there is a small newly built site. $site. Where things are removed, paint the ground, rock or grass that would naturally be there, in exactly the same style (fine Song dynasty ink outlines, soft blue-green and ochre mineral colors, paper texture). Do not add anything new. Everything else must stay exactly the same: same framing, same scale, no zoom, no shift, same trees, rocks, roads, colors and texture. Output the same 4:3 aspect." </dev/null > site.log 2>&1
ls site*.png
