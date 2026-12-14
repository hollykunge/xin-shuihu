"""qwen_gen.py 的条目：key -> {prompt, refs, size[, negative, seed]}。key 与 src/assets/<key>.webp 同名。"""
import os
import re

import spec

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), 'src', 'assets')


def asset(name):
    return os.path.join(ASSETS, name + '.webp')


# 画风：照这一版（第四版）好汉头像、军械、建筑卡的木刻浮世绘
STYLE = ('画风与参考的好汉头像完全一致：木刻浮世绘风格的游戏美术，粗而有起伏的墨色轮廓线，大面积平涂色块，'
         '版画式的衣纹皴线和细密排线阴影，配色以藏青、赭石、朱红、墨绿、米黄为主，颜色沉稳、不艳、不发灰。北宋《水浒传》人物。')
TRANSP = ('透明背景（PNG 透明通道），人物以外全部透明：不要地面、不要投影、不要背景景物、不要边框、不要纸色底。'
          '不要任何文字、印章、签名、落款。')
NEG = '文字, 印章, 签名, 水印, 边框, 背景, 地面, 投影, 写实照片, 3D 渲染, 动漫大眼, 日本武士, 和服'

ITEMS = {}

# ---- 好汉战斗全身像 fb-<id>：以他自己的 hr- 半身像为参考 ----
_src = open(os.path.join(os.path.dirname(HERE), 'src', 'core', 'data.ts'), encoding='utf8').read()
NAMES = {m[0]: (m[1], m[2]) for m in re.findall(r"H\('(\w+)', '([^']+)', '([^']+)'", _src)}
_CLS = {'sword': '无名好汉（剑客）', 'body': '无名好汉（力士）', 'talisman': '无名好汉（军师）', 'pill': '无名好汉（神医）'}


def _fullbody(who, look):
    return ('<image1> 是这位人物的半身像。照 <image1> 里他的脸、发型、胡须、头巾冠帽、衣着的款式和配色、兵器，画出他从头到脚的完整全身像：'
            f'{who}，{look}。'
            '身体朝向画面右侧（四分之三侧身向右），摆出手持兵器、准备迎战的姿势，两脚分开站稳，整个人完整入画，头顶和脚底都不要被裁掉。'
            '人物居中，撑满画面高度的九成。' + STYLE + TRANSP)


for _id, _look in spec._HERO.items():
    _look = _look.replace('紫棠色', '深赭红色（不是紫色）')  # 「紫棠色」会被画成紫脸
    name, nick = NAMES.get(_id, (_id, ''))
    ITEMS[f'fb-{_id}'] = {'prompt': _fullbody(f'梁山好汉{name}（{nick}）', _look), 'refs': [asset(f'hr-{_id}')], 'size': (1024, 1536)}
for _c, _who in _CLS.items():
    _look = spec.ITEMS[f'cls-{_c}'][1].split('：', 1)[1]
    ITEMS[f'fb-cls-{_c}'] = {'prompt': _fullbody(_who, _look), 'refs': [asset(f'cls-{_c}')], 'size': (1024, 1536)}

# ---- 敌人 sg-<id>：照 spec.py 里的人物设定重画成现在的画风（附旧图当参考会被照描，画风改不过来，所以不附），一律朝左 ----
for _k in ['rat', 'wolf', 'puppet', 'ghost', 'cultist', 'guardian', 'envoy', 'husk', 'warden', 'acolyte', 'keeper']:
    desc = spec.ITEMS[f'sg-{_k}'][1]
    ITEMS[f'sg-{_k}'] = {
        'prompt': ('画一个敌人角色从头到脚的完整全身像，画风完全照 <image1>（好汉头像）：木刻浮世绘，粗而有起伏的墨线、大面积平涂、版画排线阴影、颜色沉稳。'
                   f'人物设定：{desc}'
                   '手里的兵器和身边的道具一定要和人物设定写的一致，不要换成长枪。'
                   '身体朝向画面左侧（四分之三侧身向左），摆出迎战的姿势，两脚站稳，整个人完整入画，头顶和脚底都不要被裁掉。'
                   '人物居中，撑满画面高度的九成。' + STYLE + TRANSP),
        'refs': [asset('hr-linchong')], 'size': (1024, 1536)}

# ---- 战斗背景 bg-<地图>：照出征图 route- 的地点，横版 16:9 ----
_BG = {
    'backhill': '桃花山的山道：近处是一片平坦的黄土空地（人物站在上面打斗），远处层层青山、满山粉白桃花，山头一座简陋的木栅山寨',
    'valley': '高唐州城下：近处是城外一片平坦的黄土空地（人物站在上面打斗），中景是护城河和吊桥，远处高大的城墙和城门楼，天空乌云翻滚、隐隐有闪电',
    'altar': '祝家庄外：近处是庄前一片平坦的黄土空地（人物站在上面打斗），中景一排白杨和盘陀路，远处祝家庄高大的庄墙、庄门和望楼，夕阳西下',
}
for _k, _d in _BG.items():
    ITEMS[f'bg-{_k}'] = {
        'prompt': (f'横版战斗场景背景：{_d}。地点和景物照 <image1>（出征地图）里画的这个地方，画风照 <image1> 和 <image2>：木刻浮世绘，'
                   '粗墨线、大面积平涂、版画皴线和纸纹，夜色将临的藍墨与暮金色调。画面下方三分之一是平坦开阔的空地，不要有人物。'
                   '建筑一律北宋样式。不要任何文字、印章、签名，旗子和匾额留空白。'),
        'refs': [asset(f'route-{_k}'), asset('hr-linchong')], 'size': (1536, 864), 'negative': '文字, 印章, 人物, 照片, 3D 渲染'}

# ---- 寨主像：主城左上角头像圈（圆形裁切），玩家自己 ----
ITEMS['ui3-chief'] = {
    'prompt': ('梁山泊寨主的胸部以上半身像，正面略侧，眼神沉稳有威严：四十来岁，面色微黑，浓眉细目，三绺短须，'
               '头戴黑色软翅幞头，身穿深藏青色圆领袍、外罩一件朱红披风，领口露出金色缘边。头部在画面正中偏上，脸和肩膀撑满画面的七成，'
               '背景是 <image1> 那样的米黄和纸底色和淡淡的卷云纹，铺满整个方形画面的四个角；不要画圆框、不要画边框（游戏里会自己裁成圆形）。' + STYLE.replace('参考的好汉头像', '<image1>（好汉头像）') +
               '不要任何文字、印章、签名。'),
    'refs': [asset('hr-linchong')],
    'size': (1024, 1024), 'negative': '文字, 印章, 签名, 照片, 3D 渲染'}
