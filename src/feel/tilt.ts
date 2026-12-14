// 大卡里的景深：晃手机（陀螺仪）或在电脑上移动鼠标时，把倾斜量写成元素上的 --tx / --ty（各在 -1~1），
// 卡本身不动，CSS 拿它把底图、人物按深度错开几个像素。
import { useEffect, type RefObject } from 'react'

/** 倾斜多少度算满幅 */
const FULL_DEG = 12
/** 每帧向目标值靠近的比例，越小越柔；要跟手，取得大些 */
const EASE = 0.35

const clamp = (v: number) => Math.max(-1, Math.min(1, v))

type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

/** iOS 要在点击里先问一次陀螺仪权限；安卓和电脑上什么也不做。在打开大卡的点击处理里调用 */
export function askTiltPermission() {
  const Ctor = (globalThis as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent
  Ctor?.requestPermission?.().catch(() => {})
}

/** 给 ref 指向的元素挂上视差变量。以打开时手机的姿势为零点，之后相对它倾斜 */
export function useTilt(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let tx = 0, ty = 0, x = 0, y = 0
    let base: { b: number; g: number } | null = null
    let frame = 0

    const step = () => {
      x += (tx - x) * EASE
      y += (ty - y) * EASE
      el.style.setProperty('--tx', x.toFixed(4))
      el.style.setProperty('--ty', y.toFixed(4))
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(step) : 0
    }
    const kick = () => { if (!frame) frame = requestAnimationFrame(step) }

    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return
      base ??= { b: e.beta, g: e.gamma }
      // 零点很慢地跟着手的姿势走（约十来秒），拿久了换个握姿也不会一直歪着，又不会把正在晃的动作吃掉
      base.b += (e.beta - base.b) * 0.0015
      base.g += (e.gamma - base.g) * 0.0015
      tx = clamp((e.gamma - base.g) / FULL_DEG)
      ty = clamp((e.beta - base.b) / FULL_DEG)
      kick()
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = el.getBoundingClientRect()
      tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1)
      ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1)
      kick()
    }
    const onLeave = () => { tx = 0; ty = 0; kick() }

    window.addEventListener('deviceorientation', onOrient)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      window.removeEventListener('deviceorientation', onOrient)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      cancelAnimationFrame(frame)
    }
  }, [ref])
}
