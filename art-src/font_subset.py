"""
把游戏字体裁成游戏实际用到的字，打包进游戏（src/assets/fonts/）。
- 宋体 game-serif.woff2：思源宋体 Noto Serif SC（SIL OFL 1.1），本机 C:\\Windows\\Fonts\\NotoSerifSC-VF.ttf，可变字重。正文、日志、说明。
- 楷书 game-kai.woff2 / game-kai-medium.woff2：霞鹜文楷 LXGW WenKai v1.530（SIL OFL 1.1，协议见 src/assets/fonts/OFL-LXGWWenKai.txt），
  原文件在 art-src/fonts/（随仓库提交，来自 github.com/lxgw/LxgwWenKai/releases）。标题、按钮、人名、木匾上的大字。
扫 src/ 下所有 .ts/.tsx 和 index.html 里出现的字，加上 ASCII、常用全角标点。
游戏里加了新文字后重跑：python art-src/font_subset.py
宋体原文件不在默认位置时（比如在 Mac 上），用环境变量指过去：GAME_SERIF_TTF=/路径/NotoSerifSC-VariableFont_wght.ttf
要装 fonttools 和 brotli（出 woff2 用）。
"""
import glob
import os
import re

from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'assets', 'fonts')
FONTS = {
    'game-serif.woff2': os.environ.get('GAME_SERIF_TTF') or r'C:\Windows\Fonts\NotoSerifSC-VF.ttf',
    'game-kai.woff2': os.path.join(ROOT, 'art-src', 'fonts', 'LXGWWenKai-Regular.ttf'),
    'game-kai-medium.woff2': os.path.join(ROOT, 'art-src', 'fonts', 'LXGWWenKai-Medium.ttf'),
}

chars = set(chr(c) for c in range(0x20, 0x7f))
chars |= set('，。、；：？！“”‘’（）《》〈〉【】「」『』—…·～　％＋－×÷＝｜〇一二三四五六七八九十百千万亿')
for f in glob.glob(os.path.join(ROOT, 'src', '**', '*.ts*'), recursive=True) + [os.path.join(ROOT, 'index.html')]:
    chars |= set(re.findall(r'[^\x00-\x7f]', open(f, encoding='utf8').read()))
text = ''.join(sorted(chars))

for name, src in FONTS.items():
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.notdef_outline = True
    font = subset.load_font(src, opts)
    s = subset.Subsetter(opts)
    s.populate(text=text)
    s.subset(font)
    dst = os.path.join(OUT, name)
    subset.save_font(font, dst, opts)
    print(f'{name:24s} {len(chars)} 字 {os.path.getsize(dst) // 1024}KB')
