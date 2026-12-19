// 让山寨全景“活”起来的小动静：湖面水纹和波光、飘过的云和薄雾、飞鸟、炊烟、桃花瓣；原画里的船在水上晃，旗在风里飘，桃树轻轻摇。
// 全部是叠在画上的 CSS 动画，坐标都是全景的百分比，跟着画面一起拖动缩放；只动 transform 和 opacity，不卡。
import { useEffect, useRef, type CSSProperties } from 'react'
import motionJson from './assets/dajuyi/motion.json'
import sceneJson from './assets/dajuyi/scene.json'

const CAMP_W = sceneJson.width
const CAMP_H = sceneJson.height

/** 云：Codex 照全景画风画的几朵（art-src/liangshan/大聚义/补全/云），抠成透明底 */
const CLOUD_IMG = Object.values(import.meta.glob<string>('./assets/dajuyi/cloud-*.webp', { eager: true, import: 'default' }))
/** 飘过全景的云：[第几朵, 竖 %, 宽 %, 飘一趟几秒, 起步早几秒, 浓淡]。很慢，从左往右，一直循环 */
const CLOUDS: [number, number, number, number, number, number][] = [
  [0, 4, 22, 150, 20, 0.85],
  [1, 22, 17, 190, 120, 0.7],
  [2, 47, 20, 170, 60, 0.6],
  [3, 71, 16, 210, 160, 0.65],
  [1, 86, 19, 180, 95, 0.6],
]

/** 湖面上漾起水纹的地方：岛四周的淡墨水面，[横 %, 竖 %] */
const RIPPLES: [number, number][] = [
  [2, 33.1], [2, 81.7], [3.1, 53.2], [9.9, 74.8], [15, 16.5], [17.8, 63.2], [20.8, 84.9], [32.6, 10.2], [34.6, 88.1],
  [61.4, 90.5], [72.8, 83.7], [80, 8.4], [82.2, 71.2], [88.5, 24.8], [88.6, 84.5], [98, 56.2], [98, 35], [98, 82.4],
]

/** 冒炊烟的地方：哪座建筑建成了，就从它屋顶冒烟。[建筑图层, 横 %, 竖 %]（铁匠铺的烟原画里画着，不另加） */
const SMOKE: [string, number, number][] = [
  ['kitchen', 36.2, 38.5], ['brewery', 12.3, 42], ['hut1', 78.7, 47], ['hut4', 84.2, 42.6],
  ['hut2', 78.5, 54.8], ['hut3', 91, 52.6], ['hut6', 90.1, 45.5], ['butcher', 17.7, 43], ['innE', 98, 11.2], ['innW', 2.8, 10.5],
]

const pct = (n: number) => `${n}%`

/**
 * 动画从「页面时钟的整周期」起算：同一样东西不管什么时候挂上去（白天那套、夜景那套），都在同一个相位上，
 * 天黑淡入夜景时不会出现两个错开的影子
 */
function inSync(period: number, offset = 0): string {
  return `${offset - ((performance.now() / 1000) % period)}s`
}

/** 原画里在水上晃的船（舟船图层拆出来的船身）：[晃一下几秒, 错开几秒]。远处两条拆不干净、沙滩上那条搁着，都不晃 */
const BOB: Record<string, [number, number]> = {
  'all.b0': [3.8, 0], 'all.b3': [4.4, 1.3], 'all.b5': [3.6, 0.7], 'gate.b0': [5.6, 0.4], 'shipyard.b0': [6.2, 2.1],
}
/** 会飘的旗：旗面从图层宽度的百分之几开始（左边是旗杆，不动） */
const FLAP: Record<string, number> = { 'hall.x0': 52, 'hall.x1': 47, flag: 15.5 }
/** 风里轻轻摇的树 */
const SWAY = new Set(['tree'])

/** 全景里的一张图层：船、旗、树按上面的表动起来；still 时（比如杏黄旗还只有旗杆）原样不动 */
export function LayerImg({ id, src, still }: { id: string; src: string; still?: boolean }) {
  if (!still && FLAP[id] !== undefined) {
    const c = FLAP[id]
    return (
      <>
        <img src={src} alt="" draggable={false} decoding="sync" style={{ clipPath: `inset(0 ${100 - c}% 0 0)` }} />
        <img className="flapcloth" src={src} alt="" draggable={false} decoding="sync" style={{ clipPath: `inset(0 0 0 ${c - 0.5}%)`, transformOrigin: `${c}% 30%`, animationDelay: inSync(3.2, id.length * 0.4) }} />
      </>
    )
  }
  const bob = BOB[id]
  if (bob) return <img className="bobbing" src={src} alt="" draggable={false} decoding="sync" style={{ animationDuration: `${bob[0]}s`, animationDelay: inSync(bob[0], bob[1]) }} />
  if (SWAY.has(id)) return <img className="swaying" src={src} alt="" draggable={false} decoding="sync" style={{ animationDelay: inSync(5) }} />
  return <img src={src} alt="" draggable={false} decoding="sync" />
}

