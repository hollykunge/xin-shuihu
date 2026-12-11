// 山寨全景的缩放与拖动：只算数，不碰界面。倍数 1 是整张图正好铺满画框的宽度。
export interface View { k: number; x: number; y: number }

/** 最小倍数：整张图正好铺满画框，再小四周就露空了 */
export const ZOOM_MIN = 1
/** 进游戏时的倍数 */
export const ZOOM_DEFAULT = 1.3

/** 最大倍数：放到图上一个像素占两个屏幕点为止，再大就糊了；画框很宽时也至少留一档可放大 */
export function zoomMax(viewWidth: number, imageWidth: number): number {
  return Math.max(1.6, imageWidth / (viewWidth * 2))
}

/** 把倍数压回上下限，并让画面不被拖出画框 */
export function clampView(v: View, w: number, h: number, max: number): View {
  const k = Math.min(max, Math.max(ZOOM_MIN, v.k))
  return { k, x: Math.min(0, Math.max(w - w * k, v.x)), y: Math.min(0, Math.max(h - h * k, v.y)) }
}

/** 以画框里的 (cx, cy) 为中心缩放到倍数 k：手指或鼠标底下的那一点不动 */
export function zoomAt(v: View, k: number, cx: number, cy: number, w: number, h: number, max: number): View {
  const next = Math.min(max, Math.max(ZOOM_MIN, k))
  const r = next / v.k
  return clampView({ k: next, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r }, w, h, max)
}

/** 进游戏时的画面：默认倍数，对准图的正中 */
export function defaultView(w: number, h: number, max: number): View {
  return zoomAt({ k: 1, x: 0, y: 0 }, Math.min(ZOOM_DEFAULT, max), w / 2, h / 2, w, h, max)
}

/** 字跟着画面放大到默认倍数为止，再放大就保持不变，免得地名大得盖住房子 */
export function labelZoom(k: number): number {
  return Math.min(1, ZOOM_DEFAULT / k)
}
