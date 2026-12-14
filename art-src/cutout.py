"""把好汉卡立绘拆成景深两层，给大卡的晃动视差用（App.tsx 的 HeroBig，art.tsx 的 heroLayers）。

抠图用 Tripo Studio 的「拆分图片」(split image)：把 src/assets 里的 hr-<id>.webp / cls-<职业>.webp 传上去，
结果（透明底的人物，已被 Tripo 裁边、缩放过）存成 out/tripo/<key>.webp。Tripo 那一步在 Claude 里用 Tripo MCP 做，
这个脚本只负责后面：
- 把 Tripo 的人物按灰度配准回原图（搜横竖缩放和位移），只取它的透明通道，颜色用原图，保证与底图逐像素对齐；
- hrf-<key>.webp：原图像素 + 配准后的透明通道，只剩人物；
- hrb-<key>.webp：把人物（外扩一圈）从原图里抹掉，用四周的纸色和远山推拉填平，人物错开时露出来的是底而不是重影。
key 是 hr-/cls- 去掉 hr- 前缀：liyun、cls-sword。配准结果（缩放、位移、残差）打印出来，残差偏大的要看一眼。

用法: python cutout.py [--force] [key 或前缀* ...]     不写 key 就做 out/tripo/ 里全部；已有 hrf-/hrb- 的跳过。
"""
import fnmatch
import glob
import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.signal import fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'src', 'assets')
TRIPO = os.path.join(HERE, 'out', 'tripo')
#: 抹人物时遮罩只外扩这么几像素，盖住描边的半透明边；再往外就是原图，人物四周的纸面和远山保持清晰
GROW = 3
#: 取色时再多躲开几像素，免得把人物的墨线抹进填色里
GUARD = 6
#: 人物外多远以内的墨线也归人物
RING = 8


def _fit(orig, cut, sx, sy, k=1):
    """把 Tripo 人物按 (sx, sy) 缩放后在原图上滑动，返回最小的平均平方差和对应的左上角 (y, x)。
    k>1 时原图已缩小 k 倍（粗搜用），人物跟着缩，返回的坐标仍是缩小后的"""
    w, h = round(cut.width * sx / k), round(cut.height * sy / k)
    if w > orig.shape[1] or h > orig.shape[0]:
        return np.inf, (0, 0)
    c = cut.resize((w, h), Image.BICUBIC)
    m = (np.asarray(c.getchannel('A'), dtype=np.float64) > 230).astype(np.float64)
    t = np.asarray(c.convert('L'), dtype=np.float64) / 255
    flip = lambda x: x[::-1, ::-1]
    ssd = (fftconvolve(orig ** 2, flip(m), mode='valid') - 2 * fftconvolve(orig, flip(m * t), mode='valid') + (m * t * t).sum()) / m.sum()
    i = np.unravel_index(np.argmin(ssd), ssd.shape)
    return ssd[i], i


def register(orig, cut):
    """先在缩小 4 倍的图上等比粗搜，再回到原尺寸分别细搜横竖缩放"""
    small = np.asarray(Image.fromarray((orig * 255).astype(np.uint8)).reduce(4), dtype=np.float64) / 255
    s0 = min(((_fit(small, cut, s, s, 4)[0], s) for s in np.arange(0.3, 1.2, 0.01)))[1]
    best = (np.inf,)
    for step, span, c in ((0.005, 0.015, (s0, s0)), (0.00125, 0.005, None)):
        cx, cy = c or best[2:]
        for sx in np.arange(cx - span, cx + span + 1e-9, step):
            for sy in np.arange(cy - span, cy + span + 1e-9, step):
                r = _fit(orig, cut, sx, sy) + (sx, sy)
                if r[0] < best[0]:
                    best = r
    return best


def alpha_of(src, cut_path):
    """配准后、与原图同尺寸的 0~1 透明通道"""
    im = Image.open(src)
    orig = np.asarray(im.convert('L'), dtype=np.float64) / 255
    cut = Image.open(cut_path).convert('RGBA')
    err, (y, x), sx, sy = register(orig, cut)
    a = cut.getchannel('A').resize((round(cut.width * sx), round(cut.height * sy)), Image.BICUBIC)
    canvas = Image.new('L', im.size, 0)
    canvas.paste(a, (int(x), int(y)))
    return np.asarray(canvas, dtype=np.float64) / 255, f'缩放 {sx:.4f}×{sy:.4f} 位移 ({x},{y}) 残差 {np.sqrt(err):.3f}'


