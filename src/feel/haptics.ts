// 触感反馈：真机上走 Capacitor Haptics，网页里能震就震（安卓浏览器），不能就什么也不做。
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { getPrefs } from './prefs'

const native = Capacitor.isNativePlatform()

/** 网页端的降级：只在支持 navigator.vibrate 的地方轻震一下 */
function webVibrate(ms: number | number[]) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    // 不支持就算了
  }
}

function run(nativeCall: () => Promise<void>, fallback: number | number[]) {
  if (!getPrefs().haptics) return
  if (native) nativeCall().catch(() => {})
  else webVibrate(fallback)
}

export const haptic = {
  /** 普通按钮 */
  tap: () => run(() => Haptics.impact({ style: ImpactStyle.Light }), 8),
  /** 建成、打造、招到人之类的“落定”时刻 */
  thud: () => run(() => Haptics.impact({ style: ImpactStyle.Medium }), 18),
  /** 胜利、重大剧情 */
  success: () => run(() => Haptics.notification({ type: NotificationType.Success }), [14, 60, 24]),
  /** 战败、危险操作 */
  warn: () => run(() => Haptics.notification({ type: NotificationType.Warning }), [30, 50, 30]),
}