/** 路上来往的行人、湖上来往的小船：art-src/liangshan/大聚义/动景 抠出来的小图和路线（全景像素坐标） */
const MOTION = motionJson as unknown as {
  walkers: [number, number][]
  sails: [number, number][]
  roads: Record<string, { owner: string; points: [number, number][]; length: number }>
  lanes: [number, number][][]
}
const WALKER_IMG = Object.entries(import.meta.glob<string>('./assets/dajuyi/walker-*.webp', { eager: true, import: 'default' }))
  .sort(([a], [b]) => parseInt(a.split('-').pop()!) - parseInt(b.split('-').pop()!)).map(([, v]) => v)
const SAIL_IMG = Object.entries(import.meta.glob<string>('./assets/dajuyi/sail-*.webp', { eager: true, import: 'default' }))
  .sort(([a], [b]) => parseInt(a.split('-').pop()!) - parseInt(b.split('-').pop()!)).map(([, v]) => v)
/** 走路每秒几个全景像素；船慢一些 */
const WALK_SPEED = 7
const SAIL_SPEED = 4.5

const pathD = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')
const polyLength = (pts: [number, number][]) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)

/** 一个来回走的小东西：去的时候脸朝前进方向，到头掉个头走回来，两头淡入淡出 */
function Mover({ pts, src, size, speed, offset, cls }: { pts: [number, number][]; src: string; size: [number, number]; speed: number; offset: number; cls: string }) {
  const len = polyLength(pts)
  const leg = len / speed
  const dur = leg * 2
  const right = pts[pts.length - 1][0] >= pts[0][0]
  const [w, h] = size
  const begin = `${-((offset * 0.37 * dur) % dur)}s`
  const fade = (out: boolean) => (out ? '0;1;1;0;0;0' : '0;0;0;1;1;0')
  const leg1 = (flip: boolean) => (
    <image href={src} x={-w / 2} y={-h} width={w} height={h} transform={flip ? 'scale(-1 1)' : undefined} />
  )
  return (
    <g className={cls}>
      <animateMotion dur={`${dur}s`} begin={begin} repeatCount="indefinite" path={pathD(pts)} keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" />
      {/* 去程一张、回程一张（镜像），各在自己那半程露出来 */}
      <g>
        <animate attributeName="opacity" dur={`${dur}s`} begin={begin} repeatCount="indefinite" values={fade(true)} keyTimes="0;0.04;0.46;0.5;0.99;1" />
        <g className="stride">{leg1(!right)}</g>
      </g>
      <g>
        <animate attributeName="opacity" dur={`${dur}s`} begin={begin} repeatCount="indefinite" values={fade(false)} keyTimes="0;0.5;0.5;0.54;0.96;1" />
        <g className="stride">{leg1(right)}</g>
      </g>
    </g>
  )
}

/** 路上来往的人（路通了才有人走）、湖上来往的船 */
export function CampMovers({ layers }: { layers: string[] }) {
  if (WALKER_IMG.length === 0) return null
  const open = (owner: string) => layers.some((l) => l === owner || l.startsWith(`${owner}.`))
  const roads = Object.entries(MOTION.roads).filter(([, r]) => open(r.owner))
  return (
    <svg className="movers" viewBox={`0 0 ${CAMP_W} ${CAMP_H}`} preserveAspectRatio="none" aria-hidden>
      {MOTION.lanes.map((pts, i) => (
        <Mover key={`s${i}`} cls="sailer" pts={pts as [number, number][]} src={SAIL_IMG[i % SAIL_IMG.length]} size={MOTION.sails[i % SAIL_IMG.length]} speed={SAIL_SPEED} offset={i * 1.9} />
      ))}
      {roads.flatMap(([name, r], i) => {
        // 长路上两个人，错开走
        const n = r.length > 400 ? 2 : 1
        return Array.from({ length: n }, (_, k) => {
          const j = (i * 3 + k * 5) % WALKER_IMG.length
          return <Mover key={`${name}${k}`} cls="walker" pts={r.points} src={WALKER_IMG[j]} size={MOTION.walkers[j]} speed={WALK_SPEED * (0.85 + ((i + k) % 3) * 0.12)} offset={i + k * 1.4} />
        })
      })}
    </svg>
  )
}

