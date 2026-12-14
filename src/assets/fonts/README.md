# 游戏字体（只含游戏用到的字，由 art-src/font_subset.py 生成）

| 文件 | 字体 | 用在 |
|---|---|---|
| game-serif.woff2 | 思源宋体 Noto Serif SC，Copyright 2017 Adobe, with Reserved Font Name 'Source'；SIL OFL 1.1；来源本机 C:\Windows\Fonts\NotoSerifSC-VF.ttf | 正文、日志、说明 |
| game-kai.woff2、game-kai-medium.woff2 | 霞鹜文楷 LXGW WenKai v1.530（常规、中粗）；SIL OFL 1.1，全文见 OFL-LXGWWenKai.txt；来源 github.com/lxgw/LxgwWenKai/releases | 标题、按钮、人名、木匾、导航 |

- 两款都是 SIL Open Font License 1.1，允许随软件打包分发；裁过的子集不得单独作为可安装字体发布。
- 游戏里新加了文字后要重跑 `python art-src/font_subset.py`，否则新字会退回系统字体显示。
  霞鹜文楷原字体（每个约 25MB）放在 art-src/fonts/，不进 git，需要时从上面的发布页重新下载 v1.530。
