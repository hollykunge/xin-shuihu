"""从梁山总图取出各处建筑，坐标为 master.png 原图像素。"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'src/assets/liangshan'
OLD = DEST.parent / 'camp5'
master = Image.open(HERE / 'master.png').convert('RGBA')
W, H = master.size
base = Image.open(HERE / 'terrain.png').convert('RGBA').resize(master.size, Image.Resampling.LANCZOS)
# 每个轮廓独立落在同一张底图上。按地块切，保留院墙、码头、栈桥的尺度。
shapes = {
    'hall': '775,197 791,181 816,162 910,161 928,185 954,199 944,233 781,234',
    'flag': '853,123 867,126 868,138 908,144 898,166 855,161',
    'council': '734,203 757,183 786,187 789,198 777,218 731,219',
    'ledger': '941,184 966,188 981,204 978,220 949,220 952,199',
    'scribe': '655,225 673,217 731,217 731,247 659,249',
    'court': '616,263 641,220 662,221 653,255 643,281 615,283',
    'seal': '728,255 750,224 778,230 765,262 746,280 726,274',
    'clinic': '980,219 1058,216 1067,249 985,249',
    'kitchen': '1054,220 1084,218 1113,265 1103,285 1088,274 1074,250',
    'granary': '1013,256 1065,250 1097,258 1098,287 1016,288',
    'feast': '947,231 971,223 1007,276 1001,297 960,300',
    'pass1': '729,622 758,599 780,575 794,580 798,590 858,587 874,575 884,580 891,606 916,608 926,647 736,654',
    'pass2': '748,465 784,465 797,439 817,433 820,448 867,447 883,437 895,447 897,464 927,464 919,506 748,512',
    'pass3': '789,323 810,311 833,314 837,301 900,301 905,316 926,312 945,340 940,362 793,363',
    'stockade4': '754,64 777,53 861,49 886,38 897,53 907,89 773,103',
    'stockade2': '364,222 394,213 442,197 479,198 488,180 508,191 517,233 453,258 384,261',
    'stockade1': '1195,210 1287,204 1294,181 1315,191 1322,209 1343,223 1320,259 1200,258',
    'stockade3': '1488,395 1550,377 1577,337 1610,336 1607,383 1634,395 1612,416 1496,431',
    'naval1': '1442,613 1545,598 1577,580 1622,589 1614,610 1665,624 1669,680 1440,681',
    'naval2': '3,611 41,589 51,568 90,576 91,593 129,584 195,615 194,666 4,665',
    'naval3': '1424,179 1499,160 1513,135 1549,136 1549,156 1612,164 1650,185 1641,209 1421,208',
    'naval4': '70,165 148,146 152,124 193,123 193,155 250,155 276,177 273,202 74,200',
    'innN': '92,42 110,28 154,27 174,47 173,64 99,65',
    'innW': '64,92 99,76 142,76 150,107 65,114',
    'innE': '1596,88 1622,74 1669,78 1680,92 1680,112 1594,117',
    'array': '32,812 75,772 163,766 186,789 222,799 224,853 32,859',
    'stable': '1163,393 1187,381 1282,380 1293,392 1310,420 1301,465 1156,464',
    'field1': '1125,549 1190,510 1337,483 1415,488 1383,560 1262,583 1125,578',
    'relay': '1283,397 1307,380 1344,392 1348,413 1333,430 1298,423',
    'hut2': '1331,431 1356,411 1397,425 1392,454 1343,458',
    'hut1': '395,542 430,530 465,541 461,563 417,569',
    'hut3': '462,552 480,545 516,546 513,577 467,581',
    'hut4': '514,559 540,549 569,554 565,583 514,587',
    'hut5': '592,615 610,601 657,604 652,628 601,636',
    'hut6': '1091,508 1114,492 1144,498 1142,521 1092,525',
    'shipyard': '335,584 366,570 429,566 468,578 471,600 549,582 586,593 581,631 486,647 357,636',
    'forge': '289,400 330,385 372,389 370,410 351,423 302,433',
    'works': '326,429 372,411 413,418 447,450 430,471 346,469',
    'lumber': '417,477 469,462 493,476 491,497 433,494',
    'brewery': '480,451 526,439 569,444 574,467 490,485',
    'butcher': '461,418 498,403 539,408 539,431 465,443',
    'tailor': '539,378 570,364 602,372 595,393 548,401',
    'guardpost': '605,421 624,415 659,418 654,445 619,448',
    'scouts': '419,327 441,316 483,309 487,332 421,346',
    'tree': '667,306 680,280 699,274 723,287 747,319 727,328 691,325',
}
# 总图未单画的经营和剧情设施，以已有独立素材补在对应地块。
supplements = {
    'gate': (865, 297, 46), 'pass4': (1421, 416, 39),
    'pass5': (284, 420, 39), 'pass6': (834, 115, 35),
    'banner': (798, 264, 20), 'stele': (906, 688, 16),
    'mine': (278, 501, 45),
}
layers, layout, spots = {}, {}, {}

def cut(points):
    polygon = [tuple(map(int, p.split(','))) for p in points.split()]
    mask = Image.new('L', master.size)
    ImageDraw.Draw(mask).polygon(polygon, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.4))
    box = mask.getbbox()
    im = master.crop(box)
    im.putalpha(mask.crop(box))
    return im, box[:2]

def rect(x,y,w,h):
    return [round(100*n/d, 4) for n,d in [(x,W),(y,H),(x+w,W),(y+h,H)]]

def add(name, im, xy):
    x,y = xy
    w,h = im.size
    layout[name] = [round(100*x/W,4), round(100*y/H,4), round(100*w/W,4)]
    spots[name] = rect(x,y,w,h)
    layers[name] = (im,xy)

for name, points in shapes.items():
    add(name, *cut(points))
for name,(cx,foot,w) in supplements.items():
    src = Image.open(OLD / (name+'.webp')).convert('RGBA')
    if name == 'gate':
        # 旧山门图层还包含远处的栈桥。
        src = src.crop((0,0,src.width,src.height//2))
    src = src.crop(src.getchannel('A').getbbox())
    h = round(w * src.height/src.width)
    add(name,src.resize((w,h),Image.Resampling.LANCZOS),(cx-w//2,foot-h))

pavilion, _ = cut('952,446 968,433 981,414 995,423 1014,440 1013,473 955,474')
base.alpha_composite(pavilion,(739,610))
spots['pavilion'] = rect(739,610,*pavilion.size)
spots['beach'] = rect(800,662,91,46)
# 岛与南岸之间留出渡船水道。
water = base.crop((710,710,790,754)).resize((108,55))
water.putalpha(Image.new('L',(108,55),255))
soft = Image.new('L',water.size)
ImageDraw.Draw(soft).rectangle((5,5,102,49),fill=255)
water.putalpha(soft.filter(ImageFilter.GaussianBlur(3)))
base.alpha_composite(water,(800,710))
base.convert('RGB').save(DEST/'base.webp',quality=94)
order = sorted(layers,key=lambda k:spots[k][3])
preview = base.copy()
for name in order:
    im,xy = layers[name]
    preview.alpha_composite(im,xy)
    im.save(DEST/(name+'.webp'),lossless=True)
    alpha = im.getchannel('A').point(lambda a: 255 if a>96 else 0)
    outline = Image.new('RGBA',im.size,(247,181,73,0))
    outline.putalpha(ImageChops.subtract(alpha,alpha.filter(ImageFilter.MinFilter(5))))
    outline.save(DEST/'sel'/(name+'.webp'),lossless=True)
# 未升旗时沿用总图上的旗杆。
flag,_ = layers['flag']
pole = flag.copy()
mask = Image.new('L',flag.size)
x,y = layers['flag'][1]
ImageDraw.Draw(mask).polygon([(856-x,126-y),(861-x,126-y),(861-x,163-y),(856-x,164-y)],fill=255)
pole.putalpha(ImageChops.multiply(flag.getchannel('A'),mask))
pole.save(DEST/'pole.webp',lossless=True)
ring = Image.new('RGBA',pole.size,(247,181,73,0))
ring.putalpha(pole.getchannel('A'))
ring.save(DEST/'sel/pole.webp',lossless=True)
preview.convert('RGB').save(HERE/'playable.webp',quality=95)
for filename,data in [('order',order),('spots',spots),('layers',layout)]:
    (DEST/(filename+'.json')).write_text(json.dumps(data,indent=1)+'\n')
