# 美术原图与生成脚本

游戏里用的图都在 `src/assets`，是从这里的原图压缩、裁切出来的。要重画或微调某张图，从这里开始。

图由 Codex CLI 的图像生成工具画出。脚本默认调用 PATH 里的 `codex`；如果不在 PATH 里，设置环境变量 `CODEX` 指向它
（Windows 上 Codex 应用自带的在 `C:\Program Files\WindowsApps\OpenAI.Codex_<版本>\app\resources\codex.exe`，应用升级后路径会变）。

画风：好汉立绘与卡片背景用 `spec.py` 里的 `HERO_STYLE` / `CARD_STYLE`；山寨全景用 `CAMP_STYLE`；其余（建筑、图标、敌人、装备）用 `STYLE`，
并附参考图统一画风：人物附两张好汉立绘，物件和背景附山寨全景（见 `run.py` 的 `refs_for`）。
Python 依赖：Pillow、numpy、scipy。

## 插图、立绘、图标（`out/`）

`out/<key>.png` 是每张图的原图，key 与 `src/assets/<key>.webp` 同名（如 `sg-wolf`、`bg-valley`、`it-ironSword`）。

- `spec.py`：每张图画什么（提示词）和画风。
- `run.py [key ...]`：调用 Codex 生成 `out/<key>.png`。不带 key 时，只补画还没有原图的。参考图会缓存在 `refs/`。
- `apply.py [key ...]`：把原图转成游戏用的 webp，写进 `src/assets`。透明图会裁掉空白，背景图会裁成原来的比例。
- `review.py`：把几张图拼在一起，方便对比。
- `camp.py <out.png> [git-rev]`：按游戏的方式把山寨全景全部建成的样子渲染成一张图。

## App 图标（`app_icon.py`）

原图 `out/app-icon.webp`：宣纸底、竖排「水浒传」加「新」字印。`python3 art-src/app_icon.py` 生成 iOS 的 AppIcon、安卓各密度的
`ic_launcher*`（自适应图标的前景是抠掉纸色的墨层，底色写进 `values/ic_launcher_background.xml`），以及网页的 `public/favicon.png`、
`public/apple-touch-icon.png`。换图标只要替换原图再跑一遍。

## 战斗立绘、战斗背景、寨主像（本地 Qwen Image 2.1，`out/qwen/`）

这几组不走 Codex，用本地 ComfyUI 里的 Qwen Image 2.1 出图，画风照第四版的好汉头像（木刻浮世绘）。条目在 `qwen_spec.py`：

- `fb-<好汉 id>`、`fb-cls-<职业>`：好汉战斗全身像，透明底、朝右。每张附他自己的 `hr-` 半身像当参考，脸、衣着、兵器对得上。
  游戏里战斗、剧情配图、招募无名好汉的小图都用它（`art.tsx` 的 `HERO_BODY`）；没有全身像的好汉退回职业全身像。
- `sg-<敌人>`：敌人战斗立绘，透明底、朝左。只用 `spec.py` 里的人物设定加一张好汉头像当画风参考；附旧立绘的话 Qwen 会照描，画风改不过来。
- `bg-<地图>`：战斗背景 16:9，照出征图 `route-` 的地点改画。
- `ui3-chief`：寨主像（主城左上角改成只放资源条后没有用到）。
- `hr-<好汉 id>`、`cls-<职业>`：好汉卡，浓墨线描画风（参考图 `refs/style-hero-ink.png`）：细密排线、低饱和做旧设色、宣纸底淡墨远山，全身像，600×800。
  上一版线稿淡彩（参考图 `refs/style-hero-sketch.png`）的原图在 `out/qwen-sketch/`。
  长相参考用第四版木刻头像的备份 `refs/hr-v4/`（导出会覆盖 `src/assets/hr-*`）。画风只写在提示词里、不附那张参考图：
  附了 Qwen 会把参考图里的人物和姿势照搬过来，只换个头。好汉页小格放大取头到腰（`ui3.css` 的 `.herotile .face`）。

主城全景调色：`ukiyoe3/grade4.py` 只压底图（降饱和、减对比、水面磨柔、四周压暗），建筑图层保持原色，主次分明。
重新跑 `cut4.py` 后先删 `ukiyoe3/base4-ungraded.png` 再跑它。

