// 底部抽屉的手感：按住上沿往上拖展开、往下拖收起，松手按位置和甩动的速度吸到最近的一档，
// 拖过头越拉越沉（和手机地图 app 里的底部卡片一样）。只改 transform，不触发重画。
import { useEffect, useRef, type RefObject } from 'react'
import { rubberBand } from '../panzoom'

/** 松手时按当前速度再往前“投”这么多毫秒，再找最近的一档：轻轻一甩也能切过去 */
const PROJECT_MS = 180
const EASE = 'transform 0.38s cubic-bezier(0.2, 0.9, 0.25, 1)'

/**
 * sheet：整块抽屉；handle：能拖的那一截（选择器，在 sheet 里找）。
 * stops()：每一档的 translateY（像素，从小到大，0 是完全展开）；index：当前在哪一档；
 * onSettle(i)：松手后停到了第 i 档
 */
export function useSheetDrag(
  sheet: RefObject<HTMLElement | null>,
  handle: string,
  stops: () => number[],
  index: number,
  onSettle: (i: number) => void,
) {
  const cb = useRef({ stops, onSettle, index })
  cb.current = { stops, onSettle, index }

  // 档位变了（或者内容高度变了）就平滑滑到那一档
  useEffect(() => {
    const el = sheet.current
    if (!el) return
    const place = (animate: boolean) => {
      const y = cb.current.stops()[cb.current.index] ?? 0
      el.style.transition = animate ? EASE : 'none'
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`
    }
    place(true)
    const ro = new ResizeObserver(() => place(false))
    ro.observe(el)
    return () => ro.disconnect()
  }, [sheet, index])

  useEffect(() => {
    const el = sheet.current
    if (!el) return
    let id: number | null = null
    let start = { x: 0, y: 0 }
    let base = 0
    let dragging = false
    let trail: { t: number; y: number }[] = []
    let swallow = false

    const down = (e: PointerEvent) => {
      swallow = false
      if (id !== null || !(e.target as Element).closest?.(handle)) return
      const st = cb.current.stops()
      if (st.length < 2) return
      id = e.pointerId
      start = { x: e.clientX, y: e.clientY }
      base = st[cb.current.index] ?? 0
      dragging = false
      trail = [{ t: e.timeStamp, y: e.clientY }]
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const dy = e.clientY - start.y
      if (!dragging) {
        // 竖着挪够了才算拖；横着挪就不管，留给里面的东西
        if (Math.abs(dy) < 6 || Math.abs(dy) < Math.abs(e.clientX - start.x)) return
        dragging = true
        el.setPointerCapture(e.pointerId)
        el.style.transition = 'none'
      }
      const st = cb.current.stops()
      const lo = st[0], hi = st[st.length - 1]
      let y = base + dy
      if (y < lo) y = lo + rubberBand(y - lo, el.offsetHeight)
      if (y > hi) y = hi + rubberBand(y - hi, el.offsetHeight)
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`
      trail.push({ t: e.timeStamp, y: e.clientY })
      if (trail.length > 6) trail.shift()
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = null
      if (!dragging) return
      dragging = false
      swallow = true
      const recent = trail.filter((s) => e.timeStamp - s.t < 90)
      const a = recent[0] ?? trail[0], b = trail[trail.length - 1]
      const v = b && a && b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0
      const at = base + (e.clientY - start.y) + v * PROJECT_MS
      const st = cb.current.stops()
      let best = 0
      st.forEach((s, i) => { if (Math.abs(s - at) < Math.abs(st[best] - at)) best = i })
      el.style.transition = EASE
      el.style.transform = `translate3d(0, ${st[best].toFixed(1)}px, 0)`
      if (best !== cb.current.index) cb.current.onSettle(best)
    }
    // 拖完松手时浏览器补发的点击吃掉，免得顺手按到抽屉上沿的按钮
    const click = (e: MouseEvent) => {
      if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false }
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('click', click, true)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('click', click, true)
    }
  }, [sheet, handle])
}
