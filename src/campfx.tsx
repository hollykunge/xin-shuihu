// 让山寨全景“活”起来的小动静：湖面粼光、飘过的云影、飞鸟、炊烟、烽火、太阳的光晕、山门外摇晃的船。
// 全部是叠在画上的 CSS 动画，坐标都是全景的百分比，跟着画面一起拖动缩放；只动 transform 和 opacity，不卡。
import type { CSSProperties } from 'react'

/** 湖面上闪光的地方：从底图里挑出四周都是开阔水面的点（art-src 里按颜色抽的），[横 %, 竖 %] */
const GLINTS: [number, number][] = [
  [21.5, 82.0], [3.9, 40.6], [68.4, 94.5], [95.7, 46.9], [52.0, 94.5], [9.4, 63.3], [22.3, 95.3], [85.9, 75.0], [93.4, 56.2], [18.4, 85.9], [6.6, 43.8],
  [76.6, 88.3], [87.9, 71.9], [10.5, 37.5], [78.9, 85.2], [93.4, 34.4], [79.3, 76.6], [87.9, 64.1], [70.3, 86.7], [14.1, 71.9], [86.7, 58.6], [19.1, 77.3],
  [90.2, 40.6], [12.9, 30.5], [9.8, 56.2], [91.0, 53.1], [26.2, 89.1], [90.2, 30.5], [14.8, 79.7], [9.0, 47.7], [6.6, 28.1], [87.9, 67.2], [39.1, 95.3],
  [24.6, 85.2], [0.8, 56.2], [10.9, 53.1], [1.2, 59.4], [8.6, 82.0], [97.3, 43.0], [69.1, 89.8], [29.3, 92.2], [80.9, 91.4], [30.9, 95.3], [79.7, 80.5],
]

/** 冒炊烟的地方：哪座建筑建成了，就从它屋顶冒烟。[建筑图层, 横 %, 竖 %] */
const SMOKE: [string, number, number][] = [
  ['kitchen', 62.6, 13.9],
  ['forge', 31.2, 31.6],
  ['brewery', 73.2, 42.2],
  ['hut1', 24.4, 57.8],
  ['hut4', 45.4, 75.0],
]

/** 山门两座烽火台上的火：白天微微跳，天黑后亮成一团光 */
const FIRES: [number, number][] = [[41.9, 72.8], [56.7, 72.8]]

/** 山门图层里的船（像素框，图层原图 1373×413），单独裁出来让它们在水上轻轻摇 */
export const GATE_SIZE = [1373, 413] as const
export const GATE_BOATS: [number, number, number, number][] = [
  [0, 344, 82, 42],
  [846, 314, 82, 38],
  [1012, 228, 80, 38],
  [1054, 56, 186, 140],
  [1232, 0, 141, 134],
]

const pct = (n: number) => `${n}%`

/** 叠在建筑下面的：湖面粼光、太阳光晕 */
export function CampWater() {
  return (
    <div className="life under" aria-hidden>
      <i className="sun" style={{ left: '87.4%', top: '5.4%' }} />
      {GLINTS.map(([x, y], i) => (
        <i key={i} className="glint" style={{ left: pct(x), top: pct(y), '--d': `${(i * 0.73) % 6}s`, '--t': `${4 + (i % 5) * 0.7}s` } as CSSProperties} />
      ))}
    </div>
  )
}

/** 叠在建筑上面的：炊烟、烽火、云影、飞鸟 */
export function CampAir({ layers }: { layers: string[] }) {
  return (
    <div className="life over" aria-hidden>
      {SMOKE.filter(([id]) => layers.includes(id)).map(([id, x, y], n) => (
        <span key={id} className="smoke" style={{ left: pct(x), top: pct(y) }}>
          {[0, 1, 2].map((k) => <i key={k} style={{ '--d': `${k * 1.6 + n * 0.5}s` } as CSSProperties} />)}
        </span>
      ))}
      {layers.includes('gate') && FIRES.map(([x, y], i) => (
        <i key={i} className="fire" style={{ left: pct(x), top: pct(y), '--d': `${i * 0.37}s` } as CSSProperties} />
      ))}
      <i className="cloudshade a" />
      <i className="cloudshade b" />
      <span className="birds">
        <svg viewBox="0 0 60 20"><path d="M2 8 q4 -5 8 0 q4 -5 8 0 M24 14 q3 -4 6 0 q3 -4 6 0 M40 5 q3.5 -4.5 7 0 q3.5 -4.5 7 0" /></svg>
      </span>
    </div>
  )
}

/** 山门图层：寨门和栈桥照原样画，船裁出来单独摇 */
export function GateBoats({ src }: { src: string }) {
  const [W, H] = GATE_SIZE
  return (
    <>
      {GATE_BOATS.map(([x, y, w, h], i) => (
        <span
          key={i}
          className="boat"
          style={{ left: pct((x / W) * 100), top: pct((y / H) * 100), width: pct((w / W) * 100), height: pct((h / H) * 100), '--d': `${i * 0.9}s`, '--t': `${3.2 + (i % 3) * 0.6}s` } as CSSProperties}
        >
          <img src={src} alt="" draggable={false} style={{ width: pct((W / w) * 100), left: pct((-x / w) * 100), top: pct((-y / h) * 100) }} />
        </span>
      ))}
    </>
  )
}