/** 湖面上一闪一闪的波光：[横 %, 竖 %] */
const GLINTS: [number, number][] = [
  [5, 40], [7.5, 62], [12, 78], [22, 92], [27, 12], [40, 6], [46, 93], [57, 95], [66, 8], [75, 92], [86, 15], [93, 31],
  [95, 64], [91, 77], [3.5, 20], [18, 70], [70, 86], [84, 63], [50, 3.5], [30, 95],
]

/** 叠在建筑下面的：湖面水纹 */
export function CampWater() {
  return (
    <div className="life under" aria-hidden>
      {RIPPLES.map(([x, y], i) => (
        <i key={i} className="ripple" style={{ left: pct(x), top: pct(y), '--d': `${(i * 0.73) % 6}s`, '--t': `${5 + (i % 5) * 0.7}s` } as CSSProperties} />
      ))}
      {/* 天黑了整片波光一起变淡（淡在外层，里面的闪烁关键帧是固定值，才能交给合成器） */}
      <span className="glints">
        {GLINTS.map(([x, y], i) => (
          <i key={`g${i}`} className="glint" style={{ left: pct(x), top: pct(y), '--d': `${(i * 1.37) % 7}s`, '--t': `${3.5 + (i % 4) * 0.9}s` } as CSSProperties} />
        ))}
      </span>
    </div>
  )
}

/** 叠在建筑上面的：炊烟、薄雾、飞鸟 */
export function CampAir({ layers }: { layers: string[] }) {
  // 全景滚出屏幕（往下翻议事、卡片盖住）时，画里所有动画一起停；滚回来接着动。看不见的东西不占手机的主线程和电
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const world = root.current?.closest('.campworld')
    const frame = root.current?.closest('.campframe')
    if (!world || !frame) return
    // 只停正在跑的，回来时也只放这些（已经放完的「盖起来」动画不能再放一遍）
    let held: Animation[] = []
    const io = new IntersectionObserver(([e]) => {
      // 行人行船是 SVG 自带的动画，不在 getAnimations 里，单独停
      const svgs = [...world.querySelectorAll<SVGSVGElement>('svg.movers')]
      if (e.isIntersecting) {
        held.forEach((a) => a.play())
        held = []
        svgs.forEach((v) => v.unpauseAnimations())
      } else {
        held = world.getAnimations({ subtree: true }).filter((a) => a.playState === 'running')
        held.forEach((a) => a.pause())
        svgs.forEach((v) => v.pauseAnimations())
      }
    })
    io.observe(frame)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={root} className="life over" aria-hidden>
      {SMOKE.filter(([id]) => layers.includes(id)).map(([id, x, y], n) => (
        <span key={id} className="smoke" style={{ left: pct(x), top: pct(y) }}>
          {[0, 1, 2].map((k) => <i key={k} style={{ '--d': `${k * 1.6 + n * 0.5}s` } as CSSProperties} />)}
        </span>
      ))}
      {CLOUD_IMG.length > 0 && CLOUDS.map(([n, y, w, t, d, o], i) => (
        // 外层一条比全景宽出一朵云的「航道」整条平移，云从左边外面飘到右边外面；关键帧是固定的百分比
        <span key={`c${i}`} className="cloudlane" style={{ top: pct(y), left: pct(-w), width: pct(100 + w), '--t': `${t}s`, '--d': `-${d}s` } as CSSProperties}>
          <img className="cloud" src={CLOUD_IMG[n % CLOUD_IMG.length]} alt="" draggable={false} decoding="sync" style={{ width: pct((w / (100 + w)) * 100), '--o': o } as CSSProperties} />
        </span>
      ))}
      <CampMovers layers={layers} />
      {/* 桃树开着花时，飘下几片花瓣 */}
      {layers.includes('tree') && [0, 1, 2, 3, 4].map((k) => (
        <i key={`p${k}`} className="petal" style={{ left: pct(43.6 + (k * 0.47) % 2.2), top: pct(61.2 + (k % 3) * 0.5), '--d': `${k * 1.7}s`, '--t': `${7 + (k % 3)}s` } as CSSProperties} />
      ))}
      <i className="mist a" />
      <i className="mist b" />
      <span className="birds">
        <svg viewBox="0 0 60 20"><path d="M2 8 q4 -5 8 0 q4 -5 8 0 M24 14 q3 -4 6 0 q3 -4 6 0 M40 5 q3.5 -4.5 7 0 q3.5 -4.5 7 0" /></svg>
      </span>
    </div>
  )
}