步骤：
- 启动 ComfyUI（`D:\ComfyUI_windows_portable\run_nvidia_gpu.bat`，地址 `http://127.0.0.1:8188`，模型名见 `qwen_gen.py`）。
- `python qwen_gen.py [key 或前缀* ...]`：出图到 `out/qwen/<key>.png`，已有的跳过，`--force` 重做，`--seed N` 换一版。4090 上一张约 20 秒。
  Qwen Image 2.1 的 VAE 直接出带透明通道的图，提示词里写透明背景就行，不用另外抠图。
- `python apply_qwen.py [key ...]`：导出进 `src/assets`。立绘裁掉透明边、缩到高 640；朝向画反的列在 `apply_qwen.py` 的 `FLIP`，导出时翻过来。
- `python apply_qwen.py --sheet <拼图.png> [key ...]`：把导出结果按游戏朝向排成一张图，挑要翻转或重画的。

## 好汉大卡的景深分层（`cutout.py`，`out/tripo/`）

好汉页点开的大卡把立绘拆成两层叠放，晃手机时底图往后退、人物往前探（`App.tsx` 的 `HeroBig`、`feel/tilt.ts`、`ui3.css` 的 `.hb-layer`）：

- `hrf-<key>.webp`：只剩人物、透明底；`hrb-<key>.webp`：抹掉人物、用四周纸色远山填平的底。两张与 `hr-`/`cls-` 原图同尺寸、逐像素对齐。
- 抠图用 Tripo Studio 的「拆分图片」（split image，会员功能、不扣积分）：把 `src/assets/hr-<id>.webp` 传上去，结果存成 `out/tripo/<key>.webp`
  （key 是 `liyun`、`cls-sword` 这样）。这一步在 Claude 里用 Tripo MCP 做。
- Tripo 的结果被裁边、缩放过，`python cutout.py [key ...]` 先按灰度把它配准回原图（打印缩放、位移、残差，残差一般 0.03～0.06），
  只取它的透明通道、颜色仍用原图，再写出 `hrf-`/`hrb-`。已有的跳过，`--force` 重做。
- 重画了某张 `hr-` 立绘，就要重新抠这张、再跑 `cutout.py --force <key>`；没有分层的好汉退回整张立绘，只是没有景深。
- 扈三娘、孙二娘用的是用户给的成图（`refs/look-husanniang.png`、`refs/look-sunerniang.png`，漫画线稿、白底、自带题字），不分层；记在 `art.tsx` 的 `HERO_POSTER`：大卡按原图 3:4 整张放、不叠名牌，值是裁小头像时脸的横向位置。

## 界面美术（水浒风第二版）

`spec.py` 里 `ui-*`、`res-*`、`tab-*`、`mk-*`、`splash` 这几组是界面用的位图，同样由 `run.py` 生成、`apply.py` 导出：

- `ui_tex`（`ui-paper`、`ui-wood`）：满幅材质，导出时裁成方图、缩到 512 并做成可无缝平铺；`ui-wood`、`ui-btn` 导出时按 `apply.py` 的 `TONE` 提亮调暖。
- `ui_bar` / `ui_wide` / `ui_tall`（木牌按钮、木匾、卷轴杆、牙旗）：透明底，在 `src/index.css` 里当 `border-image` 九宫格用。
- `icon`（资源、标签栏、地图标记、锣鼓、朱印）：透明底，按显示尺寸约 3 倍导出（128 像素）。图标名和位图的对应在 `src/icon-art.ts`，没有位图的图标退回 `src/icons.tsx` 里的 SVG。
- `splash`：启动图，导出到 `public/splash.webp`（脚本加载前就要显示，`index.html` 用绝对路径引用）。
- 检查：`python review.py <拼图.png> --solo key ...`，深底、浅底各看一遍，外加 40/26/17 像素的小样。

## 山寨全景：水墨淡彩版（`camp5/`，现用）

和好汉卡同一套画风：宣纸底、浓淡墨线、淡赭淡青，大片留白和云雾；建筑是单独画的透明底小图，一座座摆到空岛上，不再从整画里切。

