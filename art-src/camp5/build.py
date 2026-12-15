"""第六版主城全景（水墨淡彩）：把单独画的建筑小图摆到空岛上，导出游戏用的图层。

out/ringb-7.png  空山（gen.py ringb-7）；out/b-*.png  每座建筑一张透明底小图（gen.py 'b-*'）
PLACE           每处摆在哪：素材名、脚下中点 x、脚下 y、宽（都是 2048×1024 底图上的像素）

用法: python build.py --check <out.jpg>   只拼一张全部建成的样子
      python build.py                      写 src/assets/camp5/（base、各图层、layers/order/spots.json、sel/ 描边）
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
ASSETS = os.path.join(HERE, '..', '..', 'src', 'assets', 'camp5')
W, SKY = 2048, 110   # 底图上面再接一截天，好让主峰顶上立得下旗杆；下面的坐标都按没接天空的底图量
H = 1024 + SKY
S = 3  # 图层按 3 倍分辨率导出，拉近了也清楚

# id: (素材, 中点 x, 脚下 y, 宽)
# 方位照《水浒传》：画面下方是南。第十一回林冲上山：金沙滩 → 半山断金亭 → 三座关 → 山口寨门 → 四面高山围着的一片平地；
# 第七十一回排座次：山前三关加东、西、北三关，旱寨四面各一，水寨四角各一，酒店在水泊对岸的四边，山顶立杏黄旗
PLACE = {
    # 主峰顶上
    'flag': ('banner71', 1126, 48, 25),
    # 水泊对岸的四座酒店
    'innN': ('inn', 1880, 240, 66), 'innW': ('inn', 150, 992, 92), 'innE': ('inn', 1958, 966, 88), 'array': ('array', 1684, 976, 78),
    # 四面平地：聚义厅坐北朝南，左文右食，旱寨守北面
    'pass6': ('pass', 884, 250, 50), 'hall': ('hall', 1010, 332, 204), 'stockade4': ('stockade', 1178, 276, 84),
    'council': ('council', 838, 312, 78), 'guardpost': ('guardpost', 748, 322, 60), 'clinic': ('clinic', 806, 372, 60), 'scribe': ('scribe', 704, 372, 58),
    'ledger': ('ledger', 1170, 340, 62), 'granary': ('granary', 1288, 340, 98), 'kitchen': ('kitchen', 1374, 366, 70), 'feast': ('feast', 1186, 400, 82), 'butcher': ('butcher', 1284, 396, 56),
    'banner': ('banner', 930, 382, 38), 'court': ('court', 872, 422, 70), 'seal': ('seal', 952, 428, 48), 'hut1': ('hut', 754, 424, 68),
    'stockade3': ('stockade', 836, 470, 90), 'field1': ('field1', 1296, 474, 92), 'scouts': ('scouts', 1222, 484, 38),
    # 山口的寨门和山前三关
    'gate': ('gate', 1036, 482, 186), 'pass3': ('pass', 1078, 552, 62), 'pass2': ('pass', 1046, 636, 64), 'pass1': ('pass', 1012, 722, 66),
    # 西山：关、旱寨、匠作、矿洞
    'pass5': ('pass', 540, 404, 58), 'works': ('works', 556, 600, 74), 'stockade2': ('stockade', 498, 662, 98), 'forge': ('forge', 620, 684, 84), 'mine': ('mine', 774, 690, 70),
    # 东山：关、驿站、旱寨、马院、酒坊
    'pass4': ('pass', 1626, 396, 58), 'relay': ('relay', 1594, 458, 70), 'stockade1': ('stockade', 1494, 496, 100), 'stable': ('stable', 1384, 582, 100),
    'brewery': ('brewery', 1564, 684, 86), 'tailor': ('tailor', 1660, 672, 70), 'hut2': ('hut2', 1452, 764, 76),
    # 山脚和水边
    'lumber': ('lumber', 648, 800, 84), 'hut4': ('hut2', 772, 826, 76), 'hut3': ('hut', 1290, 846, 70), 'hut5': ('hut', 1180, 836, 70), 'hut6': ('hut2', 1380, 800, 72),
    'shipyard': ('shipyard', 1366, 938, 126), 'naval1': ('naval', 1560, 940, 90), 'naval2': ('naval', 430, 944, 90), 'naval3': ('naval', 1886, 470, 78), 'naval4': ('naval', 238, 360, 74),
    'tree': ('tree', 1098, 388, 52), 'stele': ('stele', 1082, 886, 25),
}
# 并进别的图层里的：金沙滩上的栈桥跟着寨门（修好山门和渡船才能下山）
EXTRA = {'gate': [('pier', 946, 980, 38)]}
# 一直都在的，画进底图：半山的断金亭
FIXED = [('pavilion', 918, 738, 56)]
# 寨门建成后停在水上的船：单独一张图，游戏里自己摇（src/campfx.tsx 的 BOATS）
BOATS = [('boat', 1800, 690, 42), ('boat', 196, 780, 46), ('boat', 1150, 986, 42), ('skiff', 700, 980, 62), ('skiff', 300, 470, 46), ('skiff', 1452, 984, 56)]
# 不随建造出现的地点，只给点位
SPOT = {'pavilion': (888, 676, 948, 740), 'beach': (640, 870, 1060, 950)}
NOSHADOW = {'banner71', 'pole', 'naval', 'boat', 'skiff', 'pier', 'shipyard', 'field1'}

SAT = {'field1': 0.6, 'hut': 0.6, 'hut2': 0.6, 'granary': 0.65, 'lumber': 0.65, 'butcher': 0.65}  # 黄色多的再收一点
ONWATER = {'naval'}

_cache = {}


def sprite(name):
    """裁掉透明边；颜色收一点饱和，和人物卡的淡彩一致，墨线压深"""
    if name not in _cache:
        im = Image.open(os.path.join(OUT, f'b-{name}.png')).convert('RGBA')
        a = np.asarray(im).copy()
        al = a[..., 3].astype(np.float32)
        al = np.clip((al - 40) / 190, 0, 1)
        lab, n = ndimage.label(al > 0.3)  # 去掉零星碎点
        if n > 1:
            size = ndimage.sum(al > 0.3, lab, range(1, n + 1))
            keep = ndimage.binary_dilation(np.isin(lab, 1 + np.nonzero(size > 250)[0]), iterations=2)
            al = al * keep
        if name == 'stockade':  # 营寨里画成了一片白地：最大的那块纯白挖空，露出地面
            lab, n = ndimage.label((a[..., :3].min(axis=2) > 238) & (al > 0.3))
            size = ndimage.sum(lab > 0, lab, range(1, n + 1))
            al = al * (1 - ndimage.gaussian_filter((lab == 1 + size.argmax()).astype(np.float32), 1.2) * 0.9)
        a[..., 3] = (al * 255).astype(np.uint8)
        im = Image.fromarray(a)
        rgb = ImageEnhance.Contrast(ImageEnhance.Color(im.convert('RGB')).enhance(SAT.get(name, 0.8))).enhance(1.08)
        rgb.putalpha(im.getchannel('A'))
        if name == 'banner71':  # 杏黄旗上竖写「替天行道」
            d = ImageDraw.Draw(rgb)
            font = ImageFont.truetype(os.path.join(HERE, '..', 'fonts', 'LXGWWenKai-Medium.ttf'), 150)
            for i, ch in enumerate('替天行道'):
                d.text((418, 268 + i * 162), ch, font=font, anchor='mm', fill=(38, 26, 16, 255), stroke_width=5, stroke_fill=(38, 26, 16, 255))
        _cache[name] = rgb.crop(rgb.getchannel('A').point(lambda v: 255 if v > 30 else 0).getbbox())
    return _cache[name]


def put(canvas, shade, part, scale):
    """把一张小图画到 scale 倍的全景画布上；shade 上画脚下的淡墨投影"""
    name, cx, fy, w = part
    sp = sprite(name)
    tw = round(w * scale)
    th = round(tw * sp.height / sp.width)
    im = sp.resize((tw, th), Image.LANCZOS)
    if scale < 2:
        im = im.filter(ImageFilter.UnsharpMask(0.8, 60, 0))
    x, y = round(cx * scale - tw / 2), round(fy * scale - th)
    if shade is not None and name not in NOSHADOW:
        # 影子：沿着轮廓往右下偏一点、压扁的一团淡墨
        base = im.getchannel('A').crop((0, int(th * 0.72), tw, th))
        sh = Image.new('L', shade.size)
        sh.paste(base, (x + round(5 * scale), y + int(th * 0.72) + round(4 * scale)))
        sh = sh.filter(ImageFilter.GaussianBlur(4 * scale)).point(lambda v: int(v * 0.45))
        shade.paste(Image.fromarray(np.maximum(np.asarray(shade), np.asarray(sh))))
    if shade is not None and name in ONWATER:
        # 立在水里的：桩脚下几道横着的淡墨水影
        d = ImageDraw.Draw(shade)
        for i, (f, v) in enumerate(((0.95, 80), (0.7, 70), (0.42, 55))):
            rw, yy = tw * f / 2, y + th - (6 - i * 5) * scale / 1.0
            d.ellipse((x + tw * 0.5 - rw, yy - 2.2 * scale, x + tw * 0.5 + rw, yy + 2.2 * scale), fill=v)
        shade.paste(shade.filter(ImageFilter.GaussianBlur(1.6 * scale)))
    canvas.alpha_composite(im, (x, y))


def region(parts):
    """几张小图合起来占的范围（全景像素），四周留出投影"""
    xs, ys, xe, ye = [], [], [], []
    for n, cx, fy, w in parts:
        sp = sprite(n)
        xs.append(cx - w / 2); xe.append(cx + w / 2); ys.append(fy - w * sp.height / sp.width); ye.append(fy)
    return min(xs), min(ys), max(xe), max(ye)


def layer(parts, pad=20):
    """画出一个图层：(影子 + 房子的图, 只有房子的图, 左上角全景像素)"""
    x0, y0, x1, y1 = region(parts)
    x0, y0, x1, y1 = int(x0) - pad, int(y0) - pad, int(x1) + pad, int(y1) + pad
    size = ((x1 - x0) * S, (y1 - y0) * S)
    fig, shade = Image.new('RGBA', size), Image.new('L', size)
    for n, cx, fy, w in sorted(parts, key=lambda p: p[2]):
        put(fig, shade, (n, cx - x0, fy - y0, w), S)
    full = Image.new('RGBA', size, (46, 48, 46, 0))
    full.putalpha(shade)
    full.alpha_composite(fig)
    return full, fig, (x0, y0)


def sky(a):
    """往上接 SKY 行天空：颜色取最上面几行（横向抹平），纸纹从左上角借"""
    top = ndimage.gaussian_filter1d(a[:12].mean(axis=0), 40, axis=0)[None]
    strip = a[:80, 60:460]  # 左上角一块干净的天，左右、上下对翻铺满
    strip = np.concatenate([strip, strip[::-1]])[:SKY]
    strip = np.tile(np.concatenate([strip, strip[:, ::-1]], axis=1), (1, 3, 1))[:, :W]
    tex = strip - ndimage.gaussian_filter(strip, (14, 14, 0))
    k = np.linspace(0, 1, SKY)[:, None, None]  # 越往下越接原图第一行
    return np.clip(top * (1 - k ** 3) + a[:1] * k ** 3 + np.clip(tex, -0.03, 0.03), 0, 1)


def base():
    im = Image.open(os.path.join(OUT, 'ringb-7.png')).convert('RGB')
    a = np.asarray(im).astype(np.float32) / 255
    # 石壁的墨色提亮一些，让房子跳出来；设色稍微提一点
    lum = (a @ np.array([0.299, 0.587, 0.114]))[..., None]
    a = lum + (a - lum) * 1.1
    a = 1 - (1 - a) * 0.84
    a = np.concatenate([sky(a), a])
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1.2, 50, 0)).convert('RGBA')
    for p in FIXED:
        full, _, (x, y) = layer([p])
        im.alpha_composite(full.resize((full.width // S, full.height // S), Image.LANCZOS), (x, y))
    return im


PLACE = {k: (n, x, y + SKY, w) for k, (n, x, y, w) in PLACE.items()}
EXTRA = {k: [(n, x, y + SKY, w) for n, x, y, w in v] for k, v in EXTRA.items()}
FIXED = [(n, x, y + SKY, w) for n, x, y, w in FIXED]
BOATS = [(n, x, y + SKY, w) for n, x, y, w in BOATS]
SPOT = {k: (a, b + SKY, c, d + SKY) for k, (a, b, c, d) in SPOT.items()}
SEL = os.path.join(ASSETS, 'sel')
ORDER = sorted(PLACE, key=lambda k: PLACE[k][2])
parts_of = lambda k: [PLACE[k]] + EXTRA.get(k, [])


def outline(fig, name):
    """点选时沿房子轮廓的一圈金线"""
    a = np.asarray(fig.getchannel('A')) > 128
    a = ndimage.binary_fill_holes(ndimage.binary_closing(np.pad(a, 12), iterations=6))[12:-12, 12:-12]
    line = ndimage.binary_dilation(a, iterations=6) & ~a
    halo = Image.fromarray((ndimage.binary_dilation(a, iterations=16) & ~a).astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(7))
    al = np.maximum(np.asarray(halo, np.float32) * 0.7, line * 255.0).astype(np.uint8)
    o = Image.new('RGBA', fig.size, (232, 160, 40, 0))
    o.putalpha(Image.fromarray(al).filter(ImageFilter.GaussianBlur(0.8)))
    o.save(os.path.join(SEL, name + '.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)


def main():
    if '--check' in sys.argv:
        im = base()
        for k in ORDER:
            if k in ('tree', 'stele') and '--no-story' in sys.argv:
                continue
            full, _, at = layer(parts_of(k))
            im.alpha_composite(full.resize((full.width // S, full.height // S), Image.LANCZOS), at)
        for b in BOATS:
            put(im, None, b, 1)
        im.convert('RGB').save(sys.argv[sys.argv.index('--check') + 1], quality=92)
        return

    os.makedirs(SEL, exist_ok=True)
    for f in glob.glob(os.path.join(ASSETS, '**', '*.webp'), recursive=True):
        os.remove(f)
    pct = lambda v, d: round(v / d * 100, 2)
    base().convert('RGB').save(os.path.join(ASSETS, 'base.webp'), 'WEBP', quality=90, method=6)
    layout, ring, spots = {}, {}, {}
    for k in ORDER:
        full, fig, (x0, y0) = layer(parts_of(k))
        full.save(os.path.join(ASSETS, k + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=90)
        layout[k] = [pct(x0, W), pct(y0, H), pct(full.width / S, W)]
        # 可点范围：只算房子本身
        r = region([PLACE[k]])
        spots[k] = [pct(r[0], W), pct(r[1], H), pct(r[2], W), pct(r[3], H)]
        outline(fig, k)
        ring[k] = layout[k]
    # 没升旗时的空旗杆：和 flag 同一块画布，杆子对在同一个位置
    (_, cx, fy, w), full = PLACE['flag'], layer([PLACE['flag']])[0]
    h = w * sprite('banner71').height / sprite('banner71').width
    pw = h * sprite('pole').width / sprite('pole').height
    x0, y0 = layer([PLACE['flag']])[2]
    pole = Image.new('RGBA', full.size)
    put(pole, None, ('pole', cx - x0 + pw * 0.06, fy - y0, pw), S)
    outline(pole, 'pole')
    pole.save(os.path.join(ASSETS, 'pole.webp'), 'WEBP', quality=88, method=6)
    for k, r in SPOT.items():
        spots[k] = [pct(r[0], W), pct(r[1], H), pct(r[2], W), pct(r[3], H)]
    for n in ('boat', 'skiff'):
        sprite(n).resize((260, round(260 * sprite(n).height / sprite(n).width)), Image.LANCZOS).save(os.path.join(ASSETS, n + '.webp'), 'WEBP', quality=88, method=6)
    dump = lambda o, p: json.dump(o, open(os.path.join(ASSETS, p), 'w'), indent=1)
    dump({k: layout[k] for k in sorted(layout)}, 'layers.json')
    dump(ORDER, 'order.json')
    dump(spots, 'spots.json')
    dump({k: ring[k] for k in sorted(ring)}, os.path.join('sel', 'layers.json'))
    for n, cx, fy, w in BOATS:
        h = w * sprite(n).height / sprite(n).width
        print(f"  ['{n}', {pct(cx - w / 2, W)}, {pct(fy - h, H)}, {pct(w, W)}],")
    print('wrote', len(layout), 'layers,', len(spots), 'spots')


if __name__ == '__main__':
    main()
