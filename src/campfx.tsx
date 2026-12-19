// 让山寨全景“活”起来的小动静：湖面水纹、飘过的薄雾、飞鸟、炊烟。船都画在原画里（大聚义的舟船图层），这里不另加。
// 全部是叠在画上的 CSS 动画，坐标都是全景的百分比，跟着画面一起拖动缩放；只动 transform 和 opacity，不卡。
import type { CSSProperties } from 'react'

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

/** 叠在建筑上面的：炊烟、薄雾、飞鸟 */
export function CampAir({ layers }: { layers: string[] }) {
  return (
    <div className="life over" aria-hidden>
      {SMOKE.filter(([id]) => layers.includes(id)).map(([id, x, y], n) => (
        <span key={id} className="smoke" style={{ left: pct(x), top: pct(y) }}>
          {[0, 1, 2].map((k) => <i key={k} style={{ '--d': `${k * 1.6 + n * 0.5}s` } as CSSProperties} />)}
        </span>
      ))}
      {CLOUD_IMG.length > 0 && CLOUDS.map(([n, y, w, t, d, o], i) => (
        <img key={`c${i}`} className="cloud" src={CLOUD_IMG[n % CLOUD_IMG.length]} alt="" draggable={false} style={{ top: pct(y), width: pct(w), '--t': `${t}s`, '--d': `-${d}s`, '--k': 100 / w, '--o': o } as CSSProperties} />
      ))}
      <i className="mist a" />
      <i className="mist b" />
      <span className="birds">
        <svg viewBox="0 0 60 20"><path d="M2 8 q4 -5 8 0 q4 -5 8 0 M24 14 q3 -4 6 0 q3 -4 6 0 M40 5 q3.5 -4.5 7 0 q3.5 -4.5 7 0" /></svg>
      </span>
    </div>
  )
}

