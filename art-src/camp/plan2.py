"""Second batch of camp buildings (六关、旱寨、水寨、四店、监造各处), painted onto full.png in two passes.
Pixel boxes on the 1536x1024 canvas: where each one is asked to go (the guide image shown to the painter).
`python plan2.py` writes guide-a.png / guide-b.png. After painting, measure the real footprints into PLAN2 below
(percent, like plan.py) and run cut2.py."""
import os

from PIL import Image, ImageDraw, ImageFont

W, H = 1536, 1024
# pass A：关隘、旱寨、水寨
ASK_A = {
    'pass1': (780, 745, 860, 815), 'pass2': (800, 385, 890, 450), 'pass3': (775, 298, 865, 360),
    'pass4': (1390, 440, 1500, 525), 'pass5': (95, 395, 200, 480), 'pass6': (370, 110, 480, 200),
    'stockade1': (320, 630, 490, 730), 'stockade2': (1180, 570, 1350, 665), 'stockade3': (255, 215, 420, 320),
    'stockade4': (1255, 375, 1385, 465),
    'naval2': (5, 585, 170, 690), 'naval3': (660, 900, 880, 1010), 'naval4': (1330, 300, 1520, 390),
}
# pass B：四店里新开的三家、监造各处
ASK_B = {
    'innE': (1380, 222, 1500, 290), 'innW': (5, 290, 120, 350), 'innN': (150, 190, 280, 250),
    'scouts': (560, 15, 650, 105), 'banner': (640, 232, 705, 300), 'guardpost': (600, 150, 698, 232),
    'clinic': (485, 262, 578, 338), 'firearm': (1120, 490, 1240, 570), 'stable': (1250, 480, 1375, 560),
    'shipyard': (1330, 668, 1500, 740), 'masonry': (250, 530, 400, 625), 'granary': (500, 690, 600, 775),
    'brewery': (455, 790, 560, 880), 'relay': (620, 770, 740, 850), 'tailor': (1065, 655, 1180, 745),
    'works': (520, 505, 640, 585),
}

FORT = (1185, 735, 1521, 935)  # 原有的大水寨：第一座水寨是在它上面加望楼、旗和战船
PASS_A = set(ASK_A) | {'naval1'}
# 画出来的位置和红框一致（改图只动了红框里的像素），所以切图范围直接用红框，换成百分比
PLAN2 = {k: [(r[0] / W * 100, r[1] / H * 100, r[2] / W * 100, r[3] / H * 100)] for k, r in {**ASK_A, 'naval1': FORT, **ASK_B}.items()}
# 叠放顺序（从远到近），接在 plan.LAYER_ORDER 后面
LAYER_ORDER2 = sorted(PLAN2, key=lambda k: PLAN2[k][0][3])

def guide(src, ask, out):
    im = Image.open(src).convert('RGB').resize((W, H))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype('arialbd.ttf', 26)
    for i, (k, r) in enumerate(ask.items(), 1):
        d.rectangle(r, outline=(255, 0, 0), width=3)
        d.text((r[0] + 5, r[1] + 2), str(i), fill=(255, 255, 0), font=f, stroke_width=2, stroke_fill=(0, 0, 0))
    im.save(out)


if __name__ == '__main__':
    import sys
    here = os.path.dirname(os.path.abspath(__file__))
    which = sys.argv[1] if len(sys.argv) > 1 else 'a'
    if which == 'a':
        guide(os.path.join(here, 'full.png'), ASK_A, os.path.join(here, 'guide-a.png'))
    elif which == 'b':
        guide(os.path.join(here, 'add-a.png'), ASK_B, os.path.join(here, 'guide-b.png'))
    else:  # 其余七套：一遍加完全部，红框画在那一套的旧建成图上
        for v in sys.argv[1:]:
            guide(os.path.join(here, f'full-{v}.png'), {**ASK_A, 'naval1': FORT, **ASK_B}, os.path.join(here, f'guide-{v}.png'))
