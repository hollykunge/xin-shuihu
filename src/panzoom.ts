// 山寨全景的缩放与拖动：只算数，不碰界面。按手机地图的规矩来：
// 倍数 1 是图盖满画框（画框的比例正好把整座岛装下），往里捏是拉近；
// 某个方向图比画框小时，图钉在正中，不会被拖出去。
export interface View { k: number; x: number; y: number }
/**
 * 倍数 1 时整张图在屏幕上的宽和高；不给就当和画框一样大。
 * 第三项是「出血」：画框每边宽/高的几成留作藏起来的图边，平时拖不到，只在拖过头回弹时露出来，
 * 所以怎么拽都看不到图外面的底色
 */
export type World = readonly [number, number] | readonly [number, number, number]

/** 按图的宽高比整张装进画框时，图有多大 */
export function fitWorld(w: number, h: number, aspect: number): World {
  return w / h > aspect ? [h * aspect, h] : [w, w / aspect]
}

/** 按图的宽高比盖满画框时，图有多大（旧的铺满式，留给别处用） */
export function coverWorld(w: number, h: number, aspect: number): World {
  return w / h > aspect ? [w, w / aspect] : [h * aspect, h]
}

/** 最小倍数：整张图装进画框，再小就只剩一小块了 */
export const ZOOM_MIN = 1
/** 进游戏时的倍数：画框正好装下整座岛，不用再放大 */
export const ZOOM_DEFAULT = 1
/** 点中某处时至少拉近到几倍 */
export const ZOOM_FOCUS = 2
/** 拉近到这个倍数以上，小地点的名字才写出来（像地图放大后才显示小路名） */
export const ZOOM_NEAR = 1.8

/** 最大倍数：放到图上一个像素占一个半屏幕点为止，再大就糊了；至少也能放到 2.5 倍 */
export function zoomMax(worldWidth: number, imageWidth: number): number {
  return Math.max(2.5, imageWidth / (worldWidth * 1.5))
}

/** 每边藏起来的出血有几个屏幕点：最多 pad，图不够大时按能留的留 */
const bleedPx = (dim: number, size: number, pad: number) => Math.min(pad, Math.max(0, (size - dim) / 2))

/**
 * 一个方向上画面左上角能停在哪：图比画框大时不露边（再往里收进 pad 个点的出血）；
 * 图比画框小时钉在正中（拽一下会弹回来）
 */
export function axisRange(dim: number, size: number, pad = 0): readonly [number, number] {
  if (size < dim) return [(dim - size) / 2, (dim - size) / 2]
  const b = bleedPx(dim, size, pad)
  return b ? [dim - size + b, -b] : [dim - size, 0]
}

const clampAxis = (p: number, dim: number, size: number, pad = 0) => {
  const [lo, hi] = axisRange(dim, size, pad)
  return Math.min(hi, Math.max(lo, p))
}

/** 出血占画框宽/高的几成 */
const bleedOf = (world: World) => world[2] ?? 0

/** 把倍数压回上下限，并让画面不被拖出画框 */
export function clampView(v: View, w: number, h: number, max: number, world: World = [w, h]): View {
  const k = Math.min(max, Math.max(ZOOM_MIN, v.k))
  const b = bleedOf(world)
  return { k, x: clampAxis(v.x, w, world[0] * k, w * b), y: clampAxis(v.y, h, world[1] * k, h * b) }
}

/** 以画框里的 (cx, cy) 为中心缩放到倍数 k：手指或鼠标底下的那一点不动 */
export function zoomAt(v: View, k: number, cx: number, cy: number, w: number, h: number, max: number, world: World = [w, h]): View {
  const next = Math.min(max, Math.max(ZOOM_MIN, k))
  const r = next / v.k
  return clampView({ k: next, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r }, w, h, max, world)
}

/** 进游戏时的画面：默认倍数，图的正中对准画框正中 */
export function defaultView(w: number, h: number, max: number, world: World = [w, h]): View {
  const k = Math.min(ZOOM_DEFAULT, max)
  return clampView({ k, x: (w - world[0] * k) / 2, y: (h - world[1] * k) / 2 }, w, h, max, world)
}

/** 镜头对准图上的 (fx, fy)（0~1），至少拉近到 minK；对不到正中时停在最近的地方 */
export function focusView(v: View, fx: number, fy: number, minK: number, w: number, h: number, max: number, world: World = [w, h]): View {
  const k = Math.min(max, Math.max(v.k, minK))
  return clampView({ k, x: w / 2 - fx * world[0] * k, y: h / 2 - fy * world[1] * k }, w, h, max, world)
}

/** 地名始终是同样大小的字，不跟着画面放大缩小（和手机地图一样） */
export function labelZoom(k: number): number {
  return 1 / k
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

/** 越界 over 个点，最多只能拉开 room 个点（拉到图边为止）：越拉越沉，永远到不了 room */
export function rubberRoom(over: number, room: number): number {
  if (!over || room <= 0) return 0
  const a = Math.abs(over)
  return Math.sign(over) * (1 - 1 / ((a * 0.9) / room + 1)) * room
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
  const b = bleedOf(world)
  let k = rubberZoom(raw.k, max)
  // 有出血时，捏小也不能小过「图刚好盖满画框」
  if (b > 0) k = Math.max(k, w / world[0], h / world[1])
  const v = k === raw.k ? raw : scaleAbout(raw, k, cx, cy)
  const axis = (p: number, dim: number, size: number, pad: number) => {
    const rest = clampAxis(p, dim, size, pad)
    if (pad <= 0 || size < dim) return rest + rubberBand(p - rest, dim)
    // 只能拉进藏起来的那圈出血，拉到图边就再也拉不动
    const room = bleedPx(dim, size, pad)
    return rest + rubberRoom(p - rest, room)
  }
  return { k, x: axis(v.x, w, world[0] * k, w * b), y: axis(v.y, h, world[1] * k, h * b) }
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
