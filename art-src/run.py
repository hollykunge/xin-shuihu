"""Batch-generate game art through `codex exec` (image generation tool).

Usage: python run.py [key ...]      (no keys = every key in spec.ITEMS without an output yet)
Writes out/<key>.png; logs to logs/<key>.txt. Runs PAR images at a time.
"""
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from spec import V5_STYLE, V3_STYLE, UKIYOE_STYLE, CAMP_SEASON_STYLE, CAMP_STYLE, CARD_STYLE, HERO_STYLE, ITEMS, KIND_RULES, STYLE

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), 'src', 'assets')
CODEX = os.environ.get('CODEX', 'codex')  # path to the Codex CLI
OUT, REFS, LOGS = (os.path.join(HERE, d) for d in ('out', 'refs', 'logs'))
BATCH, PAR = 1, int(os.environ.get('PAR', 2))
for d in (OUT, REFS, LOGS):
    os.makedirs(d, exist_ok=True)


# 每种图附哪些参考图、怎么说明它们。好汉立绘与卡片背景不附参考图。
CAMP = os.path.join(HERE, 'camp')
UKIYOE_REF = os.path.join(HERE, 'ukiyoe', 'ref-style.png')  # 浮世绘定稿画风参考


def style_ref(name):
    """把 src/assets 里的一张图转成 png 放进 refs/，用作画风参考"""
    p = os.path.join(REFS, name + '.png')
    if not os.path.exists(p):
        im = Image.open(os.path.join(ASSETS, name + '.webp'))
        im.thumbnail((1024, 1024))
        im.save(p)
    return p


