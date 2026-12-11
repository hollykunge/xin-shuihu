// 去掉网页味：关掉长按菜单、图片拖拽、iOS 网页里的双指缩放手势，并给所有按钮统一配上点按音效和轻震。
import { haptic } from './haptics'
import { sfx } from './sound'

let installed = false

export function installTouchFeel() {
  if (installed) return
  installed = true
  const block = (e: Event) => e.preventDefault()
  // 长按弹出的“复制 / 存储图像”菜单
  document.addEventListener('contextmenu', block)
  // 拖拽图片出现的半透明残影
  document.addEventListener('dragstart', block)
  // iOS Safari 无视 user-scalable=no，这里把捏合缩放整页的手势吃掉（游戏内的全景缩放用的是 pointer 事件，不受影响）
  document.addEventListener('gesturestart', block)

  // 按下态：手指按住按钮约 50 毫秒且没开始滑动才亮，一滑动（浏览器接管滚动时会发 pointercancel）就熄灭，
  // 不会像网页那样一划列表就把经过的按钮都按亮
  let pressed: HTMLButtonElement | null = null
  let timer = 0
  let start = { x: 0, y: 0 }
  const release = () => {
    clearTimeout(timer)
    pressed?.classList.remove('pressed')
    pressed = null
  }
  document.addEventListener('pointerdown', (e) => {
    release()
    const b = (e.target as Element | null)?.closest?.('button')
    if (!b || b.disabled) return
    pressed = b
    start = { x: e.clientX, y: e.clientY }
    timer = window.setTimeout(() => pressed?.classList.add('pressed'), e.pointerType === 'mouse' ? 0 : 50)
  }, { passive: true })
  document.addEventListener('pointermove', (e) => {
    if (pressed && Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 10) release()
  }, { passive: true })
  for (const t of ['pointerup', 'pointercancel', 'blur'] as const) (t === 'blur' ? window : document).addEventListener(t, release, { passive: true })

  // 按钮点按：冒泡阶段统一处理。全景拖动后补发的点击会在半路被拦下，不会走到这里
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('button')
    if (!b || b.disabled || b.dataset.quiet !== undefined) return
    sfx.tap()
    haptic.tap()
  })
}
