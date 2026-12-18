"""把 qwen_gen.py 出的 out/qwen/<key>.png 导出成游戏用的 webp，写进 src/assets/<key>.webp。

- fb-*（好汉全身像，朝右）、sg-*（敌人，朝左）：裁掉透明空白，缩到高 640（战斗里最高也就一两百像素，够 3 倍屏用）；画反了朝向的列在 FLIP 里，导出时左右翻过来，
  游戏里不用再翻（art.tsx 的 SPRITES 不再有 flip）；
- bg-*：战斗背景，裁成 16:9、1536×864，不透明；
- ui3-chief：寨主像，方图 512×512，不透明；
- hr-*、cls-*：好汉卡，铺米白纸色、600×800，不透明；按 key 固定翻转约一半（card_flip），朝向不全一样；
  GIVEN 里的是用户直接给的成图（如鲁智深），不用 Qwen 出的。
用法: python apply_qwen.py [key 或前缀* ...]   不写就导出 out/qwen 里的全部。
检查: python apply_qwen.py --sheet <拼图.png> [key ...]  把导出结果按游戏朝向排成一张图（深底），方便挑出要翻转、要重画的。
"""
import fnmatch
import os
import sys
import zlib

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'out', 'qwen')
ASSETS = os.path.join(os.path.dirname(HERE), 'src', 'assets')

# 出图后人物脸朝向画反了的（好汉该朝右、敌人该朝左），导出时翻过来
FLIP = {
    'fb-linchong',
    'fb-luzhishen',  # 照用户给的图画的，看向左边
    'sg-ghost',  # 朝右拉弓
}

# 用户直接给的成图：不走 Qwen，导出时用这里的文件；(上, 下) 是竖向保留的范围（原图像素），再左右补纸边成 3:4
GIVEN = {
    'hr-luzhishen': ('refs/look-luzhishen.png', (40, 1530)),
    'hr-husanniang': ('refs/look-husanniang.png', (0, 1448)),  # 自带题字；不分层，没有 hrf-/hrb-
    'hr-sunerniang': ('refs/look-sunerniang.png', (0, 1448)),  # 同上
}
# 好汉卡朝向：Qwen 出的人几乎都朝同一边，导出时按 key 固定地翻转约一半，一排里有朝左也有朝右。
# 用户给定形象的不翻；想单独指定的写进 CARD_FACE（True = 翻转）
CARD_FACE = {'hr-luzhishen': False, 'hr-husanniang': False, 'hr-sunerniang': False, 'hr-wuyong': False}


def card_flip(key):
    return CARD_FACE.get(key, zlib.crc32(key.encode()) % 2 == 1)


def pad_to_card(im):
    """比 3:4 窄的图左右补边：把两侧边缘镜像过去再模糊，接缝看不出来"""
    w, h = im.size
    nw = h * 3 // 4
    if nw <= w:
        return im
    m = (nw - w + 1) // 2
    out = Image.new('RGB', (w + 2 * m, h))
    out.paste(im, (m, 0))
    left = im.crop((0, 0, m, h)).transpose(Image.FLIP_LEFT_RIGHT).filter(ImageFilter.GaussianBlur(6))
    right = im.crop((w - m, 0, w, h)).transpose(Image.FLIP_LEFT_RIGHT).filter(ImageFilter.GaussianBlur(6))
    out.paste(left, (0, 0))
    out.paste(right, (m + w, 0))
    return out.crop((0, 0, nw, h))


def trim(im):
    a = im.getchannel('A').point(lambda v: 255 if v > 16 else 0)
    return im.crop(a.getbbox())


