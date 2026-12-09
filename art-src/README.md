# 美术原图与生成脚本

游戏里用的图都在 `src/assets`，是从这里的原图压缩、裁切出来的。要重画或微调某张图，从这里开始。

图由 Codex CLI 的图像生成工具画出。脚本默认调用 PATH 里的 `codex`；如果不在 PATH 里，设置环境变量 `CODEX` 指向它
（Windows 上 Codex 应用自带的在 `C:\Program Files\WindowsApps\OpenAI.Codex_<版本>\app\resources\codex.exe`，应用升级后路径会变）。

画风：好汉立绘与卡片背景用 `spec.py` 里的 `HERO_STYLE` / `CARD_STYLE`；其余（全景、建筑、图标、敌人、装备）用 `STYLE`，
并附参考图统一画风：人物附两张好汉立绘，物件和背景附山寨全景（见 `run.py` 的 `refs_for`）。
Python 依赖：Pillow、numpy、scipy。

## 插图、立绘、图标（`out/`）

`out/<key>.png` 是每张图的原图，key 与 `src/assets/<key>.webp` 同名（如 `sg-wolf`、`bg-valley`、`it-ironSword`）。

- `spec.py`：每张图画什么（提示词）和画风。
- `run.py [key ...]`：调用 Codex 生成 `out/<key>.png`。不带 key 时，只补画还没有原图的。参考图会缓存在 `refs/`。
- `apply.py [key ...]`：把原图转成游戏用的 webp，写进 `src/assets`。透明图会裁掉空白，背景图会裁成原来的比例。
- `review.py`：把几张图拼在一起，方便对比。
- `camp.py <out.png> [git-rev]`：按游戏的方式把山寨全景全部建成的样子渲染成一张图。

## 山寨全景（`camp/`）

全景是一张竖版 2:3 的整画（水泊正中的梁山岛，四面环水，从南面斜俯视），按建筑切成图层，建成哪座就显示哪层。这样建筑和地面的光影、透视始终一致。

- `plan.py`：布局。每座建筑在画面里的范围（可以有多块，如山门 = 关隘 + 金沙滩渡船）、不靠建造的地标（断金亭、旗杆、金沙滩、水寨）、图层叠放顺序。
  运行后生成 `plan.png`（给出图用的色块示意图）和 `src/assets/camp/spots.json`（游戏里每处可点的范围）。
- `full.png`：所有建筑都建成的全景，由 `python run.py camp__full` 按 `plan.png` 画出（输出在 `out/`，复制过来）。
- `empty.png`：在 `full.png` 上去掉建筑后的空地，由 `python run.py camp__empty` 画出，与 `full.png` 基本逐像素对齐。
- `cut.py <输出目录>`：比较两张图，把有变化的像素分给最近的建筑。输出各层 webp、`base.webp` 和 `layers.json`，把它们复制到 `src/assets/camp/` 即可。
  重画全景后建筑位置会有偏差，先按新图实测改 `plan.py` 里的范围再切，否则相邻建筑会互相带进一条边。
- `render.py <图层目录>`：渲染全部建成、前期、中期三种状态，用来检查切图。
- 换了全景后，`src/crew.ts` 里小人站的位置也要按新图重新量。

## 干活的小人（`workers/`）

- `out8/<type>.png`：每种小人的 8 帧动画原图，4 列 × 2 行。
- `gen.py <type>_8 ...`：用 Codex 生成动画帧图，例如 `python gen.py farmer_8`。`style_scene.png`、`style_char.png` 是画风参考。
- `check8.py`：检查背景是否真透明，并在 `review/` 下生成预览。
- `pack.py <目标目录> out8`：切帧、按脚底对齐，生成游戏用的横排动画图和 `workers.json`。目标目录一般是 `../../src/assets/workers`。

各工种的动作节奏在 `src/crew.ts` 的 `MOTION_8` 里调，不需要重画。
