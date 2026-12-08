# 美术原图与生成脚本

游戏里用的图都在 `src/assets`，是从这里的原图压缩、裁切出来的。要重画或微调某张图，从这里开始。

图由 Codex CLI 的图像生成工具画出。脚本默认调用 PATH 里的 `codex`；如果不在 PATH 里，设置环境变量 `CODEX` 指向它。
Python 依赖：Pillow、numpy、scipy。

## 插图、立绘、图标（`out/`）

`out/<key>.png` 是每张图的原图，key 与 `src/assets/<key>.webp` 同名（如 `sg-wolf`、`bg-valley`、`it-ironSword`）。

- `spec.py`：每张图画什么（提示词）和统一画风。
- `run.py [key ...]`：调用 Codex 生成 `out/<key>.png`。不带 key 时，只补画还没有原图的。参考图会缓存在 `refs/`。
- `apply.py [key ...]`：把原图转成游戏用的 webp，写进 `src/assets`。透明图会裁掉空白，背景图会裁成原来的比例。
- `review.py`：把几张图拼在一起，方便对比。
- `camp.py <out.png> [git-rev]`：按游戏的方式把坞堡全景全部建成的样子渲染成一张图。

## 坞堡全景（`camp/`）

全景是一张整画，按建筑切成图层，建成哪座就显示哪层。这样建筑和地面的光影、透视始终一致。

- `full.png`：所有建筑都建成的全景。
- `empty.png`：同一张画去掉建筑后的空地，与 `full.png` 逐像素对齐。
- `plan.py`：建筑布局，即每座建筑在画面里的范围。
- `cut.py <输出目录>`：比较两张图，把有变化的像素分给最近的建筑。输出各层 webp、`base.webp` 和 `layers.json`，把它们复制到 `src/assets/camp/` 即可。
- `render.py`：渲染前期、中期和全部建成的效果，用来检查。

## 干活的小人（`workers/`）

- `out8/<type>.png`：每种小人的 8 帧动画原图，4 列 × 2 行。
- `gen.py <type>_8 ...`：用 Codex 生成动画帧图，例如 `python gen.py farmer_8`。`style_scene.png`、`style_char.png` 是画风参考。
- `check8.py`：检查背景是否真透明，并在 `review/` 下生成预览。
- `pack.py <目标目录> out8`：切帧、按脚底对齐，生成游戏用的横排动画图和 `workers.json`。目标目录一般是 `../../src/assets/workers`。

各工种的动作节奏在 `src/crew.ts` 的 `MOTION_8` 里调，不需要重画。
