"""路段从建筑底下穿过的那一截，build.cjs 原先只填一片平涂的沙色；那座建筑没盖起来时，山上就露出一块光板。
这里改成照同一段路看得见的部分补出纹理：路边的墨线、路心的浅色都按「离路边多远」去附近同样远的地方取色。
被挡住的像素在全建成时看不见，所以回拼仍是 0 差（run.sh 最后的 check.cjs 会再验一遍）。
用法：python3 roadfill.py [分层目录]"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / '分层'
layout = json.loads((OUT / 'layout.json').read_text())
W, H = layout['width'], layout['height']
# 这几段本来就是照别处的纹理填的，不动
KEEP = {'二坡台地', '堂前校场', '金沙滩栈桥'}

cover = np.zeros((H, W), bool)
for l in layout['layers']:
    if l['file'].split('/')[0] in ('建筑', '舟船'):
        a = np.asarray(Image.open(OUT / l['file']).getchannel('A')) == 255
        cover[l['y']:l['y'] + l['height'], l['x']:l['x'] + l['width']] |= a

total = 0
for l in layout['layers']:
    kind, name = l['file'][:-4].split('/')
    if kind != '道路' or name in KEEP:
        continue
    im = Image.open(OUT / l['file'])
    px = np.array(im)
    road = px[..., 3] > 0
    hid = road & cover[l['y']:l['y'] + l['height'], l['x']:l['x'] + l['width']]
    src = road & ~hid & (px[..., 3] == 255)
    if not hid.any() or src.sum() < 50:
        continue
    d = np.minimum(np.round(distance_transform_edt(road)), 9).astype(int)
    for k in np.unique(d[hid]):
        want = hid & (d == k)
        have = src & (d == k)
        if not have.any():
            have = src
        sy, sx = np.nonzero(have)
        ty, tx = np.nonzero(want)
        # 取最近的同等距离处，再随机挪一点，免得拉出一道道直纹
        _, i = cKDTree(np.c_[sy, sx]).query(np.c_[ty, tx], k=min(6, len(sy)))
        if i.ndim == 2:
            i = i[np.arange(len(ty)), (ty * 7 + tx * 13) % i.shape[1]]
        px[ty, tx, :3] = px[sy[i], sx[i], :3]
    Image.fromarray(px).save(OUT / l['file'])
    total += int(hid.sum())
print(f'路段在建筑底下的部分补了纹理：{total} 个像素')
