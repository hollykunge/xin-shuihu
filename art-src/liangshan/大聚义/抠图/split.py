"""建筑单独一层、周边环境单独一层。
build.cjs 按 map.txt 的多边形切出来的建筑图层，多边形里除了建筑还带着树、草、石头、空地、水。
Codex 在每块（<块>/crop.png，母版局部放大 3 倍）上把人造的东西以外全涂成品红（gen.sh），matte.py 对齐出 <块>/mask.png。
这里把各块遮罩拼成整图，再把每张归某处地块的建筑/船图层拆成两张：
  建筑/<名>.png        只剩建筑本身（像素仍取自母版，alpha 来自遮罩）
  地面/<名>-周边.png   原多边形里其余的环境；建筑正下方看不见的那块用四周地面的颜色抹平
周边紧贴在建筑下面一层、随那处地块一起出现。叠回去仍与母版逐像素相同（run.sh 最后 check.cjs 校验）。
用法：python3 split.py [分层目录]，run.sh 在补路之后调用。
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, label

HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / '分层'
layout = json.loads((OUT / 'layout.json').read_text())
cfg = json.loads((HERE.parent / 'tools' / 'game.json').read_text())
items = json.loads((HERE / 'items.json').read_text())
W, H = layout['width'], layout['height']

# 各块遮罩拼成整图：重叠处取离块边最远的那块
mask = np.zeros((H, W), np.uint8)
weight = np.full((H, W), -1.0)
for k, it in items.items():
    p = HERE / k / 'mask.png'
    if not p.exists():
        continue
    X, Y = it['origin']
    m = np.asarray(Image.open(p))
    h, w = m.shape
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.minimum.reduce([xx, yy, w - 1 - xx, h - 1 - yy]).astype(float)
    sl = (slice(Y, Y + h), slice(X, X + w))
    better = d > weight[sl]
    mask[sl][better] = m[better]
    weight[sl][better] = d[better]
Image.fromarray(mask).save(HERE / 'mask-all.png')

owned = {'建筑/' + n for names in cfg['spots'].values() for n in names} | {'舟船/' + n for n in cfg['boats']}
# 湖上的船不管归谁都拆开：船身单独一张才能在水上晃，水面留在周边那张
owned |= {l['file'][:-4] for l in layout['layers'] if l['file'].startswith('舟船/')}
# 山田本身就是一片地，不拆
owned -= {'建筑/山田'}


def smooth_fill(rgb, hole):
    """把 hole 里的像素用四周已知颜色由外向内抹平（逐级加大模糊的归一化卷积）"""
    out = rgb.astype(float)
    known = (~hole).astype(float)
    for s in (1.5, 3, 6, 12, 24, 48):
        num = np.stack([gaussian_filter(out[..., c] * known, s) for c in range(3)], -1)
        den = gaussian_filter(known, s)[..., None]
        fill = hole & (den[..., 0] > 1e-3) & (known == 0)
        out[fill] = (num / np.maximum(den, 1e-6))[fill]
        known[fill] = 1
    return out.round().clip(0, 255).astype(np.uint8)


layers = []
kept = []
for l in layout['layers']:
    name = l['file'][:-4]
    if name not in owned:
        layers.append(l)
        continue
    x, y, w, h = l['x'], l['y'], l['width'], l['height']
    im = np.array(Image.open(OUT / l['file']).convert('RGBA'))
    a0 = im[..., 3]
    m = mask[y:y + h, x:x + w].astype(int)
    # 建筑只取多边形里不透明的部分：羽化边上的留给周边，回拼才能分毫不差
    s = np.where(a0 == 255, m, 0)
    # 去掉零星的小点
    lab, n = label(s > 128)
    if n:
        sizes = np.bincount(lab.ravel())
        s[(lab > 0) & (sizes[lab] < 12)] = 0
        s[(s <= 128) & (distance_transform_edt(lab == 0) > 2)] = 0
    if name.startswith('舟船/') and (s > 128).sum() < 0.08 * (a0 > 0).sum():
        # 远处的小船遮罩认不出：按颜色分，木头、篷、帆偏暖偏暗，水面偏蓝
        rgb = im[..., :3].astype(int)
        warm = (rgb[..., 0] > rgb[..., 2] + 12) | (rgb.sum(-1) < 300)
        lab, n = label(warm & (a0 == 255))
        if n:
            sizes = np.bincount(lab.ravel())
            sizes[0] = 0
            big = sizes >= max(12, 0.25 * sizes.max())
            s = np.where(big[lab] & (a0 == 255), 255, 0)
    if (s > 128).sum() < 0.08 * (a0 > 0).sum():
        kept.append(name)
        layers.append(l)
        continue
    core = s == 255
    env = im.copy()
    env[..., :3] = np.where(core[..., None], smooth_fill(im[..., :3], core), im[..., :3])
    env_name = '地面/' + name.split('/')[1] + '-周边.png'
    Image.fromarray(env).save(OUT / env_name)
    sprite = im.copy()
    sprite[..., 3] = s.astype(np.uint8)
    Image.fromarray(sprite).save(OUT / l['file'])
    layers.append({'file': env_name, 'x': x, 'y': y, 'width': w, 'height': h, 'with': l['file']})
    layers.append(l)
layout['layers'] = layers
(OUT / 'layout.json').write_text(json.dumps(layout, ensure_ascii=False, indent=1) + '\n')
n_split = sum(1 for l in layers if l['file'].endswith('-周边.png'))
print(f'建筑和周边分开：{n_split} 张' + (f'；遮罩没认出建筑、原样保留：{kept}' if kept else ''))