def export(key):
    if key in GIVEN:
        path, (top, bottom) = GIVEN[key]
        im = Image.open(os.path.join(HERE, path)).convert('RGB')
        im = pad_to_card(im.crop((0, top, im.width, bottom)))
    else:
        im = Image.open(os.path.join(SRC, key + '.png'))
    if key.startswith(('fb-', 'sg-')):
        im = trim(im.convert('RGBA'))
        if key in FLIP:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if im.height > 640:
            im = im.resize((round(im.width * 640 / im.height), 640), Image.LANCZOS)
    elif key.startswith('bg-'):
        im = im.convert('RGB')
        w, h = im.size
        ch = round(w * 9 / 16)
        if ch <= h:
            im = im.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
        im = im.resize((1536, 864), Image.LANCZOS)
    elif key.startswith('nav-'):
        # 按钮图标：去掉透明边，补成正方形，160×160
        im = trim(im.convert('RGBA'))
        side = max(im.size)
        sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        im = sq.resize((160, 160), Image.LANCZOS)
    elif key.startswith('jb-'):
        # 流民工种的小头像：出图是全身，从头往下裁一个方块（大约到腰），160×160 透明底
        im = trim(im.convert('RGBA'))
        side = max(im.width, round(im.height * 0.56))
        x0 = (im.width - side) // 2
        sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        sq.paste(im.crop((max(0, x0), 0, max(0, x0) + min(side, im.width), side)), (max(0, -x0), 0))
        im = sq.resize((160, 160), Image.LANCZOS)
    elif key in ('ui4-plus', 'ui4-minus'):
        # 毛笔加减号：都用 ui4-minus 出的那一笔横画（白底黑字，按墨色深浅换成透明度）。
        # 减号就是这一横；加号是这一横再叠一笔转 90° 的同一横，在正中交叉、横竖等长——不会像汉字「十」「一」。
        g = Image.open(os.path.join(SRC, 'ui4-minus.png')).convert('L')
        stroke = Image.new('RGBA', g.size, (24, 18, 12, 0))
        stroke.putalpha(g.point(lambda v: max(0, min(255, round((235 - v) * 255 / 200)))))
        stroke = trim(stroke)
        # 和左右镜像叠在一起：两头一样厚，没有起笔顿挫、收笔出锋（那样就成了书法「一」）；再压成粗短的一横（长 ≈ 粗的 3.2 倍）
        from PIL import ImageChops
        stroke = ImageChops.lighter(stroke, stroke.transpose(Image.FLIP_LEFT_RIGHT))
        stroke = stroke.resize((round(stroke.height * 3.2), stroke.height), Image.LANCZOS)
        side = round(stroke.width * 1.3)
        # 加粗：先缩到 200 宽（大图上扩墨太慢），墨迹往外扩，粗细约为长度的四分之一，边缘还是毛笔的毛糙
        from PIL import ImageFilter
        stroke = stroke.resize((200, max(1, round(stroke.height * 200 / stroke.width))), Image.LANCZOS)
        k = max(3, (stroke.width // 9) | 1)
        pad = k
        big = Image.new('RGBA', (stroke.width + 2 * pad, stroke.height + 2 * pad), (24, 18, 12, 0))
        big.paste(stroke, (pad, pad))
        a = big.getchannel('A').filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(1.2))
        stroke = Image.new('RGBA', big.size, (24, 18, 12, 0))
        stroke.putalpha(a)
        stroke = trim(stroke)
        side = round(stroke.width * 1.3)
        im = Image.new('RGBA', (side, side), (24, 18, 12, 0))
        im.alpha_composite(stroke, ((side - stroke.width) // 2, (side - stroke.height) // 2))
        if key == 'ui4-plus':
            v = stroke.rotate(90, expand=True)
            im.alpha_composite(v, ((side - v.width) // 2, (side - v.height) // 2))
        im = im.resize((128, 128), Image.LANCZOS)
    elif key == 'ui4-card':
        # 宣纸卡片：外圈的纯白从四边泛洪抠成透明，再裁到纸面，宽 1024
        from PIL import ImageDraw
        im = im.convert('RGBA')
        mask = im.convert('RGB').copy()
        for xy in [(0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1)]:
            ImageDraw.floodfill(mask, xy, (255, 0, 255), thresh=18)
        px, mp = im.load(), mask.load()
        for y in range(im.height):
            for x in range(im.width):
                if mp[x, y] == (255, 0, 255):
                    px[x, y] = (0, 0, 0, 0)
        im = im.crop(im.getchannel('A').getbbox())
        im = im.resize((1024, round(im.height * 1024 / im.width)), Image.LANCZOS)
    elif key.startswith('ui4-'):
        # 按钮、榜文底图：裁到实心的部分（去掉外圈半透明的晕边），宽 1024
        im = im.convert('RGBA')
        im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 230 else 0).getbbox())
        im = im.resize((1024, round(im.height * 1024 / im.width)), Image.LANCZOS)
    elif key == 'ui3-chief':
        im = im.convert('RGB').resize((512, 512), Image.LANCZOS)
    elif key.startswith(('hr-', 'cls-')):
        # 好汉卡：铺在米白纸色上（出图的透明度只差一点点，不留透明），3:4、600×800，和第四版头像同规格
        flat = Image.new('RGBA', im.size, (253, 249, 241, 255))
        flat.alpha_composite(im.convert('RGBA'))
        im = flat.convert('RGB')
        w, h = im.size
        if w * 4 > h * 3:
            nw = h * 3 // 4
            im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        im = im.resize((600, 800), Image.LANCZOS)
        if card_flip(key):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
    else:
        raise SystemExit(f'不认识的 key: {key}')
    dst = os.path.join(ASSETS, key + '.webp')
    im.save(dst, 'WEBP', quality=82, method=6, alpha_quality=85)
    print(f'{key:22s} {im.width}x{im.height} {os.path.getsize(dst) // 1024}KB')


def sheet(out, keys):
    cw, chh, cols = 200, 300, 10
    rows = (len(keys) + cols - 1) // cols
    W = Image.new('RGB', (cw * cols, (chh + 20) * rows), (28, 36, 54))
    d = ImageDraw.Draw(W)
    for i, k in enumerate(keys):
        im = Image.open(os.path.join(ASSETS, k + '.webp')).convert('RGBA')
        im.thumbnail((cw - 10, chh - 10))
        x, y = (i % cols) * cw, (i // cols) * (chh + 20)
        W.paste(im, (x + (cw - im.width) // 2, y + chh - im.height), im)
        d.text((x + 4, y + chh + 2), k, fill=(230, 220, 190))
    W.save(out)


def main():
    args = sys.argv[1:]
    out = None
    if args[:1] == ['--sheet']:
        out, args = args[1], args[2:]
    keys = sorted(set(f[:-4] for f in os.listdir(SRC) if f.endswith('.png')) | set(GIVEN))
    if args:
        keys = [k for k in keys if any(fnmatch.fnmatch(k, p) for p in args)]
    if out:
        sheet(out, keys)
        return
    for k in keys:
        export(k)


if __name__ == '__main__':
    main()