def refs_for(kind, key=''):
    if kind in ('camp_season', 'camp_season_empty'):
        # camp_<季节>__full 改 full.png；camp_<季节>_night__full 改那一季白天的建成图；
        # __empty 改的是同名的建成图（camp/full-<季节>[-night].png）
        name, part = key[len('camp_'):].split('__')
        season, night = name.replace('_night', ''), name.endswith('_night')
        day = 'full.png' if season == 'summer' else f'full-{season}.png'
        if part == 'empty':
            src = f'full-{season}-night.png' if night else day
        else:
            src = day if night else 'full.png'
        return [os.path.join(CAMP, src)], '附图就是要修改的那张全景图。'
    if kind == 'camp_add':
        if key.startswith('camp__add'):  # 夏天分两遍：第一遍改 full.png，第二遍改第一遍的成品 add-a.png；红框示意图由 camp/plan2.py 画
            w = key[-1]
            return ([os.path.join(CAMP, 'full.png' if w == 'a' else 'add-a.png'), os.path.join(CAMP, f'guide-{w}.png'), os.path.join(CAMP, 'ref-buildings.png')],
                    '第一张附图就是要修改的那张全景图，第二张附图是标了位置的示意图，第三张附图是建筑样式参考。')
        v = key[len('camp_'):-len('__add')].replace('_', '-')  # 其余七套：改那一套的旧建成图，照夏天的成品画
        return ([os.path.join(CAMP, f'full-{v}.png'), os.path.join(CAMP, f'guide-{v}.png'), os.path.join(CAMP, 'add.png')],
                '第一张附图就是要修改的那张全景图，第二张附图是标了位置的示意图，第三张附图是画好了新建筑的夏天版本。')
    if kind == 'camp_concept':
        return [os.path.join(CAMP, 'add.png')], '附图是游戏现在的山寨全景，只用来了解山寨里有哪些东西和大致布局，画风不要照它，要比它逼真得多。'
    if kind == 'camp_concept_b':
        return [os.path.join(OUT, 'camp_concept_b.png')], '附图是已经选定的画风样张。'
    if kind == 'camp3_sites':  # 地基分三遍：a 改 bare.png，b 改 a 的成品，c 改 b 的成品；小样那一遍没有后缀
        w = key.rsplit('_', 1)[1] if key[-2] == '_' else ''
        C3 = os.path.join(HERE, 'camp3')
        src = {'': 'bare.png', 'a': 'bare.png', 'b': 'sites-a.png', 'c': 'sites-b.png', 'd': 'sites-c.png'}[w]
        return ([os.path.join(C3, src), os.path.join(C3, f'guide-sites-{w}.png' if w else 'guide-sites.png')],
                '第一张附图就是要修改的那张全景图，第二张附图是标了位置和编号的示意图。')
    if kind == 'camp3_real':  # camp3__real_<n> 改 camp3/sheets/sheet-<n>.png；小样那张（camp3__sheet_real）改 camp3/sheet.png
        n = key.rsplit('_', 1)[1]
        src = os.path.join(HERE, 'camp3', 'sheets', f'sheet-{n}.png') if n.isdigit() else os.path.join(HERE, 'camp3', 'sheet.png')
        return ([src, os.path.join(HERE, 'camp2', 'full.png')],
                '第一张附图就是要重新渲染的那张图，第二张附图只用来参考建筑的质感和光色。')
    if kind == 'camp3_edit':
        return [os.path.join(HERE, 'camp2', 'empty.png')], '附图就是要修改的那张全景图。'
    if kind == 'camp2_empty':
        return [os.path.join(HERE, 'camp2', 'concept.png')], '附图就是要修改的那张全景图。'
    if kind == 'camp2_add':  # 新全景分三遍加建筑：a 改空岛，b 改 a 的成品，c 改 b 的成品
        w = key[-1]
        C2 = os.path.join(HERE, 'camp2')
        src = {'a': 'empty.png', 'b': 'add-a.png', 'c': 'add-b.png'}[w]
        return ([os.path.join(C2, src), os.path.join(C2, f'guide-{w}.png'), os.path.join(C2, 'concept.png')],
                '第一张附图就是要修改的那张全景图，第二张附图是标了位置的示意图，第三张附图是画风和建筑样式样张。')
    if kind in ('camp2_season', 'camp2_season_empty'):
        # camp2_<季节>__full 改夏天建成图；camp2_<季节>_night__full 改那一季白天的建成图；__empty 改同名的建成图
        name, part = key[len('camp2_'):].split('__')
        season, night = name.replace('_night', ''), name.endswith('_night')
        day = 'full.png' if season == 'summer' else f'full-{season}.png'
        src = (f'full-{season}-night.png' if night else day) if part == 'empty' else (day if night else 'full.png')
        return [os.path.join(HERE, 'camp2', src)], '附图就是要修改的那张全景图。'
    if kind == 'camp2_real':
        return [os.path.join(HERE, 'camp2', 'full.png')], '附图就是要重新渲染的那张全景图。'
    if kind == 'camp_full':
        return ([os.path.join(CAMP, 'empty.png'), os.path.join(CAMP, 'ref-buildings.png')],
                '第一张附图就是要修改的那张图（空山），第二张附图是建筑样式参考。')
    if kind in ('sprite_r', 'sprite_l'):
        return ([style_ref('hr-linchong'), style_ref('hr-wuyong')],
                '两张附图是游戏里已有的好汉立绘，只参考它们的画风、笔触、配色和人物画法，不要照抄人物和服饰。')
    if kind == 'ui_bg':  # 全局背景：照山寨全景（大聚义）的画风
        return ([os.path.join(HERE, 'liangshan', '大聚义', '母版.png')],
                '附图是游戏里的山寨全景，只参考它的画风：宋代青绿山水的笔墨、绢本质感和设色，不要照抄构图、不要画里的房子和人。')
    if kind in ('ui_tex', 'ui_bar', 'ui_wide', 'ui_tall', 'icon'):  # 界面美术：参考游戏里已有的装备图和建筑图
        return ([style_ref('it-ironSword'), style_ref('bd-forge')],
                '两张附图是游戏里已有的装备图和建筑图，只参考它们的画风、质感、配色和描边，不要照抄内容。')
    if kind == 'uk_sprite':
        return [], ''
    if kind == 'uk_full':
        return [os.path.join(HERE, 'ukiyoe', 'layout.png')], ''
    if kind == 'uk_empty':
        return [os.path.join(HERE, 'ukiyoe', 'full.png')], ''
    if kind == 'ukiyoe_camp':
        return [os.path.join(HERE, 'camp2', 'full.png')], '附图是游戏现在用的山寨全景，只用它的构图、布局和建筑位置，画风完全换掉。'
    if kind in ('try_obj', 'try_hero'):  # 浮世绘试画：照游戏里现有的那张图重画
        return [style_ref('bd-hall' if kind == 'try_obj' else 'hr-linchong')], '附图是游戏里现在的这张图，只照它的内容，画风完全换掉。'
    if kind == 'splash':
        return [style_ref('bg-altar')], '附图是游戏里已有的一张场景图，只参考它的画风和配色，不要照抄内容。'
    return [os.path.join(CAMP, 'full.png')], '附图是游戏的山寨全景，只参考它的画风、配色和视角，不要照抄内容。'