- `items.py`：提示词。`base-a` 照上一版空山 `ukiyoe3/empty4.png` 的地形重画并简化，`base-g` 在它上面加墨色、云雾和草色，`big-u0` 以它为画风参考画得更高大，`ring-5`、`ringb-7` 再按原著改成群山环抱一片平地、四周港汊芦苇（`ringb-7` 是定稿底图）；`b-*` 是每座建筑。
  提示词里瓦顶和茅草顶不能写在同一句，否则屋顶会混着长。
- `python gen.py [key 或前缀* ...]`：本地 ComfyUI + Qwen Image 2.1 出图到 `out/`，`--force` 重做，`--seed N --tag x` 另存一版来挑。
  聚义厅用的是 seed 2，山田、桃树是 seed 3，其余 seed 7；重出这三张要带上对应的 seed。
- `python build.py --check <out.jpg>`：拼一张全部建成的样子。`python build.py`：写 `src/assets/camp5/`（底图、图层、描边、可点范围）。
  每座房子摆在哪、多大，改 `PLACE`；船的位置改 `BOATS`，再把打印出来的坐标抄进 `src/campfx.tsx`。
- `python thumbs.py`：用同一批小图导出营造页和说明卡的 `bd-*.webp`、`ic-stele.webp`。
- `python sheet.py <out.jpg> [key ...]`：把建筑小图拼成一张看。
- 方位照《水浒传》：图的下方是南。金沙滩 → 半山断金亭 → 山前一、二、三关 → 山口寨门 → 平地上的聚义厅；东、西、北三关和四旱寨、四水寨各归其位，酒店在水泊对岸。
  `src/places.test.ts` 会核对这些方位，挪房子后跑一遍测试。底图上方另接了一截天空（`build.py` 的 `SKY`），好在主峰顶上立旗杆。
- 山顶的旗：平时用 `pole.webp`（空旗杆），六关八寨立齐、好汉满 24 位后剧情「替天行道」触发，换成 `flag.webp`。旗上的字由 `build.py` 写上去。
- `python grid.py <图> <左.jpg> <右.jpg>`：给底图打坐标网格，量位置用。
- 夜景不另画，游戏里盖一层淡月色（`index.css` 的 `.night`）。

上一版浮世绘全景在 `ukiyoe3/`，已停用。

## 山寨全景：浮世绘版（`ukiyoe/`，已停用）

游戏里夏天白天那一套全景（`src/assets/camp/`，其余季节和夜景都回落到它）现在是木版套色的浮世绘画风，画风参考是坤哥定稿的 `ukiyoe/ref-style.png`。
`spec.py` 的 `UKIYOE_STYLE` 就是这套画风；`run.py` 给所有用它的图自动附上 `ref-style.png`，并要求图上不出任何文字。

- `layout.png`：布局底稿，就是换图前游戏里全部建成的样子（`python camp2/render.py summer ukiyoe/layout.png`），建筑框仍是 `camp2/plan.py`。
- `full.png`：浮世绘建成图（`run.py ukiyoe__full_b`，照 `layout.png` 的布局重画）。
- `empty.png`：从 `full.png` 拆掉所有人造物的空岛（`run.py ukiyoe__empty_b`），保留山路、断金亭、旗杆、沙滩。
- `peach.png`：剧情里栽的桃树（`run.py ukiyoe-peach`），切图时贴进桃树的框。
- `python ukiyoe/cut.py --check`：写核对图 `check-*.png`（不提交）；`python ukiyoe/cut.py`：切出 `src/assets/camp/` 的底图、53 个图层、`layers.json` 和点选描边 `sel/`。
- 建筑框和小人站位（`src/crew.ts`）沿用原来的，新图是按原布局画的，核对过都对得上，所以 `spots.json` 不用改。
- `v2/`、`camp-*.png` 是挑画风时的候选，不进游戏。

## 山寨全景（`camp2/`）

游戏里的山寨全景是 `camp2/`：照片级写实、水泊环绕的孤岛（画风样张 `concept.png` 是 `run.py camp_concept_i` 出的候选 I）。

- `empty.png`：空岛（`run.py camp2__empty`，从样张里拆掉所有人造的东西）。
- `plan.py`：每座建筑、地标、水寨在画面里的像素框，分三遍：a 核心山寨和山路，b 关隘旱寨水寨，c 酒店和各处作坊。
  `python plan.py guide a|b|c` 画该遍的红框示意图；`python plan.py` 写 `plan.png` 和游戏用的 `src/assets/camp/spots.json`。
