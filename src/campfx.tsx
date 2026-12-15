// 让山寨全景“活”起来的小动静：湖面水纹、飘过的薄雾、飞鸟、炊烟、烽火、山门外摇晃的船。
// 全部是叠在画上的 CSS 动画，坐标都是全景的百分比，跟着画面一起拖动缩放；只动 transform 和 opacity，不卡。
import type { CSSProperties } from 'react'
import { CAMP_LAYER } from './art'

/** 湖面上漾起水纹的地方：岛四周的淡墨水面，[横 %, 竖 %] */
const RIPPLES: [number, number][] = [
  [10.3, 48.5], [7.8, 75.0], [11.2, 70.5], [14.6, 89.1], [18.6, 97.9], [25.4, 94.4], [30.3, 96.6], [40.0, 97.0], [51.8, 96.6], [61.5, 97.9], [70.3, 96.6], [79.1, 93.5], [83.0, 85.5], [86.9, 76.7], [89.8, 62.6], [92.8, 66.1], [89.4, 46.7], [2.9, 59.1], [5.9, 64.4], [2.9, 83.8], [85.9, 91.7], [16.6, 92.6],
]

/** 冒炊烟的地方：哪座建筑建成了，就从它屋顶冒烟。[建筑图层, 横 %, 竖 %] */
const SMOKE: [string, number, number][] = [
  ['kitchen', 66.5, 37.9],
  ['forge', 28.7, 64.6],
  ['brewery', 76.6, 68.3],
  ['hut1', 36.7, 42.9],
  ['hut4', 37.5, 78.7],
]

/** 山门两座烽火台上的火：白天微微跳，天黑后亮成一团光 */
const FIRES: [number, number][] = [[47.0, 45.9], [54.1, 45.9]]

/** 寨门建成后停在水上的船：[图, 左 %, 上 %, 宽 %]，由 art-src/camp5/build.py 的 BOATS 打印出来 */
const BOATS: [string, number, number, number][] = [
  ['boat', 86.87, 61.06, 2.05],
  ['boat', 8.45, 68.09, 2.25],
  ['boat', 55.13, 87.16, 2.05],
  ['skiff', 32.67, 94.63, 3.03],
  ['skiff', 13.53, 50.04, 2.25],
  ['skiff', 69.53, 95.13, 2.73],
]

const pct = (n: number) => `${n}%`

/** 叠在建筑下面的：湖面水纹 */
export function CampWater() {
  return (
    <div className="life under" aria-hidden>
      {RIPPLES.map(([x, y], i) => (
        <i key={i} className="ripple" style={{ left: pct(x), top: pct(y), '--d': `${(i * 0.73) % 6}s`, '--t': `${5 + (i % 5) * 0.7}s` } as CSSProperties} />
      ))}
    </div>
  )
}

/** 叠在建筑上面的：炊烟、烽火、薄雾、飞鸟 */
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
      <i className="mist a" />
      <i className="mist b" />
      <span className="birds">
        <svg viewBox="0 0 60 20"><path d="M2 8 q4 -5 8 0 q4 -5 8 0 M24 14 q3 -4 6 0 q3 -4 6 0 M40 5 q3.5 -4.5 7 0 q3.5 -4.5 7 0" /></svg>
      </span>
    </div>
  )
}

/** 山门外停着的船，在水上轻轻摇 */
export function CampBoats() {
  return (
    <>
      {BOATS.map(([img, x, y, w], i) => (
        <img
          key={i}
          className="boat"
          src={CAMP_LAYER[img]}
          alt=""
          draggable={false}
          style={{ left: pct(x), top: pct(y), width: pct(w), '--d': `${i * 0.9}s`, '--t': `${3.2 + (i % 3) * 0.6}s` } as CSSProperties}
        />
      ))}
    </>
  )
}