# 浮世绘第三版：这些前缀的图一律换成 UKIYOE_STYLE，照游戏里现有那张图的内容重画（新 key 没有旧图）。
# 另附坤哥给的效果图作补充参考：建筑类附拆件表 target-parts.png，人物和场景附界面效果图 target-ui.png。设 OLDSTYLE=1 退回旧画风。
UK = os.path.join(HERE, 'ukiyoe')
UK_PREFIX = {'bd-': 'target-parts', 'lm-': 'target-parts', 'hr-': 'target-ui', 'cb-': 'target-ui', 'sg-': 'target-ui',
             'bg-': 'target-ui', 'tile-': None, 'nav-': 'target-ui'}


def ukiyoe_refs(key):
    pre = next(p for p in UK_PREFIX if key.startswith(p))
    refs, parts = [], []
    if os.path.exists(os.path.join(ASSETS, key + '.webp')):
        refs.append(style_ref(key))
        parts.append(f'第{len(refs)}张附图是游戏里现在的这张图（旧画风），照它的内容、构成、朝向和比例重画，画风完全换掉')
    extra = UK_PREFIX[pre]
    if extra:
        refs.append(os.path.join(UK, extra + '.png'))
        what = '梁山建筑拆件表，建筑的画法、视角、墨线和配色照它' if extra == 'target-parts' else '界面效果图，人物、图标和场景的画法照它（粗墨线、平涂、表情刚猛）'
        parts.append(f'第{len(refs)}张附图是{what}，但不要照抄它的内容，也绝对不要画上面的任何文字')
    return refs, '；'.join(parts) + '。'


# 第三版：只认坤哥的效果图，不再附任何旧图
U3 = os.path.join(HERE, 'ukiyoe3')
V3_REFS = {
    'v3_full': (['ref-camp.png'], '附图是坤哥定稿的界面效果图第一屏里的山寨全景，构图、画风、配色、线条都照它，但上面的文字一个都不要画。'),
    'v3_empty': ([os.path.join(OUT, 'v3-camp-full.png')], '附图就是要修改的那张全景图。'),
    'v5_empty': (['ref-tp-empty.png'], '附图是坤哥定稿的梁山泊空山图，画幅、机位、构图、山体比例和画风都照它，左边的竖题签和上面的任何文字都不要画。'),
    'v5_full': ([os.path.join(OUT, 'v5-camp-empty.png'), 'ref-tp-full.png', 'ref-build.png'], '第一张附图就是要在上面加盖建筑的空山图；第二张附图是坤哥定稿的梁山泊全景图，建筑的位置和大小比例照它；第三张附图是建筑与要素图，建筑画法照它。附图里的任何文字都不要画。'),
    'v4_bd': (['ref-build.png'], '附图是坤哥定稿的建筑与要素图，建筑的画法、视角、墨线、配色照它，但不要照抄某一座，也绝对不要画上面的任何文字。'),
    'v4_hero': (['ref-heroes.png'], '附图是坤哥定稿的好汉卡效果图，人物的画法（粗墨线、平涂、表情刚猛）、暖色背景和构图照它，但上面的名字、星星、等级等文字和图标一个都不要画，只画一个人物。'),
    'v4_item': (['ref-herodetail.png'], '附图是坤哥定稿的好汉详情效果图，物件的画法、墨线和配色照它下排的装备格，但不要照抄内容，不要画格子和文字。'),
    'v4_route': (['ref-route.png'], '附图是坤哥定稿的出征地图效果图，山水的画法、配色、夜色照它，但不要照抄构图，不要画上面的路线、图标、章节签和任何文字。'),
    'v4_ui_tile': (['ref-heroes.png'], '附图是坤哥定稿的好汉卡效果图，只照它卡片外框的画法和配色，不要画人物和文字。'),
    'v3_icon': (['ref-nav.png', 'ref-res.png'], '两张附图是坤哥定稿的界面效果图里的底部导航按钮和资源栏，图标的画法、墨线粗细、配色照它们，但不要照抄内容，也不要画上面的任何文字和圆形底盘。'),
}