- 三遍加盖：`run.py camp2__adda` → `add-a.png`，`camp2__addb` → `add-b.png`，`camp2__addc` → 成品存为 `full.png`。每遍只改红框里的像素。
- 写实重渲染：`run.py camp2__real_r2` 把三遍加盖的成品整张重渲成真实航拍照片的质感（布局不动），
  它就是现在的 `full.png`（重渲时丢了帅旗台，用 `patch.py` 从 `v1/` 补回）。`v1/` 是重渲之前的整套原图。
- 三季和夜景：`run.py camp2_<季节>__full`、`camp2_<季节>_night__full` 画建成图（存为 `full-<季节>[-night].png`），
  `camp2_<...>__empty` 再从建成图里拆掉建筑（存为 `empty-<...>.png`）。夏天的空岛 `empty.png` 来自 `camp2_summer__empty`。
- 空岛里拆不干净的建筑用 `python patch.py <空岛> <别的空岛> <id ...>` 从别的空岛按框补掉。
- `python cut.py [套 ...]`：每套用"建成 − 空岛"的差切出图层，写进 `src/assets/camp[-<套>]/`（会先删掉那里旧的图层）。
- `python render.py <套> <out.png> [id ...]`：按游戏的方式拼出某几座建筑建成的样子，用来检查。
- 改了图层叠放顺序（`plan.LAYER_ORDER`）要同步改 `src/App.tsx` 的 `LAYER_ORDER`；小人站位在 `src/crew.ts`。

下面的 `camp/` 是上一版全景的原图和脚本，已不再使用；**不要再运行 `camp/plan.py`**，它会用旧坐标覆盖 `spots.json`。

## 旧版山寨全景（`camp/`，已停用）

全景是一张横版 3:2 的整画（1536×1024）：一张空山原画，加上在它上面原样加盖出来的山寨，两张相减切成图层，建成哪座就显示哪层。
这样建筑的地基、投影、透视始终和山对得上。游戏里全景比屏幕宽，可以左右拖动。

- `empty.png`：空山原画（就是 `ref-hill.png`）。没盖东西的地方，游戏里显示的就是它的原像素。
- `full.png`：在 `empty.png` 上加盖了全部建筑的全景，由 `python run.py camp__full` 画出（输出在 `out/`，复制过来）。
  提示词在 `spec.py` 的 `camp__full`，用 `CAMP_STYLE` 画风，附 `empty.png` 和 `ref-buildings.png`（建筑样式参考）。除建筑和山路外应与 `empty.png` 逐像素对齐。
  `ref-scene.png` 是整体效果的参考。
- `plan.py`：布局。每座建筑在 `full.png` 里的范围（可以有多块，如山门 = 门楼 + 两座箭楼 + 栅栏 + 码头渡船）、不靠建造的地标（断金亭、旗杆、金沙滩、水寨）、图层叠放顺序。
  运行后生成 `plan.png`（在全景上框出每块范围，用来核对）和 `src/assets/camp/spots.json`（游戏里每处可点的范围）。
- `cut.py <输出目录>`：比较两张图，建筑范围附近有变化的像素分给最近的建筑，切成各层 webp；其余有变化的像素（山路、断金亭、水寨、旗杆）并进 `base.webp`。
  同时输出 `layers.json`。把它们复制到 `src/assets/camp/` 即可。重画全景后先按新图实测改 `plan.py` 里的范围再切。
- `render.py <图层目录>`：渲染底图、全部建成、前期、中期几种状态，用来检查切图。
- 换了全景后，`src/crew.ts` 里小人站的位置和身高也要按新图重新量。

## 干活的小人（`workers/`）

- `out8/<type>.png`：每种小人的 8 帧动画原图，4 列 × 2 行。
- `gen.py <type>_8 ...`：用 Codex 生成动画帧图，例如 `python gen.py farmer_8`。`style_scene.png`、`style_char.png` 是画风参考。
- `check8.py`：检查背景是否真透明，并在 `review/` 下生成预览。
- `pack.py <目标目录> out8`：切帧、按脚底对齐，生成游戏用的横排动画图和 `workers.json`。目标目录一般是 `../../src/assets/workers`。

