// 山寨全景的缩放与拖动：只算数，不碰界面。倍数 1 是整张图正好铺满画框（盖满，多出来的部分可以拖着看）。
export interface View { k: number; x: number; y: number }
/** 倍数 1 时整张图在屏幕上的宽和高；不给就当和画框一样大 */
export type World = readonly [number, number]

/** 按图的宽高比盖满画框时，整张图有多大 */
export function coverWorld(w: number, h: number, aspect: number): World {
  return w / h > aspect ? [w, w / aspect] : [h * aspect, h]
}

/** 最小倍数：整张图正好铺满画框，再小四周就露空了 */
export const ZOOM_MIN = 1
/** 进游戏时的倍数 */
export const ZOOM_DEFAULT = 1.3

/** 最大倍数：放到图上一个像素占两个屏幕点为止，再大就糊了；画框很宽时也至少留一档可放大 */
export function zoomMax(viewWidth: number, imageWidth: number): number {
  return Math.max(1.6, imageWidth / (viewWidth * 2))
}

/** 把倍数压回上下限，并让画面不被拖出画框 */
export function clampView(v: View, w: number, h: number, max: number, world: World = [w, h]): View {
  const k = Math.min(max, Math.max(ZOOM_MIN, v.k))
  return { k, x: Math.min(0, Math.max(w - world[0] * k, v.x)), y: Math.min(0, Math.max(h - world[1] * k, v.y)) }
}

/** 以画框里的 (cx, cy) 为中心缩放到倍数 k：手指或鼠标底下的那一点不动 */
export function zoomAt(v: View, k: number, cx: number, cy: number, w: number, h: number, max: number, world: World = [w, h]): View {
  const next = Math.min(max, Math.max(ZOOM_MIN, k))
  const r = next / v.k
  return clampView({ k: next, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r }, w, h, max, world)
}

/**
 * 进游戏时的画面，对准图的正中。图和画框一样大时放大到默认倍数；
 * 图比画框大（竖屏全屏铺满时左右本来就露不全）就不再放大
 */
export function defaultView(w: number, h: number, max: number, world: World = [w, h]): View {
  const k = world[0] > w + 1 || world[1] > h + 1 ? 1 : Math.min(ZOOM_DEFAULT, max)
  const start = { k: 1, x: (w - world[0]) / 2, y: (h - world[1]) / 2 }
  return zoomAt(start, k, w / 2, h / 2, w, h, max, world)
}

/** 字跟着画面放大到默认倍数为止，再放大就保持不变，免得地名大得盖住房子 */
export function labelZoom(k: number): number {
  return Math.min(1, ZOOM_DEFAULT / k)
}

// ---------- 手游式的手感：越界有阻尼、松手回弹、甩动有惯性 ----------

/** 越界 over 像素时实际只挪多少：越拉越沉，永远拉不过 dim 的一半（仿 iOS 的橡皮筋） */
export function rubberBand(over: number, dim: number): number {
  if (!over || dim <= 0) return 0
  const s = Math.sign(over)
  const a = Math.abs(over)
  return s * (1 - 1 / ((a * 0.55) / dim + 1)) * dim
}

/** 倍数越界时的阻尼：在对数尺度上算，捏过头只会多放大/缩小一点点 */
export function rubberZoom(k: number, max: number): number {
  if (k > max) return max * Math.exp(rubberBand(Math.log(k / max), 1) * 0.5)
  if (k < ZOOM_MIN) return ZOOM_MIN * Math.exp(rubberBand(Math.log(k / ZOOM_MIN), 1) * 0.5)
  return k
}

/** 以 (cx, cy) 为中心把倍数换成 k，不做任何限制 */
export function scaleAbout(v: View, k: number, cx: number, cy: number): View {
  const r = k / v.k
  return { k, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r }
}

/**
 * 手指拖出来的“原始”画面（可以越界）→ 屏幕上实际显示的画面：
 * 倍数和位置在边界内原样显示，越界的部分按橡皮筋压缩
 */
export function elasticView(raw: View, w: number, h: number, max: number, cx = w / 2, cy = h / 2, world: World = [w, h]): View {
  const k = rubberZoom(raw.k, max)
  const v = k === raw.k ? raw : scaleAbout(raw, k, cx, cy)
  const minX = w - world[0] * k, minY = h - world[1] * k
  const bx = Math.min(0, Math.max(minX, v.x)), by = Math.min(0, Math.max(minY, v.y))
  return { k, x: bx + rubberBand(v.x - bx, w), y: by + rubberBand(v.y - by, h) }
}

/** 松手后该回到哪里：倍数先以 (cx, cy) 为中心收回上下限，再把画面推回画框内 */
export function settleView(v: View, w: number, h: number, max: number, cx = w / 2, cy = h / 2, world: World = [w, h]): View {
  const k = Math.min(max, Math.max(ZOOM_MIN, v.k))
  return clampView(k === v.k ? v : scaleAbout(v, k, cx, cy), w, h, max, world)
}

/** 甩动的惯性每毫秒保留多少速度（与 iOS 默认滚动的减速接近） */
export const FLING_DECAY = 0.996
/** 越界后回弹的快慢：每毫秒向目标靠近的比例的时间常数 */
export const SPRING_MS = 85