def v3_refs(kind):
    refs, about = V3_REFS.get(kind, (['ref-screens23.png'] if kind.startswith('v4_') else ['ref-screen1.png'], '附图是坤哥定稿的界面效果图，界面件的画法、配色、金边和纸纹照它，但不要照抄内容，也不要画上面的任何文字。'))
    return [r if os.path.isabs(r) else os.path.join(U3, r) for r in refs], about


def run_batch(i, keys):
    key = keys[0]
    kind, desc = ITEMS[key]
    v3 = kind.startswith(('v3_', 'v4_', 'v5_'))
    uk = not v3 and key.startswith(tuple(UK_PREFIX)) and not os.environ.get('OLDSTYLE')
    refs, about = v3_refs(kind) if v3 else ukiyoe_refs(key) if uk else refs_for(kind, key)
    style = {'uk_sprite': UKIYOE_STYLE, 'uk_full': UKIYOE_STYLE, 'uk_empty': UKIYOE_STYLE, 'ukiyoe_camp': UKIYOE_STYLE, 'try_obj': UKIYOE_STYLE, 'try_hero': UKIYOE_STYLE, 'hero': HERO_STYLE, 'card_bg': CARD_STYLE, 'ui_bg': '画风：宋代绢本青绿山水（照附图），细墨线、矿物颜料的柔和设色、绢丝质感；但整幅压得很暗、很素，像夜里挂在暗处的一幅画。', 'camp_full': CAMP_STYLE, 'camp_add': CAMP_SEASON_STYLE, 'camp2_empty': CAMP_SEASON_STYLE, 'camp3_edit': CAMP_SEASON_STYLE, 'camp3_real': '画风：真实航拍照片。', 'camp3_sites': CAMP_SEASON_STYLE, 'camp2_add': CAMP_SEASON_STYLE, 'camp2_real': '画风：真实航拍照片。', 'camp2_season': CAMP_SEASON_STYLE, 'camp2_season_empty': CAMP_SEASON_STYLE, 'camp_concept': '画风：照片级写实。', 'camp_concept_b': '画风：照片级写实，与附图一致。', 'camp_season': CAMP_SEASON_STYLE, 'camp_season_empty': CAMP_SEASON_STYLE}.get(kind, STYLE)
    if uk:
        style = UKIYOE_STYLE
    if v3:
        style = V5_STYLE if kind.startswith('v5_') else V3_STYLE
    if style is UKIYOE_STYLE:  # 浮世绘出图一律附上坤哥定稿的画风参考图，放在最后一张
        refs = refs + [UKIYOE_REF]
        about += f'最后一张附图是画风参考图，只参考它的画风、配色、线条和纸质，不要照抄它的构图、内容和上面的任何文字。'
    prompt = ('请用你的图像生成工具画一张游戏美术图。' + about +
              f'生成后立刻复制到当前目录下 out/{key}.png（保持 PNG 和透明通道）。'
              '不要修改当前目录里的其他文件，不要做别的事，最后只回复图片的保存路径。\n\n'
              f'{style}\n\n内容：{desc}\n要求：{KIND_RULES[kind]}')
    cmd = [CODEX, 'exec', '--skip-git-repo-check', '-C', HERE, '--sandbox', 'workspace-write']
    for r in refs:
        cmd += ['-i', r]
    cmd += ['--', prompt]
    stale = os.path.join(OUT, key + '.png')  # 先挪走旧图，免得出图失败时把旧图当成新的（旧图留在 refs/stale-<key>.png）
    if os.path.exists(stale):
        os.replace(stale, os.path.join(REFS, f'stale-{key}.png'))
    with open(os.path.join(LOGS, f'{key}.txt'), 'w', encoding='utf-8') as log:
        r = subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, timeout=1800)
    ok = os.path.exists(os.path.join(OUT, key + '.png'))
    print(f'{key} exit={r.returncode} {"OK" if ok else "MISSING"}', flush=True)


keys = sys.argv[1:] or [k for k in ITEMS if not os.path.exists(os.path.join(OUT, k + '.png'))]
batches = [keys[i:i + BATCH] for i in range(0, len(keys), BATCH)]
print(len(keys), 'images in', len(batches), 'batches', flush=True)
with ThreadPoolExecutor(PAR) as ex:
    for i, b in enumerate(batches):
        ex.submit(run_batch, i, b).add_done_callback(lambda f: f.exception() and print('ERROR', f.exception(), flush=True))