def push_pull(rgb, known):
    """用已知像素把未知处填平：逐级缩小求加权平均，再逐级放大补进空洞（拉普拉斯金字塔式的推拉填充）"""
    img = rgb.astype(np.float64) * known[..., None]
    w = known.astype(np.float64)
    levels = []
    while min(w.shape) > 2:
        levels.append((img, w))
        H, W = w.shape
        ph, pw = H % 2, W % 2
        img = np.pad(img, ((0, ph), (0, pw), (0, 0)), mode='edge')
        w = np.pad(w, ((0, ph), (0, pw)), mode='edge')
        img = img.reshape(img.shape[0] // 2, 2, img.shape[1] // 2, 2, 3).sum((1, 3))
        w = w.reshape(w.shape[0] // 2, 2, w.shape[1] // 2, 2).sum((1, 3))
    col = img / np.maximum(w, 1e-9)[..., None]
    for img_l, w_l in reversed(levels):
        H, W = w_l.shape
        up = np.repeat(np.repeat(col, 2, 0), 2, 1)[:H, :W]
        up = ndimage.uniform_filter(up, size=(3, 3, 1), mode='nearest')
        a = np.clip(w_l, 0, 1)[..., None]
        col = img_l / np.maximum(w_l, 1e-9)[..., None] * a + up * (1 - a)
    return col


def split(key, src, cut_path):
    im = Image.open(src).convert('RGB')
    a, info = alpha_of(src, cut_path)
    rgb = np.asarray(im)

    # 人物：Tripo 的边已经很干净，只把极淡的半透明去掉
    alpha = np.clip((a - 0.04) / 0.96, 0, 1)
    # Tripo 偶尔漏掉飘出去的衣角、描边：人物外 RING 像素内比纸色深的墨也算人物，免得错开时在底图上留下一道墨影
    body = alpha > 0.02
    ring = ndimage.binary_dilation(body, iterations=RING) & ~body
    lum = rgb.astype(np.float64).mean(2) / 255
    paper = push_pull(np.repeat(lum[..., None], 3, 2), ~ndimage.binary_dilation(body, iterations=RING + 6))[..., 0]
    ink = np.clip((paper - lum - 0.05) / 0.12, 0, 1) * ring
    alpha = np.maximum(alpha, ndimage.gaussian_filter(ink, 0.6) * ring)
    fig = np.dstack([rgb, (alpha * 255).round().astype(np.uint8)])
    Image.fromarray(fig, 'RGBA').save(os.path.join(ASSETS, f'hrf-{key}.webp'), quality=88, method=6)

    # 底：只抹掉人物本身（外扩几像素），用四周纸色填平，再撒一层和纸面一样粗细的颗粒，不显得糊；
    # 人物以外一律是原图像素。只有晃手机、人物和底图错开时，才露出人物边上一窄条填色
    hole = ndimage.binary_dilation(alpha > 0.02, iterations=GROW)
    known = ~ndimage.binary_dilation(alpha > 0.02, iterations=GUARD)
    filled = push_pull(rgb, known)
    grain = rgb - ndimage.gaussian_filter(rgb.astype(np.float64), (2, 2, 0))
    sd = 1.4826 * np.median(np.abs(grain[known]), 0)
    rng = np.random.default_rng(len(key))
    noise = ndimage.gaussian_filter(rng.standard_normal(rgb.shape[:2]), 0.7)
    filled = filled + noise[..., None] / noise.std() * sd
    soft = ndimage.gaussian_filter(hole.astype(np.float64), 1)[..., None]
    plate = rgb * (1 - soft) + filled * soft
    Image.fromarray(plate.round().clip(0, 255).astype(np.uint8), 'RGB').save(os.path.join(ASSETS, f'hrb-{key}.webp'), quality=82, method=6)
    return info


def main():
    args = sys.argv[1:]
    force = '--force' in args
    pats = [x for x in args if x != '--force']
    todo = {}
    for p in sorted(glob.glob(os.path.join(ASSETS, 'hr-*.webp')) + glob.glob(os.path.join(ASSETS, 'cls-*.webp'))):
        name = os.path.basename(p)[:-5]
        key = name[3:] if name.startswith('hr-') else name
        cut = os.path.join(TRIPO, key + '.webp')
        if os.path.exists(cut) and (not pats or any(fnmatch.fnmatch(key, x) for x in pats)):
            todo[key] = (p, cut)
    for key, (p, cut) in todo.items():
        if not force and all(os.path.exists(os.path.join(ASSETS, f'{pre}-{key}.webp')) for pre in ('hrf', 'hrb')):
            continue
        t = time.time()
        try:
            info = split(key, p, cut)
        except Exception as e:  # 一张失败不影响后面的
            print(key, 'FAILED', e, flush=True)
            continue
        print(key, info, f'{time.time() - t:.1f}s', flush=True)


if __name__ == '__main__':
    main()