各工种的动作节奏在 `src/crew.ts` 的 `MOTION_8` 里调，不需要重画。

### 第二批建筑（六关、旱寨、水寨、酒店、各处作坊）

后加的 30 处建筑不重画全景，而是在每一套旧建成图上"只改红框里"地加画，所以旧图层和底图都不用动：

- `plan2.py`：每处新建筑的红框位置。`python plan2.py a|b` 画夏天两遍用的示意图，`python plan2.py spring winter-night …` 画其余各套的示意图（`guide-*.png`）。
- 夏天分两遍：`python run.py camp__adda` 得 `add-a.png`（关隘、旱寨、水寨），`python run.py camp__addb` 得 `add.png`（酒店和作坊）。
- 其余七套各一遍：`python run.py camp_<季节>[_night]__add`，照 `add.png` 把新建筑画进 `full-<季节>[-night].png` 的红框里，成品存为 `add-<季节>[-night].png`。
- `python cut2.py`：每套用"加画后 − 加画前"的差切出新图层，写进 `src/assets/camp*/` 并补全 `layers.json`。
- 军机房、文书房、军政司、账房、印信房、筵宴厅、宰牲房没有单独的房子（算在聚义厅和伙房里）。


### 好汉卡第五版：每人照一幅人物画（当前）

- `refs/zhihu/<id>.png`：知乎专栏 p/711479057 里每位好汉的人物画（60 张，按文中人名对上），只当长相、衣着、姿势参考，不进游戏。
- `qwen_spec.py` 末尾 `_card_ref`：照参考图的长相、身形、衣着、兵器和动作姿势画，画风改成水墨线描淡彩、宣纸远山底，不要题字印章。
  每人姿势都不一样。个别出了小红印或照搬了字的换种子（seed 11/23）。
- 经营页的按钮 `ui5-*`（分类签是挂在横杆上的小木牌，建造钮是令牌）和出征页的按钮（章节签是一串木牌，出征是放倒的大令牌）、全局的普通按钮（木板，`index.css` 的 `button`）：`python qwen_gen.py "ui5-*"` 出朱漆令牌和木挂牌两张，再跑 `python ui5.py` 压短牌身、调色，得到能按/不能按、选中/没选中共八张。新图要先生成再写进 css，否则开发服务器会记住「图不存在」，碰一下 vite.config.ts 让它重载。
- 出征页的挂轴 `route5/`：和山寨全景同一套水墨。`route_items.py` 是提示词（三章各一张空山水 `base-*`，去处和头目的地方一处一张透明底 `s-*`），`python gen.py [--seed 7,23] [key…]` 出图，`python build.py` 把挑定的种子导出成 `route-*.webp`、`rt-*.webp`。去处摆在哪写在 `App.tsx` 的 `ROUTE_STOPS`，照画里那条小路量的；换底图要重量。`spec.py` 里的 `route-*` 是旧的浮世绘版，已不用。同一个文件夹还出战斗背景 `bg-*`、敌人 `sg-*`（一律朝左）、走地图的山石树木 `w-*`（导出成 `mk-*.webp`）；`qwen_spec.py` 里的 `bg-*`、`sg-*` 也是旧版，别再用 `apply_qwen.py` 导出，会盖掉新的。
- 出征掉的宝物和奇遇横幅 `relics/`：`relic_items.py` 是提示词，`python gen.py [--seed 7,23] [id…]` 出图，`python build.py` 把挑定的种子（写在 `SEED`）导出成 `it-<id>.webp`（和铁匠铺的兵甲同一套画法）、`ev-<奇遇 id>.webp`。id 对应 `core/data.ts` 的 RELICS 和 `core/events.ts`。
- 吴用照 `refs/look-wuyong.png`；鲁智深直接用 `refs/look-luzhishen.png` 成图（apply_qwen.py 的 GIVEN）。
- 上一版（浓墨线描、站姿相近）的原图在 `out/qwen-ink/`。cls-*（无名四职业）没有对应人物画，仍是那一版。
- 好汉页小格显示全身（ui3.css `.herotile .face` 用 cover），名册小头像取上身。
